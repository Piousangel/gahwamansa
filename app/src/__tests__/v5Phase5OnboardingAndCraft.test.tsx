import React from 'react';
import {AppState, StyleSheet} from 'react-native';
import {NavigationContainer} from '@react-navigation/native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import {GHDS_COLORS} from '../design-system';
import {AppRoot} from '../app/AppRoot';
import {SessionContext} from '../state/session';
import {createFakeApi} from '../features/fakeApi';
import {ChildDay0RoomSetupScreen} from '../features/child/ChildDay0RoomSetupScreen';
import {ParentLivingFrameScreen} from '../features/frame/ParentLivingFrameScreen';
import {ChildHome} from '../features/home/ChildHome';
import {ConnectScreen} from '../features/link/ConnectScreen';
import {RoleSelect, resetFirstScreenMotion} from '../features/link/RoleSelect';
import {createFamilySyncAdapter} from '../features/sync/familySyncAdapter';
import {finishFlight} from '../app/splash';
import {resetSharedFamilySyncAdapterForTest} from '../lib/syncConfig';
import type {VoiceRecorderAdapter} from '../native/voiceRecorder';
import {BrandSymbol, CAMELLIA_BRAND_MARK_SOURCE} from '../ui/assets/brandSymbol';
import * as clipboardMod from '../ui/clipboard';
import {createMemoryCheckinStorage} from '../v5/checkin/dailyCheckin';
import {BrainJoyGames} from '../v5/components/BrainJoyGames';
import {SeniorFirstVoiceGreetingBanner} from '../v5/components/SeniorFirstVoiceGreetingBanner';
import {
  TapWordCardModal,
  buildWordMemoryQuestion,
} from '../v5/components/TapWordCardModal';
import {
  TearOffCalendar,
  computeTearOffCalendarViewportLayout,
} from '../v5/components/TearOffCalendar';
import {VoicePostcardComposer} from '../v5/components/VoicePostcardComposer';
import {VoiceWaveform12Bar} from '../v5/components/VoiceWaveform12Bar';
import {findSeedWord} from '../v5/dictionary/seedWords';
import {BRAIN_JOY_GAMES} from '../v5/games/gameData';
import {ParentDailyJoyScreen} from '../v5/parent/ParentDailyJoyScreen';
import {createMemoryQueueStorage} from '../v5/reminiscence/postcardQueue';
import {REMINISCENCE_PROMPTS} from '../v5/reminiscence/prompts';
import {createV5FamilySyncBridge} from '../v5/sync/familySyncBridge';
import * as voiceAdapter from '../v5/voice/voiceAdapter';

declare const __dirname: string;
const fs: {readFileSync(p: string, e: 'utf8'): string} = require('fs');
const path: {resolve(...p: string[]): string} = require('path');

function flat(style: unknown): Record<string, any> {
  return (StyleSheet.flatten(typeof style === 'function' ? style({pressed: false}) : style) ??
    {}) as Record<string, any>;
}

function createMockRecorder(): VoiceRecorderAdapter {
  return {
    startRecording: jest.fn(async (maxMs = 60_000) => ({
      uri: 'file:///tmp/family-media-cache/p5_story.m4a',
      maxDurationMs: maxMs,
    })),
    stopRecording: jest.fn(async () => ({
      uri: 'file:///tmp/family-media-cache/p5_story.m4a',
      durationMs: 14_000,
      sizeBytes: 56_000,
      mimeType: 'audio/mp4' as const,
    })),
    cancelRecording: jest.fn(async () => {}),
    deleteLocalFile: jest.fn(async () => true),
    setPreserveDraftOnInterruption: jest.fn(),
  };
}

describe('Phase 5 Session 3: 듀얼 온보딩 · 동백 브랜드 통일 · 매일 루틴 손맛 극대화', () => {
  beforeEach(() => {
    resetFirstScreenMotion();
    finishFlight();
    jest.clearAllMocks();
  });

  afterEach(() => {
    resetSharedFamilySyncAdapterForTest(null);
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('[A-1] 어르신 무가입 6자리/초대 링크 1탭 진입 즉시 첫 가족 목소리 인사 자동/1탭 재생 (42클립 폴백 + fontScale 2.0 >= 58dp)', async () => {
    const dimSpy = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({width: 360, height: 780, scale: 2.625, fontScale: 2.0});
    const resolveSpy = jest.spyOn(voiceAdapter, 'resolveVoicePlayback');
    const tier1Badge = voiceAdapter.getVoiceBadgeMeta('tier1-studio');
    const playSpy = jest.spyOn(voiceAdapter, 'playResolvedVoice').mockResolvedValue({
      ok: true,
      playedKind: 'tier1-studio',
      voiceTier: tier1Badge.tier,
      voiceBadge: tier1Badge,
      fallbackUsed: false,
      aiDisclosure: false,
      audioSessionCategory: 'Playback',
    });

    try {
      const fixedDate = new Date(2027, 0, 2, 9, 10, 0);
      const banner = render(
        <SeniorFirstVoiceGreetingBanner
          familySpeakerName="큰딸 수진"
          autoPlayOnMount
          date={fixedDate}
        />,
      );

      expect(banner.getByTestId('senior-first-greeting-nosignup-pill')).toBeTruthy();
      expect(banner.getByText('가입 없이 바로 열렸어요')).toBeTruthy();
      const playBtn = banner.getByTestId('senior-first-greeting-play-btn');
      const btnStyle = flat(playBtn.props.style);
      expect(btnStyle.minHeight).toBeGreaterThanOrEqual(58);
      expect(btnStyle.overflow).toBe('visible');

      await waitFor(() => {
        expect(resolveSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            bundledAssetUri: 'v5_greeting_winter_morning.m4a',
            familySpeakerName: '큰딸 수진',
            preferDynamicSeniorRate: true,
          }),
        );
        expect(playSpy).toHaveBeenCalledTimes(1);
      });

      // 1탭 다시 듣기
      await act(async () => {
        fireEvent.press(playBtn);
      });
      expect(playSpy).toHaveBeenCalledTimes(2);
      banner.unmount();

      // 초대 링크 프리필 진입(ConnectScreen ConfirmView) 시 1탭 안내 + 첫 가족 목소리 인사 자동 재생
      const api = createFakeApi();
      const nav = {goBack: jest.fn(), canGoBack: () => false, dispatch: jest.fn()};
      const connect = render(
        <NavigationContainer>
          <SessionContext.Provider
            value={{
              api,
              content: undefined,
              consented: false,
              done: [],
              streak: 0,
              sync: async () => undefined,
              startToday: async () => undefined,
              applyAnswer: jest.fn(),
              applyStep: jest.fn(),
              setConsented: jest.fn(),
              syncError: null,
              clear: jest.fn(),
              resetRole: jest.fn(),
              currentRole: 'parent',
            }}>
            <ConnectScreen
              navigation={nav}
              route={{params: {prefill: {code: '123456', source: 'app_link'}}}}
            />
          </SessionContext.Provider>
        </NavigationContainer>,
      );
      await waitFor(() => {
        expect(connect.getByTestId('confirm-one-tap-link-badge')).toBeTruthy();
        expect(connect.getByTestId('confirm-first-voice-greeting')).toBeTruthy();
      });
      connect.unmount();
    } finally {
      dimSpy.mockRestore();
    }
  });

  test('[A-2] 자녀 Sign in with Apple(4.8 검정 버튼 · 동등 너비/높이) → 10초 가족 방 생성 → 6자리 초대 번호 + 카톡·문자 초대장 1탭 복사', async () => {
    const copySpy = jest.spyOn(clipboardMod, 'copyText').mockReturnValue(true);
    const api = createFakeApi();
    const app = render(<AppRoot api={api} role="child" initialChildRoute="Gate" />);

    await waitFor(() => {
      expect(app.getByTestId('child-login-apple-btn')).toBeTruthy();
    });

    const kakaoBtn = app.getByRole('button', {name: '카카오 로그인'});
    const googleBtn = app.getByRole('button', {name: 'Google로 계속하기'});
    const appleBtn = app.getByTestId('child-login-apple-btn');
    const ks = flat(kakaoBtn.props.style);
    const gs = flat(googleBtn.props.style);
    const as = flat(appleBtn.props.style);

    // Apple HIG 4.8 공식 검정 버튼 + 카카오·구글과 동등 너비/높이 유지
    expect(as.backgroundColor).toBe('#000000');
    expect(as.minHeight).toBe(ks.minHeight);
    expect(as.minHeight).toBe(gs.minHeight);
    expect(as.width).toBe(ks.width);
    expect(as.width).toBe(gs.width);

    // Apple 1탭 로그인 직후 10초 가족 방 생성 화면 진입
    await act(async () => {
      fireEvent.press(appleBtn);
    });
    await waitFor(() => {
      expect(app.getByTestId('child-day0-room-setup')).toBeTruthy();
      expect(app.getByTestId('day0-apple-quick-badge')).toBeTruthy();
    });
    app.unmount();

    // 10초 원탭 가족 방 개설 → 6자리 초대 번호 발급 + 따뜻한 초대장 1탭 복사 검증
    const freshAdapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: false,
      emptyDay0: true,
    });
    const setup = render(
      <ChildDay0RoomSetupScreen
        syncAdapter={freshAdapter}
        signedInProvider="apple"
        quickSetup
      />,
    );

    await act(async () => {
      fireEvent.press(setup.getByTestId('day0-title-엄마'));
    });
    await act(async () => {
      fireEvent.press(setup.getByTestId('day0-quick-create-room-btn'));
    });

    await waitFor(() => {
      expect(setup.getByTestId('day0-created-card')).toBeTruthy();
      expect(setup.getByTestId('day0-invite-code-display')).toBeTruthy();
      expect(setup.getByTestId('day0-invite-message-preview')).toBeTruthy();
    });

    fireEvent.press(setup.getByTestId('day0-copy-invite-btn'));
    expect(copySpy).toHaveBeenCalledWith(expect.stringContaining('https://gahwamansa.com/c#'));
    expect(setup.getByTestId('day0-share-notice')).toBeTruthy();
    setup.unmount();
  });

  test('[B-1] 홈·웰컴 좌상단 Wave B 동백 브랜드 통일 (v5-splash-mark.png · 구형 책 SVG 0건 · SplashOverlay 일치)', () => {
    const brandSrc = fs.readFileSync(
      path.resolve(__dirname, '../ui/assets/brandSymbol.tsx'),
      'utf8',
    );
    expect(brandSrc).toContain('v5-splash-mark.png');
    expect(brandSrc).not.toContain('react-native-svg');
    expect(GHDS_COLORS.hanji.bgPrimary).toBe('#F5EFE6');

    const onLoad = jest.fn();
    const sym = render(<BrandSymbol size={46} onLoad={onLoad} />);
    const symImg = sym.getByTestId('brand-symbol', {includeHiddenElements: true});
    expect(symImg.props.source).toBe(CAMELLIA_BRAND_MARK_SOURCE);
    fireEvent(symImg, 'load');
    expect(onLoad).toHaveBeenCalledTimes(1);
    sym.unmount();

    // RoleSelect · ParentLivingFrameScreen · ChildHome · ParentDailyJoyScreen 좌상단 통일 확인
    const roleView = render(<RoleSelect onChoose={jest.fn()} />);
    expect(roleView.getByTestId('brand-symbol', {includeHiddenElements: true}).props.source).toBe(
      CAMELLIA_BRAND_MARK_SOURCE,
    );
    roleView.unmount();

    const parentHome = render(<ParentLivingFrameScreen justConnected />);
    expect(parentHome.getByTestId('brand-symbol', {includeHiddenElements: true}).props.source).toBe(
      CAMELLIA_BRAND_MARK_SOURCE,
    );
    expect(parentHome.getByTestId('living-frame-first-voice-greeting')).toBeTruthy();
    parentHome.unmount();

    const childHome = render(<ChildHome />);
    expect(childHome.getByTestId('brand-symbol', {includeHiddenElements: true}).props.source).toBe(
      CAMELLIA_BRAND_MARK_SOURCE,
    );
    childHome.unmount();

    const joyHome = render(
      <GestureHandlerRootView>
        <ParentDailyJoyScreen />
      </GestureHandlerRootView>,
    );
    expect(joyHome.getByTestId('brand-symbol', {includeHiddenElements: true}).props.source).toBe(
      CAMELLIA_BRAND_MARK_SOURCE,
    );
    joyHome.unmount();
  });

  test('[B-2] 물리 한지 일력(TearOffCalendar) 360dp 소형 기기 & fontScale 2.0 하단 CTA 뷰포트 0px 잘림·제스처바 무충돌', () => {
    for (const cfg of [
      {viewportWidth: 360, viewportHeight: 780, fontScale: 1.0, insetTop: 24, insetBottom: 24},
      {viewportWidth: 360, viewportHeight: 640, fontScale: 1.0, insetTop: 0, insetBottom: 16},
      {viewportWidth: 360, viewportHeight: 780, fontScale: 2.0, insetTop: 24, insetBottom: 24},
    ]) {
      const budget = computeTearOffCalendarViewportLayout(cfg);
      expect(budget.gestureCollisionPx).toBe(0);
      expect(budget.fitsSingleViewport).toBe(true);
      expect(budget.ctaMinHeight).toBeGreaterThanOrEqual(58);
    }

    const dimSpy = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({width: 360, height: 780, scale: 2.625, fontScale: 2.0});
    try {
      const view = render(
        <GestureHandlerRootView>
          <TearOffCalendar
            date={new Date(2027, 0, 2, 9, 0, 0)}
            storage={createMemoryCheckinStorage()}
          />
        </GestureHandlerRootView>,
      );

      expect(view.getByTestId('tear-off-cta-viewport-area')).toBeTruthy();
      const dayStyle = flat(view.getByTestId('tear-off-day-number').props.style);
      expect(dayStyle.lineHeight).toBeUndefined();

      const ctaStyle = flat(view.getByTestId('tear-off-tap-fallback-btn').props.style);
      expect(ctaStyle.minHeight).toBeGreaterThanOrEqual(58);
      expect(ctaStyle.overflow).toBe('visible');
      expect(ctaStyle.width).toBe('100%');
      view.unmount();
    } finally {
      dimSpy.mockRestore();
    }
  });

  test('[C-1] 단어 톡 3단계(낭독 → 풀이 → 추억질문) 인디케이터 + 0.88x voiceAdapter + 오늘의 추억 한마디 자연 연결', async () => {
    const dynSpy = jest.spyOn(voiceAdapter, 'resolveDynamicSeniorVoice');
    const tier1Badge = voiceAdapter.getVoiceBadgeMeta('tier1-studio');
    jest.spyOn(voiceAdapter, 'playResolvedVoice').mockResolvedValue({
      ok: true,
      playedKind: 'tier1-studio',
      voiceTier: tier1Badge.tier,
      voiceBadge: tier1Badge,
      fallbackUsed: false,
      aiDisclosure: false,
      audioSessionCategory: 'Playback',
    });

    const horongbul = findSeedWord('호롱불')!;
    const expectedQ = buildWordMemoryQuestion(horongbul);
    expect(expectedQ).toContain('호롱불');

    const onOpenMemoryPostcard = jest.fn();
    const modal = render(
      <TapWordCardModal
        visible
        wordEntry={horongbul}
        onOpenMemoryPostcard={onOpenMemoryPostcard}
        onClose={jest.fn()}
      />,
    );

    expect(modal.getByTestId('tap-word-step-indicator')).toBeTruthy();
    expect(modal.getByTestId('tap-word-indicator-pronunciation')).toBeTruthy();
    expect(modal.getByTestId('tap-word-indicator-meaning')).toBeTruthy();
    expect(modal.getByTestId('tap-word-indicator-example')).toBeTruthy();
    expect(modal.getByTestId('tap-word-memory-question-text').props.children).toBe(expectedQ);

    // 2단계(풀이) 및 3단계(추억질문) 탭 시 0.88x 어르신 속도 voiceAdapter 연동
    await act(async () => {
      fireEvent.press(modal.getByTestId('tap-word-indicator-meaning'));
    });
    expect(dynSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining(horongbul.easyMeaning),
      }),
    );

    await act(async () => {
      fireEvent.press(modal.getByTestId('tap-word-indicator-example'));
    });
    expect(dynSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expectedQ,
      }),
    );

    const openMemoryBtn = modal.getByTestId('tap-word-open-memory-postcard-btn');
    expect(flat(openMemoryBtn.props.style).minHeight).toBeGreaterThanOrEqual(56);
    fireEvent.press(openMemoryBtn);
    expect(onOpenMemoryPostcard).toHaveBeenCalledWith(horongbul, expectedQ);
    modal.unmount();

    // ParentDailyJoyScreen 통합: 단어 카드 → 오늘의 추억 한마디 남기기 → VoicePostcardComposer 질문 자동 연결
    const joy = render(
      <GestureHandlerRootView>
        <ParentDailyJoyScreen />
      </GestureHandlerRootView>,
    );
    fireEvent.press(joy.getByTestId('daily-joy-word-slang-gatsaeng'));
    await waitFor(() => {
      expect(joy.getByTestId('tap-word-open-memory-postcard-btn')).toBeTruthy();
    });
    fireEvent.press(joy.getByTestId('tap-word-open-memory-postcard-btn'));
    await waitFor(() => {
      expect(joy.getByText("'갓생' 추억 이야기")).toBeTruthy();
    });
    joy.unmount();
  });

  test('[C-2] 민요/속담 두뇌놀이(BrainJoyGames): 빨간 X·오답 경고 0% + 조금만 더 생각해 볼까요? 힌트 + 꽃잎 축하 & 42클립 praise_* 자동 재생', async () => {
    const resolveSpy = jest.spyOn(voiceAdapter, 'resolveVoicePlayback');
    const tier1Badge = voiceAdapter.getVoiceBadgeMeta('tier1-studio');
    const playSpy = jest.spyOn(voiceAdapter, 'playResolvedVoice').mockResolvedValue({
      ok: true,
      playedKind: 'tier1-studio',
      voiceTier: tier1Badge.tier,
      voiceBadge: tier1Badge,
      fallbackUsed: false,
      aiDisclosure: false,
      audioSessionCategory: 'Playback',
    });

    const view = render(
      <BrainJoyGames
        games={BRAIN_JOY_GAMES.slice(0, 3)}
        storage={createMemoryCheckinStorage()}
        date={new Date(2027, 0, 2, 10, 0, 0)}
      />,
    );

    const first = BRAIN_JOY_GAMES[0];
    const wrong = first.choices.find(c => c.id !== first.correctChoiceId)!;
    fireEvent.press(view.getByTestId(`brain-game-choice-${wrong.id}`));

    expect(view.getByTestId('brain-game-warm-hint-title').props.children).toBe(
      '조금만 더 생각해 볼까요?',
    );
    expect(view.queryByText(/틀렸습니다|오답|감점|❌/)).toBeNull();
    const hintVoiceBtn = view.getByTestId('brain-game-hint-voice-btn');
    expect(flat(hintVoiceBtn.props.style).minHeight).toBeGreaterThanOrEqual(56);
    fireEvent.press(hintVoiceBtn);
    expect(playSpy).toHaveBeenCalled();

    // 정답 선택 시 꽃잎 축하 + 42클립 praise_* 자동 재생 + 다시 듣기 버튼
    fireEvent.press(view.getByTestId(`brain-game-choice-${first.correctChoiceId}`));
    await waitFor(() => {
      expect(view.getByTestId('brain-game-petal-celebration')).toBeTruthy();
      expect(view.getByTestId('brain-game-golden-glow')).toBeTruthy();
      expect(view.getByTestId('brain-game-bloom-svg')).toBeTruthy();
      expect(resolveSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          bundledAssetUri: 'v5_praise_minyo_arirang.m4a',
        }),
      );
    });

    const replayBtn = view.getByTestId('brain-game-replay-praise-btn');
    expect(flat(replayBtn.props.style).minHeight).toBeGreaterThanOrEqual(56);
    view.unmount();
  });

  test('[C-3] 60초 목소리 엽서(VoiceWaveform12Bar): 녹음/재생 12바 파형 + 60초 카운트다운/진행률 + familySyncBridge 오프라인 큐 전송 피드백', async () => {
    jest.useFakeTimers();
    let appStateListener: ((next: string) => void) | null = null;
    const addEventSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_evt, cb) => {
      appStateListener = cb as (next: string) => void;
      return {remove: jest.fn()};
    });

    // VoiceWaveform12Bar recording mode label 검증
    const wf = render(<VoiceWaveform12Bar isPlaying mode="recording" progress={0.5} />);
    expect(wf.getByTestId('voice-waveform-12bar').props.accessibilityLabel).toBe(
      '목소리를 녹음하는 12바 파형',
    );
    wf.unmount();

    let isOnline = false;
    const storage = createMemoryQueueStorage();
    const uploadFamilyMedia = jest.fn(async () => ({path: 'family/p5/voice.m4a'}));
    const saveParentVoiceReply = jest.fn(async () => ({
      ok: true as const,
      replyId: 'reply-p5-1',
      sessionDate: '2027-01-02',
    }));
    const bridge = createV5FamilySyncBridge({
      connectedFamilyId: 'family-p5-live',
      storage,
      isOnline: () => isOnline,
      api: {
        uploadFamilyMedia,
        saveParentVoiceReply,
      },
    });

    const recorder = createMockRecorder();
    const view = render(
      <VoicePostcardComposer
        prompt={REMINISCENCE_PROMPTS[0]}
        queueStorage={storage}
        recorder={recorder}
        syncBridge={bridge}
      />,
    );

    // 녹음 시작 → 52초 경과 시 카운트다운(남은 시간 8초) + 진행률 바 + 마무리 안내 확인
    await act(async () => {
      fireEvent.press(view.getByTestId('postcard-mic-btn'));
    });
    expect(view.getByTestId('voice-waveform-12bar').props.accessibilityLabel).toBe(
      '목소리를 녹음하는 12바 파형',
    );
    act(() => {
      jest.advanceTimersByTime(52_000);
    });
    expect(view.getByTestId('postcard-remaining-text').props.children).toBe('남은 시간 8초');
    expect(view.getByTestId('postcard-progress-bar').props.accessibilityValue.now).toBe(52);
    expect(view.getByTestId('postcard-ending-soon-note')).toBeTruthy();

    // 녹음 멈추기 → 오프라인 전송 → familySyncBridge 오프라인 큐 보관 피드백
    await act(async () => {
      fireEvent.press(view.getByTestId('postcard-mic-btn'));
    });
    await act(async () => {
      fireEvent.press(view.getByTestId('postcard-send-btn'));
    });

    expect(view.getByTestId('postcard-queued-offline-banner')).toBeTruthy();
    expect(view.getByTestId('postcard-sync-status-pill')).toBeTruthy();
    expect(bridge.getConnectionState().pendingUploadCount).toBe(1);

    // 온라인 복귀 + active 이벤트 → 자동 flushPending → 실시간 전송 완료 배너 전환
    isOnline = true;
    await act(async () => {
      appStateListener?.('active');
    });
    await waitFor(() => {
      expect(view.getByTestId('postcard-sent-banner')).toBeTruthy();
      expect(view.getByTestId('postcard-sync-status-pill')).toBeTruthy();
    });
    expect(uploadFamilyMedia).toHaveBeenCalledTimes(1);
    expect(saveParentVoiceReply).toHaveBeenCalledTimes(1);

    view.unmount();
    addEventSpy.mockRestore();
  });
});
