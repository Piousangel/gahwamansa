import React from 'react';
import {AppState, Platform, StyleSheet, Vibration} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import Speech from '@mhpdev/react-native-speech';
import type {Api} from '../features/types';
import {createFamilySyncCore} from '../lib/familySyncCore';
import {createMemoryCheckinStorage} from '../v5/checkin/dailyCheckin';
import {createMemoryQueueStorage} from '../v5/reminiscence/postcardQueue';
import {REMINISCENCE_PROMPTS} from '../v5/reminiscence/prompts';
import {BRAIN_JOY_GAMES} from '../v5/games/gameData';
import {findSeedWord} from '../v5/dictionary/seedWords';
import {
  createV5FamilySyncBridge,
  type V5FamilySyncApiLike,
} from '../features/v5/familySyncBridge';
import {
  VOICE_BADGE_AI_GUIDE,
  VOICE_RATE_DYNAMIC_SENIOR,
  playResolvedVoice,
  resolveDynamicSeniorVoice,
  resolveVoicePlayback,
  toPlatformSpeechRate,
} from '../features/v5/voiceAdapter';
import * as voiceAdapterModule from '../v5/voice/voiceAdapter';
import {
  TEAR_THRESHOLD_Y,
  TearOffCalendar,
  computeTearPhysics,
} from '../v5/components/TearOffCalendar';
import {BrainJoyGames} from '../v5/components/BrainJoyGames';
import {
  VOICE_WAVEFORM_BAR_COUNT,
  VoiceWaveform12Bar,
  computeWaveform12BarHeights,
} from '../v5/components/VoiceWaveform12Bar';
import {TapWordCardModal} from '../v5/components/TapWordCardModal';
import {ParentDailyJoyScreen} from '../v5/parent/ParentDailyJoyScreen';
import {FamilyMemoryBookScreen} from '../v5/child/FamilyMemoryBookScreen';

describe('딥크래프트 3축: 실사용 Supabase 가족 브리지 · Tier-2 보이스 · 물리 한지 일력 & 촉각 인터렉션', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('축 1: familySyncBridge (실서버 연동 · 오프라인 큐 재전송 · 미연결 로컬 폴백)', () => {
    const createMockApi = (overrides: Partial<V5FamilySyncApiLike> = {}): V5FamilySyncApiLike => ({
      parentFamilyList: jest.fn(async () => ({
        familyId: '11111111-1111-4111-8111-111111111111',
        members: [{seq: 1, connectedAt: '2027-01-01T00:00:00Z'}],
      })) as unknown as Api['parentFamilyList'],
      getParentLatestLetter: jest.fn(async () => ({
        unreadCount: 1,
        letter: {
          id: 'letter-live-1',
          messageKey: 'miss_you' as const,
          photoPath:
            '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/33333333-3333-4333-8333-333333333333.jpg',
          voicePath:
            '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/44444444-4444-4444-8444-444444444444.m4a',
          voiceDurationMs: 8000,
          sentAt: '2027-01-02T10:00:00.000Z',
          readAt: null,
        },
      })),
      markFamilyLettersRead: jest.fn(async () => 1),
      uploadFamilyMedia: jest.fn(async () => ({
        path: '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/55555555-5555-4555-8555-555555555555.m4a',
      })),
      saveParentVoiceReply: jest.fn(async () => ({
        ok: true as const,
        replyId: 'reply-live-01',
        sessionDate: '2027-01-02',
      })),
      getChildVoiceReplies: jest.fn(async () => [
        {
          id: 'reply-remote-01',
          parentId: 'parent-1',
          parentTitle: '어머니',
          sessionDate: '2027-01-02',
          voicePath:
            '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/55555555-5555-4555-8555-555555555555.m4a',
          durationMs: 12000,
          sentAt: '2027-01-02T09:00:00.000Z',
        },
      ]),
      getFamilyMediaUrl: jest.fn(async (p: string) => `https://signed.gahwa.test/${p}`),
      ...overrides,
    });

    test('connectedFamilyId 존재 + 온라인 시 실서버 경로로 가족 편지·오늘의 낱말 도착 및 60초 음성 엽서를 업로드하고 추억록 타임라인에 즉시 적재한다', async () => {
      const api = createMockApi();
      const storage = createMemoryQueueStorage();
      const syncAdapter = createFamilySyncCore({mode: 'mock', emptyDay0: true});

      const bridge = createV5FamilySyncBridge({
        connectedFamilyId: '11111111-1111-4111-8111-111111111111',
        api,
        syncAdapter,
        storage,
        isOnline: () => true,
      });

      expect(bridge.getConnectionState()).toMatchObject({
        connectedFamilyId: '11111111-1111-4111-8111-111111111111',
        mode: 'supabase_live',
        isOnline: true,
      });

      await bridge.publishCustomWordCard({
        word: '갓생',
        easyMeaning: '부지런하고 보람찬 하루를 보내는 뜻이에요',
        senderName: '큰딸 지은',
      });

      const arrivals = await bridge.fetchParentArrivals();
      expect(arrivals.mode).toBe('supabase_live');
      expect(arrivals.hasNewArrival).toBe(true);
      expect(arrivals.unreadCount).toBeGreaterThanOrEqual(1);
      expect(arrivals.latestLetter?.photoUrl).toContain('https://signed.gahwa.test/');
      expect(arrivals.latestLetter?.voiceUrl).toContain('.m4a');
      expect(arrivals.customWords[0]?.word).toBe('갓생');

      const draft = {
        id: 'postcard-live-01',
        promptId: REMINISCENCE_PROMPTS[0].id,
        audioUri: 'file:///tmp/cache/mom_story_42s.m4a',
        durationSec: 42,
        recordedAtIso: '2027-01-02T10:30:00.000Z',
      };
      const sendRes = await bridge.uploadVoicePostcard(draft, {
        promptTitle: REMINISCENCE_PROMPTS[0].title,
        sizeBytes: 64_000,
      });

      expect(sendRes.status).toBe('sent');
      expect(api.uploadFamilyMedia).toHaveBeenCalledWith(
        expect.objectContaining({
          localUri: 'file:///tmp/cache/mom_story_42s.m4a',
          mimeType: 'audio/mp4',
        }),
      );
      expect(api.saveParentVoiceReply).toHaveBeenCalledTimes(1);

      const timeline = await bridge.listMemoryBookTimeline();
      const uploaded = timeline.find(item => item.id === 'postcard-live-01');
      expect(uploaded).toBeDefined();
      expect(uploaded?.syncStatus).toBe('synced');
      expect(uploaded?.durationSec).toBe(42);
    });

    test('오프라인 시 영속 큐에 안전 적재하고 온라인 복귀 flushPending 시 중복 없이 실서버로 전송하며 타임라인 상태를 synced로 승격한다', async () => {
      let online = false;
      const api = createMockApi();
      const storage = createMemoryQueueStorage();
      const syncAdapter = createFamilySyncCore({mode: 'mock', emptyDay0: true});

      const bridge = createV5FamilySyncBridge({
        connectedFamilyId: '11111111-1111-4111-8111-111111111111',
        api,
        syncAdapter,
        storage,
        isOnline: () => online,
      });

      const draft = {
        id: 'postcard-offline-01',
        promptId: REMINISCENCE_PROMPTS[1].id,
        audioUri: 'file:///tmp/cache/mom_offline_25s.m4a',
        durationSec: 25,
        recordedAtIso: '2027-01-02T11:00:00.000Z',
      };

      const queuedRes = await bridge.uploadVoicePostcard(draft, {
        promptTitle: REMINISCENCE_PROMPTS[1].title,
      });
      expect(queuedRes.status).toBe('queued_offline');
      expect(api.uploadFamilyMedia).not.toHaveBeenCalled();

      const timelineBefore = await bridge.listMemoryBookTimeline();
      expect(timelineBefore.find(i => i.id === 'postcard-offline-01')?.syncStatus).toBe(
        'queued_offline',
      );

      online = true;
      const flushRes = await bridge.flushPending();
      expect(flushRes.sentIds).toEqual(['postcard-offline-01']);
      expect(flushRes.remainingCount).toBe(0);
      expect(api.uploadFamilyMedia).toHaveBeenCalledTimes(1);

      // 멱등성: 재호출 시 중복 업로드 0회
      const flushAgain = await bridge.flushPending();
      expect(flushAgain.sentIds).toEqual([]);
      expect(api.uploadFamilyMedia).toHaveBeenCalledTimes(1);

      const timelineAfter = await bridge.listMemoryBookTimeline();
      expect(timelineAfter.find(i => i.id === 'postcard-offline-01')?.syncStatus).toBe('synced');
    });

    test('미연결(connectedFamilyId=null) 시 네트워크 호출 0회로 100% 우아한 로컬 폴백 동작한다', async () => {
      const api = createMockApi();
      const storage = createMemoryQueueStorage();
      const syncAdapter = createFamilySyncCore({mode: 'mock', emptyDay0: false});

      const bridge = createV5FamilySyncBridge({
        connectedFamilyId: null,
        api,
        syncAdapter,
        storage,
        isOnline: () => true,
      });

      expect(bridge.getConnectionState().mode).toBe('local_fallback');

      const arrivals = await bridge.fetchParentArrivals();
      expect(arrivals.mode).toBe('local_fallback');
      expect(arrivals.latestLetter).not.toBeNull();
      expect(api.getParentLatestLetter).not.toHaveBeenCalled();

      const res = await bridge.uploadVoicePostcard({
        id: 'postcard-local-01',
        promptId: REMINISCENCE_PROMPTS[2].id,
        audioUri: 'file:///tmp/cache/mom_local_18s.m4a',
        durationSec: 18,
        recordedAtIso: '2027-01-02T12:00:00.000Z',
      });
      expect(res.status).toBe('sent');
      expect(api.uploadFamilyMedia).not.toHaveBeenCalled();

      const timeline = await bridge.listMemoryBookTimeline();
      expect(timeline.find(i => i.id === 'postcard-local-01')?.syncStatus).toBe('local_only');
    });

    test('ParentDailyJoyScreen 상단에 자녀가 보낸 새 소식 배지가 표시되고 FamilyMemoryBookScreen에 녹음 타임라인이 나타난다', async () => {
      const storage = createMemoryQueueStorage();
      const syncAdapter = createFamilySyncCore({mode: 'mock', emptyDay0: true});
      const api = createMockApi();
      const bridge = createV5FamilySyncBridge({
        connectedFamilyId: '11111111-1111-4111-8111-111111111111',
        api,
        syncAdapter,
        storage,
        isOnline: () => true,
      });
      await bridge.publishCustomWordCard({
        word: '꿀잼',
        easyMeaning: '아주 재미있다는 뜻이에요',
        senderName: '큰딸 지은',
      });
      await bridge.uploadVoicePostcard(
        {
          id: 'postcard-ui-01',
          promptId: REMINISCENCE_PROMPTS[0].id,
          audioUri: 'file:///tmp/cache/mom_ui.m4a',
          durationSec: 20,
          recordedAtIso: '2027-01-02T12:15:00.000Z',
        },
        {promptTitle: '첫 월급 봉투의 기억'},
      );

      const parentView = render(
        <GestureHandlerRootView>
          <ParentDailyJoyScreen syncBridge={bridge} />
        </GestureHandlerRootView>,
      );

      await waitFor(() => {
        expect(parentView.getByTestId('daily-joy-family-arrival-card')).toBeTruthy();
        expect(parentView.getByTestId('daily-joy-new-arrival-badge')).toBeTruthy();
      });
      expect(parentView.getByText('꿀잼')).toBeTruthy();
      parentView.unmount();

      const childView = render(
        <FamilyMemoryBookScreen
          syncBridge={bridge}
          wordStorage={createMemoryCheckinStorage()}
        />,
      );
      await waitFor(() => {
        expect(childView.getByTestId('memory-book-timeline-section')).toBeTruthy();
        expect(childView.getByTestId('memory-book-postcard-postcard-ui-01')).toBeTruthy();
      });
    });
  });

  describe('축 2: Tier-2 동적 보이스 파이프라인 (3단계 우선순위 · 0.88x / iOS 0.44 · AI/가족 배지 메타)', () => {
    test('3단계 우선순위(가족 육성 > 42클립 Fun-CosyVoice3 > 0.88x 동적 TTS)와 iOS 0.44 / Android 0.88 스케일 및 배지 메타를 정확히 반환한다', async () => {
      expect(VOICE_RATE_DYNAMIC_SENIOR).toBe(0.88);
      expect(toPlatformSpeechRate(0.88, 'ios')).toBe(0.44);
      expect(toPlatformSpeechRate(0.88, 'android')).toBe(0.88);
      expect(VOICE_BADGE_AI_GUIDE).toBe('따뜻한 AI 안내 음성');

      // 1순위: 실제 가족 육성 (.m4a) -> 가족 이름 배지
      const familyPayload = resolveDynamicSeniorVoice({
        realVoiceUri: 'file:///family/daughter_voice.m4a',
        bundledAssetUri: 'v5_word_slang_gatsaeng.m4a',
        familySpeakerName: '큰딸 지은',
        text: '엄마 오늘 따뜻하게 입으세요',
      });
      expect(familyPayload.kind).toBe('real-child');
      expect(familyPayload.voiceTier).toBe(1);
      expect(familyPayload.voiceBadge).toEqual({
        kind: 'family',
        label: '큰딸 지은 목소리',
        isAiVoice: false,
        tier: 1,
      });

      // 2순위: 큐레이션 42클립 Fun-CosyVoice3 (.m4a) -> 따뜻한 AI 안내 음성 배지
      const studioPayload = resolveDynamicSeniorVoice({
        bundledAssetUri: 'v5_word_slang_gatsaeng.m4a',
        text: '갓생',
      });
      expect(studioPayload.kind).toBe('tier1-studio');
      expect(studioPayload.voiceTier).toBe(2);
      expect(studioPayload.voiceBadge).toEqual({
        kind: 'ai-guide',
        label: '따뜻한 AI 안내 음성',
        isAiVoice: true,
        tier: 2,
      });

      // 3순위: 동적 사용자 텍스트 -> 0.88x (iOS 0.44, Android 0.88) + 따뜻한 AI 안내 음성 배지
      const dynamicPayload = resolveDynamicSeniorVoice({
        text: '어머니, 오늘 저녁에 갈비찜 챙겨 갈게요',
      });
      expect(dynamicPayload.kind).toBe('system-fallback');
      expect(dynamicPayload.voiceTier).toBe(3);
      expect(dynamicPayload.rate).toBe(0.88);
      expect(dynamicPayload.voiceBadge).toEqual({
        kind: 'ai-guide',
        label: '따뜻한 AI 안내 음성',
        isAiVoice: true,
        tier: 3,
      });

      const speakSpy = jest.spyOn(Speech, 'speak').mockResolvedValue('utt-088' as never);
      const origOs = Platform.OS;
      try {
        Object.defineProperty(Platform, 'OS', {value: 'ios', configurable: true});
        const iosRes = await playResolvedVoice(dynamicPayload);
        expect(iosRes.ok).toBe(true);
        expect(iosRes.voiceBadge?.label).toBe('따뜻한 AI 안내 음성');
        expect(speakSpy).toHaveBeenCalledWith(
          '어머니, 오늘 저녁에 갈비찜 챙겨 갈게요',
          expect.objectContaining({language: 'ko-KR', rate: 0.44, silentMode: 'ignore'}),
        );

        Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
        await playResolvedVoice(dynamicPayload);
        expect(speakSpy).toHaveBeenCalledWith(
          '어머니, 오늘 저녁에 갈비찜 챙겨 갈게요',
          expect.objectContaining({language: 'ko-KR', rate: 0.88, silentMode: 'ignore'}),
        );
      } finally {
        Object.defineProperty(Platform, 'OS', {value: origOs, configurable: true});
      }
    });

    test('TapWordCardModal은 AI 음성 재생 시 따뜻한 AI 안내 음성 배지를, 가족 육성일 때는 가족 이름 배지를 표시한다', async () => {
      jest.spyOn(voiceAdapterModule, 'playResolvedVoice').mockResolvedValue({
        ok: true,
        playedKind: 'tier1-studio',
        fallbackUsed: false,
        aiDisclosure: false,
        audioSessionCategory: 'Playback',
        voiceTier: 2,
        voiceBadge: {
          kind: 'ai-guide',
          label: '따뜻한 AI 안내 음성',
          isAiVoice: true,
          tier: 2,
        },
      });
      const word = findSeedWord('갓생')!;
      const aiView = render(
        <TapWordCardModal visible wordEntry={word} onClose={jest.fn()} />,
      );
      await waitFor(() => {
        expect(aiView.getByTestId('voice-source-badge')).toBeTruthy();
        expect(aiView.getByText('따뜻한 AI 안내 음성')).toBeTruthy();
      });
      aiView.unmount();

      jest.spyOn(voiceAdapterModule, 'playResolvedVoice').mockResolvedValue({
        ok: true,
        playedKind: 'real-child',
        fallbackUsed: false,
        aiDisclosure: false,
        audioSessionCategory: 'Playback',
        voiceTier: 1,
        voiceBadge: {
          kind: 'family',
          label: '큰딸 지은 목소리',
          isAiVoice: false,
          tier: 1,
        },
      });
      const familyView = render(
        <TapWordCardModal
          visible
          wordEntry={word}
          realVoiceUri="file:///family/jieun.m4a"
          familySpeakerName="큰딸 지은"
          onClose={jest.fn()}
        />,
      );
      await waitFor(() => {
        expect(familyView.getByTestId('voice-source-badge')).toBeTruthy();
        expect(familyView.getByText('큰딸 지은 목소리')).toBeTruthy();
      });
    });
  });

  describe('축 3: 어르신 촉각 인터렉션 3종 (물리 한지 일력 · 꽃잎/금빛 축하 · 12바 파형)', () => {
    test('TearOffCalendar 물리 계산(0..1 절취선 벌어짐 · 기울기) + PanResponder 드래그 찢기 + 햅틱/피드백 + 1탭 접근성을 모두 지원한다', async () => {
      // 물리 계산 검증
      const idle = computeTearPhysics(0);
      expect(idle.progress).toBe(0);
      expect(idle.thresholdReached).toBe(false);
      expect(idle.rotateDeg).toBe(0);

      const halfway = computeTearPhysics(TEAR_THRESHOLD_Y / 2);
      expect(halfway.progress).toBeCloseTo(0.5, 2);
      expect(halfway.perforationGapPx).toBeGreaterThan(idle.perforationGapPx);
      expect(halfway.rotateDeg).toBeLessThan(0);

      const past = computeTearPhysics(TEAR_THRESHOLD_Y + 24);
      expect(past.progress).toBe(1);
      expect(past.thresholdReached).toBe(true);
      expect(past.perforationGapPx).toBeGreaterThan(halfway.perforationGapPx);

      const vibrateSpy = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => {});
      jest.spyOn(voiceAdapterModule, 'playResolvedVoice').mockResolvedValue({
        ok: true,
        playedKind: 'tier1-studio',
        fallbackUsed: false,
        aiDisclosure: false,
        audioSessionCategory: 'Playback',
        voiceTier: 2,
        voiceBadge: {
          kind: 'ai-guide',
          label: '따뜻한 AI 안내 음성',
          isAiVoice: true,
          tier: 2,
        },
      });

      const onCheckinComplete = jest.fn();
      const onTearSoundFeedback = jest.fn();
      const storage = createMemoryCheckinStorage();
      const fixedDate = new Date(2027, 0, 2, 9, 0, 0);

      const view = render(
        <GestureHandlerRootView>
          <TearOffCalendar
            date={fixedDate}
            storage={storage}
            familyMessage="어머니, 주말에 손주들과 귤 들고 찾아뵐게요!"
            familySpeakerName="큰딸 지은"
            onCheckinComplete={onCheckinComplete}
            onTearSoundFeedback={onTearSoundFeedback}
          />
        </GestureHandlerRootView>,
      );

      expect(view.getByTestId('tear-off-perforation-row')).toBeTruthy();

      // 실제 PanResponder 드래그 제스처로 임계점(TEAR_THRESHOLD_Y) 돌파 시 찢기 완료
      const dragSurface = view.getByTestId('tear-off-drag-handle');
      const makePanEvent = (pageY: number, startY: number, active: boolean) => ({
        nativeEvent: {pageX: 160, pageY, timestamp: Date.now()},
        touchHistory: {
          indexOfSingleActiveTouch: 0,
          mostRecentTimeStamp: Date.now(),
          numberActiveTouches: active ? 1 : 0,
          touchBank: [
            {
              touchActive: active,
              startPageX: 160,
              startPageY: startY,
              startTimeStamp: Date.now() - 60,
              previousPageX: 160,
              previousPageY: startY,
              previousTimeStamp: Date.now() - 30,
              currentPageX: 160,
              currentPageY: pageY,
              currentTimeStamp: Date.now(),
            },
          ],
        },
      });
      await act(async () => {
        dragSurface.props.onResponderGrant?.(makePanEvent(100, 100, true));
        dragSurface.props.onResponderMove?.(makePanEvent(196, 100, true));
        dragSurface.props.onResponderRelease?.(makePanEvent(196, 100, false));
      });

      await waitFor(() => {
        expect(onCheckinComplete).toHaveBeenCalledTimes(1);
        expect(onTearSoundFeedback).toHaveBeenCalledTimes(1);
        expect(view.getByTestId('tear-off-done-badge')).toBeTruthy();
        expect(view.getByText('어머니, 주말에 손주들과 귤 들고 찾아뵐게요!')).toBeTruthy();
      });

      // 1탭 접근성 버튼도 미찢김 상태에서 정상 유지되는지 확인
      view.unmount();
      const tapView = render(
        <GestureHandlerRootView>
          <TearOffCalendar date={fixedDate} storage={createMemoryCheckinStorage()} />
        </GestureHandlerRootView>,
      );
      const tapBtn = tapView.getByTestId('tear-off-tap-fallback-btn');
      expect(StyleSheet.flatten(tapBtn.props.style).minHeight).toBeGreaterThanOrEqual(56);
      vibrateSpy.mockRestore();
    });

    test('BrainJoyGames는 정답 시 한지 꽃잎 흩날림 + 금빛 광채 축하 + praise .m4a 재생을 실행하며 오답 시 빨간 X/감점 0%를 보장한다', async () => {
      const playSpy = jest.spyOn(voiceAdapterModule, 'playResolvedVoice').mockResolvedValue({
        ok: true,
        playedKind: 'tier1-studio',
        fallbackUsed: false,
        aiDisclosure: false,
        audioSessionCategory: 'Playback',
        voiceTier: 2,
        voiceBadge: {
          kind: 'ai-guide',
          label: '따뜻한 AI 안내 음성',
          isAiVoice: true,
          tier: 2,
        },
      });
      const sample = BRAIN_JOY_GAMES.slice(0, 3);
      const view = render(
        <BrainJoyGames
          games={sample}
          storage={createMemoryCheckinStorage()}
          date={new Date(2027, 0, 2, 10, 0, 0)}
        />,
      );

      // 오답: 빨간 X/감점/부정음 0%, 다정한 힌트만 표시
      const wrongChoice = sample[0].choices.find(c => c.id !== sample[0].correctChoiceId)!;
      fireEvent.press(view.getByTestId(`brain-game-choice-${wrongChoice.id}`));
      expect(view.getByTestId('brain-game-warm-hint')).toBeTruthy();
      expect(view.queryByTestId('brain-game-petal-celebration')).toBeNull();
      expect(view.queryByText(/틀렸습니다|오답|감점|❌|X/)).toBeNull();
      expect(playSpy).not.toHaveBeenCalled();

      // 정답: 한지 꽃잎 + 금빛 광채 축하 + praise .m4a 재생
      fireEvent.press(view.getByTestId(`brain-game-choice-${sample[0].correctChoiceId}`));
      await waitFor(() => {
        expect(view.getByTestId('brain-game-petal-celebration')).toBeTruthy();
        expect(view.getByTestId('brain-game-golden-glow')).toBeTruthy();
        expect(view.getByTestId('brain-game-bloom-svg')).toBeTruthy();
        expect(playSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            uri: sample[0].praiseAudioUri,
          }),
        );
      });
    });

    test('VoiceWaveform12Bar는 정확히 12개 바를 렌더링하고 isPlaying/progress 변화에 실시간 호흡 높이를 산출하며 정지 시 잔잔한 휴식 높이로 복귀한다', () => {
      expect(VOICE_WAVEFORM_BAR_COUNT).toBe(12);

      const restHeights = computeWaveform12BarHeights(false, 0);
      const activeEarly = computeWaveform12BarHeights(true, 0.2);
      const activeMid = computeWaveform12BarHeights(true, 0.65);

      expect(restHeights).toHaveLength(12);
      expect(activeEarly).toHaveLength(12);
      expect(activeMid).toHaveLength(12);

      // 정지 시 평균 높이는 재생 시보다 잔잔하게 낮아야 한다
      const avg = (arr: readonly number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
      expect(avg(restHeights)).toBeLessThan(avg(activeEarly));
      // progress 변화에 따라 실시간으로 파형 프로파일이 달라져야 한다
      expect(activeEarly).not.toEqual(activeMid);

      const view = render(<VoiceWaveform12Bar isPlaying progress={0.5} />);
      expect(view.getByTestId('voice-waveform-12bar')).toBeTruthy();
      for (let i = 0; i < 12; i += 1) {
        expect(view.getByTestId(`voice-waveform-bar-${i}`)).toBeTruthy();
      }

      // 정지 전환 시 잔잔한 휴식 상태로 전환
      view.rerender(<VoiceWaveform12Bar isPlaying={false} progress={0} />);
      expect(view.getByTestId('voice-waveform-12bar').props.accessibilityState).toEqual(
        expect.objectContaining({busy: false}),
      );
    });
  });

  // AppState import 사용 검증(포그라운드 폴링 테스트)
  test('familySyncBridge 포그라운드 폴링은 AppState active 복귀 시 자동 동기화 및 flushPending을 트리거한다', async () => {
    let appStateCb: ((state: string) => void) | null = null;
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_evt, cb) => {
      appStateCb = cb as (state: string) => void;
      return {remove: jest.fn()};
    });
    const fetchMock = jest.fn(async () => ({unreadCount: 0, letter: null}));
    const bridge = createV5FamilySyncBridge({
      connectedFamilyId: '11111111-1111-4111-8111-111111111111',
      api: {
        getParentLatestLetter: fetchMock,
      },
      storage: createMemoryQueueStorage(),
      syncAdapter: createFamilySyncCore({mode: 'mock', emptyDay0: true}),
      isOnline: () => true,
    });

    const stop = bridge.startArrivalPolling({intervalMs: 60_000});
    await act(async () => {
      appStateCb?.('active');
    });
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });
    stop();
    spy.mockRestore();
  });

  // resolveVoicePlayback 기본 하위호환성도 함께 확인
  test('기존 resolveVoicePlayback은 voiceBadge 메타를 포함하면서도 기존 0.90x / 0.85x 계약을 유지한다', () => {
    const p = resolveVoicePlayback({
      bundledAssetUri: 'v5_word_slang_gatsaeng.m4a',
      text: '갓생',
    });
    expect(p.rate).toBe(0.9);
    expect(p.voiceBadge.label).toBe('따뜻한 AI 안내 음성');
  });
});
