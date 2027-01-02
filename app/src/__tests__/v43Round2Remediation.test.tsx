import React from 'react';
import {Dimensions, Linking, StyleSheet} from 'react-native';
import {NavigationContainer} from '@react-navigation/native';
import {act, fireEvent, render, waitFor, within} from '@testing-library/react-native';
import {AppRoot} from '../app/AppRoot';
import {ParentStack} from '../app/ParentStack';
import {SessionContext, type Session} from '../app/session';
import {FOUR_SEASON_FAMILY_LETTERS} from '../data/fourSeasonFamilySeed';
import {createFakeApi} from '../features/fakeApi';
import {HybridCapsule} from '../ui/hybrid/HybridPrimitives';
import {ParentLivingFrameScreen} from '../features/frame/ParentLivingFrameScreen';
import {SafeVoiceReplyScreen} from '../features/frame/SafeVoiceReplyScreen';
import {StandByDeskFrameView} from '../features/frame/StandByDeskFrameView';
import {ChildAlbumScreen} from '../features/home/ChildAlbumScreen';
import {ChildHome} from '../features/home/ChildHome';
import {ChildPrintStoreScreen} from '../features/home/ChildPrintStoreScreen';
import {FamilySeasonalCalendarSection} from '../features/home/FamilySeasonalCalendarSection';
import {SundayInterviewScreen} from '../features/interview/SundayInterviewScreen';
import {ConnectScreen} from '../features/link/ConnectScreen';
import {resetFirstScreenMotion} from '../features/link/RoleSelect';
import {createFamilySyncAdapter} from '../features/sync/familySyncAdapter';
import {setFeature} from '../lib/features';
import {createPrefs, setPrefsForTest} from '../lib/prefs';
import {resetSharedFamilySyncAdapterForTest} from '../lib/syncConfig';
import {setPhotoPickerForTest} from '../native/photoPicker';
import {setVoiceRecorderForTest, VoiceRecorderError} from '../native/voiceRecorder';
import {computeLivingFrameLayoutBudget} from '../shared/familyTruthSelectors';
import {createDefaultMonthlyMagazine} from '../shared/magazineLayoutCore';
import * as stageAMedia from '../shared/stageAMedia';
import {FamilyPushRow} from '../features/child/FamilyPushRow';
import {ToastProvider} from '../ui/Toast';
import * as useNotifyPermMod from '../features/child/useNotifyPermission';

function flat(style: unknown): Record<string, any> {
  return (StyleSheet.flatten(typeof style === 'function' ? style({pressed: false}) : style) ??
    {}) as Record<string, any>;
}

function extractText(node: {props?: {children?: unknown}}): string {
  const raw = node.props?.children;
  if (typeof raw === 'string' || typeof raw === 'number') {
    return String(raw).replace(/\u2060/g, '');
  }
  if (Array.isArray(raw)) {
    return raw
      .map(item => (typeof item === 'string' || typeof item === 'number' ? String(item) : ''))
      .join('')
      .replace(/\u2060/g, '');
  }
  return '';
}

function mockDims(width: number, height: number, fontScale: number) {
  return jest.spyOn(Dimensions, 'get').mockReturnValue({
    width,
    height,
    scale: 2.625,
    fontScale,
  });
}

function makeMemoryStore() {
  const map = new Map<string, string>();
  return {
    getItem: async (k: string) => map.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: async (k: string) => {
      map.delete(k);
    },
  };
}

function makeSession(api = createFakeApi()): Session {
  return {
    api,
    content: undefined,
    consented: false,
    done: [],
    streak: 0,
    sync: async () => undefined,
    startToday: async () => undefined,
    syncError: null,
    applyStep: jest.fn(),
    applyAnswer: jest.fn(),
    setConsented: jest.fn(),
    clear: jest.fn(),
    resetRole: jest.fn(),
    currentRole: 'parent',
    switchRole: jest.fn(),
  };
}

describe('가화만사성 v4.3 Round 2 — 독립 1P 리뷰 5C / 3H / 3M 실컴포넌트·실라우트 Fail-Before-Fix 통합 TDD', () => {
  beforeEach(() => {
    resetFirstScreenMotion();
    setFeature('voicePhotoLetters', false);
  });

  afterEach(() => {
    resetSharedFamilySyncAdapterForTest(null);
    setPrefsForTest(null);
    setVoiceRecorderForTest(null);
    setPhotoPickerForTest(null);
    setFeature('voicePhotoLetters', false);
    jest.restoreAllMocks();
  });

  test('[C-1] 360×740 @ 2.0x (insets 24/24): 실제 스타일 토큰과 1:1 일치하는 수직 예산 · 1줄 헤더 · 1줄 메타 · 1줄 오디오 상태 · 52dp 컴팩트 CTA · heroHeight 동적 축소 <= 271dp', () => {
    const budget740 = computeLivingFrameLayoutBudget({
      viewportWidth: 360,
      viewportHeight: 740,
      fontScale: 2.0,
      insetTop: 24,
      insetBottom: 24,
      heartSent: false,
      playing: false,
    });
    expect(budget740.usableViewportHeight).toBe(716);
    expect(budget740.headerHeight).toBeLessThanOrEqual(46);
    expect(budget740.captionBlockHeight).toBeLessThanOrEqual(112);
    expect(budget740.audioBarHeight).toBeLessThanOrEqual(108);
    expect(budget740.actionsHeight).toBeLessThanOrEqual(120);
    expect(budget740.heroHeight).toBeLessThanOrEqual(263);
    expect(budget740.estimatedFirstFoldHeight).toBeLessThanOrEqual(716);
    expect(budget740.gestureCollisionPx).toBe(0);

    // 실제 ParentLivingFrameScreen 마운트 시 스타일 토큰이 C-1 규격을 준수함을 실측 검증
    mockDims(360, 740, 2.0);
    const view = render(
      <ParentLivingFrameScreen
        entries={FOUR_SEASON_FAMILY_LETTERS}
        onOpenStandBy={jest.fn()}
        onOpenVoiceReply={jest.fn()}
      />,
    );
    try {
      // 1) 1줄 헤더 b2FolioCompact: maxFontSizeMultiplier <= 1.2, numberOfLines === 1
      const folioBar = view.getByTestId('living-frame-folio-bar');
      const folioTitle = within(folioBar).getByText('가화만사성');
      expect(folioTitle.props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.2);
      expect(folioTitle.props.numberOfLines).toBe(1);

      // 2) V4PhotoMetaNavRow 2.0x 단줄 메타: maxFontSizeMultiplier <= 1.25, numberOfLines === 1
      const senderDate = view.getByTestId('living-frame-sender-date');
      expect(senderDate.props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.25);
      expect(senderDate.props.numberOfLines).toBe(1);

      // 3) V4AudioPlayerBar 2.0x: statusLabel 강제 '\n' 제거(1줄) + maxFontSizeMultiplier <= 1.35
      const audioStatus = view.getByTestId('audio-player-status');
      expect(extractText(audioStatus)).not.toContain('\n');
      expect(audioStatus.props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.35);
      expect(audioStatus.props.numberOfLines).toBe(1);

      // 4) 하단 2버튼(P2-1): maxFontSizeMultiplier <= 1.4, minHeight === 56 (1.5x 대비 시인성 유지 + 360x740 0px 충돌)
      const heartBtn = view.getByTestId('living-frame-heart-btn');
      const heartLabel = within(heartBtn).getByText('마음 전하기');
      expect(heartLabel.props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.4);
      expect(flat(heartBtn.props.style).minHeight).toBe(56);
    } finally {
      view.unmount();
    }
  });

  test('[C-2] ParentStack 실라우트 마운트 + emptyDay0 어댑터: LivingFrame과 StandByFrame 모두 데모 폴백 0건, 빈 가족 대기 UI 렌더링', async () => {
    const emptyAdapter = createFamilySyncAdapter({modeOverride: 'mock', emptyDay0: true});
    resetSharedFamilySyncAdapterForTest(emptyAdapter);

    const livingStack = render(
      <SessionContext.Provider value={makeSession()}>
        <NavigationContainer>
          <ParentStack initialRouteName="LivingFrame" />
        </NavigationContainer>
      </SessionContext.Provider>,
    );
    try {
      await waitFor(() => expect(livingStack.getByTestId('living-frame-day0-empty')).toBeTruthy());
      expect(livingStack.queryByText(/서촌 돌담길|박영자/)).toBeNull();
    } finally {
      livingStack.unmount();
    }

    const standbyStack = render(
      <SessionContext.Provider value={makeSession()}>
        <NavigationContainer>
          <ParentStack initialRouteName="StandByFrame" />
        </NavigationContainer>
      </SessionContext.Provider>,
    );
    try {
      await waitFor(() => expect(standbyStack.getByTestId('standby-day0-empty')).toBeTruthy());
      expect(standbyStack.queryByText(/서촌 돌담길|박영자/)).toBeNull();
    } finally {
      standbyStack.unmount();
    }
  });

  test('[C-3] AppRoot 신규 콜드부트 emptyDay0 격리 + 둘러보기 체험 명시 진입 + demo_tour에서 내 가족 방 만들기(FamilyRoomSetup) 상시 진입', async () => {
    resetSharedFamilySyncAdapterForTest(null);
    const view = render(<AppRoot api={createFakeApi()} />);
    try {
      // 1) 신규 콜드부트 -> 자녀 화면 열기 시 Day 0 빈 가족(데모 시드 미주입) & 새 가족 방 만들기 바로 도달
      await act(async () => {
        fireEvent.press(view.getByTestId('onboarding-start-child'));
      });
      await waitFor(() => expect(view.getByTestId('child-home-day0-empty')).toBeTruthy());
      expect(view.queryByText(/서촌 돌담길|서준이 많이 컸구나/)).toBeNull();

      // 2) 새 가족 방 만들기 라우트 진입 확인
      await act(async () => {
        fireEvent.press(view.getByTestId('child-home-open-room-setup'));
      });
      await waitFor(() => expect(view.getByTestId('child-day0-room-setup')).toBeTruthy());

      // 3) 둘러보기 체험 전환 후에도 demo_tour 배너에서 내 가족 방 만들기로 상시 재진입 가능
      await act(async () => {
        fireEvent.press(view.getByTestId('day0-enter-demo-tour-btn'));
      });
      await waitFor(() => expect(view.getByTestId('child-home-demo-create-room-btn')).toBeTruthy());
      await act(async () => {
        fireEvent.press(view.getByTestId('child-home-demo-create-room-btn'));
      });
      await waitFor(() => expect(view.getByTestId('child-day0-room-setup')).toBeTruthy());
    } finally {
      view.unmount();
    }
  });

  test('[C-4] ConnectScreen 실컴포넌트에 validateInviteCodeForJoin 배선: 만료 1탭 재발급 · 중복 합류 1탭 LivingFrame 복귀 · 오입력 1탭 재입력', async () => {
    let nowMs = Date.parse('2027-01-02T09:00:00+09:00');
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      emptyDay0: true,
      now: () => nowMs,
    });
    const profile = await adapter.createFamilyRoom!({
      elderName: '김순자',
      elderTitle: '어머니',
      shippingAddress: '서울시 종로구 효자로 12길 34',
    });
    resetSharedFamilySyncAdapterForTest(adapter);

    const testPrefs = createPrefs(makeMemoryStore());
    setPrefsForTest(testPrefs);

    const dispatch = jest.fn();
    const navigation = {
      goBack: jest.fn(),
      canGoBack: () => true,
      dispatch,
    };

    // 1) 만료된 초대 코드 붙여넣기 -> 1탭 재발급 버튼 노출 및 실제 새 코드 발급
    nowMs = profile.inviteExpiresAtMs + 60_000;
    const nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => nowMs);
    const expiredView = render(
      <NavigationContainer>
        <SessionContext.Provider value={makeSession()}>
          <ConnectScreen navigation={navigation} route={{}} />
        </SessionContext.Provider>
      </NavigationContainer>,
    );
    try {
      fireEvent.press(expiredView.getByTestId('connect-paste-toggle'));
      fireEvent.changeText(expiredView.getByTestId('connect-paste-input'), profile.inviteCode);
      expect(expiredView.getByTestId('connect-v43-guard-card')).toBeTruthy();
      expect(expiredView.getByTestId('connect-recovery-reissue-code')).toBeTruthy();

      fireEvent.press(expiredView.getByTestId('connect-recovery-reissue-code'));
      expect(expiredView.getByTestId('connect-reissued-code-notice')).toBeTruthy();
      expect(adapter.getSnapshot().familyProfile?.inviteCode).not.toBe(profile.inviteCode);
    } finally {
      expiredView.unmount();
      nowSpy.mockRestore();
    }

    // 2) 이미 합류한 가족 중복 입력 -> 1탭 LivingFrame 복귀
    const freshCode = adapter.getSnapshot().familyProfile!.inviteCode;
    await testPrefs.setParentPairedFamilyId(freshCode);
    const dupView = render(
      <NavigationContainer>
        <SessionContext.Provider value={makeSession()}>
          <ConnectScreen navigation={navigation} route={{}} />
        </SessionContext.Provider>
      </NavigationContainer>,
    );
    try {
      await waitFor(() => expect(dupView.getByTestId('connect-paste-toggle')).toBeTruthy());
      fireEvent.press(dupView.getByTestId('connect-paste-toggle'));
      fireEvent.changeText(dupView.getByTestId('connect-paste-input'), freshCode);
      await waitFor(() => expect(dupView.getByTestId('connect-recovery-open-frame')).toBeTruthy());
      fireEvent.press(dupView.getByTestId('connect-recovery-open-frame'));
      expect(dispatch).toHaveBeenCalled();

      // 3) 오입력(잘못된 6자리 번호) -> 1탭 재입력 UI 노출 및 초기화
      fireEvent.changeText(dupView.getByTestId('connect-paste-input'), '999999');
      await waitFor(() => expect(dupView.getByTestId('connect-recovery-retry')).toBeTruthy());
      fireEvent.press(dupView.getByTestId('connect-recovery-retry'));
      expect(dupView.queryByTestId('connect-v43-guard-card')).toBeNull();
    } finally {
      dupView.unmount();
    }
  });

  test('[C-5] G-E06 권한 거부 실런타임 배선: 마이크(SafeVoiceReply·SundayInterview) · 갤러리(ChildHome) · 알림(FamilyPushRow) 거부 시 ElderPermissionGuideCard 노출 + Linking.openSettings 호출', async () => {
    setFeature('voicePhotoLetters', true);
    const openSettingsSpy = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);

    setVoiceRecorderForTest({
      startRecording: jest.fn(async () => {
        throw new VoiceRecorderError('permission_denied', 'Microphone permission denied');
      }),
      stopRecording: jest.fn(async () => ({
        uri: 'file:///none.m4a',
        durationMs: 0,
        sizeBytes: 0,
        mimeType: 'audio/mp4' as const,
      })),
      cancelRecording: jest.fn(async () => {}),
      deleteLocalFile: jest.fn(async () => true),
    });

    setPhotoPickerForTest({
      pickPhoto: jest.fn(async () => {
        const err = new Error('Gallery permission denied') as Error & {code?: string};
        err.code = 'E_PERMISSION_DENIED';
        throw err;
      }),
      deleteLocalFile: jest.fn(async () => true),
    });

    // 1) SafeVoiceReplyScreen 마이크 권한 거부 -> 카드 노출 -> 설정 열기
    const voiceView = render(<SafeVoiceReplyScreen />);
    try {
      await act(async () => {
        fireEvent.press(voiceView.getByTestId('voice-reply-start-btn'));
      });
      const micCard = voiceView.getByTestId('permission-guide-microphone');
      expect(micCard).toBeTruthy();
      await act(async () => {
        fireEvent.press(within(micCard).getByTestId('permission-guide-open-settings'));
      });
      expect(openSettingsSpy).toHaveBeenCalled();
    } finally {
      voiceView.unmount();
    }

    // 2) SundayInterviewScreen 마이크 권한 거부 -> 카드 노출
    const sundayView = render(<SundayInterviewScreen initialWeek={1} />);
    try {
      await act(async () => {
        fireEvent.press(sundayView.getByTestId('sunday-start-record'));
      });
      expect(sundayView.getByTestId('permission-guide-microphone')).toBeTruthy();
    } finally {
      sundayView.unmount();
    }

    // 3) ChildHome 갤러리 권한 거부 -> 카드 노출
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const homeView = render(<ChildHome syncAdapter={adapter} />);
    try {
      await act(async () => {
        fireEvent.press(homeView.getByTestId('child-home-pick-photo-btn'));
      });
      expect(homeView.getByTestId('permission-guide-gallery')).toBeTruthy();
    } finally {
      homeView.unmount();
    }

    // 4) FamilyPushRow 알림 권한 거부 -> ElderPermissionGuideCard(notifications) 노출
    jest.spyOn(useNotifyPermMod, 'useNotifyPermission').mockReturnValue({
      state: 'denied',
      denied: true,
      consented: false,
      open: jest.fn(),
    });
    const api = createFakeApi();
    jest.spyOn(api, 'myPushSettings').mockResolvedValue({enabled: true});
    const pushView = render(
      <ToastProvider>
        <FamilyPushRow api={api} />
      </ToastProvider>,
    );
    try {
      await waitFor(() => expect(pushView.getByTestId('permission-guide-notifications')).toBeTruthy());
    } finally {
      pushView.unmount();
    }
  });

  test('[H-1] 단일 진실 소스(앨범↔계절 달력 충돌 0) · 겨울호 가을 은행나무 0건 · 동적 KST 연월 호수 · Day 0 데모 목업/썸네일 누수 0건', () => {
    // 1) magazineLayoutCore 기본 시드 겨울 12월에 가을 은행나무/늦가을 0건 + 동적 호수(하드코딩 '2026년 12월호' 아님)
    const defaultDoc = createDefaultMonthlyMagazine();
    expect(defaultDoc.issueLabel).toMatch(/^\d{4}년 \d{1,2}월호$/);
    expect(defaultDoc.issueLabel).not.toBe('2026년 12월호');
    const allCaptions = defaultDoc.pages
      .flatMap(p => (p.kind === 'photo_page' ? p.slots.map(s => `${s.caption} ${s.photoAlt}`) : []))
      .join(' ');
    expect(allCaptions).not.toMatch(/늦가을|은행나무/);

    // 2) ChildAlbumScreen 계절 달력 탭: 헤더 쪽수와 달력 큐레이션 쪽수 일치(동일 화면 14쪽 vs 9쪽 충돌 0)
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const albumCal = render(<ChildAlbumScreen syncAdapter={adapter} initialSegment="calendar" />);
    try {
      const headerPages = extractText(albumCal.getByTestId('child-album-booklet-pages-truth'));
      const calPages = extractText(albumCal.getByTestId('seasonal-calendar-curated-count'));
      expect(headerPages).toBe(calPages);
    } finally {
      albumCal.unmount();
    }

    // 3) Day 0 빈 가족: ChildHome 최근 사진/기본 메모 & ChildPrintStore 책자 목업에 데모 가족 문구 0건
    const emptyAdapter = createFamilySyncAdapter({modeOverride: 'mock', emptyDay0: true});
    const emptyHome = render(<ChildHome syncAdapter={emptyAdapter} />);
    try {
      expect(emptyHome.getByTestId('child-home-day0-photo-empty')).toBeTruthy();
      expect(emptyHome.queryByText(/서촌 · 오후|오늘 · 귤|서촌 돌담길/)).toBeNull();
    } finally {
      emptyHome.unmount();
    }

    const emptyPrint = render(<ChildPrintStoreScreen syncAdapter={emptyAdapter} />);
    try {
      expect(emptyPrint.getByTestId('print-day0-empty-mockup')).toBeTruthy();
      expect(emptyPrint.queryByText(/서촌 · 막내 지은|겨울 귤 까먹으며|2026년 12월호/)).toBeNull();
    } finally {
      emptyPrint.unmount();
    }

    // 4) FamilySeasonalCalendarSection 겨울 폴백에 ginkgoPark 미배정
    const cal = render(
      <FamilySeasonalCalendarSection
        syncAdapter={adapter}
        referenceNowMs={Date.UTC(2027, 0, 1, 3, 0, 0)}
      />,
    );
    try {
      expect(cal.getByTestId('seasonal-calendar-slot-1-photo')).toBeTruthy();
    } finally {
      cal.unmount();
    }
  });

  test('[H-2] SundayInterviewScreen 질문 자동 음성 낭독(idle 마운트/week 전환) + ChildAlbumScreen 일요 구술 도착함 상시 진입', async () => {
    const playSpy = jest.spyOn(stageAMedia, 'playStageAVoice').mockResolvedValue('fallback');
    const stopSpy = jest.spyOn(stageAMedia, 'stopStageAVoice').mockResolvedValue(undefined);

    const sunday = render(<SundayInterviewScreen initialWeek={1} initialRecordState="idle" />);
    try {
      await waitFor(() => expect(playSpy).toHaveBeenCalledTimes(1));
      expect(sunday.getByText('질문 낭독 멈추기')).toBeTruthy();

      // 다음 질문 전환 시 자동 음성 낭독 재실행
      await act(async () => {
        fireEvent.press(sunday.getByTestId('sunday-next-week'));
      });
      await waitFor(() => expect(playSpy).toHaveBeenCalledTimes(2));

      // 녹음 시작 시 질문 낭독 즉시 정지
      await act(async () => {
        fireEvent.press(sunday.getByTestId('sunday-start-record'));
      });
      expect(stopSpy).toHaveBeenCalled();
    } finally {
      sunday.unmount();
    }

    // 모든 구술 검수 완료 후에도 ChildAlbumScreen에서 일요 구술 도착함 상시 진입 가능
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const onOpenInbox = jest.fn();
    const album = render(
      <ChildAlbumScreen syncAdapter={adapter} onOpenSundayInbox={onOpenInbox} />,
    );
    try {
      fireEvent.press(album.getByTestId('child-album-open-sunday-inbox'));
      expect(onOpenInbox).toHaveBeenCalledTimes(1);
    } finally {
      album.unmount();
    }
  });

  test('[H-3] ChildPrintStoreScreen 최소 6장/권장 18장/최대 24장 관계 명확 표기 + 연간 문집 CTA 투명 사전예약 & 배송지 인라인 검증', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const print = render(<ChildPrintStoreScreen syncAdapter={adapter} />);
    try {
      const tierGuide = extractText(print.getByTestId('print-photo-tier-guide'));
      expect(tierGuide).toContain('최소 6장');
      expect(tierGuide).toContain('권장 18장');
      expect(tierGuide).toContain('최대 24장');

      // 연간 문집 CTA: "안전결제" 제거 & 사전예약 표기 + 배송지 미입력 인라인 검증
      expect(print.queryByText(/안전결제로 신청하기/)).toBeNull();
      fireEvent.press(print.getByTestId('print-book-cta'));
      expect(print.getByTestId('print-book-validation-error')).toBeTruthy();

      // 배송지 입력 후 사전예약 확인
      fireEvent.changeText(
        print.getByTestId('print-shipping-address-input'),
        '서울시 종로구 효자로 12길 34',
      );
      fireEvent.press(print.getByTestId('print-book-cta'));
      expect(print.getByTestId('print-book-preorder-confirm')).toBeTruthy();
    } finally {
      print.unmount();
    }
  });

  test('[M-1 & M-2 & M-3] M-1(isLinked 2초 길게 누르기 보호) · M-2(StandBy 첫 화면 듣기/다음 사진 + 주간 디밍 예약 배지) · M-3(간편 답장 동적 familyId)', async () => {
    // M-1: isLinked=true(demo_tour여도) 2단계 길게 누르기(2000ms) 보호 작동
    const onResetRole = jest.fn();
    const living = render(
      <ParentLivingFrameScreen isLinked onResetRole={onResetRole} />,
    );
    try {
      fireEvent.press(living.getByTestId('living-frame-more-btn'));
      const resetCapsule = living
        .UNSAFE_getAllByType(HybridCapsule)
        .find(node => node.props.testID === 'living-frame-reset-role-btn');
      expect(resetCapsule?.props.delayLongPress).toBe(2000);
      const resetBtn = living.getByTestId('living-frame-reset-role-btn');
      fireEvent.press(resetBtn);
      expect(onResetRole).not.toHaveBeenCalled();
      expect(living.getByTestId('parent-more-role-guard-hint')).toBeTruthy();
      fireEvent(resetBtn, 'longPress');
      fireEvent.press(living.getByTestId('parent-more-confirm-reset-role'));
      expect(onResetRole).toHaveBeenCalledTimes(1);
    } finally {
      living.unmount();
    }

    // M-2: StandByDeskFrameView 첫 화면(firstFold)에 듣기 + 다음 사진 노출 & 주간에도 야간 디밍 예약 배지 표시
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const standby = render(
      <StandByDeskFrameView
        syncAdapter={adapter}
        clockLabel="오후 2:15"
        currentHour24={14}
        onExitStandBy={jest.fn()}
      />,
    );
    try {
      const firstFold = standby.getByTestId('standby-first-fold');
      expect(within(firstFold).getByTestId('standby-play-btn')).toBeTruthy();
      expect(within(firstFold).getByTestId('standby-next')).toBeTruthy();
      expect(extractText(standby.getByTestId('standby-night-dim-badge'))).toContain(
        '야간(22:00~07:00) 자동 밝기 낮춤 예약됨',
      );
    } finally {
      standby.unmount();
    }

    // M-3: SafeVoiceReplyScreen 간편 답장이 동적 familyProfile.familyId 사용
    const customAdapter = createFamilySyncAdapter({modeOverride: 'mock', emptyDay0: true});
    const created = await customAdapter.createFamilyRoom!({
      elderName: '김순자',
      elderTitle: '어머니',
    });
    const replyView = render(<SafeVoiceReplyScreen syncAdapter={customAdapter} />);
    try {
      fireEvent.press(replyView.getByTestId('voice-reply-quick-0'));
      expect(customAdapter.getSnapshot().latestParentReply?.familyId).toBe(created.familyId);
    } finally {
      replyView.unmount();
    }
  });
});
