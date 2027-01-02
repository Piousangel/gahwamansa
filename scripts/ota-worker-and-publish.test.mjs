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

test('퍼블리셔 --dry-run 라운드트립: 임시 번들 SHA-256 + ECDSA P-256 서명 생성·검증 후 실제 R2/wrangler 호출 0건', async () => {
  const {publicKey, privateKey} = createEphemeralEcKeys();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-ota-pub-'));
  try {
    const bundleFile = path.join(tmpDir, 'index.android.bundle');
    const bundleContent = Buffer.from('__gahwa_bundle_v5_p15__();', 'utf8');
    fs.writeFileSync(bundleFile, bundleContent);

    const prepared = prepareOtaRelease({
      platform: 'android',
      channel: 'staging',
      runtimeVersion: '1.0.0',
      minRuntimeVersion: '1.0.0',
      releaseId: 'rel-20270102-dryrun',
      bundleFile,
      privateKeyPem: privateKey,
    });

    assert.equal(prepared.manifest.platform, 'android');
    assert.equal(prepared.manifest.channel, 'staging');
    assert.equal(prepared.manifest.runtimeVersion, '1.0.0');
    assert.equal(prepared.manifest.bundleSize, bundleContent.byteLength);
    assert.equal(
      prepared.manifest.sha256,
      crypto.createHash('sha256').update(bundleContent).digest('hex'),
    );
    assert.equal(
      verifyManifestSignature(prepared.manifest, publicKey),
      true,
    );

    // 변조된 매니페스트는 검증 실패(fail-closed)
    assert.equal(
      verifyManifestSignature({...prepared.manifest, sha256: '0'.repeat(64)}, publicKey),
      false,
    );

    // --dry-run 실행 시 외부 명령어 호출 0건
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

test('Cloudflare Worker 매니페스트/번들 서빙: 200 서명 매니페스트·204 최신 스킵·R2 불변 캐시·경로 탈출 차단·개인정보 비로깅', async () => {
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
      bundleFile,
      privateKeyPem: privateKey,
    });

    await bucket.put(prepared.bundleR2Key, bundleContent, {
      httpMetadata: {contentType: 'application/octet-stream'},
    });
    await bucket.put(prepared.manifestR2Key, JSON.stringify(prepared.manifest), {
      httpMetadata: {contentType: 'application/json'},
    });

    // 1) 매니페스트 조회 -> 200 + 서명 유지 + bundleUrl 조합
    const res = await worker.fetch(
      new Request('https://ota.gahwamansasung.kr/api/v1/manifest?platform=ios&channel=production&runtimeVersion=1.0.0'),
      env,
    );
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
    const json = await res.json();
    assert.equal(json.releaseId, 'rel-20270102-ios1');
    assert.equal(
      json.bundleUrl,
      'https://ota.gahwamansasung.kr/bundles/ios/production/rel-20270102-ios1/main.jsbundle',
    );
    assert.equal(verifyManifestSignature(json, publicKey), true);
    assert.ok(buildCanonicalManifestPayload(json).includes('gahwa-ota-v1'));

    // 2) 동일 releaseId 조회 -> 204 Up-to-date
    const res204 = await worker.fetch(
      new Request(
        'https://ota.gahwamansasung.kr/api/v1/manifest?platform=ios&channel=production&runtimeVersion=1.0.0&currentReleaseId=rel-20270102-ios1',
      ),
      env,
    );
    assert.equal(res204.status, 204);

    // 3) 다른 runtimeVersion 조회 -> 204 (호환 릴리스 없음)
    const resRvMiss = await worker.fetch(
      new Request('https://ota.gahwamansasung.kr/api/v1/manifest?platform=ios&channel=production&runtimeVersion=2.0.0'),
      env,
    );
    assert.equal(resRvMiss.status, 204);

    // 4) 불변 번들 다운로드 -> 200 + Cache-Control: immutable + 바이트 일치
    const bundleRes = await worker.fetch(
      new Request('https://ota.gahwamansasung.kr/bundles/ios/production/rel-20270102-ios1/main.jsbundle'),
      env,
    );
    assert.equal(bundleRes.status, 200);
    assert.equal(bundleRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    const downloaded = Buffer.from(await bundleRes.arrayBuffer());
    assert.deepEqual(downloaded, bundleContent);

    // 5) 경로 탈출 및 잘못된 파라미터 차단 -> 400
    const badPath = await worker.fetch(
      new Request('https://ota.gahwamansasung.kr/bundles/ios/production/..%2Fsecret/main.jsbundle'),
      env,
    );
    assert.equal(badPath.status, 400);

    const badChannel = await worker.fetch(
      new Request('https://ota.gahwamansasung.kr/api/v1/manifest?platform=ios&channel=evil&runtimeVersion=1.0.0'),
      env,
    );
    assert.equal(badChannel.status, 400);

    // 6) Worker 소스에 PII 로깅(CF-Connecting-IP, console.log 등) 0건
    const workerSrc = fs.readFileSync(
      path.resolve(path.dirname(new URL(import.meta.url).pathname), '../infra/ota-worker/src/index.mjs'),
      'utf8',
    );
    assert.equal(/cf-connecting-ip|x-forwarded-for|console\.log\(/i.test(workerSrc), false);
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }
});
