import React from 'react';
import {Dimensions, StyleSheet} from 'react-native';
import {act, fireEvent, render, within} from '@testing-library/react-native';
import {
  FOUR_SEASON_FAMILY_LETTERS,
  FOUR_SEASON_SUNDAY_ARCHIVE,
} from '../data/fourSeasonFamilySeed';
import {ParentLivingFrameScreen} from '../features/frame/ParentLivingFrameScreen';
import {ChildAlbumScreen} from '../features/home/ChildAlbumScreen';
import {ChildHome} from '../features/home/ChildHome';
import {ChildPrintStoreScreen} from '../features/home/ChildPrintStoreScreen';
import {FamilySeasonalCalendarSection} from '../features/home/FamilySeasonalCalendarSection';
import {SundayInterviewScreen} from '../features/interview/SundayInterviewScreen';
import {createFamilySyncAdapter} from '../features/sync/familySyncAdapter';
import {buildSundayChapterBookPreview} from '../shared/sundayStoryEngine';
import {MagazineSpreadModal} from '../ui/stageA/MagazineSpreadModal';

declare const __dirname: string;
const fs: {readFileSync(p: string, e: 'utf8'): string} = require('fs');
const path: {join(...p: string[]): string; resolve(...p: string[]): string} = require('path');

const SRC_ROOT = path.resolve(__dirname, '..');

function flat(style: unknown): Record<string, any> {
  return (StyleSheet.flatten(style as never) as Record<string, any>) ?? {};
}

function mockDims(width: number, height: number, fontScale: number) {
  return jest.spyOn(Dimensions, 'get').mockReturnValue({
    width,
    height,
    scale: 2.625,
    fontScale,
  });
}

describe('가화만사성 v4.1 (Round 2) Cold-Eye Gate P0-1~P0-6 + P1 + 트리셰이킹 회귀 테스트', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('[V4.1-P0-1] ParentLivingFrameScreen: 목소리 듣기 재생 시 인라인 Pause 보존 + 24바 파형 + 2줄 자막 + 하단 2액션 보존', async () => {
    mockDims(390, 844, 1.0);
    const view = render(
      <ParentLivingFrameScreen
        entries={FOUR_SEASON_FAMILY_LETTERS}
        onOpenStandBy={jest.fn()}
        onOpenVoiceReply={jest.fn()}
      />,
    );
    try {
      // 대기 상태: Play 버튼 + 24바 파형 + 하단 2액션
      const listenBtn = view.getByTestId('living-frame-listen-btn');
      expect(listenBtn.props.accessibilityLabel).toContain('목소리 듣기');
      expect(view.getByTestId('audio-player-waveform').children.length).toBe(24);
      expect(view.queryByTestId('living-frame-playing')).toBeNull();

      // 재생 전환: V4AudioPlayerBar 제자리 유지 + Pause 전환 + 하단 마음/답장 100% 보존
      await act(async () => {
        fireEvent.press(listenBtn);
      });
      expect(view.getByTestId('audio-player-bar')).toBeTruthy();
      expect(view.getByTestId('living-frame-listen-btn').props.accessibilityLabel).toContain(
        '목소리 멈추기',
      );
      expect(view.getByTestId('phosphor-react-native-pause-fill')).toBeTruthy();
      expect(view.getByTestId('living-frame-playing')).toBeTruthy();
      expect(view.getByTestId('audio-player-transcript').props.numberOfLines).toBe(2);
      expect(view.getByTestId('living-frame-heart-btn')).toBeTruthy();
      expect(view.getByTestId('living-frame-reply-btn')).toBeTruthy();

      // 일시정지 복귀
      await act(async () => {
        fireEvent.press(view.getByTestId('living-frame-listen-btn'));
      });
      expect(view.queryByTestId('living-frame-playing')).toBeNull();
      expect(view.getByTestId('phosphor-react-native-play-fill')).toBeTruthy();
    } finally {
      view.unmount();
    }
  });

  test('[V4.1-P0-2/P0-3] ParentLivingFrameScreen 1.5x/2.0x: 분수 1/11 비분리 · 행두 가운뎃점 0건 · 2.0x 사진 >= 300dp · 안전 하단 여백', () => {
    for (const scale of [1.5, 2.0]) {
      mockDims(360, 780, scale);
      const view = render(
        <ParentLivingFrameScreen
          entries={FOUR_SEASON_FAMILY_LETTERS}
          onOpenStandBy={jest.fn()}
          onOpenVoiceReply={jest.fn()}
        />,
      );
      try {
        const senderDate = String(view.getByTestId('living-frame-sender-date').props.children);
        const counter = String(view.getByTestId('living-frame-counter').props.children);
        expect(senderDate).not.toContain('1 / 11');
        expect(counter).toBe('1 / 11');
        expect(counter.startsWith('·')).toBe(false);
        expect(view.getByTestId('living-frame-counter').props.numberOfLines).toBe(1);

        const photoStyle = flat(view.getByTestId('living-frame-photo').props.style);
        expect(photoStyle.height).toBeGreaterThanOrEqual(300);

        // 1.5x/2.0x 모두 풀폭 적층으로 충분한 좌우 패딩 보장
        expect(flat(view.getByTestId('living-frame-gesture-bar').props.style).flexDirection).toBe(
          'column',
        );
      } finally {
        view.unmount();
      }
    }
  });

  test('[V4.1-P0-4] SundayInterviewScreen: v4.3 단순화(질문 음성 듣기 + 벡터 CaretRight + idle 과녁 제거)', () => {
    mockDims(390, 844, 1.0);
    const view = render(<SundayInterviewScreen initialWeek={1} initialRecordState="idle" />);
    try {
      expect(view.getByTestId('sunday-question-read-btn')).toBeTruthy();
      expect(view.queryByTestId('sunday-chapter-grid')).toBeNull();
      expect(view.getByTestId('phosphor-react-native-caret-right-bold')).toBeTruthy();
      expect(view.queryByText(/다른 질문 듣기 ›/)).toBeNull();
      // idle 상태에서는 동심원 과녁 링 대신 깔끔한 마이크 아이콘 배지 표시
      expect(view.queryByTestId('sunday-amber-breath-ring-layer-0')).toBeNull();
      const idleBadge = view.getByTestId('sunday-amber-breath-ring-static');
      expect(within(idleBadge).getByTestId('phosphor-react-native-microphone-duotone')).toBeTruthy();
    } finally {
      view.unmount();
    }
  });

  test('[V4.1-P0-5] ChildAlbumScreen & FamilySeasonalCalendarSection: 실제 가족 사진 썸네일 카드 + 단일 선택 문법 + 총 16기록 정합', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const album = render(<ChildAlbumScreen syncAdapter={adapter} />);
    try {
      // 상단 서브타이틀에 사진 + 일요 구술 합산(총 16기록) 명시
      expect(album.getByText(/총 16기록/)).toBeTruthy();
    } finally {
      album.unmount();
    }

    const cal = render(
      <FamilySeasonalCalendarSection
        syncAdapter={adapter}
        referenceNowMs={Date.UTC(2027, 0, 1, 3, 0, 0)}
      />,
    );
    try {
      // 통일된 숫자 표기(겨울 7, 12월 7) & 단일 플랫 테라코타 선택(#762A18, elevation 0)
      expect(cal.getByText('겨울 7')).toBeTruthy();
      expect(cal.getByText('12월 7')).toBeTruthy();
      const winterChipStyle = flat(cal.getByTestId('seasonal-calendar-season-winter').props.style);
      const decChipStyle = flat(cal.getByTestId('seasonal-calendar-month-12').props.style);
      expect(winterChipStyle.backgroundColor).toBe('#762A18');
      expect(decChipStyle.backgroundColor).toBe('#762A18');
      expect(winterChipStyle.elevation).toBe(0);
      expect(decChipStyle.elevation).toBe(0);

      // 실제 사진 썸네일 미리보기 카드 렌더링 확인 (1쪽 표지 · 3쪽 펼침면, 2쪽 차례는 깔끔한 차례 카드)
      expect(cal.getByTestId('seasonal-calendar-slot-1-photo')).toBeTruthy();
      expect(cal.queryByTestId('seasonal-calendar-slot-2-photo')).toBeNull();
      expect(cal.getByTestId('seasonal-calendar-slot-3-photo')).toBeTruthy();
    } finally {
      cal.unmount();
    }
  });

  test('[V4.1-P0-6 & P1] ChildHome(CTA 하단 여백 >= 24dp · 중복 아이콘 제거 · 벡터 CaretRight), ChildPrintStore(3열 스펙 스트립), MagazineSpreadModal(풀스크린 불투명 · 중복 쪽수 정리)', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const home = render(
      <ChildHome syncAdapter={adapter} onOpenSettings={jest.fn()} onInviteFamily={jest.fn()} />,
    );
    try {
      // 헤더 초대/설정 동일 pill 문법
      const inviteStyle = flat(home.getByTestId('child-home-invite-btn').props.style);
      const settingsStyle = flat(home.getByTestId('child-home-settings-btn').props.style);
      expect(inviteStyle.backgroundColor).toBe(settingsStyle.backgroundColor);
      expect(inviteStyle.elevation).toBe(0);
      expect(settingsStyle.elevation).toBe(0);

      // 중복 사진첩 아이콘 제거 & 오타 다듬기 텍스트 › 제거
      expect(home.queryByTestId('child-home-toolbar-photo-btn')).toBeNull();
      expect(home.queryByText(/오타 다듬기 ›/)).toBeNull();
      expect(flat(home.getByTestId('child-home-submit-btn').props.style).elevation).toBe(0);
    } finally {
      home.unmount();
    }

    // ChildPrintStore: 3열 에디토리얼 스펙 스트립 + elevation 0
    const print = render(<ChildPrintStoreScreen syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    try {
      const strip = print.getByTestId('print-spec-inline');
      expect(flat(strip.props.style).elevation).toBe(0);
      expect(within(strip).getByText('A5 16쪽')).toBeTruthy();
      expect(within(strip).getByText('코튼 한지 · QR')).toBeTruthy();
      expect(within(strip).getByText('₩14,900')).toBeTruthy();
      expect(flat(print.getByTestId('print-open-spread-preview').props.style).elevation).toBe(0);
    } finally {
      print.unmount();
    }

    // MagazineSpreadModal: 풀스크린 불투명 배경(탭바 누출 0px) + 4중 쪽수 중복 정리
    const doc = buildSundayChapterBookPreview(FOUR_SEASON_SUNDAY_ARCHIVE, {
      selectedWeek: 11,
      familyName: '박영자 어머니 가족',
      issueLabel: '2026년 12월호',
      photos: FOUR_SEASON_FAMILY_LETTERS,
    }).magazineDocument;
    const modal = render(
      <MagazineSpreadModal visible document={doc} initialSpreadIndex={0} onClose={jest.fn()} />,
    );
    try {
      const scrimStyle = flat(modal.getByTestId('magazine-spread-modal').props.style);
      expect(scrimStyle.backgroundColor).toBe('#F5EFE6');
      expect(String(modal.getByTestId('magazine-spread-meta').props.children)).toBe(
        '사진 11장 · 음성 QR 12개',
      );
      expect(String(modal.getByTestId('magazine-folio-page-1').props.children)).toBe('표지');
      expect(String(modal.getByTestId('magazine-spread-indicator').props.children)).toBe('1 / 16쪽');
    } finally {
      modal.unmount();
    }
  });

  test('[V4.1-BUNDLE] phosphor-react-native/src/icons/* 트리셰이킹 서브패스 임포트 확인 (전체 배럴 런타임 임포트 0건)', () => {
    const iconSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'components/icons/HybridEditorialIcons.tsx'),
      'utf8',
    );
    expect(iconSrc).toContain("from 'phosphor-react-native/src/icons/BookOpenText'");
    expect(iconSrc).toContain("from 'phosphor-react-native/src/icons/FrameCorners'");
    expect(iconSrc).toContain("from 'phosphor-react-native/src/icons/ImageSquare'");
    // 런타임 값 임포트가 배럴 'phosphor-react-native'를 끌고 오지 않음 (import type만 허용)
    expect(iconSrc).not.toMatch(/^import\s+\{[^}]*\}\s+from\s+'phosphor-react-native';/m);
  });

  test('[V4.1b-FIX1] ParentLivingFrameScreen 1.0x: 재생 시 heroHeight 76dp 탄력 축소(대기 레이아웃 불변) & 하단 액션 보존', async () => {
    mockDims(390, 844, 1.0);
    const view = render(
      <ParentLivingFrameScreen
        entries={FOUR_SEASON_FAMILY_LETTERS}
        onOpenStandBy={jest.fn()}
        onOpenVoiceReply={jest.fn()}
      />,
    );
    try {
      const idleHeight = flat(view.getByTestId('living-frame-photo').props.style).height;
      expect(idleHeight).toBeGreaterThanOrEqual(440);
      expect(idleHeight).toBeLessThanOrEqual(476);

      // 재생 전환 시 76dp 탄력 축소 (Math.max(240, idleHeight - 76))
      await act(async () => {
        fireEvent.press(view.getByTestId('living-frame-listen-btn'));
      });
      const playingHeight = flat(view.getByTestId('living-frame-photo').props.style).height;
      expect(playingHeight).toBe(Math.max(240, idleHeight - 76));
      expect(view.getByTestId('living-frame-heart-btn')).toBeTruthy();
      expect(view.getByTestId('living-frame-reply-btn')).toBeTruthy();

      // 정지 시 대기 높이 원복
      await act(async () => {
        fireEvent.press(view.getByTestId('living-frame-listen-btn'));
      });
      expect(flat(view.getByTestId('living-frame-photo').props.style).height).toBe(idleHeight);
    } finally {
      view.unmount();
    }
  });

  test('[V4.1b-FIX2] ParentLivingFrameScreen 1.5x: 초기 폴드 여유 확보를 위해 heroHeight 36dp 축소(<= 344dp)', () => {
    mockDims(411, 914, 1.5);
    const view = render(
      <ParentLivingFrameScreen
        entries={FOUR_SEASON_FAMILY_LETTERS}
        onOpenStandBy={jest.fn()}
        onOpenVoiceReply={jest.fn()}
      />,
    );
    try {
      const photo15H = flat(view.getByTestId('living-frame-photo').props.style).height;
      expect(photo15H).toBeGreaterThanOrEqual(284);
      expect(photo15H).toBeLessThanOrEqual(344);
    } finally {
      view.unmount();
    }
  });

  test('[V4.1b-FIX3] ParentLivingFrameScreen 1.0x/1.5x/2.0x: ScrollView 바깥 최하단 불투명 한지(#F5EFE6) SafeArea 가드 배치', () => {
    for (const scale of [1.0, 1.5, 2.0]) {
      mockDims(390, 844, scale);
      const view = render(
        <ParentLivingFrameScreen
          entries={FOUR_SEASON_FAMILY_LETTERS}
          onOpenStandBy={jest.fn()}
          onOpenVoiceReply={jest.fn()}
        />,
      );
      try {
        const guard = view.getByTestId('living-frame-bottom-safe-guard');
        const guardStyle = flat(guard.props.style);
        expect(guardStyle.backgroundColor).toBe('#F5EFE6');
        expect(guardStyle.minHeight).toBeGreaterThanOrEqual(16);

        // ScrollView 내부가 아니라 바깥에 배치되어 스크롤 콘텐츠의 제스처 바 관통을 원천 차단
        const scrollView = view.getByTestId('parent-living-frame');
        expect(within(scrollView).queryByTestId('living-frame-bottom-safe-guard')).toBeNull();
      } finally {
        view.unmount();
      }
    }
  });

  test('[V4.1b-FIX4] FamilySeasonalCalendarSection: 1·3·4·5쪽 V4AlbumSlotCard에 서로 다른 4장의 번들 가족 사진 중복 없이 배정(2쪽 차례 제외)', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const cal = render(
      <FamilySeasonalCalendarSection
        syncAdapter={adapter}
        referenceNowMs={Date.UTC(2027, 0, 1, 3, 0, 0)}
      />,
    );
    try {
      expect(cal.queryByTestId('seasonal-calendar-slot-2-photo')).toBeNull();
      const slotSources = [1, 3, 4, 5].map(page =>
        cal.getByTestId(`seasonal-calendar-slot-${page}-photo`).props.source,
      );
      for (const src of slotSources) {
        expect(src).toBeTruthy();
      }
      expect(new Set(slotSources).size).toBe(4);
    } finally {
      cal.unmount();
    }
  });
});
