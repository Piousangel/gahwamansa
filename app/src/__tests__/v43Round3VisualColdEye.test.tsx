/**
 * 가화만사성 v4.3 Round 3 — Visual Cold-Eye Gate (`8.60 -> 9.35+`) Fail-Before-Fix 실컴포넌트 통합 TDD.
 * - P0-1: ChildHome 전송 CTA 고정 하단 도크(Sticky Footer, 탭바 위 >= 20dp 여백) + scroll=0 노출
 * - P1-3: 공통 V4SlidingTabBar 활성 테라코타 인디케이터 상단 경계 내부 5~6dp 이동 (스크롤 텍스트 겹침 0px)
 * - P0-2: ChildPrintStoreScreen 배송지 autoCorrect/spellCheck=false, 1줄 주문 CTA, 사전예약 중복 문구 제거 + 외톨이 "드려요" 방지, 상단 SSOT 일치
 * - P1-1: StandByDeskFrameView 하단 버튼 주어 명시 ("1.0x 보통 · 자동 넘김 1분/30초/꺼짐", 모호한 "꺼짐" 단독 표기 0건)
 * - P1-2: ChildSundayInboxScreen 편집 대상 질문·날짜 헤더, 선택 카드 강조 배지/테두리, 상단 스크롤 여백 확보
 * - P2-1: ParentLivingFrameScreen 2.0x 컴팩트 CTA minHeight=56 / maxFontSizeMultiplier=1.4 + 360x740 0px 충돌 유지
 * - P2-2: ParentLivingFrameScreen Day 0 빈 어르신 액자 수직 중앙 균형(justifyContent: 'center')
 * - P2-3: SundayInterviewScreen 중복 문구 정리("버튼을 누르고 천천히 들려주세요")
 */
import React from 'react';
import {StyleSheet, TextInput} from 'react-native';
import {fireEvent, render, within} from '@testing-library/react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {ChildAlbumScreen} from '../features/home/ChildAlbumScreen';
import {ChildHome} from '../features/home/ChildHome';
import {ChildPrintStoreScreen} from '../features/home/ChildPrintStoreScreen';
import {ChildSundayInboxScreen} from '../features/home/ChildSundayInboxScreen';
import {ParentLivingFrameScreen} from '../features/frame/ParentLivingFrameScreen';
import {StandByDeskFrameView} from '../features/frame/StandByDeskFrameView';
import {SundayInterviewScreen} from '../features/interview/SundayInterviewScreen';
import {
  createFamilySyncAdapter,
  resetSharedFamilySyncAdapterForTest,
} from '../lib/syncConfig';
import {computeLivingFrameLayoutBudget} from '../shared/familyTruthSelectors';
import {HybridCapsule} from '../ui/hybrid/HybridPrimitives';
import {V4SlidingTabBar} from '../ui/hybrid/V4SlidingTabBar';

let mockDims = {width: 360, height: 740, scale: 3, fontScale: 1.0};
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockDims,
}));

function flat(style: unknown): Record<string, unknown> {
  return (StyleSheet.flatten(style as never) ?? {}) as Record<string, unknown>;
}

function extractText(node: {children?: unknown[]}): string {
  const parts: string[] = [];
  const walk = (n: unknown) => {
    if (typeof n === 'string' || typeof n === 'number') {
      parts.push(String(n));
      return;
    }
    if (n && typeof n === 'object' && 'children' in n && Array.isArray((n as {children: unknown[]}).children)) {
      for (const c of (n as {children: unknown[]}).children) {
        walk(c);
      }
    }
  };
  walk(node);
  return parts.join(' ').replace(/\u2060/g, '');
}

const SAFE_METRICS = {
  frame: {x: 0, y: 0, width: 360, height: 740},
  insets: {top: 24, left: 0, right: 0, bottom: 24},
};

describe('가화만사성 v4.3 Round 3 — Visual Cold-Eye Gate (P0 2건 · P1 3건 · P2 3건) Fail-Before-Fix 통합 TDD', () => {
  afterEach(() => {
    mockDims = {width: 360, height: 740, scale: 3, fontScale: 1.0};
    resetSharedFamilySyncAdapterForTest(null);
    jest.restoreAllMocks();
  });

  test('[P0-1 & P1-3] ChildHome 전송 CTA 고정 하단 도크(Sticky Footer, 탭바 위 >= 20dp) + V4SlidingTabBar 활성 인디케이터 상단 내부 5~6dp 이동', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const home = render(
      <ChildHome
        syncAdapter={adapter}
        onOpenRoomSetup={jest.fn()}
        onOpenSundayInbox={jest.fn()}
        onOpenSettings={jest.fn()}
      />,
    );
    try {
      // 1) ChildHome 전송 CTA가 ScrollView 내부가 아니라 고정 하단 도크(child-home-sticky-footer)에 존재
      const stickyFooter = home.getByTestId('child-home-sticky-footer');
      expect(within(stickyFooter).getByTestId('child-home-submit-btn')).toBeTruthy();

      // 2) Sticky Footer 내부 CTA 래퍼 하단 여백이 탭바 위 >= 20dp 확보
      const ctaWrap = within(stickyFooter).getByTestId('child-home-cta-wrap');
      const ctaStyle = flat(ctaWrap.props.style);
      expect(Number(ctaStyle.paddingBottom ?? 0)).toBeGreaterThanOrEqual(20);
    } finally {
      home.unmount();
    }

    // 3) 공통 V4SlidingTabBar 활성 테라코타 인디케이터 트랙이 상단 경계(top: 0)에서 5~6dp 내부로 이동
    const tabBar = render(
      <V4SlidingTabBar
        tabs={[
          {key: 'send', label: '보내기', icon: 'send'},
          {key: 'album', label: '가족 앨범', icon: 'album'},
          {key: 'print', label: '종이 소식지', icon: 'magazine'},
        ]}
        activeIndex={0}
        onSelectIndex={jest.fn()}
        reduceMotionOverride
      />,
    );
    try {
      const track = tabBar.getByTestId('child-tab-indicator-track');
      const trackStyle = flat(track.props.style);
      expect(Number(trackStyle.marginTop ?? 0)).toBeGreaterThanOrEqual(5);
      expect(Number(trackStyle.marginTop ?? 0)).toBeLessThanOrEqual(6);
    } finally {
      tabBar.unmount();
    }
  });

  test('[P0-2] ChildPrintStoreScreen 배송지 autoCorrect/spellCheck=false · 1줄 주문 CTA · 사전예약 중복 문구 0건 & 외톨이 드려요 방지 · 상단 SSOT 일치', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const album = render(<ChildAlbumScreen syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    const print = render(<ChildPrintStoreScreen syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    try {
      // 1) 상단 SSOT 정합: 가족 앨범 ↔ 종이 소식지 사진 장수(11장)·구성 쪽수(16쪽 중 14쪽 구성됨) 일치
      expect(extractText(album.getByTestId('child-album-masthead-meta'))).toContain('사진 11장');
      expect(extractText(album.getByTestId('child-album-booklet-pages-truth'))).toBe(
        extractText(print.getByTestId('print-booklet-pages-truth')),
      );
      expect(extractText(print.getByTestId('print-photo-progress-count'))).toContain('11');

      // 2) 배송지 TextInput: autoCorrect=false, spellCheck=false (빨간 맞춤법 밑줄 0건)
      const addrInput = print.getByTestId('print-shipping-address-input');
      expect(addrInput.type === TextInput || addrInput.props.autoCorrect === false).toBe(true);
      expect(addrInput.props.autoCorrect).toBe(false);
      expect(addrInput.props.spellCheck).toBe(false);

      // 3) 주문 CTA 1줄 단정 라벨 (어색한 '인쇄 / 주문하기' 2줄 래핑 제거)
      const ctaCapsule = print
        .UNSAFE_getAllByType(HybridCapsule)
        .find(n => n.props.testID === 'print-magazine-cta');
      expect(ctaCapsule?.props.label).toBe('한지 책자 인쇄 주문 · ₩14,900');
      expect(ctaCapsule?.props.singleLine).toBe(true);

      // 4) 배송지 입력 후 사전예약 확인 시 중복 2번째 문구(print-monthly-request-notice) 0건 + 외톨이 "드려요" 비분리 공백 방지
      fireEvent.changeText(addrInput, '서울시 종로구 효자로 12길 34');
      fireEvent.press(print.getByTestId('print-magazine-cta'));
      const confirmBox = print.getByTestId('print-preorder-confirm-box');
      expect(confirmBox).toBeTruthy();
      expect(print.queryByTestId('print-monthly-request-notice')).toBeNull();
      const confirmText = extractText(confirmBox);
      expect(confirmText).toContain('알려\u00A0드려요');
    } finally {
      album.unmount();
      print.unmount();
    }
  });

  test('[P1-1] StandByDeskFrameView 하단 버튼 문구에 자동 넘김 주어 명시 (모호한 단독 꺼짐 표기 0건)', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const standby = render(
      <StandByDeskFrameView
        syncAdapter={adapter}
        initialSlideIntervalSec={30}
        clockLabel="오후 2:15"
        currentHour24={14}
        onExitStandBy={jest.fn()}
      />,
    );
    try {
      const slowText = extractText(standby.getByTestId('standby-slow-toggle'));
      expect(slowText).toBe('1.0x 보통 · 자동 넘김 30초');
      expect(slowText).not.toBe('1.0x 보통 속도 · 꺼짐');
    } finally {
      standby.unmount();
    }

    const standbyOff = render(
      <StandByDeskFrameView
        syncAdapter={adapter}
        autoSlideEnabled={false}
        clockLabel="오후 2:15"
        currentHour24={14}
        onExitStandBy={jest.fn()}
      />,
    );
    try {
      expect(extractText(standbyOff.getByTestId('standby-slow-toggle'))).toBe(
        '1.0x 보통 · 자동 넘김 꺼짐',
      );
    } finally {
      standbyOff.unmount();
    }
  });

  test('[P1-2] ChildSundayInboxScreen 편집 대상 질문·날짜 헤더 · 선택 카드 강조 배지/테두리 · 상단 스크롤 여백 확보', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const inbox = render(<ChildSundayInboxScreen syncAdapter={adapter} onBack={jest.fn()} />);
    try {
      const archive = adapter.getSnapshot().sundayArchive;
      const defaultStory = archive.find(s => !s.reviewedByChild) ?? archive[0];

      // 1) 하단 편집 카드 상단에 현재 편집 중인 질문 제목 · 날짜 헤더 존재
      const targetHeader = inbox.getByTestId('sunday-inbox-editor-target');
      const targetText = extractText(targetHeader);
      expect(targetText).toContain(defaultStory.question);
      expect(targetText).toContain(defaultStory.recordedDate);

      // 2) 상단 리스트의 선택된 카드에 테라코타 테두리(>= 2dp) 및 선택 배지 노출
      const selectedCard = inbox.getByTestId(`sunday-inbox-item-${defaultStory.week}`);
      expect(Number(flat(selectedCard.props.style).borderWidth ?? 0)).toBeGreaterThanOrEqual(2);
      expect(inbox.getByTestId(`sunday-inbox-selected-badge-${defaultStory.week}`)).toBeTruthy();

      // 3) 다른 구술 선택 시 편집 대상 헤더가 즉시 해당 질문·날짜로 갱신
      const otherStory = archive.find(s => s.week !== defaultStory.week)!;
      fireEvent.press(inbox.getByTestId(`sunday-inbox-select-${otherStory.week}`));
      const updatedTargetText = extractText(inbox.getByTestId('sunday-inbox-editor-target'));
      expect(updatedTargetText).toContain(otherStory.question);
      expect(updatedTargetText).toContain(otherStory.recordedDate);
      expect(inbox.getByTestId(`sunday-inbox-selected-badge-${otherStory.week}`)).toBeTruthy();
    } finally {
      inbox.unmount();
    }
  });

  test('[P2-1] ParentLivingFrameScreen 2.0x 컴팩트 CTA minHeight=56 · maxFontSizeMultiplier=1.4 상향 & 360x740 0px 충돌 유지', () => {
    mockDims = {width: 360, height: 740, scale: 3, fontScale: 2.0};
    const budget = computeLivingFrameLayoutBudget({
      viewportWidth: 360,
      viewportHeight: 740,
      fontScale: 2.0,
      insetTop: 24,
      insetBottom: 24,
      playing: false,
      heartSent: false,
    });
    expect(budget.actionsHeight).toBe(56 * 2 + 8);
    expect(budget.gestureCollisionPx).toBe(0);
    expect(budget.estimatedFirstFoldHeight).toBeLessThanOrEqual(budget.usableViewportHeight);

    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const view = render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ParentLivingFrameScreen syncAdapter={adapter} />
      </SafeAreaProvider>,
    );
    try {
      const heartStyle = flat(view.getByTestId('living-frame-heart-btn').props.style);
      const replyStyle = flat(view.getByTestId('living-frame-reply-btn').props.style);
      expect(heartStyle.minHeight).toBe(56);
      expect(replyStyle.minHeight).toBe(56);

      const heartLabel = within(view.getByTestId('living-frame-heart-btn')).getByText('마음 전하기');
      expect(heartLabel.props.maxFontSizeMultiplier).toBe(1.4);
    } finally {
      view.unmount();
    }
  });

  test('[P2-2] ParentLivingFrameScreen Day 0 빈 어르신 액자 수직 중앙 균형 배치 (justifyContent: center)', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', emptyDay0: true});
    const view = render(
      <SafeAreaProvider initialMetrics={SAFE_METRICS}>
        <ParentLivingFrameScreen syncAdapter={adapter} onOpenConnect={jest.fn()} />
      </SafeAreaProvider>,
    );
    try {
      const emptyWrap = view.getByTestId('living-frame-day0-empty');
      const wrapStyle = flat(emptyWrap.props.style);
      expect(wrapStyle.flex).toBe(1);
      expect(wrapStyle.justifyContent).toBe('center');
    } finally {
      view.unmount();
    }
  });

  test('[P2-3] SundayInterviewScreen 문구 중복 정리 (편안하게 말씀하실 준비가 되었어요 -> 버튼을 누르고 천천히 들려주세요)', () => {
    const view = render(<SundayInterviewScreen initialWeek={1} />);
    try {
      const ringStatus = extractText(view.getByTestId('sunday-amber-breath-ring-status'));
      expect(ringStatus).toBe('버튼을 누르고 천천히 들려주세요');
      expect(ringStatus).not.toContain('편안하게 말씀하실 준비가 되었어요');
    } finally {
      view.unmount();
    }
  });
});
