import React from 'react';
import {Image, NativeModules, Platform} from 'react-native';
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import {SessionContext, type Session} from '../src/app/session';
import {ParentStack} from '../src/app/ParentStack';
import {
  STAGE_A_DEMO_VOICE_URI,
  STAGE_A_LIVING_FRAME_ENTRIES,
  STAGE_A_PHOTOS,
} from '../src/data/stageADemoData';
import {createFakeApi} from '../src/features/fakeApi';
import {ParentSettings} from '../src/features/account/ParentSettings';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {
  buildMonthlyMagazine16p,
  isMediaBoxWithinPodSpec,
  mmToPt,
  POD_A5_BLEED_SPEC,
} from '../src/features/print/podPdfSpec';
import {
  classifySupabaseHost,
  createDryRunSupabaseHarness,
  inspectJwtKeyRole,
  resolveSupabaseStageConfig,
  validateStagingSupabaseConfig,
} from '../src/lib/supabaseStageConfig';
import {createFamilySyncAdapter, fnv1a32Hex, mapFamilyMemberRow} from '../src/lib/syncConfig';
import {RlsGuardError} from '../src/lib/familySyncCore';
import {
  createAudioClarityController,
  DEFAULT_CLARITY_CONFIG,
  isNativeAudioClarityAvailable,
} from '../src/native/audioClarityBridge';
import {
  consumeWidgetOpenTarget,
  isAndroidWidgetSupported,
  openAndroidDreamFrameSettings,
  requestPinFamilyWidget,
  syncFamilyWidgetSnapshot,
} from '../src/native/familyWidget';

declare const __dirname: string;
const fs: {
  existsSync(p: string): boolean;
  readFileSync(p: string, enc: 'utf8'): string;
} = require('fs');
const path: {
  resolve(...parts: string[]): string;
  join(...parts: string[]): string;
} = require('path');

const APP_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(APP_ROOT, '..');
const ANDROID_MAIN = path.join(APP_ROOT, 'android/app/src/main');
const JAVA_ROOT = path.join(ANDROID_MAIN, 'java/com/bumojasik/app');

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function encodeBase64Url(str: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i += 1) {
    bytes.push(str.charCodeAt(i) & 0xff);
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[b0 >> 2];
    out += B64[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? B64[((b1 & 15) << 2) | (b2 >> 6)] : '';
    out += i + 2 < bytes.length ? B64[b2 & 63] : '';
  }
  return out.replace(/\+/g, '-').replace(/\//g, '_');
}

function makeTestJwt(payload: Record<string, unknown>): string {
  return `${encodeBase64Url(JSON.stringify({alg: 'HS256', typ: 'JWT'}))}.${encodeBase64Url(JSON.stringify(payload))}.sig_test`;
}

function makeMinimalSession(): Session {
  const api = createFakeApi();
  return {
    api,
    content: null,
    consented: true,
    setConsented: jest.fn(),
    done: [],
    streak: 0,
    syncError: null,
    sync: jest.fn(async () => null),
    startToday: jest.fn(async () => null),
    applyStep: jest.fn(),
    applyAnswer: jest.fn(),
    clear: jest.fn(),
    resetRole: jest.fn(),
  };
}

describe('Stage C Android 네이티브 3대 모듈 · XML · Manifest · MainApplication 정적 계측 검증', () => {
  test('4x2 위젯 Kotlin 모듈(Provider/Module/Package/LaunchIntent) 및 레이아웃 20sp 규격 완결', () => {
    const provider = fs.readFileSync(path.join(JAVA_ROOT, 'widget/GahwaFamilyWidgetProvider.kt'), 'utf8');
    const mod = fs.readFileSync(path.join(JAVA_ROOT, 'widget/GahwaFamilyWidgetModule.kt'), 'utf8');
    const layout = fs.readFileSync(path.join(ANDROID_MAIN, 'res/layout/widget_gahwa_family.xml'), 'utf8');
    const info = fs.readFileSync(path.join(ANDROID_MAIN, 'res/xml/gahwa_family_widget_info.xml'), 'utf8');
    const placeholder = path.join(ANDROID_MAIN, 'res/drawable/widget_photo_placeholder.xml');

    expect(fs.existsSync(placeholder)).toBe(true);
    expect(provider).toContain('class GahwaFamilyWidgetProvider : AppWidgetProvider()');
    expect(provider).toContain('PREFS_NAME = "gahwa_family_widget_prefs"');
    expect(provider).toContain('decodeSafeThumbnail');
    expect(provider).toContain('inJustDecodeBounds = true');
    expect(provider).toContain('R.drawable.widget_photo_placeholder');
    expect(provider).toContain('PendingIntent.FLAG_IMMUTABLE');

    expect(mod).toContain('override fun getName(): String = "GahwaFamilyWidget"');
    expect(mod).toContain('fun updateWidgetSnapshot(');
    expect(mod).toContain('fun requestPinWidget(');
    expect(mod).toContain('fun openDreamSettings(');
    expect(mod).toContain('fun consumeInitialTarget(');

    const textSizes = Array.from(layout.matchAll(/android:textSize="(\d+)sp"/g)).map(m => Number(m[1]));
    expect(textSizes.length).toBeGreaterThanOrEqual(4);
    expect(Math.min(...textSizes)).toBeGreaterThanOrEqual(20);
    expect(layout).toContain('widget_photo');
    expect(layout).toContain('widget_cta');
    expect(info).toContain('widget_gahwa_family');
  });

  test('Android DreamService 안부 액자(번인 방지 ±6dp · 39°C 과열 보호 · 야간 절전 · 1탭 열기) 완결', () => {
    const dreamKt = fs.readFileSync(path.join(JAVA_ROOT, 'dream/GahwaDreamService.kt'), 'utf8');
    const dreamXml = fs.readFileSync(path.join(ANDROID_MAIN, 'res/layout/dream_gahwa_frame.xml'), 'utf8');
    const dreamInfo = fs.readFileSync(path.join(ANDROID_MAIN, 'res/xml/gahwa_dream_info.xml'), 'utf8');

    expect(dreamKt).toContain('class GahwaDreamService : DreamService()');
    expect(dreamKt).toContain('SHIFT_INTERVAL_MS = 60_000L');
    expect(dreamKt).toContain('OVERHEAT_THRESHOLD_TENTHS = 390');
    expect(dreamKt).toContain('BatteryManager.EXTRA_TEMPERATURE');
    expect(dreamKt).toContain('ContextCompat.RECEIVER_NOT_EXPORTED');
    expect(dreamKt).toContain('Executors.newSingleThreadExecutor()');
    expect(dreamKt).toContain('hour >= 23 || hour < 6 || (hour == 6 && minute < 30)');
    expect(dreamKt).toContain('openLivingFrame()');
    expect(dreamKt).toContain('WidgetLaunchIntent.EXTRA_OPEN_TARGET');

    const dreamTextSizes = Array.from(dreamXml.matchAll(/android:textSize="(\d+)sp"/g)).map(m => Number(m[1]));
    expect(dreamTextSizes.length).toBeGreaterThanOrEqual(5);
    expect(Math.min(...dreamTextSizes)).toBeGreaterThanOrEqual(20);
    expect(dreamXml).toContain('dream_shift_content');
    expect(dreamXml).toContain('dream_photo');
    expect(dreamInfo).toContain('com.bumojasik.app/.MainActivity');
  });

  test('0.85x 피치 보존 + 2~4kHz +4dB 자음 EQ + 스피커폰 Kotlin 모듈 & 번들 데모 음성 완결', () => {
    const audioKt = fs.readFileSync(path.join(JAVA_ROOT, 'audio/GahwaAudioClarityModule.kt'), 'utf8');
    const audioPkg = fs.readFileSync(path.join(JAVA_ROOT, 'audio/GahwaAudioClarityPackage.kt'), 'utf8');
    const rawVoice = path.join(ANDROID_MAIN, 'res/raw/gahwa_demo_voice.m4a');

    expect(fs.existsSync(rawVoice)).toBe(true);
    expect(audioKt).toContain('override fun getName(): String = "GahwaAudioClarity"');
    expect(audioKt).toContain('PlaybackParams().setSpeed(clampedSpeed).setPitch(1.0f)');
    expect(audioKt).toContain('Equalizer(0, audioSessionId)');
    expect(audioKt).toContain('DEFAULT_BOOST_MB: Short = 400');
    expect(audioKt).toContain('CONSONANT_MIN_MHZ = 2_000_000');
    expect(audioKt).toContain('CONSONANT_MAX_MHZ = 4_000_000');
    expect(audioKt).toContain('audioManager.isSpeakerphoneOn = enabled');
    expect(audioKt).toContain('android.resource://');
    expect(audioKt).toContain('resolveResourceUri(uri, reactContext.packageName)');
    expect(audioKt).toContain('setDataSource(reactContext, Uri.parse(resolvedUri))');
    expect(audioPkg).toContain('GahwaAudioClarityModule');
  });

  test('AndroidManifest.xml 권한·서비스·리시버 및 MainApplication/MainActivity 등록 정합성', () => {
    const manifest = fs.readFileSync(path.join(ANDROID_MAIN, 'AndroidManifest.xml'), 'utf8');
    const mainApp = fs.readFileSync(path.join(JAVA_ROOT, 'MainApplication.kt'), 'utf8');
    const mainAct = fs.readFileSync(path.join(JAVA_ROOT, 'MainActivity.kt'), 'utf8');

    expect(manifest).toContain('android.permission.MODIFY_AUDIO_SETTINGS');
    expect(manifest).toContain('android.permission.BIND_DREAM_SERVICE');
    expect(manifest).toContain('android.appwidget.action.APPWIDGET_UPDATE');
    expect(manifest).toContain('android.service.dreams.DreamService');
    expect(manifest).toContain('.widget.GahwaFamilyWidgetProvider');
    expect(manifest).toContain('.dream.GahwaDreamService');
    expect(manifest).toContain('@xml/gahwa_dream_info');

    expect(mainApp).toContain('GahwaFamilyWidgetPackage()');
    expect(mainApp).toContain('GahwaAudioClarityPackage()');
    expect(mainAct).toContain('WidgetLaunchIntent.captureFromIntent(intent)');
  });
});

describe('Stage C Round 2 화면 단위 통합 배선 검증 (Red-Team H-4 & M-5)', () => {
  const originalOs = Platform.OS;
  const originalWidget = NativeModules.GahwaFamilyWidget;
  const originalClarity = NativeModules.GahwaAudioClarity;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {value: originalOs, configurable: true});
    NativeModules.GahwaFamilyWidget = originalWidget;
    NativeModules.GahwaAudioClarity = originalClarity;
    jest.restoreAllMocks();
  });

  test('[H-4] ParentSettings Android 위젯 고정·탁상 액자 설정 버튼 실제 클릭 시 네이티브 브리지 호출', async () => {
    Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
    const requestPinWidget = jest.fn(async () => true);
    const openDreamSettings = jest.fn(async () => true);
    NativeModules.GahwaFamilyWidget = {
      updateWidgetSnapshot: jest.fn(async () => true),
      requestPinWidget,
      openDreamSettings,
      consumeInitialTarget: jest.fn(async () => null),
    };

    const TestStack = createNativeStackNavigator<{Settings: undefined}>();
    const session = makeMinimalSession();

    const view = render(
      React.createElement(
        SessionContext.Provider,
        {value: session},
        React.createElement(
          NavigationContainer,
          null,
          React.createElement(TestStack.Navigator, {
            initialRouteName: 'Settings',
            children: React.createElement(TestStack.Screen, {name: 'Settings', component: ParentSettings}),
          }),
        ),
      ),
    );

    const pinRow = await waitFor(() => view.getByTestId('settings-row-pin-widget'));
    const dreamRow = view.getByTestId('settings-row-dream-frame');

    await act(async () => {
      fireEvent.press(pinRow);
      fireEvent.press(dreamRow);
    });

    expect(requestPinWidget).toHaveBeenCalledTimes(1);
    expect(openDreamSettings).toHaveBeenCalledTimes(1);
  });

  test('[H-4] ParentStack 마운트 시 consumeWidgetOpenTarget("living_frame")을 실제 소비해 가족 액자로 라우팅한다', async () => {
    Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
    const consumeInitialTarget = jest.fn(async () => 'living_frame');
    NativeModules.GahwaFamilyWidget = {
      updateWidgetSnapshot: jest.fn(async () => true),
      requestPinWidget: jest.fn(async () => true),
      openDreamSettings: jest.fn(async () => true),
      consumeInitialTarget,
    };

    const onWidgetOpenLivingFrame = jest.fn();
    const session = makeMinimalSession();

    render(
      React.createElement(
        SessionContext.Provider,
        {value: session},
        React.createElement(
          NavigationContainer,
          null,
          React.createElement(ParentStack, {
            initialRouteName: 'Connect',
            onWidgetOpenLivingFrame,
          }),
        ),
      ),
    );

    await waitFor(() => {
      expect(consumeInitialTarget).toHaveBeenCalled();
      expect(onWidgetOpenLivingFrame).toHaveBeenCalledTimes(1);
    });
  });

  test('[H-4] ParentLivingFrameScreen 기본 시드 사진(resolveAssetSource)과 데모 음성 URI가 실제 네이티브 모듈에 전달된다', async () => {
    Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
    const updateWidgetSnapshot = jest.fn(async () => true);
    const playWithClarity = jest.fn(async () => true);
    NativeModules.GahwaFamilyWidget = {
      updateWidgetSnapshot,
      requestPinWidget: jest.fn(async () => true),
      openDreamSettings: jest.fn(async () => true),
      consumeInitialTarget: jest.fn(async () => null),
    };
    NativeModules.GahwaAudioClarity = {
      playWithClarity,
      setPlaybackRate: jest.fn(async () => true),
      setConsonantBoostEnabled: jest.fn(async () => true),
      setSpeakerphoneEnabled: jest.fn(async () => true),
      stop: jest.fn(async () => true),
    };
    jest
      .spyOn(Image, 'resolveAssetSource')
      .mockReturnValue({uri: 'file:///android_asset/ginkgo-park.jpg', width: 1152, height: 864, scale: 1});

    const view = render(React.createElement(ParentLivingFrameScreen));

    await waitFor(() => {
      expect(updateWidgetSnapshot).toHaveBeenCalledWith(
        expect.stringContaining('수진'),
        STAGE_A_LIVING_FRAME_ENTRIES[0].caption,
        STAGE_A_LIVING_FRAME_ENTRIES[0].dateLabel,
        true,
        'file:///android_asset/ginkgo-park.jpg',
      );
    });

    await act(async () => {
      fireEvent.press(view.getByTestId('living-frame-listen-btn'));
    });

    expect(playWithClarity).toHaveBeenCalledWith(STAGE_A_DEMO_VOICE_URI, 1.0, 400, true);
  });

  test('familyWidget 및 audioClarityBridge 저수준 계약 (네이티브 + Web Audio 3000Hz +4dB 폴백)', async () => {
    Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
    const updateWidgetSnapshot = jest.fn(async () => true);
    const requestPinWidget = jest.fn(async () => true);
    const openDreamSettings = jest.fn(async () => true);
    const consumeInitialTarget = jest.fn(async () => 'living_frame');
    const playWithClarity = jest.fn(async () => true);
    const setPlaybackRate = jest.fn(async () => true);
    const setConsonantBoostEnabled = jest.fn(async () => true);
    const stop = jest.fn(async () => true);

    NativeModules.GahwaFamilyWidget = {
      updateWidgetSnapshot,
      requestPinWidget,
      openDreamSettings,
      consumeInitialTarget,
    };
    NativeModules.GahwaAudioClarity = {
      playWithClarity,
      setPlaybackRate,
      setConsonantBoostEnabled,
      setSpeakerphoneEnabled: jest.fn(async () => true),
      stop,
    };

    expect(isAndroidWidgetSupported()).toBe(true);
    expect(isNativeAudioClarityAvailable()).toBe(true);
    expect(DEFAULT_CLARITY_CONFIG).toEqual({
      playbackRate: 0.85,
      consonantBoostDb: 4,
      boostCenterHz: 3000,
      speakerphone: true,
    });

    await expect(
      syncFamilyWidgetSnapshot({
        senderLabel: '큰딸 수진',
        caption: '은행나무 공원에서 낙엽을 주웠어요',
        dateLabel: '12월 2일',
        hasVoice: true,
        photoUri: 'file:///storage/emulated/0/gahwa/ginkgo.jpg',
      }),
    ).resolves.toBe(true);
    await expect(requestPinFamilyWidget()).resolves.toBe(true);
    await expect(openAndroidDreamFrameSettings()).resolves.toBe(true);
    await expect(consumeWidgetOpenTarget()).resolves.toBe('living_frame');

    const ctrl = createAudioClarityController();
    const played = await ctrl.play('file:///tmp/voice.m4a');
    expect(played.mode).toBe('native');
    expect(playWithClarity).toHaveBeenCalledWith('file:///tmp/voice.m4a', 0.85, 400, true);
    await ctrl.setSlowClearMode(false);
    expect(setPlaybackRate).toHaveBeenCalledWith(1.0);
    expect(setConsonantBoostEnabled).toHaveBeenCalledWith(false);
    await ctrl.release();
    expect(stop).toHaveBeenCalled();

    // Web Audio fallback on non-Android
    Object.defineProperty(Platform, 'OS', {value: 'ios', configurable: true});
    NativeModules.GahwaAudioClarity = undefined;
    const filter = {type: '', frequency: {value: 0}, Q: {value: 0}, gain: {value: 0}, connect: jest.fn()};
    const close = jest.fn();
    const g = globalThis as unknown as {AudioContext?: unknown};
    const prevAudioCtx = g.AudioContext;
    g.AudioContext = jest.fn(() => ({
      currentTime: 0,
      destination: {},
      createBiquadFilter: () => filter,
      close,
    }));
    try {
      const webCtrl = createAudioClarityController();
      const status = await webCtrl.play('https://gahwamansa.com/v/ginkgo2612a');
      expect(status.mode).toBe('web_audio');
      expect(filter.type).toBe('peaking');
      expect(filter.frequency.value).toBe(3000);
      expect(filter.gain.value).toBe(4);
      await webCtrl.release();
      expect(close).toHaveBeenCalled();
    } finally {
      g.AudioContext = prevAudioCtx;
    }
  });
});

describe('Stage C Round 2 POD PDF 규격(M-1/M-2/L-1) 및 Supabase 안전 가드(C-1/C-2/H-2/H-3/M-3/M-4)', () => {
  test('POD A5+3mm 규격 · 16쪽 기본(12장) + 2슬롯(24장) 조판 및 전 QR·무구독 불변식 통과', () => {
    expect(POD_A5_BLEED_SPEC.trimWidthMm).toBe(148);
    expect(POD_A5_BLEED_SPEC.trimHeightMm).toBe(210);
    expect(POD_A5_BLEED_SPEC.pageWidthPt).toBe(mmToPt(154));
    expect(POD_A5_BLEED_SPEC.pageHeightPt).toBe(mmToPt(216));
    expect(isMediaBoxWithinPodSpec(436.54, 612.28)).toBe(true);
    expect(isMediaBoxWithinPodSpec(419.53, 595.28)).toBe(false);

    const bundle12 = buildMonthlyMagazine16p();
    expect(bundle12.document.pages).toHaveLength(16);
    expect(bundle12.qrVerification).toHaveLength(13);
    expect(bundle12.qrVerification.every(q => q.valid && q.quietZone >= 4)).toBe(true);
    expect(bundle12.copyAudit.passed).toBe(true);

    // [M-1] 24장 사진 입력 시 p.3~p.14 전 쪽 2슬롯 분배 & 25개 QR(사진 24 + 일요 구술 1) 모두 통과
    const photos24 = Array.from({length: 24}, (_, idx) => ({
      id: `p24-${idx + 1}`,
      senderName: idx % 2 === 0 ? '수진' : '현우',
      senderRoleLabel: idx % 2 === 0 ? '큰딸' : '사위',
      dateLabel: `12월 ${(idx % 28) + 1}일`,
      caption: `가족의 소중한 하루 기록 ${idx + 1}`,
      photo: STAGE_A_PHOTOS.ginkgoPark,
      photoAlt: '가족 사진',
      voiceToken: `dual24tok${idx + 1}`,
      voiceDurationSec: 15,
    }));
    const bundle24 = buildMonthlyMagazine16p({
      familyName: '박영자 어머니 가족',
      issueLabel: '2026년 12월호',
      photos: photos24,
      sundayHighlight: {
        week: 1,
        chapterTitle: '1부 · 유년과 고향의 냄새',
        question: '어릴 적 뛰놀던 골목은 어떤 모습이었나요',
        recordedDate: '12월 14일 일요일',
        durationLabel: '1분 20초',
        editedTranscript: '흙길 골목에서 고무줄을 하며 놀았습니다.',
        voiceToken: 'sunday-dual-24',
      },
    });
    expect(bundle24.document.pages).toHaveLength(16);
    expect(bundle24.qrVerification).toHaveLength(25);
    expect(bundle24.qrVerification.every(q => q.valid)).toBe(true);
    const photoPages24 = bundle24.document.pages.filter(p => p.kind === 'photo_page');
    expect(photoPages24.every(p => p.kind === 'photo_page' && p.slots.length === 2)).toBe(true);
  });

  test('[H-3 & M-4] supabaseStageConfig가 무료 티어 ref allowlist, 임의 외부 도메인 차단, JWT service_role 디코딩 차단을 강제한다', () => {
    const anonJwt = makeTestJwt({role: 'anon', ref: 'abcdefghij1234567890'});
    const serviceJwt = makeTestJwt({role: 'service_role', ref: 'abcdefghij1234567890'});

    expect(inspectJwtKeyRole(anonJwt)).toEqual({isJwt: true, role: 'anon'});
    expect(inspectJwtKeyRole(serviceJwt)).toEqual({isJwt: true, role: 'service_role'});

    expect(classifySupabaseHost('http://127.0.0.1:54321')).toBe('local');
    expect(
      classifySupabaseHost('https://abcdefghij1234567890.supabase.co', {
        stagingProjectRef: 'abcdefghij1234567890',
      }),
    ).toBe('staging');
    // 임의 외부 도메인(staging.evil.example.com) 100% 차단
    expect(
      classifySupabaseHost('https://staging.evil.example.com', {
        stagingProjectRef: 'staging',
      }),
    ).toBe('production_blocked');
    // 미등록 또는 prod ref 차단
    expect(
      classifySupabaseHost('https://prodref9999999999999.supabase.co', {
        stagingProjectRef: 'abcdefghij1234567890',
        productionProjectRef: 'prodref9999999999999',
      }),
    ).toBe('production_blocked');

    expect(resolveSupabaseStageConfig({}).pushDryRun).toBe(true);

    expect(
      validateStagingSupabaseConfig({
        GAHWA_DATA_MODE: 'supabase',
        GAHWA_SUPABASE_URL: 'https://abcdefghij1234567890.supabase.co',
        GAHWA_STAGING_PROJECT_REF: 'abcdefghij1234567890',
        GAHWA_SUPABASE_ANON_KEY: serviceJwt,
        PUSH_DRY_RUN: 'true',
      }).ok,
    ).toBe(false);

    expect(
      validateStagingSupabaseConfig({
        GAHWA_DATA_MODE: 'supabase',
        GAHWA_SUPABASE_URL: 'https://abcdefghij1234567890.supabase.co',
        GAHWA_STAGING_PROJECT_REF: 'abcdefghij1234567890',
        GAHWA_SUPABASE_ANON_KEY: anonJwt,
        PUSH_DRY_RUN: 'true',
      }).ok,
    ).toBe(true);

    // [M-4] createFamilySyncAdapter 런타임 가드 실호출 검증
    expect(() =>
      createFamilySyncAdapter({
        env: {
          GAHWA_DATA_MODE: 'supabase',
          GAHWA_SUPABASE_URL: 'https://staging.evil.example.com',
          GAHWA_SUPABASE_ANON_KEY: serviceJwt,
          PUSH_DRY_RUN: 'false',
        },
      }),
    ).toThrow(/Staging Supabase guard blocked initialization/);
  });

  test('[C-2 & M-3] DRY-RUN 하네스가 family_archive_letters 복합 ON CONFLICT · snake_case 매퍼 · append-only presence_events를 검증한다', async () => {
    const anonJwt = makeTestJwt({role: 'anon', ref: 'abcdefghij1234567890'});
    const harness = createDryRunSupabaseHarness({
      authFamilyId: 'fam-100',
      initialMembers: [
        {
          id: 'u1',
          family_id: 'fam-100',
          display_name: '박영자',
          role_label: '어머니',
          status_text: '일요 구술 1편',
          sent_count_this_week: 1,
          is_next_turn: false,
        },
      ],
    });
    const adapter = createFamilySyncAdapter({
      env: {
        GAHWA_DATA_MODE: 'supabase',
        GAHWA_SUPABASE_URL: 'https://abcdefghij1234567890.supabase.co',
        GAHWA_STAGING_PROJECT_REF: 'abcdefghij1234567890',
        GAHWA_SUPABASE_ANON_KEY: anonJwt,
        PUSH_DRY_RUN: 'true',
      },
      client: harness.client,
      auth: {userId: 'user-1', familyId: 'fam-100'},
      now: () => 1798500000000,
    });

    const key = `letter-${fnv1a32Hex('안부 사진')}`;
    const res1 = await adapter.sendFamilyLetter({
      idempotencyKey: key,
      familyId: 'fam-100',
      senderName: '수진',
      senderRoleLabel: '큰딸',
      caption: '안부 사진',
      hasVoice: true,
      voiceDurationSec: 12,
    });
    const res2 = await adapter.sendFamilyLetter({
      idempotencyKey: key,
      familyId: 'fam-100',
      senderName: '수진',
      senderRoleLabel: '큰딸',
      caption: '안부 사진',
      hasVoice: true,
      voiceDurationSec: 12,
    });
    expect(res1.status).toBe('synced');
    expect(res2.status).toBe('synced');
    expect(harness.state.family_archive_letters).toHaveLength(1);
    expect(harness.state.family_archive_letters[0].allow_ai_training).toBe(false);
    expect(harness.stats.networkCalls).toBe(0);

    // [M-3] SQL snake_case -> camelCase 명시 매퍼 검증
    const members = await adapter.listFamilyMembers('fam-100');
    expect(members).toEqual([
      {
        id: 'u1',
        familyId: 'fam-100',
        name: '박영자',
        roleLabel: '어머니',
        statusText: '일요 구술 1편',
        sentCountThisWeek: 1,
        isNextTurn: false,
      },
    ]);
    expect(
      mapFamilyMemberRow(
        {id: 'u2', family_id: 'fam-100', display_name: '수진', role_label: '큰딸', sent_count_this_week: 3, is_next_turn: true},
        'fam-100',
      ),
    ).toMatchObject({name: '수진', roleLabel: '큰딸', sentCountThisWeek: 3, isNextTurn: true});

    // [M-3] presence_events append-only UPDATE 차단 확인
    const updateRes = await harness.client.from('presence_events').update({event_type: 'viewed_photo'}, {family_id: 'fam-100'});
    expect(updateRes.error?.code).toBe('42501');

    await expect(adapter.listFamilyMembers('fam-other')).rejects.toBeInstanceOf(RlsGuardError);
    expect(fs.existsSync(path.join(REPO_ROOT, 'supabase/migrations/20261229000001_stage_c_family_archive.sql'))).toBe(true);
  });
});
