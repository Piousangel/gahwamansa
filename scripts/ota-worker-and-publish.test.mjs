import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import worker from '../infra/ota-worker/src/index.mjs';
import {
  buildCanonicalManifestPayload,
  prepareOtaRelease,
  publishOtaRelease,
  verifyManifestSignature,
} from './ota-publish-r2.mjs';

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
      bucket: 'gahwa-ota-bundles',
      dryRun: true,
      execRunner: () => {
        execCalled += 1;
      },
    });
    assert.equal(dryRes.dryRun, true);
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
    assert.equal(/cf-connecting-ip|x-forwarded-for|console\.log\(/i.test(workerSrc), false);
    assert.match(wranglerToml, /workers_dev\s*=\s*false/);
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});
