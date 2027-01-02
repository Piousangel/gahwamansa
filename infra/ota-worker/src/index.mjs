// 가화만사성 v5 Phase 1.5b 자체 호스팅 Cloudflare Workers 듀얼 스토리지(Workers KV + R2 옵트인) OTA 서버.
// - 개인정보 비수집: IP / 기기 ID / 가족 ID / 쿠키 읽기·로깅 0건.
// - [H-1] RELEASE_ID_RE = ^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$ (`.`/`..` 전면 금지)
// - [H-2] iOS 2자리('1.0') 및 Android 접미사('1.0.0-staging') runtimeVersion 자동 정규화
// - [M-4] 저장된 매니페스트 교차 필드(bundlePath·bundleSize 상한 25MB·manifestSeq·publishedAt) 엄격 검증
// - [P1.5b] Workers KV 어댑터 추가 (R2 어댑터 100% 보존, HEAD 요청 시 .meta/list 메타데이터만 읽어 번들 바디 읽기 0건)

const PLATFORMS = new Set(['android', 'ios']);
const RUNTIME_VERSION_INPUT_RE = /^[0-9]+\.[0-9]+(?:\.[0-9]+)?(?:-[a-zA-Z0-9._-]+)?$/;
const RELEASE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const SHA256_RE = /^[a-f0-9]{64}$/;
const QUOTED_ETAG_RE = /^"[A-Za-z0-9._-]{8,128}"$/;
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

function jsonResponse(body, status = 200, extraHeaders = {}, isHead = false) {
  return new Response(isHead ? null : JSON.stringify(body), {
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

function normalizeKvBundleMeta(raw) {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const size = Number(raw.size);
  if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_BUNDLE_BYTES) {
    return null;
  }
  let etag = null;
  if (typeof raw.etag === 'string' && QUOTED_ETAG_RE.test(raw.etag)) {
    etag = raw.etag;
  } else if (typeof raw.sha256 === 'string' && SHA256_RE.test(raw.sha256.toLowerCase())) {
    etag = `"${raw.sha256.toLowerCase()}"`;
  }
  return {size, etag};
}

async function computeSha256Etag(arrayBuffer) {
  const digest = await crypto.subtle.digest('SHA-256', arrayBuffer);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return `"${hex}"`;
}

function createR2StorageAdapter(bucket) {
  return {
    backend: 'r2',
    async getManifestText(key) {
      const obj = await bucket.get(key);
      if (!obj) {
        return null;
      }
      return obj.text();
    },
    async headBundle(key) {
      const obj = await bucket.head(key);
      if (!obj) {
        return null;
      }
      return {
        size: typeof obj.size === 'number' ? obj.size : null,
        etag: obj.httpEtag || null,
      };
    },
    async getBundle(key) {
      const obj = await bucket.get(key);
      if (!obj) {
        return null;
      }
      return {
        body: obj.body,
        size: typeof obj.size === 'number' ? obj.size : null,
        etag: obj.httpEtag || null,
      };
    },
  };
}

function createKvStorageAdapter(kv) {
  return {
    backend: 'kv',
    async getManifestText(key) {
      return kv.get(key, 'text');
    },
    async headBundle(key) {
      // HEAD 요청 시 원 번들 키를 절대 읽지 않고 소형 .meta 키 또는 KV list metadata만 조회한다.
      const metaText = await kv.get(`${key}.meta`, 'text');
      if (typeof metaText === 'string' && metaText) {
        try {
          const parsed = normalizeKvBundleMeta(JSON.parse(metaText));
          if (parsed) {
            return parsed;
          }
        } catch {
          return null;
        }
      }
      if (typeof kv.list === 'function') {
        const listed = await kv.list({prefix: key, limit: 1});
        const match = Array.isArray(listed?.keys)
          ? listed.keys.find(entry => entry && entry.name === key)
          : null;
        if (match?.metadata) {
          return normalizeKvBundleMeta(match.metadata);
        }
      }
      return null;
    },
    async getBundle(key) {
      let value = null;
      let metadata = null;
      if (typeof kv.getWithMetadata === 'function') {
        const res = await kv.getWithMetadata(key, {type: 'arrayBuffer'});
        value = res?.value ?? null;
        metadata = res?.metadata ?? null;
      } else {
        value = await kv.get(key, {type: 'arrayBuffer'});
      }
      if (!value) {
        return null;
      }
      const size = value.byteLength;
      if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_BUNDLE_BYTES) {
        return null;
      }
      const normalizedMeta = normalizeKvBundleMeta(metadata);
      const etag = normalizedMeta?.etag ?? (await computeSha256Etag(value));
      return {
        body: value,
        size,
        etag,
      };
    },
  };
}

function resolveStorageAdapter(env) {
  const preferred =
    typeof env?.OTA_STORAGE_BACKEND === 'string' ? env.OTA_STORAGE_BACKEND.trim().toLowerCase() : '';
  if (preferred === 'kv') {
    return env?.OTA_KV ? createKvStorageAdapter(env.OTA_KV) : null;
  }
  if (preferred === 'r2') {
    return env?.OTA_BUCKET ? createR2StorageAdapter(env.OTA_BUCKET) : null;
  }
  if (env?.OTA_KV) {
    return createKvStorageAdapter(env.OTA_KV);
  }
  if (env?.OTA_BUCKET) {
    return createR2StorageAdapter(env.OTA_BUCKET);
  }
  return null;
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

function buildBundleHeaders(metaOrObj) {
  return {
    'Content-Type': 'application/octet-stream',
    'Cache-Control': 'public, max-age=31536000, immutable',
    ...BASE_SECURITY_HEADERS,
    ...(metaOrObj.etag ? {ETag: metaOrObj.etag} : {}),
    ...(typeof metaOrObj.size === 'number' ? {'Content-Length': String(metaOrObj.size)} : {}),
  };
}

async function handleManifestRequest(request, url, env, storage) {
  const isHead = request.method === 'HEAD';
  const platform = url.searchParams.get('platform') ?? '';
  const channel = url.searchParams.get('channel') ?? '';
  const rawRuntimeVersion = url.searchParams.get('runtimeVersion') ?? '';
  const currentReleaseId = url.searchParams.get('currentReleaseId') ?? '';

  const allowedChannels = allowedChannelsFromEnv(env);
  if (!PLATFORMS.has(platform) || !allowedChannels.has(channel) || !RUNTIME_VERSION_INPUT_RE.test(rawRuntimeVersion)) {
    return jsonResponse({error: 'invalid_query_parameters'}, 400, {'Cache-Control': 'no-store'}, isHead);
  }
  if (currentReleaseId && !RELEASE_ID_RE.test(currentReleaseId)) {
    return jsonResponse({error: 'invalid_current_release_id'}, 400, {'Cache-Control': 'no-store'}, isHead);
  }
  if (!storage) {
    return jsonResponse({error: 'storage_unavailable'}, 503, {'Cache-Control': 'no-store'}, isHead);
  }

  const runtimeVersion = normalizeRuntimeVersion(rawRuntimeVersion);
  const manifestKey = `manifests/${platform}/${channel}/${runtimeVersion}/latest.json`;
  const rawText = await storage.getManifestText(manifestKey);
  if (!rawText) {
    return emptyResponse(204, {'Cache-Control': 'public, max-age=60'});
  }

  let manifest;
  try {
    manifest = JSON.parse(rawText);
  } catch {
    return jsonResponse({error: 'corrupt_manifest'}, 502, {'Cache-Control': 'no-store'}, isHead);
  }

  if (!isValidStoredManifest(manifest, platform, channel, runtimeVersion)) {
    return jsonResponse({error: 'invalid_manifest'}, 502, {'Cache-Control': 'no-store'}, isHead);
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

  return jsonResponse(
    responseBody,
    200,
    {
      'Cache-Control': 'public, max-age=60, stale-while-revalidate=300',
    },
    isHead,
  );
}

async function handleBundleRequest(request, url, env, storage) {
  const isHead = request.method === 'HEAD';
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    return jsonResponse({error: 'invalid_bundle_path'}, 400, {'Cache-Control': 'no-store'}, isHead);
  }
  if (decodedPath.includes('..') || decodedPath.includes('\0')) {
    return jsonResponse({error: 'invalid_bundle_path'}, 400, {'Cache-Control': 'no-store'}, isHead);
  }

  const match = BUNDLE_PATH_RE.exec(decodedPath);
  if (!match) {
    return jsonResponse({error: 'invalid_bundle_path'}, 400, {'Cache-Control': 'no-store'}, isHead);
  }

  const [, platform, channel, releaseId, filename] = match;
  if (!allowedChannelsFromEnv(env).has(channel) || filename !== expectedBundleFilename(platform)) {
    return jsonResponse({error: 'invalid_bundle_path'}, 400, {'Cache-Control': 'no-store'}, isHead);
  }
  if (!storage) {
    return jsonResponse({error: 'storage_unavailable'}, 503, {'Cache-Control': 'no-store'}, isHead);
  }

  const storageKey = `bundles/${platform}/${channel}/${releaseId}/${filename}`;
  const ifNoneMatch = request.headers.get('If-None-Match');

  if (isHead) {
    const meta = await storage.headBundle(storageKey);
    if (!meta) {
      return jsonResponse({error: 'bundle_not_found'}, 404, {'Cache-Control': 'no-store'}, true);
    }
    const headers = buildBundleHeaders(meta);
    if (ifNoneMatch && meta.etag && ifNoneMatch === meta.etag) {
      return emptyResponse(304, headers);
    }
    return emptyResponse(200, headers);
  }

  if (ifNoneMatch && storage.backend === 'kv') {
    const meta = await storage.headBundle(storageKey);
    if (meta && meta.etag && ifNoneMatch === meta.etag) {
      return emptyResponse(304, buildBundleHeaders(meta));
    }
  }

  const obj = await storage.getBundle(storageKey);
  if (!obj) {
    return jsonResponse({error: 'bundle_not_found'}, 404, {'Cache-Control': 'no-store'});
  }

  const headers = buildBundleHeaders(obj);
  if (ifNoneMatch && obj.etag && ifNoneMatch === obj.etag) {
    return emptyResponse(304, headers);
  }

  return new Response(obj.body, {status: 200, headers});
}

export default {
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonResponse({error: 'method_not_allowed'}, 405, {
        Allow: 'GET, HEAD',
        'Cache-Control': 'no-store',
      });
    }

    const isHead = request.method === 'HEAD';
    const url = new URL(request.url);
    const storage = resolveStorageAdapter(env);

    if (url.pathname === '/health') {
      return jsonResponse(
        {
          ok: true,
          service: 'gahwa-ota-worker',
          storage: storage ? storage.backend : 'unconfigured',
          kvBound: Boolean(env?.OTA_KV),
          r2Bound: Boolean(env?.OTA_BUCKET),
        },
        200,
        {
          'Cache-Control': 'no-store',
        },
        isHead,
      );
    }
    if (url.pathname === '/api/v1/manifest') {
      return handleManifestRequest(request, url, env, storage);
    }
    if (url.pathname.startsWith('/bundles/')) {
      return handleBundleRequest(request, url, env, storage);
    }
    return jsonResponse({error: 'not_found'}, 404, {'Cache-Control': 'no-store'}, isHead);
  },
};
