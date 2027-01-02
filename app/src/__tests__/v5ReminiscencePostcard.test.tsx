import React from 'react';
import {AppState, StyleSheet} from 'react-native';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import {REMINISCENCE_PROMPTS} from '../v5/reminiscence/prompts';
import {
  POSTCARD_MAX_DURATION_SEC,
  createMemoryQueueStorage,
  createPostcardQueue,
} from '../v5/reminiscence/postcardQueue';
import {VoicePostcardComposer} from '../v5/components/VoicePostcardComposer';
import {isAacM4aUri} from '../v5/voice/aiDisclosure';

describe('v5 Task 4: 60~90년대 추억 회상 12종 + 60초 목소리 엽서 & 오프라인 큐', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  test('60~90년대 추억 회상 질문 12종은 계절 태그와 .m4a 오디오 경로를 모두 갖춘다', () => {
    expect(REMINISCENCE_PROMPTS).toHaveLength(12);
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
      audioUri: 'file:///cache/story_01.m4a',
      durationSec: 24,
      recordedAtIso: '2027-01-02T09:15:00.000Z',
    };

    // 오프라인 실패 → 영속 큐 보관
    const offlineUploader = jest.fn(async () => {
      throw new Error('offline');
    });
    const firstAttempt = await queue.sendOrEnqueue(draft, offlineUploader);
    expect(firstAttempt.status).toBe('queued_offline');
    expect(await queue.listPending()).toHaveLength(1);

    // 같은 ID를 중복 enqueuing 해도 1건 유지
    await queue.sendOrEnqueue(draft, offlineUploader);
    expect(await queue.listPending()).toHaveLength(1);

    // 재연결 후 flush → 1회 전송 후 큐 비움
    const onlineUploader = jest.fn(async item => {
      uploadedIds.push(item.id);
    });
    const flush1 = await queue.flushPending(onlineUploader);
    expect(flush1.sentIds).toEqual(['postcard-20270102-01']);
    expect(await queue.listPending()).toHaveLength(0);

    // 재호출해도 중복 전송 0건
    const flush2 = await queue.flushPending(onlineUploader);
    expect(flush2.sentIds).toEqual([]);
    expect(uploadedIds).toEqual(['postcard-20270102-01']);
  });

  test('마이크 버튼은 >= 72dp이며 60초 하드 상한 자동 종료와 백그라운드/전화 중단 시 녹음 초안 복구를 보장한다', async () => {
    jest.useFakeTimers();
    let appStateListener: ((next: string) => void) | null = null;
    const addEventSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_evt, cb) => {
      appStateListener = cb as (next: string) => void;
      return {remove: jest.fn()};
    });

    const storage = createMemoryQueueStorage();
    const {getByTestId} = render(
      <VoicePostcardComposer
        prompt={REMINISCENCE_PROMPTS[0]}
        queueStorage={storage}
        uploader={async () => {
          throw new Error('offline');
        }}
      />,
    );

    const micBtn = getByTestId('postcard-mic-btn');
    const flatMicStyle = StyleSheet.flatten(micBtn.props.style);
    expect(flatMicStyle.minHeight).toBeGreaterThanOrEqual(72);
    expect(flatMicStyle.minWidth).toBeGreaterThanOrEqual(72);

    // 1) 녹음 시작 후 12초 경과 시 전화/백그라운드 중단 → 초안 보존
    fireEvent.press(micBtn);
    act(() => {
      jest.advanceTimersByTime(12_000);
    });
    act(() => {
      appStateListener?.('background');
    });

    expect(getByTestId('postcard-draft-recovered-notice')).toBeTruthy();
    expect(getByTestId('postcard-preview-btn')).toBeTruthy();
    expect(getByTestId('postcard-rerecord-btn')).toBeTruthy();

    // 2) 다시 녹음 후 60초 하드 상한 도달 → 자동 종료
    fireEvent.press(getByTestId('postcard-rerecord-btn'));
    fireEvent.press(getByTestId('postcard-mic-btn'));
    act(() => {
      jest.advanceTimersByTime((POSTCARD_MAX_DURATION_SEC + 5) * 1000);
    });

    expect(getByTestId('postcard-duration-text').props.children).toContain('60초');
    expect(getByTestId('postcard-send-btn')).toBeTruthy();

    // 3) 오프라인 상태에서 전송 → 큐 보관 안내 표시
    fireEvent.press(getByTestId('postcard-send-btn'));
    await waitFor(() => {
      expect(getByTestId('postcard-queued-offline-banner')).toBeTruthy();
    });

    addEventSpy.mockRestore();
    jest.useRealTimers();
  });
});
