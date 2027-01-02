import React from 'react';
import {StyleSheet, View} from 'react-native';
import {act, fireEvent, render, within} from '@testing-library/react-native';
import {ChildTabBar} from '../app/ChildChrome';
import {
  HYBRID_EDITORIAL_ICON_NAMES,
  HybridIcon,
} from '../components/icons/HybridEditorialIcons';
import {
  FOUR_SEASON_FAMILY_LETTERS,
  FOUR_SEASON_SUNDAY_ARCHIVE,
} from '../data/fourSeasonFamilySeed';
import {ParentLivingFrameScreen} from '../features/frame/ParentLivingFrameScreen';
import {StandByDeskFrameView} from '../features/frame/StandByDeskFrameView';
import {ChildHome} from '../features/home/ChildHome';
import {RoleSelect, resetFirstScreenMotion} from '../features/link/RoleSelect';
import {createFamilySyncAdapter} from '../features/sync/familySyncAdapter';
import {
  configureSharedFamilySyncAdapter,
  resetSharedFamilySyncAdapterForTest,
} from '../lib/syncConfig';
import {
  applyMilestoneCoverToMagazine,
  buildMilestoneBookletCoverSpec,
} from '../shared/milestoneBookletCovers';
import {buildSundayChapterBookPreview} from '../shared/sundayStoryEngine';
import {BrandSymbol} from '../ui/assets/brandSymbol';
import {V4SlidingTabBar} from '../ui/hybrid/V4SlidingTabBar';
import {V4SwipePhotoGallery} from '../ui/hybrid/V4SwipePhotoGallery';
import {VoiceWaveformBars} from '../ui/hybrid/VoiceWaveformBars';
import {MagazineSpreadModal} from '../ui/stageA/MagazineSpreadModal';
import {AmberBreathRing} from '../ui/tactile/AmberBreathRing';
import {HanjiSpreadTransitionView} from '../ui/tactile/HanjiSpreadTransitionView';

declare const __dirname: string;
const fs: {readFileSync(p: string, e: 'utf8'): string} = require('fs');
const path: {join(...p: string[]): string; resolve(...p: string[]): string} = require('path');

const RN = require('react-native');
const SRC_ROOT = path.resolve(__dirname, '..');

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

describe('가화만사성 v4 6대 UI/모션 OSS 크래프트 전면 재건 회귀 테스트', () => {
  beforeEach(() => {
    resetFirstScreenMotion();
  });

  afterEach(() => {
    resetSharedFamilySyncAdapterForTest(null);
    jest.restoreAllMocks();
  });

  test('[V4-AXIS1] phosphor-react-native 전면 교체 & 구형 수작업 raw SVG 0건 & 벡터 BrandSymbol 업그레이드', () => {
    const iconsSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'components/icons/HybridEditorialIcons.tsx'),
      'utf8',
    );
    expect(iconsSrc).toContain("from 'phosphor-react-native'");
    expect(iconsSrc).not.toContain('viewBox="0 0 28 28"');
    expect(iconsSrc).not.toContain('react-native-svg');

    const primSrc = fs.readFileSync(path.join(SRC_ROOT, 'ui/stageA/Primitives.tsx'), 'utf8');
    expect(primSrc).not.toContain('<Svg');

    // phosphor fill / duotone / regular 전 아이콘 렌더링 검증
    for (const name of HYBRID_EDITORIAL_ICON_NAMES) {
      const v = render(<HybridIcon name={name} weight="duotone" testID={`v4-ico-${name}`} />);
      expect(v.getByTestId(`v4-ico-${name}`)).toBeTruthy();
      v.unmount();
    }

    // 정밀 기하학 매화·책장 벡터 BrandSymbol + onLoad 인계 확인
    const onLoad = jest.fn();
    const sym = render(<BrandSymbol size={46} onLoad={onLoad} />);
    const symNode = sym.getByTestId('brand-symbol', {includeHiddenElements: true});
    expect(symNode).toBeTruthy();
    fireEvent(symNode, 'load');
    expect(onLoad).toHaveBeenCalledTimes(1);
    sym.unmount();
  });

  test('[V4-AXIS2/3] RoleSelect: -0.03em Display 타이포 · 스쿼클 버튼(radius 18, 1px 림) · 따뜻한 한지/테라코타 팔레트 보존', () => {
    mockDims(390, 844, 1.0);
    const view = render(<RoleSelect onChoose={jest.fn()} />);
    try {
      const headlineStyle = flat(view.getByTestId('intro-title').props.style);
      expect(headlineStyle.fontSize).toBe(32);
      expect(headlineStyle.letterSpacing).toBeCloseTo(-0.96, 2);
      expect(headlineStyle.lineHeight / headlineStyle.fontSize).toBeGreaterThanOrEqual(1.22);
      expect(headlineStyle.lineHeight / headlineStyle.fontSize).toBeLessThanOrEqual(1.28);

      const parentStyle = flat(view.getByTestId('onboarding-start-parent').props.style);
      expect(parentStyle.borderRadius).toBe(14);
      expect(parentStyle.borderWidth).toBe(1);
      expect(parentStyle.elevation).toBe(0);
      expect(parentStyle.backgroundColor).toBe('#762A18');

      const childStyle = flat(view.getByTestId('onboarding-start-child').props.style);
      expect(childStyle.borderRadius).toBe(14);
      expect(childStyle.borderWidth).toBe(1);
      expect(childStyle.elevation).toBe(0);
      expect(childStyle.backgroundColor).toBe('#EBE2D5');
    } finally {
      view.unmount();
    }
  });

  test('[V4-AXIS3/6] ParentLivingFrameScreen: 사진 위 ←/→ 오버레이 0건 · 독립 오디오 플레이어 바 + 분리 0.85x + OLED 동기화 + 1.5x/2.0x 안전', () => {
    const shared = configureSharedFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
    });
    const dimsSpy = mockDims(390, 844, 1.0);
    const pair = render(
      <View>
        <ParentLivingFrameScreen
          entries={FOUR_SEASON_FAMILY_LETTERS}
          onOpenStandBy={jest.fn()}
          onOpenVoiceReply={jest.fn()}
        />
        <StandByDeskFrameView clockLabel="오전 9:12" onExitStandBy={jest.fn()} />
      </View>,
    );
    try {
      // 1) 사진 위 오버레이 화살표 0건 (이전/다음 버튼은 사진 밖 메타 행에 배치)
      const photoSwipe = pair.getByTestId('living-frame-photo-swipe');
      expect(within(photoSwipe).queryByTestId('living-frame-prev')).toBeNull();
      expect(within(photoSwipe).queryByTestId('living-frame-next')).toBeNull();
      const metaNav = pair.getByTestId('living-frame-meta-nav');
      expect(within(metaNav).getByTestId('living-frame-prev')).toBeTruthy();
      expect(within(metaNav).getByTestId('living-frame-next')).toBeTruthy();
      expect(within(metaNav).getByTestId('living-frame-sender-date')).toBeTruthy();
      expect(within(metaNav).getByTestId('living-frame-counter')).toBeTruthy();
      // v4.1 P1: 1/11과 불일치하던 8개 도트 제거
      expect(within(metaNav).queryByTestId('living-frame-dots')).toBeNull();

      // 2) 독립 코튼 오디오 플레이어 바(#FCF9F3, radius 16, 1px 림, elevation 0) + 분리된 0.85x 또렷 토글
      const audioBar = pair.getByTestId('audio-player-bar');
      const barStyle = flat(audioBar.props.style);
      expect(barStyle.backgroundColor).toBe('#FCF9F3');
      expect(barStyle.borderRadius).toBe(16);
      expect(barStyle.borderWidth).toBe(1);
      expect(barStyle.elevation).toBe(0);
      expect(within(audioBar).getByTestId('living-frame-listen-btn')).toBeTruthy();
      expect(within(audioBar).getByTestId('audio-player-waveform')).toBeTruthy();
      const clarityToggle = within(audioBar).getByTestId('living-frame-clarity-toggle');
      expect(flat(clarityToggle.props.style).borderRadius).toBe(12);
      expect(flat(clarityToggle.props.style).minHeight).toBeGreaterThanOrEqual(48);

      // 3) elderAudioClarityPref OLED 양방향 동기화 유지
      expect(shared.getSnapshot().elderAudioClarityPref).toBe(false);
      act(() => {
        fireEvent.press(clarityToggle);
      });
      expect(shared.getSnapshot().elderAudioClarityPref).toBe(true);
      expect(flat(pair.getByTestId('living-frame-clarity-toggle').props.style).backgroundColor).toBe(
        '#762A18',
      );
      expect(pair.getByText('0.85x 또렷 · 자동 넘김 1분')).toBeTruthy();

      // 4) 하단 2보조 액션 스쿼클 린넨(radius 14, #EBE2D5, 1px 림, elevation 0, 56dp+)
      const heartStyle = flat(pair.getByTestId('living-frame-heart-btn').props.style);
      const replyStyle = flat(pair.getByTestId('living-frame-reply-btn').props.style);
      expect(heartStyle.borderRadius).toBe(14);
      expect(heartStyle.backgroundColor).toBe('#EBE2D5');
      expect(heartStyle.borderWidth).toBe(1);
      expect(heartStyle.elevation).toBe(0);
      expect(heartStyle.minHeight).toBeGreaterThanOrEqual(56);
      expect(replyStyle.borderRadius).toBe(14);
      expect(replyStyle.elevation).toBe(0);
      expect(replyStyle.minHeight).toBeGreaterThanOrEqual(56);
    } finally {
      pair.unmount();
    }

    // 5) 1.5x & 2.0x 대형 폰트 안전 확인 (v4.1 P0-2/P0-3: 1.45x 이상 풀폭 적층)
    for (const scale of [1.5, 2.0]) {
      dimsSpy.mockReturnValue({width: 390, height: 844, scale: 2.625, fontScale: scale});
      const v = render(<ParentLivingFrameScreen entries={FOUR_SEASON_FAMILY_LETTERS} />);
      expect(v.getByTestId('audio-player-bar')).toBeTruthy();
      expect(flat(v.getByTestId('living-frame-gesture-bar').props.style).flexDirection).toBe(
        'column',
      );
      v.unmount();
    }
  });

  test('[V4-AXIS4] ChildHome: 10초 목소리 인라인 컴포저 툴바 분리 · 슬림 주제 칩(36px, radius 12) + 우측 페이드 마스크', async () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const view = render(<ChildHome syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    try {
      // 1) 컴포저 카드(#FCF9F3, radius 16, 1px 림, elevation 0) + 인라인 툴바(10초 목소리 + N/80자 · 중복 사진 아이콘 제거)
      const composer = view.getByTestId('child-home-composer');
      expect(flat(composer.props.style).backgroundColor).toBe('#FCF9F3');
      expect(flat(composer.props.style).borderRadius).toBe(16);
      expect(flat(composer.props.style).borderWidth).toBe(1);
      expect(flat(composer.props.style).elevation).toBe(0);

      const toolbar = view.getByTestId('child-home-composer-toolbar');
      const voiceBtn = within(toolbar).getByTestId('child-home-voice-toolbar-btn');
      expect(within(toolbar).queryByTestId('child-home-toolbar-photo-btn')).toBeNull();
      expect(String(view.getByTestId('child-home-memo-count').props.children)).toMatch(/^\d+\/80자$/);
      expect(voiceBtn.props.accessibilityState?.selected).toBe(true);

      await act(async () => {
        fireEvent.press(voiceBtn);
      });
      expect(view.getByTestId('child-home-voice-toolbar-btn').props.accessibilityState?.selected).toBe(
        false,
      );

      // 2) 슬림 주제 칩 5종 (10초 목소리 칩 완전 분리) + 우측 페이드 마스크
      expect(view.queryByTestId('child-home-mission-voice_10s')).toBeNull();
      for (const id of ['one_year_ago', 'sky_now', 'lunch_table', 'weekend_walk', 'warm_tea']) {
        const chip = view.getByTestId(`child-home-mission-${id}`);
        const st = flat(chip.props.style);
        expect(st.height).toBe(36);
        expect(st.borderRadius).toBe(12);
        expect(st.elevation).toBe(0);
      }
      expect(view.getByTestId('child-home-mission-fade-mask')).toBeTruthy();
      expect(view.getByTestId('child-home-reply-waveform')).toBeTruthy();
    } finally {
      view.unmount();
    }
  });

  test('[V4-AXIS5] ChildTabBar: 3탭 전환 · Reanimated 슬라이딩 인디케이터 · 0.5px 헤어라인 · Phosphor fill/regular 전환', () => {
    const navigate = jest.fn();
    const emit = jest.fn(() => ({defaultPrevented: false}));
    const routes = [
      {key: 'send-key', name: 'Send'},
      {key: 'album-key', name: 'Album'},
      {key: 'print-key', name: 'Print'},
    ];
    const descriptors = {
      'send-key': {options: {title: '보내기'}},
      'album-key': {options: {title: '가족 앨범'}},
      'print-key': {options: {title: '종이 소식지'}},
    };

    const view = render(
      <ChildTabBar
        state={{index: 0, routes} as never}
        descriptors={descriptors as never}
        navigation={{navigate, emit} as never}
        insets={{top: 0, bottom: 8, left: 0, right: 0}}
      />,
    );
    try {
      expect(view.getByTestId('child-tab-bar')).toBeTruthy();
      expect(view.getByTestId('child-tab-sliding-indicator')).toBeTruthy();
      expect(flat(view.getByTestId('child-tab-top-hairline').props.style).height).toBe(
        StyleSheet.hairlineWidth,
      );

      // 활성 Send 탭은 fill, 비활성 Album(ImageSquare)/Print 탭은 regular
      expect(view.getByTestId('phosphor-react-native-paper-plane-tilt-fill')).toBeTruthy();
      expect(view.getByTestId('phosphor-react-native-image-square-regular')).toBeTruthy();
      expect(view.getByTestId('phosphor-react-native-book-bookmark-regular')).toBeTruthy();

      fireEvent.press(view.getByTestId('child-tab-print'));
      expect(navigate).toHaveBeenCalledWith('Print', undefined);

      // 탭 인덱스 2(Print)로 전환 시 fill/regular 역전 확인
      view.rerender(
        <ChildTabBar
          state={{index: 2, routes} as never}
          descriptors={descriptors as never}
          navigation={{navigate, emit} as never}
          insets={{top: 0, bottom: 8, left: 0, right: 0}}
        />,
      );
      expect(view.getByTestId('phosphor-react-native-paper-plane-tilt-regular')).toBeTruthy();
      expect(view.getByTestId('phosphor-react-native-book-bookmark-fill')).toBeTruthy();
    } finally {
      view.unmount();
    }
  });

  test('[V4-AXIS6] MagazineSpreadModal: 3D 원근 페이지 플립 & 일반/기념일 1 / 16쪽 p.1 붕괴 0건', () => {
    const standardDoc = buildSundayChapterBookPreview(FOUR_SEASON_SUNDAY_ARCHIVE, {
      selectedWeek: 11,
      familyName: '박영자 어머니 가족',
      issueLabel: '2026년 12월호',
      photos: FOUR_SEASON_FAMILY_LETTERS,
    }).magazineDocument;
    const seollalDoc = applyMilestoneCoverToMagazine(
      standardDoc,
      buildMilestoneBookletCoverSpec('seollal', {
        familyName: '박영자 어머니 가족',
        year: 2027,
      }),
    );

    const hanjiSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'ui/tactile/HanjiSpreadTransitionView.tsx'),
      'utf8',
    );
    expect(hanjiSrc).toContain('PERSPECTIVE_DP = 1100');
    expect(hanjiSrc).toContain('rotateY');

    for (const doc of [standardDoc, seollalDoc]) {
      const modal = render(
        <MagazineSpreadModal visible document={doc} initialSpreadIndex={0} onClose={jest.fn()} />,
      );
      try {
        expect(String(modal.getByTestId('magazine-spread-indicator').props.children)).toBe(
          '1 / 16쪽',
        );
        expect(modal.getByTestId('magazine-page-1')).toBeTruthy();
        expect(modal.getByTestId('magazine-hanji-spread-transition')).toBeTruthy();
        expect(flat(modal.getByTestId('magazine-cover-body').props.style).flex).toBeUndefined();
        fireEvent.press(modal.getByTestId('magazine-spread-next'));
        expect(String(modal.getByTestId('magazine-spread-indicator').props.children)).toBe(
          '2 / 16쪽',
        );
      } finally {
        modal.unmount();
      }
    }
  });

  test('[V4-REDUCE-MOTION] 4대 Reanimated 애니메이션 + 슬라이딩 탭바 reduceMotion=true 안전 폴백 전수 검증', () => {
    // 1) 스와이프 크로스페이드 갤러리
    const swipe = render(
      <V4SwipePhotoGallery
        source={FOUR_SEASON_FAMILY_LETTERS[0].photo}
        accessibilityLabel="서촌 가족 사진"
        height={360}
        transitionKey={0}
        onPrev={jest.fn()}
        onNext={jest.fn()}
        reduceMotionOverride
      />,
    );
    expect(swipe.getByTestId('living-frame-photo-swipe')).toBeTruthy();
    swipe.unmount();

    // 2) 유기적 음성 파형 바
    const wave = render(
      <VoiceWaveformBars
        testID="reduced-wave"
        active
        slowClarity
        barCount={7}
        reduceMotionOverride
      />,
    );
    expect(wave.getByTestId('reduced-wave')).toBeTruthy();
    wave.unmount();

    // 3) 일요 구술 동심원 리플 (정적 1.5px 링 폴백)
    const ring = render(
      <AmberBreathRing
        testID="reduced-amber"
        mode="recording"
        intensity={0.9}
        reduceMotionOverride
      />,
    );
    expect(ring.getByTestId('reduced-amber-static')).toBeTruthy();
    expect(flat(ring.getByTestId('reduced-amber-layer-0').props.style).borderWidth).toBe(1.5);
    ring.unmount();

    // 4) 한지 원근 페이지 플립 (160ms 크로스페이드 폴백)
    const spread = render(
      <HanjiSpreadTransitionView
        testID="reduced-spread"
        transitionKey="p-2"
        direction="next"
        pageIndex={1}
        totalPages={16}
        reduceMotionOverride>
        <View />
      </HanjiSpreadTransitionView>,
    );
    expect(spread.getByTestId('reduced-spread-reduced')).toBeTruthy();
    spread.unmount();

    // 5) 슬라이딩 탭바 (즉시 이동 폴백)
    const tabBar = render(
      <V4SlidingTabBar
        tabs={[
          {key: 'send', label: '보내기', icon: 'send'},
          {key: 'album', label: '가족 앨범', icon: 'album'},
          {key: 'print', label: '종이 소식지', icon: 'magazine'},
        ]}
        activeIndex={1}
        onSelectIndex={jest.fn()}
        reduceMotionOverride
      />,
    );
    expect(tabBar.getByTestId('child-tab-sliding-indicator')).toBeTruthy();
    tabBar.unmount();
  });
});
