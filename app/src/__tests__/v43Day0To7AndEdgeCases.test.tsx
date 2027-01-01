import React from 'react';
import {AppState, Dimensions, Linking, Share, StyleSheet, View} from 'react-native';
import {act, fireEvent, render, waitFor, within} from '@testing-library/react-native';
import {FOUR_SEASON_FAMILY_LETTERS} from '../data/fourSeasonFamilySeed';
import {STAGE_A_LIVING_FRAME_ENTRIES} from '../data/stageADemoData';
import {AppRoot} from '../app/AppRoot';
import {createFakeApi} from '../features/fakeApi';
import {ParentLivingFrameScreen} from '../features/frame/ParentLivingFrameScreen';
import {ParentMoreSheet} from '../features/frame/ParentMoreSheet';
import {SafeVoiceReplyScreen} from '../features/frame/SafeVoiceReplyScreen';
import {StandByDeskFrameView} from '../features/frame/StandByDeskFrameView';
import {SundayInterviewScreen} from '../features/interview/SundayInterviewScreen';
import {ChildAlbumScreen} from '../features/home/ChildAlbumScreen';
import {ChildHome} from '../features/home/ChildHome';
import {ChildPrintStoreScreen} from '../features/home/ChildPrintStoreScreen';
import {FamilySeasonalCalendarSection} from '../features/home/FamilySeasonalCalendarSection';
import {ChildDay0RoomSetupScreen} from '../features/child/ChildDay0RoomSetupScreen';
import {ChildSundayInboxScreen} from '../features/home/ChildSundayInboxScreen';
import {createFamilySyncAdapter} from '../features/sync/familySyncAdapter';
import {resetSharedFamilySyncAdapterForTest} from '../lib/syncConfig';
import {
  computeLivingFrameLayoutBudget,
  selectFamilyTruthSummary,
} from '../shared/familyTruthSelectors';
import {
  validateInviteCodeForJoin,
  validateRecordingQuality,
  validatePrintOrderReadiness,
} from '../shared/v43EdgeCaseGuards';
import {ElderPermissionGuideCard} from '../ui/stageA/ElderPermissionGuideCard';
import {createPrefs, setPrefsForTest} from '../lib/prefs';
import {resetFirstScreenMotion} from '../features/link/RoleSelect';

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

describe('가화만사성 v4.3 Stage 1 — Day 0~7 듀얼 시나리오 + 10대 예외상황(G-E01~G-E10) TDD', () => {
  afterEach(() => {
    resetSharedFamilySyncAdapterForTest(null);
    setPrefsForTest(null);
    jest.restoreAllMocks();
  });

  test('[G-E01] 어르신 2.0x 큰 글씨 + 360dp 좁은 폰: 컴팩트 1줄 헤더 · 사진 + 제목(오후 외톨이 줄바꿈 0건) + 0.85x 파형 + 마음/답장 2버튼 첫 화면 100% 노출 & 제스처 바 0px 충돌', () => {
    for (const scale of [1.0, 1.5, 2.0]) {
      const budget = computeLivingFrameLayoutBudget({
        viewportWidth: 360,
        viewportHeight: 780,
        fontScale: scale,
        insetTop: 0,
        insetBottom: 16,
        heartSent: false,
        playing: false,
      });
      // 전 스케일에서 첫 화면 총 추정 높이가 제스처 바 제외 뷰포트 이하(0px 잘림/충돌)
      expect(budget.estimatedFirstFoldHeight).toBeLessThanOrEqual(budget.usableViewportHeight);
      expect(budget.gestureCollisionPx).toBe(0);
    }

    mockDims(360, 780, 2.0);
    const view = render(
      <ParentLivingFrameScreen
        entries={FOUR_SEASON_FAMILY_LETTERS}
        onOpenStandBy={jest.fn()}
        onOpenVoiceReply={jest.fn()}
      />,
    );
    try {
      // 컴팩트 1줄 헤더(flexWrap: nowrap)
      const folioStyle = flat(view.getByTestId('living-frame-folio-bar').props.style);
      expect(folioStyle.flexWrap).toBe('nowrap');

      // 제목 외톨이 줄바꿈("오후" 단독 줄) 방지: 끝 두 어절 비분리 공백(\u00A0) 결합
      const captionNode = view.getByTestId('living-frame-caption');
      const rawCaption = String(captionNode.props.children);
      expect(rawCaption).toContain('걸은\u00A0오후');
      expect(captionNode.props.numberOfLines).toBeLessThanOrEqual(2);

      // 사진 + 0.85x 파형 + 마음 전하기 + 목소리 답장 + 제스처 바 가드 모두 렌더
      expect(view.getByTestId('living-frame-photo')).toBeTruthy();
      expect(view.getByTestId('audio-player-waveform')).toBeTruthy();
      expect(view.getByTestId('living-frame-clarity-toggle')).toBeTruthy();
      expect(view.getByTestId('living-frame-heart-btn')).toBeTruthy();
      expect(view.getByTestId('living-frame-reply-btn')).toBeTruthy();
      expect(view.getByTestId('living-frame-bottom-safe-guard')).toBeTruthy();
    } finally {
      view.unmount();
    }
  });

  test('[G-E02] 오프라인/불안정 망 전송 큐잉: 로컬 큐 저장 + "연결되면 자동으로 보낼게요" 상태 배지 + 재시도 유실 0건', async () => {
    const store = makeMemoryStore();
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      offline: true,
      storage: store,
      storageKey: 'v43-ge02-outbox',
      includeFourSeasonSeed: true,
    });
    const beforeCount = adapter.getSnapshot().letters.length;

    const home = render(<ChildHome syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    try {
      fireEvent.changeText(
        home.getByTestId('child-home-memo-input'),
        '오프라인 기차 안에서 찍은 창밖 사진이에요',
      );
      await act(async () => {
        fireEvent.press(home.getByTestId('child-home-submit-btn'));
      });

      // 오프라인 대기 상태 배지 및 재시도 버튼 노출
      expect(extractText(home.getByTestId('child-home-outbox-status'))).toContain(
        '연결되면 자동으로 보낼게요',
      );
      expect(home.getByTestId('child-home-outbox-retry-btn')).toBeTruthy();
      expect(adapter.getOutboxEntries().filter(e => e.state === 'queued')).toHaveLength(1);

      // 네트워크 복구 후 1탭 재시도로 유실 0건 전송 완료
      adapter.setOffline(false);
      await act(async () => {
        fireEvent.press(home.getByTestId('child-home-outbox-retry-btn'));
      });
      expect(adapter.getOutboxEntries().filter(e => e.state === 'queued')).toHaveLength(0);
      expect(adapter.getSnapshot().letters.length).toBe(beforeCount + 1);
      expect(adapter.getSnapshot().letters[0].caption).toBe(
        '오프라인 기차 안에서 찍은 창밖 사진이에요',
      );
    } finally {
      home.unmount();
    }
  });

  test('[G-E03] 녹음 중 전화/화면꺼짐/AppState 백그라운드 전환: 녹음본 안전 임시 보존 + 복귀 시 "잠깐 멈췄어요. 이어서 들으시겠어요?" 안내', async () => {
    let appStateListener: ((state: string) => void) | null = null;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      appStateListener = handler as (state: string) => void;
      return {remove: jest.fn()};
    });

    const view = render(
      <SafeVoiceReplyScreen
        entry={STAGE_A_LIVING_FRAME_ENTRIES[0]}
        initialStep="recording"
        initialRecordedSec={9}
      />,
    );
    try {
      expect(appStateListener).not.toBeNull();
      // 전화 수신/화면 꺼짐으로 백그라운드 전환
      await act(async () => {
        appStateListener?.('background');
      });
      // 포그라운드 복귀
      await act(async () => {
        appStateListener?.('active');
      });

      const banner = view.getByTestId('voice-reply-interrupted-banner');
      expect(within(banner).getByText(/잠깐 멈췄어요\. 이어서 들으시겠어요\?/)).toBeTruthy();
      expect(view.getByTestId('voice-reply-listen-btn')).toBeTruthy();
      expect(view.getByTestId('voice-reply-send-btn')).toBeTruthy();
      expect(extractText(view.getByTestId('voice-reply-timer'))).toBe('0:09 / 0:30');
    } finally {
      view.unmount();
    }
  });

  test('[G-E04] 0~1초 실수 녹음 및 완전 무음 녹음 전송 차단 + "조금 더 길게 말씀해 주실래요?" + 재녹음 안내', async () => {
    // 순수 가드 검증
    expect(validateRecordingQuality({durationSec: 0, isSilent: false})).toEqual({
      ok: false,
      reason: 'too_short',
      message: '조금 더 길게 말씀해 주실래요?',
    });
    expect(validateRecordingQuality({durationSec: 1, isSilent: false})).toEqual({
      ok: false,
      reason: 'too_short',
      message: '조금 더 길게 말씀해 주실래요?',
    });
    expect(validateRecordingQuality({durationSec: 8, isSilent: true})).toEqual({
      ok: false,
      reason: 'silent',
      message: '조금 더 길게 말씀해 주실래요?',
    });
    expect(validateRecordingQuality({durationSec: 5, isSilent: false}).ok).toBe(true);

    // SafeVoiceReplyScreen UI 차단 검증 (1초 녹음 전송 시 차단)
    const onSent = jest.fn();
    const shortView = render(
      <SafeVoiceReplyScreen
        entry={STAGE_A_LIVING_FRAME_ENTRIES[0]}
        initialStep="preview"
        initialRecordedSec={1}
        onSent={onSent}
      />,
    );
    try {
      fireEvent.press(shortView.getByTestId('voice-reply-send-btn'));
      expect(onSent).not.toHaveBeenCalled();
      expect(extractText(shortView.getByTestId('voice-reply-guard-notice'))).toContain(
        '조금 더 길게 말씀해 주실래요?',
      );
      expect(shortView.getByTestId('voice-reply-retry-btn')).toBeTruthy();
    } finally {
      shortView.unmount();
    }

    // 무음 녹음 차단 검증
    const silentView = render(
      <SafeVoiceReplyScreen
        entry={STAGE_A_LIVING_FRAME_ENTRIES[0]}
        initialStep="preview"
        initialRecordedSec={6}
        initialSilentDetected
        onSent={onSent}
      />,
    );
    try {
      fireEvent.press(silentView.getByTestId('voice-reply-send-btn'));
      expect(onSent).not.toHaveBeenCalled();
      expect(extractText(silentView.getByTestId('voice-reply-guard-notice'))).toContain(
        '조금 더 길게 말씀해 주실래요?',
      );
    } finally {
      silentView.unmount();
    }
  });

  test('[G-E05] 어르신 오터치 방어: 마음 전하기 연타 멱등(1회 기록) · 역할 변경/해제 2단계 길게 누르기+확인 보호', async () => {
    // 1) 마음 전하기 빠른 3연타에도 presenceEvent 1회만 기록 (연타 멱등)
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const living = render(
      <ParentLivingFrameScreen syncAdapter={adapter} onOpenVoiceReply={jest.fn()} />,
    );
    try {
      const heartBtn = living.getByTestId('living-frame-heart-btn');
      act(() => {
        fireEvent.press(heartBtn);
        fireEvent.press(heartBtn);
        fireEvent.press(heartBtn);
      });
      const heartEvents = adapter
        .getSnapshot()
        .presenceEvents.filter(e => e.eventType === 'sent_heart');
      expect(heartEvents).toHaveLength(1);
    } finally {
      living.unmount();
    }

    // 2) ParentMoreSheet 역할 변경(처음 화면으로)은 단일 탭 오터치 차단 → 길게 누르기 + 2단계 확인 시에만 실행
    const onResetRole = jest.fn();
    const onClose = jest.fn();
    const more = render(
      <ParentMoreSheet
        visible
        isLinked
        onClose={onClose}
        onResetRole={onResetRole}
      />,
    );
    try {
      const resetBtn = more.getByTestId('living-frame-reset-role-btn');
      // 단순 오터치(short press): 즉시 이탈 차단 + 길게 누르기 안내 노출
      fireEvent.press(resetBtn);
      expect(onResetRole).not.toHaveBeenCalled();
      expect(more.getByTestId('parent-more-role-guard-hint')).toBeTruthy();

      // 1단계 길게 누르기(long press) → 2단계 확인 버튼 등장
      fireEvent(resetBtn, 'longPress');
      expect(onResetRole).not.toHaveBeenCalled();
      const confirmReset = more.getByTestId('parent-more-confirm-reset-role');
      fireEvent.press(confirmReset);
      expect(onResetRole).toHaveBeenCalledTimes(1);
    } finally {
      more.unmount();
    }
  });

  test('[G-E06] 마이크/갤러리/알림 권한 거부: 크래시 0 + 큰 글씨 쉬운 한국어 안내 + 시스템 설정 이동 버튼', async () => {
    const openSettingsSpy = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    for (const permission of ['microphone', 'gallery', 'notifications'] as const) {
      const view = render(
        <ElderPermissionGuideCard
          permission={permission}
          onRetry={jest.fn()}
        />,
      );
      try {
        expect(view.getByTestId(`permission-guide-${permission}`)).toBeTruthy();
        expect(view.getByTestId('permission-guide-title')).toBeTruthy();
        expect(view.getByTestId('permission-guide-body')).toBeTruthy();
        await act(async () => {
          fireEvent.press(view.getByTestId('permission-guide-open-settings'));
        });
        expect(openSettingsSpy).toHaveBeenCalled();
      } finally {
        view.unmount();
      }
    }
  });

  test('[G-E07 & Day 0] 빈 가족(사진 0장 · 구술 0편)에서 하드코딩 "박영자" 0건 + 우아한 빈 상태 + 둘러보기 체험 분리 + 새 가족 방 생성 & 무로그인 영구 고정', async () => {
    // 1) 빈 가족 어댑터(Day 0)
    const emptyAdapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      emptyDay0: true,
    });
    expect(emptyAdapter.getSnapshot().letters).toHaveLength(0);
    expect(emptyAdapter.getSnapshot().sundayArchive).toHaveLength(0);

    const livingEmpty = render(
      <ParentLivingFrameScreen
        syncAdapter={emptyAdapter}
        onOpenConnect={jest.fn()}
        onOpenVoiceReply={jest.fn()}
      />,
    );
    try {
      expect(livingEmpty.getByTestId('living-frame-day0-empty')).toBeTruthy();
      expect(livingEmpty.queryByText(/박영자|서촌 돌담길/)).toBeNull();
      // 둘러보기 체험 버튼으로 명시 분리 전환 가능
      fireEvent.press(livingEmpty.getByTestId('living-frame-enter-demo-tour'));
      expect(emptyAdapter.getSnapshot().familyMode).toBe('demo_tour');
      expect(livingEmpty.getByTestId('living-frame-photo')).toBeTruthy();
    } finally {
      livingEmpty.unmount();
    }

    // 2) 자녀 Day 0 새 가족 방 만들기 -> 동적 어르신 성함·호칭·배송지 입력 -> 6자리 초대 번호 + QR + 1탭 공유
    const freshAdapter = createFamilySyncAdapter({modeOverride: 'mock', emptyDay0: true});
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({action: 'sharedAction', activityType: undefined});
    const onStartFirstPhoto = jest.fn();
    const setup = render(
      <ChildDay0RoomSetupScreen
        syncAdapter={freshAdapter}
        onCompleteFirstPhoto={onStartFirstPhoto}
      />,
    );
    try {
      fireEvent.changeText(setup.getByTestId('day0-elder-name-input'), '김순자');
      fireEvent.press(setup.getByTestId('day0-title-어머니'));
      fireEvent.changeText(
        setup.getByTestId('day0-shipping-address-input'),
        '서울시 종로구 효자로 12길 34',
      );
      await act(async () => {
        fireEvent.press(setup.getByTestId('day0-create-room-btn'));
      });

      const profile = freshAdapter.getSnapshot().familyProfile;
      expect(profile?.elderName).toBe('김순자');
      expect(profile?.familyName).toBe('김순자 어머니 가족');
      expect(profile?.inviteCode).toMatch(/^\d{6}$/);
      expect(setup.getByTestId('day0-invite-code-display')).toBeTruthy();
      expect(setup.getByTestId('day0-invite-qr')).toBeTruthy();

      await act(async () => {
        fireEvent.press(setup.getByTestId('day0-share-invite-btn'));
      });
      expect(shareSpy).toHaveBeenCalled();

      fireEvent.press(setup.getByTestId('day0-send-first-photo-btn'));
      expect(onStartFirstPhoto).toHaveBeenCalledTimes(1);
    } finally {
      setup.unmount();
    }

    // 3) 빈 가족 앨범/소식지에서도 "박영자" 0건 확인
    const emptyAlbum = render(<ChildAlbumScreen syncAdapter={freshAdapter} />);
    try {
      expect(emptyAlbum.getByTestId('child-album-day0-empty')).toBeTruthy();
      expect(emptyAlbum.queryByText(/박영자/)).toBeNull();
    } finally {
      emptyAlbum.unmount();
    }

    // 4) 어르신 6자리 무로그인 페어링 완료 시 리빙 액자 영구 고정(prefs)
    const testPrefs = createPrefs(makeMemoryStore());
    setPrefsForTest(testPrefs);
    expect(await testPrefs.parentPairedFamilyId()).toBeNull();
    await testPrefs.setParentPairedFamilyId('family-kim-1');
    expect(await testPrefs.parentPairedFamilyId()).toBe('family-kim-1');
  });

  test('[G-E08] 초대 코드 만료 / 오입력 / 이미 합류한 가족 중복 입력: 쉬운 한국어 안내 + 1탭 재발급 또는 기존 가족 복귀', () => {
    const nowMs = Date.parse('2027-01-02T09:00:00+09:00');
    const activeCode = '482913';

    // 오입력(짧거나 틀린 코드)
    const mistyped = validateInviteCodeForJoin({
      rawInput: '1234',
      expectedCode: activeCode,
      expiresAtMs: nowMs + 60_000,
      nowMs,
    });
    expect(mistyped.ok).toBe(false);
    if (!mistyped.ok) {
      expect(mistyped.errorKind).toBe('invalid_length');
      expect(mistyped.primaryAction.type).toBe('retry_input');
    }

    // 만료 코드 -> 1탭 재발급 안내
    const expired = validateInviteCodeForJoin({
      rawInput: '482-913',
      expectedCode: activeCode,
      expiresAtMs: nowMs - 1000,
      nowMs,
    });
    expect(expired.ok).toBe(false);
    if (!expired.ok) {
      expect(expired.errorKind).toBe('expired_code');
      expect(expired.primaryAction.type).toBe('reissue_code');
    }

    // 이미 합류한 가족 중복 입력 -> 1탭 기존 가족 복귀
    const duplicate = validateInviteCodeForJoin({
      rawInput: '482 913',
      expectedCode: activeCode,
      alreadyJoinedCodes: ['482913'],
      expiresAtMs: nowMs + 60_000,
      nowMs,
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.errorKind).toBe('already_linked');
      expect(duplicate.primaryAction.type).toBe('open_living_frame');
    }
  });

  test('[Day 1~2 탁상 액자 OLED] 사진 탭 즉시 낭독 + 큰 듣기/다음 사진 + 슬라이드 주기(30초/1분/5분) + 야간(22:00~07:00) 자동 디밍 안내', async () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const standby = render(
      <StandByDeskFrameView
        syncAdapter={adapter}
        clockLabel="오후 10:30"
        currentHour24={22}
        onExitStandBy={jest.fn()}
      />,
    );
    try {
      // 야간(22:00~07:00) 자동 디밍 상태 안내
      expect(extractText(standby.getByTestId('standby-night-dim-badge'))).toContain(
        '야간 자동 밝기 낮춤',
      );

      // 슬라이드 주기 설정 (30초 / 1분 / 5분)
      fireEvent.press(standby.getByTestId('standby-interval-60'));
      expect(standby.getByTestId('standby-interval-60').props.accessibilityState?.selected).toBe(
        true,
      );
      fireEvent.press(standby.getByTestId('standby-interval-300'));
      expect(standby.getByTestId('standby-interval-300').props.accessibilityState?.selected).toBe(
        true,
      );

      // 사진 탭 시 즉시 낭독 시작
      await act(async () => {
        fireEvent.press(standby.getByTestId('standby-photo-tap'));
      });
      expect(standby.getByText('목소리 잠시 멈추기')).toBeTruthy();

      // 큰 듣기 / 다음 사진 버튼
      expect(standby.getByTestId('standby-play-btn')).toBeTruthy();
      expect(standby.getByTestId('standby-next')).toBeTruthy();
    } finally {
      standby.unmount();
    }
  });

  test('[Day 6~7 일요일 이야기 단순화 + 자녀 일요 구술 도착함 & 오타 다듬기] 어르신 1/52주·잘린 4부 탭 제거 + 자동 낭독/재생 + 자녀 도착함→책자 반영', async () => {
    // 1) 어르신 SundayInterviewScreen: 1/52주 및 잘린 4부 가로 탭 제거, 이번 주 질문 1개(자동 낭독 버튼/표시) + 큰 녹음 + 다른 질문 듣기
    const sunday = render(<SundayInterviewScreen initialWeek={1} initialRecordState="idle" />);
    try {
      expect(sunday.queryByText(/\/ 52주/)).toBeNull();
      expect(sunday.queryByTestId('sunday-chapter-grid')).toBeNull();
      expect(sunday.getByTestId('sunday-question-text')).toBeTruthy();
      expect(sunday.getByTestId('sunday-question-read-btn')).toBeTruthy();
      expect(sunday.getByTestId('sunday-start-record')).toBeTruthy();
      expect(sunday.getByTestId('sunday-next-week')).toBeTruthy();
    } finally {
      sunday.unmount();
    }

    // 2) 자녀 신규 화면 ChildSundayInboxScreen: 어르신 구술 목록·재생·오타 교정·[책자에 담기] -> 단일 진실 소스 소식지 즉시 반영
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const inbox = render(<ChildSundayInboxScreen syncAdapter={adapter} onBack={jest.fn()} />);
    try {
      expect(inbox.getByTestId('child-sunday-inbox-screen')).toBeTruthy();
      expect(inbox.getByTestId('sunday-inbox-play-11')).toBeTruthy();
      const editedText = '어릴 적 봄 장날이면 어머니 손잡고 읍내에서 뻥튀기를 사 먹었단다.';
      fireEvent.changeText(inbox.getByTestId('sunday-inbox-editor-input'), editedText);
      await act(async () => {
        fireEvent.press(inbox.getByTestId('sunday-inbox-add-to-book-btn'));
      });
      expect(inbox.getByTestId('sunday-inbox-saved-notice')).toBeTruthy();
      expect(adapter.getSnapshot().sundayArchive.find(s => s.week === 11)?.editedTranscript).toBe(
        editedText,
      );
      expect(adapter.getSnapshot().sundayArchive.find(s => s.week === 11)?.reviewedByChild).toBe(
        true,
      );
    } finally {
      inbox.unmount();
    }
  });

  test('[G-E09 & 단일 진실 소스] 다자녀 동시 업로드 타임스탬프·정렬·쪽수 일관성 + 주간 요약 카드 + 겨울호 가을 은행나무/2쪽 차례 귤 사진 불일치 박멸 + 부모 모드 직행', async () => {
    let clock = Date.parse('2027-01-02T10:00:00+09:00');
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
      now: () => clock,
    });

    // 겨울 12월 시드에 가을 은행나무 낙엽 라벨 없음 & 2쪽 차례 슬롯에 귤 사진 배정 안 됨
    const winterEntries = STAGE_A_LIVING_FRAME_ENTRIES;
    expect(winterEntries.some(e => e.dateLabel.includes('12월') && e.caption.includes('은행나무'))).toBe(
      false,
    );

    const cal = render(
      <FamilySeasonalCalendarSection
        syncAdapter={adapter}
        referenceNowMs={Date.UTC(2027, 0, 1, 3, 0, 0)}
      />,
    );
    try {
      // 2쪽 차례는 사진(귤) 대신 깔끔한 차례 슬롯으로 렌더
      expect(cal.queryByTestId('seasonal-calendar-slot-2-photo')).toBeNull();
    } finally {
      cal.unmount();
    }

    // 다자녀 2명 동시 업로드(타임스탬프 정렬 일관성)
    await act(async () => {
      await Promise.all([
        adapter.sendFamilyLetter({
          idempotencyKey: 'sibling-a-1',
          familyId: 'family-gahwa-1',
          senderName: '수진',
          senderRoleLabel: '큰딸',
          caption: '큰딸이 보낸 겨울 아침 떡국',
          hasVoice: true,
          voiceDurationSec: 12,
          createdAtMs: clock + 1000,
        }),
        adapter.sendFamilyLetter({
          idempotencyKey: 'sibling-b-1',
          familyId: 'family-gahwa-1',
          senderName: '민수',
          senderRoleLabel: '아들',
          caption: '아들이 보낸 공원 산책 사진',
          hasVoice: true,
          voiceDurationSec: 15,
          createdAtMs: clock + 2000,
        }),
      ]);
    });

    const snap = adapter.getSnapshot();
    // 최신 타임스탬프(아들 민수)가 먼저 정렬됨
    expect(snap.letters[0].senderName).toBe('민수');
    expect(snap.letters[1].senderName).toBe('수진');

    // 단일 진실 소스: 가족 앨범 & 종이 소식지 쪽수(16쪽 기준)·장수 100% 일치
    const truth = selectFamilyTruthSummary(snap);
    const pair = render(
      <View>
        <ChildHome syncAdapter={adapter} onOpenSettings={jest.fn()} />
        <ChildAlbumScreen syncAdapter={adapter} onOpenSettings={jest.fn()} />
        <ChildPrintStoreScreen syncAdapter={adapter} onOpenSettings={jest.fn()} />
      </View>,
    );
    try {
      // 주간 가족 요약 카드 표시(사진/목소리/구술 수 + 참여 가족)
      expect(pair.getByTestId('child-home-weekly-summary-card')).toBeTruthy();
      expect(extractText(pair.getByTestId('print-booklet-pages-truth'))).toBe(
        truth.bookletPagesLabel,
      );
      expect(extractText(pair.getByTestId('child-album-booklet-pages-truth'))).toBe(
        truth.bookletPagesLabel,
      );
    } finally {
      pair.unmount();
    }
  });

  test('[G-E10] 인쇄 주문 최소 장수 미달 안내 · 배송지 인라인 검증 · PG 미연결 투명 사전예약 확인 · [가족 PDF 공유] 완결', async () => {
    // 1) 최소 장수 미달 검증(순수 헬퍼)
    const underMin = validatePrintOrderReadiness({
      photoCount: 3,
      minPhotos: 6,
      recipientName: '김순자',
      shippingAddress: '서울시 종로구 효자로 12',
    });
    expect(underMin.ok).toBe(false);
    expect(underMin.missingPhotos).toBe(3);

    // 2) ChildPrintStoreScreen UI: 최소 장수 미달 시 정확한 부족 장수 안내 + 배송지 인라인 검증 + PG 미연결 사전예약 확인 + 가족 PDF 공유
    const fewAdapter = createFamilySyncAdapter({modeOverride: 'mock', emptyDay0: true});
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({action: 'sharedAction', activityType: undefined});

    const fewPrint = render(<ChildPrintStoreScreen syncAdapter={fewAdapter} />);
    try {
      fireEvent.press(fewPrint.getByTestId('print-magazine-cta'));
      expect(extractText(fewPrint.getByTestId('print-order-validation-error'))).toContain(
        '사진 6장이 더 필요해요',
      );
    } finally {
      fewPrint.unmount();
    }

    const fullAdapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const fullPrint = render(<ChildPrintStoreScreen syncAdapter={fullAdapter} />);
    try {
      // 배송지 미입력 상태에서 주문 시도 -> 인라인 검증 오류
      fireEvent.press(fullPrint.getByTestId('print-magazine-cta'));
      expect(extractText(fullPrint.getByTestId('print-order-validation-error'))).toContain(
        '배송지',
      );

      // 배송지 입력 후 주문 시도 -> 투명한 사전예약 확인 화면
      fireEvent.changeText(
        fullPrint.getByTestId('print-shipping-address-input'),
        '서울시 종로구 효자로 12길 34',
      );
      fireEvent.press(fullPrint.getByTestId('print-magazine-cta'));
      const confirmBox = fullPrint.getByTestId('print-preorder-confirm-box');
      expect(confirmBox).toBeTruthy();
      expect(within(confirmBox).getByText(/사전예약 확인/)).toBeTruthy();

      // [가족 PDF 공유] 버튼 0크래시 & 실제 공유 호출
      await act(async () => {
        fireEvent.press(fullPrint.getByTestId('print-share-family-pdf-btn'));
      });
      expect(shareSpy).toHaveBeenCalled();
      expect(fullPrint.getByTestId('print-pdf-share-notice')).toBeTruthy();
    } finally {
      fullPrint.unmount();
    }
  });

  test('[Day 0 영구 고정 & 자녀 설정 부모 모드 직행] 페어링된 어르신 기기는 재실행 시 RoleSelect 영구 생략 · 자녀 설정 부모 모드로 전환은 ParentSettings 경유 없이 LivingFrame 직행', async () => {
    resetFirstScreenMotion();
    const testPrefs = createPrefs(makeMemoryStore());
    setPrefsForTest(testPrefs);
    await testPrefs.setParentPairedFamilyId('family-kim-1');

    const api = createFakeApi();
    const bootView = render(<AppRoot api={api} restore />);
    try {
      await waitFor(() => expect(bootView.getByTestId('parent-living-frame')).toBeTruthy());
      expect(bootView.queryByTestId('onboarding-start-parent')).toBeNull();
    } finally {
      bootView.unmount();
    }

    // 자녀 설정 '부모님 화면으로 바꾸기' -> ParentSettings 경유 0회, ParentLivingFrame 직행
    const childView = render(<AppRoot api={createFakeApi()} role="child" />);
    try {
      await waitFor(() => expect(childView.getByTestId('child-home-settings-btn')).toBeTruthy());
      fireEvent.press(childView.getByTestId('child-home-settings-btn'));
      await waitFor(() => expect(childView.getByTestId('child-settings-switch-parent')).toBeTruthy());
      fireEvent.press(childView.getByTestId('child-settings-switch-parent'));
      await waitFor(() => expect(childView.getByTestId('parent-living-frame')).toBeTruthy());
      expect(childView.queryByTestId('settings-fold')).toBeNull();
    } finally {
      childView.unmount();
    }
  });
});
