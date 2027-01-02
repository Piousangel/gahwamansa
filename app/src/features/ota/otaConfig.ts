import {Platform} from 'react-native';
import {getAppEnv, type AppEnv} from '../../lib/env';
import {normalizeRuntimeVersion, type OtaChannel, type OtaPlatform} from './otaTypes';

export const DEFAULT_OTA_MANIFEST_BASE_URL = 'https://ota.gahwamansasung.kr';
export const DEFAULT_OTA_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6시간 쿨다운
export const OTA_LAST_CHECK_STORAGE_KEY = 'gahwa:ota:lastCheckedAtMs';

// 배포 승인 후 Cloudflare Workers 실배포 시 생성되는 ECDSA P-256 공개키(SPKI PEM)만 삽입한다.
// 비어 있으면 Fail-Closed 원칙에 따라 원격 번들 스테이징을 100% 생략한다(개인키는 절대 저장소 포함 금지).
export const OTA_PINNED_PUBLIC_KEY_PEM = '';

export type ResolvedOtaConfig = {
  enabled: boolean;
  platform: OtaPlatform;
  channel: OtaChannel;
  runtimeVersion: string;
  manifestBaseUrl: string;
  publicKeyPem: string;
  cooldownMs: number;
};

export function resolveOtaConfig(
  env: Pick<AppEnv, 'APP_ENV' | 'VERSION_NAME'> = getAppEnv(),
  isDev: boolean = typeof __DEV__ === 'undefined' ? true : __DEV__,
): ResolvedOtaConfig {
  const platform: OtaPlatform = Platform.OS === 'ios' ? 'ios' : 'android';
  const channel: OtaChannel = env.APP_ENV === 'production' ? 'production' : 'staging';
  const runtimeVersion = normalizeRuntimeVersion(env.VERSION_NAME || '1.0.0');
  const hasPublicKey = OTA_PINNED_PUBLIC_KEY_PEM.includes('BEGIN PUBLIC KEY');
  const enabled = !isDev && (env.APP_ENV === 'staging' || env.APP_ENV === 'production') && hasPublicKey;

  return {
    enabled,
    platform,
    channel,
    runtimeVersion,
    manifestBaseUrl: DEFAULT_OTA_MANIFEST_BASE_URL,
    publicKeyPem: OTA_PINNED_PUBLIC_KEY_PEM,
    cooldownMs: DEFAULT_OTA_COOLDOWN_MS,
  };
}
