import {
  OTA_MAX_BUNDLE_BYTES,
  OTA_MAX_PENDING_BOOTS,
  OTA_MAX_QUARANTINE_ENTRIES,
  buildCanonicalManifestPayload,
  isAllowedOtaHostForChannel,
  isRuntimeVersionCompatible,
  isValidReleaseId,
  isValidSha256,
  normalizeRuntimeVersion,
  type OtaChannel,
  type OtaManifest,
  type OtaPlatform,
  type OtaSignatureVerifier,
  type OtaStateSnapshot,
} from './otaTypes';

export type OtaValidationFailureReason =
  | 'missing_public_key'
  | 'invalid_pinned_host'
  | 'invalid_release_id'
  | 'invalid_manifest_seq'
  | 'invalid_published_at'
  | 'downgrade_replay_blocked'
  | 'platform_mismatch'
  | 'channel_mismatch'
  | 'runtime_version_mismatch'
  | 'quarantined_release'
  | 'invalid_bundle_url'
  | 'invalid_bundle_size'
  | 'invalid_sha256'
  | 'invalid_signature'
  | 'size_mismatch'
  | 'sha256_mismatch';

export type OtaValidationResult =
  | {ok: true}
  | {ok: false; reason: OtaValidationFailureReason};

export type OtaBootResolution = {
  loadReleaseId: string | null;
  bootedReleaseId: string | null;
  rolledBack: boolean;
  quarantinedReleaseId: string | null;
  nextState: OtaStateSnapshot;
};

export function createInitialOtaState(
  binaryFingerprint: string,
  runtimeVersion: string,
): OtaStateSnapshot {
  return {
    binaryFingerprint,
    runtimeVersion: normalizeRuntimeVersion(runtimeVersion),
    activeReleaseId: null,
    activeState: 'embedded',
    pendingBootCount: 0,
    lastConfirmedReleaseId: null,
    highestManifestSeq: 0,
    quarantinedReleaseIds: [],
  };
}

export function stagePendingReleaseState(
  prev: OtaStateSnapshot,
  releaseId: string,
  manifestSeq: number,
): OtaStateSnapshot {
  if (
    !isValidReleaseId(releaseId) ||
    !Number.isInteger(manifestSeq) ||
    manifestSeq <= prev.highestManifestSeq
  ) {
    return prev;
  }
  const preservedConfirmed =
    prev.activeState === 'confirmed' && prev.activeReleaseId
      ? prev.activeReleaseId
      : prev.lastConfirmedReleaseId;
  return {
    ...prev,
    activeReleaseId: releaseId,
    activeState: 'pending',
    pendingBootCount: 0,
    lastConfirmedReleaseId: preservedConfirmed,
    highestManifestSeq: manifestSeq,
  };
}

/**
 * [C-1] 오직 실제로 pending 번들이 1회 이상 부팅되었고(pendingBootCount >= 1)
 * 현재 프로세스가 로드한 bootedReleaseId가 activeReleaseId와 일치할 때만 confirmed로 승격한다.
 */
export function confirmOtaBootState(
  prev: OtaStateSnapshot,
  bootedReleaseId: string | null,
): OtaStateSnapshot {
  if (
    prev.activeState === 'pending' &&
    prev.activeReleaseId !== null &&
    prev.pendingBootCount >= 1 &&
    bootedReleaseId === prev.activeReleaseId
  ) {
    return {
      ...prev,
      activeState: 'confirmed',
      lastConfirmedReleaseId: prev.activeReleaseId,
      pendingBootCount: 0,
    };
  }
  return prev;
}

/**
 * [M-3] 원격 임베디드 롤백 시 lastConfirmedReleaseId 까지 함께 정리하고 highestManifestSeq를 갱신한다.
 */
export function applyEmbeddedRollbackState(
  prev: OtaStateSnapshot,
  manifestSeq: number,
): OtaStateSnapshot {
  return {
    ...prev,
    activeReleaseId: null,
    activeState: 'embedded',
    pendingBootCount: 0,
    lastConfirmedReleaseId: null,
    highestManifestSeq: Math.max(prev.highestManifestSeq, manifestSeq),
  };
}

function rollbackToFallback(
  state: OtaStateSnapshot,
  badReleaseId: string,
  bundleExists: (releaseId: string) => boolean,
): OtaBootResolution {
  const deduped = state.quarantinedReleaseIds.includes(badReleaseId)
    ? state.quarantinedReleaseIds
    : [...state.quarantinedReleaseIds, badReleaseId];
  const quarantinedReleaseIds = deduped.slice(-OTA_MAX_QUARANTINE_ENTRIES);

  const fallbackId = state.lastConfirmedReleaseId;
  if (
    fallbackId &&
    fallbackId !== badReleaseId &&
    isValidReleaseId(fallbackId) &&
    !quarantinedReleaseIds.includes(fallbackId) &&
    bundleExists(fallbackId)
  ) {
    return {
      loadReleaseId: fallbackId,
      bootedReleaseId: fallbackId,
      rolledBack: true,
      quarantinedReleaseId: badReleaseId,
      nextState: {
        ...state,
        activeReleaseId: fallbackId,
        activeState: 'confirmed',
        pendingBootCount: 0,
        quarantinedReleaseIds,
      },
    };
  }

  return {
    loadReleaseId: null,
    bootedReleaseId: null,
    rolledBack: true,
    quarantinedReleaseId: badReleaseId,
    nextState: {
      ...state,
      activeReleaseId: null,
      activeState: 'embedded',
      pendingBootCount: 0,
      lastConfirmedReleaseId: null,
      quarantinedReleaseIds,
    },
  };
}

/**
 * Android OtaBundleManager.kt 및 iOS OtaBundleManager.swift 와 동일한 2단계 부팅·크래시 롤백 상태 전이 함수.
 * [H-3] persistSucceeded=false(상태 저장 실패) 시 pending 번들을 로드하지 않고 즉시 내장 번들로 Fail-Closed 폴백.
 * [M-3] binaryFingerprint 또는 runtimeVersion 불일치 시 구 OTA 자동 무효화.
 */
export function resolveBootTarget(
  state: OtaStateSnapshot,
  env: {
    currentBinaryFingerprint: string;
    currentRuntimeVersion: string;
    bundleExists: (releaseId: string) => boolean;
    persistSucceeded?: boolean;
  },
): OtaBootResolution {
  const normCurrentRv = normalizeRuntimeVersion(env.currentRuntimeVersion);
  if (
    state.binaryFingerprint !== env.currentBinaryFingerprint ||
    normalizeRuntimeVersion(state.runtimeVersion) !== normCurrentRv
  ) {
    return {
      loadReleaseId: null,
      bootedReleaseId: null,
      rolledBack: false,
      quarantinedReleaseId: null,
      nextState: createInitialOtaState(env.currentBinaryFingerprint, normCurrentRv),
    };
  }

  const activeId = state.activeReleaseId;
  if (state.activeState === 'embedded' || !activeId) {
    return {
      loadReleaseId: null,
      bootedReleaseId: null,
      rolledBack: false,
      quarantinedReleaseId: null,
      nextState: state,
    };
  }

  if (
    !isValidReleaseId(activeId) ||
    state.quarantinedReleaseIds.includes(activeId) ||
    !env.bundleExists(activeId)
  ) {
    return rollbackToFallback(state, activeId, env.bundleExists);
  }

  if (state.activeState === 'pending') {
    if (state.pendingBootCount >= OTA_MAX_PENDING_BOOTS) {
      return rollbackToFallback(state, activeId, env.bundleExists);
    }
    if (env.persistSucceeded === false) {
      return {
        loadReleaseId: null,
        bootedReleaseId: null,
        rolledBack: false,
        quarantinedReleaseId: null,
        nextState: state,
      };
    }
    return {
      loadReleaseId: activeId,
      bootedReleaseId: activeId,
      rolledBack: false,
      quarantinedReleaseId: null,
      nextState: {
        ...state,
        pendingBootCount: state.pendingBootCount + 1,
      },
    };
  }

  return {
    loadReleaseId: activeId,
    bootedReleaseId: activeId,
    rolledBack: false,
    quarantinedReleaseId: null,
    nextState: state,
  };
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    // eslint-disable-next-line no-bitwise
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// [M-1] 비표준 포트 · userinfo · query · fragment 전면 차단
export function validateBundleUrlPinned(
  bundleUrl: string | undefined,
  bundlePath: string,
  allowedHost: string,
): boolean {
  if (!bundleUrl || !bundleUrl.startsWith('https://') || !allowedHost) {
    return false;
  }
  try {
    const parsed = new URL(bundleUrl);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === allowedHost.toLowerCase() &&
      (parsed.port === '' || parsed.port === '443') &&
      parsed.username === '' &&
      parsed.password === '' &&
      parsed.search === '' &&
      parsed.hash === '' &&
      parsed.pathname === bundlePath
    );
  } catch {
    return false;
  }
}

export function validateManifestFailClosed(opts: {
  manifest: OtaManifest;
  expectedPlatform: OtaPlatform;
  expectedChannel: OtaChannel;
  nativeRuntimeVersion: string;
  allowedHost: string;
  publicKeyPem: string;
  quarantinedReleaseIds: readonly string[];
  highestManifestSeq: number;
  downloadedSha256?: string;
  downloadedBytes?: number;
  verifySignature: OtaSignatureVerifier;
}): OtaValidationResult {
  const {manifest} = opts;

  if (!opts.publicKeyPem || !opts.publicKeyPem.includes('BEGIN PUBLIC KEY')) {
    return {ok: false, reason: 'missing_public_key'};
  }
  if (!isAllowedOtaHostForChannel(opts.expectedChannel, opts.allowedHost)) {
    return {ok: false, reason: 'invalid_pinned_host'};
  }
  if (!isValidReleaseId(manifest.releaseId)) {
    return {ok: false, reason: 'invalid_release_id'};
  }
  if (!Number.isInteger(manifest.manifestSeq) || manifest.manifestSeq <= 0) {
    return {ok: false, reason: 'invalid_manifest_seq'};
  }
  if (typeof manifest.publishedAt !== 'string' || !manifest.publishedAt.trim()) {
    return {ok: false, reason: 'invalid_published_at'};
  }
  if (manifest.manifestSeq <= opts.highestManifestSeq) {
    return {ok: false, reason: 'downgrade_replay_blocked'};
  }
  if (manifest.platform !== opts.expectedPlatform) {
    return {ok: false, reason: 'platform_mismatch'};
  }
  if (manifest.channel !== opts.expectedChannel) {
    return {ok: false, reason: 'channel_mismatch'};
  }
  if (
    !isRuntimeVersionCompatible(
      opts.nativeRuntimeVersion,
      manifest.minRuntimeVersion,
      manifest.runtimeVersion,
    )
  ) {
    return {ok: false, reason: 'runtime_version_mismatch'};
  }
  if (opts.quarantinedReleaseIds.includes(manifest.releaseId)) {
    return {ok: false, reason: 'quarantined_release'};
  }

  if (!manifest.rollbackToEmbedded) {
    const expectedFilename = opts.expectedPlatform === 'ios' ? 'main.jsbundle' : 'index.android.bundle';
    const expectedPath = `/bundles/${opts.expectedPlatform}/${opts.expectedChannel}/${manifest.releaseId}/${expectedFilename}`;
    if (
      manifest.bundlePath !== expectedPath ||
      !validateBundleUrlPinned(manifest.bundleUrl, expectedPath, opts.allowedHost)
    ) {
      return {ok: false, reason: 'invalid_bundle_url'};
    }
    if (
      !Number.isInteger(manifest.bundleSize) ||
      manifest.bundleSize <= 0 ||
      manifest.bundleSize > OTA_MAX_BUNDLE_BYTES
    ) {
      return {ok: false, reason: 'invalid_bundle_size'};
    }
    if (!isValidSha256(manifest.sha256)) {
      return {ok: false, reason: 'invalid_sha256'};
    }
  }

  const canonical = buildCanonicalManifestPayload(manifest);
  if (!manifest.signature || !opts.verifySignature(canonical, manifest.signature, opts.publicKeyPem)) {
    return {ok: false, reason: 'invalid_signature'};
  }

  if (!manifest.rollbackToEmbedded) {
    if (
      typeof opts.downloadedBytes === 'number' &&
      opts.downloadedBytes !== manifest.bundleSize
    ) {
      return {ok: false, reason: 'size_mismatch'};
    }
    if (typeof opts.downloadedSha256 === 'string') {
      if (!constantTimeHexEqual(opts.downloadedSha256.toLowerCase(), manifest.sha256.toLowerCase())) {
        return {ok: false, reason: 'sha256_mismatch'};
      }
    }
  }

  return {ok: true};
}
