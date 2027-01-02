import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import worker from '../infra/ota-worker/src/index.mjs';
import {
  assertExternalPrivateKeyPath,
  buildCanonicalManifestPayload,
  prepareOtaRelease,
  publishOtaRelease,
  verifyManifestSignature,
} from './ota-publish-r2.mjs';

function createMemoryKvNamespace() {
  const store = new Map();
  const getCalls = [];
  const listCalls = [];
  return {
    store,
    getCalls,
    listCalls,
    async put(key, value, options = {}) {
      const buf = Buffer.isBuffer(value) ? value : Buffer.from(String(value), 'utf8');
      store.set(key, {
        body: buf,
        metadata: options.metadata ?? null,
      });
    },
    async get(key, options) {
      getCalls.push({key, options});
      const item = store.get(key);
      if (!item) {
        return null;
      }
      const type = typeof options === 'string' ? options : options?.type ?? 'text';
      if (type === 'arrayBuffer') {
        return item.body.buffer.slice(item.body.byteOffset, item.body.byteOffset + item.body.byteLength);
      }
      if (type === 'json') {
        return JSON.parse(item.body.toString('utf8'));
      }
      return item.body.toString('utf8');
    },
    async getWithMetadata(key, options) {
      getCalls.push({key, options, withMetadata: true});
      const item = store.get(key);
      if (!item) {
        return {value: null, metadata: null};
      }
      const type = typeof options === 'string' ? options : options?.type ?? 'text';
      let value;
      if (type === 'arrayBuffer') {
        value = item.body.buffer.slice(item.body.byteOffset, item.body.byteOffset + item.body.byteLength);
      } else if (type === 'json') {
        value = JSON.parse(item.body.toString('utf8'));
      } else {
        value = item.body.toString('utf8');
      }
      return {value, metadata: item.metadata};
    },
    async list({prefix = '', limit = 1000} = {}) {
      listCalls.push({prefix, limit});
      const keys = [];
      for (const [name, item] of store.entries()) {
        if (name.startsWith(prefix)) {
          keys.push({name, metadata: item.metadata});
          if (keys.length >= limit) {
            break;
          }
        }
      }
      return {keys, list_complete: true};
    },
  };
}

function createMemoryR2Bucket() {
  const store = new Map();
  return {
    store,
    async put(key, value, options = {}) {
      const buf = Buffer.isBuffer(value) ? value : Buffer.from(String(value), 'utf8');
      store.set(key, {
        body: buf,
        httpMetadata: options.httpMetadata ?? {},
        etag: `"${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16)}"`,
      });
    },
    async get(key) {
      const item = store.get(key);
      if (!item) {
        return null;
      }
      return {
        body: item.body,
        size: item.body.byteLength,
        httpEtag: item.etag,
        httpMetadata: item.httpMetadata,
        async text() {
          return item.body.toString('utf8');
        },
        async arrayBuffer() {
          return item.body.buffer.slice(item.body.byteOffset, item.body.byteOffset + item.body.byteLength);
        },
      };
    },
    async head(key) {
      const item = store.get(key);
      if (!item) {
        return null;
      }
      return {
        size: item.body.byteLength,
        httpEtag: item.etag,
        httpMetadata: item.httpMetadata,
      };
    },
  };
}

function createEphemeralEcKeys() {
  return crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
    publicKeyEncoding: {type: 'spki', format: 'pem'},
    privateKeyEncoding: {type: 'pkcs8', format: 'pem'},
  });
}

test('퍼블리셔 --dry-run 라운드트립: SHA-256 + ECDSA P-256 + manifestSeq/publishedAt 서명·H-1/H-2 검증·wrangler 호출 0건', async () => {
  const {publicKey, privateKey} = createEphemeralEcKeys();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-ota-pub-'));
  try {
    const bundleFile = path.join(tmpDir, 'index.android.bundle');
    const bundleContent = Buffer.from('__gahwa_bundle_v5_p15__();', 'utf8');
    fs.writeFileSync(bundleFile, bundleContent);

    // H-1: '.' / '..' / 점 포함 releaseId 전면 거부
    for (const badId of ['.', '..', 'rel.1', '../x']) {
      assert.throws(() =>
        prepareOtaRelease({
          platform: 'android',
          channel: 'staging',
          runtimeVersion: '1.0.0',
          releaseId: badId,
          bundleFile,
          privateKeyPem: privateKey,
        }),
      );
    }

    // H-2: 2자리 SemVer ('1.0') 및 '-staging' 접미사 정규화 호환
    const prepared = prepareOtaRelease({
      platform: 'android',
      channel: 'staging',
      runtimeVersion: '1.0',
      minRuntimeVersion: '1.0',
      releaseId: 'rel-20270102-dryrun',
      manifestSeq: 1700000001,
      bundleFile,
      privateKeyPem: privateKey,
    });

    assert.equal(prepared.manifest.platform, 'android');
    assert.equal(prepared.manifest.channel, 'staging');
    assert.equal(prepared.manifest.runtimeVersion, '1.0.0');
    assert.equal(prepared.manifest.minRuntimeVersion, '1.0.0');
    assert.equal(prepared.manifest.manifestSeq, 1700000001);
    assert.equal(prepared.manifest.bundleSize, bundleContent.byteLength);
    assert.equal(
      prepared.manifest.sha256,
      crypto.createHash('sha256').update(bundleContent).digest('hex'),
    );
    assert.equal(verifyManifestSignature(prepared.manifest, publicKey), true);

    // L-1: manifestSeq 또는 publishedAt 변조 시 서명 검증 실패
    assert.equal(
      verifyManifestSignature({...prepared.manifest, manifestSeq: 1700000002}, publicKey),
      false,
    );
    assert.equal(
      verifyManifestSignature({...prepared.manifest, publishedAt: '2028-01-01T00:00:00.000Z'}, publicKey),
      false,
    );
    assert.equal(
      verifyManifestSignature({...prepared.manifest, sha256: '0'.repeat(64)}, publicKey),
      false,
    );

    let execCalled = 0;
    const dryRes = await publishOtaRelease({
      prepared,
      backend: 'r2',
      bucket: 'gahwa-ota-bundles',
      dryRun: true,
      execRunner: () => {
        execCalled += 1;
      },
    });
    assert.equal(dryRes.dryRun, true);
    assert.equal(dryRes.backend, 'r2');
    assert.equal(execCalled, 0);
    assert.equal(dryRes.operations.length, 2);
    assert.match(dryRes.operations[0].r2Key, /^bundles\/android\/staging\/rel-20270102-dryrun\/index\.android\.bundle$/);
    assert.equal(dryRes.operations[1].r2Key, 'manifests/android/staging/1.0.0/latest.json');
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});

test('Cloudflare Worker 매니페스트/번들 서빙: H-1(./.. 차단)·H-2(1.0/1.0.0-staging 호환)·M-4(교차필드/용량상한/workers_dev=false)·비로깅', async () => {
  const {publicKey, privateKey} = createEphemeralEcKeys();
  const bucket = createMemoryR2Bucket();
  const env = {
    OTA_BUCKET: bucket,
    ALLOWED_CHANNELS: 'staging,production',
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-ota-wk-'));
  try {
    const bundleFile = path.join(tmpDir, 'main.jsbundle');
    const bundleContent = Buffer.from('console.log("gahwa-ios-bundle");', 'utf8');
    fs.writeFileSync(bundleFile, bundleContent);

    const prepared = prepareOtaRelease({
      platform: 'ios',
      channel: 'production',
      runtimeVersion: '1.0.0',
      minRuntimeVersion: '1.0.0',
      releaseId: 'rel-20270102-ios1',
      manifestSeq: 1700000010,
      bundleFile,
      privateKeyPem: privateKey,
    });

    await bucket.put(prepared.bundleR2Key, bundleContent, {
      httpMetadata: {contentType: 'application/octet-stream'},
    });
    await bucket.put(prepared.manifestR2Key, JSON.stringify(prepared.manifest), {
      httpMetadata: {contentType: 'application/json'},
    });

    // H-2: iOS MARKETING_VERSION '1.0' (2-part) 요청도 HTTP 400 없이 1.0.0 매니페스트 정상 반환!
    const resIos2Part = await worker.fetch(
      new Request('https://ota.gahwamansasung.kr/api/v1/manifest?platform=ios&channel=production&runtimeVersion=1.0'),
      env,
    );
    assert.equal(resIos2Part.status, 200);
    const jsonIos2Part = await resIos2Part.json();
    assert.equal(jsonIos2Part.releaseId, 'rel-20270102-ios1');
    assert.equal(jsonIos2Part.manifestSeq, 1700000010);
    assert.equal(verifyManifestSignature(jsonIos2Part, publicKey), true);
    assert.ok(buildCanonicalManifestPayload(jsonIos2Part).includes('manifestSeq=1700000010'));

    // H-2: Android '1.0.0-staging' 포맷도 400 없이 정상 정규화(미등록이면 204)
    const resAndroidStagingSuffix = await worker.fetch(
      new Request('https://ota.gahwamansasung.kr/api/v1/manifest?platform=android&channel=staging&runtimeVersion=1.0.0-staging'),
      env,
    );
    assert.equal(resAndroidStagingSuffix.status, 204);

    // 2) 동일 releaseId 조회 -> 204 Up-to-date
    const res204 = await worker.fetch(
      new Request(
        'https://ota.gahwamansasung.kr/api/v1/manifest?platform=ios&channel=production&runtimeVersion=1.0.0&currentReleaseId=rel-20270102-ios1',
      ),
      env,
    );
    assert.equal(res204.status, 204);

    // 3) H-1: '.' / '..' / '%2e' 경로 탈출 및 currentReleaseId 차단 -> 400
    for (const badReq of [
      'https://ota.gahwamansasung.kr/bundles/ios/production/..%2Fsecret/main.jsbundle',
      'https://ota.gahwamansasung.kr/bundles/ios/production/%2e/main.jsbundle',
      'https://ota.gahwamansasung.kr/bundles/ios/production/%2e%2e/main.jsbundle',
      'https://ota.gahwamansasung.kr/api/v1/manifest?platform=ios&channel=production&runtimeVersion=1.0.0&currentReleaseId=..',
      'https://ota.gahwamansasung.kr/api/v1/manifest?platform=ios&channel=production&runtimeVersion=1.0.0&currentReleaseId=.',
    ]) {
      const r = await worker.fetch(new Request(badReq), env);
      assert.equal(r.status, 400, `Expected 400 for ${badReq}, got ${r.status}`);
    }

    // 4) M-4: R2 매니페스트 교차 필드 불일치(다른 releaseId bundlePath 또는 25MB 초과) 차단 -> 502
    const crossFieldBadManifest = {
      ...prepared.manifest,
      bundlePath: '/bundles/ios/production/other-release/main.jsbundle',
    };
    await bucket.put('manifests/ios/staging/1.0.0/latest.json', JSON.stringify({...crossFieldBadManifest, channel: 'staging'}));
    const resCrossBad = await worker.fetch(
      new Request('https://ota.gahwamansasung.kr/api/v1/manifest?platform=ios&channel=staging&runtimeVersion=1.0.0'),
      env,
    );
    assert.equal(resCrossBad.status, 502);

    const oversizedManifest = {
      ...prepared.manifest,
      channel: 'staging',
      bundlePath: '/bundles/ios/staging/rel-20270102-ios1/main.jsbundle',
      bundleSize: 26 * 1024 * 1024,
    };
    await bucket.put('manifests/ios/staging/1.0.0/latest.json', JSON.stringify(oversizedManifest));
    const resOversize = await worker.fetch(
      new Request('https://ota.gahwamansasung.kr/api/v1/manifest?platform=ios&channel=staging&runtimeVersion=1.0.0'),
      env,
    );
    assert.equal(resOversize.status, 502);

    // 5) 불변 번들 다운로드 -> 200 + Cache-Control: immutable + 바이트 일치
    const bundleRes = await worker.fetch(
      new Request('https://ota.gahwamansasung.kr/bundles/ios/production/rel-20270102-ios1/main.jsbundle'),
      env,
    );
    assert.equal(bundleRes.status, 200);
    assert.equal(bundleRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    const downloaded = Buffer.from(await bundleRes.arrayBuffer());
    assert.deepEqual(downloaded, bundleContent);

    // 6) M-4: wrangler.toml workers_dev = false 확인 & Worker 비로깅 확인
    const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
    const workerSrc = fs.readFileSync(path.join(repoRoot, 'infra/ota-worker/src/index.mjs'), 'utf8');
    const wranglerToml = fs.readFileSync(path.join(repoRoot, 'infra/ota-worker/wrangler.toml'), 'utf8');
    assert.equal(/cf-connecting-ip|x-forwarded-for|console\./i.test(workerSrc), false);
    assert.match(wranglerToml, /workers_dev\s*=\s*false/);
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});

test('Phase 1.5b: Workers KV 어댑터 (GET /health, /api/v1/manifest 200/204/rollbackToEmbedded, GET/HEAD /bundles/* 바디 무읽기, ETag/304, R2 0호출, wrangler 설정 분리)', async () => {
  const {publicKey, privateKey} = createEphemeralEcKeys();
  const kv = createMemoryKvNamespace();
  let r2Called = 0;
  const forbiddenR2 = {
    async get() {
      r2Called += 1;
      throw new Error('R2 must never be called when OTA_KV is active');
    },
    async head() {
      r2Called += 1;
      throw new Error('R2 must never be called when OTA_KV is active');
    },
  };
  const env = {
    OTA_KV: kv,
    OTA_BUCKET: forbiddenR2,
    OTA_STORAGE_BACKEND: 'kv',
    ALLOWED_CHANNELS: 'staging',
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-ota-kv-'));
  try {
    // 1) GET /health -> 200 + kv 스토리지 + kvBound/r2Bound + 보안 헤더
    const healthRes = await worker.fetch(new Request('https://gahwa-ota-worker.testsub.workers.dev/health'), env);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('referrer-policy'), 'no-referrer');
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.service, 'gahwa-ota-worker');
    assert.equal(healthJson.storage, 'kv');
    assert.equal(healthJson.kvBound, true);
    assert.equal(healthJson.r2Bound, true);

    const kvOnlyHealthRes = await worker.fetch(
      new Request('https://gahwa-ota-worker.testsub.workers.dev/health'),
      {OTA_KV: kv, ALLOWED_CHANNELS: 'staging', OTA_STORAGE_BACKEND: 'kv'},
    );
    const kvOnlyHealthJson = await kvOnlyHealthRes.json();
    assert.equal(kvOnlyHealthJson.kvBound, true);
    assert.equal(kvOnlyHealthJson.r2Bound, false);

    // 2) 스테이징 번들 + .meta + 매니페스트 KV 적재
    const bundleFile = path.join(tmpDir, 'index.android.bundle');
    const bundleContent = Buffer.from('__gahwa_kv_staging_bundle_v5_p15b__();', 'utf8');
    fs.writeFileSync(bundleFile, bundleContent);

    const prepared = prepareOtaRelease({
      platform: 'android',
      channel: 'staging',
      runtimeVersion: '1.0.0-staging',
      minRuntimeVersion: '1.0.0',
      releaseId: 'rel-20270102-kv1',
      manifestSeq: 1700001001,
      bundleFile,
      privateKeyPem: privateKey,
    });

    await kv.put(prepared.bundleKey, bundleContent, {metadata: prepared.bundleMeta});
    await kv.put(prepared.bundleMetaKey, JSON.stringify(prepared.bundleMeta));
    await kv.put(prepared.manifestKey, JSON.stringify(prepared.manifest));

    // 3) GET /api/v1/manifest -> 200 + 12줄 서명 검증 + workers.dev origin
    const manifestRes = await worker.fetch(
      new Request(
        'https://gahwa-ota-worker.testsub.workers.dev/api/v1/manifest?platform=android&channel=staging&runtimeVersion=1.0.0-staging',
      ),
      env,
    );
    assert.equal(manifestRes.status, 200);
    const manifestJson = await manifestRes.json();
    assert.equal(manifestJson.releaseId, 'rel-20270102-kv1');
    assert.equal(manifestJson.manifestSeq, 1700001001);
    assert.equal(
      manifestJson.bundleUrl,
      'https://gahwa-ota-worker.testsub.workers.dev/bundles/android/staging/rel-20270102-kv1/index.android.bundle',
    );
    assert.equal(verifyManifestSignature(manifestJson, publicKey), true);

    // production 채널 요청은 staging 워커에서 400 차단
    const prodBlocked = await worker.fetch(
      new Request(
        'https://gahwa-ota-worker.testsub.workers.dev/api/v1/manifest?platform=android&channel=production&runtimeVersion=1.0.0',
      ),
      env,
    );
    assert.equal(prodBlocked.status, 400);

    // 동일 releaseId -> 204
    const upToDateRes = await worker.fetch(
      new Request(
        'https://gahwa-ota-worker.testsub.workers.dev/api/v1/manifest?platform=android&channel=staging&runtimeVersion=1.0.0&currentReleaseId=rel-20270102-kv1',
      ),
      env,
    );
    assert.equal(upToDateRes.status, 204);

    // 4) HEAD /bundles/* -> .meta 키만 읽고 원 번들 키 읽기 0건! 바디 0바이트!
    kv.getCalls.length = 0;
    const bundleUrl =
      'https://gahwa-ota-worker.testsub.workers.dev/bundles/android/staging/rel-20270102-kv1/index.android.bundle';
    const headRes = await worker.fetch(new Request(bundleUrl, {method: 'HEAD'}), env);
    assert.equal(headRes.status, 200);
    assert.equal(headRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    assert.equal(headRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(headRes.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(headRes.headers.get('content-length'), String(bundleContent.byteLength));
    const etag = headRes.headers.get('etag');
    assert.ok(etag && etag.includes(prepared.manifest.sha256));
    assert.equal((await headRes.arrayBuffer()).byteLength, 0);
    assert.equal(
      kv.getCalls.filter(c => c.key === prepared.bundleKey).length,
      0,
      'HEAD must never read raw bundle value from KV',
    );
    assert.equal(kv.getCalls.filter(c => c.key === prepared.bundleMetaKey).length, 1);

    // 5) HEAD & GET If-None-Match -> 304 (여전히 번들 바디 읽기 0건!)
    kv.getCalls.length = 0;
    const head304 = await worker.fetch(
      new Request(bundleUrl, {method: 'HEAD', headers: {'If-None-Match': etag}}),
      env,
    );
    assert.equal(head304.status, 304);
    assert.equal((await head304.arrayBuffer()).byteLength, 0);

    const get304 = await worker.fetch(
      new Request(bundleUrl, {method: 'GET', headers: {'If-None-Match': etag}}),
      env,
    );
    assert.equal(get304.status, 304);
    assert.equal((await get304.arrayBuffer()).byteLength, 0);
    assert.equal(
      kv.getCalls.filter(c => c.key === prepared.bundleKey).length,
      0,
      'Conditional 304 should avoid reading raw bundle body from KV',
    );

    // 6) GET /bundles/* -> 200 + 불변 헤더 + 바이트 완전 일치
    const getRes = await worker.fetch(new Request(bundleUrl), env);
    assert.equal(getRes.status, 200);
    assert.equal(getRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    assert.equal(getRes.headers.get('etag'), etag);
    assert.deepEqual(Buffer.from(await getRes.arrayBuffer()), bundleContent);

    // 7) .meta 키 직접 HTTP 접근 차단 -> 400
    const metaDirectRes = await worker.fetch(new Request(`${bundleUrl}.meta`), env);
    assert.equal(metaDirectRes.status, 400);

    // 8) .meta 키 없을 때도 KV list metadata 폴백으로 HEAD 시 바디 읽기 0건!
    kv.store.delete(prepared.bundleMetaKey);
    kv.getCalls.length = 0;
    const headListFallback = await worker.fetch(new Request(bundleUrl, {method: 'HEAD'}), env);
    assert.equal(headListFallback.status, 200);
    assert.equal(headListFallback.headers.get('content-length'), String(bundleContent.byteLength));
    assert.equal(kv.getCalls.filter(c => c.key === prepared.bundleKey).length, 0);

    // 9) rollbackToEmbedded=true 매니페스트 KV 서빙 (동일 currentReleaseId여도 200 반환)
    const rollbackPrepared = prepareOtaRelease({
      platform: 'android',
      channel: 'staging',
      runtimeVersion: '1.0.0',
      releaseId: 'rel-20270102-rb1',
      manifestSeq: 1700001002,
      rollbackToEmbedded: true,
      privateKeyPem: privateKey,
    });
    await kv.put(rollbackPrepared.manifestKey, JSON.stringify(rollbackPrepared.manifest));
    const rbRes = await worker.fetch(
      new Request(
        'https://gahwa-ota-worker.testsub.workers.dev/api/v1/manifest?platform=android&channel=staging&runtimeVersion=1.0.0&currentReleaseId=rel-20270102-rb1',
      ),
      env,
    );
    assert.equal(rbRes.status, 200);
    const rbJson = await rbRes.json();
    assert.equal(rbJson.rollbackToEmbedded, true);
    assert.equal(rbJson.bundleUrl, '');
    assert.equal(verifyManifestSignature(rbJson, publicKey), true);

    assert.equal(r2Called, 0, 'R2 bucket must never be touched when KV is active');

    // 10) wrangler.toml (production) vs wrangler.staging.toml (staging) 분리 불변식
    const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
    const prodToml = fs.readFileSync(path.join(repoRoot, 'infra/ota-worker/wrangler.toml'), 'utf8');
    const stagingToml = fs.readFileSync(path.join(repoRoot, 'infra/ota-worker/wrangler.staging.toml'), 'utf8');
    assert.match(prodToml, /workers_dev\s*=\s*false/);
    assert.match(prodToml, /\[observability\]\s*\n\s*enabled\s*=\s*false/);
    assert.equal(/^\s*\[\[r2_buckets\]\]/m.test(prodToml), false, 'Production R2 binding must stay commented out');
    assert.match(stagingToml, /workers_dev\s*=\s*true/);
    assert.match(stagingToml, /\[observability\]\s*\n\s*enabled\s*=\s*false/);
    assert.match(stagingToml, /^\s*\[\[kv_namespaces\]\]/m);
    assert.match(stagingToml, /binding\s*=\s*"OTA_KV"/);
    assert.equal(/^\s*\[\[r2_buckets\]\]/m.test(stagingToml), false, 'Staging must have 0 R2 bindings');
    assert.match(stagingToml, /ALLOWED_CHANNELS\s*=\s*"staging"/);
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});

test('Phase 1.5b: 퍼블리셔 CLI --backend kv 기본값 · --wrangler-bin · --dry-run · --rollback-to-embedded · 개인키 저장소 내부 경로 차단 및 비출력', async () => {
  const {privateKey} = createEphemeralEcKeys();
  const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-ota-pub-kv-'));
  try {
    // 1) 저장소 내부 개인키 경로 원천 차단
    assert.throws(() => assertExternalPrivateKeyPath(path.join(repoRoot, 'ota-private.pem'), repoRoot));
    assert.throws(() => assertExternalPrivateKeyPath(path.join(repoRoot, 'app/secrets/key.pem'), repoRoot));
    const extKeyPath = path.join(tmpDir, 'ota-signing-private.pem');
    fs.writeFileSync(extKeyPath, privateKey, {mode: 0o600});
    assert.equal(assertExternalPrivateKeyPath(extKeyPath, repoRoot), fs.realpathSync(extKeyPath));

    // 2) 기본 백엔드(--backend kv) --dry-run: wrangler 호출 0건, bundle + .meta + manifest 3개 작업
    const bundleFile = path.join(tmpDir, 'index.android.bundle');
    fs.writeFileSync(bundleFile, Buffer.from('__kv_cli_bundle__();', 'utf8'));
    const prepared = prepareOtaRelease({
      platform: 'android',
      channel: 'staging',
      runtimeVersion: '1.0.0',
      releaseId: 'rel-20270102-kvdry',
      manifestSeq: 1700002001,
      bundleFile,
      privateKeyPem: privateKey,
    });

    let execCount = 0;
    const dryKv = await publishOtaRelease({
      prepared,
      kvNamespaceId: '00000000000000000000000000000000',
      dryRun: true,
      execRunner: () => {
        execCount += 1;
      },
    });
    assert.equal(dryKv.backend, 'kv');
    assert.equal(dryKv.dryRun, true);
    assert.equal(execCount, 0);
    assert.equal(dryKv.operations.length, 3);
    assert.equal(dryKv.operations[0].key, prepared.bundleKey);
    assert.equal(dryKv.operations[1].key, prepared.bundleMetaKey);
    assert.equal(dryKv.operations[2].key, prepared.manifestKey);
    assert.equal(JSON.stringify(dryKv).includes('PRIVATE KEY'), false);

    // 3) --backend kv 실행 시 --wrangler-bin + `kv key put --remote --path --namespace-id --metadata` 검증
    const calls = [];
    const liveKvMock = await publishOtaRelease({
      prepared,
      backend: 'kv',
      kvNamespaceId: 'kv-ns-staging-01',
      wranglerBin: '/opt/custom/wrangler',
      dryRun: false,
      execRunner: (cmd, args) => {
        calls.push({cmd, args});
      },
    });
    assert.equal(liveKvMock.backend, 'kv');
    assert.equal(calls.length, 3);
    for (const call of calls) {
      assert.equal(call.cmd, '/opt/custom/wrangler');
      assert.deepEqual(call.args.slice(0, 3), ['kv', 'key', 'put']);
      assert.ok(call.args.includes('--remote'));
      assert.ok(call.args.includes('--path'));
      assert.ok(call.args.includes('--namespace-id'));
      assert.ok(call.args.includes('kv-ns-staging-01'));
    }
    assert.ok(calls[0].args.includes('--metadata'));
    assert.equal(calls[1].args[3], prepared.bundleMetaKey);
    assert.equal(calls[2].args[3], prepared.manifestKey);

    // 4) --rollback-to-embedded + --backend kv -> 매니페스트 1건만 업로드
    const rbPrepared = prepareOtaRelease({
      platform: 'android',
      channel: 'staging',
      runtimeVersion: '1.0.0',
      releaseId: 'rel-20270102-kvrb',
      manifestSeq: 1700002002,
      rollbackToEmbedded: true,
      privateKeyPem: privateKey,
    });
    const rbCalls = [];
    const rbRes = await publishOtaRelease({
      prepared: rbPrepared,
      backend: 'kv',
      kvNamespaceId: 'kv-ns-staging-01',
      wranglerBin: '/opt/custom/wrangler',
      dryRun: false,
      execRunner: (cmd, args) => {
        rbCalls.push({cmd, args});
      },
    });
    assert.equal(rbRes.operations.length, 1);
    assert.equal(rbCalls.length, 1);
    assert.equal(rbCalls[0].args[3], rbPrepared.manifestKey);
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});
