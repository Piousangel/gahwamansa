// 가화만사성 v5 Phase 1.5 자체 호스팅 Cloudflare Workers + R2 OTA 서버.
// - 개인정보 비수집: IP / 기기 ID / 가족 ID / 쿠키 읽기·로깅 0건.
// - [H-1] RELEASE_ID_RE = ^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$ (`.`/`..` 전면 금지)
// - [H-2] iOS 2자리('1.0') 및 Android 접미사('1.0.0-staging') runtimeVersion 자동 정규화
// - [M-4] 저장된 매니페스트 교차 필드(bundlePath·bundleSize 상한 25MB·manifestSeq·publishedAt) 엄격 검증

const PLATFORMS = new Set(['android', 'ios']);
const RUNTIME_VERSION_INPUT_RE = /^[0-9]+\.[0-9]+(?:\.[0-9]+)?(?:-[a-zA-Z0-9._-]+)?$/;
const RELEASE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const SHA256_RE = /^[a-f0-9]{64}$/;
const MAX_BUNDLE_BYTES = 25 * 1024 * 1024;
const BUNDLE_PATH_RE =
  /^\/bundles\/(android|ios)\/(staging|production)\/([A-Za-z0-9][A-Za-z0-9_-]{0,63})\/(index\.android\.bundle|main\.jsbundle)$/;

const BASE_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};

function normalizeRuntimeVersion(raw) {
  const core = String(raw).split('-')[0].trim();
  const parts = core.split('.');
  if (parts.length === 2) {
    return `${parts[0]}.${parts[1]}.0`;
  }
  return `${parts[0]}.${parts[1]}.${parts[2]}`;
}

function expectedBundleFilename(platform) {
  return platform === 'ios' ? 'main.jsbundle' : 'index.android.bundle';
}

function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...BASE_SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

function emptyResponse(status, extraHeaders = {}) {
  return new Response(null, {
    status,
    headers: {
      ...BASE_SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

function allowedChannelsFromEnv(env) {
  const raw = typeof env?.ALLOWED_CHANNELS === 'string' ? env.ALLOWED_CHANNELS : 'staging,production';
  return new Set(
    raw
      .split(',')
      .map(s => s.trim())
      .filter(Boolean),
  );
}

function isValidStoredManifest(data, expectedPlatform, expectedChannel, expectedRuntimeVersion) {
  if (!data || typeof data !== 'object') {
    return false;
  }
  if (typeof data.releaseId !== 'string' || !RELEASE_ID_RE.test(data.releaseId)) {
    return false;
  }
  if (!Number.isSafeInteger(data.manifestSeq) || data.manifestSeq <= 0) {
    return false;
  }
  if (typeof data.publishedAt !== 'string' || !data.publishedAt.trim()) {
    return false;
  }
  if (data.platform !== expectedPlatform || data.channel !== expectedChannel) {
    return false;
  }
  if (
    typeof data.runtimeVersion !== 'string' ||
    !RUNTIME_VERSION_INPUT_RE.test(data.runtimeVersion) ||
    normalizeRuntimeVersion(data.runtimeVersion) !== expectedRuntimeVersion ||
    typeof data.minRuntimeVersion !== 'string' ||
    !RUNTIME_VERSION_INPUT_RE.test(data.minRuntimeVersion)
  ) {
    return false;
  }
  if (typeof data.signature !== 'string' || data.signature.length < 32) {
    return false;
  }
  if (data.rollbackToEmbedded === true) {
    return true;
  }
  if (typeof data.sha256 !== 'string' || !SHA256_RE.test(data.sha256.toLowerCase())) {
    return false;
  }
  if (
    typeof data.bundleSize !== 'number' ||
    !Number.isInteger(data.bundleSize) ||
    data.bundleSize <= 0 ||
    data.bundleSize > MAX_BUNDLE_BYTES
  ) {
    return false;
  }
  // [M-4] 교차 필드 일치 검증: bundlePath가 (platform, channel, releaseId, filename)과 정확히 일치해야 함
  const expectedPath = `/bundles/${expectedPlatform}/${expectedChannel}/${data.releaseId}/${expectedBundleFilename(expectedPlatform)}`;
  if (typeof data.bundlePath !== 'string' || data.bundlePath !== expectedPath || !BUNDLE_PATH_RE.test(data.bundlePath)) {
    return false;
  }
  return true;
}

async function handleManifestRequest(url, env) {
  const platform = url.searchParams.get('platform') ?? '';
  const channel = url.searchParams.get('channel') ?? '';
  const rawRuntimeVersion = url.searchParams.get('runtimeVersion') ?? '';
  const currentReleaseId = url.searchParams.get('currentReleaseId') ?? '';

  const allowedChannels = allowedChannelsFromEnv(env);
  if (!PLATFORMS.has(platform) || !allowedChannels.has(channel) || !RUNTIME_VERSION_INPUT_RE.test(rawRuntimeVersion)) {
    return jsonResponse({error: 'invalid_query_parameters'}, 400, {'Cache-Control': 'no-store'});
  }
  if (currentReleaseId && !RELEASE_ID_RE.test(currentReleaseId)) {
    return jsonResponse({error: 'invalid_current_release_id'}, 400, {'Cache-Control': 'no-store'});
  }
  if (!env?.OTA_BUCKET) {
    return jsonResponse({error: 'storage_unavailable'}, 503, {'Cache-Control': 'no-store'});
  }

  const runtimeVersion = normalizeRuntimeVersion(rawRuntimeVersion);
  const manifestKey = `manifests/${platform}/${channel}/${runtimeVersion}/latest.json`;
  const obj = await env.OTA_BUCKET.get(manifestKey);
  if (!obj) {
    return emptyResponse(204, {'Cache-Control': 'public, max-age=60'});
  }

  let manifest;
  try {
    manifest = JSON.parse(await obj.text());
  } catch {
    return jsonResponse({error: 'corrupt_manifest'}, 502, {'Cache-Control': 'no-store'});
  }

  if (!isValidStoredManifest(manifest, platform, channel, runtimeVersion)) {
    return jsonResponse({error: 'invalid_manifest'}, 502, {'Cache-Control': 'no-store'});
  }

  if (currentReleaseId && manifest.releaseId === currentReleaseId && !manifest.rollbackToEmbedded) {
    return emptyResponse(204, {'Cache-Control': 'public, max-age=60'});
  }

  const responseBody = {
    releaseId: manifest.releaseId,
    manifestSeq: manifest.manifestSeq,
    publishedAt: manifest.publishedAt,
    platform: manifest.platform,
    channel: manifest.channel,
    runtimeVersion: normalizeRuntimeVersion(manifest.runtimeVersion),
    minRuntimeVersion: normalizeRuntimeVersion(manifest.minRuntimeVersion),
    rollbackToEmbedded: Boolean(manifest.rollbackToEmbedded),
    sha256: manifest.rollbackToEmbedded ? '' : manifest.sha256.toLowerCase(),
    bundleSize: manifest.rollbackToEmbedded ? 0 : manifest.bundleSize,
    bundlePath: manifest.rollbackToEmbedded ? '' : manifest.bundlePath,
    bundleUrl: manifest.rollbackToEmbedded ? '' : `${url.origin}${manifest.bundlePath}`,
    signature: manifest.signature,
  };

  return jsonResponse(responseBody, 200, {
    'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
  });
}

async function handleBundleRequest(request, url, env) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    return jsonResponse({error: 'invalid_bundle_path'}, 400, {'Cache-Control': 'no-store'});
  }
  if (decodedPath.includes('..') || decodedPath.includes('\0')) {
    return jsonResponse({error: 'invalid_bundle_path'}, 400, {'Cache-Control': 'no-store'});
  }

  const match = BUNDLE_PATH_RE.exec(decodedPath);
  if (!match) {
    return jsonResponse({error: 'invalid_bundle_path'}, 400, {'Cache-Control': 'no-store'});
  }

  const [, platform, channel, releaseId, filename] = match;
  if (!allowedChannelsFromEnv(env).has(channel) || filename !== expectedBundleFilename(platform)) {
    return jsonResponse({error: 'invalid_bundle_path'}, 400, {'Cache-Control': 'no-store'});
  }
  if (!env?.OTA_BUCKET) {
    return jsonResponse({error: 'storage_unavailable'}, 503, {'Cache-Control': 'no-store'});
  }

  const r2Key = `bundles/${platform}/${channel}/${releaseId}/${filename}`;
  const isHead = request.method === 'HEAD';
  const obj = isHead ? await env.OTA_BUCKET.head(r2Key) : await env.OTA_BUCKET.get(r2Key);
  if (!obj) {
    return jsonResponse({error: 'bundle_not_found'}, 404, {'Cache-Control': 'no-store'});
  }

  const headers = {
    'Content-Type': 'application/octet-stream',
    'Cache-Control': 'public, max-age=31536000, immutable',
    ...BASE_SECURITY_HEADERS,
    ...(obj.httpEtag ? {ETag: obj.httpEtag} : {}),
    ...(typeof obj.size === 'number' ? {'Content-Length': String(obj.size)} : {}),
  };

  const ifNoneMatch = request.headers.get('If-None-Match');
  if (ifNoneMatch && obj.httpEtag && ifNoneMatch === obj.httpEtag) {
    return emptyResponse(304, headers);
  }

  return new Response(isHead ? null : obj.body, {status: 200, headers});
}

export default {
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonResponse({error: 'method_not_allowed'}, 405, {
        Allow: 'GET, HEAD',
        'Cache-Control': 'no-store',
      });
    }

    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return jsonResponse({ok: true, service: 'gahwa-ota-worker'}, 200, {
        'Cache-Control': 'no-store',
      });
    }
    if (url.pathname === '/api/v1/manifest') {
      return handleManifestRequest(url, env);
    }
    if (url.pathname.startsWith('/bundles/')) {
      return handleBundleRequest(request, url, env);
    }
    return jsonResponse({error: 'not_found'}, 404, {'Cache-Control': 'no-store'});
  },
};
