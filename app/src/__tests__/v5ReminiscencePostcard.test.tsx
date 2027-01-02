import React from 'react';
import {AppState, StyleSheet} from 'react-native';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import Speech from '@mhpdev/react-native-speech';
import {
  MAX_POSTCARD_DURATION_MS,
  VoiceRecorderError,
  type VoiceRecorderAdapter,
} from '../native/voiceRecorder';
import {REMINISCENCE_PROMPTS} from '../v5/reminiscence/prompts';
import {
  POSTCARD_MAX_DURATION_SEC,
  createMemoryQueueStorage,
  createPostcardQueue,
} from '../v5/reminiscence/postcardQueue';
import {VoicePostcardComposer} from '../v5/components/VoicePostcardComposer';
import * as voiceAdapter from '../v5/voice/voiceAdapter';
import {isAacM4aUri} from '../v5/voice/aiDisclosure';

function createMockRecorder(
  overrides: Partial<VoiceRecorderAdapter> = {},
): VoiceRecorderAdapter {
  return {
    startRecording: jest.fn(async (maxMs = 60_000) => ({
      uri: 'file:///tmp/family-media-cache/real_story_01.m4a',
      maxDurationMs: maxMs,
    })),
    stopRecording: jest.fn(async () => ({
      uri: 'file:///tmp/family-media-cache/real_story_01.m4a',
      durationMs: 12_000,
      sizeBytes: 48_000,
      mimeType: 'audio/mp4' as const,
    })),
    cancelRecording: jest.fn(async () => {}),
    deleteLocalFile: jest.fn(async (_uri: string) => true),
    setPreserveDraftOnInterruption: jest.fn(),
    ...overrides,
  };
}

describe('v5 Task 4: 60~90년대 추억 회상 12종 + 실녹음 60초 목소리 엽서 & 오프라인 큐 (C-1 · H-3 · M-4)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  test('60~90년대 추억 회상 질문 12종은 계절 태그와 .m4a 오디오 경로를 모두 갖추며 60초 네이티브 상한을 지원한다', () => {
    expect(REMINISCENCE_PROMPTS).toHaveLength(12);
    expect(MAX_POSTCARD_DURATION_MS).toBe(60_000);
    for (const p of REMINISCENCE_PROMPTS) {
      expect(p.question.trim().length).toBeGreaterThan(5);
      expect(p.eraLabel.trim().length).toBeGreaterThan(0);
      expect(p.seasonTag).toMatch(/^(spring|summer|autumn|winter|all)$/);
      expect(isAacM4aUri(p.studioAudioUri)).toBe(true);
    }
  });

  test('오프라인 전송 시 영속 큐에 저장되고 재연결 재시도 시 중복 엽서 0건으로 1회만 전송된다', async () => {
    const storage = createMemoryQueueStorage();
    const queue = createPostcardQueue(storage);
    const uploadedIds: string[] = [];

    const draft = {
      id: 'postcard-20270102-01',
      promptId: REMINISCENCE_PROMPTS[0].id,
      audioUri: 'file:///tmp/family-media-cache/story_01.m4a',
      durationSec: 24,
      recordedAtIso: '2027-01-02T09:15:00.000Z',
    };

    const offlineUploader = jest.fn(async () => {
      throw new Error('offline');
    });
    const firstAttempt = await queue.sendOrEnqueue(draft, offlineUploader);
    expect(firstAttempt.status).toBe('queued_offline');
    expect(await queue.listPending()).toHaveLength(1);

    await queue.sendOrEnqueue(draft, offlineUploader);
    expect(await queue.listPending()).toHaveLength(1);

    const onlineUploader = jest.fn(async item => {
      uploadedIds.push(item.id);
    });
    const flush1 = await queue.flushPending(onlineUploader);
    expect(flush1.sentIds).toEqual(['postcard-20270102-01']);
    expect(await queue.listPending()).toHaveLength(0);

    const flush2 = await queue.flushPending(onlineUploader);
    expect(flush2.sentIds).toEqual([]);
    expect(uploadedIds).toEqual(['postcard-20270102-01']);
  });

  test('C-1: 실제 VoiceRecorderAdapter를 호출해 60초 상한·백그라운드 초안 복구·권한 거부 UI를 처리하고 미리듣기 실패 시 질문 TTS를 오재생하지 않는다', async () => {
    jest.useFakeTimers();
    let appStateListener: ((next: string) => void) | null = null;
    const addEventSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_evt, cb) => {
      appStateListener = cb as (next: string) => void;
      return {remove: jest.fn()};
    });
    const speakSpy = jest.spyOn(Speech, 'speak').mockResolvedValue('utt' as never);

    const recorder = createMockRecorder({
      stopRecording: jest
        .fn()
        .mockResolvedValueOnce({
          uri: 'file:///tmp/family-media-cache/interrupted_12s.m4a',
          durationMs: 12_000,
          sizeBytes: 48_000,
          mimeType: 'audio/mp4' as const,
        })
        .mockResolvedValueOnce({
          uri: 'file:///tmp/family-media-cache/full_60s.m4a',
          durationMs: 60_000,
          sizeBytes: 240_000,
          mimeType: 'audio/mp4' as const,
        }),
    });

    const storage = createMemoryQueueStorage();
    const {getByTestId} = render(
      <VoicePostcardComposer
        prompt={REMINISCENCE_PROMPTS[0]}
        queueStorage={storage}
        recorder={recorder}
        uploader={async () => {
          throw new Error('offline');
        }}
      />,
    );

    const micBtn = getByTestId('postcard-mic-btn');
    const flatMicStyle = StyleSheet.flatten(micBtn.props.style);
    expect(flatMicStyle.minHeight).toBeGreaterThanOrEqual(72);
    expect(flatMicStyle.minWidth).toBeGreaterThanOrEqual(72);
    // P1-4: 한지풍 추억 일러스트 SVG 및 마이크 아이콘 확인
    expect(getByTestId('postcard-memory-illustration-svg')).toBeTruthy();
    expect(getByTestId('postcard-mic-icon', {includeHiddenElements: true})).toBeTruthy();

    // 1) 녹음 시작 → 실제 recorder.startRecording(60000, {preserveDraftOnInterruption: true}) 호출
    await act(async () => {
      fireEvent.press(micBtn);
    });
    expect(recorder.startRecording).toHaveBeenCalledWith(
      60_000,
      expect.objectContaining({preserveDraftOnInterruption: true}),
    );

    // 12초 경과 시 전화/백그라운드 중단 → 실제 stopRecording 기반 초안 복구
    act(() => {
      jest.advanceTimersByTime(12_000);
    });
    await act(async () => {
      appStateListener?.('background');
    });

    expect(getByTestId('postcard-draft-recovered-notice')).toBeTruthy();

    // 미리듣기 파일 로드 실패 시 text:'' 로 TTS 오재생 0회 + 에러 안내 노출
    const playSpy = jest.spyOn(voiceAdapter, 'playResolvedVoice').mockResolvedValueOnce({
      ok: false,
      playedKind: 'real-child',
      fallbackUsed: false,
      aiDisclosure: false,
      audioSessionCategory: 'Playback',
    });
    await act(async () => {
      fireEvent.press(getByTestId('postcard-preview-btn'));
    });
    expect(playSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        uri: 'file:///tmp/family-media-cache/interrupted_12s.m4a',
        text: '',
      }),
    );
    expect(speakSpy).not.toHaveBeenCalled();
    expect(getByTestId('postcard-preview-error-notice')).toBeTruthy();

    // 2) 다시 녹음 후 60초 하드 상한 도달 → 자동 종료
    await act(async () => {
      fireEvent.press(getByTestId('postcard-rerecord-btn'));
    });
    await act(async () => {
      fireEvent.press(getByTestId('postcard-mic-btn'));
    });
    await act(async () => {
      jest.advanceTimersByTime((POSTCARD_MAX_DURATION_SEC + 5) * 1000);
    });

    expect(getByTestId('postcard-duration-text').props.children).toContain('60초');
    expect(getByTestId('postcard-send-btn')).toBeTruthy();

    addEventSpy.mockRestore();
    jest.useRealTimers();
  });

  test('C-1 권한 거부: 마이크 권한 거부 시 가짜 녹음을 시작하지 않고 권한 안내를 표시한다', async () => {
    const deniedRecorder = createMockRecorder({
      startRecording: jest.fn(async () => {
        throw new VoiceRecorderError('permission_denied', 'Microphone permission denied');
      }),
    });
    const {getByTestId, queryByTestId} = render(
      <VoicePostcardComposer
        prompt={REMINISCENCE_PROMPTS[0]}
        queueStorage={createMemoryQueueStorage()}
        recorder={deniedRecorder}
      />,
    );

    await act(async () => {
      fireEvent.press(getByTestId('postcard-mic-btn'));
    });

    expect(getByTestId('postcard-mic-permission-notice')).toBeTruthy();
    expect(queryByTestId('postcard-send-btn')).toBeNull();
  });

  test('H-3: 오프라인 큐 보관 시 >= 56dp 다시 보내기/다른 이야기 버튼 제공 및 AppState active 복귀 시 자동 flushPending을 실행한다', async () => {
    let appStateListener: ((next: string) => void) | null = null;
    const addEventSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_evt, cb) => {
      appStateListener = cb as (next: string) => void;
      return {remove: jest.fn()};
    });

    const storage = createMemoryQueueStorage();
    const recorder = createMockRecorder();
    let isOnline = false;
    const uploader = jest.fn(async () => {
      if (!isOnline) {
        throw new Error('offline');
      }
    });

    const {getByTestId} = render(
      <VoicePostcardComposer
        prompt={REMINISCENCE_PROMPTS[0]}
        queueStorage={storage}
        recorder={recorder}
        uploader={uploader}
      />,
    );

    // 녹음 → 종료 → 오프라인 전송
    await act(async () => {
      fireEvent.press(getByTestId('postcard-mic-btn'));
    });
    await act(async () => {
      fireEvent.press(getByTestId('postcard-mic-btn'));
    });
    await act(async () => {
      fireEvent.press(getByTestId('postcard-send-btn'));
    });

    await waitFor(() => {
      expect(getByTestId('postcard-queued-offline-banner')).toBeTruthy();
    });

    const retryBtn = getByTestId('postcard-retry-send-btn');
    const newStoryBtn = getByTestId('postcard-queued-new-story-btn');
    expect(StyleSheet.flatten(retryBtn.props.style).minHeight).toBeGreaterThanOrEqual(56);
    expect(StyleSheet.flatten(newStoryBtn.props.style).minHeight).toBeGreaterThanOrEqual(56);

    // 네트워크 복구 + AppState('active') 복귀 시 자동 flushPending → sent 상태 전환
    isOnline = true;
    await act(async () => {
      appStateListener?.('active');
    });

    await waitFor(() => {
      expect(getByTestId('postcard-sent-banner')).toBeTruthy();
    });
    expect(uploader).toHaveBeenCalledTimes(2);

    addEventSpy.mockRestore();
  });
});
