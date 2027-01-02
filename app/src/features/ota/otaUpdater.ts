import {useEffect, useRef} from 'react';
import {AppState} from 'react-native';
import {defaultStore} from '../../lib/kvStore';
import {OTA_LAST_CHECK_STORAGE_KEY, resolveOtaConfig} from './otaConfig';
import {getOtaNativeBridge} from './otaNativeBridge';
import {validateBundleUrlPinned} from './otaStateMachine';
import {
  isAllowedOtaHostForChannel,
  isRuntimeVersionCompatible,
  isValidReleaseId,
  isValidSha256,
  normalizeRuntimeVersion,
  type OtaBootStatus,
  type OtaManifest,
  type OtaNativeBridge,
  type OtaPlatform,
} from './otaTypes';

export type SilentOtaCheckResult =
  | {status: 'disabled'}
  | {status: 'skipped_cooldown'}
  | {status: 'up_to_date'}
  | {status: 'staged'; releaseId: string}
  | {status: 'rollback_applied'; releaseId: string}
  | {status: 'ignored_invalid'; reason: string}
  | {status: 'ignored_error'};

const ALLOWED_HOST_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

/**
 * JS 런타임 정상 마운트 직후 1회 호출한다.
 * [C-1] 네이티브는 현재 프로세스가 실제로 해당 pending 번들로 부팅한 경우(pendingBootCount >= 1 && bootedReleaseId == activeReleaseId)에만 승격한다.
 */
export async function confirmOtaBootOnLaunch(
  bridge: OtaNativeBridge | null = getOtaNativeBridge(),
): Promise<OtaBootStatus | null> {
  if (!bridge) {
    return null;
  }
  try {
    return await bridge.confirmOtaBoot();
  } catch {
    return null;
  }
}

/**
 * 100% 조용한 백그라운드 OTA 매니페스트 확인 및 네이티브 서명 검증 스테이징.
 * - [C-2] 공개키·호스트·채널은 네이티브 트러스트 앵커(bootStatus)를 따르며 JS에서 넘기지 않는다.
 * - 개인정보 비수집: 기기 ID·가족 ID·인증 헤더·쿠키 전송 0건(credentials: 'omit').
 * - 무음 원칙: UI 팝업·프로그레스·토스트·예외 전파 0건.
 */
export async function checkAndStageSilentOtaUpdate(opts: {
  bridge: OtaNativeBridge | null;
  platform: OtaPlatform;
  nowMs?: number;
  lastCheckedAtMs?: number;
  cooldownMs: number;
  fetchImpl?: typeof fetch;
}): Promise<SilentOtaCheckResult> {
  const {bridge, platform, cooldownMs} = opts;
  if (!bridge) {
    return {status: 'disabled'};
  }

  const nowMs = opts.nowMs ?? Date.now();
  const lastChecked = opts.lastCheckedAtMs ?? 0;
  if (lastChecked > 0 && nowMs - lastChecked < cooldownMs) {
    return {status: 'skipped_cooldown'};
  }

  try {
    const bootStatus = await bridge.getBootStatus();
    if (
      !bootStatus.otaConfigured ||
      !bootStatus.channel ||
      !bootStatus.allowedHost ||
      !ALLOWED_HOST_RE.test(bootStatus.allowedHost) ||
      !isAllowedOtaHostForChannel(bootStatus.channel, bootStatus.allowedHost)
    ) {
      return {status: 'disabled'};
    }

    const channel = bootStatus.channel;
    const allowedHost = bootStatus.allowedHost;
    const effectiveRv = normalizeRuntimeVersion(bootStatus.runtimeVersion || '1.0.0');
    const queryParts = [
      `platform=${encodeURIComponent(platform)}`,
      `channel=${encodeURIComponent(channel)}`,
      `runtimeVersion=${encodeURIComponent(effectiveRv)}`,
    ];
    if (bootStatus.activeReleaseId && isValidReleaseId(bootStatus.activeReleaseId)) {
      queryParts.push(`currentReleaseId=${encodeURIComponent(bootStatus.activeReleaseId)}`);
    }
    const cleanBase = `https://${allowedHost}`;
    const manifestUrl = `${cleanBase}/api/v1/manifest?${queryParts.join('&')}`;

    const fetchFn = opts.fetchImpl ?? fetch;
    const response = await fetchFn(manifestUrl, {
      method: 'GET',
      credentials: 'omit',
      headers: {
        Accept: 'application/json',
      },
    });

    if (response.status === 204) {
      return {status: 'up_to_date'};
    }
    if (!response.ok) {
      return {status: 'ignored_error'};
    }

    const raw = (await response.json()) as Partial<OtaManifest> | null;
    if (!raw || typeof raw !== 'object') {
      return {status: 'ignored_invalid', reason: 'invalid_json'};
    }

    const releaseId = typeof raw.releaseId === 'string' ? raw.releaseId : '';
    const manifestSeq = typeof raw.manifestSeq === 'number' ? raw.manifestSeq : 0;
    const publishedAt = typeof raw.publishedAt === 'string' ? raw.publishedAt : '';
    const signature = typeof raw.signature === 'string' ? raw.signature : '';
    const minRuntimeVersion = typeof raw.minRuntimeVersion === 'string' ? raw.minRuntimeVersion : '';
    const manifestRv = typeof raw.runtimeVersion === 'string' ? raw.runtimeVersion : '';
    const rollbackToEmbedded = Boolean(raw.rollbackToEmbedded);

    if (
      !isValidReleaseId(releaseId) ||
      !Number.isInteger(manifestSeq) ||
      manifestSeq <= 0 ||
      !publishedAt.trim() ||
      !signature
    ) {
      return {status: 'ignored_invalid', reason: 'invalid_release_or_signature'};
    }
    if (manifestSeq <= bootStatus.highestManifestSeq) {
      return {status: 'ignored_invalid', reason: 'downgrade_replay_blocked'};
    }
    if (raw.platform !== platform || raw.channel !== channel) {
      return {status: 'ignored_invalid', reason: 'platform_or_channel_mismatch'};
    }
    if (!isRuntimeVersionCompatible(effectiveRv, minRuntimeVersion, manifestRv)) {
      return {status: 'ignored_invalid', reason: 'runtime_version_mismatch'};
    }

    if (rollbackToEmbedded) {
      if (bootStatus.activeState === 'embedded' && !bootStatus.activeReleaseId) {
        return {status: 'up_to_date'};
      }
      const rb = await bridge.applySignedRollback({
        releaseId,
        manifestSeq,
        publishedAt,
        channel,
        runtimeVersion: normalizeRuntimeVersion(manifestRv),
        minRuntimeVersion: normalizeRuntimeVersion(minRuntimeVersion),
        signature,
      });
      return rb.applied
        ? {status: 'rollback_applied', releaseId}
        : {status: 'ignored_error'};
    }

    if (bootStatus.activeReleaseId === releaseId) {
      return {status: 'up_to_date'};
    }
    if (bootStatus.quarantinedReleaseIds.includes(releaseId)) {
      return {status: 'ignored_invalid', reason: 'quarantined_release'};
    }

    const sha256 = typeof raw.sha256 === 'string' ? raw.sha256.toLowerCase() : '';
    const bundlePath = typeof raw.bundlePath === 'string' ? raw.bundlePath : '';
    const bundleUrl =
      typeof raw.bundleUrl === 'string' && raw.bundleUrl
        ? raw.bundleUrl
        : `${cleanBase}${bundlePath}`;
    const bundleSize = typeof raw.bundleSize === 'number' ? raw.bundleSize : 0;

    if (!isValidSha256(sha256) || bundleSize <= 0) {
      return {status: 'ignored_invalid', reason: 'invalid_bundle_metadata'};
    }
    if (!validateBundleUrlPinned(bundleUrl, bundlePath, allowedHost)) {
      return {status: 'ignored_invalid', reason: 'invalid_bundle_url'};
    }

    // 네이티브 레이어가 자체 핀닝된 공개키·호스트·채널로 ECDSA P-256 검증 -> HTTPS 무리다이렉트 다운로드 -> SHA-256 검증 -> 아토믹 스테이징
    const staged = await bridge.stageSignedBundle({
      releaseId,
      manifestSeq,
      publishedAt,
      channel,
      runtimeVersion: normalizeRuntimeVersion(manifestRv),
      minRuntimeVersion: normalizeRuntimeVersion(minRuntimeVersion),
      bundleUrl,
      bundlePath,
      sha256,
      bundleSize,
      signature,
    });

    return staged.staged
      ? {status: 'staged', releaseId: staged.releaseId}
      : {status: 'ignored_error'};
  } catch {
    return {status: 'ignored_error'};
  }
}

/**
 * AppRoot 최상위에서 1회 마운트되는 헤드리스 백그라운드 OTA 훅.
 * UI를 전혀 렌더링하지 않으며 어르신 화면(ParentStack)에 어떠한 팝업·문구도 주입하지 않는다.
 */
export function useSilentOtaUpdater(): void {
  const inflightRef = useRef(false);

  useEffect(() => {
    const bridge = getOtaNativeBridge();
    // 콜드부트 직후 부팅 확정(네이티브에서 pendingBootCount >= 1 && bootedReleaseId == activeReleaseId 조건 검증)
    confirmOtaBootOnLaunch(bridge).catch(() => {});

    const cfg = resolveOtaConfig();
    if (!cfg.enabled || !bridge) {
      return;
    }

    const kvStore = defaultStore();
    let alive = true;
    const runSilentCheck = async () => {
      if (!alive || inflightRef.current) {
        return;
      }
      inflightRef.current = true;
      try {
        const stored = await kvStore.getItem(OTA_LAST_CHECK_STORAGE_KEY).catch(() => null);
        const lastCheckedAtMs = stored ? Number.parseInt(stored, 10) || 0 : 0;
        const nowMs = Date.now();
        const res = await checkAndStageSilentOtaUpdate({
          bridge,
          platform: cfg.platform,
          nowMs,
          lastCheckedAtMs,
          cooldownMs: cfg.cooldownMs,
        });
        if (
          res.status === 'staged' ||
          res.status === 'up_to_date' ||
          res.status === 'rollback_applied'
        ) {
          await kvStore.setItem(OTA_LAST_CHECK_STORAGE_KEY, String(nowMs)).catch(() => {});
        }
      } finally {
        inflightRef.current = false;
      }
    };

    const initialTimer = setTimeout(() => {
      runSilentCheck().catch(() => {});
    }, 1500);

    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        runSilentCheck().catch(() => {});
      }
    });

    return () => {
      alive = false;
      clearTimeout(initialTimer);
      sub.remove();
    };
  }, []);
}
