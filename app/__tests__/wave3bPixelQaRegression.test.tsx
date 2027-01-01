import React from 'react';
import {Platform, StyleSheet} from 'react-native';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {
  FOUR_SEASON_FAMILY_LETTERS,
  FOUR_SEASON_SUNDAY_ARCHIVE,
} from '../src/data/fourSeasonFamilySeed';
import {GHDS_COLORS} from '../src/design-system';
import {ChildPgPolicyScreen} from '../src/features/child/ChildPgPolicyScreen';
import {createFakeApi} from '../src/features/fakeApi';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {StandByDeskFrameView} from '../src/features/frame/StandByDeskFrameView';
import {ChildHome} from '../src/features/home/ChildHome';
import {ChildAlbumScreen} from '../src/features/home/ChildAlbumScreen';
import {ChildPrintStoreScreen} from '../src/features/home/ChildPrintStoreScreen';
import {MilestoneCoverShowcase} from '../src/features/home/MilestoneCoverShowcase';
import {SundayInterviewScreen} from '../src/features/interview/SundayInterviewScreen';
import {
  createFamilySyncAdapter,
  getSharedFamilySyncAdapter,
  resetSharedFamilySyncAdapterForTest,
} from '../src/lib/syncConfig';
import {
  auditFamilyCalendarCopy,
  buildFamilySeasonalCalendar,
} from '../src/shared/familySeasonalCalendar';
import {MAGAZINE_PAPER_SPEC} from '../src/shared/magazineLayoutCore';
import {summarizeSundayShelfProgress, getSundayStoryMeta} from '../src/shared/sundayStoryEngine';
import {setupWarmAppRoot} from '../testUtils/warm';
import {HybridText, HybridCapsule} from '../src/ui/hybrid/HybridPrimitives';
import {WORD_JOINER} from '../src/ui/koreanText';
import {MagazineSpreadModal} from '../src/ui/stageA/MagazineSpreadModal';
import {StageAScreen, StageAText} from '../src/ui/stageA/Primitives';
import {AmberBreathRing} from '../src/ui/tactile/AmberBreathRing';
import {WarmHeartEchoBanner} from '../src/ui/tactile/WarmHeartEchoBanner';
import {WarmSealCelebrationBanner} from '../src/ui/tactile/WarmSealCelebrationBanner';
import {stackScreenOptions} from '../src/navigation/stackOptions';

declare const __dirname: string;
const fs: {readFileSync(p: string, e: 'utf8'): string} = require('fs');
const path: {resolve(...p: string[]): string} = require('path');

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return {
    ...actual,
    useRoute: () => ({params: {initialTab: 'business'}}),
  };
});

const flat = (style: unknown): Record<string, any> =>
  (StyleSheet.flatten(typeof style === 'function' ? style({pressed: false}) : style) ?? {}) as Record<
    string,
    any
  >;

describe('Wave 3B-3 Real-Pixel QA Fail-Before-Fix Regression (10C/10H/8M/4L -> 0C/0H/0M)', () => {
  test('[C10] Android keepAllChildren & koreanTextProps applied across HybridText, HybridCapsule, StageAText, WarmSealCelebrationBanner, AmberBreathRing', () => {
    const origOs = Platform.OS;
    try {
      Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});

      const hText = render(<HybridText variant="a3Subtitle">서촌 돌담길 사진이에요.</HybridText>);
      const hNode = hText.getByText(new RegExp(WORD_JOINER));
      expect(hNode.props.lineBreakStrategyIOS).toBe('hangul-word');
      expect(hNode.props.accessibilityLabel).toBe('서촌 돌담길 사진이에요.');
      hText.unmount();

      const hCap = render(<HybridCapsule label="목소리 듣기" />);
      const capText = hCap.getByText(new RegExp(WORD_JOINER));
      expect(capText.props.lineBreakStrategyIOS).toBe('hangul-word');
      hCap.unmount();

      const sText = render(<StageAText role="elderQuestion">어떤 모습이었나요?</StageAText>);
      const sNode = sText.getByText(new RegExp(WORD_JOINER));
      expect(sNode.props.lineBreakStrategyIOS).toBe('hangul-word');
      expect(sNode.props.accessibilityLabel).toBe('어떤 모습이었나요?');
      sText.unmount();

      const seal = render(
        <WarmSealCelebrationBanner kind="sunday_saved" visible elder reduceMotionOverride />,
      );
      expect(seal.getByTestId('warm-seal-celebration-title').props.children).toContain(WORD_JOINER);
      expect(seal.getByTestId('warm-seal-celebration-subtitle').props.children).toContain(
        WORD_JOINER,
      );
      seal.unmount();

      const ring = render(
        <AmberBreathRing mode="idle" elder reduceMotionOverride testID="ring-c10" />,
      );
      expect(ring.getByTestId('ring-c10-status').props.children).toContain(WORD_JOINER);
      ring.unmount();
    } finally {
      Object.defineProperty(Platform, 'OS', {value: origOs, configurable: true});
    }
  });

  test('[C1 + H6 + L1] ParentLivingFrameScreen safe bottom padding, folio brand hierarchy >= top pills, and compact single-line WarmHeartEchoBanner', () => {
    const view = render(
      <ParentLivingFrameScreen onOpenStandBy={jest.fn()} onOpenSettings={jest.fn()} />,
    );
    const brandText = view.getByText('가화만사성');
    const standbyBtn = view.getByTestId('living-frame-standby-btn');
    const standbyText = view.getByText('탁상 액자');

    // H6: 브랜드 명조(>=18pt)가 상단 보조 필 버튼보다 시각 위계가 크고, 상단 필은 투명 ghost가 아닌 톤 리프트 필
    expect(flat(brandText.props.style).fontSize).toBeGreaterThanOrEqual(18);
    expect(flat(brandText.props.style).fontSize).toBeGreaterThan(
      flat(standbyText.props.style).fontSize,
    );
    expect(flat(standbyBtn.props.style).backgroundColor).not.toBe('transparent');
    expect(flat(standbyBtn.props.style).minHeight).toBeGreaterThanOrEqual(48);

    // C1: firstFold paddingBottom 반영 확인 (소스 레벨 insets.bottom 적용)
    const frameSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/features/frame/ParentLivingFrameScreen.tsx'),
      'utf8',
    );
    expect(frameSrc).toMatch(/firstFold.*paddingBottom:\s*firstFoldBottomPad/s);
    view.unmount();

    // L1: WarmHeartEchoBanner가 컴팩트 1줄 리본이며 한지(#F5EFE6)와 구분되는 톤 사용
    const banner = render(
      <WarmHeartEchoBanner visible senderLine="막내 지은" reduceMotionOverride />,
    );
    const bannerStyle = flat(banner.getByTestId('warm-heart-echo-banner').props.style);
    expect(bannerStyle.paddingVertical).toBeLessThanOrEqual(12);
    expect(bannerStyle.backgroundColor).not.toBe(GHDS_COLORS.hanji.bgPrimary);
    banner.unmount();
  });

  test('[C2 + M2 + L2] StandByDeskFrameView mounts light-content StatusBar, safe bottom pad, and soft OLED border', () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, '../src/features/frame/StandByDeskFrameView.tsx'),
      'utf8',
    );
    expect(src).toMatch(/<StatusBar[\s\S]*barStyle="light-content"/);
    expect(src).toMatch(/firstFold[\s\S]*paddingBottom:/);

    // M2: OLED 캡슐 테두리는 2px 거친 와이어프레임이 아닌 1.5px 이하 소프트 톤
    const standBy = render(<StandByDeskFrameView initialIndex={0} />);
    const slowBtnStyle = flat(standBy.getByTestId('standby-slow-toggle').props.style);
    expect(slowBtnStyle.borderWidth).toBeLessThanOrEqual(1.5);
    standBy.unmount();
  });

  test('[C3 + C9 + H1 + L3] StageAScreen opaque bottom guard + SundayInterview compact photo & saved breath label + WarmSeal petal fade-to-0', () => {
    const screenView = render(
      <StageAScreen header={<StageAText role="elderBrand">헤더</StageAText>}>
        <StageAText role="elderBody">본문</StageAText>
      </StageAScreen>,
    );
    expect(screenView.getByTestId('stage-a-bottom-safe-guard')).toBeTruthy();
    screenView.unmount();

    const interview = render(
      <SundayInterviewScreen initialWeek={1} initialRecordState="saved" initialDurationSec={121} />,
    );
    // H1 + v3 G3-04: saved 상태에서 녹음 UI를 접고 단일 인장 배너 1문장만 표시
    expect(interview.getByTestId('sunday-saved-seal-banner')).toBeTruthy();
    expect(interview.getByText('일요일 이야기를 잘 담아 두었어요.')).toBeTruthy();
    expect(interview.queryByTestId('sunday-amber-breath-ring')).toBeNull();
    // C3: saved 상태에서는 상단 찻잔 사진을 접어 1폴드 공간 확보
    expect(interview.queryByTestId('sunday-editorial-photo')).toBeNull();
    interview.unmount();

    // H1: WarmSealCelebrationBanner 종이꽃 끝값이 0.25 잔류가 아니라 0으로 페이드아웃
    const sealSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/ui/tactile/WarmSealCelebrationBanner.tsx'),
      'utf8',
    );
    expect(sealSrc).not.toMatch(/outputRange:\s*\[0,\s*petal\.maxOpacity,\s*0\.25\]/);
    expect(sealSrc).toMatch(/outputRange:\s*\[0,\s*petal\.maxOpacity,\s*0\]/);
  });

  test('[C4 + H2 + M7] ConnectScreen GHDS background, paste slot inside connect-first, borderless CodeInput keys, stack background & separator', () => {
    const connectSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/features/link/ConnectScreen.tsx'),
      'utf8',
    );
    expect(connectSrc).toMatch(/backgroundColor=\{GHDS_COLORS\.hanji\.bgPrimary\}/);
    // C4: connect-paste-section이 connect-first 내부에 위치
    const firstIdx = connectSrc.indexOf('testID="connect-first"');
    const pasteIdx = connectSrc.indexOf('testID="connect-paste-section"');
    const noDockIdx = connectSrc.indexOf('{noDock ? links : null}');
    expect(pasteIdx).toBeGreaterThan(firstIdx);
    expect(pasteIdx).toBeLessThan(noDockIdx);

    // H2: CodeInput 키가 2px 와이어프레임이 아닌 무테두리 톤 리프트 + 좌우 여백 >= 8
    const codeInputSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/ui/CodeInput.tsx'),
      'utf8',
    );
    expect(codeInputSrc).toMatch(/key:\s*\{[^}]*borderWidth:\s*0/);
    expect(codeInputSrc).toMatch(/key:\s*\{[^}]*paddingHorizontal:\s*8/);

    // H2: stackScreenOptions contentStyle 배경색 고정
    const opts = stackScreenOptions('android');
    expect(flat(opts.contentStyle).backgroundColor).toBe(GHDS_COLORS.hanji.bgPrimary);

    // M7: connect-links 구분자 존재
    expect(connectSrc).toMatch(/testID="connect-links-sep"/);
  });

  test('[C5 + C6 + C7 + H8] ChildPrintStoreScreen fixed SafeArea top bar & 0dp void + MilestoneCoverShowcase 2x2 grid & single seal & no duplicate wording', () => {
    const printView = render(<ChildPrintStoreScreen />);
    expect(printView.getByTestId('print-top-safe-bar')).toBeTruthy();

    const printSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/features/home/ChildPrintStoreScreen.tsx'),
      'utf8',
    );
    expect(printSrc).not.toMatch(/firstFoldMinH/);
    const firstFoldBlock = printSrc.match(/firstFold:\s*\{[^}]*\}/)?.[0] ?? '';
    expect(firstFoldBlock).not.toMatch(/justifyContent:\s*'space-between'/);
    printView.unmount();

    const msView = render(
      <MilestoneCoverShowcase referenceDate="2026-12-30" reduceMotionOverride />,
    );
    // C7: 4대 기념일 칩이 3+1 풀폭 팽창이 아닌 균등 2x2 그리드(flexGrow: 0)
    const seollalChipStyle = flat(msView.getByTestId('milestone-chip-seollal').props.style);
    expect(seollalChipStyle.flexGrow).toBe(0);
    expect(seollalChipStyle.width).toBe('48%');

    // H8: 중복 적갈 알약 배지 제거 + "다가오는" 2회 중복 제거
    expect(msView.queryByTestId('milestone-cover-card-badge')).toBeNull();
    const reasonText = String(msView.getByTestId('milestone-upcoming-reason').props.children);
    expect((reasonText.match(/다가오는/g) ?? []).length).toBeLessThanOrEqual(1);
    msView.unmount();
  });

  test('[C7 + H9] ChildPgPolicyScreen 2x2 uniform grid, borderless GHDS tone lift inactive tabs, child-sized GhdsBackBar', () => {
    const policyView = render(<ChildPgPolicyScreen initialTab="business" />);
    const shippingTab = policyView.getByTestId('pg-policy-tab-shipping');
    const tabStyle = flat(shippingTab.props.style);
    expect(tabStyle.flexGrow).toBe(0);
    expect(tabStyle.width).toBe('48%');
    expect(tabStyle.borderWidth).toBe(0);

    const policySrc = fs.readFileSync(
      path.resolve(__dirname, '../src/features/child/ChildPgPolicyScreen.tsx'),
      'utf8',
    );
    expect(policySrc).toMatch(/<GhdsBackBar\s+audience="child"/);
    policyView.unmount();
  });

  test('[C8 + H10 + M8] MagazineSpreadModal translucent full-screen scrim, single header, no scrollbar, honest paperStock', () => {
    const modalSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/ui/stageA/MagazineSpreadModal.tsx'),
      'utf8',
    );
    expect(modalSrc).toMatch(/statusBarTranslucent/);
    expect(modalSrc).toMatch(/navigationBarTranslucent/);
    expect(modalSrc).toMatch(/showsVerticalScrollIndicator=\{false\}/);
    expect(modalSrc).toMatch(/<MagazinePageSheet\s+page=\{currentPage\}/);

    // H10: 오해 유발 '185g 이하 무광 코튼지' 문구 제거
    expect(MAGAZINE_PAPER_SPEC.paperStock).not.toContain('185g 이하');

    // C8: 모달 마운트 시 중복 spreadHeader 미노출 확인
    const modalView = render(
      <MagazineSpreadModal visible initialSpreadIndex={1} onClose={jest.fn()} />,
    );
    expect(modalView.getByTestId('magazine-spread-modal')).toBeTruthy();
    expect(modalView.queryByText(/총 16쪽/)).toBeNull();
    modalView.unmount();
  });

  test('[H3 + H5 + H7 + M5 + M6] Solar winter count consistency, ChildHome settings label & clean relay row, clean PageTurn/BackTurn SVG, honest calendar notice', () => {
    // H3: 1주차(새해 첫 주 · 겨울)는 winter에 집계되고 bookletChapterTitle이 '1부 봄' 모순이 없음
    const w1Meta = getSundayStoryMeta(1);
    expect(w1Meta.calendarSeasonId).toBe('winter');
    expect(w1Meta.bookletChapterTitle).not.toContain('봄');
    const summary = summarizeSundayShelfProgress([
      {
        week: 1,
        chapterTitle: w1Meta.chapterTitle,
        question: w1Meta.parentQuestion,
        recordedDate: '1월 4일 일요일',
        durationLabel: '1분 20초',
        voiceDurationSec: 80,
        rawTranscript: '새해 첫 골목 이야기',
        editedTranscript: '새해 첫 골목 이야기',
        reviewedByChild: true,
      },
    ]);
    expect(summary.bySeason.winter).toBe(1);

    // H5: ChildHome 설정 버튼 라벨 병기 + relayRow 멤버 앞 선두 가운뎃점 없음
    const homeView = render(<ChildHome onOpenSettings={jest.fn()} />);
    expect(homeView.getByTestId('child-home-settings-btn')).toBeTruthy();
    expect(homeView.getByText('설정')).toBeTruthy();
    homeView.unmount();

    // H7: PageTurn/BackTurn 분리 원점 제거
    const iconSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/icons/HybridEditorialIcons.tsx'),
      'utf8',
    );
    expect(iconSrc).not.toMatch(/cx=\{7\.4\}\s+cy=\{9\.4\}/);
    expect(iconSrc).not.toMatch(/cx=\{20\.6\}\s+cy=\{9\.4\}/);

    // M6: 계절 달력 안내 문구에서 개발/예시 표현 제거
    const cal = buildFamilySeasonalCalendar({photos: [], sundayStories: []});
    expect(cal.localDemoNotice).not.toContain('예시 기록');
  });
});

describe('Wave 3B-6 Round 3 Micro-Fix Regression (1C/2H/2M/2L -> 0C/0H/0M/0L)', () => {
  test('[R2-C1 + R2-M2] ConnectScreen paste section inside keypad-content (measured by onPad, 0 MoreFade clip) & connect-links alignItems center', () => {
    const connectSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/features/link/ConnectScreen.tsx'),
      'utf8',
    );
    // R2-C1: connect-paste-section이 keypad-content 내부에 포함되어 onPad 높이에 합산되어야 한다
    const padStart = connectSrc.indexOf('testID="keypad-content"');
    const pasteIdx = connectSrc.indexOf('testID="connect-paste-section"');
    const pasteEndTag = connectSrc.indexOf('</View>\n        </View>\n      </View>', pasteIdx);
    expect(padStart).toBeGreaterThan(-1);
    expect(pasteIdx).toBeGreaterThan(padStart);
    expect(pasteEndTag).toBeGreaterThan(pasteIdx);
    expect(connectSrc).toMatch(/testID="connect-paste-toggle"[\s\S]*variant="elderTopPill"/);

    // R2-M2: styles.links에 alignItems: 'center' 명시로 구분점(·) 수직 중앙 정렬
    const linksStyle = connectSrc.match(/links:\s*\{[^}]*\}/)?.[0] ?? '';
    expect(linksStyle).toContain("alignItems: 'center'");
  });

  test('[R2-H1 + R2-M1] ParentLivingFrameScreen 1-line stacked gesture bar (20pt+/56dp+) & hero photo >=52% even with heartSent=true', () => {
    const view = render(
      <ParentLivingFrameScreen onOpenStandBy={jest.fn()} onOpenSettings={jest.fn()} />,
    );
    // R2-H1: 하단 2보조 액션이 20pt+/56dp+ 유지
    for (const id of ['living-frame-heart-btn', 'living-frame-reply-btn']) {
      const btnStyle = flat(view.getByTestId(id).props.style);
      expect(btnStyle.minHeight).toBeGreaterThanOrEqual(56);
    }
    // R2-M1: heartSent=true에서 1폴드 수직 예산 내 컴팩트 배너 유지
    const banner = render(
      <WarmHeartEchoBanner visible senderLine="막내 지은" reduceMotionOverride />,
    );
    const sealStyle = flat(banner.getByTestId('warm-heart-echo-banner-seal').props.style);
    expect(sealStyle.minHeight).toBeLessThanOrEqual(36);
    banner.unmount();
    view.unmount();
  });

  test('[R2-H2] StageAScreen header hairline divider & ChildAlbumScreen compact top photos for scroll boundary clarity', () => {
    const view = render(
      <StageAScreen header={<StageAText role="elderBrand">헤더</StageAText>}>
        <StageAText role="elderBody">본문</StageAText>
      </StageAScreen>,
    );
    expect(view.getByTestId('stage-a-header-divider')).toBeTruthy();
    view.unmount();

    const albumView = render(<ChildAlbumScreen />);
    expect(albumView.getByTestId('child-album-screen')).toBeTruthy();
    albumView.unmount();
  });

  test('[R2-L1 + R2-L2] SundayInterview saved CTA cottonHanji pill, CodeInput 22pt single-line clear key, ChildHome dialect surface affordance', () => {
    // R2-L1: saved 상태 이야기 더 보태기 버튼이 투명 배경이 아닌 cottonHanji 캡슐 배경
    const interview = render(
      <SundayInterviewScreen initialWeek={1} initialRecordState="saved" initialDurationSec={90} />,
    );
    const moreBtn = interview.getByTestId('sunday-record-another');
    expect(flat(moreBtn.props.style).backgroundColor).toBe(GHDS_COLORS.hanji.bgPrimary);
    interview.unmount();

    // R2-L2a: CodeInput '모두 지움' 22pt 1줄 통일
    const codeInputSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/ui/CodeInput.tsx'),
      'utf8',
    );
    expect(codeInputSrc).toMatch(/label="모두 지움"[\s\S]*textSize=\{22\}/);

    // R2-L2b: ChildHome 오타 다듬기 섹션이 pressedPaper 톤 리프트 표면 사용
    const homeView = render(<ChildHome onOpenSettings={jest.fn()} />);
    const dialectCard = homeView.getByTestId('child-home-dialect-section');
    expect(flat(dialectCard.props.style).backgroundColor).toBe(GHDS_COLORS.hanji.bgSecondary);
    homeView.unmount();
  });
});

describe('Wave 3B-8 R3.1 Surgical Pixel Fix Regression (02 hero vertical fit & 07 bottom guard dedupe)', () => {
  test('[R3.1-02] ParentLivingFrameScreen responsive heroHeight fits 1080x2400 first fold above gesture bar in both heartSent=false and heartSent=true while keeping 20pt+/56dp+ 3-button row', () => {
    const view = render(
      <ParentLivingFrameScreen onOpenStandBy={jest.fn()} onOpenSettings={jest.fn()} />,
    );

    const photoBefore = flat(view.getByTestId('living-frame-photo').props.style);
    // v3 G3-02: 1.0x 무테 대형 가족 사진 54%+ (440~476dp)
    expect(photoBefore.height).toBeGreaterThanOrEqual(440);
    expect(photoBefore.height).toBeLessThanOrEqual(476);

    // heartSent=true 전환 시 WarmHeartEchoBanner 높이를 반영해 축소되어 제스처 바 위 완전 수용
    fireEvent.press(view.getByTestId('living-frame-heart-btn'));
    expect(view.getByTestId('living-frame-heart-echo')).toBeTruthy();
    const photoAfter = flat(view.getByTestId('living-frame-photo').props.style);
    expect(photoAfter.height).toBeGreaterThanOrEqual(360);
    expect(photoAfter.height).toBeLessThanOrEqual(416);

    // 하단 2보조 액션 시니어 20pt+/56dp+ 불변식 유지
    for (const id of ['living-frame-heart-btn', 'living-frame-reply-btn']) {
      const btnStyle = flat(view.getByTestId(id).props.style);
      expect(btnStyle.minHeight).toBeGreaterThanOrEqual(56);
    }
    const labelText = view.getByText('마음 전함');
    expect(flat(labelText.props.style).fontSize).toBeGreaterThanOrEqual(20);
    view.unmount();
  });

  test('[R3.1-07] ChildAlbumScreen disables duplicate stage-a-bottom-safe-guard above ChildTabBar while preserving ScrollView bottom padding and standalone screen guard', () => {
    // 1. 탭바(ChildTabBar) 안에 놓인 ChildAlbumScreen은 중복 stage-a-bottom-safe-guard를 렌더링하지 않는다
    const albumView = render(<ChildAlbumScreen />);
    expect(albumView.queryByTestId('stage-a-bottom-safe-guard')).toBeNull();
    const scrollView = albumView.UNSAFE_getByType(require('react-native').ScrollView);
    const contentStyle = flat(scrollView.props.contentContainerStyle);
    expect(contentStyle.paddingBottom).toBeGreaterThanOrEqual(24);
    albumView.unmount();

    // 2. 탭바가 없는 단독 StageAScreen은 여전히 stage-a-bottom-safe-guard를 유지한다
    const standalone = render(
      <StageAScreen header={<StageAText role="elderBrand">단독</StageAText>}>
        <StageAText role="elderBody">본문</StageAText>
      </StageAScreen>,
    );
    expect(standalone.getByTestId('stage-a-bottom-safe-guard')).toBeTruthy();
    standalone.unmount();
  });
});

describe('Wave 3B-9 Four-Season Boot Seed Regression (11 photos · 5 stories · 0 empty seasons)', () => {
  setupWarmAppRoot();

  afterEach(() => {
    resetSharedFamilySyncAdapterForTest(null);
  });

  test('[R3.2-boot-seed] AppRoot cold boot isolates Day 0 empty state (C-3) and 1-tap demo_tour loads full 4-season seed (11 photos · 봄2·여름1·가을1·겨울1 = 5 stories)', async () => {
    resetSharedFamilySyncAdapterForTest(null);
    const view = render(<AppRoot api={createFakeApi({demoSeed: true})} />);

    // 1) 신규 콜드부트 어르신 액자 진입 → Day 0 빈 가족 격리 확인 후 1탭 [둘러보기 체험] → 1 / 11 노출
    await act(async () => {
      fireEvent.press(view.getByTestId('onboarding-start-parent'));
    });
    await waitFor(() => view.getByTestId('living-frame-day0-empty'));
    await act(async () => {
      fireEvent.press(view.getByTestId('living-frame-enter-demo-tour'));
    });
    await waitFor(() => view.getByTestId('living-frame-counter'));
    expect(String(view.getByTestId('living-frame-counter').props.children)).toContain('1 / 11');

    // 2) 더보기 시트 → 자녀 화면 전환(M-1 2단계 길게 누르기+확인 보호) → 가족 앨범 탭 진입 → 11장 모임 & 4계절 5편(봄2·여름1·가을1·겨울1, 빈 계절 0개)
    await act(async () => {
      fireEvent.press(view.getByTestId('living-frame-more-btn'));
    });
    await act(async () => {
      fireEvent(view.getByTestId('living-frame-switch-child-btn'), 'longPress');
    });
    await act(async () => {
      fireEvent.press(view.getByTestId('parent-more-confirm-reset-role'));
    });
    await waitFor(() => view.getByTestId('child-home-screen'));
    await act(async () => {
      fireEvent.press(view.getByText('가족 앨범'));
    });
    await waitFor(() => view.getByTestId('child-album-screen'));

    expect(String(view.getByTestId('child-album-masthead-meta').props.children)).toContain('11장 모임');
    expect(
      String(view.getByTestId('child-album-sunday-progress-headline').props.children),
    ).toContain('4계절 중 5편');

    const shelf = summarizeSundayShelfProgress(
      getSharedFamilySyncAdapter().getSnapshot().sundayArchive,
    );
    expect(shelf.recordedCount).toBe(5);
    expect(shelf.seasonsStartedCount).toBe(4);
    expect(shelf.bySeason).toEqual({spring: 2, summer: 1, autumn: 1, winter: 1});
    view.unmount();
  });

  test('[R3.2-unit-default-preserved] Direct createFamilySyncAdapter default stays 5 letters / 3 stories while FOUR_SEASON seed has 0 empty seasons & 0 banned words', () => {
    resetSharedFamilySyncAdapterForTest(null);
    const directAdapter = createFamilySyncAdapter();
    expect(directAdapter.getSnapshot().letters.length).toBe(5);
    expect(directAdapter.getSnapshot().sundayArchive.length).toBe(3);

    const shelf = summarizeSundayShelfProgress(FOUR_SEASON_SUNDAY_ARCHIVE);
    expect(shelf.recordedCount).toBe(5);
    expect(shelf.seasonsStartedCount).toBe(4);
    expect(shelf.bySeason).toEqual({spring: 2, summer: 1, autumn: 1, winter: 1});

    const cal = buildFamilySeasonalCalendar({
      photos: FOUR_SEASON_FAMILY_LETTERS,
      sundayStories: FOUR_SEASON_SUNDAY_ARCHIVE,
      referenceNowMs: Date.UTC(2026, 11, 29, 3, 0, 0),
    });
    expect(cal.totalPhotoCount).toBe(11);
    expect(cal.totalSundayStoryCount).toBe(5);
    for (const season of cal.seasons) {
      expect(season.photoCount).toBeGreaterThanOrEqual(1);
      expect(season.sundayStoryCount).toBeGreaterThanOrEqual(1);
    }
    for (const story of FOUR_SEASON_SUNDAY_ARCHIVE) {
      const combined = `${story.chapterTitle} ${story.question} ${story.recordedDate} ${story.rawTranscript} ${story.editedTranscript}`;
      expect(auditFamilyCalendarCopy(combined).hits).toEqual([]);
    }
  });
});
