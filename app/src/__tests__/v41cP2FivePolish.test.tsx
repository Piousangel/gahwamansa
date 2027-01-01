import React from 'react';
import {Dimensions, StyleSheet} from 'react-native';
import {render, within} from '@testing-library/react-native';
import {
  FOUR_SEASON_FAMILY_LETTERS,
  FOUR_SEASON_SUNDAY_ARCHIVE,
} from '../data/fourSeasonFamilySeed';
import {HYBRID_ASSETS} from '../data/stageADemoData';
import {ParentLivingFrameScreen} from '../features/frame/ParentLivingFrameScreen';
import {ChildAlbumScreen} from '../features/home/ChildAlbumScreen';
import {ChildHome} from '../features/home/ChildHome';
import {ChildPrintStoreScreen} from '../features/home/ChildPrintStoreScreen';
import {SundayInterviewScreen} from '../features/interview/SundayInterviewScreen';
import {RoleSelect, resetFirstScreenMotion} from '../features/link/RoleSelect';
import {createFamilySyncAdapter} from '../features/sync/familySyncAdapter';
import {
  applyMilestoneCoverToMagazine,
  buildMilestoneBookletCoverSpec,
} from '../shared/milestoneBookletCovers';
import {buildSundayChapterBookPreview} from '../shared/sundayStoryEngine';
import {MagazineSpreadModal} from '../ui/stageA/MagazineSpreadModal';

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
    return raw.map(item => (typeof item === 'string' || typeof item === 'number' ? String(item) : '')).join('').replace(/\u2060/g, '');
  }
  return '';
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) {
    return 0;
  }
  return haystack.split(needle).length - 1;
}

describe('가화만사성 v4.1c — P2 미세 마감 5건 Fail-Before-Fix 회귀 테스트', () => {
  beforeEach(() => {
    resetFirstScreenMotion();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('[V4.1c-P2-1] ChildHome: CTA 하단 여백 >= 20dp · 슬림 리본 · 엄마 답장 인용구 고아 줄바꿈 완화', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const view = render(
      <ChildHome syncAdapter={adapter} onOpenSettings={jest.fn()} onInviteFamily={jest.fn()} />,
    );
    try {
      // 1) CTA 래퍼가 하단 탭바 헤어라인과 >= 20dp 여백을 확보
      const ctaWrap = view.getByTestId('child-home-cta-wrap');
      const ctaWrapStyle = flat(ctaWrap.props.style);
      expect(ctaWrapStyle.paddingBottom).toBeGreaterThanOrEqual(20);

      // 2) 미검수 리본이 과도한 수직 패딩을 제거해 첫 화면 CTA 하단 숨통 확보
      const dialectRibbonStyle = flat(view.getByTestId('child-home-dialect-section').props.style);
      expect(dialectRibbonStyle.paddingVertical).toBeLessThanOrEqual(8);

      // 3) 엄마 답장 인용구: 1단어 고아 줄바꿈("고맙다" 단독 줄) 방지 균형 줄바꿈
      const quoteText = extractText(view.getByTestId('child-home-reply-quote'));
      expect(quoteText).toContain('\n');
      const lines = quoteText.split('\n').map(l => l.trim());
      expect(lines).toHaveLength(2);
      expect(lines[1].split(/\s+/).length).toBeGreaterThanOrEqual(2);
    } finally {
      view.unmount();
    }
  });

  test('[V4.1c-P2-2] ChildHome 오타 다듬기 배너 & 내비게이션 화살표: 닫힌 삼각형(duotone/fill/play) 0건 · 열린 CaretRight(bold) 통일', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const home = render(
      <ChildHome syncAdapter={adapter} onOpenSettings={jest.fn()} onInviteFamily={jest.fn()} />,
    );
    try {
      const dialectBtn = home.getByTestId('child-home-dialect-toggle');
      // v41-05(다른 질문 듣기 >)와 100% 동일한 열린 CaretRight(bold) 사용
      expect(within(dialectBtn).getByTestId('phosphor-react-native-caret-right-bold')).toBeTruthy();
      // 닫힌 삼각형(duotone/fill) 및 재생(Play) 아이콘 절대 미사용
      expect(within(dialectBtn).queryByTestId('phosphor-react-native-caret-right-duotone')).toBeNull();
      expect(within(dialectBtn).queryByTestId('phosphor-react-native-caret-right-fill')).toBeNull();
      expect(within(dialectBtn).queryByTestId('phosphor-react-native-play-fill')).toBeNull();
      expect(within(dialectBtn).queryByTestId('phosphor-react-native-play-duotone')).toBeNull();
    } finally {
      home.unmount();
    }

    // ChildPrintStore의 `계절별 기록 보기` 내비 화살표도 동일하게 열린 CaretRight(bold) 보장
    const print = render(<ChildPrintStoreScreen syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    try {
      const seasonalLink = print.getByTestId('print-open-seasonal-calendar-link');
      expect(within(seasonalLink).getByTestId('phosphor-react-native-caret-right-bold')).toBeTruthy();
      expect(within(seasonalLink).queryByTestId('phosphor-react-native-caret-right-duotone')).toBeNull();
    } finally {
      print.unmount();
    }
  });

  test('[V4.1c-P2-3] 자녀 3탭 설정·초대 & SundayInterview 헤더: 무테두리 소프트 린넨 틴트 필(#EFE7DC · borderWidth 0 · elevation 0 · radius 12) 100% 통일', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const home = render(
      <ChildHome syncAdapter={adapter} onOpenSettings={jest.fn()} onInviteFamily={jest.fn()} />,
    );
    const album = render(<ChildAlbumScreen syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    const print = render(<ChildPrintStoreScreen syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    const sunday = render(
      <SundayInterviewScreen initialWeek={1} onBack={jest.fn()} onOpenArchive={jest.fn()} />,
    );
    const living = render(
      <ParentLivingFrameScreen
        entries={FOUR_SEASON_FAMILY_LETTERS}
        onOpenStandBy={jest.fn()}
        onOpenVoiceReply={jest.fn()}
      />,
    );
    try {
      const childButtons = [
        home.getByTestId('child-home-invite-btn'),
        home.getByTestId('child-home-settings-btn'),
        album.getByTestId('child-album-settings-btn'),
        print.getByTestId('print-settings-btn'),
      ];
      for (const btn of childButtons) {
        const st = flat(btn.props.style);
        expect(st.backgroundColor).toBe('#EFE7DC');
        expect(st.borderWidth).toBe(0);
        expect(st.elevation).toBe(0);
        expect(st.borderRadius).toBe(12);
        expect(st.minHeight).toBe(40);
      }

      // 자녀 3탭 설정 버튼 아이콘 GearSix(16, regular) 동일 확인
      for (const btn of [
        home.getByTestId('child-home-settings-btn'),
        album.getByTestId('child-album-settings-btn'),
        print.getByTestId('print-settings-btn'),
      ]) {
        const gear = within(btn).getByTestId('phosphor-react-native-gear-six-regular');
        expect(gear).toBeTruthy();
      }

      // 어르신 헤더(ParentLivingFrame + SundayInterview) 무테두리 소프트 린넨 틴트 필 100% 일관화
      const elderHeaderButtons = [
        living.getByTestId('living-frame-standby-btn'),
        living.getByTestId('living-frame-more-btn'),
        sunday.getByTestId('sunday-back-btn'),
        sunday.getByTestId('sunday-archive-btn'),
      ];
      for (const btn of elderHeaderButtons) {
        const st = flat(btn.props.style);
        expect(st.backgroundColor).toBe('#EFE7DC');
        expect(st.borderWidth).toBe(0);
        expect(st.elevation).toBe(0);
        expect(st.borderRadius).toBe(12);
      }
    } finally {
      home.unmount();
      album.unmount();
      print.unmount();
      sunday.unmount();
      living.unmount();
    }
  });

  test('[V4.1c-P2-4] MagazineSpreadModal p.1 표지(일반 + 기념일): 중복 제목·문구 0건 · 연월/권호 동적 아이브로우 · 1/16쪽 및 풀스크린 유지', () => {
    const standardDoc = buildSundayChapterBookPreview(FOUR_SEASON_SUNDAY_ARCHIVE, {
      selectedWeek: 11,
      familyName: '박영자 어머니 가족',
      issueLabel: '2026년 12월호',
      photos: FOUR_SEASON_FAMILY_LETTERS,
    }).magazineDocument;

    const modal = render(
      <MagazineSpreadModal
        visible
        document={standardDoc}
        initialSpreadIndex={0}
        onClose={jest.fn()}
      />,
    );
    try {
      const folioLabel = extractText(modal.getByTestId('magazine-folio-label-1'));
      const folioPage = extractText(modal.getByTestId('magazine-folio-page-1'));
      const editionMark = extractText(modal.getByTestId('magazine-cover-edition-mark'));
      const coverTitle = extractText(modal.getByTestId('magazine-cover-title'));

      // 상단 플레이트 메타: 좌 `가화만사성`(아카이브/월간 소식지 반복 0건) · 우 `표지`
      expect(folioLabel).toBe('가화만사성');
      expect(folioLabel).not.toContain('월간 소식지');
      expect(folioLabel).not.toContain('아카이브');
      expect(folioPage).toBe('표지');

      // 갈색 아이브로우: 연월·권호 메타 동적 바인딩 (가족명 반복 0건)
      expect(editionMark).toBe('2026년 12월호 · 제1권');
      expect(editionMark).not.toContain('박영자 어머니 가족');

      // 메인 Display 제목: 가족명 1회, 월간 소식지 1회
      expect(coverTitle).toBe('박영자 어머니 가족 월간 소식지');
      const combinedHeader = `${folioLabel} | ${editionMark} | ${coverTitle}`;
      expect(countOccurrences(combinedHeader, '박영자 어머니 가족')).toBe(1);
      expect(countOccurrences(combinedHeader, '월간 소식지')).toBe(1);

      // 풀스크린 불투명 배경 & 하단 1 / 16쪽 단일 표기 유지
      expect(flat(modal.getByTestId('magazine-spread-modal').props.style).backgroundColor).toBe(
        '#F5EFE6',
      );
      expect(extractText(modal.getByTestId('magazine-spread-indicator'))).toBe('1 / 16쪽');
    } finally {
      modal.unmount();
    }

    // 기념일 마일스톤 표지(설날)도 상단 '특별판' 중복 제거 검증
    const seollalDoc = applyMilestoneCoverToMagazine(
      standardDoc,
      buildMilestoneBookletCoverSpec('seollal', {
        familyName: '박영자 어머니 가족',
        year: 2027,
      }),
    );
    const msModal = render(
      <MagazineSpreadModal
        visible
        document={seollalDoc}
        initialSpreadIndex={0}
        onClose={jest.fn()}
      />,
    );
    try {
      const msFolio = extractText(msModal.getByTestId('magazine-folio-label-1'));
      const msBadge = extractText(msModal.getByTestId('magazine-cover-milestone-badge'));
      const msEdition = extractText(msModal.getByTestId('magazine-cover-edition-mark'));
      expect(msFolio).toBe('가화만사성');
      expect(msFolio).not.toContain('특별판');
      expect(msBadge).toContain('설날 특별판');
      expect(msEdition).not.toContain('설날 특별판');
    } finally {
      msModal.unmount();
    }
  });

  test('[V4.1c-P2-5] ChildPrintStoreScreen: V4FamilyBookMockup 실제 가족 사진 2장 차별화(스톡 재사용 탈피 · elevation 0 · 296~308dp) & RoleSelect 원형 보존', () => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({
      width: 390,
      height: 844,
      scale: 2.625,
      fontScale: 1.0,
    });
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const print = render(<ChildPrintStoreScreen syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    const role = render(<RoleSelect onChoose={jest.fn()} />);
    try {
      // 1) ChildPrintStoreScreen 히어로가 V4FamilyBookMockup(따뜻한 린넨 매트 + 펼침면 2쪽 + 실제 가족 사진 2장)으로 렌더
      const mat = print.getByTestId('print-magazine-photo');
      const matStyle = flat(mat.props.style);
      expect(matStyle.backgroundColor).toBe('#EBE2D5');
      expect(matStyle.borderRadius).toBe(16);
      expect(matStyle.elevation).toBe(0);
      expect(matStyle.height).toBeGreaterThanOrEqual(296);
      expect(matStyle.height).toBeLessThanOrEqual(308);

      const spread = print.getByTestId('v4-family-book-spread');
      expect(flat(spread.props.style).elevation).toBe(0);
      expect(print.getByTestId('v4-family-book-spine')).toBeTruthy();

      const leftPhoto = print.getByTestId('v4-family-book-photo-left');
      const rightPhoto = print.getByTestId('v4-family-book-photo-right');
      expect(leftPhoto.props.source).toBeTruthy();
      expect(rightPhoto.props.source).toBeTruthy();
      // 서로 다른 실제 가족 사진 2장이며 첫 화면 스톡 책자 사진(photoPhotobookStill)을 재사용하지 않음
      expect(leftPhoto.props.source).not.toBe(rightPhoto.props.source);
      expect(leftPhoto.props.source).not.toBe(HYBRID_ASSETS.photoPhotobookStill);
      expect(rightPhoto.props.source).not.toBe(HYBRID_ASSETS.photoPhotobookStill);

      // 2) 첫 화면 RoleSelectScreen의 스톡 책자 사진은 원형 유지
      const welcomeHero = role.getByTestId('welcome-hero-photo');
      expect(welcomeHero).toBeTruthy();
      const welcomeImg = welcomeHero.findByType(require('react-native').Image);
      expect(welcomeImg.props.source).toBe(HYBRID_ASSETS.photoPhotobookStill);
    } finally {
      print.unmount();
      role.unmount();
    }
  });
});
