export type OtaPlatform = 'android' | 'ios';
export type OtaChannel = 'staging' | 'production';
export type OtaActiveState = 'embedded' | 'pending' | 'confirmed';

export const OTA_CANONICAL_PREFIX = 'gahwa-ota-v1';
export const OTA_MAX_BUNDLE_BYTES = 25 * 1024 * 1024;
export const OTA_MAX_PENDING_BOOTS = 1;
export const OTA_MAX_QUARANTINE_ENTRIES = 20;

const RELEASE_ID_RE = /^[a-zA-Z0-9._-]{1,64}$/;
const SHA256_RE = /^[a-f0-9]{64}$/;

export type OtaManifest = {
  releaseId: string;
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
  publishedAt?: string;
};

export type OtaBootStatus = {
  activeReleaseId: string | null;
  activeState: OtaActiveState;
  runtimeVersion: string;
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
  quarantinedReleaseIds: string[];
};

export type OtaStageNativeParams = {
  releaseId: string;
  channel: OtaChannel;
  runtimeVersion: string;
  minRuntimeVersion: string;
  bundleUrl: string;
  bundlePath: string;
  sha256: string;
  bundleSize: number;
  signature: string;
  publicKeyPem: string;
  allowedHost: string;
};

export type OtaRollbackNativeParams = {
  releaseId: string;
  channel: OtaChannel;
  runtimeVersion: string;
  minRuntimeVersion: string;
  signature: string;
  publicKeyPem: string;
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

export function normalizeRuntimeVersion(raw: string): string {
  const base = raw.split('-')[0].trim();
  return base || '1.0.0';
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
 * Node 퍼블리셔 CLI · Kotlin · Swift · JS 테스트 간 100% 동일한 결정적 서명 원문 생성기.
 */
export function buildCanonicalManifestPayload(
  manifest: Omit<OtaManifest, 'signature' | 'bundleUrl' | 'publishedAt'>,
): string {
  const rollback = Boolean(manifest.rollbackToEmbedded);
  return [
    OTA_CANONICAL_PREFIX,
    `releaseId=${manifest.releaseId}`,
    `platform=${manifest.platform}`,
    `channel=${manifest.channel}`,
    `runtimeVersion=${manifest.runtimeVersion}`,
    `minRuntimeVersion=${manifest.minRuntimeVersion}`,
    `rollbackToEmbedded=${rollback ? 'true' : 'false'}`,
    `sha256=${rollback ? '' : manifest.sha256.toLowerCase()}`,
    `bundleSize=${rollback ? 0 : manifest.bundleSize}`,
    `bundlePath=${rollback ? '' : manifest.bundlePath}`,
  ].join('\n');
}
