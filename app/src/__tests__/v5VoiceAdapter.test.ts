import {Platform} from 'react-native';
import Sound from 'react-native-sound';
import Speech from '@mhpdev/react-native-speech';
import {
  AI_DISCLOSURE_LABEL,
  AUDIO_CODEC_SPEC,
  getAiDisclosureForKind,
  isAacM4aUri,
} from '../v5/voice/aiDisclosure';
import {
  VOICE_RATE_DEFAULT,
  VOICE_RATE_SLOW,
  configureSeniorAudioSession,
  playResolvedVoice,
  resolveVoicePlayback,
  stopV5VoicePlayback,
  toPlatformSpeechRate,
} from '../v5/voice/voiceAdapter';

describe('v5 Task 1: 2단 한국어 보이스 어댑터 & AI 고지 계약 + iOS AVAudioSession Playback', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('AAC-LC (.m4a) 범용 코덱 규격 및 AI 고지 계약을 노출한다', () => {
    expect(AUDIO_CODEC_SPEC).toEqual({
      codec: 'AAC-LC',
      extension: '.m4a',
      mimeType: 'audio/mp4',
      bitrateKbps: 64,
    });
    expect(isAacM4aUri('file:///cache/greeting.m4a')).toBe(true);
    expect(isAacM4aUri('https://cdn.gahwa.kr/studio/morning_01.m4a?token=abc')).toBe(true);
    expect(isAacM4aUri('file:///cache/legacy.wav')).toBe(false);

    expect(getAiDisclosureForKind('real-child')).toEqual({aiDisclosure: false});
    expect(getAiDisclosureForKind('tier1-studio')).toEqual({aiDisclosure: false});
    expect(getAiDisclosureForKind('tier2-supertonic')).toEqual({
      aiDisclosure: true,
      disclosureLabel: 'AI 목소리로 대신 읽어 드려요',
    });
    expect(AI_DISCLOSURE_LABEL).toBe('AI 목소리로 대신 읽어 드려요');
  });

  test('우선순위 불변식: real-child > tier1-studio > tier2-supertonic > system-fallback', () => {
    // 1. 자녀 실제 육성(realVoiceUri)이 있으면 모든 AI/스튜디오보다 최우선이며 AI 고지 없음
    const realPayload = resolveVoicePlayback({
      realVoiceUri: 'file:///family/daughter_letter.m4a',
      bundledAssetUri: 'studio_morning_01.m4a',
      dynamicAudioUri: 'https://cdn.gahwa.kr/supertonic/letter_01.m4a',
      text: '엄마 오늘 저녁에 전화드릴게요',
    });
    expect(realPayload).toMatchObject({
      kind: 'real-child',
      uri: 'file:///family/daughter_letter.m4a',
      rate: VOICE_RATE_DEFAULT,
      codec: 'AAC-LC',
      mimeType: 'audio/mp4',
      aiDisclosure: false,
    });
    expect(realPayload.disclosureLabel).toBeUndefined();

    // 2. 육성 없으면 Tier 1 스튜디오 .m4a (기본 0.90x)
    const tier1Payload = resolveVoicePlayback({
      realVoiceUri: null,
      bundledAssetUri: 'studio_word_gatsaeng.m4a',
      dynamicAudioUri: 'https://cdn.gahwa.kr/supertonic/word_01.m4a',
      text: '갓생은 하루를 알차게 보내는 삶이에요',
    });
    expect(tier1Payload).toMatchObject({
      kind: 'tier1-studio',
      uri: 'studio_word_gatsaeng.m4a',
      rate: 0.9,
      codec: 'AAC-LC',
      aiDisclosure: false,
    });

    // 3. slow: true 토글 시 0.85x 속도 반환
    const tier1Slow = resolveVoicePlayback({
      bundledAssetUri: 'studio_word_gatsaeng.m4a',
      text: '갓생은 하루를 알차게 보내는 삶이에요',
      slow: true,
    });
    expect(tier1Slow.rate).toBe(VOICE_RATE_SLOW);
    expect(tier1Slow.rate).toBe(0.85);

    // 4. Tier 2 Supertonic 동적 음성은 반드시 AI 고지 배지 포함
    const tier2Payload = resolveVoicePlayback({
      dynamicAudioUri: 'https://cdn.gahwa.kr/supertonic/child_reply_42.m4a',
      text: '할머니 생신 축하드려요',
    });
    expect(tier2Payload).toMatchObject({
      kind: 'tier2-supertonic',
      uri: 'https://cdn.gahwa.kr/supertonic/child_reply_42.m4a',
      rate: 0.9,
      aiDisclosure: true,
      disclosureLabel: 'AI 목소리로 대신 읽어 드려요',
    });

    // 5. URI 전부 누락/공백이면 system-fallback
    const fallbackPayload = resolveVoicePlayback({
      realVoiceUri: '   ',
      bundledAssetUri: '',
      dynamicAudioUri: undefined,
      text: '오늘도 평안한 아침이에요',
      slow: true,
    });
    expect(fallbackPayload).toMatchObject({
      kind: 'system-fallback',
      text: '오늘도 평안한 아침이에요',
      rate: 0.85,
      aiDisclosure: false,
    });
    expect(fallbackPayload.uri).toBeUndefined();
  });

  test('iOS 물리 무음 스위치에서도 어르신 음성이 출력되도록 AVAudioSession Playback 카테고리를 설정한다', async () => {
    const soundStatic = Sound as typeof Sound & {enableInSilenceMode?: jest.Mock};
    configureSeniorAudioSession('ios');
    expect(Sound.setCategory).toHaveBeenCalledWith('Playback', false);
    expect(soundStatic.enableInSilenceMode).toHaveBeenCalledWith(true);

    configureSeniorAudioSession('android');
    expect(Sound.setCategory).toHaveBeenCalledWith('Playback', true);

    const payload = resolveVoicePlayback({
      bundledAssetUri: 'studio_morning_01.m4a',
      text: '어머니 좋은 아침이에요',
    });
    const res = await playResolvedVoice(payload, {
      playAudioUri: jest.fn(async () => true),
    });
    expect(res.audioSessionCategory).toBe('Playback');
    expect(res.playedKind).toBe('tier1-studio');
    expect(res.fallbackUsed).toBe(false);
  });

  test('오프라인·누락된 .m4a 자산 또는 Tier 2 네트워크 실패 시 무크래시로 한국어 system-fallback(0.85~0.90x)으로 전환된다', async () => {
    const speakSpy = jest.spyOn(Speech, 'speak').mockResolvedValueOnce('utt-1' as never);

    const tier2 = resolveVoicePlayback({
      dynamicAudioUri: 'https://cdn.gahwa.kr/supertonic/offline_missing.m4a',
      text: '오늘 산책 다녀오셨어요',
      slow: true,
    });

    const result = await playResolvedVoice(tier2, {
      playAudioUri: jest.fn(async () => {
        throw new Error('offline_network_error');
      }),
    });

    expect(result.playedKind).toBe('system-fallback');
    expect(result.fallbackUsed).toBe(true);
    expect(result.audioSessionCategory).toBe('Playback');
    expect(speakSpy).toHaveBeenCalledWith(
      '오늘 산책 다녀오셨어요',
      expect.objectContaining({
        language: 'ko-KR',
        rate: toPlatformSpeechRate(0.85, Platform.OS),
        silentMode: 'ignore',
      }),
    );
  });

  test('C-2: iOS AVSpeechUtterance 속도 단위(0.90->0.45, 0.85->0.425) 및 silentMode ignore를 보정한다', async () => {
    expect(toPlatformSpeechRate(0.9, 'ios')).toBe(0.45);
    expect(toPlatformSpeechRate(0.85, 'ios')).toBe(0.425);
    expect(toPlatformSpeechRate(0.9, 'android')).toBe(0.9);
    expect(toPlatformSpeechRate(0.85, 'android')).toBe(0.85);

    const origOs = Platform.OS;
    Object.defineProperty(Platform, 'OS', {value: 'ios', configurable: true});
    const speakSpy = jest.spyOn(Speech, 'speak').mockResolvedValue('utt-ios' as never);
    try {
      const slowFallback = resolveVoicePlayback({
        text: '천천히 또박또박 읽어 드려요',
        slow: true,
      });
      await playResolvedVoice(slowFallback);
      expect(speakSpy).toHaveBeenCalledWith(
        '천천히 또박또박 읽어 드려요',
        expect.objectContaining({
          language: 'ko-KR',
          rate: 0.425,
          silentMode: 'ignore',
        }),
      );
    } finally {
      Object.defineProperty(Platform, 'OS', {value: origOs, configurable: true});
    }
  });

  test('H-4: playResolvedVoice 진입 시 이전 재생을 먼저 정지해 오디오 중첩을 차단한다', async () => {
    const stopSpeech = jest.fn(async () => {});
    const playAudioUri = jest.fn(async () => true);

    const payload = resolveVoicePlayback({
      bundledAssetUri: 'studio_word_gatsaeng.m4a',
      text: '갓생',
    });

    await playResolvedVoice(payload, {playAudioUri, stopSpeech});
    expect(stopSpeech).toHaveBeenCalledTimes(1);
    expect(playAudioUri).toHaveBeenCalledTimes(1);
    expect(stopSpeech.mock.invocationCallOrder[0]).toBeLessThan(
      playAudioUri.mock.invocationCallOrder[0],
    );
  });

  test('M-4: 원격 https:// .m4a 재생 시 로컬 캐시로 선다운로드 후 file:// 경로로 재생한다', async () => {
    const downloadRemote = jest.fn(async () => 'file:///tmp/family-media-cache/play_cached.m4a');
    const playAudioUri = jest.fn(async () => true);
    const deleteTempFile = jest.fn(async () => true);

    const tier2 = resolveVoicePlayback({
      dynamicAudioUri: 'https://cdn.gahwa.kr/supertonic/reply_01.m4a',
      text: '어머니 안녕하세요',
    });

    const result = await playResolvedVoice(tier2, {
      downloadRemote,
      playAudioUri,
      deleteTempFile,
    });

    expect(result.ok).toBe(true);
    expect(result.playedKind).toBe('tier2-supertonic');
    expect(downloadRemote).toHaveBeenCalledWith('https://cdn.gahwa.kr/supertonic/reply_01.m4a');
    expect(playAudioUri).toHaveBeenCalledWith(
      'file:///tmp/family-media-cache/play_cached.m4a',
      0.9,
    );
    expect(deleteTempFile).toHaveBeenCalledWith('file:///tmp/family-media-cache/play_cached.m4a');
  });

  test('Speech 모듈까지 실패해도 미처리 Promise 거절 없이 안전 종료한다', async () => {
    jest.spyOn(Speech, 'speak').mockRejectedValueOnce(new Error('tts_engine_unavailable'));
    const fallbackPayload = resolveVoicePlayback({
      text: '오늘도 따뜻한 하루 보내세요',
    });

    const result = await playResolvedVoice(fallbackPayload);
    expect(result.playedKind).toBe('system-fallback');
    expect(result.ok).toBe(false);
    await expect(stopV5VoicePlayback()).resolves.toBeUndefined();
  });
});
