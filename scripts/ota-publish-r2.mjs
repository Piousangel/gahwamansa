#!/usr/bin/env node
// 가화만사성 v5 Phase 1.5 로컬 Cloudflare R2 OTA 퍼블리셔 CLI (외부 의존성 0, --dry-run 기본 지원).
// - 서명 개인키(*.pem)는 gitignore된 로컬 경로에서만 읽으며 절대 커밋·로그 출력 금지!
// - [L-2 정적 애셋 정책] OTA는 순수 JS 로직·문구 패치 전용이다. 신규 정적 이미지(require('*.png')),
//   글꼴, 네이티브 모듈 변경은 반드시 Play Store / App Store 바이너리 릴리스로 배포해야 한다.
// - 사용 예시 (실배포 승인 후):
//   node scripts/ota-publish-r2.mjs \
//     --platform android --channel staging --runtime-version 1.0.0 \
//     --bundle /path/to/index.android.bundle \
//     --private-key-file /path/outside-repo/ota-signing-private.pem \
//     --bucket gahwa-ota-bundles --dry-run

import {execFileSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const CANONICAL_PREFIX = 'gahwa-ota-v1';
const PLATFORMS = new Set(['android', 'ios']);
const CHANNELS = new Set(['staging', 'production']);
// [H-1] `.` 및 `..` 전면 차단
const RELEASE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const RUNTIME_VERSION_INPUT_RE = /^[0-9]+\.[0-9]+(?:\.[0-9]+)?(?:-[a-zA-Z0-9._-]+)?$/;
const MAX_BUNDLE_BYTES = 25 * 1024 * 1024;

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
  let bundleR2Key = null;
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
    bundleR2Key = `bundles/${platform}/${channel}/${effectiveReleaseId}/${filename}`;
    bundlePath = `/${bundleR2Key}`;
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

  const manifestR2Key = `manifests/${platform}/${channel}/${normalizedRv}/latest.json`;
  return {
    manifest,
    manifestR2Key,
    bundleR2Key,
    bundleFile: resolvedBundleFile,
  };
}

export async function publishOtaRelease({
  prepared,
  bucket = 'gahwa-ota-bundles',
  dryRun = true,
  execRunner = (cmd, args) => execFileSync(cmd, args, {stdio: 'inherit'}),
}) {
  const operations = [];
  if (prepared.bundleR2Key && prepared.bundleFile) {
    operations.push({
      r2Key: prepared.bundleR2Key,
      contentType: 'application/octet-stream',
      cacheControl: 'public, max-age=31536000, immutable',
      sourceFile: prepared.bundleFile,
    });
  }
  operations.push({
    r2Key: prepared.manifestR2Key,
    contentType: 'application/json',
    cacheControl: 'public, max-age=60, stale-while-revalidate=300',
    sourceJson: JSON.stringify(prepared.manifest, null, 2),
  });

  if (dryRun) {
    return {
      dryRun: true,
      bucket,
      manifest: prepared.manifest,
      operations: operations.map(({r2Key, contentType, cacheControl}) => ({
        r2Key,
        contentType,
        cacheControl,
      })),
    };
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-ota-manifest-'));
  try {
    const manifestTmpFile = path.join(tmpDir, 'latest.json');
    fs.writeFileSync(manifestTmpFile, JSON.stringify(prepared.manifest, null, 2), 'utf8');

    for (const op of operations) {
      const fileArg = op.sourceFile ?? manifestTmpFile;
      execRunner('wrangler', [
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
    bucket,
    manifest: prepared.manifest,
    operations: operations.map(({r2Key, contentType, cacheControl}) => ({
      r2Key,
      contentType,
      cacheControl,
    })),
  };
}

function parseArgs(argv) {
  const out = {dryRun: false, rollbackToEmbedded: false, bucket: 'gahwa-ota-bundles'};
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
      'Usage: node scripts/ota-publish-r2.mjs --platform android|ios --channel staging|production --runtime-version 1.0.0 --bundle <file> --private-key-file <pem> [--manifest-seq <int>] [--dry-run]\n' +
        'Policy: OTA is strictly for pure JS logic/copy patches. New static images/fonts/native modules require a Play Store / App Store release.',
    );
    process.exit(0);
  }
  if (!args.privateKeyFile || !fs.existsSync(args.privateKeyFile)) {
    console.error('[ota-publish-r2] --private-key-file is required (never commit *.pem)');
    process.exit(1);
  }
  const privateKeyPem = fs.readFileSync(args.privateKeyFile, 'utf8');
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
    bucket: args.bucket,
    dryRun: args.dryRun,
  });
  console.log(JSON.stringify(res, null, 2));
}
