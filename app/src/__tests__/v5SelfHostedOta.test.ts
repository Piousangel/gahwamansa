declare const __dirname: string;
type ByteChunk = {byteLength: number; toString(enc: 'base64' | 'utf8' | 'hex'): string};
const NodeBuffer: {from(input: string, enc: 'utf8' | 'base64'): ByteChunk} = require('buffer').Buffer;
const crypto: {
  createHash(alg: string): {update(d: string | ByteChunk): {digest(enc: 'hex'): string}};
  generateKeyPairSync(
    type: 'ec',
    options: {namedCurve: string; publicKeyEncoding: object; privateKeyEncoding: object},
  ): {publicKey: string; privateKey: string};
  sign(alg: string, data: ByteChunk, key: string): ByteChunk;
  verify(alg: string, data: ByteChunk, key: string, signature: ByteChunk): boolean;
} = require('crypto');
const fs: {
  existsSync(p: string): boolean;
  readFileSync(p: string, e: 'utf8'): string;
  statSync(p: string): {isFile(): boolean};
} = require('fs');
const path: {
  dirname(p: string): string;
  join(...p: string[]): string;
  relative(a: string, b: string): string;
  resolve(...p: string[]): string;
} = require('path');

import {
  OTA_CANONICAL_PREFIX,
  buildCanonicalManifestPayload,
  isAllowedOtaHostForChannel,
  isRuntimeVersionCompatible,
  isValidReleaseId,
  isValidSha256,
  normalizeRuntimeVersion,
  type OtaManifest,
  type OtaNativeBridge,
  type OtaStateSnapshot,
} from '../features/ota/otaTypes';
import {
  applyEmbeddedRollbackState,
  confirmOtaBootState,
  createInitialOtaState,
  resolveBootTarget,
  stagePendingReleaseState,
  validateManifestFailClosed,
} from '../features/ota/otaStateMachine';
import {
  DEFAULT_OTA_COOLDOWN_MS,
  OTA_STAGING_PINNED_HOST,
  OTA_STAGING_PINNED_PUBLIC_KEY_PEM,
  STAGING_OTA_COOLDOWN_MS,
  resolveOtaConfig,
} from '../features/ota/otaConfig';
import {
  checkAndStageSilentOtaUpdate,
  confirmOtaBootOnLaunch,
} from '../features/ota/otaUpdater';

const SRC_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(__dirname, '../../..');

function createEphemeralEcKeyPair() {
  // 런타임 메모리 전용 임시 P-256 키쌍 (파일 저장·커밋·로그 출력 0건)
  return crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
    publicKeyEncoding: {type: 'spki', format: 'pem'},
    privateKeyEncoding: {type: 'pkcs8', format: 'pem'},
  });
}

function signManifestWithPrivateKey(
  manifest: Omit<OtaManifest, 'signature'>,
  privateKeyPem: string,
): OtaManifest {
  const payload = buildCanonicalManifestPayload(manifest);
  const signature = crypto.sign('sha256', NodeBuffer.from(payload, 'utf8'), privateKeyPem).toString('base64');
  return {...manifest, signature};
}

function verifyCanonicalEcdsa(payload: string, signatureBase64: string, publicKeyPem: string): boolean {
  try {
    return crypto.verify(
      'sha256',
      NodeBuffer.from(payload, 'utf8'),
      publicKeyPem,
      NodeBuffer.from(signatureBase64, 'base64'),
    );
  } catch {
    return false;
  }
}

function sha256OfBuffer(buf: ByteChunk): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function resolveLocalModule(fromFile: string, spec: string): string | null {
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return c;
    }
  }
  return null;
}

function collectRuntimeGraph(entryFile: string): Set<string> {
  const visited = new Set<string>();
  const queue = [entryFile];
  const SPEC_RE =
    /(?:^|[;\n])\s*(?:import|export)\s+(?!type\b)(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|\brequire\(\s*['"]([^'"]+)['"]\s*\)|(?<![.\w$])import\(\s*['"`]([^'"`$]+)['"`]\s*\)/g;

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) {
      continue;
    }
    visited.add(current);
    const stripped = stripComments(fs.readFileSync(current, 'utf8'));
    for (const m of stripped.matchAll(SPEC_RE)) {
      const spec = m[1] ?? m[2] ?? m[3];
      if (!spec || !spec.startsWith('.')) {
        continue;
      }
      const target = resolveLocalModule(current, spec);
      if (target && !visited.has(target)) {
        queue.push(target);
      }
    }
  }
  return visited;
}

describe('v5 Phase 1.5: Bare RN 0.88.1 자체 호스팅 Cloudflare Workers/R2 원격 OTA (보안·롤백·무음 UX)', () => {
  test('ECDSA P-256 서명 · SHA-256 · H-1 경로순회(., ..) · H-2 2자리 SemVer · M-1 URL 강화 · L-1 다운그레이드 재전송 차단 (Fail-Closed)', () => {
    const {publicKey, privateKey} = createEphemeralEcKeyPair();
    const otherKey = createEphemeralEcKeyPair();
    const bundleBytes = NodeBuffer.from('console.log("gahwa-ota-bundle-v1");', 'utf8');
    const validSha = sha256OfBuffer(bundleBytes);

    const baseManifest: Omit<OtaManifest, 'signature'> = {
      releaseId: 'rel-20270102-001',
      manifestSeq: 100,
      publishedAt: '2027-01-02T08:00:00.000Z',
      platform: 'android',
      channel: 'production',
      runtimeVersion: '1.0.0',
      minRuntimeVersion: '1.0.0',
      rollbackToEmbedded: false,
      sha256: validSha,
      bundleSize: bundleBytes.byteLength,
      bundlePath: '/bundles/android/production/rel-20270102-001/index.android.bundle',
      bundleUrl: 'https://ota.gahwamansasung.kr/bundles/android/production/rel-20270102-001/index.android.bundle',
    };
    const signed = signManifestWithPrivateKey(baseManifest, privateKey);

    const canonical = buildCanonicalManifestPayload(baseManifest);
    expect(canonical.startsWith(`${OTA_CANONICAL_PREFIX}\n`)).toBe(true);
    expect(canonical).toContain('manifestSeq=100');
    expect(canonical).toContain('publishedAt=2027-01-02T08:00:00.000Z');

    // H-1: '.' / '..' / 점 포함 경로 순회 전면 금지
    expect(isValidReleaseId(signed.releaseId)).toBe(true);
    expect(isValidReleaseId('.')).toBe(false);
    expect(isValidReleaseId('..')).toBe(false);
    expect(isValidReleaseId('rel..bad')).toBe(false);
    expect(isValidReleaseId('rel.v1')).toBe(false);
    expect(isValidReleaseId('../escape')).toBe(false);

    // H-2: iOS MARKETING_VERSION '1.0' -> '1.0.0' 및 Android '1.0.0-staging' -> '1.0.0' 정규화 호환
    expect(normalizeRuntimeVersion('1.0')).toBe('1.0.0');
    expect(normalizeRuntimeVersion('1.0.0-staging')).toBe('1.0.0');
    expect(isRuntimeVersionCompatible('1.0', '1.0.0', '1.0.0')).toBe(true);
    expect(isRuntimeVersionCompatible('1.0.0-staging', '1.0.0', '1.0.0')).toBe(true);
    expect(isRuntimeVersionCompatible('1.0.0', '1.1.0', '1.0.0')).toBe(false);
    expect(isRuntimeVersionCompatible('1.0.0', '1.0.0', '1.1.0')).toBe(false);
    expect(isValidSha256(validSha)).toBe(true);

    // 1) 정상 서명 + 정상 SHA-256 + 정상 runtimeVersion + 정상 호스트 + 단조 seq -> PASS
    const pass = validateManifestFailClosed({
      manifest: signed,
      expectedPlatform: 'android',
      expectedChannel: 'production',
      nativeRuntimeVersion: '1.0.0',
      allowedHost: 'ota.gahwamansasung.kr',
      publicKeyPem: publicKey,
      quarantinedReleaseIds: [],
      highestManifestSeq: 99,
      downloadedSha256: validSha,
      downloadedBytes: bundleBytes.byteLength,
      verifySignature: verifyCanonicalEcdsa,
    });
    expect(pass).toEqual({ok: true});

    // L-1: 구 서명 매니페스트 다운그레이드 재전송(manifestSeq <= highestManifestSeq) 차단
    expect(
      validateManifestFailClosed({
        manifest: signed,
        expectedPlatform: 'android',
        expectedChannel: 'production',
        nativeRuntimeVersion: '1.0.0',
        allowedHost: 'ota.gahwamansasung.kr',
        publicKeyPem: publicKey,
        quarantinedReleaseIds: [],
        highestManifestSeq: 100,
        downloadedSha256: validSha,
        downloadedBytes: bundleBytes.byteLength,
        verifySignature: verifyCanonicalEcdsa,
      }),
    ).toEqual({ok: false, reason: 'downgrade_replay_blocked'});

    // 2) 서명 변조(다른 키) -> FAIL-CLOSED
    const wrongKeySigned = signManifestWithPrivateKey(baseManifest, otherKey.privateKey);
    expect(
      validateManifestFailClosed({
        manifest: wrongKeySigned,
        expectedPlatform: 'android',
        expectedChannel: 'production',
        nativeRuntimeVersion: '1.0.0',
        allowedHost: 'ota.gahwamansasung.kr',
        publicKeyPem: publicKey,
        quarantinedReleaseIds: [],
        highestManifestSeq: 0,
        downloadedSha256: validSha,
        downloadedBytes: bundleBytes.byteLength,
        verifySignature: verifyCanonicalEcdsa,
      }),
    ).toEqual({ok: false, reason: 'invalid_signature'});

    // 3) 매니페스트 필드 변조(publishedAt/releaseId 변경 후 기존 서명 재사용) -> FAIL-CLOSED
    expect(
      validateManifestFailClosed({
        manifest: {...signed, publishedAt: '2027-01-03T00:00:00.000Z'},
        expectedPlatform: 'android',
        expectedChannel: 'production',
        nativeRuntimeVersion: '1.0.0',
        allowedHost: 'ota.gahwamansasung.kr',
        publicKeyPem: publicKey,
        quarantinedReleaseIds: [],
        highestManifestSeq: 0,
        downloadedSha256: validSha,
        downloadedBytes: bundleBytes.byteLength,
        verifySignature: verifyCanonicalEcdsa,
      }),
    ).toEqual({ok: false, reason: 'invalid_signature'});

    // 4) 번들 바이트 변조(SHA-256 불일치) -> FAIL-CLOSED
    const tamperedBytes = NodeBuffer.from('console.log("tampered");', 'utf8');
    expect(
      validateManifestFailClosed({
        manifest: signed,
        expectedPlatform: 'android',
        expectedChannel: 'production',
        nativeRuntimeVersion: '1.0.0',
        allowedHost: 'ota.gahwamansasung.kr',
        publicKeyPem: publicKey,
        quarantinedReleaseIds: [],
        highestManifestSeq: 0,
        downloadedSha256: sha256OfBuffer(tamperedBytes),
        downloadedBytes: bundleBytes.byteLength,
        verifySignature: verifyCanonicalEcdsa,
      }),
    ).toEqual({ok: false, reason: 'sha256_mismatch'});

    // 5) M-1: 비표준 포트 / userinfo / query / fragment 포함 URL 전면 차단
    for (const badUrl of [
      'https://evil.example.com/bundles/android/production/rel-20270102-001/index.android.bundle',
      'https://ota.gahwamansasung.kr:8443/bundles/android/production/rel-20270102-001/index.android.bundle',
      'https://attacker@ota.gahwamansasung.kr/bundles/android/production/rel-20270102-001/index.android.bundle',
      'https://ota.gahwamansasung.kr/bundles/android/production/rel-20270102-001/index.android.bundle?x=1',
      'https://ota.gahwamansasung.kr/bundles/android/production/rel-20270102-001/index.android.bundle#frag',
    ]) {
      expect(
        validateManifestFailClosed({
          manifest: {...signed, bundleUrl: badUrl},
          expectedPlatform: 'android',
          expectedChannel: 'production',
          nativeRuntimeVersion: '1.0.0',
          allowedHost: 'ota.gahwamansasung.kr',
          publicKeyPem: publicKey,
          quarantinedReleaseIds: [],
          highestManifestSeq: 0,
          downloadedSha256: validSha,
          downloadedBytes: bundleBytes.byteLength,
          verifySignature: verifyCanonicalEcdsa,
        }),
      ).toEqual({ok: false, reason: 'invalid_bundle_url'});
    }

    // 6) 공개키 미설정 시 Fail-Closed 차단
    expect(
      validateManifestFailClosed({
        manifest: signed,
        expectedPlatform: 'android',
        expectedChannel: 'production',
        nativeRuntimeVersion: '1.0.0',
        allowedHost: 'ota.gahwamansasung.kr',
        publicKeyPem: '',
        quarantinedReleaseIds: [],
        highestManifestSeq: 0,
        downloadedSha256: validSha,
        downloadedBytes: bundleBytes.byteLength,
        verifySignature: verifyCanonicalEcdsa,
      }),
    ).toEqual({ok: false, reason: 'missing_public_key'});
  });

  test('C-1·H-3·M-3 크래시 자동 롤백 상태 머신: pendingBootCount==0 조기 확정 전면 차단, 미확정 크래시 롤백, 저장 실패 Fail-Closed, runtimeVersion 불일치 초기화, 롤백 시 lastConfirmedReleaseId 정리', () => {
    const existingBundles = new Set<string>(['rel-good-1', 'rel-bad-2']);
    const initial: OtaStateSnapshot = createInitialOtaState('1.0.0:150', '1.0.0');

    // Step 1: rel-good-1 스테이징 직후(pendingBootCount === 0, 아직 구 번들/내장 번들 실행 중)
    // C-1 회귀 방지: Activity 재생성·AppRoot 재마운트로 confirmOtaBoot()가 재호출되어도 절대 승격되지 않는다!
    const stagedGood = stagePendingReleaseState(initial, 'rel-good-1', 101);
    expect(stagedGood.activeState).toBe('pending');
    expect(stagedGood.pendingBootCount).toBe(0);
    expect(stagedGood.highestManifestSeq).toBe(101);

    const prematureConfirmNullBoot = confirmOtaBootState(stagedGood, null);
    expect(prematureConfirmNullBoot.activeState).toBe('pending');
    expect(prematureConfirmNullBoot.lastConfirmedReleaseId).toBeNull();

    const prematureConfirmEvenMatchingId = confirmOtaBootState(stagedGood, 'rel-good-1');
    expect(prematureConfirmEvenMatchingId.activeState).toBe('pending');
    expect(prematureConfirmEvenMatchingId.lastConfirmedReleaseId).toBeNull();

    // H-3 회귀 방지: pendingBootCount=1 저장 실패 시 pending 번들 로드 금지(내장/직전 정상 번들로 Fail-Closed)
    const writeFailBoot = resolveBootTarget(stagedGood, {
      currentBinaryFingerprint: '1.0.0:150',
      currentRuntimeVersion: '1.0.0',
      bundleExists: id => existingBundles.has(id),
      persistSucceeded: false,
    });
    expect(writeFailBoot.loadReleaseId).toBeNull();
    expect(writeFailBoot.bootedReleaseId).toBeNull();

    // 정상 부팅 1회 -> pendingBootCount=1 & bootedReleaseId='rel-good-1' -> JS confirmOtaBoot() 성공 -> confirmed 승격
    const bootGood = resolveBootTarget(stagedGood, {
      currentBinaryFingerprint: '1.0.0:150',
      currentRuntimeVersion: '1.0.0',
      bundleExists: id => existingBundles.has(id),
    });
    expect(bootGood.loadReleaseId).toBe('rel-good-1');
    expect(bootGood.bootedReleaseId).toBe('rel-good-1');
    expect(bootGood.nextState.pendingBootCount).toBe(1);

    // bootedReleaseId 불일치 시에도 승격 금지
    expect(confirmOtaBootState(bootGood.nextState, 'rel-other').activeState).toBe('pending');

    const confirmedGood = confirmOtaBootState(bootGood.nextState, bootGood.bootedReleaseId);
    expect(confirmedGood.activeState).toBe('confirmed');
    expect(confirmedGood.lastConfirmedReleaseId).toBe('rel-good-1');
    expect(confirmedGood.pendingBootCount).toBe(0);

    // Step 2: rel-bad-2 스테이징 -> 같은 프로세스(bootedReleaseId='rel-good-1')에서 confirm 재호출돼도 승격 거부!
    const stagedBad = stagePendingReleaseState(confirmedGood, 'rel-bad-2', 102);
    const sameProcessReconfirm = confirmOtaBootState(stagedBad, 'rel-good-1');
    expect(sameProcessReconfirm.activeState).toBe('pending');
    expect(sameProcessReconfirm.lastConfirmedReleaseId).toBe('rel-good-1');

    // 다음 콜드부트에서 rel-bad-2 실행(크래시로 confirm 미호출) -> 재부팅 시 자동 격리 & rel-good-1 복귀
    const crashBootAttempt = resolveBootTarget(stagedBad, {
      currentBinaryFingerprint: '1.0.0:150',
      currentRuntimeVersion: '1.0.0',
      bundleExists: id => existingBundles.has(id),
    });
    expect(crashBootAttempt.loadReleaseId).toBe('rel-bad-2');
    expect(crashBootAttempt.nextState.pendingBootCount).toBe(1);

    const recoveryBoot = resolveBootTarget(crashBootAttempt.nextState, {
      currentBinaryFingerprint: '1.0.0:150',
      currentRuntimeVersion: '1.0.0',
      bundleExists: id => existingBundles.has(id),
    });
    expect(recoveryBoot.rolledBack).toBe(true);
    expect(recoveryBoot.quarantinedReleaseId).toBe('rel-bad-2');
    expect(recoveryBoot.loadReleaseId).toBe('rel-good-1');
    expect(recoveryBoot.nextState.activeReleaseId).toBe('rel-good-1');
    expect(recoveryBoot.nextState.activeState).toBe('confirmed');
    expect(recoveryBoot.nextState.quarantinedReleaseIds).toContain('rel-bad-2');

    // M-3 회귀 방지: binaryFingerprint 같더라도 runtimeVersion 불일치 시 구 OTA 자동 무효화
    const rvMismatchBoot = resolveBootTarget(confirmedGood, {
      currentBinaryFingerprint: '1.0.0:150',
      currentRuntimeVersion: '1.1.0',
      bundleExists: () => true,
    });
    expect(rvMismatchBoot.loadReleaseId).toBeNull();
    expect(rvMismatchBoot.nextState.activeState).toBe('embedded');

    // M-3 회귀 방지: applyEmbeddedRollbackState 시 lastConfirmedReleaseId 까지 null 정리 + highestManifestSeq 갱신
    const remoteRollback = applyEmbeddedRollbackState(confirmedGood, 105);
    expect(remoteRollback.activeReleaseId).toBeNull();
    expect(remoteRollback.lastConfirmedReleaseId).toBeNull();
    expect(remoteRollback.activeState).toBe('embedded');
    expect(remoteRollback.highestManifestSeq).toBe(105);
  });

  test('C-2 JS 브리지 신뢰 경계: JS는 publicKeyPem·allowedHost를 네이티브에 전달하지 않으며 네이티브 핀닝 상태(otaConfigured·allowedHost·channel)만 따른다', async () => {
    const {privateKey} = createEphemeralEcKeyPair();
    const bundleBytes = NodeBuffer.from('console.log("silent-ota");', 'utf8');
    const signed = signManifestWithPrivateKey(
      {
        releaseId: 'rel-20270102-002',
        manifestSeq: 200,
        publishedAt: '2027-01-02T08:10:00.000Z',
        platform: 'ios',
        channel: 'production',
        runtimeVersion: '1.0.0',
        minRuntimeVersion: '1.0.0',
        rollbackToEmbedded: false,
        sha256: sha256OfBuffer(bundleBytes),
        bundleSize: bundleBytes.byteLength,
        bundlePath: '/bundles/ios/production/rel-20270102-002/main.jsbundle',
        bundleUrl: 'https://ota.gahwamansasung.kr/bundles/ios/production/rel-20270102-002/main.jsbundle',
      },
      privateKey,
    );

    const stagedPayloads: Array<Record<string, unknown>> = [];
    const bridge: OtaNativeBridge = {
      getBootStatus: jest.fn(async () => ({
        activeReleaseId: null,
        activeState: 'embedded' as const,
        runtimeVersion: '1.0.0',
        channel: 'production' as const,
        allowedHost: 'ota.gahwamansasung.kr',
        otaConfigured: true,
        highestManifestSeq: 0,
        quarantinedReleaseIds: [],
        rolledBack: false,
      })),
      confirmOtaBoot: jest.fn(async () => ({
        activeReleaseId: null,
        activeState: 'embedded' as const,
        runtimeVersion: '1.0.0',
        channel: 'production' as const,
        allowedHost: 'ota.gahwamansasung.kr',
        otaConfigured: true,
        highestManifestSeq: 0,
        quarantinedReleaseIds: [],
        rolledBack: false,
      })),
      stageSignedBundle: jest.fn(async params => {
        stagedPayloads.push(params as unknown as Record<string, unknown>);
        return {staged: true, releaseId: signed.releaseId};
      }),
      applySignedRollback: jest.fn(async () => ({applied: true})),
    };

    const bootConfirmed = await confirmOtaBootOnLaunch(bridge);
    expect(bootConfirmed?.activeState).toBe('embedded');
    expect(bridge.confirmOtaBoot).toHaveBeenCalledTimes(1);

    const fetchedCalls: Array<{url: string; init?: RequestInit}> = [];
    const fetchMock = jest.fn(async (url: string, init?: RequestInit) => {
      fetchedCalls.push({url, init});
      return {status: 200, ok: true, json: async () => signed};
    });

    const stagedRes = await checkAndStageSilentOtaUpdate({
      bridge,
      platform: 'ios',
      nowMs: 1_000_000,
      lastCheckedAtMs: 0,
      cooldownMs: 60_000,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(stagedRes.status).toBe('staged');
    expect(stagedPayloads).toHaveLength(1);
    // C-2: JS 브리지 호출 인자에 publicKeyPem · allowedHost 가 절대 포함되지 않는다
    expect(stagedPayloads[0]).not.toHaveProperty('publicKeyPem');
    expect(stagedPayloads[0]).not.toHaveProperty('allowedHost');
    expect(stagedPayloads[0].manifestSeq).toBe(200);
    expect(fetchedCalls[0].url).toBe(
      'https://ota.gahwamansasung.kr/api/v1/manifest?platform=ios&channel=production&runtimeVersion=1.0.0',
    );
    expect(fetchedCalls[0].init?.credentials).toBe('omit');
    expect(JSON.stringify(fetchedCalls[0].init?.headers ?? {})).not.toMatch(/authorization|cookie|device|family|user/i);

    // C-2: 네이티브 공개키 미핀닝(otaConfigured=false) 시 네트워크 요청 0회 Fail-Closed 중단
    const unconfiguredBridge: OtaNativeBridge = {
      ...bridge,
      getBootStatus: jest.fn(async () => ({
        activeReleaseId: null,
        activeState: 'embedded' as const,
        runtimeVersion: '1.0.0',
        channel: 'production' as const,
        allowedHost: 'ota.gahwamansasung.kr',
        otaConfigured: false,
        highestManifestSeq: 0,
        quarantinedReleaseIds: [],
        rolledBack: false,
      })),
    };
    const disabledRes = await checkAndStageSilentOtaUpdate({
      bridge: unconfiguredBridge,
      platform: 'ios',
      nowMs: 2_000_000,
      lastCheckedAtMs: 0,
      cooldownMs: 60_000,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(disabledRes.status).toBe('disabled');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 204 최신 상태 및 네트워크 오류 무음 흡수
    const upToDateRes = await checkAndStageSilentOtaUpdate({
      bridge,
      platform: 'ios',
      nowMs: 3_000_000,
      lastCheckedAtMs: 0,
      cooldownMs: 60_000,
      fetchImpl: (async () => ({status: 204, ok: true, json: async () => null})) as unknown as typeof fetch,
    });
    expect(upToDateRes.status).toBe('up_to_date');

    const errRes = await checkAndStageSilentOtaUpdate({
      bridge,
      platform: 'ios',
      nowMs: 4_000_000,
      lastCheckedAtMs: 0,
      cooldownMs: 60_000,
      fetchImpl: (async () => {
        throw new Error('network offline');
      }) as unknown as typeof fetch,
    });
    expect(errRes.status).toBe('ignored_error');
  });

  test('네이티브 Android/iOS 보안 피닝(C-1..L-2) 계약 및 ParentStack 업데이트 UI·기술문구·페이월 0건 불변식', () => {
    const mainAppKt = fs.readFileSync(
      path.join(REPO_ROOT, 'app/android/app/src/main/java/com/bumojasik/app/MainApplication.kt'),
      'utf8',
    );
    const androidOtaMgr = fs.readFileSync(
      path.join(REPO_ROOT, 'app/android/app/src/main/java/com/bumojasik/app/ota/OtaBundleManager.kt'),
      'utf8',
    );
    const androidOtaMod = fs.readFileSync(
      path.join(REPO_ROOT, 'app/android/app/src/main/java/com/bumojasik/app/ota/OtaModule.kt'),
      'utf8',
    );
    expect(mainAppKt).toContain('OtaPackage()');
    expect(mainAppKt).toContain('jsBundleFilePath = getJSBundleFile()');
    // C-1, C-2, H-1, H-3, M-1, M-2, L-1, L-2 Android 네이티브 불변식
    expect(androidOtaMgr).toContain('bootedReleaseId');
    expect(androidOtaMgr).toContain('pendingBootCount >= 1');
    expect(androidOtaMgr).toContain('PINNED_PUBLIC_KEY_PEM');
    expect(androidOtaMgr).toContain('PINNED_ALLOWED_HOST');
    expect(androidOtaMgr).toContain('pinnedChannel()');
    expect(androidOtaMgr).toContain('^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$');
    expect(androidOtaMgr).toContain('canonicalPath');
    expect(androidOtaMgr).toContain('bootResolved');
    expect(androidOtaMgr).toContain('ECPublicKey');
    expect(androidOtaMgr).toContain('highestManifestSeq');
    expect(androidOtaMod).not.toContain('publicKeyPem');
    expect(androidOtaMod).not.toContain('params.getString("allowedHost")');

    const sceneDelegate = fs.readFileSync(
      path.join(REPO_ROOT, 'app/ios/BumoJasik/SceneDelegate.swift'),
      'utf8',
    );
    const iosOtaMgr = fs.readFileSync(
      path.join(REPO_ROOT, 'app/ios/BumoJasik/OtaBundleManager.swift'),
      'utf8',
    );
    const iosOtaMod = fs.readFileSync(
      path.join(REPO_ROOT, 'app/ios/BumoJasik/OtaModule.swift'),
      'utf8',
    );
    const pbxproj = fs.readFileSync(
      path.join(REPO_ROOT, 'app/ios/BumoJasik.xcodeproj/project.pbxproj'),
      'utf8',
    );
    expect(sceneDelegate).toContain('OtaBundleManager.shared.resolveBundleURL()');
    // C-1, C-2, H-1, H-2, H-3, M-1, M-2, L-1 iOS 네이티브 불변식
    expect(iosOtaMgr).toContain('bootedReleaseId');
    expect(iosOtaMgr).toContain('pendingBootCount >= 1');
    expect(iosOtaMgr).toContain('pinnedPublicKeyPem');
    expect(iosOtaMgr).toContain('pinnedAllowedHost');
    expect(iosOtaMgr).toContain('pinnedChannel()');
    expect(iosOtaMgr).toContain('^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$');
    expect(iosOtaMgr).toContain('standardizedFileURL');
    expect(iosOtaMgr).toContain('bootResolved');
    expect(iosOtaMgr).toContain('guard let http = downloadTask.response as? HTTPURLResponse, http.statusCode == 200');
    expect(iosOtaMgr).toContain('replaceItemAt');
    expect(iosOtaMgr).toContain('highestManifestSeq');
    expect(iosOtaMod).not.toContain('publicKeyPem');
    expect(iosOtaMod).not.toContain('params["allowedHost"]');
    // H-2: Xcode MARKETING_VERSION 1.0.0 일치 확인
    expect(pbxproj).toContain('MARKETING_VERSION = 1.0.0;');
    expect(pbxproj).not.toContain('MARKETING_VERSION = 1.0;');

    // app/package.json 외부 OTA 3P 의존성 0개
    const pkgJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'app/package.json'), 'utf8'));
    expect(pkgJson.dependencies['@hot-updater/react-native']).toBeUndefined();

    // ParentStack BFS: 업데이트 UI/기술문구/결제 문구 0건
    const parentVisited = collectRuntimeGraph(path.join(SRC_ROOT, 'app/ParentStack.tsx'));
    const parentRelFiles = Array.from(parentVisited).map(f => path.relative(SRC_ROOT, f));
    expect(parentRelFiles.filter(f => f.startsWith('features/ota/'))).toEqual([]);

    const FORBIDDEN_SENIOR_OTA_PATTERNS: Array<{label: string; re: RegExp}> = [
      {label: '업데이트 중', re: /업데이트\s*중/},
      {label: '업데이트가 있습니다', re: /업데이트가\s*있습니다/},
      {label: '새 버전 설치', re: /새\s*버전\s*설치/},
      {label: '재시작해 주세요', re: /재시작해\s*주세요/},
      {label: '번들 다운로드', re: /번들\s*다운로드/},
      {label: 'OTA', re: /\bOTA\b/},
      {label: '결제', re: /결제/},
      {label: '구독', re: /구독/},
      {label: '₩2,900', re: /₩2,900/},
    ];
    const violations: string[] = [];
    for (const file of parentVisited) {
      const rel = path.relative(SRC_ROOT, file);
      if (!/\.tsx?$/.test(rel)) {
        continue;
      }
      const code = stripComments(fs.readFileSync(file, 'utf8'));
      for (const {label, re} of FORBIDDEN_SENIOR_OTA_PATTERNS) {
        if (re.test(code)) {
          violations.push(`${rel}:${label}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  test('Phase 1.5b: staging vs production 네이티브 호스트 핀닝 Fail-Closed (production workers.dev 차단 · staging 핀닝 workers.dev만 허용 · Android/iOS 슬롯 계약)', async () => {
    const {publicKey, privateKey} = createEphemeralEcKeyPair();
    const bundleBytes = NodeBuffer.from('console.log("gahwa-staging-kv");', 'utf8');
    const validSha = sha256OfBuffer(bundleBytes);
    const pinnedStagingHost = 'gahwa-ota-worker.gahwa-staging-acct.workers.dev';

    // 1) 채널별 호스트 화이트리스트 Fail-Closed 검증
    expect(isAllowedOtaHostForChannel('production', 'ota.gahwamansasung.kr')).toBe(true);
    expect(isAllowedOtaHostForChannel('production', pinnedStagingHost)).toBe(false);
    expect(isAllowedOtaHostForChannel('production', 'gahwa-ota-worker-staging.acct.workers.dev')).toBe(false);
    expect(isAllowedOtaHostForChannel('production', '')).toBe(false);
    expect(isAllowedOtaHostForChannel('production', 'https://ota.gahwamansasung.kr')).toBe(false);
    expect(isAllowedOtaHostForChannel('production', 'http://ota.gahwamansasung.kr')).toBe(false);

    expect(isAllowedOtaHostForChannel('staging', pinnedStagingHost)).toBe(true);
    expect(isAllowedOtaHostForChannel('staging', 'gahwa-ota-worker-staging.acct.workers.dev')).toBe(true);
    expect(isAllowedOtaHostForChannel('staging', '')).toBe(false);
    expect(isAllowedOtaHostForChannel('staging', 'ota.gahwamansasung.kr')).toBe(false);
    expect(isAllowedOtaHostForChannel('staging', 'evil.workers.dev')).toBe(false);
    expect(isAllowedOtaHostForChannel('staging', `https://${pinnedStagingHost}`)).toBe(false);
    expect(isAllowedOtaHostForChannel('staging', `http://${pinnedStagingHost}`)).toBe(false);
    expect(isAllowedOtaHostForChannel('staging', `${pinnedStagingHost}:443`)).toBe(false);
    expect(isAllowedOtaHostForChannel('staging', '*.workers.dev')).toBe(false);

    // 2) 상태 머신 Fail-Closed 검증: production에서 workers.dev 혼입 거부 / staging 핀닝 호스트만 통과
    const stagingManifest = signManifestWithPrivateKey(
      {
        releaseId: 'rel-20270102-stg1',
        manifestSeq: 300,
        publishedAt: '2027-01-02T09:00:00.000Z',
        platform: 'android',
        channel: 'staging',
        runtimeVersion: '1.0.0',
        minRuntimeVersion: '1.0.0',
        rollbackToEmbedded: false,
        sha256: validSha,
        bundleSize: bundleBytes.byteLength,
        bundlePath: '/bundles/android/staging/rel-20270102-stg1/index.android.bundle',
        bundleUrl: `https://${pinnedStagingHost}/bundles/android/staging/rel-20270102-stg1/index.android.bundle`,
      },
      privateKey,
    );

    expect(
      validateManifestFailClosed({
        manifest: stagingManifest,
        expectedPlatform: 'android',
        expectedChannel: 'staging',
        nativeRuntimeVersion: '1.0.0-staging',
        allowedHost: pinnedStagingHost,
        publicKeyPem: publicKey,
        quarantinedReleaseIds: [],
        highestManifestSeq: 0,
        downloadedSha256: validSha,
        downloadedBytes: bundleBytes.byteLength,
        verifySignature: verifyCanonicalEcdsa,
      }),
    ).toEqual({ok: true});

    // staging 미설정(빈 문자열) -> Fail-Closed
    expect(
      validateManifestFailClosed({
        manifest: stagingManifest,
        expectedPlatform: 'android',
        expectedChannel: 'staging',
        nativeRuntimeVersion: '1.0.0-staging',
        allowedHost: '',
        publicKeyPem: publicKey,
        quarantinedReleaseIds: [],
        highestManifestSeq: 0,
        downloadedSha256: validSha,
        downloadedBytes: bundleBytes.byteLength,
        verifySignature: verifyCanonicalEcdsa,
      }),
    ).toEqual({ok: false, reason: 'invalid_pinned_host'});

    // staging 비HTTPS URL 거부
    expect(
      validateManifestFailClosed({
        manifest: {
          ...stagingManifest,
          bundleUrl: `http://${pinnedStagingHost}/bundles/android/staging/rel-20270102-stg1/index.android.bundle`,
        },
        expectedPlatform: 'android',
        expectedChannel: 'staging',
        nativeRuntimeVersion: '1.0.0-staging',
        allowedHost: pinnedStagingHost,
        publicKeyPem: publicKey,
        quarantinedReleaseIds: [],
        highestManifestSeq: 0,
        downloadedSha256: validSha,
        downloadedBytes: bundleBytes.byteLength,
        verifySignature: verifyCanonicalEcdsa,
      }),
    ).toEqual({ok: false, reason: 'invalid_bundle_url'});

    // staging 다른 workers.dev 서브도메인 거부
    expect(
      validateManifestFailClosed({
        manifest: {
          ...stagingManifest,
          bundleUrl: 'https://gahwa-ota-worker.other-acct.workers.dev/bundles/android/staging/rel-20270102-stg1/index.android.bundle',
        },
        expectedPlatform: 'android',
        expectedChannel: 'staging',
        nativeRuntimeVersion: '1.0.0-staging',
        allowedHost: pinnedStagingHost,
        publicKeyPem: publicKey,
        quarantinedReleaseIds: [],
        highestManifestSeq: 0,
        downloadedSha256: validSha,
        downloadedBytes: bundleBytes.byteLength,
        verifySignature: verifyCanonicalEcdsa,
      }),
    ).toEqual({ok: false, reason: 'invalid_bundle_url'});

    // production에서 workers.dev 혼입 거부
    const prodManifest = signManifestWithPrivateKey(
      {
        releaseId: 'rel-20270102-prod1',
        manifestSeq: 301,
        publishedAt: '2027-01-02T09:01:00.000Z',
        platform: 'android',
        channel: 'production',
        runtimeVersion: '1.0.0',
        minRuntimeVersion: '1.0.0',
        rollbackToEmbedded: false,
        sha256: validSha,
        bundleSize: bundleBytes.byteLength,
        bundlePath: '/bundles/android/production/rel-20270102-prod1/index.android.bundle',
        bundleUrl: `https://${pinnedStagingHost}/bundles/android/production/rel-20270102-prod1/index.android.bundle`,
      },
      privateKey,
    );
    expect(
      validateManifestFailClosed({
        manifest: prodManifest,
        expectedPlatform: 'android',
        expectedChannel: 'production',
        nativeRuntimeVersion: '1.0.0',
        allowedHost: pinnedStagingHost,
        publicKeyPem: publicKey,
        quarantinedReleaseIds: [],
        highestManifestSeq: 0,
        downloadedSha256: validSha,
        downloadedBytes: bundleBytes.byteLength,
        verifySignature: verifyCanonicalEcdsa,
      }),
    ).toEqual({ok: false, reason: 'invalid_pinned_host'});

    // 3) 업데이터 레벨: production + workers.dev 혼입 시 네트워크 호출 0건 Fail-Closed
    const fetchSpy = jest.fn(async () => ({status: 200, ok: true, json: async () => stagingManifest}));
    const pollutedProdBridge: OtaNativeBridge = {
      getBootStatus: jest.fn(async () => ({
        activeReleaseId: null,
        activeState: 'embedded' as const,
        runtimeVersion: '1.0.0',
        channel: 'production' as const,
        allowedHost: pinnedStagingHost,
        otaConfigured: true,
        highestManifestSeq: 0,
        quarantinedReleaseIds: [],
        rolledBack: false,
      })),
      confirmOtaBoot: jest.fn(),
      stageSignedBundle: jest.fn(),
      applySignedRollback: jest.fn(),
    };
    const prodBlocked = await checkAndStageSilentOtaUpdate({
      bridge: pollutedProdBridge,
      platform: 'android',
      nowMs: 1_000_000,
      lastCheckedAtMs: 0,
      cooldownMs: 60_000,
      fetchImpl: fetchSpy as unknown as typeof fetch,
    });
    expect(prodBlocked).toEqual({status: 'disabled'});
    expect(fetchSpy).toHaveBeenCalledTimes(0);

    // staging 핀닝 호스트 정상 요청 & 스테이징 (JS 브리지 인자에 allowedHost/publicKeyPem 0건)
    const stagedBridge: OtaNativeBridge = {
      getBootStatus: jest.fn(async () => ({
        activeReleaseId: null,
        activeState: 'embedded' as const,
        runtimeVersion: '1.0.0',
        channel: 'staging' as const,
        allowedHost: pinnedStagingHost,
        otaConfigured: true,
        highestManifestSeq: 0,
        quarantinedReleaseIds: [],
        rolledBack: false,
      })),
      confirmOtaBoot: jest.fn(),
      stageSignedBundle: jest.fn(async () => ({staged: true, releaseId: stagingManifest.releaseId})),
      applySignedRollback: jest.fn(),
    };
    const stgOk = await checkAndStageSilentOtaUpdate({
      bridge: stagedBridge,
      platform: 'android',
      nowMs: 2_000_000,
      lastCheckedAtMs: 0,
      cooldownMs: 60_000,
      fetchImpl: fetchSpy as unknown as typeof fetch,
    });
    expect(stgOk).toEqual({status: 'staged', releaseId: 'rel-20270102-stg1'});
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // 4) Android Gradle / Kotlin & iOS Info.plist / Swift 컴파일 타임 핀닝 슬롯 계약 확인
    const androidGradle = fs.readFileSync(path.join(REPO_ROOT, 'app/android/app/build.gradle'), 'utf8');
    const androidOtaMgr = fs.readFileSync(
      path.join(REPO_ROOT, 'app/android/app/src/main/java/com/bumojasik/app/ota/OtaBundleManager.kt'),
      'utf8',
    );
    const iosInfoPlist = fs.readFileSync(path.join(REPO_ROOT, 'app/ios/BumoJasik/Info.plist'), 'utf8');
    const iosOtaMgr = fs.readFileSync(path.join(REPO_ROOT, 'app/ios/BumoJasik/OtaBundleManager.swift'), 'utf8');

    expect(androidGradle).toContain('OTA_ALLOWED_HOST');
    expect(androidGradle).toContain('OTA_PUBLIC_KEY_PEM');
    expect(androidGradle).toContain('GAHWA_OTA_STAGING_HOST');
    expect(androidGradle).toContain('ota.gahwamansasung.kr');
    expect(androidGradle).toContain(OTA_STAGING_PINNED_HOST);
    expect(androidGradle).toContain('MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEhaje/PcNPkacgzc/Tb8KBYewgzme');
    expect(androidOtaMgr).toContain('resolvePinnedAllowedHost');
    expect(androidOtaMgr).toContain('PRODUCTION_ALLOWED_HOST');
    expect(androidOtaMgr).toContain('BuildConfig.OTA_ALLOWED_HOST');
    expect(androidOtaMgr).toContain('BuildConfig.OTA_PUBLIC_KEY_PEM');
    expect(androidOtaMgr).toContain('.workers.dev');

    expect(iosInfoPlist).toContain('<key>GahwaOtaChannel</key>');
    expect(iosInfoPlist).toContain('<key>GahwaOtaAllowedHost</key>');
    expect(iosInfoPlist).toContain('<key>GahwaOtaPublicKeyPem</key>');
    expect(iosInfoPlist).toContain('<key>GahwaOtaStagingAllowedHost</key>');
    expect(iosInfoPlist).toContain('<key>GahwaOtaStagingPublicKeyPem</key>');
    expect(iosInfoPlist).toContain(OTA_STAGING_PINNED_HOST);
    expect(iosInfoPlist).toContain('MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEhaje/PcNPkacgzc/Tb8KBYewgzme');
    expect(iosOtaMgr).toContain('GahwaOtaChannel');
    expect(iosOtaMgr).toContain('GahwaOtaAllowedHost');
    expect(iosOtaMgr).toContain('GahwaOtaPublicKeyPem');
    expect(iosOtaMgr).toContain(OTA_STAGING_PINNED_HOST);
    expect(iosOtaMgr).toContain('resolvePinnedAllowedHost');
    expect(iosOtaMgr).toContain('productionAllowedHost');
    expect(iosOtaMgr).toContain('.workers.dev');
    expect(OTA_STAGING_PINNED_PUBLIC_KEY_PEM).toContain('BEGIN PUBLIC KEY');
    expect(OTA_STAGING_PINNED_PUBLIC_KEY_PEM).not.toContain('PRIVATE KEY');
  });

  test('채널별 OTA 폴링 쿨다운: staging 60초(60_000ms) · production 6시간(21_600_000ms) 유지', async () => {
    expect(STAGING_OTA_COOLDOWN_MS).toBe(60_000);
    expect(DEFAULT_OTA_COOLDOWN_MS).toBe(21_600_000);

    const stagingCfg = resolveOtaConfig({APP_ENV: 'staging'}, false);
    expect(stagingCfg.enabled).toBe(true);
    expect(stagingCfg.cooldownMs).toBe(60_000);

    const prodCfg = resolveOtaConfig({APP_ENV: 'production'}, false);
    expect(prodCfg.enabled).toBe(true);
    expect(prodCfg.cooldownMs).toBe(21_600_000);

    const devStagingCfg = resolveOtaConfig({APP_ENV: 'staging'}, true);
    expect(devStagingCfg.enabled).toBe(false);
    expect(devStagingCfg.cooldownMs).toBe(60_000);

    const fetchMock = jest.fn(async () => ({status: 204, ok: true, json: async () => null}));
    const makeBridge = (channel: 'staging' | 'production'): OtaNativeBridge => ({
      getBootStatus: jest.fn(async () => ({
        activeReleaseId: null,
        activeState: 'embedded' as const,
        runtimeVersion: '1.0.0',
        channel,
        allowedHost: channel === 'staging' ? OTA_STAGING_PINNED_HOST : 'ota.gahwamansasung.kr',
        otaConfigured: true,
        highestManifestSeq: 0,
        quarantinedReleaseIds: [],
        rolledBack: false,
      })),
      confirmOtaBoot: jest.fn(),
      stageSignedBundle: jest.fn(),
      applySignedRollback: jest.fn(),
    });

    const baseTime = 1_000_000_000;
    const stagingBridge = makeBridge('staging');
    const prodBridge = makeBridge('production');

    // staging: 59.999초 경과 -> skipped_cooldown, 60초 경과 -> 무음 폴링 실행
    const stgSkip = await checkAndStageSilentOtaUpdate({
      bridge: stagingBridge,
      platform: 'android',
      nowMs: baseTime + 59_999,
      lastCheckedAtMs: baseTime,
      cooldownMs: stagingCfg.cooldownMs,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(stgSkip).toEqual({status: 'skipped_cooldown'});
    expect(fetchMock).toHaveBeenCalledTimes(0);

    const stgPass = await checkAndStageSilentOtaUpdate({
      bridge: stagingBridge,
      platform: 'android',
      nowMs: baseTime + 60_000,
      lastCheckedAtMs: baseTime,
      cooldownMs: stagingCfg.cooldownMs,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(stgPass).toEqual({status: 'up_to_date'});
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // production: 60초 및 5시간 59분 59.999초 경과 -> skipped_cooldown, 6시간 경과 -> 무음 폴링 실행
    const prodSkipAt60s = await checkAndStageSilentOtaUpdate({
      bridge: prodBridge,
      platform: 'android',
      nowMs: baseTime + 60_000,
      lastCheckedAtMs: baseTime,
      cooldownMs: prodCfg.cooldownMs,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(prodSkipAt60s).toEqual({status: 'skipped_cooldown'});

    const prodSkipBefore6h = await checkAndStageSilentOtaUpdate({
      bridge: prodBridge,
      platform: 'android',
      nowMs: baseTime + 21_599_999,
      lastCheckedAtMs: baseTime,
      cooldownMs: prodCfg.cooldownMs,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(prodSkipBefore6h).toEqual({status: 'skipped_cooldown'});
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const prodPassAt6h = await checkAndStageSilentOtaUpdate({
      bridge: prodBridge,
      platform: 'android',
      nowMs: baseTime + 21_600_000,
      lastCheckedAtMs: baseTime,
      cooldownMs: prodCfg.cooldownMs,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(prodPassAt6h).toEqual({status: 'up_to_date'});
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
