import {NativeModules, Platform} from 'react-native';

export interface FamilyWidgetSnapshot {
  readonly senderLabel: string;
  readonly caption: string;
  readonly dateLabel: string;
  readonly hasVoice: boolean;
  readonly photoUri?: string | null;
}

interface GahwaFamilyWidgetNative {
  updateWidgetSnapshot(
    senderLabel: string,
    caption: string,
    dateLabel: string,
    hasVoice: boolean,
    photoUri: string | null,
  ): Promise<boolean>;
  requestPinWidget(): Promise<boolean>;
  openDreamSettings(): Promise<boolean>;
}

const nativeWidget = NativeModules.GahwaFamilyWidget as GahwaFamilyWidgetNative | undefined;

export function isAndroidWidgetSupported(): boolean {
  return Platform.OS === 'android' && typeof nativeWidget?.updateWidgetSnapshot === 'function';
}

export async function syncFamilyWidgetSnapshot(snapshot: FamilyWidgetSnapshot): Promise<boolean> {
  if (!isAndroidWidgetSupported() || !nativeWidget) {
    return false;
  }
  try {
    return await nativeWidget.updateWidgetSnapshot(
      snapshot.senderLabel,
      snapshot.caption,
      snapshot.dateLabel,
      snapshot.hasVoice,
      snapshot.photoUri ?? null,
    );
  } catch {
    return false;
  }
}

export async function requestPinFamilyWidget(): Promise<boolean> {
  if (Platform.OS !== 'android' || typeof nativeWidget?.requestPinWidget !== 'function') {
    return false;
  }
  try {
    return await nativeWidget.requestPinWidget();
  } catch {
    return false;
  }
}

export async function openAndroidDreamFrameSettings(): Promise<boolean> {
  if (Platform.OS !== 'android' || typeof nativeWidget?.openDreamSettings !== 'function') {
    return false;
  }
  try {
    return await nativeWidget.openDreamSettings();
  } catch {
    return false;
  }
}
