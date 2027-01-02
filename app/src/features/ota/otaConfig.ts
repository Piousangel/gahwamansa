import {Platform} from 'react-native';
import {getAppEnv, type AppEnv} from '../../lib/env';
import type {OtaPlatform} from './otaTypes';

export const DEFAULT_OTA_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6시간 쿨다운 (production 기본)
export const STAGING_OTA_COOLDOWN_MS = 60 * 1000; // 60초 쿨다운 (staging 전용)
export const OTA_LAST_CHECK_STORAGE_KEY = 'gahwa:ota:lastCheckedAtMs';

// [C-2 / P1.5b] 실제 신뢰 경계(공개키·허용 호스트·빌드 채널)는 네이티브 바이너리(BuildConfig / Info.plist / OtaBundleManager)에 핀닝된다.
// 아래 스테이징 상수는 배포 핀닝 동기화·정합성 검증용 읽기 전용 SPKI 공개키/호스트이며 JS 브리지 인자로 전달되지 않는다.
export const OTA_STAGING_PINNED_HOST = 'gahwa-ota-worker.piousangel.workers.dev';
export const OTA_STAGING_PINNED_PUBLIC_KEY_PEM = [
  '-----BEGIN PUBLIC KEY-----',
  'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEhaje/PcNPkacgzc/Tb8KBYewgzme',
  'RnnzC1+CVlEoWDeIRbV8iukQvt4m0AAp92V78K7qtQdvXVgBdXp3mg/ZuQ==',
  '-----END PUBLIC KEY-----',
].join('\n');

export type ResolvedOtaConfig = {
  enabled: boolean;
  platform: OtaPlatform;
  cooldownMs: number;
};

export function resolveOtaConfig(
  env: Pick<AppEnv, 'APP_ENV'> = getAppEnv(),
  isDev: boolean = typeof __DEV__ === 'undefined' ? true : __DEV__,
): ResolvedOtaConfig {
  const platform: OtaPlatform = Platform.OS === 'ios' ? 'ios' : 'android';
  const enabled = !isDev && (env.APP_ENV === 'staging' || env.APP_ENV === 'production');
  const cooldownMs =
    env.APP_ENV === 'staging' ? STAGING_OTA_COOLDOWN_MS : DEFAULT_OTA_COOLDOWN_MS;

  return {
    enabled,
    platform,
    cooldownMs,
  };
}
