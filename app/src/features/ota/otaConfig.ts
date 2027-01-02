import {Platform} from 'react-native';
import {getAppEnv, type AppEnv} from '../../lib/env';
import type {OtaPlatform} from './otaTypes';

export const DEFAULT_OTA_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6시간 쿨다운
export const OTA_LAST_CHECK_STORAGE_KEY = 'gahwa:ota:lastCheckedAtMs';

// [C-2] 공개키·허용 호스트·빌드 채널은 JS가 아닌 네이티브 바이너리(OtaBundleManager.kt / OtaBundleManager.swift)에 핀닝된다.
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

  return {
    enabled,
    platform,
    cooldownMs: DEFAULT_OTA_COOLDOWN_MS,
  };
}
