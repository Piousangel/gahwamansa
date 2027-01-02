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
  isRuntimeVersionCompatible,
  isValidReleaseId,
  isValidSha256,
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

function signManifestWithPrivateKey(manifest: Omit<OtaManifest, 'signature'>, privateKeyPem: string): OtaManifest {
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
  test('ECDSA P-256 서명 및 SHA-256 무결성 검증: 정상 번들은 PASS, 서명 변조·SHA-256 불일치·runtimeVersion 불일치·호스트 변조는 모두 Fail-Closed 차단한다', () => {
    const {publicKey, privateKey} = createEphemeralEcKeyPair();
    const otherKey = createEphemeralEcKeyPair();
    const bundleBytes = NodeBuffer.from('console.log("gahwa-ota-bundle-v1");', 'utf8');
    const validSha = sha256OfBuffer(bundleBytes);

    const baseManifest: Omit<OtaManifest, 'signature'> = {
      releaseId: 'rel-20270102-001',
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

    expect(buildCanonicalManifestPayload(baseManifest).startsWith(`${OTA_CANONICAL_PREFIX}\n`)).toBe(true);
    expect(isValidReleaseId(signed.releaseId)).toBe(true);
    expect(isValidReleaseId('../escape')).toBe(false);
    expect(isValidSha256(validSha)).toBe(true);
    expect(isRuntimeVersionCompatible('1.0.0', '1.0.0', '1.0.0')).toBe(true);
    expect(isRuntimeVersionCompatible('1.0.0', '1.1.0', '1.0.0')).toBe(false);
    expect(isRuntimeVersionCompatible('1.0.0', '1.0.0', '1.1.0')).toBe(false);

    // 1) 정상 서명 + 정상 SHA-256 + 정상 runtimeVersion + 정상 호스트 -> PASS
    const pass = validateManifestFailClosed({
      manifest: signed,
      expectedPlatform: 'android',
      expectedChannel: 'production',
      nativeRuntimeVersion: '1.0.0',
      allowedHost: 'ota.gahwamansasung.kr',
      publicKeyPem: publicKey,
      quarantinedReleaseIds: [],
      downloadedSha256: validSha,
      downloadedBytes: bundleBytes.byteLength,
      verifySignature: verifyCanonicalEcdsa,
    });
    expect(pass).toEqual({ok: true});

    // 2) 서명 변조(다른 키로 서명) -> FAIL-CLOSED
    const wrongKeySigned = signManifestWithPrivateKey(baseManifest, otherKey.privateKey);
    const wrongKeyRes = validateManifestFailClosed({
      manifest: wrongKeySigned,
      expectedPlatform: 'android',
      expectedChannel: 'production',
      nativeRuntimeVersion: '1.0.0',
      allowedHost: 'ota.gahwamansasung.kr',
      publicKeyPem: publicKey,
      quarantinedReleaseIds: [],
      downloadedSha256: validSha,
      downloadedBytes: bundleBytes.byteLength,
      verifySignature: verifyCanonicalEcdsa,
    });
    expect(wrongKeyRes).toEqual({ok: false, reason: 'invalid_signature'});

    // 3) 매니페스트 필드 변조(releaseId/sha256 변경 후 기존 서명 재사용) -> FAIL-CLOSED
    const tamperedManifest: OtaManifest = {...signed, releaseId: 'rel-tampered'};
    expect(
      validateManifestFailClosed({
        manifest: tamperedManifest,
        expectedPlatform: 'android',
        expectedChannel: 'production',
        nativeRuntimeVersion: '1.0.0',
        allowedHost: 'ota.gahwamansasung.kr',
        publicKeyPem: publicKey,
        quarantinedReleaseIds: [],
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
        downloadedSha256: sha256OfBuffer(tamperedBytes),
        downloadedBytes: bundleBytes.byteLength,
        verifySignature: verifyCanonicalEcdsa,
      }),
    ).toEqual({ok: false, reason: 'sha256_mismatch'});

    // 5) runtimeVersion 불일치 -> FAIL-CLOSED
    expect(
      validateManifestFailClosed({
        manifest: signed,
        expectedPlatform: 'android',
        expectedChannel: 'production',
        nativeRuntimeVersion: '2.0.0',
        allowedHost: 'ota.gahwamansasung.kr',
        publicKeyPem: publicKey,
        quarantinedReleaseIds: [],
        downloadedSha256: validSha,
        downloadedBytes: bundleBytes.byteLength,
        verifySignature: verifyCanonicalEcdsa,
      }),
    ).toEqual({ok: false, reason: 'runtime_version_mismatch'});

    // 6) 비허용 호스트 / HTTP 다운그레이드 차단 -> FAIL-CLOSED
    expect(
      validateManifestFailClosed({
        manifest: {...signed, bundleUrl: 'https://evil.example.com/bundles/android/production/rel-20270102-001/index.android.bundle'},
        expectedPlatform: 'android',
        expectedChannel: 'production',
        nativeRuntimeVersion: '1.0.0',
        allowedHost: 'ota.gahwamansasung.kr',
        publicKeyPem: publicKey,
        quarantinedReleaseIds: [],
        downloadedSha256: validSha,
        downloadedBytes: bundleBytes.byteLength,
        verifySignature: verifyCanonicalEcdsa,
      }),
    ).toEqual({ok: false, reason: 'invalid_bundle_url'});

    // 7) 공개키 미설정 시 Fail-Closed 차단
    expect(
      validateManifestFailClosed({
        manifest: signed,
        expectedPlatform: 'android',
        expectedChannel: 'production',
        nativeRuntimeVersion: '1.0.0',
        allowedHost: 'ota.gahwamansasung.kr',
        publicKeyPem: '',
        quarantinedReleaseIds: [],
        downloadedSha256: validSha,
        downloadedBytes: bundleBytes.byteLength,
        verifySignature: verifyCanonicalEcdsa,
      }),
    ).toEqual({ok: false, reason: 'missing_public_key'});
  });

  test('2단계 크래시 자동 롤백 상태 머신: pending 미확정 재부팅 시 불량 릴리스를 격리하고 직전 정상 번들 또는 임베디드 번들로 즉시 롤백한다', () => {
    const existingBundles = new Set<string>(['rel-good-1', 'rel-bad-2']);
    const initial: OtaStateSnapshot = createInitialOtaState('1.0.0:150', '1.0.0');

    // Step 1: rel-good-1 스테이징 -> 부팅 1회 -> JS confirmOtaBoot() 성공 -> confirmed 승격
    const stagedGood = stagePendingReleaseState(initial, 'rel-good-1');
    expect(stagedGood.activeState).toBe('pending');
    expect(stagedGood.pendingBootCount).toBe(0);

    const bootGood = resolveBootTarget(stagedGood, {
      currentBinaryFingerprint: '1.0.0:150',
      currentRuntimeVersion: '1.0.0',
      bundleExists: id => existingBundles.has(id),
    });
    expect(bootGood.loadReleaseId).toBe('rel-good-1');
    expect(bootGood.rolledBack).toBe(false);
    expect(bootGood.nextState.pendingBootCount).toBe(1);

    const confirmedGood = confirmOtaBootState(bootGood.nextState);
    expect(confirmedGood.activeState).toBe('confirmed');
    expect(confirmedGood.lastConfirmedReleaseId).toBe('rel-good-1');
    expect(confirmedGood.pendingBootCount).toBe(0);

    // Step 2: rel-bad-2 스테이징 -> 부팅 1회(JS 크래시로 confirmOtaBoot 미호출!) -> 다음 콜드부트 시 자동 롤백!
    const stagedBad = stagePendingReleaseState(confirmedGood, 'rel-bad-2');
    expect(stagedBad.activeReleaseId).toBe('rel-bad-2');
    expect(stagedBad.lastConfirmedReleaseId).toBe('rel-good-1');

    const crashBootAttempt = resolveBootTarget(stagedBad, {
      currentBinaryFingerprint: '1.0.0:150',
      currentRuntimeVersion: '1.0.0',
      bundleExists: id => existingBundles.has(id),
    });
    expect(crashBootAttempt.loadReleaseId).toBe('rel-bad-2');
    expect(crashBootAttempt.nextState.pendingBootCount).toBe(1);

    // confirmOtaBoot 호출 없이 바로 재실행 -> rel-bad-2 즉시 격리 & rel-good-1 로 자동 롤백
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

    // Step 3: 직전 정상 번들도 없는 최초 OTA 크래시 시 내장 임베디드 번들(null)로 즉시 롤백
    const firstStagedBad = stagePendingReleaseState(initial, 'rel-first-bad');
    const firstCrashAttempt = resolveBootTarget(firstStagedBad, {
      currentBinaryFingerprint: '1.0.0:150',
      currentRuntimeVersion: '1.0.0',
      bundleExists: id => id === 'rel-first-bad',
    });
    const firstRecovery = resolveBootTarget(firstCrashAttempt.nextState, {
      currentBinaryFingerprint: '1.0.0:150',
      currentRuntimeVersion: '1.0.0',
      bundleExists: id => id === 'rel-first-bad',
    });
    expect(firstRecovery.rolledBack).toBe(true);
    expect(firstRecovery.loadReleaseId).toBeNull();
    expect(firstRecovery.nextState.activeState).toBe('embedded');
    expect(firstRecovery.nextState.quarantinedReleaseIds).toContain('rel-first-bad');

    // Step 4: Play Store / App Store 네이티브 바이너리 업데이트 시 구 OTA 번들 자동 무효화(임베디드 우선)
    const storeUpgradeBoot = resolveBootTarget(confirmedGood, {
      currentBinaryFingerprint: '1.1.0:180',
      currentRuntimeVersion: '1.1.0',
      bundleExists: () => true,
    });
    expect(storeUpgradeBoot.loadReleaseId).toBeNull();
    expect(storeUpgradeBoot.nextState.binaryFingerprint).toBe('1.1.0:180');
    expect(storeUpgradeBoot.nextState.activeState).toBe('embedded');

    // Step 5: 원격 긴급 임베디드 롤백 상태 전이
    const remoteRollback = applyEmbeddedRollbackState(confirmedGood);
    expect(remoteRollback.activeReleaseId).toBeNull();
    expect(remoteRollback.activeState).toBe('embedded');
  });

  test('JS 조용한 백그라운드 업데이터: confirmOtaBoot 호출·204 무음 스킵·서명 스테이징·네트워크 실패 무음 흡수·PII 미전송을 보장한다', async () => {
    const {publicKey, privateKey} = createEphemeralEcKeyPair();
    const bundleBytes = NodeBuffer.from('console.log("silent-ota");', 'utf8');
    const signed = signManifestWithPrivateKey(
      {
        releaseId: 'rel-20270102-002',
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

    const bridge: OtaNativeBridge = {
      getBootStatus: jest.fn(async () => ({
        activeReleaseId: null,
        activeState: 'embedded' as const,
        runtimeVersion: '1.0.0',
        quarantinedReleaseIds: [],
        rolledBack: false,
      })),
      confirmOtaBoot: jest.fn(async () => ({
        activeReleaseId: null,
        activeState: 'embedded' as const,
        runtimeVersion: '1.0.0',
        quarantinedReleaseIds: [],
        rolledBack: false,
      })),
      stageSignedBundle: jest.fn(async () => ({staged: true, releaseId: signed.releaseId})),
      applySignedRollback: jest.fn(async () => ({applied: true})),
    };

    const bootConfirmed = await confirmOtaBootOnLaunch(bridge);
    expect(bootConfirmed?.activeState).toBe('embedded');
    expect(bridge.confirmOtaBoot).toHaveBeenCalledTimes(1);

    // 정상 매니페스트 -> PII 없는 요청(credentials: 'omit', 헤더 최소) + 네이티브 스테이징 호출
    const fetchedCalls: Array<{url: string; init?: RequestInit}> = [];
    const fetchMock = jest.fn(async (url: string, init?: RequestInit) => {
      fetchedCalls.push({url, init});
      return {
        status: 200,
        ok: true,
        json: async () => signed,
      };
    });

    const stagedRes = await checkAndStageSilentOtaUpdate({
      bridge,
      platform: 'ios',
      channel: 'production',
      runtimeVersion: '1.0.0',
      manifestBaseUrl: 'https://ota.gahwamansasung.kr',
      publicKeyPem: publicKey,
      nowMs: 1_000_000,
      lastCheckedAtMs: 0,
      cooldownMs: 60_000,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(stagedRes.status).toBe('staged');
    expect(bridge.stageSignedBundle).toHaveBeenCalledTimes(1);
    expect(fetchedCalls[0].url).toBe(
      'https://ota.gahwamansasung.kr/api/v1/manifest?platform=ios&channel=production&runtimeVersion=1.0.0',
    );
    // 개인정보(기기 ID, 가족 ID, 쿠키, Authorization) 전송 0건
    expect(fetchedCalls[0].init?.credentials).toBe('omit');
    expect(JSON.stringify(fetchedCalls[0].init?.headers ?? {})).not.toMatch(/authorization|cookie|device|family|user/i);

    // 쿨다운 이내 재호출 -> 네트워크 0회 스킵
    const cooldownRes = await checkAndStageSilentOtaUpdate({
      bridge,
      platform: 'ios',
      channel: 'production',
      runtimeVersion: '1.0.0',
      manifestBaseUrl: 'https://ota.gahwamansasung.kr',
      publicKeyPem: publicKey,
      nowMs: 1_010_000,
      lastCheckedAtMs: 1_000_000,
      cooldownMs: 60_000,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(cooldownRes.status).toBe('skipped_cooldown');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 204 최신 상태 -> 조용히 up_to_date 반환
    const upToDateRes = await checkAndStageSilentOtaUpdate({
      bridge,
      platform: 'ios',
      channel: 'production',
      runtimeVersion: '1.0.0',
      manifestBaseUrl: 'https://ota.gahwamansasung.kr',
      publicKeyPem: publicKey,
      nowMs: 2_000_000,
      lastCheckedAtMs: 0,
      cooldownMs: 60_000,
      fetchImpl: (async () => ({status: 204, ok: true, json: async () => null})) as unknown as typeof fetch,
    });
    expect(upToDateRes.status).toBe('up_to_date');

    // 네트워크 오류 -> 예외 전파 0, 조용히 ignored_error 반환
    const errRes = await checkAndStageSilentOtaUpdate({
      bridge,
      platform: 'ios',
      channel: 'production',
      runtimeVersion: '1.0.0',
      manifestBaseUrl: 'https://ota.gahwamansasung.kr',
      publicKeyPem: publicKey,
      nowMs: 3_000_000,
      lastCheckedAtMs: 0,
      cooldownMs: 60_000,
      fetchImpl: (async () => {
        throw new Error('network offline');
      }) as unknown as typeof fetch,
    });
    expect(errRes.status).toBe('ignored_error');
  });

  test('네이티브 Android/iOS 안전 번들 로더 계약 및 ParentStack 업데이트 UI·기술문구·페이월 0건 불변식', () => {
    // 1) Android 네이티브 로더 + MainApplication 배선 확인
    const mainAppKt = fs.readFileSync(
      path.join(REPO_ROOT, 'app/android/app/src/main/java/com/bumojasik/app/MainApplication.kt'),
      'utf8',
    );
    const androidOtaMgr = fs.readFileSync(
      path.join(REPO_ROOT, 'app/android/app/src/main/java/com/bumojasik/app/ota/OtaBundleManager.kt'),
      'utf8',
    );
    expect(mainAppKt).toContain('OtaPackage()');
    expect(mainAppKt).toContain('jsBundleFilePath = getJSBundleFile()');
    expect(mainAppKt).toContain('OtaBundleManager.resolveJsBundleFilePath');
    expect(androidOtaMgr).toContain('SHA256withECDSA');
    expect(androidOtaMgr).toContain('MessageDigest.getInstance("SHA-256")');
    expect(androidOtaMgr).toContain('instanceFollowRedirects = false');
    expect(androidOtaMgr).toContain('quarantinedReleaseIds');

    // 2) iOS 네이티브 로더 + SceneDelegate.bundleURL() + Xcode project.pbxproj 등록 확인
    const sceneDelegate = fs.readFileSync(
      path.join(REPO_ROOT, 'app/ios/BumoJasik/SceneDelegate.swift'),
      'utf8',
    );
    const iosOtaMgr = fs.readFileSync(
      path.join(REPO_ROOT, 'app/ios/BumoJasik/OtaBundleManager.swift'),
      'utf8',
    );
    const pbxproj = fs.readFileSync(
      path.join(REPO_ROOT, 'app/ios/BumoJasik.xcodeproj/project.pbxproj'),
      'utf8',
    );
    expect(sceneDelegate).toContain('OtaBundleManager.shared.resolveBundleURL()');
    expect(iosOtaMgr).toContain('P256.Signing.PublicKey');
    expect(iosOtaMgr).toContain('SHA256.hash');
    expect(iosOtaMgr).toContain('willPerformHTTPRedirection');
    expect(iosOtaMgr).toContain('quarantinedReleaseIds');
    expect(pbxproj).toContain('OtaBundleManager.swift');
    expect(pbxproj).toContain('OtaModule.swift');
    expect(pbxproj).toContain('OtaModule.m');

    // 3) app/package.json 외부 OTA 3P 의존성 0개
    const pkgJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'app/package.json'), 'utf8'));
    expect(pkgJson.dependencies['@hot-updater/react-native']).toBeUndefined();

    // 4) app/src/features/ota 는 순수 헤드리스(JSX/UI 팝업/Alert/Modal 0건)
    const otaDir = path.join(SRC_ROOT, 'features/ota');
    const otaFiles = ['otaTypes.ts', 'otaStateMachine.ts', 'otaNativeBridge.ts', 'otaConfig.ts', 'otaUpdater.ts'];
    for (const f of otaFiles) {
      const code = stripComments(fs.readFileSync(path.join(otaDir, f), 'utf8'));
      expect(code).not.toMatch(/\bAlert\.alert\b|\bModal\b|업데이트\s*진행|새\s*버전\s*다운로드|OTA\s*업데이트/);
    }

    // 5) ParentStack BFS 전수 검사: 업데이트 팝업/프로그레스/OTA 기술 문구 0건 & 결제 문구 0건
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
});
