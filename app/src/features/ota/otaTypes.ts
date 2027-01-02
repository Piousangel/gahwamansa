export type OtaPlatform = 'android' | 'ios';
export type OtaChannel = 'staging' | 'production';
export type OtaActiveState = 'embedded' | 'pending' | 'confirmed';

export const OTA_CANONICAL_PREFIX = 'gahwa-ota-v1';
export const OTA_PRODUCTION_ALLOWED_HOST = 'ota.gahwamansasung.kr';
export const OTA_MAX_BUNDLE_BYTES = 25 * 1024 * 1024;
export const OTA_MAX_PENDING_BOOTS = 1;
export const OTA_MAX_QUARANTINE_ENTRIES = 20;

// [H-1] `.` 및 `..` 경로 순회 전면 금지
const RELEASE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const SHA256_RE = /^[a-f0-9]{64}$/;
// [P1.5b] staging 채널은 컴파일 타임 핀닝된 gahwa-ota-worker*.<subdomain>.workers.dev(또는 전용 staging 도메인)만 허용
const STAGING_ALLOWED_HOST_RE =
  /^(?:gahwa-ota-worker(?:-[a-z0-9-]+)?\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.workers\.dev|(?:ota-staging|staging-ota)\.gahwamansasung\.kr)$/;

export type OtaManifest = {
  releaseId: string;
  manifestSeq: number;
  publishedAt: string;
  platform: OtaPlatform;
  channel: OtaChannel;
  runtimeVersion: string;
  minRuntimeVersion: string;
  rollbackToEmbedded: boolean;
  sha256: string;
  bundleSize: number;
  bundlePath: string;
  bundleUrl?: string;
  signature: string;
};

export type OtaBootStatus = {
  activeReleaseId: string | null;
  activeState: OtaActiveState;
  runtimeVersion: string;
  channel: OtaChannel | null;
  allowedHost: string;
  otaConfigured: boolean;
  highestManifestSeq: number;
  quarantinedReleaseIds: string[];
  rolledBack: boolean;
};

export type OtaStateSnapshot = {
  binaryFingerprint: string;
  runtimeVersion: string;
  activeReleaseId: string | null;
  activeState: OtaActiveState;
  pendingBootCount: number;
  lastConfirmedReleaseId: string | null;
  highestManifestSeq: number;
  quarantinedReleaseIds: string[];
};

// [C-2] publicKeyPem · allowedHost 는 네이티브 바이너리에 핀닝되며 JS 브리지 인자에서 제외된다
export type OtaStageNativeParams = {
  releaseId: string;
  manifestSeq: number;
  publishedAt: string;
  channel: OtaChannel;
  runtimeVersion: string;
  minRuntimeVersion: string;
  bundleUrl: string;
  bundlePath: string;
  sha256: string;
  bundleSize: number;
  signature: string;
};

export type OtaRollbackNativeParams = {
  releaseId: string;
  manifestSeq: number;
  publishedAt: string;
  channel: OtaChannel;
  runtimeVersion: string;
  minRuntimeVersion: string;
  signature: string;
};

export type OtaNativeBridge = {
  getBootStatus(): Promise<OtaBootStatus>;
  confirmOtaBoot(): Promise<OtaBootStatus>;
  stageSignedBundle(params: OtaStageNativeParams): Promise<{staged: boolean; releaseId: string}>;
  applySignedRollback(params: OtaRollbackNativeParams): Promise<{applied: boolean}>;
};

export type OtaSignatureVerifier = (
  canonicalPayload: string,
  signatureBase64: string,
  publicKeyPem: string,
) => boolean;

export function isValidReleaseId(id: string): boolean {
  return typeof id === 'string' && RELEASE_ID_RE.test(id);
}

export function isValidSha256(hex: string): boolean {
  return typeof hex === 'string' && SHA256_RE.test(hex.toLowerCase());
}

/**
 * [P1.5b] 채널별 OTA 호스트 핀닝 Fail-Closed 검증.
 * - production: 오직 ota.gahwamansasung.kr만 허용 (.workers.dev 혼입 차단)
 * - staging: 핀닝된 gahwa-ota-worker*.<subdomain>.workers.dev(또는 전용 staging 도메인)만 허용
 */
export function isAllowedOtaHostForChannel(channel: OtaChannel, host: string): boolean {
  if (typeof host !== 'string') {
    return false;
  }
  const candidate = host.trim().toLowerCase();
  if (
    !candidate ||
    candidate.includes('://') ||
    candidate.includes('/') ||
    candidate.includes(':') ||
    candidate.includes('@') ||
    candidate.includes('*') ||
    /\s/.test(candidate)
  ) {
    return false;
  }
  if (channel === 'production') {
    return candidate === OTA_PRODUCTION_ALLOWED_HOST && !candidate.endsWith('.workers.dev');
  }
  if (channel === 'staging') {
    return STAGING_ALLOWED_HOST_RE.test(candidate);
  }
  return false;
}

// [H-2] iOS 2자리('1.0') 및 Android 접미사('1.0.0-staging')를 3자리 SemVer('1.0.0')로 통일 정규화
export function normalizeRuntimeVersion(raw: string): string {
  const core = raw.split('-')[0].trim();
  if (!core) {
    return '1.0.0';
  }
  const parts = core.split('.');
  const isDigits = (s: string) => /^[0-9]+$/.test(s);
  if (parts.length === 1 && isDigits(parts[0])) {
    return `${parts[0]}.0.0`;
  }
  if (parts.length === 2 && parts.every(isDigits)) {
    return `${parts[0]}.${parts[1]}.0`;
  }
  if (parts.length >= 3 && parts.slice(0, 3).every(isDigits)) {
    return `${parts[0]}.${parts[1]}.${parts[2]}`;
  }
  return core;
}

export function compareSemver(a: string, b: string): number {
  const pa = normalizeRuntimeVersion(a)
    .split('.')
    .map(part => Number.parseInt(part, 10) || 0);
  const pb = normalizeRuntimeVersion(b)
    .split('.')
    .map(part => Number.parseInt(part, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

export function isRuntimeVersionCompatible(
  current: string,
  minRequired: string,
  target: string,
): boolean {
  const normCurrent = normalizeRuntimeVersion(current);
  const normTarget = normalizeRuntimeVersion(target);
  if (normCurrent !== normTarget) {
    return false;
  }
  return compareSemver(normCurrent, minRequired) >= 0;
}

/**
 * Node 퍼블리셔 CLI · Kotlin · Swift · JS 테스트 간 100% 동일한 결정적 서명 원문 생성기(L-1: manifestSeq·publishedAt 포함).
 */
export function buildCanonicalManifestPayload(
  manifest: Omit<OtaManifest, 'signature' | 'bundleUrl'>,
): string {
  const rollback = Boolean(manifest.rollbackToEmbedded);
  return [
    OTA_CANONICAL_PREFIX,
    `releaseId=${manifest.releaseId}`,
    `manifestSeq=${manifest.manifestSeq}`,
    `publishedAt=${manifest.publishedAt}`,
    `platform=${manifest.platform}`,
    `channel=${manifest.channel}`,
    `runtimeVersion=${normalizeRuntimeVersion(manifest.runtimeVersion)}`,
    `minRuntimeVersion=${normalizeRuntimeVersion(manifest.minRuntimeVersion)}`,
    `rollbackToEmbedded=${rollback ? 'true' : 'false'}`,
    `sha256=${rollback ? '' : manifest.sha256.toLowerCase()}`,
    `bundleSize=${rollback ? 0 : manifest.bundleSize}`,
    `bundlePath=${rollback ? '' : manifest.bundlePath}`,
  ].join('\n');
}
