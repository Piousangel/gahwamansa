import {NativeModules, Platform} from 'react-native';
import {
  buildMonthlyMagazine16p,
  isMediaBoxWithinPodSpec,
  mmToPt,
  POD_A5_BLEED_SPEC,
} from '../src/features/print/podPdfSpec';
import {
  classifySupabaseHost,
  createDryRunSupabaseHarness,
  resolveSupabaseStageConfig,
  validateStagingSupabaseConfig,
} from '../src/lib/supabaseStageConfig';
import {createFamilySyncAdapter, fnv1a32Hex} from '../src/lib/syncConfig';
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

    // 시니어 가독성: 위젯 내 모든 TextView textSize >= 20sp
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

  test('0.85x 피치 보존 + 2~4kHz +4dB 자음 EQ + 스피커폰 Kotlin 모듈 완결', () => {
    const audioKt = fs.readFileSync(path.join(JAVA_ROOT, 'audio/GahwaAudioClarityModule.kt'), 'utf8');
    const audioPkg = fs.readFileSync(path.join(JAVA_ROOT, 'audio/GahwaAudioClarityPackage.kt'), 'utf8');

    expect(audioKt).toContain('override fun getName(): String = "GahwaAudioClarity"');
    expect(audioKt).toContain('PlaybackParams().setSpeed(clampedSpeed).setPitch(1.0f)');
    expect(audioKt).toContain('Equalizer(0, audioSessionId)');
    expect(audioKt).toContain('DEFAULT_BOOST_MB: Short = 400');
    expect(audioKt).toContain('CONSONANT_MIN_MHZ = 2_000_000');
    expect(audioKt).toContain('CONSONANT_MAX_MHZ = 4_000_000');
    expect(audioKt).toContain('audioManager.isSpeakerphoneOn = enabled');
    expect(audioKt).toContain('fun playWithClarity(');
    expect(audioKt).toContain('fun setPlaybackRate(');
    expect(audioKt).toContain('fun setConsonantBoostEnabled(');
    expect(audioKt).toContain('fun setSpeakerphoneEnabled(');
    expect(audioKt).toContain('fun stop(');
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

describe('Stage C JS 네이티브 브리지 계약 시뮬레이션 (familyWidget · audioClarityBridge)', () => {
  const originalOs = Platform.OS;
  const originalWidget = NativeModules.GahwaFamilyWidget;
  const originalClarity = NativeModules.GahwaAudioClarity;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {value: originalOs, configurable: true});
    NativeModules.GahwaFamilyWidget = originalWidget;
    NativeModules.GahwaAudioClarity = originalClarity;
  });

  test('familyWidget 브리지가 Android 네이티브 모듈과 1:1 파라미터 계약으로 동작한다', async () => {
    Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
    const updateWidgetSnapshot = jest.fn(async () => true);
    const requestPinWidget = jest.fn(async () => true);
    const openDreamSettings = jest.fn(async () => true);
    const consumeInitialTarget = jest.fn(async () => 'living_frame');

    NativeModules.GahwaFamilyWidget = {
      updateWidgetSnapshot,
      requestPinWidget,
      openDreamSettings,
      consumeInitialTarget,
    };

    expect(isAndroidWidgetSupported()).toBe(true);
    await expect(
      syncFamilyWidgetSnapshot({
        senderLabel: '큰딸 수진',
        caption: '은행나무 공원에서 낙엽을 주웠어요',
        dateLabel: '12월 2일',
        hasVoice: true,
        photoUri: 'file:///storage/emulated/0/gahwa/ginkgo.jpg',
      }),
    ).resolves.toBe(true);
    expect(updateWidgetSnapshot).toHaveBeenCalledWith(
      '큰딸 수진',
      '은행나무 공원에서 낙엽을 주웠어요',
      '12월 2일',
      true,
      'file:///storage/emulated/0/gahwa/ginkgo.jpg',
    );
    await expect(requestPinFamilyWidget()).resolves.toBe(true);
    await expect(openAndroidDreamFrameSettings()).resolves.toBe(true);
    await expect(consumeWidgetOpenTarget()).resolves.toBe('living_frame');
  });

  test('audioClarityBridge가 Android에서 0.85x + 400mB + 스피커폰 네이티브 재생 및 토글을 호출한다', async () => {
    Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
    const playWithClarity = jest.fn(async () => true);
    const setPlaybackRate = jest.fn(async () => true);
    const setConsonantBoostEnabled = jest.fn(async () => true);
    const setSpeakerphoneEnabled = jest.fn(async () => true);
    const stop = jest.fn(async () => true);

    NativeModules.GahwaAudioClarity = {
      playWithClarity,
      setPlaybackRate,
      setConsonantBoostEnabled,
      setSpeakerphoneEnabled,
      stop,
    };

    expect(DEFAULT_CLARITY_CONFIG).toEqual({
      playbackRate: 0.85,
      consonantBoostDb: 4,
      boostCenterHz: 3000,
      speakerphone: true,
    });
    expect(isNativeAudioClarityAvailable()).toBe(true);

    const ctrl = createAudioClarityController();
    const played = await ctrl.play('file:///tmp/voice.m4a');
    expect(played.mode).toBe('native');
    expect(played.playing).toBe(true);
    expect(playWithClarity).toHaveBeenCalledWith('file:///tmp/voice.m4a', 0.85, 400, true);

    const normal = await ctrl.setSlowClearMode(false);
    expect(normal.config.playbackRate).toBe(1.0);
    expect(normal.config.consonantBoostDb).toBe(0);
    expect(setPlaybackRate).toHaveBeenCalledWith(1.0);
    expect(setConsonantBoostEnabled).toHaveBeenCalledWith(false);

    await ctrl.release();
    expect(stop).toHaveBeenCalled();
  });

  test('audioClarityBridge가 비-Android 환경에서 Web Audio 3000Hz +4dB 폴백으로 안전 동작한다', async () => {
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
      const ctrl = createAudioClarityController();
      const status = await ctrl.play('https://gahwamansa.com/v/ginkgo2612a');
      expect(status.mode).toBe('web_audio');
      expect(filter.type).toBe('peaking');
      expect(filter.frequency.value).toBe(3000);
      expect(filter.gain.value).toBe(4);
      await ctrl.release();
      expect(close).toHaveBeenCalled();
    } finally {
      g.AudioContext = prevAudioCtx;
    }
  });
});

describe('Stage C POD PDF 규격(podPdfSpec) 및 Supabase DRY-RUN 가드(supabaseStageConfig) 단위 검증', () => {
  test('POD A5+3mm 재단 규격(154x216mm = 436.54x612.28pt)과 16쪽 조판·QR·무구독 불변식 통과', () => {
    expect(POD_A5_BLEED_SPEC.trimWidthMm).toBe(148);
    expect(POD_A5_BLEED_SPEC.trimHeightMm).toBe(210);
    expect(POD_A5_BLEED_SPEC.bleedMm).toBe(3);
    expect(POD_A5_BLEED_SPEC.pageWidthMm).toBe(154);
    expect(POD_A5_BLEED_SPEC.pageHeightMm).toBe(216);
    expect(POD_A5_BLEED_SPEC.pageWidthPt).toBe(mmToPt(154));
    expect(POD_A5_BLEED_SPEC.pageHeightPt).toBe(mmToPt(216));
    expect(POD_A5_BLEED_SPEC.safeMarginMm).toBe(12);
    expect(POD_A5_BLEED_SPEC.targetDpi).toBe(300);
    expect(POD_A5_BLEED_SPEC.qrQuietZoneModules).toBe(4);

    expect(isMediaBoxWithinPodSpec(436.54, 612.28)).toBe(true);
    expect(isMediaBoxWithinPodSpec(437.0, 612.0)).toBe(true);
    expect(isMediaBoxWithinPodSpec(419.53, 595.28)).toBe(false); // bleed 누락 시 불합격

    const bundle = buildMonthlyMagazine16p();
    expect(bundle.document.pages).toHaveLength(16);
    expect(bundle.qrVerification.length).toBeGreaterThanOrEqual(13);
    expect(bundle.qrVerification.every(q => q.valid && q.quietZone >= 4)).toBe(true);
    expect(bundle.copyAudit.passed).toBe(true);
    expect(bundle.copyAudit.subscriptionHits).toBe(0);
    expect(bundle.copyAudit.forbiddenWordHits).toEqual([]);
    expect(bundle.copyAudit.koreanExclamationHits).toEqual([]);
  });

  test('supabaseStageConfig가 기본 PUSH_DRY_RUN=true, 운영 URL 차단, 시크릿 키 차단을 강제한다', () => {
    const def = resolveSupabaseStageConfig({});
    expect(def.dataMode).toBe('mock');
    expect(def.pushDryRun).toBe(true);
    expect(def.environmentTier).toBe('unconfigured');

    expect(classifySupabaseHost('http://127.0.0.1:54321')).toBe('local');
    expect(classifySupabaseHost('https://gahwa-staging.supabase.co')).toBe('staging');
    expect(classifySupabaseHost('https://prod-gahwa.supabase.co')).toBe('production_blocked');
    expect(classifySupabaseHost('https://api.gahwamansa.com')).toBe('production_blocked');

    const prodCheck = validateStagingSupabaseConfig({
      GAHWA_DATA_MODE: 'supabase',
      GAHWA_SUPABASE_URL: 'https://prod-gahwa.supabase.co',
      GAHWA_SUPABASE_ANON_KEY: 'public-anon',
      PUSH_DRY_RUN: 'true',
    });
    expect(prodCheck.ok).toBe(false);

    const secretCheck = validateStagingSupabaseConfig({
      GAHWA_DATA_MODE: 'supabase',
      GAHWA_SUPABASE_URL: 'https://gahwa-staging.supabase.co',
      GAHWA_SUPABASE_ANON_KEY: 'service_role_leak',
      PUSH_DRY_RUN: 'true',
    });
    expect(secretCheck.ok).toBe(false);

    const pushCheck = validateStagingSupabaseConfig({
      GAHWA_DATA_MODE: 'supabase',
      GAHWA_SUPABASE_URL: 'https://gahwa-staging.supabase.co',
      GAHWA_SUPABASE_ANON_KEY: 'staging-anon-key',
      PUSH_DRY_RUN: 'false',
    });
    expect(pushCheck.ok).toBe(false);

    const okStaging = validateStagingSupabaseConfig({
      GAHWA_DATA_MODE: 'supabase',
      GAHWA_SUPABASE_URL: 'https://gahwa-staging.supabase.co',
      GAHWA_SUPABASE_ANON_KEY: 'staging-anon-key',
      PUSH_DRY_RUN: 'true',
    });
    expect(okStaging.ok).toBe(true);
  });

  test('GAHWA_DATA_MODE=supabase DRY-RUN 하네스가 RLS 격리·멱등성·AI 학습 금지를 0 네트워크 호출로 검증한다', async () => {
    const harness = createDryRunSupabaseHarness({
      authFamilyId: 'fam-100',
      initialMembers: [
        {id: 'u1', family_id: 'fam-100', name: '어머니', roleLabel: '어머니', statusText: '구술', sentCountThisWeek: 1},
      ],
    });
    const adapter = createFamilySyncAdapter({
      env: {GAHWA_DATA_MODE: 'supabase'},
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
    expect(harness.state.family_letters).toHaveLength(1);
    expect(harness.state.family_letters[0].allow_ai_training).toBe(false);
    expect(harness.stats.networkCalls).toBe(0);

    await expect(adapter.listFamilyMembers('fam-other')).rejects.toBeInstanceOf(RlsGuardError);
    expect(fs.existsSync(path.join(REPO_ROOT, 'supabase/migrations/20261229000001_stage_c_family_archive.sql'))).toBe(true);
  });
});
