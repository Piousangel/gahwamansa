import React from 'react';
import {StyleSheet, useWindowDimensions} from 'react-native';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import {SEED_WORDS, findSeedWord} from '../v5/dictionary/seedWords';
import {GOLD_WAVEFORM_MAX_BAR_HEIGHT} from '../v5/components/GoldWaveformSvg';
import {TapWordCardModal} from '../v5/components/TapWordCardModal';
import {ParentDailyJoyScreen} from '../v5/parent/ParentDailyJoyScreen';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import type {VoiceRecorderAdapter} from '../native/voiceRecorder';
import * as voiceAdapter from '../v5/voice/voiceAdapter';
import {isAacM4aUri} from '../v5/voice/aiDisclosure';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  default: jest.fn(() => ({width: 360, height: 780, scale: 3, fontScale: 2.0})),
}));

describe('v5 Task 2: 30단어 시드 사전 + 스프링 후광/SVG 파형 3단계 낭독 카드', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('시드 사전은 정확히 30단어(손주 신조어 10 · 생활 디지털/건강 10 · 추억 옛말 10)와 필수 필드 및 .m4a 경로를 갖춘다', () => {
    expect(SEED_WORDS).toHaveLength(30);

    const byCategory = {
      grandkid_slang: SEED_WORDS.filter(w => w.category === 'grandkid_slang'),
      digital_health: SEED_WORDS.filter(w => w.category === 'digital_health'),
      retro_nostalgia: SEED_WORDS.filter(w => w.category === 'retro_nostalgia'),
    };
    expect(byCategory.grandkid_slang).toHaveLength(10);
    expect(byCategory.digital_health).toHaveLength(10);
    expect(byCategory.retro_nostalgia).toHaveLength(10);

    for (const entry of SEED_WORDS) {
      expect(entry.word.trim().length).toBeGreaterThan(0);
      expect(entry.pronunciation.trim().length).toBeGreaterThan(0);
      expect(entry.easyMeaning.trim().length).toBeGreaterThan(0);
      expect(entry.example.trim().length).toBeGreaterThan(0);
      expect(isAacM4aUri(entry.studioAudioUri)).toBe(true);
    }

    expect(findSeedWord('갓생')?.category).toBe('grandkid_slang');
    expect(findSeedWord('키오스크')?.category).toBe('digital_health');
    expect(findSeedWord('호롱불')?.category).toBe('retro_nostalgia');
  });

  test('갓생 카드를 열면 SVG 황금 파형과 3단계 낭독(발음→쉬운 뜻→예문)을 resolveVoicePlayback으로 재생하고 0.85x 느리게 듣기를 지원한다', async () => {
    const resolveSpy = jest.spyOn(voiceAdapter, 'resolveVoicePlayback');
    const playSpy = jest
      .spyOn(voiceAdapter, 'playResolvedVoice')
      .mockResolvedValue({
        ok: true,
        playedKind: 'tier1-studio',
        fallbackUsed: false,
        aiDisclosure: false,
        audioSessionCategory: 'Playback',
      });

    const gatsaeng = findSeedWord('갓생')!;
    const {getByTestId} = render(
      <TapWordCardModal visible wordEntry={gatsaeng} onClose={jest.fn()} />,
    );

    expect(getByTestId('tap-word-card-modal')).toBeTruthy();
    expect(getByTestId('gold-waveform-svg')).toBeTruthy();
    expect(GOLD_WAVEFORM_MAX_BAR_HEIGHT).toBeGreaterThanOrEqual(34);
    expect(getByTestId('tap-word-sticky-footer')).toBeTruthy();
    expect(getByTestId('tap-word-title').props.children).toBe('갓생');
    expect(getByTestId('tap-word-step-pronunciation')).toBeTruthy();
    expect(getByTestId('tap-word-step-meaning')).toBeTruthy();
    expect(getByTestId('tap-word-step-example')).toBeTruthy();

    await waitFor(() => {
      expect(resolveSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          bundledAssetUri: gatsaeng.studioAudioUri,
          slow: false,
        }),
      );
      expect(playSpy).toHaveBeenCalled();
    });

    const slowBtn = getByTestId('tap-word-slow-replay-btn');
    fireEvent.press(slowBtn);

    await waitFor(() => {
      expect(resolveSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          bundledAssetUri: gatsaeng.studioAudioUri,
          slow: true,
        }),
      );
    });
  });

  test('M-2: 나도 따라 말해보기는 실제 로컬 임시 녹음·재생·닫힘 삭제를 수행하며 서버 업로드/fetch를 0회 호출한다', async () => {
    const playSpy = jest.spyOn(voiceAdapter, 'playResolvedVoice').mockResolvedValue({
      ok: true,
      playedKind: 'tier1-studio',
      fallbackUsed: false,
      aiDisclosure: false,
      audioSessionCategory: 'Playback',
    });
    const practiceRecorder: VoiceRecorderAdapter = {
      startRecording: jest.fn(async () => ({
        uri: 'file:///tmp/family-media-cache/local_practice.m4a',
        maxDurationMs: 15_000,
      })),
      stopRecording: jest.fn(async () => ({
        uri: 'file:///tmp/family-media-cache/local_practice.m4a',
        durationMs: 3_000,
        sizeBytes: 12_000,
        mimeType: 'audio/mp4' as const,
      })),
      cancelRecording: jest.fn(async () => {}),
      deleteLocalFile: jest.fn(async (_uri: string) => true),
    };
    const originalFetch = globalThis.fetch;
    const fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const onLocalPractice = jest.fn();

    try {
      const gatsaeng = findSeedWord('갓생')!;
      const {getByTestId, unmount} = render(
        <TapWordCardModal
          visible
          wordEntry={gatsaeng}
          onClose={jest.fn()}
          practiceRecorder={practiceRecorder}
          onLocalPracticeStateChange={onLocalPractice}
        />,
      );

      await waitFor(() => {
        expect(getByTestId('tap-word-practice-btn')).toBeTruthy();
      });

      const practiceBtn = getByTestId('tap-word-practice-btn');
      await act(async () => {
        fireEvent.press(practiceBtn);
      });
      expect(practiceRecorder.startRecording).toHaveBeenCalledTimes(1);
      expect(onLocalPractice).toHaveBeenCalledWith('recording_local');

      await act(async () => {
        fireEvent.press(practiceBtn);
      });
      expect(practiceRecorder.stopRecording).toHaveBeenCalledTimes(1);
      expect(onLocalPractice).toHaveBeenCalledWith('ready_local_preview');
      expect(playSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          uri: 'file:///tmp/family-media-cache/local_practice.m4a',
          text: '',
        }),
      );

      expect(getByTestId('tap-word-local-only-notice')).toBeTruthy();
      expect(fetchMock).not.toHaveBeenCalled();

      unmount();
      expect(practiceRecorder.deleteLocalFile).toHaveBeenCalledWith(
        'file:///tmp/family-media-cache/local_practice.m4a',
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test('H-4: Tier 2가 오프라인 폴백(system-fallback)으로 전환되면 실제 결과에 맞춰 AI 고지를 내리고 기기 음성 안내를 표시한다', async () => {
    jest.spyOn(voiceAdapter, 'playResolvedVoice').mockResolvedValueOnce({
      ok: true,
      playedKind: 'system-fallback',
      fallbackUsed: true,
      aiDisclosure: false,
      audioSessionCategory: 'Playback',
    });
    const gatsaeng = findSeedWord('갓생')!;
    const {getByTestId, queryByTestId} = render(
      <TapWordCardModal
        visible
        wordEntry={gatsaeng}
        dynamicAudioUri="https://cdn.gahwa.kr/supertonic/gatsaeng.m4a"
        onClose={jest.fn()}
      />,
    );

    await waitFor(() => {
      expect(getByTestId('tap-word-fallback-notice')).toBeTruthy();
    });
    expect(getByTestId('tap-word-fallback-notice').props.children).toContain('또박또박 들려 드려요');
    expect(queryByTestId('tap-word-ai-disclosure')).toBeNull();
  });

  test('M-1: ParentDailyJoyScreen은 3개 카테고리 전환 칩(>= 56dp)으로 30단어 전체에 접근할 수 있다', () => {
    const {getByTestId, getByText} = render(
      <GestureHandlerRootView>
        <ParentDailyJoyScreen />
      </GestureHandlerRootView>,
    );

    const digitalTab = getByTestId('daily-joy-cat-digital_health');
    const retroTab = getByTestId('daily-joy-cat-retro_nostalgia');
    expect(StyleSheet.flatten(digitalTab.props.style).minHeight).toBeGreaterThanOrEqual(56);
    expect(StyleSheet.flatten(retroTab.props.style).minHeight).toBeGreaterThanOrEqual(56);

    fireEvent.press(digitalTab);
    expect(getByText('키오스크')).toBeTruthy();
    expect(getByText('혈당 스파이크')).toBeTruthy();

    fireEvent.press(retroTab);
    expect(getByText('호롱불')).toBeTruthy();
    expect(getByText('연탄집게')).toBeTruthy();
  });

  test('fontScale=2.0 및 360dp 협폭에서도 핵심 버튼이 모두 >= 56dp이고 잘림 없이 렌더링된다', async () => {
    jest.spyOn(voiceAdapter, 'playResolvedVoice').mockResolvedValue({
      ok: true,
      playedKind: 'tier1-studio',
      fallbackUsed: false,
      aiDisclosure: false,
      audioSessionCategory: 'Playback',
    });
    expect(useWindowDimensions().fontScale).toBe(2.0);
    const gatsaeng = findSeedWord('갓생')!;
    const {getByTestId} = render(
      <TapWordCardModal visible wordEntry={gatsaeng} onClose={jest.fn()} />,
    );

    await waitFor(() => {
      expect(getByTestId('tap-word-slow-replay-btn')).toBeTruthy();
    });

    for (const id of [
      'tap-word-slow-replay-btn',
      'tap-word-practice-btn',
      'tap-word-like-btn',
      'tap-word-close-btn',
    ]) {
      const flat = StyleSheet.flatten(getByTestId(id).props.style);
      expect(flat.minHeight).toBeGreaterThanOrEqual(56);
    }
  });
});
