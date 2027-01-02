#!/usr/bin/env node
// 가화만사성 v5 Phase 1.5b 로컬 Cloudflare Workers KV(기본) / R2(옵트인) OTA 퍼블리셔 CLI (외부 의존성 0, --dry-run 기본 지원).
// - 서명 개인키(*.pem)는 저장소 외부 경로에서만 읽으며 절대 커밋·로그 출력 금지!
// - [L-2 정적 애셋 정책] OTA는 순수 JS 로직·문구 패치 전용이다. 신규 정적 이미지(require('*.png')),
//   글꼴, 네이티브 모듈 변경은 반드시 Play Store / App Store 바이너리 릴리스로 배포해야 한다.
// - 사용 예시 (승인 후 Workers KV 스테이징):
//   node scripts/ota-publish-r2.mjs \
//     --backend kv --kv-namespace-id <KV_NS_ID> \
//     --platform android --channel staging --runtime-version 1.0.0 \
//     --bundle /path/to/index.android.bundle \
//     --private-key-file /path/outside-repo/ota-signing-private.pem --dry-run

import {execFileSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const CANONICAL_PREFIX = 'gahwa-ota-v1';
const PLATFORMS = new Set(['android', 'ios']);
const CHANNELS = new Set(['staging', 'production']);
const BACKENDS = new Set(['kv', 'r2']);
// [H-1] `.` 및 `..` 전면 차단
const RELEASE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const RUNTIME_VERSION_INPUT_RE = /^[0-9]+\.[0-9]+(?:\.[0-9]+)?(?:-[a-zA-Z0-9._-]+)?$/;
const MAX_BUNDLE_BYTES = 25 * 1024 * 1024;
const DEFAULT_REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function isPathInsideDir(targetPath, dirPath) {
  const rel = path.relative(dirPath, targetPath);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

/**
 * 서명 개인키가 저장소 내부 경로(심볼릭 링크 포함)에 위치하지 않았는지 Fail-Closed 검증한다.
 */
export function assertExternalPrivateKeyPath(privateKeyFile, repoRoot = DEFAULT_REPO_ROOT) {
  if (typeof privateKeyFile !== 'string' || !privateKeyFile.trim()) {
    throw new Error('Private key file path is required');
  }
  const resolvedRepo = fs.existsSync(repoRoot) ? fs.realpathSync(repoRoot) : path.resolve(repoRoot);
  const rawResolvedRepo = path.resolve(repoRoot);
  const resolvedKey = path.resolve(privateKeyFile);

  if (isPathInsideDir(resolvedKey, resolvedRepo) || isPathInsideDir(resolvedKey, rawResolvedRepo)) {
    throw new Error('Private key file must be stored outside the repository root (never store *.pem inside the repo)');
  }
  if (fs.existsSync(resolvedKey)) {
    const realKey = fs.realpathSync(resolvedKey);
    if (isPathInsideDir(realKey, resolvedRepo) || isPathInsideDir(realKey, rawResolvedRepo)) {
      throw new Error('Private key symlink resolves inside the repository root (blocked)');
    }
    return realKey;
  }
  return resolvedKey;
}

export function normalizeRuntimeVersion(raw) {
  const core = String(raw).split('-')[0].trim();
  const parts = core.split('.');
  if (parts.length === 2) {
    return `${parts[0]}.${parts[1]}.0`;
  }
  return `${parts[0]}.${parts[1]}.${parts[2]}`;
}

export function buildCanonicalManifestPayload(manifest) {
  const rollback = Boolean(manifest.rollbackToEmbedded);
  return [
    CANONICAL_PREFIX,
    `releaseId=${manifest.releaseId}`,
    `manifestSeq=${manifest.manifestSeq}`,
    `publishedAt=${manifest.publishedAt}`,
    `platform=${manifest.platform}`,
    `channel=${manifest.channel}`,
    `runtimeVersion=${normalizeRuntimeVersion(manifest.runtimeVersion)}`,
    `minRuntimeVersion=${normalizeRuntimeVersion(manifest.minRuntimeVersion)}`,
    `rollbackToEmbedded=${rollback ? 'true' : 'false'}`,
    `sha256=${rollback ? '' : String(manifest.sha256).toLowerCase()}`,
    `bundleSize=${rollback ? 0 : manifest.bundleSize}`,
    `bundlePath=${rollback ? '' : manifest.bundlePath}`,
  ].join('\n');
}

export function signManifestPayload(unsignedManifest, privateKeyPem) {
  const canonical = buildCanonicalManifestPayload(unsignedManifest);
  const sig = crypto.sign('sha256', Buffer.from(canonical, 'utf8'), privateKeyPem);
  return sig.toString('base64');
}

export function verifyManifestSignature(manifest, publicKeyPem) {
  try {
    if (!manifest || typeof manifest.signature !== 'string' || !manifest.signature) {
      return false;
    }
    const canonical = buildCanonicalManifestPayload(manifest);
    return crypto.verify(
      'sha256',
      Buffer.from(canonical, 'utf8'),
      publicKeyPem,
      Buffer.from(manifest.signature, 'base64'),
    );
  } catch {
    return false;
  }
}

export function defaultBundleFilename(platform) {
  return platform === 'ios' ? 'main.jsbundle' : 'index.android.bundle';
}

export function prepareOtaRelease({
  platform,
  channel,
  runtimeVersion,
  minRuntimeVersion = runtimeVersion,
  releaseId,
  manifestSeq = Math.floor(Date.now() / 1000),
  bundleFile,
  rollbackToEmbedded = false,
  privateKeyPem,
  publicKeyPem,
  publishedAt = new Date().toISOString(),
}) {
  if (!PLATFORMS.has(platform)) {
    throw new Error(`Unsupported platform: ${platform}`);
  }
  if (!CHANNELS.has(channel)) {
    throw new Error(`Unsupported channel: ${channel}`);
  }
  if (!RUNTIME_VERSION_INPUT_RE.test(runtimeVersion) || !RUNTIME_VERSION_INPUT_RE.test(minRuntimeVersion)) {
    throw new Error('runtimeVersion and minRuntimeVersion must be valid semver (e.g. 1.0 or 1.0.0)');
  }
  const normalizedRv = normalizeRuntimeVersion(runtimeVersion);
  const normalizedMinRv = normalizeRuntimeVersion(minRuntimeVersion);

  const effectiveReleaseId =
    releaseId || `rel-${new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)}`;
  if (!RELEASE_ID_RE.test(effectiveReleaseId)) {
    throw new Error(`Invalid releaseId (must match ${RELEASE_ID_RE}): ${effectiveReleaseId}`);
  }
  const effectiveSeq = Number(manifestSeq);
  if (!Number.isSafeInteger(effectiveSeq) || effectiveSeq <= 0) {
    throw new Error(`Invalid manifestSeq (must be positive integer): ${manifestSeq}`);
  }
  if (typeof publishedAt !== 'string' || !publishedAt.trim()) {
    throw new Error('publishedAt must be a non-empty ISO timestamp');
  }
  if (!privateKeyPem || !privateKeyPem.includes('PRIVATE KEY')) {
    throw new Error('Valid ECDSA P-256 privateKeyPem is required');
  }

  let sha256 = '';
  let bundleSize = 0;
  let bundlePath = '';
  let bundleKey = null;
  let bundleMetaKey = null;
  let bundleMeta = null;
  let resolvedBundleFile = null;

  if (!rollbackToEmbedded) {
    if (!bundleFile || !fs.existsSync(bundleFile)) {
      throw new Error(`Bundle file not found: ${bundleFile}`);
    }
    resolvedBundleFile = path.resolve(bundleFile);
    const bytes = fs.readFileSync(resolvedBundleFile);
    if (bytes.byteLength <= 0 || bytes.byteLength > MAX_BUNDLE_BYTES) {
      throw new Error(`Bundle size out of bounds (1..${MAX_BUNDLE_BYTES} bytes)`);
    }
    sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    bundleSize = bytes.byteLength;
    const filename = defaultBundleFilename(platform);
    bundleKey = `bundles/${platform}/${channel}/${effectiveReleaseId}/${filename}`;
    bundleMetaKey = `${bundleKey}.meta`;
    bundlePath = `/${bundleKey}`;
    bundleMeta = {
      etag: `"${sha256}"`,
      size: bundleSize,
      sha256,
      contentType: 'application/octet-stream',
      releaseId: effectiveReleaseId,
      platform,
      channel,
    };
  }

  const unsignedManifest = {
    releaseId: effectiveReleaseId,
    manifestSeq: effectiveSeq,
    publishedAt,
    platform,
    channel,
    runtimeVersion: normalizedRv,
    minRuntimeVersion: normalizedMinRv,
    rollbackToEmbedded: Boolean(rollbackToEmbedded),
    sha256,
    bundleSize,
    bundlePath,
  };

  const signature = signManifestPayload(unsignedManifest, privateKeyPem);
  const manifest = {...unsignedManifest, signature};

  // 서명 직후 대응 공개키로 자가 검증(Fail-Closed)
  const derivedPublicKey =
    publicKeyPem ||
    crypto.createPublicKey(privateKeyPem).export({type: 'spki', format: 'pem'}).toString();
  if (!verifyManifestSignature(manifest, derivedPublicKey)) {
    throw new Error('Self-verification of ECDSA P-256 manifest signature failed');
  }

  const manifestKey = `manifests/${platform}/${channel}/${normalizedRv}/latest.json`;
  return {
    manifest,
    manifestKey,
    manifestR2Key: manifestKey,
    bundleKey,
    bundleR2Key: bundleKey,
    bundleMetaKey,
    bundleMeta,
    bundleFile: resolvedBundleFile,
  };
}

export async function publishOtaRelease({
  prepared,
  backend = 'kv',
  bucket = 'gahwa-ota-bundles',
  kvNamespaceId = process.env.OTA_KV_NAMESPACE_ID || '',
  wranglerConfig = '',
  kvBinding = 'OTA_KV',
  wranglerBin = process.env.WRANGLER_BIN || 'wrangler',
  dryRun = true,
  execRunner = (cmd, args) => execFileSync(cmd, args, {stdio: ['ignore', process.stderr, process.stderr]}),
}) {
  const effectiveBackend = String(backend || 'kv').trim().toLowerCase();
  if (!BACKENDS.has(effectiveBackend)) {
    throw new Error(`Unsupported backend: ${backend} (expected kv or r2)`);
  }
  const effectiveWranglerBin = String(wranglerBin || 'wrangler').trim();
  if (!effectiveWranglerBin) {
    throw new Error('wranglerBin must be a non-empty executable path or command');
  }

  const effectiveBundleKey = prepared.bundleKey ?? prepared.bundleR2Key ?? null;
  const effectiveManifestKey = prepared.manifestKey ?? prepared.manifestR2Key;
  const effectiveBundleMetaKey =
    prepared.bundleMetaKey ?? (effectiveBundleKey ? `${effectiveBundleKey}.meta` : null);

  if (effectiveBackend === 'kv') {
    const operations = [];
    if (effectiveBundleKey && prepared.bundleFile) {
      operations.push({
        key: effectiveBundleKey,
        kvKey: effectiveBundleKey,
        contentType: 'application/octet-stream',
        cacheControl: 'public, max-age=31536000, immutable',
        sourceFile: prepared.bundleFile,
        metadata: prepared.bundleMeta ?? null,
      });
      if (effectiveBundleMetaKey && prepared.bundleMeta) {
        operations.push({
          key: effectiveBundleMetaKey,
          kvKey: effectiveBundleMetaKey,
          contentType: 'application/json',
          cacheControl: 'public, max-age=31536000, immutable',
          sourceJson: JSON.stringify(prepared.bundleMeta),
          tmpFilename: 'bundle.meta.json',
        });
      }
    }
    operations.push({
      key: effectiveManifestKey,
      kvKey: effectiveManifestKey,
      contentType: 'application/json',
      cacheControl: 'public, max-age=60, stale-while-revalidate=300',
      sourceJson: JSON.stringify(prepared.manifest, null, 2),
      tmpFilename: 'latest.json',
    });

    const summarizeKvOps = ops =>
      ops.map(({key, kvKey, contentType, cacheControl, metadata}) => ({
        key,
        kvKey,
        contentType,
        cacheControl,
        ...(metadata ? {hasMetadata: true} : {}),
      }));

    if (dryRun) {
      return {
        dryRun: true,
        backend: 'kv',
        kvNamespaceId: kvNamespaceId || null,
        wranglerConfig: wranglerConfig || null,
        wranglerBin: effectiveWranglerBin,
        manifest: prepared.manifest,
        operations: summarizeKvOps(operations),
      };
    }

    const cleanNsId = String(kvNamespaceId || '').trim();
    const cleanConfig = String(wranglerConfig || '').trim();
    if (!cleanNsId && !cleanConfig) {
      throw new Error(
        'Workers KV publish requires --kv-namespace-id (or OTA_KV_NAMESPACE_ID) or --wrangler-config',
      );
    }
    if (cleanNsId && /^REPLACE_WITH_/i.test(cleanNsId)) {
      throw new Error('Placeholder KV namespace ID is not allowed for live publish');
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-ota-kv-'));
    try {
      for (const op of operations) {
        let fileArg = op.sourceFile;
        if (!fileArg) {
          fileArg = path.join(tmpDir, op.tmpFilename);
          fs.writeFileSync(fileArg, op.sourceJson, 'utf8');
        }
        const args = ['kv', 'key', 'put', op.kvKey, '--path', fileArg];
        if (cleanNsId) {
          args.push('--namespace-id', cleanNsId);
        } else {
          args.push('--config', cleanConfig, '--binding', kvBinding);
        }
        if (op.metadata) {
          args.push('--metadata', JSON.stringify(op.metadata));
        }
        args.push('--remote');
        execRunner(effectiveWranglerBin, args);
      }
    } finally {
      fs.rmSync(tmpDir, {recursive: true, force: true});
    }

    return {
      dryRun: false,
      backend: 'kv',
      kvNamespaceId: cleanNsId || null,
      wranglerConfig: cleanConfig || null,
      wranglerBin: effectiveWranglerBin,
      manifest: prepared.manifest,
      operations: summarizeKvOps(operations),
    };
  }

  // R2 백엔드 (향후 옵트인용 100% 보존)
  const operations = [];
  if (effectiveBundleKey && prepared.bundleFile) {
    operations.push({
      key: effectiveBundleKey,
      r2Key: effectiveBundleKey,
      contentType: 'application/octet-stream',
      cacheControl: 'public, max-age=31536000, immutable',
      sourceFile: prepared.bundleFile,
    });
  }
  operations.push({
    key: effectiveManifestKey,
    r2Key: effectiveManifestKey,
    contentType: 'application/json',
    cacheControl: 'public, max-age=60, stale-while-revalidate=300',
    sourceJson: JSON.stringify(prepared.manifest, null, 2),
  });

  const summarizeR2Ops = ops =>
    ops.map(({key, r2Key, contentType, cacheControl}) => ({
      key,
      r2Key,
      contentType,
      cacheControl,
    }));

  if (dryRun) {
    return {
      dryRun: true,
      backend: 'r2',
      bucket,
      wranglerBin: effectiveWranglerBin,
      manifest: prepared.manifest,
      operations: summarizeR2Ops(operations),
    };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-ota-manifest-'));
  try {
    const manifestTmpFile = path.join(tmpDir, 'latest.json');
    fs.writeFileSync(manifestTmpFile, JSON.stringify(prepared.manifest, null, 2), 'utf8');

    for (const op of operations) {
      const fileArg = op.sourceFile ?? manifestTmpFile;
      execRunner(effectiveWranglerBin, [
        'r2',
        'object',
        'put',
        `${bucket}/${op.r2Key}`,
        '--file',
        fileArg,
        '--content-type',
        op.contentType,
        '--cache-control',
        op.cacheControl,
        '--remote',
      ]);
    }
  } finally {
    fs.rmSync(tmpDir, {recursive: true, force: true});
  }

  return {
    dryRun: false,
    backend: 'r2',
    bucket,
    wranglerBin: effectiveWranglerBin,
    manifest: prepared.manifest,
    operations: summarizeR2Ops(operations),
  };
}

function parseArgs(argv) {
  const out = {
    backend: 'kv',
    dryRun: false,
    rollbackToEmbedded: false,
    bucket: 'gahwa-ota-bundles',
    kvBinding: 'OTA_KV',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--dry-run') {
      out.dryRun = true;
    } else if (a === '--rollback-to-embedded') {
      out.rollbackToEmbedded = true;
    } else if (a === '--help' || a === '-h') {
      out.help = true;
    } else if (a.startsWith('--')) {
      const key = a.slice(2).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      out[key] = argv[i + 1];
      i += 1;
    }
  }
  return out;
}

const isCliEntry = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCliEntry) {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(
      'Usage: node scripts/ota-publish-r2.mjs --backend kv|r2 [--kv-namespace-id <id> | --wrangler-config <toml>] [--bucket <r2-bucket>] [--wrangler-bin <path>] --platform android|ios --channel staging|production --runtime-version 1.0.0 (--bundle <file> | --rollback-to-embedded) --private-key-file <external-pem> [--manifest-seq <int>] [--dry-run]\n' +
        'Policy: OTA is strictly for pure JS logic/copy patches. New static images/fonts/native modules require a Play Store / App Store release.',
    );
    process.exit(0);
  }
  if (!args.privateKeyFile || !fs.existsSync(args.privateKeyFile)) {
    console.error('[ota-publish] --private-key-file is required (must be outside the repository, never commit *.pem)');
    process.exit(1);
  }
  const safePrivateKeyPath = assertExternalPrivateKeyPath(args.privateKeyFile);
  const privateKeyPem = fs.readFileSync(safePrivateKeyPath, 'utf8');
  const publicKeyPem = args.publicKeyFile ? fs.readFileSync(args.publicKeyFile, 'utf8') : undefined;
  const prepared = prepareOtaRelease({
    platform: args.platform,
    channel: args.channel,
    runtimeVersion: args.runtimeVersion,
    minRuntimeVersion: args.minRuntimeVersion || args.runtimeVersion,
    releaseId: args.releaseId,
    ...(args.manifestSeq ? {manifestSeq: Number(args.manifestSeq)} : {}),
    bundleFile: args.bundle,
    rollbackToEmbedded: args.rollbackToEmbedded,
    privateKeyPem,
    publicKeyPem,
  });
  const res = await publishOtaRelease({
    prepared,
    backend: args.backend,
    bucket: args.bucket,
    kvNamespaceId: args.kvNamespaceId,
    wranglerConfig: args.wranglerConfig,
    kvBinding: args.kvBinding,
    wranglerBin: args.wranglerBin,
    dryRun: args.dryRun,
  });
  console.log(JSON.stringify(res, null, 2));
}
