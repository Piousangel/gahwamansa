declare const __dirname: string;
const crypto: {
  createHash(alg: 'sha256'): {
    update(data: Uint8Array): {digest(enc: 'hex'): string};
  };
} = require('crypto');
const fs: {
  existsSync(p: string): boolean;
  readFileSync(p: string): Uint8Array;
  readFileSync(p: string, e: 'utf8'): string;
  statSync(p: string): {size: number; isFile(): boolean};
} = require('fs');
const path: {
  join(...p: string[]): string;
  resolve(...p: string[]): string;
} = require('path');

import {Platform} from 'react-native';
import Sound from 'react-native-sound';
import Speech from '@mhpdev/react-native-speech';
import {SEED_WORDS} from '../v5/dictionary/seedWords';
import {
  DAILY_GREETING_CLIPS,
  getDailyGreetingForTime,
  getSeasonalMorningGreeting,
} from '../v5/checkin/dailyCheckin';
import {BRAIN_JOY_GAMES} from '../v5/games/gameData';
import {
  VOICEPACK_V1_BY_ENTRY_ID,
  VOICEPACK_V1_BY_URI,
  VOICEPACK_V1_CLIPS,
  VOICEPACK_V1_META,
  getVoicePackClipByEntryId,
  getVoicePackClipByUri,
  getVoicePackClipsByCategory,
  isBundledVoicePackUri,
} from '../v5/voice/voicePackRegistry';
import {
  VOICE_RATE_DEFAULT,
  VOICE_RATE_SLOW,
  configureSeniorAudioSession,
  playResolvedVoice,
  resolveVoicePlayback,
  stopV5VoicePlayback,
  toBundledAudioPlaybackRate,
} from '../v5/voice/voiceAdapter';

const APP_ROOT = path.resolve(__dirname, '../..');
const ANDROID_RAW_DIR = path.join(APP_ROOT, 'android/app/src/main/res/raw');
const IOS_VOICEPACK_DIR = path.join(APP_ROOT, 'ios/BumoJasik/VoicePack');
const IOS_PBXPROJ_PATH = path.join(APP_ROOT, 'ios/BumoJasik.xcodeproj/project.pbxproj');
const MAX_BUNDLE_BUDGET_BYTES = Math.floor(4.5 * 1024 * 1024); // 4.5 MB

function sha256File(filePath: string): string {
  const bytes = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

interface MockSoundInstance {
  asset: string;
  basePath: unknown;
  play: jest.Mock;
  stop: jest.Mock;
  release: jest.Mock;
  setVolume: jest.Mock;
  setSpeed?: jest.Mock;
}

describe('v5 Phase 2: Fun-CosyVoice3 어르신 보이스팩 v1 (42클립 · Android+iOS) 1:1 통합 검증', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    const instances = (Sound as unknown as {__instances?: MockSoundInstance[]}).__instances;
    if (instances) {
      instances.length = 0;
    }
  });

  test('레지스트리 메타와 42클립 카탈로그(단어 30 · 인사 6 · 칭찬 6)가 앱 데이터(SEED_WORDS/DAILY_GREETING_CLIPS/BRAIN_JOY_GAMES)와 1:1 일치한다', () => {
    expect(VOICEPACK_V1_META.packId).toBe('gahwa-v5-voicepack-v1');
    expect(VOICEPACK_V1_META.totalClips).toBe(42);
    expect(VOICEPACK_V1_META.totalM4aBytes).toBe(4_348_083);
    expect(VOICEPACK_V1_META.totalM4aBytes).toBeLessThanOrEqual(MAX_BUNDLE_BUDGET_BYTES);
    expect(VOICEPACK_V1_CLIPS).toHaveLength(42);

    const vocabClips = getVoicePackClipsByCategory('vocab');
    const greetClips = getVoicePackClipsByCategory('greet');
    const praiseClips = getVoicePackClipsByCategory('praise');
    expect(vocabClips).toHaveLength(30);
    expect(greetClips).toHaveLength(6);
    expect(praiseClips).toHaveLength(6);

    const uniqueUris = new Set(VOICEPACK_V1_CLIPS.map(c => c.appAudioUri));
    expect(uniqueUris.size).toBe(42);
    expect(VOICEPACK_V1_BY_URI.size).toBe(42);

    // 30 단어 1:1 매핑
    expect(SEED_WORDS).toHaveLength(30);
    for (const w of SEED_WORDS) {
      expect(isBundledVoicePackUri(w.studioAudioUri)).toBe(true);
      expect(getVoicePackClipByUri(w.studioAudioUri)?.category).toBe('vocab');
    }

    // 6 인사 (봄/여름/가을/겨울 아침 + 오후 + 저녁) 1:1 매핑
    expect(DAILY_GREETING_CLIPS).toHaveLength(6);
    for (const g of DAILY_GREETING_CLIPS) {
      expect(isBundledVoicePackUri(g.studioAudioUri)).toBe(true);
      expect(getVoicePackClipByUri(g.studioAudioUri)?.category).toBe('greet');
    }
    expect(getSeasonalMorningGreeting(new Date(2027, 3, 1, 8, 0)).studioAudioUri).toBe(
      'v5_greeting_spring_morning.m4a',
    );
    expect(getSeasonalMorningGreeting(new Date(2027, 6, 1, 8, 0)).studioAudioUri).toBe(
      'v5_greeting_summer_morning.m4a',
    );
    expect(getSeasonalMorningGreeting(new Date(2027, 9, 1, 8, 0)).studioAudioUri).toBe(
      'v5_greeting_autumn_morning.m4a',
    );
    expect(getSeasonalMorningGreeting(new Date(2027, 0, 2, 8, 0)).studioAudioUri).toBe(
      'v5_greeting_winter_morning.m4a',
    );
    expect(getDailyGreetingForTime(new Date(2027, 0, 2, 14, 0)).studioAudioUri).toBe(
      'v5_greeting_afternoon_warm.m4a',
    );
    expect(getDailyGreetingForTime(new Date(2027, 0, 2, 19, 30)).studioAudioUri).toBe(
      'v5_greeting_evening_rest.m4a',
    );

    // 6 칭찬 1:1 매핑
    expect(BRAIN_JOY_GAMES).toHaveLength(6);
    for (const game of BRAIN_JOY_GAMES) {
      expect(isBundledVoicePackUri(game.praiseAudioUri)).toBe(true);
      expect(getVoicePackClipByUri(game.praiseAudioUri)?.category).toBe('praise');
    }
  });

  test('Android res/raw 42/42 실파일 존재 + SHA-256 42/42 일치 + 총 크기 <= 4.5 MB + raw 리소스 명명 규칙 준수', () => {
    let totalBytes = 0;
    const RAW_NAME_RE = /^[a-z0-9_]+\.m4a$/;

    for (const clip of VOICEPACK_V1_CLIPS) {
      expect(clip.appAudioUri).toMatch(RAW_NAME_RE);
      const targetPath = path.join(ANDROID_RAW_DIR, clip.appAudioUri);
      expect(fs.existsSync(targetPath)).toBe(true);

      const stat = fs.statSync(targetPath);
      expect(stat.isFile()).toBe(true);
      expect(stat.size).toBe(clip.sizeBytes);
      expect(sha256File(targetPath)).toBe(clip.sha256);
      totalBytes += stat.size;
    }

    expect(totalBytes).toBe(4_348_083);
    expect(totalBytes).toBeLessThanOrEqual(MAX_BUNDLE_BUDGET_BYTES);
  });

  test('iOS BumoJasik/VoicePack 42/42 실파일 SHA-256 일치 + project.pbxproj Resources Build Phase 42/42 정식 등록', () => {
    let totalBytes = 0;
    const pbxproj = fs.readFileSync(IOS_PBXPROJ_PATH, 'utf8');

    const resourcesPhaseMatch = pbxproj.match(
      /13B07F8E1A680F5B00A75B9A \/\* Resources \*\/ = \{[\s\S]*?files = \(([\s\S]*?)\);/,
    );
    expect(resourcesPhaseMatch).not.toBeNull();
    const resourcesPhaseBody = resourcesPhaseMatch![1];

    for (const clip of VOICEPACK_V1_CLIPS) {
      const targetPath = path.join(IOS_VOICEPACK_DIR, clip.appAudioUri);
      expect(fs.existsSync(targetPath)).toBe(true);

      const stat = fs.statSync(targetPath);
      expect(stat.isFile()).toBe(true);
      expect(stat.size).toBe(clip.sizeBytes);
      expect(sha256File(targetPath)).toBe(clip.sha256);
      totalBytes += stat.size;

      // PBXFileReference 경로 확인
      const escapedUri = clip.appAudioUri.replace(/\./g, '\\.');
      const fileRefRe = new RegExp(
        `([0-9A-F]{24}) /\\* ${escapedUri} \\*/ = \\{isa = PBXFileReference;[^}]*path = "?BumoJasik/VoicePack/${escapedUri}"?;`,
      );
      const fileRefMatch = pbxproj.match(fileRefRe);
      expect(fileRefMatch).not.toBeNull();
      const fileRefId = fileRefMatch![1];

      // PBXBuildFile 매핑 확인
      const buildFileRe = new RegExp(
        `([0-9A-F]{24}) /\\* ${escapedUri} in Resources \\*/ = \\{isa = PBXBuildFile; fileRef = ${fileRefId} /\\* ${escapedUri} \\*/; \\};`,
      );
      const buildFileMatch = pbxproj.match(buildFileRe);
      expect(buildFileMatch).not.toBeNull();
      const buildFileId = buildFileMatch![1];

      // PBXResourcesBuildPhase 등록 확인
      expect(resourcesPhaseBody).toContain(`${buildFileId} /* ${clip.appAudioUri} in Resources */`);
    }

    expect(totalBytes).toBe(4_348_083);
    expect(totalBytes).toBeLessThanOrEqual(MAX_BUNDLE_BUDGET_BYTES);
  });

  test('정적 42클립(30단어 + 6인사 + 6칭찬)은 100% Tier-1 .m4a 실파일로 라우팅·재생되며 기기 TTS를 0회 호출한다', async () => {
    const speakSpy = jest.spyOn(Speech, 'speak');
    const playedUris: string[] = [];

    const staticTargets: ReadonlyArray<{uri: string; text: string; expectedClipId: string}> = [
      ...SEED_WORDS.map(w => ({
        uri: w.studioAudioUri,
        text: w.word,
        expectedClipId: getVoicePackClipByUri(w.studioAudioUri)!.clipId,
      })),
      ...DAILY_GREETING_CLIPS.map(g => ({
        uri: g.studioAudioUri,
        text: g.greetingText,
        expectedClipId: getVoicePackClipByUri(g.studioAudioUri)!.clipId,
      })),
      ...BRAIN_JOY_GAMES.map(g => ({
        uri: g.praiseAudioUri,
        text: g.praiseText,
        expectedClipId: getVoicePackClipByUri(g.praiseAudioUri)!.clipId,
      })),
    ];

    expect(staticTargets).toHaveLength(42);

    for (const item of staticTargets) {
      const payload = resolveVoicePlayback({
        bundledAssetUri: item.uri,
        text: item.text,
      });
      expect(payload.kind).toBe('tier1-studio');
      expect(payload.uri).toBe(item.uri);
      expect(payload.voicePackClipId).toBe(item.expectedClipId);
      expect(payload.aiDisclosure).toBe(false);

      const result = await playResolvedVoice(payload, {
        playAudioUri: async uri => {
          playedUris.push(uri);
          return true;
        },
      });
      expect(result.ok).toBe(true);
      expect(result.playedKind).toBe('tier1-studio');
      expect(result.fallbackUsed).toBe(false);
      expect(result.audioSessionCategory).toBe('Playback');
    }

    expect(playedUris).toHaveLength(42);
    expect(new Set(playedUris).size).toBe(42);
    expect(speakSpy).not.toHaveBeenCalled();

    // 0.90x 기마스터링 클립 속도 보정 검증 (이중 감속 방지: 0.90 -> 1.0, 0.85 -> 0.944)
    expect(toBundledAudioPlaybackRate('v5_word_slang_gatsaeng.m4a', VOICE_RATE_DEFAULT)).toBe(1);
    expect(toBundledAudioPlaybackRate('v5_word_slang_gatsaeng.m4a', VOICE_RATE_SLOW)).toBe(0.944);
    expect(toBundledAudioPlaybackRate('file:///tmp/custom.m4a', VOICE_RATE_SLOW)).toBe(0.85);
  });

  test('동적 사용자 텍스트(가족 이름·메시지 등)만 Tier-2 기기 TTS(iOS rate*0.5 + silentMode ignore / Android rate)로 폴백하고 Sound를 생성하지 않는다', async () => {
    const speakSpy = jest.spyOn(Speech, 'speak').mockResolvedValue('utt-dyn' as never);
    const origOs = Platform.OS;

    try {
      // iOS: AVSpeechUtterance rate * 0.5 (0.90 -> 0.45, 0.85 -> 0.425) + silentMode: 'ignore'
      Object.defineProperty(Platform, 'OS', {value: 'ios', configurable: true});
      const dynIos = resolveVoicePlayback({
        text: '민수야, 오늘도 건강하게 잘 지내니?',
        slow: false,
      });
      expect(dynIos.kind).toBe('system-fallback');
      expect(dynIos.uri).toBeUndefined();
      expect(dynIos.voicePackClipId).toBeUndefined();

      const resIos = await playResolvedVoice(dynIos);
      expect(resIos.ok).toBe(true);
      expect(resIos.playedKind).toBe('system-fallback');
      expect(resIos.audioSessionCategory).toBe('Playback');
      const soundStatic = Sound as typeof Sound & {enableInSilenceMode?: jest.Mock};
      expect(Sound.setCategory).toHaveBeenCalledWith('Playback', false);
      expect(soundStatic.enableInSilenceMode).toHaveBeenCalledWith(true);
      expect(speakSpy).toHaveBeenCalledWith(
        '민수야, 오늘도 건강하게 잘 지내니?',
        expect.objectContaining({
          language: 'ko-KR',
          rate: 0.45,
          silentMode: 'ignore',
        }),
      );

      // Android: rate 0.85 (slow)
      Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
      const dynAndroid = resolveVoicePlayback({
        text: '영희야, 저녁 맛있게 먹어',
        slow: true,
      });
      const resAndroid = await playResolvedVoice(dynAndroid);
      expect(resAndroid.ok).toBe(true);
      expect(resAndroid.playedKind).toBe('system-fallback');
      expect(speakSpy).toHaveBeenCalledWith(
        '영희야, 저녁 맛있게 먹어',
        expect.objectContaining({
          language: 'ko-KR',
          rate: 0.85,
          silentMode: 'ignore',
        }),
      );

      // 동적 텍스트는 번들 Sound 인스턴스를 0건 생성해야 한다
      const instances = (Sound as unknown as {__instances?: MockSoundInstance[]}).__instances ?? [];
      expect(instances).toHaveLength(0);
    } finally {
      Object.defineProperty(Platform, 'OS', {value: origOs, configurable: true});
    }
  });

  test('동시 재생 중첩 방지: 첫 Tier-1 .m4a 재생 중 새 클립을 재생하면 이전 Sound를 즉시 정지·해제한다', async () => {
    const instances = (Sound as unknown as {__instances: MockSoundInstance[]}).__instances;

    const firstPayload = resolveVoicePlayback({
      bundledAssetUri: 'v5_word_slang_gatsaeng.m4a',
      text: '갓생',
    });
    // jest.setup.js의 Sound.play는 콜백을 즉시 호출하지 않으므로 첫 재생은 진행 중 상태로 유지됨
    const firstPromise = playResolvedVoice(firstPayload);
    // stopV5VoicePlayback await microtask flush
    await Promise.resolve();
    await Promise.resolve();

    expect(instances).toHaveLength(1);
    const firstSound = instances[0];
    expect(firstSound.asset).toBe('v5_word_slang_gatsaeng.m4a');
    expect(firstSound.basePath).toBe(Sound.MAIN_BUNDLE);
    expect(firstSound.play).toHaveBeenCalledTimes(1);

    // 두 번째 클립 재생 시작 → 첫 번째 Sound가 즉시 stop + release 되어야 함
    const secondPayload = resolveVoicePlayback({
      bundledAssetUri: 'v5_praise_minyo_arirang.m4a',
      text: '어머나, 딱 맞히셨어요',
    });
    const secondPromise = playResolvedVoice(secondPayload);
    await Promise.resolve();
    await Promise.resolve();

    expect(firstSound.stop).toHaveBeenCalledTimes(1);
    expect(firstSound.release).toHaveBeenCalledTimes(1);
    expect(instances).toHaveLength(2);
    expect(instances[1].asset).toBe('v5_praise_minyo_arirang.m4a');

    // 두 번째 재생 완료 콜백 실행
    const secondOnEnd = instances[1].play.mock.calls[0]?.[0] as ((ok: boolean) => void) | undefined;
    secondOnEnd?.(true);

    const [firstRes, secondRes] = await Promise.all([firstPromise, secondPromise]);
    expect(firstRes.playedKind).toBe('tier1-studio');
    expect(firstRes.fallbackUsed).toBe(false);
    expect(secondRes.ok).toBe(true);
    expect(secondRes.playedKind).toBe('tier1-studio');
    expect(secondRes.fallbackUsed).toBe(false);
    // 첫 클립 중단 시 기기 TTS로 오폴백하지 않아야 한다
    expect(Speech.speak).not.toHaveBeenCalled();

    await stopV5VoicePlayback();
  });

  test('원본 manifest.json이 로컬에 존재하면 42/42 SHA-256 · 크기 · URI가 레지스트리와 100% 일치한다', () => {
    const manifestPath =
      '/Users/hyunseok/Developer/youtube-team/deliverables/gahwa-v5-voicepack-v1/manifest.json';
    if (!fs.existsSync(manifestPath)) {
      return;
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      summary: {catalog_total_clips: number; total_m4a_bytes: number};
      clips: Array<{
        clip_id: string;
        category: string;
        app_entry_id: string;
        app_audio_uri: string;
        m4a: {size_bytes: number; sha256: string};
      }>;
    };
    expect(manifest.summary.catalog_total_clips).toBe(42);
    expect(manifest.summary.total_m4a_bytes).toBe(VOICEPACK_V1_META.totalM4aBytes);
    expect(manifest.clips).toHaveLength(42);

    for (const raw of manifest.clips) {
      const reg = getVoicePackClipByUri(raw.app_audio_uri);
      expect(reg).toBeDefined();
      expect(reg!.clipId).toBe(raw.clip_id);
      expect(reg!.category).toBe(raw.category);
      expect(reg!.appEntryId).toBe(raw.app_entry_id);
      expect(reg!.sizeBytes).toBe(raw.m4a.size_bytes);
      expect(reg!.sha256).toBe(raw.m4a.sha256);
    }
  });

  test('H-1 & L-1: Android 기본(1.0x) 재생 시 setSpeed 미호출, 느리게(0.85x->0.944) 시 play() 직후 setSpeed 호출, iOS New Arch에서는 setVolume(1.0) 생략', async () => {
    const instances = (Sound as unknown as {__instances: MockSoundInstance[]}).__instances;
    const origOs = Platform.OS;

    try {
      // 1) Android 기본(0.90x -> 보이스팩 기마스터링 1.0x): setSpeed 0회, setVolume(1.0) 1회
      Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
      const normalPayload = resolveVoicePlayback({
        bundledAssetUri: 'v5_word_slang_gatsaeng.m4a',
        text: '갓생',
        slow: false,
      });
      const normalPromise = playResolvedVoice(normalPayload);
      await Promise.resolve();
      await Promise.resolve();

      expect(instances).toHaveLength(1);
      const androidNormal = instances[0];
      expect(androidNormal.play).toHaveBeenCalledTimes(1);
      expect(androidNormal.setSpeed).not.toHaveBeenCalled();
      expect(androidNormal.setVolume).toHaveBeenCalledWith(1.0);
      (androidNormal.play.mock.calls[0]?.[0] as ((ok: boolean) => void) | undefined)?.(true);
      expect((await normalPromise).ok).toBe(true);

      // 2) Android 느리게(0.85x -> 0.944x): 반드시 play() 호출 직후에 setSpeed(0.944) 호출 (MediaPlayer 조기 반환 방지)
      instances.length = 0;
      const slowPayload = resolveVoicePlayback({
        bundledAssetUri: 'v5_word_slang_gatsaeng.m4a',
        text: '갓생',
        slow: true,
      });
      const slowPromise = playResolvedVoice(slowPayload);
      await Promise.resolve();
      await Promise.resolve();

      expect(instances).toHaveLength(1);
      const androidSlow = instances[0];
      expect(androidSlow.play).toHaveBeenCalledTimes(1);
      expect(androidSlow.setSpeed).toHaveBeenCalledWith(0.944);
      expect(androidSlow.play.mock.invocationCallOrder[0]).toBeLessThan(
        androidSlow.setSpeed!.mock.invocationCallOrder[0],
      );
      (androidSlow.play.mock.calls[0]?.[0] as ((ok: boolean) => void) | undefined)?.(true);
      expect((await slowPromise).ok).toBe(true);

      // 3) iOS 느리게(0.85x -> 0.944x): play() 직전에 setSpeed(0.944) 호출 + L-1 setVolume(1.0) 생략
      instances.length = 0;
      Object.defineProperty(Platform, 'OS', {value: 'ios', configurable: true});
      const iosSlowPromise = playResolvedVoice(slowPayload);
      await Promise.resolve();
      await Promise.resolve();

      expect(instances).toHaveLength(1);
      const iosSlow = instances[0];
      expect(iosSlow.setSpeed).toHaveBeenCalledWith(0.944);
      expect(iosSlow.setSpeed!.mock.invocationCallOrder[0]).toBeLessThan(
        iosSlow.play.mock.invocationCallOrder[0],
      );
      expect(iosSlow.setVolume).not.toHaveBeenCalled();
      (iosSlow.play.mock.calls[0]?.[0] as ((ok: boolean) => void) | undefined)?.(true);
      expect((await iosSlowPromise).ok).toBe(true);
    } finally {
      Object.defineProperty(Platform, 'OS', {value: origOs, configurable: true});
    }
  });

  test('H-2: iOS는 AllowBluetooth 금지 옵션을 피하는 setCategory(Playback, false) + enableInSilenceMode(true)로 무음 스위치를 우회하고, Android는 mixWithOthers=true 유지', () => {
    const soundStatic = Sound as typeof Sound & {enableInSilenceMode?: jest.Mock};
    configureSeniorAudioSession('ios');
    expect(Sound.setCategory).toHaveBeenCalledWith('Playback', false);
    expect(soundStatic.enableInSilenceMode).toHaveBeenCalledWith(true);
    expect(Sound.setMode).toHaveBeenCalledWith('SpokenAudio');

    jest.clearAllMocks();
    configureSeniorAudioSession('android');
    expect(Sound.setCategory).toHaveBeenCalledWith('Playback', true);
    expect(soundStatic.enableInSilenceMode).not.toHaveBeenCalled();
  });

  test('H-3: 동기 빠른 연타(Speech.stop 대기 중 2중 진입) 시 선행 호출이 즉시 중단되어 단 1개의 Sound만 생성·재생된다', async () => {
    const instances = (Sound as unknown as {__instances: MockSoundInstance[]}).__instances;
    const stopResolvers: Array<() => void> = [];
    const slowStopSpeech = jest.fn(
      () =>
        new Promise<void>(resolve => {
          stopResolvers.push(resolve);
        }),
    );

    const payloadA = resolveVoicePlayback({
      bundledAssetUri: 'v5_word_slang_gatsaeng.m4a',
      text: '갓생',
    });
    const payloadB = resolveVoicePlayback({
      bundledAssetUri: 'v5_praise_minyo_arirang.m4a',
      text: '어머나, 딱 맞히셨어요',
    });

    // await 없이 동기 연타 2회 진입
    const p1 = playResolvedVoice(payloadA, {stopSpeech: slowStopSpeech});
    const p2 = playResolvedVoice(payloadB, {stopSpeech: slowStopSpeech});

    expect(stopResolvers).toHaveLength(2);
    // 두 stopSpeech가 모두 완료되어도 선행 호출(p1)은 stale 세대로 폐기되어야 함
    stopResolvers.forEach(r => r());
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(instances).toHaveLength(1);
    expect(instances[0].asset).toBe('v5_praise_minyo_arirang.m4a');

    const onEnd = instances[0].play.mock.calls[0]?.[0] as ((ok: boolean) => void) | undefined;
    onEnd?.(true);

    const [res1, res2] = await Promise.all([p1, p2]);
    expect(res1.ok).toBe(false);
    expect(res1.fallbackUsed).toBe(false);
    expect(res2.ok).toBe(true);
    expect(res2.playedKind).toBe('tier1-studio');
    expect(Speech.speak).not.toHaveBeenCalled();
  });

  test('M-1 & L-2: VOICEPACK_V1_BY_ENTRY_ID는 retro-yeontan-tongs 충돌 없이 42/42를 보존하고 TearOffCalendar 완료 배너는 시간대 중립 문구를 사용한다', () => {
    expect(VOICEPACK_V1_BY_ENTRY_ID.size).toBe(42);
    expect(getVoicePackClipByEntryId('vocab', 'retro-yeontan-tongs')?.clipId).toBe('vocab_22');
    expect(getVoicePackClipByEntryId('praise', 'retro-yeontan-tongs')?.clipId).toBe('praise_02');

    const calendarSrc = fs.readFileSync(
      path.join(APP_ROOT, 'src/v5/components/TearOffCalendar.tsx'),
      'utf8',
    );
    expect(calendarSrc).not.toContain('조용한 아침 안부');
    expect(calendarSrc).toContain('조용한 오늘 안부');
  });
});
