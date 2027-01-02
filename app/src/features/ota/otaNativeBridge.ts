import {NativeModules} from 'react-native';
import type {
  OtaBootStatus,
  OtaNativeBridge,
  OtaRollbackNativeParams,
  OtaStageNativeParams,
} from './otaTypes';

type RawOtaNativeModule = {
  getBootStatus?: () => Promise<OtaBootStatus>;
  confirmOtaBoot?: () => Promise<OtaBootStatus>;
  stageSignedBundle?: (params: OtaStageNativeParams) => Promise<{staged: boolean; releaseId: string}>;
  applySignedRollback?: (params: OtaRollbackNativeParams) => Promise<{applied: boolean}>;
};

export function getOtaNativeBridge(): OtaNativeBridge | null {
  const mod = NativeModules?.GahwaOtaModule as RawOtaNativeModule | undefined;
  if (
    !mod ||
    typeof mod.getBootStatus !== 'function' ||
    typeof mod.confirmOtaBoot !== 'function' ||
    typeof mod.stageSignedBundle !== 'function' ||
    typeof mod.applySignedRollback !== 'function'
  ) {
    return null;
  }
  return {
    getBootStatus: () => mod.getBootStatus!(),
    confirmOtaBoot: () => mod.confirmOtaBoot!(),
    stageSignedBundle: params => mod.stageSignedBundle!(params),
    applySignedRollback: params => mod.applySignedRollback!(params),
  };
}
