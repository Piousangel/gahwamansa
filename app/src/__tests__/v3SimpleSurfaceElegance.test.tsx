import React from 'react';
import {StyleSheet} from 'react-native';
import {act, fireEvent, render, waitFor, within} from '@testing-library/react-native';
import {AppRoot} from '../app/AppRoot';
import {finishFlight} from '../app/splash';
import {
  FOUR_SEASON_FAMILY_LETTERS,
  FOUR_SEASON_SUNDAY_ARCHIVE,
} from '../data/fourSeasonFamilySeed';
import {GHDS_COLORS} from '../design-system';
import {ChildPgPolicyScreen} from '../features/child/ChildPgPolicyScreen';
import {createFakeApi} from '../features/fakeApi';
import {ParentLivingFrameScreen} from '../features/frame/ParentLivingFrameScreen';
import {StandByDeskFrameView} from '../features/frame/StandByDeskFrameView';
import {ChildAlbumScreen} from '../features/home/ChildAlbumScreen';
import {ChildHome} from '../features/home/ChildHome';
import {ChildPrintStoreScreen} from '../features/home/ChildPrintStoreScreen';
import {FamilySeasonalCalendarSection} from '../features/home/FamilySeasonalCalendarSection';
import {MilestoneCoverShowcase} from '../features/home/MilestoneCoverShowcase';
import {SundayInterviewScreen} from '../features/interview/SundayInterviewScreen';
import {RoleSelect, resetFirstScreenMotion} from '../features/link/RoleSelect';
import {createFamilySyncAdapter} from '../features/sync/familySyncAdapter';
import {
  configureSharedFamilySyncAdapter,
  resetSharedFamilySyncAdapterForTest,
} from '../lib/syncConfig';
import {selectMagazineTruthSummary} from '../shared/magazineLayoutCore';
import {MILESTONE_BOOKLET_COVERS} from '../shared/milestoneBookletCovers';
import {buildSundayChapterBookPreview} from '../shared/sundayStoryEngine';
import {MagazineSpreadModal} from '../ui/stageA/MagazineSpreadModal';
import {setupWarmAppRoot} from '../../testUtils/warm';

declare const __dirname: string;
const fs: {
  existsSync(p: string): boolean;
  readFileSync(p: string, e: 'utf8'): string;
  statSync(p: string): {isFile(): boolean};
} = require('fs');
const path: {
  dirname(p: string): string;
  join(...p: string[]): string;
  relative(a: string, b: string): string;
  resolve(...p: string[]): string;
} = require('path');

const RN = require('react-native');
const SRC_ROOT = path.resolve(__dirname, '..');

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useRoute: () => ({params: {initialTab: 'refund'}}),
  };
});

const flat = (style: unknown): Record<string, any> =>
  (StyleSheet.flatten(typeof style === 'function' ? style({pressed: false}) : style) ?? {}) as Record<
    string,
    any
  >;

const mockDims = (width: number, height: number, fontScale: number) =>
  jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({
    width,
    height,
    scale: 2.625,
    fontScale,
  });

const JAN_2027_KST_MS = Date.UTC(2027, 0, 1, 3, 0, 0);

setupWarmAppRoot();

describe('v3 정본 설계서(GHDS v2.0 · G3-01~G3-08 · G3-S1~S4) 1:1 회귀 테스트', () => {
  beforeEach(() => {
    resetFirstScreenMotion();
    finishFlight();
  });

  afterEach(() => {
    resetSharedFamilySyncAdapterForTest(null);
    jest.restoreAllMocks();
  });

  test('[V3-G3-01] RoleSelect: 제 1 권 제거 + 감성 표지 사진(radius 20, border 0) + 정확히 2버튼(어르신 화면 열기 #762A18 64pt / 자녀 화면 열기 #EBE2D5 60pt) + 1탭 직행', async () => {
    mockDims(390, 844, 1.0);
    const standalone = render(<RoleSelect onChoose={jest.fn()} />);
    try {
      expect(standalone.queryByText('제 1 권')).toBeNull();
      expect(standalone.getByTestId('welcome-hero-photo')).toBeTruthy();
      const photoStyle = flat(standalone.getByTestId('welcome-hero-photo').props.style);
      expect(photoStyle.borderRadius).toBe(20);
      expect(photoStyle.borderWidth).toBe(0);

      const parentBtn = standalone.getByTestId('onboarding-start-parent');
      const childBtn = standalone.getByTestId('onboarding-start-child');
      expect(standalone.getByText('어르신 화면 열기')).toBeTruthy();
      expect(standalone.getByText('자녀 화면 열기')).toBeTruthy();
      expect(flat(parentBtn.props.style).backgroundColor).toBe(GHDS_COLORS.hanji.accentPrimary);
      expect(flat(parentBtn.props.style).minHeight).toBeGreaterThanOrEqual(64);
      expect(flat(childBtn.props.style).backgroundColor).toBe(GHDS_COLORS.hanji.bgSecondary);
      expect(flat(childBtn.props.style).minHeight).toBeGreaterThanOrEqual(60);
      expect(flat(standalone.getByText('어르신 화면 열기').props.style).fontSize).toBeGreaterThanOrEqual(20);

      // 중복 진입 링크 0건
      expect(standalone.queryByTestId('onboarding-explore-btn')).toBeNull();
      expect(standalone.queryByTestId('onboarding-explore-child-btn')).toBeNull();
      expect(standalone.queryByText(/먼저 펼쳐보기/)).toBeNull();
      expect(standalone.queryByText(/자녀 화면 둘러보기/)).toBeNull();
      expect(standalone.getAllByRole('button')).toHaveLength(2);
      expect(standalone.getByText(/가족의 사진과 목소리만 단정하게 담깁니다/)).toBeTruthy();
    } finally {
      standalone.unmount();
    }

    // 1탭 어르신 화면 직행 & 1탭 자녀 화면 직행 (로그인 없음)
    const pView = render(<AppRoot api={createFakeApi({demoSeed: true})} />);
    try {
      await act(async () => {
        fireEvent.press(pView.getByTestId('onboarding-start-parent'));
      });
      await waitFor(() => pView.getByTestId('parent-living-frame'));
    } finally {
      pView.unmount();
    }

    const cView = render(<AppRoot api={createFakeApi({demoSeed: true})} />);
    try {
      await act(async () => {
        fireEvent.press(cView.getByTestId('onboarding-start-child'));
      });
      await waitFor(() => cView.getByTestId('child-home-screen'));
    } finally {
      cView.unmount();
    }
  });

  test('[V3-G3-02/S2/S4] ParentLivingFrameScreen: 대형 사진(54%+) + 좌우 화살표/스와이프 + 단일 메인 CTA 인라인 0.85x + 2보조 액션(1.5x에서도 2열 유지) + 더보기 시트 3메뉴 + belowFold 0건', async () => {
    const onOpenSunday = jest.fn();
    const onOpenConnect = jest.fn();
    const onSwitchToChild = jest.fn();
    const dimsSpy = mockDims(390, 844, 1.0);

    const view = render(
      <ParentLivingFrameScreen
        entries={FOUR_SEASON_FAMILY_LETTERS}
        isLinked={false}
        onOpenStandBy={jest.fn()}
        onOpenVoiceReply={jest.fn()}
        onOpenSundayInterview={onOpenSunday}
        onOpenConnect={onOpenConnect}
        onSwitchToChild={onSwitchToChild}
        onOpenSettings={jest.fn()}
      />,
    );
    try {
      // 1.0x 사진 점유율 >= 52% (440dp+ on 844dp)
      expect(flat(view.getByTestId('living-frame-photo').props.style).height).toBeGreaterThanOrEqual(
        440,
      );

      // 단일 메인 알약 안에 목소리 듣기 + 인라인 0.85x 통합
      const voicePill = view.getByTestId('living-frame-voice-control');
      expect(flat(voicePill.props.style).backgroundColor).toBe(GHDS_COLORS.hanji.accentPrimary);
      expect(flat(voicePill.props.style).flexDirection).toBe('row');
      expect(within(voicePill).getByTestId('living-frame-listen-btn')).toBeTruthy();
      expect(within(voicePill).getByTestId('living-frame-clarity-toggle')).toBeTruthy();

      // 하단 절제된 2보조 액션만 존재
      const gestureBar = view.getByTestId('living-frame-gesture-bar');
      expect(within(gestureBar).getAllByRole('button')).toHaveLength(2);
      expect(within(gestureBar).getByTestId('living-frame-heart-btn')).toBeTruthy();
      expect(within(gestureBar).getByTestId('living-frame-reply-btn')).toBeTruthy();
      expect(within(gestureBar).queryByTestId('living-frame-next')).toBeNull();

      // belowFold 적층 0건 (잘림 0px)
      expect(view.queryByTestId('living-frame-below-fold')).toBeNull();

      // 사진 좌우 화살표 & 접근성 스와이프 전환
      fireEvent.press(view.getByTestId('living-frame-next'));
      expect(String(view.getByTestId('living-frame-counter').props.children)).toContain('2 / 11');
      fireEvent.press(view.getByTestId('living-frame-prev'));
      expect(String(view.getByTestId('living-frame-counter').props.children)).toContain('1 / 11');

      // 더보기 시트(G3-S2): 비-상업 3대 메뉴 도달 확인
      fireEvent.press(view.getByTestId('living-frame-more-btn'));
      const sheet = view.getByTestId('parent-more-sheet');
      expect(within(sheet).getByTestId('living-frame-sunday-btn')).toBeTruthy();
      expect(within(sheet).getByTestId('living-frame-connect-btn')).toBeTruthy();
      expect(within(sheet).getByTestId('living-frame-switch-child-btn')).toBeTruthy();
      fireEvent.press(within(sheet).getByTestId('living-frame-sunday-btn'));
      expect(onOpenSunday).toHaveBeenCalledTimes(1);
    } finally {
      view.unmount();
    }

    // 1.5x 대형 폰트에서도 2보조 액션은 2열 유지 (5단 풀폭 캡슐벽 금지!)
    dimsSpy.mockReturnValue({width: 390, height: 844, scale: 2.625, fontScale: 1.5});
    const view15 = render(
      <ParentLivingFrameScreen
        entries={FOUR_SEASON_FAMILY_LETTERS}
        onOpenStandBy={jest.fn()}
        onOpenVoiceReply={jest.fn()}
        onSwitchToChild={jest.fn()}
      />,
    );
    try {
      expect(flat(view15.getByTestId('living-frame-gesture-bar').props.style).flexDirection).toBe(
        'row',
      );
      expect(flat(view15.getByTestId('living-frame-voice-control').props.style).flexDirection).toBe(
        'row',
      );
      expect(view15.queryByTestId('living-frame-below-fold')).toBeNull();
    } finally {
      view15.unmount();
    }
  });

  test('[V3-G3-03] 숨은 불일치 #1 해소 — StandByDeskFrameView: 단일 진실 소스 1 / 11 + 야간 액자 장식 칩 제거 + 무테 0.85x 캡슐', () => {
    configureSharedFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const view = render(<StandByDeskFrameView clockLabel="오전 2:36" onExitStandBy={jest.fn()} />);
    try {
      expect(view.getByText(/1 \/ 11/)).toBeTruthy();
      expect(view.queryByText(/1 \/ 5/)).toBeNull();
      expect(view.queryByText('야간 액자')).toBeNull();
      const slowStyle = flat(view.getByTestId('standby-slow-toggle').props.style);
      expect(slowStyle.borderWidth).toBe(0);
    } finally {
      view.unmount();
    }
  });

  test('[V3-G3-04] SundayInterviewScreen: 이중 화살표 바 제거(단일 헤더 ← 액자 / 지난 기록 + 조용한 다른 질문 듣기) + 저장 완료 단일 인장 1문장', () => {
    const view = render(
      <SundayInterviewScreen initialWeek={11} initialRecordState="saved" initialDurationSec={32} />,
    );
    try {
      expect(view.getByText('액자')).toBeTruthy();
      expect(view.getByText('지난 기록')).toBeTruthy();
      expect(view.getByText(/다른 질문 듣기/)).toBeTruthy();
      expect(view.queryByTestId('sunday-prev-week')).toBeNull();
      expect(view.getByText('일요일 이야기를 잘 담아 두었어요.')).toBeTruthy();
      expect(view.queryByText('남기신 목소리는 가족 모두가 언제든 다시 들을 수 있어요')).toBeNull();
    } finally {
      view.unmount();
    }
  });

  test('[V3-G3-S1] ConnectScreen: 방어 문구(돈이나 통장 번호) 삭제 → 가족이 보내 준 숫자 6자리를 눌러 주세요', async () => {
    const view = render(<AppRoot api={createFakeApi()} role="parent" />);
    try {
      await waitFor(() => view.getByTestId('connect-safe'));
      expect(view.getByTestId('connect-safe').props.children).toBe(
        '가족이 보내 준 숫자 6자리를 눌러 주세요',
      );
      expect(view.queryByText(/돈이나 통장/)).toBeNull();
    } finally {
      view.unmount();
    }
  });

  test('[V3-G3-05] ChildHome: 동기화 완료 개발자 배지 삭제 + 3+1 가족 칩 제거 + 1줄 퀵 칩 + 미검수 일요 구술 리본 + 초대 4/8', () => {
    const view = render(<ChildHome onInviteFamily={jest.fn()} onOpenSettings={jest.fn()} />);
    try {
      expect(view.queryByText('가족 액자 동기화 완료')).toBeNull();
      expect(view.queryByTestId('child-home-family-relay')).toBeNull();
      expect(view.getByText('초대 4/8')).toBeTruthy();
      expect(view.getByText(/엄마 일요일 이야기 1편/)).toBeTruthy();
      expect(view.getByTestId('child-home-mission-row')).toBeTruthy();
    } finally {
      view.unmount();
    }
  });

  test('[V3-G3-06] ChildAlbumScreen & FamilySeasonalCalendarSection: 최대 8명 무료 삭제 + 사진첩|계절 달력 2세그먼트 + 동일 숫자 1회 압축 + 0중첩 + 1줄 월·전체', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const album = render(<ChildAlbumScreen syncAdapter={adapter} />);
    try {
      expect(album.queryByText('최대 8명 가족 함께 무료')).toBeNull();
      expect(album.getByTestId('child-album-seg-photos')).toBeTruthy();
      expect(album.getByTestId('child-album-seg-calendar')).toBeTruthy();
      expect(album.queryByTestId('child-album-season-counts')).toBeNull();

      // 계절 달력 세그먼트 전환
      fireEvent.press(album.getByTestId('child-album-seg-calendar'));
      expect(album.getByTestId('family-seasonal-calendar-section')).toBeTruthy();
    } finally {
      album.unmount();
    }

    const cal = render(
      <FamilySeasonalCalendarSection syncAdapter={adapter} referenceNowMs={JAN_2027_KST_MS} />,
    );
    try {
      expect(cal.getByText('봄 · 4')).toBeTruthy();
      expect(cal.getByText('겨울 · 7')).toBeTruthy();
      expect(cal.getByTestId('seasonal-calendar-scope-season')).toBeTruthy();
      expect(cal.getByText('전체')).toBeTruthy();
      // 동일 숫자 4회 반복 제거: 중복 문장 2개 삭제
      expect(cal.queryByTestId('seasonal-calendar-season-summary')).toBeNull();
      expect(cal.queryByTestId('seasonal-calendar-warm-summary')).toBeNull();
    } finally {
      cal.unmount();
    }
  });

  test('[V3-G3-07/08/S3] ChildPrintStore(← 사진첩으로 제거 · 설정 통일 · 설날 1줄 인장) + MagazineSpreadModal(단일 진실 소스 · 수록 고아 0 · 좌측 갈색 선 0) + PG 정책 보더리스 단일 원장', () => {
    // 1) 기념일 표지 인장 설\n날 억지 줄바꿈 0건
    for (const theme of MILESTONE_BOOKLET_COVERS) {
      expect(theme.sealStamp).not.toContain('\n');
    }

    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const print = render(<ChildPrintStoreScreen syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    try {
      expect(print.queryByTestId('print-back-album')).toBeNull();
      expect(print.queryByText('사진첩으로')).toBeNull();
      expect(print.queryByText('제작 설정')).toBeNull();
      expect(print.getByText('설정')).toBeTruthy();
      expect(print.getByTestId('print-photo-progress-count').props.children).toBe('11 / 18장 모임');
    } finally {
      print.unmount();
    }

    const ms = render(<MilestoneCoverShowcase referenceDate="2027-01-01" reduceMotionOverride />);
    try {
      expect(ms.getByText('설날')).toBeTruthy();
    } finally {
      ms.unmount();
    }

    // 2) 숨은 불일치 #2 + 수록 고아 해소 + p.1 좌측 세로선 제거
    const preview = buildSundayChapterBookPreview(FOUR_SEASON_SUNDAY_ARCHIVE, {
      selectedWeek: 11,
      familyName: '박영자 어머니 가족',
      issueLabel: '2026년 12월호',
      photos: FOUR_SEASON_FAMILY_LETTERS,
    });
    const summary = selectMagazineTruthSummary(preview.magazineDocument);
    expect(summary.photoCount).toBe(11);
    expect(summary.totalQrCount).toBe(12);

    const modal = render(
      <MagazineSpreadModal
        visible
        document={preview.magazineDocument}
        initialSpreadIndex={0}
        onClose={jest.fn()}
      />,
    );
    try {
      const meta = String(modal.getByTestId('magazine-spread-meta').props.children);
      expect(meta).toBe('1–2쪽 · 사진 11장 · 음성 QR 12개');
      expect(meta).not.toContain('수록');
      expect(modal.getByTestId('magazine-spread-meta').props.numberOfLines).toBe(1);
    } finally {
      modal.unmount();
    }

    const modalSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'ui/stageA/MagazineSpreadModal.tsx'),
      'utf8',
    );
    expect(modalSrc).not.toContain('standardSpineBar');
    expect(modalSrc).not.toContain('milestoneSpineBar');

    // 3) PG 정책 뷰어(G3-S3): 보더리스 단일 원장 + 법정 문구/대괄호 100% 보존
    const pg = render(<ChildPgPolicyScreen initialTab="business" />);
    try {
      expect(pg.getByTestId('pg-policy-ledger')).toBeTruthy();
      expect(pg.getByText('[사업자등록 확정 후 기입 예정]')).toBeTruthy();
    } finally {
      pg.unmount();
    }
  });
});
