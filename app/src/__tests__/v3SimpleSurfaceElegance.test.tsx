import React from 'react';
import {StyleSheet} from 'react-native';
import {act, fireEvent, render, waitFor, within} from '@testing-library/react-native';
import {AppRoot} from '../app/AppRoot';
import {finishFlight} from '../app/splash';
import {
  FOUR_SEASON_FAMILY_LETTERS,
  FOUR_SEASON_SUNDAY_ARCHIVE,
} from '../data/fourSeasonFamilySeed';
import {STAGE_A_FAMILY_RELAY} from '../data/stageADemoData';
import {LIFE_STORY_CHAPTERS} from '../data/sundayLifeQuestions52';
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
import {buildChildInviteShareMessage, formatInviteErrorGuide} from '../shared/inviteCodeFlow';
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
      // [B-L01] 자녀 화면 열기 폰트 위계 차등(18pt)
      expect(flat(standalone.getByText('자녀 화면 열기').props.style).fontSize).toBe(18);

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
      // 1.0x 사진 점유율 >= 52% (440dp+ on 844dp) & [B-L01] radius 22pt
      const heroPhotoStyle = flat(view.getByTestId('living-frame-photo').props.style);
      expect(heroPhotoStyle.height).toBeGreaterThanOrEqual(440);
      expect(heroPhotoStyle.borderRadius).toBe(22);

      // v4 독립 코튼 오디오 플레이어 바(#FCF9F3, radius 18, 1px 림): 좌측 재생 + 중앙 파형 + 우측 분리된 0.85x 또렷 토글
      const audioBar = view.getByTestId('audio-player-bar');
      expect(flat(audioBar.props.style).backgroundColor).toBe('#FCF9F3');
      expect(flat(audioBar.props.style).flexDirection).toBe('row');
      expect(flat(audioBar.props.style).borderRadius).toBe(18);
      expect(within(audioBar).getByTestId('living-frame-listen-btn')).toBeTruthy();
      expect(within(audioBar).getByTestId('audio-player-waveform')).toBeTruthy();
      const clarityBtn = within(audioBar).getByTestId('living-frame-clarity-toggle');
      expect(clarityBtn).toBeTruthy();
      const clarityOffStyle = flat(clarityBtn.props.style);
      expect(clarityOffStyle.borderRadius).toBe(12);
      expect(clarityOffStyle.backgroundColor).toBe('#EBE2D5');

      // 하단 절제된 2보조 스쿼클 액션만 존재
      const gestureBar = view.getByTestId('living-frame-gesture-bar');
      expect(within(gestureBar).getAllByRole('button')).toHaveLength(2);
      expect(within(gestureBar).getByTestId('living-frame-heart-btn')).toBeTruthy();
      expect(within(gestureBar).getByTestId('living-frame-reply-btn')).toBeTruthy();
      expect(within(gestureBar).queryByTestId('living-frame-next')).toBeNull();

      // belowFold 적층 0건 (잘림 0px)
      expect(view.queryByTestId('living-frame-below-fold')).toBeNull();

      // 사진 바깥 메타 행 이전/다음 & 접근성 스와이프 전환 (사진 위 오버레이 화살표 0건)
      expect(within(view.getByTestId('living-frame-photo-swipe')).queryByTestId('living-frame-prev')).toBeNull();
      expect(within(view.getByTestId('living-frame-photo-swipe')).queryByTestId('living-frame-next')).toBeNull();
      fireEvent.press(view.getByTestId('living-frame-next'));
      expect(String(view.getByTestId('living-frame-counter').props.children)).toContain('2 / 11');
      fireEvent.press(view.getByTestId('living-frame-prev'));
      expect(String(view.getByTestId('living-frame-counter').props.children)).toContain('1 / 11');

      // 더보기 시트(G3-S2 + M-04): 비-상업 3대 메뉴 + v4 스쿼클 미세 림 + 자연 2줄 안내문
      fireEvent.press(view.getByTestId('living-frame-more-btn'));
      const sheet = view.getByTestId('parent-more-sheet');
      expect(within(sheet).getByTestId('living-frame-sunday-btn')).toBeTruthy();
      expect(within(sheet).getByTestId('living-frame-connect-btn')).toBeTruthy();
      expect(within(sheet).getByTestId('living-frame-switch-child-btn')).toBeTruthy();
      expect(flat(within(sheet).getByTestId('living-frame-settings-btn').props.style).borderRadius).toBe(18);
      expect(String(within(sheet).getByTestId('living-frame-connect-guide').props.children)).toContain(
        '\n우리 집',
      );
      fireEvent.press(within(sheet).getByTestId('living-frame-sunday-btn'));
      expect(onOpenSunday).toHaveBeenCalledTimes(1);
    } finally {
      view.unmount();
    }

    // 1.5x 대형 폰트: 2열 유지 + [L-03] 411x914 등 큰 화면에서 300~380dp 탄력 사진 높이
    dimsSpy.mockReturnValue({width: 411, height: 914, scale: 2.625, fontScale: 1.5});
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
      expect(flat(view15.getByTestId('audio-player-bar').props.style).flexDirection).toBe('row');
      expect(view15.queryByTestId('living-frame-below-fold')).toBeNull();
      const photo15H = flat(view15.getByTestId('living-frame-photo').props.style).height;
      expect(photo15H).toBeGreaterThan(300);
      expect(photo15H).toBeLessThanOrEqual(380);
    } finally {
      view15.unmount();
    }

    // [P1-3 & L-04] >= 1.8x(2.0x) 대형 폰트 2줄 오디오 바 borderRadius === 16 + 명시적 2줄('목소리 듣기\n...') 고립 가운뎃점 0건
    dimsSpy.mockReturnValue({width: 390, height: 844, scale: 2.625, fontScale: 2.0});
    const view20 = render(
      <ParentLivingFrameScreen
        entries={FOUR_SEASON_FAMILY_LETTERS}
        onOpenStandBy={jest.fn()}
        onOpenVoiceReply={jest.fn()}
      />,
    );
    try {
      expect(flat(view20.getByTestId('audio-player-bar').props.style).borderRadius).toBe(16);
      const listenText20 = view20
        .getByTestId('living-frame-listen-btn')
        .findAll(n => String(n.type) === 'Text' && typeof n.props?.children === 'string')
        .map(n => String(n.props.children).replace(/\u2060/g, ''))
        .join('');
      expect(listenText20).toMatch(/^목소리 듣기\n\d+:\d{2}$/);
      expect(listenText20).not.toContain('·');
    } finally {
      view20.unmount();
    }
  });

  test('[V3-G3-03] 숨은 불일치 #1 해소 + P1-4/P1-5 — StandByDeskFrameView: 1/11 통일 · 야간 칩 제거 · elderAudioClarityPref 양방향 동기화 · 15분 ±2dp 드리프트 · borderColor 0', () => {
    jest.useFakeTimers();
    try {
      const shared = configureSharedFamilySyncAdapter({
        modeOverride: 'mock',
        includeFourSeasonSeed: true,
      });
      const pair = render(
        <RN.View>
          <ParentLivingFrameScreen entries={FOUR_SEASON_FAMILY_LETTERS} onOpenStandBy={jest.fn()} />
          <StandByDeskFrameView clockLabel="오전 2:36" onExitStandBy={jest.fn()} />
        </RN.View>,
      );
      try {
        expect(pair.getAllByText(/1 \/ 11/).length).toBeGreaterThanOrEqual(2);
        expect(pair.queryByText(/1 \/ 5/)).toBeNull();
        expect(pair.queryByText('야간 액자')).toBeNull();
        const slowStyle = flat(pair.getByTestId('standby-slow-toggle').props.style);
        expect(slowStyle.borderWidth).toBe(0);

        // [P1-4] 거실 액자에서 0.85x 켜면 야간 OLED에도 즉시 양방향 동기화
        expect(shared.getSnapshot().elderAudioClarityPref).toBe(false);
        expect(pair.getByText('1.0x 보통 속도 · 꺼짐')).toBeTruthy();
        act(() => {
          fireEvent.press(pair.getByTestId('living-frame-clarity-toggle'));
        });
        expect(shared.getSnapshot().elderAudioClarityPref).toBe(true);
        expect(pair.getByText('0.85x 또렷 듣기 · 켜짐')).toBeTruthy();

        // 야간 OLED에서 끄면 거실 액자에도 즉시 동기화
        act(() => {
          fireEvent.press(pair.getByTestId('standby-slow-toggle'));
        });
        expect(shared.getSnapshot().elderAudioClarityPref).toBe(false);
        expect(pair.getByTestId('living-frame-clarity-toggle').props.accessibilityState?.selected).toBe(
          false,
        );

        // [P1-5] 15분(900,000ms) 번인 방지 ±2dp 드리프트 & 잔여 borderColor 0건
        const beforeDrift = flat(pair.getByTestId('standby-oled-drift').props.style).transform;
        act(() => {
          jest.advanceTimersByTime(900_000);
        });
        const afterDrift = flat(pair.getByTestId('standby-oled-drift').props.style).transform;
        expect(afterDrift).not.toEqual(beforeDrift);
        const standBySrc = fs.readFileSync(
          path.join(SRC_ROOT, 'features/frame/StandByDeskFrameView.tsx'),
          'utf8',
        );
        expect(standBySrc).not.toContain('borderColor:');
      } finally {
        pair.unmount();
      }
    } finally {
      jest.useRealTimers();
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
      // [B-H02 & A-M02 & B-M02] saved 상태 중복 문구(보관 완료 / 이야기를 잘 보관했어요) 및 중첩 녹음 UI 0건
      expect(view.queryByText('보관 완료')).toBeNull();
      expect(view.queryByText('이야기를 잘 보관했어요')).toBeNull();
      expect(view.queryByTestId('sunday-amber-breath-ring')).toBeNull();
    } finally {
      view.unmount();
    }

    // [H-01 & M-02] idle 1.0x 첫 화면: 상단 장식 사진 제거 + 1~4부 인생 챕터명(봄/여름/가을/겨울 계절 충돌 0건) + 녹음 CTA 1st-fold 안착
    expect(LIFE_STORY_CHAPTERS.map(c => c.seasonLabel)).toEqual([
      '1부 · 어린 날',
      '2부 · 청춘',
      '3부 · 가족',
      '4부 · 당부',
    ]);
    mockDims(393, 873, 1.0);
    const idleView = render(<SundayInterviewScreen initialWeek={1} initialRecordState="idle" />);
    try {
      expect(idleView.queryByTestId('sunday-editorial-photo')).toBeNull();
      expect(idleView.getByText('1부 · 어린 날')).toBeTruthy();
      expect(idleView.queryByText('1부 · 봄')).toBeNull();
      expect(idleView.getByTestId('sunday-amber-breath-ring')).toBeTruthy();
      expect(idleView.getByTestId('sunday-start-record')).toBeTruthy();
    } finally {
      idleView.unmount();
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
    // [B-H05 & A-L03] inviteCodeFlow & copy.ko.json 전역 '돈이나 통장'·구 v2 버튼명 0건
    const shareMsg = buildChildInviteShareMessage({code: '482915', parentTitle: '엄마'});
    expect(shareMsg).not.toContain('돈이나 통장');
    expect(shareMsg).not.toContain('어르신으로 시작');
    expect(shareMsg).toContain('어르신 화면 열기');
    expect(formatInviteErrorGuide('expired_code').secondaryAction.label).toBe('어르신 액자로 돌아가기');
    const copySrc = fs.readFileSync(path.join(SRC_ROOT, 'copy/copy.ko.json'), 'utf8');
    expect(copySrc).not.toContain('돈이나 통장');
  });

  test('[V3-G3-05] ChildHome: 동기화 배지 삭제 + 초대 4/8 가족 상태 시트 복원(A-H02) + 조작 요소 <= 9개 압축(A-H03) + 미검수 구술 조건부 리본→교정→자동소멸(A-M01)', async () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const onInvite = jest.fn();
    const view = render(
      <ChildHome
        syncAdapter={adapter}
        inviteCode="482915"
        parentTitle="엄마"
        onInviteFamily={onInvite}
        onOpenSettings={jest.fn()}
        onSwitchToParent={jest.fn()}
      />,
    );
    try {
      expect(view.queryByText('가족 액자 동기화 완료')).toBeNull();
      expect(view.queryByTestId('child-home-family-relay')).toBeNull();
      // [A-H03] 발송 전 상시 전환 버튼 및 별도 음성 토글 제거 → 핵심 블록 <= 9개
      expect(view.queryByTestId('child-home-switch-parent-btn')).toBeNull();
      expect(view.queryByTestId('child-home-voice-toggle')).toBeNull();
      expect(view.getByText('초대 4/8')).toBeTruthy();
      expect(view.getByTestId('child-home-dialect-section')).toBeTruthy();
      expect(view.getByTestId('child-home-mission-row')).toBeTruthy();

      // [A-H02 & M-03 & L-01] 초대 4/8 시트 가족 4명(좌·우 중복 문구 0건) + 퀵 칩 풀블리드 스크롤
      const missionScrollStyle = flat(view.getByTestId('child-home-mission-row').props.style);
      expect(missionScrollStyle.marginHorizontal).toBeLessThan(0);

      for (const m of STAGE_A_FAMILY_RELAY) {
        expect(m.statusText).not.toBe(`이번 주 ${m.sentCountThisWeek}장`);
      }
      fireEvent.press(view.getByTestId('child-home-invite-btn'));
      const inviteSheet = view.getByTestId('child-family-invite-sheet');
      expect(within(inviteSheet).getByText(/최대 8명 가족 함께 무료/)).toBeTruthy();
      expect(within(inviteSheet).getByText(/수진/)).toBeTruthy();
      expect(within(inviteSheet).getByText(/민수/)).toBeTruthy();
      expect(within(inviteSheet).getByText(/현우/)).toBeTruthy();
      expect(within(inviteSheet).getByText(/지은/)).toBeTruthy();
      // 민수·현우 행 내 좌우 동일 '이번 주 N장' 중복 0건
      expect(within(within(inviteSheet).getByTestId('child-invite-sheet-member-m-2')).getAllByText('이번 주 2장')).toHaveLength(1);
      expect(within(within(inviteSheet).getByTestId('child-invite-sheet-member-m-3')).getAllByText('이번 주 1장')).toHaveLength(1);
      fireEvent.press(within(inviteSheet).getByTestId('child-invite-sheet-issue-btn'));
      expect(onInvite).toHaveBeenCalledTimes(1);

      // [A-M01] 미검수 일요 구술 교정 저장 시 리본 자동 소멸
      const unreviewed = adapter.getSnapshot().sundayArchive.find(s => !s.reviewedByChild);
      expect(unreviewed).toBeDefined();
      await act(async () => {
        await adapter.savePolishedTranscript({
          idempotencyKey: 'polish-r2-test-1',
          familyId: 'family-gahwa-1',
          week: unreviewed!.week,
          editedTranscript: unreviewed!.editedTranscript,
        });
      });
      await waitFor(() => expect(view.queryByTestId('child-home-dialect-section')).toBeNull());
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
      // 동일 숫자 4회 반복 제거 + [A-H01 / B-M01] 동일 3지표 뷰포트당 정확히 1회만 노출
      expect(cal.queryByTestId('seasonal-calendar-season-summary')).toBeNull();
      expect(cal.queryByTestId('seasonal-calendar-warm-summary')).toBeNull();
      expect(cal.queryByTestId('seasonal-calendar-metrics')).toBeNull();
      expect(cal.getAllByText(/사진 6장/)).toHaveLength(1);
    } finally {
      cal.unmount();
    }
  });

  test('[V3-G3-07/08/S3] ChildPrintStore(첫폴드 0px 잘림 · 설정 통일 · 설날 1줄 인장) + MagazineSpreadModal(모바일 1쪽 풀뷰 0px 잘림 · p.15 세로띠 0 · radius 6) + PG 보더리스 원장 + Low 일괄', () => {
    // 1) 기념일 표지 인장 설\n날 억지 줄바꿈 0건
    for (const theme of MILESTONE_BOOKLET_COVERS) {
      expect(theme.sealStamp).not.toContain('\n');
    }

    mockDims(393, 873, 1.0);
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const print = render(<ChildPrintStoreScreen syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    try {
      expect(print.queryByTestId('print-back-album')).toBeNull();
      expect(print.queryByText('사진첩으로')).toBeNull();
      expect(print.queryByText('제작 설정')).toBeNull();
      expect(print.getByText('설정')).toBeTruthy();
      expect(print.getByTestId('print-photo-progress-count').props.children).toBe('11 / 18장 모임');
      // [B-H04] 393x873 초기 뷰포트 가용 높이(>= 680pt) 보장 → 하단 탭바 위 반 잘린 카드 0px
      const firstFoldStyle = flat(print.getByTestId('print-first-fold').props.style);
      expect(firstFoldStyle.minHeight).toBeGreaterThanOrEqual(680);
      // [P1-6] Tab 3 중복 계절 달력 제거 → 1줄 링크('계절별 기록 보기 ›') 치환
      expect(print.queryByTestId('family-seasonal-calendar-section')).toBeNull();
      expect(print.getByTestId('print-open-seasonal-calendar-link')).toBeTruthy();
      // [H-02] '16쪽 펼침면 미리보기' 탭 시 초기 진입 p.1(1 / 16쪽) 통일
      fireEvent.press(print.getByTestId('print-open-spread-preview'));
      expect(String(print.getByTestId('magazine-spread-indicator').props.children)).toBe('1 / 16쪽');
      expect(print.getByTestId('magazine-page-1')).toBeTruthy();
    } finally {
      print.unmount();
    }

    const ms = render(<MilestoneCoverShowcase referenceDate="2027-01-01" reduceMotionOverride />);
    try {
      expect(ms.getByText('설날')).toBeTruthy();
      // [B-H02 & A-L02] 최외곽 투명 평면 View + spineRibbon 제거 + [L-02] 비선택 칩 린넨 표면(#EBE2D5)
      expect(flat(ms.getByTestId('milestone-cover-showcase').props.style).backgroundColor).toBeUndefined();
      expect(flat(ms.getByTestId('milestone-chip-chuseok').props.style).backgroundColor).toBe(
        GHDS_COLORS.hanji.bgSecondary,
      );
    } finally {
      ms.unmount();
    }
    const msSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'features/home/MilestoneCoverShowcase.tsx'),
      'utf8',
    );
    expect(msSrc).not.toContain('spineRibbon');

    // 2) 숨은 불일치 #2 + 수록 고아 해소 + [B-H01] p.15 세로띠 0 + [B-H03] 모바일 1쪽 풀뷰(2쪽 클리핑 0px) + [B-M04] radius 6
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
      expect(meta).toBe('1쪽 · 사진 11장 · 음성 QR 12개');
      expect(meta).not.toContain('수록');
      expect(modal.getByTestId('magazine-spread-meta').props.numberOfLines).toBe(1);
      // [B-H03] 모바일 1쪽 풀 뷰: p.1만 렌더, p.2 동시 적층 0건 → 2 / 16쪽 하단 잘림 0px
      expect(modal.getByTestId('magazine-page-1')).toBeTruthy();
      expect(modal.queryByTestId('magazine-page-2')).toBeNull();
      // [C-01] compact(모바일) p.1 표지 본문 coverBodyFlex에 flex: 1 제거 → Android Yoga 수직 붕괴 0건
      expect(flat(modal.getByTestId('magazine-cover-body').props.style).flex).toBeUndefined();
      expect(flat(modal.getByTestId('magazine-page-1').props.style).borderRadius).toBe(6);
      expect(String(modal.getByTestId('magazine-spread-indicator').props.children)).toContain('1 / 16');
      fireEvent.press(modal.getByTestId('magazine-spread-next'));
      expect(modal.getByTestId('magazine-page-2')).toBeTruthy();
      expect(modal.queryByTestId('magazine-page-1')).toBeNull();
    } finally {
      modal.unmount();
    }

    // [P1-7] 1.5x 대형 폰트에서 magazine-spread-meta numberOfLines={2} 허용(음성 QR 말줄임 방지)
    mockDims(360, 800, 1.5);
    const modal15 = render(
      <MagazineSpreadModal
        visible
        document={preview.magazineDocument}
        initialSpreadIndex={0}
        onClose={jest.fn()}
      />,
    );
    try {
      expect(modal15.getByTestId('magazine-spread-meta').props.numberOfLines).toBe(2);
    } finally {
      modal15.unmount();
    }

    const modalSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'ui/stageA/MagazineSpreadModal.tsx'),
      'utf8',
    );
    expect(modalSrc).not.toContain('standardSpineBar');
    expect(modalSrc).not.toContain('milestoneSpineBar');
    expect(modalSrc).not.toContain('transcriptAccentBar');
    expect(modalSrc).not.toContain('milestoneSealBadge');

    // [B-L03 & B-L04 & A-L01] 토큰/헤어라인/keep-all/ParentMoreSheet 평탄화
    const hybridSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'ui/hybrid/HybridPrimitives.tsx'),
      'utf8',
    );
    expect(hybridSrc).not.toContain('#E8B899');
    expect(hybridSrc).toContain('StyleSheet.hairlineWidth');
    const textLinkSrc = fs.readFileSync(path.join(SRC_ROOT, 'ui/TextLink.tsx'), 'utf8');
    expect(textLinkSrc).toContain('keepAllChildren');
    const moreSheetSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'features/frame/ParentMoreSheet.tsx'),
      'utf8',
    );
    expect(moreSheetSrc).not.toContain('HybridToneSurface');

    // 3) PG 정책 뷰어(G3-S3 + M-01): 보더리스 단일 원장 + 컴팩트 간격(사업자 정보 6종 1st-fold 절단 0px) + 법정 문구/대괄호 100% 보존
    const pg = render(<ChildPgPolicyScreen initialTab="business" />);
    try {
      expect(pg.getByTestId('pg-policy-ledger')).toBeTruthy();
      expect(flat(pg.getByTestId('pg-policy-ledger').props.style).padding).toBeLessThanOrEqual(16);
      expect(pg.getByText('[사업자등록 확정 후 기입 예정]')).toBeTruthy();
      expect(pg.getByText('[대표 전화번호 개통 후 기입 예정]')).toBeTruthy();
    } finally {
      pg.unmount();
    }

    // [R2-L1] ChildStack SendTab: inviteInfo.code가 이미 있어도 Code 화면 이동 경로 차단하지 않음
    const childStackSrc = fs.readFileSync(path.join(SRC_ROOT, 'app/ChildStack.tsx'), 'utf8');
    expect(childStackSrc).not.toMatch(/if\s*\(\s*inviteInfo\.code\s*\|\|\s*issuingRef\.current\s*\)/);
  });
});
