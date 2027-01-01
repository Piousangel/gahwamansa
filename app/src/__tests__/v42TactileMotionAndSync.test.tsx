import React from 'react';
import {NativeModules, StyleSheet, View} from 'react-native';
import {act, fireEvent, render, within} from '@testing-library/react-native';
import {FOUR_SEASON_SUNDAY_ARCHIVE} from '../data/fourSeasonFamilySeed';
import {HYBRID_ASSETS, STAGE_A_DEMO_VOICE_URI, type LivingFrameEntry} from '../data/stageADemoData';
import {ParentLivingFrameScreen} from '../features/frame/ParentLivingFrameScreen';
import {ParentMoreSheet} from '../features/frame/ParentMoreSheet';
import {SafeVoiceReplyScreen} from '../features/frame/SafeVoiceReplyScreen';
import {StandByDeskFrameView} from '../features/frame/StandByDeskFrameView';
import {ChildAlbumScreen} from '../features/home/ChildAlbumScreen';
import {ChildFamilyInviteSheet} from '../features/home/ChildFamilyInviteSheet';
import {ChildHome} from '../features/home/ChildHome';
import {ChildPrintStoreScreen} from '../features/home/ChildPrintStoreScreen';
import {SundayInterviewScreen} from '../features/interview/SundayInterviewScreen';
import {resetFirstScreenMotion} from '../features/link/RoleSelect';
import {createFamilySyncAdapter} from '../features/sync/familySyncAdapter';
import {resetSharedFamilySyncAdapterForTest} from '../lib/syncConfig';
import {selectFamilyTruthSummary} from '../shared/familyTruthSelectors';
import {buildSundayChapterBookPreview} from '../shared/sundayStoryEngine';
import {HybridCapsule} from '../ui/hybrid/HybridPrimitives';
import {V4AudioPlayerBar} from '../ui/hybrid/V4AudioPlayerBar';
import {V4SlidingTabBar} from '../ui/hybrid/V4SlidingTabBar';
import {
  PHOTO_CROSSFADE_DURATION_MS,
  PHOTO_SETTLE_DRIFT_DP,
  V4SwipePhotoGallery,
} from '../ui/hybrid/V4SwipePhotoGallery';
import {
  VoiceWaveformBars,
  computeWaveBreathHalfCycleMs,
  computeWaveStaggerDelayMs,
} from '../ui/hybrid/VoiceWaveformBars';
import {MagazineSpreadModal} from '../ui/stageA/MagazineSpreadModal';
import {HanjiSpreadTransitionView} from '../ui/tactile/HanjiSpreadTransitionView';
import {
  PHOTO_CROSSFADE_SPEC,
  PhotoCrossfadeView,
} from '../ui/tactile/PhotoCrossfadeView';
import {
  TACTILE_HAPTIC_SPECS,
  cancelPendingTactileHaptics,
  triggerTactileHaptic,
} from '../ui/tactile/tactileHaptics';

declare const __dirname: string;
const fs: {readFileSync(p: string, e: 'utf8'): string} = require('fs');
const path: {join(...p: string[]): string; resolve(...p: string[]): string} = require('path');

const SRC_ROOT = path.resolve(__dirname, '..');
const REF_NOW_2027_01_02 = Date.parse('2027-01-02T00:30:00+09:00');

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

describe('가화만사성 v4.2 — 60fps Reanimated 촉각 모션 심화 + 실시간 가족 단일 진실 동기화 TDD', () => {
  const origHapticModule = (NativeModules as Record<string, unknown>).HapticModule;

  beforeEach(() => {
    resetFirstScreenMotion();
    cancelPendingTactileHaptics();
  });

  afterEach(() => {
    cancelPendingTactileHaptics();
    (NativeModules as Record<string, unknown>).HapticModule = origHapticModule;
    resetSharedFamilySyncAdapterForTest(null);
    jest.restoreAllMocks();
  });

  test('[V4.2-AXIS1-1] 16쪽 한지 사진책 스프링 3D 원근 페이지 플립(perspective: 1100 · withSpring · 좌우 스와이프 · cancelAnimation · reduceMotion 폴백)', () => {
    const hanjiSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'ui/tactile/HanjiSpreadTransitionView.tsx'),
      'utf8',
    );
    expect(hanjiSrc).toContain('PERSPECTIVE_DP = 1100');
    expect(hanjiSrc).toContain('withSpring');
    expect(hanjiSrc).toContain('cancelAnimation');
    expect(hanjiSrc).toContain('rotateY');
    expect(hanjiSrc).toContain('spineOpacity');

    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
      now: () => REF_NOW_2027_01_02,
    });
    const doc = buildSundayChapterBookPreview(adapter.getSnapshot().sundayArchive, {
      photos: adapter.getSnapshot().letters,
    }).magazineDocument;

    const keyTap = jest.fn();
    const confirm = jest.fn();
    (NativeModules as Record<string, unknown>).HapticModule = {keyTap, confirm};

    const modal = render(
      <MagazineSpreadModal
        visible
        document={doc}
        initialSpreadIndex={0}
        onClose={jest.fn()}
      />,
    );
    try {
      expect(extractText(modal.getByTestId('magazine-spread-indicator'))).toBe('1 / 16쪽');

      // 좌우 스와이프 제스처 표면 & 접근성 액션(increment/decrement)으로 책장 넘김
      const swipeSurface = modal.getByTestId('magazine-spread-swipe-surface');
      expect(swipeSurface).toBeTruthy();

      fireEvent(swipeSurface, 'accessibilityAction', {
        nativeEvent: {actionName: 'increment'},
      });
      expect(extractText(modal.getByTestId('magazine-spread-indicator'))).toBe('2 / 16쪽');
      expect(keyTap).toHaveBeenCalled();

      // 연타(빠른 연속 페이지 넘김) 무크래시 및 정확한 페이지 안착
      fireEvent.press(modal.getByTestId('magazine-spread-next'));
      fireEvent.press(modal.getByTestId('magazine-spread-next'));
      expect(extractText(modal.getByTestId('magazine-spread-indicator'))).toBe('4 / 16쪽');

      // 우측 스와이프(decrement)로 이전 쪽 복귀
      fireEvent(swipeSurface, 'accessibilityAction', {
        nativeEvent: {actionName: 'decrement'},
      });
      expect(extractText(modal.getByTestId('magazine-spread-indicator'))).toBe('3 / 16쪽');
    } finally {
      modal.unmount();
    }

    // reduceMotion=true 시 3D 회전 없는 즉시 크로스페이드/스냅 폴백
    const reduced = render(
      <HanjiSpreadTransitionView
        testID="v42-reduced-spread"
        transitionKey="p-5"
        direction="next"
        pageIndex={4}
        totalPages={16}
        reduceMotionOverride>
        <View />
      </HanjiSpreadTransitionView>,
    );
    expect(reduced.getByTestId('v42-reduced-spread-reduced')).toBeTruthy();
    reduced.unmount();
  });

  test('[V4.2-AXIS1-2] 0.85x 목소리 재생 따뜻한 숨결 24바 오디오 파형(거실 + 자녀 답장 · 0.85x 호흡 주기 감속 · reduceMotion 정적 폴백 · 일시정지 cancelAnimation)', async () => {
    // 1) 0.85x 또렷 듣기 ON 시 호흡 주기가 정확히 0.85x 속도로 동기 감속
    const normalHalfMs = computeWaveBreathHalfCycleMs(false);
    const slowHalfMs = computeWaveBreathHalfCycleMs(true);
    expect(slowHalfMs).toBe(Math.round(normalHalfMs / 0.85));
    expect(slowHalfMs).toBeGreaterThan(normalHalfMs);
    expect(computeWaveStaggerDelayMs(3, true)).toBeGreaterThan(computeWaveStaggerDelayMs(3, false));

    // 2) VoiceWaveformBars 24바 테라코타(#762A18) 진행분 + 샌드(#DDD3C5) 잔여분 + reduceMotion 정적 폴백
    const waveStatic = render(
      <VoiceWaveformBars
        testID="v42-wave-static"
        active
        slowClarity
        barCount={24}
        progressRatio={0.5}
        reduceMotionOverride
      />,
    );
    try {
      const bars = waveStatic.getAllByTestId(/^v42-wave-static-bar-\d+$/);
      expect(bars).toHaveLength(24);
      expect(flat(bars[0].props.style).backgroundColor).toBe('#762A18');
      expect(flat(bars[23].props.style).backgroundColor).toBe('#DDD3C5');
    } finally {
      waveStatic.unmount();
    }

    // 3) ChildHome 엄마 답장 카드 파형도 24바 유기적 파형으로 승격 & 재생/일시정지 정상 동작
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
      now: () => REF_NOW_2027_01_02,
    });
    const home = render(<ChildHome syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    try {
      const replyBars = home.getAllByTestId(/^child-home-reply-waveform-bar-\d+$/);
      expect(replyBars).toHaveLength(24);
      await act(async () => {
        fireEvent.press(home.getByTestId('child-home-play-reply'));
      });
      expect(home.getByText('멈춤')).toBeTruthy();
      await act(async () => {
        fireEvent.press(home.getByTestId('child-home-play-reply'));
      });
      expect(home.getByText('듣기')).toBeTruthy();
    } finally {
      home.unmount();
    }
  });

  test('[V4.2-AXIS1-3] 절제된 촉각 햅틱 4종(tap / heart / recordSave / pageTurn) 배선 · reduceMotion 억제 · 네이티브 무크래시 가드', async () => {
    expect(Object.keys(TACTILE_HAPTIC_SPECS).sort()).toEqual([
      'heart',
      'pageTurn',
      'recordSave',
      'tap',
    ]);

    const keyTap = jest.fn();
    const confirm = jest.fn();
    (NativeModules as Record<string, unknown>).HapticModule = {keyTap, confirm};

    // reduceMotion=true 시 햅틱 억제(네이티브 호출 0회)
    expect(triggerTactileHaptic('heart', {reduceMotion: true})).toBe(false);
    expect(triggerTactileHaptic('recordSave', {reduceMotion: true})).toBe(false);
    expect(keyTap).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();

    // 1) tap: HybridCapsule & V4SlidingTabBar
    const tapView = render(
      <View>
        <HybridCapsule testID="v42-tap-btn" label="확인" onPress={jest.fn()} />
        <V4SlidingTabBar
          tabs={[
            {key: 'send', label: '보내기', icon: 'send'},
            {key: 'album', label: '가족 앨범', icon: 'album'},
          ]}
          activeIndex={0}
          onSelectIndex={jest.fn()}
        />
      </View>,
    );
    fireEvent(tapView.getByTestId('v42-tap-btn'), 'pressIn');
    fireEvent.press(tapView.getByTestId('child-tab-album'));
    expect(keyTap.mock.calls.length).toBeGreaterThanOrEqual(2);
    tapView.unmount();

    // 2) heart: ParentLivingFrameScreen 마음 전하기
    keyTap.mockClear();
    confirm.mockClear();
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
      now: () => REF_NOW_2027_01_02,
    });
    const living = render(
      <ParentLivingFrameScreen syncAdapter={adapter} onOpenVoiceReply={jest.fn()} />,
    );
    act(() => {
      fireEvent.press(living.getByTestId('living-frame-heart-btn'));
    });
    expect(confirm).toHaveBeenCalled();
    living.unmount();

    // 3) recordSave: SundayInterviewScreen 저장 완료 & ChildHome 올리기 완료
    confirm.mockClear();
    const sunday = render(
      <SundayInterviewScreen
        initialWeek={2}
        initialRecordState="recorded"
        initialDurationSec={28}
        syncAdapter={adapter}
        onBack={jest.fn()}
      />,
    );
    act(() => {
      fireEvent.press(sunday.getByTestId('sunday-save-btn'));
    });
    expect(confirm).toHaveBeenCalledTimes(1);
    sunday.unmount();

    confirm.mockClear();
    const childHome = render(<ChildHome syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    await act(async () => {
      fireEvent.press(childHome.getByTestId('child-home-submit-btn'));
    });
    expect(confirm).toHaveBeenCalled();
    childHome.unmount();

    // 4) 네이티브 모듈 부재 또는 예외 시 100% 무크래시
    (NativeModules as Record<string, unknown>).HapticModule = {
      keyTap: () => {
        throw new Error('native haptic unavailable');
      },
      confirm: () => {
        throw new Error('native haptic unavailable');
      },
    };
    expect(() => triggerTactileHaptic('tap')).not.toThrow();
    expect(() => triggerTactileHaptic('heart')).not.toThrow();
    expect(() => triggerTactileHaptic('recordSave')).not.toThrow();
    expect(() => triggerTactileHaptic('pageTurn')).not.toThrow();
    (NativeModules as Record<string, unknown>).HapticModule = undefined;
    expect(() => triggerTactileHaptic('recordSave')).not.toThrow();
  });

  test('[V4.2-AXIS1-4] 어르신 거실(V4SwipePhotoGallery) & 야간 OLED(StandByDeskFrameView) 60fps 소프트 크로스페이드 + 4px 드리프트 세틀(280~360ms) & 번인 드리프트 무충돌', () => {
    expect(PHOTO_CROSSFADE_DURATION_MS).toBeGreaterThanOrEqual(280);
    expect(PHOTO_CROSSFADE_DURATION_MS).toBeLessThanOrEqual(360);
    expect(PHOTO_SETTLE_DRIFT_DP).toBe(4);
    expect(PHOTO_CROSSFADE_SPEC.durationMs).toBeGreaterThanOrEqual(280);
    expect(PHOTO_CROSSFADE_SPEC.durationMs).toBeLessThanOrEqual(360);
    expect(PHOTO_CROSSFADE_SPEC.driftDp).toBe(4);

    // PhotoCrossfadeView normal & reduceMotion
    const normalFade = render(
      <PhotoCrossfadeView testID="v42-fade" transitionKey="k1" reduceMotionOverride={false}>
        <View />
      </PhotoCrossfadeView>,
    );
    expect(normalFade.getByTestId('v42-fade-animated')).toBeTruthy();
    normalFade.unmount();

    const reducedFade = render(
      <PhotoCrossfadeView testID="v42-fade" transitionKey="k2" reduceMotionOverride>
        <View />
      </PhotoCrossfadeView>,
    );
    expect(reducedFade.getByTestId('v42-fade-reduced')).toBeTruthy();
    reducedFade.unmount();

    // StandByDeskFrameView: standby-oled-drift 내부에 PhotoCrossfadeView(standby-photo-arrival) 공존
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
      now: () => REF_NOW_2027_01_02,
    });
    const standby = render(
      <StandByDeskFrameView syncAdapter={adapter} clockLabel="오전 9:12" onExitStandBy={jest.fn()} />,
    );
    try {
      const oledDrift = standby.getByTestId('standby-oled-drift');
      expect(within(oledDrift).getByTestId('standby-photo-arrival')).toBeTruthy();
      expect(extractText(standby.getByTestId('standby-date-meta'))).toContain('1 / 11');
      fireEvent.press(standby.getByTestId('standby-next'));
      expect(extractText(standby.getByTestId('standby-date-meta'))).toContain('2 / 11');
    } finally {
      standby.unmount();
    }

    // V4SwipePhotoGallery transition + reduceMotion 안전
    const gallery = render(
      <V4SwipePhotoGallery
        source={HYBRID_ASSETS.photoSeochonFilm}
        accessibilityLabel="서촌 가족 사진"
        height={360}
        transitionKey="frame-1"
        onPrev={jest.fn()}
        onNext={jest.fn()}
        reduceMotionOverride={false}
      />,
    );
    gallery.rerender(
      <V4SwipePhotoGallery
        source={HYBRID_ASSETS.photoTangerineFilm}
        accessibilityLabel="귤 가족 사진"
        height={360}
        transitionKey="frame-2"
        onPrev={jest.fn()}
        onNext={jest.fn()}
        reduceMotionOverride={false}
      />,
    );
    expect(gallery.getByTestId('living-frame-photo-swipe')).toBeTruthy();
    gallery.unmount();
  });

  test('[V4.2-AXIS2-1] 실시간 가족 단일 진실 소스 5곳 동시 동기화 E2E(거실 · OLED · 16쪽 화보집 · 종이 소식지 · 계절 달력 + 마음 전하기 + 일요 구술 + 목소리 답장)', async () => {
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
      now: () => REF_NOW_2027_01_02,
    });

    const initialTruth = selectFamilyTruthSummary(adapter.getSnapshot());
    expect(initialTruth.photoCount).toBe(11);
    expect(initialTruth.sundayStoryCount).toBe(5);
    expect(initialTruth.totalRecords).toBe(16);

    const view = render(
      <View>
        <ChildHome syncAdapter={adapter} onOpenSettings={jest.fn()} />
        <ParentLivingFrameScreen syncAdapter={adapter} onOpenVoiceReply={jest.fn()} />
        <StandByDeskFrameView syncAdapter={adapter} clockLabel="오전 9:12" onExitStandBy={jest.fn()} />
        <ChildPrintStoreScreen syncAdapter={adapter} onOpenSettings={jest.fn()} />
        <ChildAlbumScreen
          syncAdapter={adapter}
          initialSegment="calendar"
          onOpenSettings={jest.fn()}
        />
        <MagazineSpreadModal visible syncAdapter={adapter} onClose={jest.fn()} />
      </View>,
    );

    try {
      // 업로드 전 기준 상태(5곳 동시 확인)
      expect(extractText(view.getByTestId('living-frame-counter'))).toBe('1 / 11');
      expect(extractText(view.getByTestId('standby-date-meta'))).toContain('1 / 11');
      expect(extractText(view.getByTestId('print-photo-progress-count'))).toBe('11 / 18장 모임');
      expect(extractText(view.getByTestId('magazine-spread-meta'))).toBe(
        '사진 11장 · 음성 QR 12개',
      );
      expect(extractText(view.getByTestId('child-album-masthead-meta'))).toBe(
        '사진 11장 모임 · 일요 구술 5편 · 총 16기록',
      );
      expect(within(view.getByTestId('seasonal-calendar-season-winter')).getByText('겨울 7')).toBeTruthy();

      // 1) 자녀가 새 사진 + 캡션 + 10초 목소리를 엄마 액자에 올리기
      const newCaption = '새해 아침 눈 내린 마당 사진 올려요';
      fireEvent.changeText(view.getByTestId('child-home-memo-input'), newCaption);
      await act(async () => {
        fireEvent.press(view.getByTestId('child-home-submit-btn'));
      });

      // 5곳 동시 즉시 갱신 확인
      expect(extractText(view.getByTestId('living-frame-counter'))).toBe('1 / 12');
      expect(extractText(view.getByTestId('living-frame-caption'))).toBe(newCaption);
      expect(extractText(view.getByTestId('standby-date-meta'))).toContain('1 / 12');
      expect(extractText(view.getByTestId('standby-subtitle'))).toBe(newCaption);
      expect(extractText(view.getByTestId('print-photo-progress-count'))).toBe('12 / 18장 모임');
      expect(extractText(view.getByTestId('magazine-spread-meta'))).toBe(
        '사진 12장 · 음성 QR 13개',
      );
      expect(extractText(view.getByTestId('child-album-masthead-meta'))).toBe(
        '사진 12장 모임 · 일요 구술 5편 · 총 17기록',
      );
      expect(within(view.getByTestId('seasonal-calendar-season-winter')).getByText('겨울 8')).toBeTruthy();
      expect(within(view.getByTestId('seasonal-calendar-month-1')).getByText('1월 1')).toBeTruthy();

      // p.2 차례 장수 12장 일치 확인
      fireEvent.press(view.getByTestId('magazine-spread-next'));
      expect(view.getByText('가족 사진과 목소리 편지 (12장)')).toBeTruthy();

      // 2) 어르신 마음 전하기 → 자녀 홈 즉시 동기화
      act(() => {
        fireEvent.press(view.getByTestId('living-frame-heart-btn'));
      });
      expect(extractText(view.getByTestId('child-home-presence-fact'))).toBe(
        '엄마가 방금 마음을 보냈어요',
      );

      // 3) 어르신 일요 구술 저장 → 앨범 상단 총 기록 즉시 동기화
      await act(async () => {
        await adapter.saveSundayInterview({
          idempotencyKey: 'v42-e2e-sunday-w2',
          familyId: 'family-gahwa-1',
          week: 2,
          chapterTitle: '1부 · 유년과 고향의 냄새',
          question: '어머니 부엌에서 제일 자주 나던 냄새는요?',
          recordedDate: '1월 2일 일요일',
          durationSec: 45,
          rawTranscript: '겨울 아침 구수한 된장국 냄새가 온 집안에 퍼졌지',
        });
      });
      expect(extractText(view.getByTestId('child-album-masthead-meta'))).toBe(
        '사진 12장 모임 · 일요 구술 6편 · 총 18기록',
      );
    } finally {
      view.unmount();
    }

    // 4) 어르신 목소리 답장 → 자녀 홈 엄마 답장 카드 실시간 동기화
    const replyPair = render(
      <View>
        <SafeVoiceReplyScreen
          syncAdapter={adapter}
          initialStep="preview"
          initialRecordedSec={14}
          onBack={jest.fn()}
        />
        <ChildHome syncAdapter={adapter} onOpenSettings={jest.fn()} />
      </View>,
    );
    try {
      act(() => {
        fireEvent.press(replyPair.getByTestId('voice-reply-quick-0'));
      });
      expect(extractText(replyPair.getByTestId('child-home-reply-quote'))).toContain('고맙다');
      expect(adapter.getSnapshot().latestParentReply).toBeTruthy();
    } finally {
      replyPair.unmount();
    }
  });

  test('[V4.2-AXIS2-2] ChildPrintStoreScreen V4FamilyBookMockup 단건 폴백 엣지(Info-2): 유일 사진이 photoTangerineFilm일 때 우측 중복 0건', () => {
    const singleTangerineLetter: LivingFrameEntry = {
      id: 'only-tangerine-1',
      senderName: '수진',
      senderRoleLabel: '큰딸',
      relation: 'daughter',
      dateLabel: '12월 29일',
      caption: '겨울 귤 까먹으며 할머니와 웃던 오후',
      voiceTranscript: '엄마, 귤이 달아서 보내드려요',
      voiceDurationSec: 12,
      voiceUri: STAGE_A_DEMO_VOICE_URI,
      thumbLabel: '오늘 · 귤',
      photo: HYBRID_ASSETS.photoTangerineFilm,
      photoAlt: '할머니와 손자가 귤을 나누는 가족 사진',
    };
    const baseAdapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const singlePhotoAdapter = {
      ...baseAdapter,
      getSnapshot: () => ({
        ...baseAdapter.getSnapshot(),
        letters: [singleTangerineLetter],
        sundayArchive: FOUR_SEASON_SUNDAY_ARCHIVE,
      }),
      subscribe: () => () => {},
    };

    const print = render(
      <ChildPrintStoreScreen syncAdapter={singlePhotoAdapter} onOpenSettings={jest.fn()} />,
    );
    try {
      const leftPhoto = print.getByTestId('v4-family-book-photo-left');
      const rightPhoto = print.getByTestId('v4-family-book-photo-right');
      expect(leftPhoto.props.source).toBe(HYBRID_ASSETS.photoTangerineFilm);
      expect(rightPhoto.props.source).toBe(HYBRID_ASSETS.photoSeochonFilm);
      expect(leftPhoto.props.source).not.toBe(rightPhoto.props.source);
    } finally {
      print.unmount();
    }
  });

  test('[V4.2-AXIS2-3] 10대 핵심 화면·모달 죽은 버튼(빈 onPress / 닫기 불가 모달) 0건 전수 감사', () => {
    const coreScreenFiles = [
      'features/link/RoleSelect.tsx',
      'features/frame/ParentLivingFrameScreen.tsx',
      'features/frame/StandByDeskFrameView.tsx',
      'features/interview/SundayInterviewScreen.tsx',
      'features/frame/ParentMoreSheet.tsx',
      'features/home/ChildHome.tsx',
      'features/home/ChildAlbumScreen.tsx',
      'features/home/ChildPrintStoreScreen.tsx',
      'ui/stageA/MagazineSpreadModal.tsx',
      'features/home/ChildFamilyInviteSheet.tsx',
    ];

    const emptyHandlerRe = /onPress=\{\(\)\s*=>\s*\{\s*\}\}|onPress=\{\(\)\s*=>\s*undefined\}/;
    for (const rel of coreScreenFiles) {
      const src = fs.readFileSync(path.join(SRC_ROOT, rel), 'utf8');
      expect({rel, hasEmptyHandler: emptyHandlerRe.test(src)}).toEqual({
        rel,
        hasEmptyHandler: false,
      });
    }

    // 모든 핵심 모달 닫기 가능 검증
    const onCloseMore = jest.fn();
    const more = render(<ParentMoreSheet visible onClose={onCloseMore} />);
    fireEvent.press(more.getByTestId('parent-more-close'));
    expect(onCloseMore).toHaveBeenCalledTimes(1);
    more.unmount();

    const onCloseInvite = jest.fn();
    const invite = render(
      <ChildFamilyInviteSheet visible members={[]} onClose={onCloseInvite} />,
    );
    fireEvent.press(invite.getByTestId('child-invite-sheet-close'));
    expect(onCloseInvite).toHaveBeenCalledTimes(1);
    invite.unmount();

    const onCloseMag = jest.fn();
    const mag = render(<MagazineSpreadModal visible onClose={onCloseMag} />);
    fireEvent.press(mag.getByTestId('magazine-spread-close'));
    expect(onCloseMag).toHaveBeenCalledTimes(1);
    mag.unmount();

    // ChildPrintStoreScreen 월간 단권 신청 버튼 즉시 피드백 확인
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const print = render(<ChildPrintStoreScreen syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    try {
      fireEvent.press(print.getByTestId('print-magazine-cta'));
      expect(print.getByTestId('print-monthly-request-notice')).toBeTruthy();
    } finally {
      print.unmount();
    }
  });

  test('[V4.2-R2-M1/I1] ChildHome 24바 파형 독립 풀폭 행 분리(column/stretch/gap 6) · rowFull overflow hidden · AnimatedWaveBar React.memo', () => {
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
      now: () => REF_NOW_2027_01_02,
    });
    const home = render(<ChildHome syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    try {
      const metaWave = home.getByTestId('child-home-reply-meta-wave');
      const st = flat(metaWave.props.style);
      expect(st.flexDirection).toBe('column');
      expect(st.alignItems).toBe('stretch');
      expect(st.gap).toBe(6);

      const wave = home.getByTestId('child-home-reply-waveform');
      expect(flat(wave.props.style).overflow).toBe('hidden');
      expect(home.getAllByTestId(/^child-home-reply-waveform-bar-\d+$/)).toHaveLength(24);
    } finally {
      home.unmount();
    }

    const waveSrc = fs.readFileSync(path.join(SRC_ROOT, 'ui/hybrid/VoiceWaveformBars.tsx'), 'utf8');
    expect(waveSrc).toContain("overflow: 'hidden'");
    expect(waveSrc).toContain('React.memo');
  });

  test('[V4.2-R2-M2] V4SwipePhotoGallery 단건 사진(transitionKey 불변) 스와이프 후에도 dragX 원위치 복귀(영구 이탈 고착 0건)', () => {
    const swipeSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'ui/hybrid/V4SwipePhotoGallery.tsx'),
      'utf8',
    );
    // else 분기에만 갇혀 있지 않고 onNext()/onPrev() 뒤에도 공통 dragX 복귀가 실행돼야 함
    const releaseStart = swipeSrc.indexOf('onPanResponderRelease:');
    const releaseEnd = swipeSrc.indexOf('onPanResponderTerminate:');
    const releaseBlock = swipeSrc.slice(releaseStart, releaseEnd);
    expect(releaseBlock).not.toMatch(/\}\s*else\s*\{\s*dragX\.value\s*=/);
    expect(releaseBlock).toContain('dragX.value = effectiveReduce ? 0 : withSpring(0, SETTLE_SPRING);');
  });

  test('[V4.2-R2-M3] ParentLivingFrameScreen 외부 ElderCalmArrivalFrame 정적 transitionKey 고정(이중 엔진 opacity 딥 0건)', () => {
    const livingSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'features/frame/ParentLivingFrameScreen.tsx'),
      'utf8',
    );
    expect(livingSrc).toMatch(
      /<ElderCalmArrivalFrame[\s\S]*?testID="living-frame-hanji-spread"[\s\S]*?transitionKey="living-frame-initial"/,
    );
    expect(livingSrc).not.toMatch(
      /<ElderCalmArrivalFrame[\s\S]*?testID="living-frame-hanji-spread"[\s\S]*?transitionKey=\{safeIndex\}/,
    );
  });

  test('[V4.2-R2-L1] 새 사진 도착 시 ParentLivingFrameScreen & StandByDeskFrameView 재생·하트 상태 즉시 초기화', async () => {
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
      now: () => REF_NOW_2027_01_02,
    });
    const pair = render(
      <View>
        <ParentLivingFrameScreen syncAdapter={adapter} onOpenVoiceReply={jest.fn()} />
        <StandByDeskFrameView syncAdapter={adapter} clockLabel="오전 9:12" onExitStandBy={jest.fn()} />
      </View>,
    );
    try {
      // 1) 직전 사진에서 거실 하트 + 거실 음성 재생 + OLED 음성 재생 활성화
      await act(async () => {
        fireEvent.press(pair.getByTestId('living-frame-heart-btn'));
        fireEvent.press(pair.getByTestId('living-frame-listen-btn'));
        fireEvent.press(pair.getByTestId('standby-play-btn'));
      });
      expect(pair.getByTestId('living-frame-heart-echo')).toBeTruthy();
      expect(pair.getByTestId('living-frame-playing')).toBeTruthy();
      expect(pair.getByText('목소리 잠시 멈추기')).toBeTruthy();

      // 2) 자녀 새 사진 도착 → index 0 전환과 함께 하트/재생 상태 즉시 초기화
      await act(async () => {
        await adapter.sendFamilyLetter({
          idempotencyKey: 'v42-r2-l1-arrival',
          familyId: 'family-gahwa-1',
          senderName: '수진',
          senderRoleLabel: '큰딸',
          caption: '새로 도착한 아침 인사 사진이에요',
          hasVoice: true,
          voiceDurationSec: 12,
          bundledPhotoIndex: 1,
        });
      });

      expect(extractText(pair.getByTestId('living-frame-counter'))).toBe('1 / 12');
      expect(pair.queryByTestId('living-frame-heart-echo')).toBeNull();
      expect(pair.queryByTestId('living-frame-playing')).toBeNull();
      expect(pair.getByText('마음 전하기')).toBeTruthy();
      expect(pair.getByText('목소리 다시 듣기')).toBeTruthy();
    } finally {
      pair.unmount();
    }
  });

  test('[V4.2-CE-1] V4AudioPlayerBar: 0.85x 재생 중 상태 라벨 "재생 중" 단축(numberOfLines=1 · 수직 중앙 정렬 · 파형 간격 8dp)', () => {
    const bar = render(
      <V4AudioPlayerBar
        playing
        durationSec={18}
        elapsedSec={3}
        durationLabel="0:18"
        elapsedLabel="0:03"
        slowClarity
        transcript="엄마, 서촌 돌담길 사진이에요."
        onTogglePlay={jest.fn()}
        onToggleClarity={jest.fn()}
      />,
    );
    try {
      const statusNode = bar.getByTestId('audio-player-status');
      expect(extractText(statusNode)).toBe('재생 중');
      expect(statusNode.props.numberOfLines).toBe(1);
      expect(extractText(bar.getByTestId('audio-player-duration'))).toBe('0:03 / 0:18');

      const statusRow = bar.getByTestId('audio-player-status-row');
      expect(flat(statusRow.props.style).alignItems).toBe('center');
      const centerCol = bar.getByTestId('audio-player-center-col');
      expect(flat(centerCol.props.style).gap).toBeGreaterThanOrEqual(8);
    } finally {
      bar.unmount();
    }
  });

  test('[V4.2-CE-2/3] ChildHome: CTA~탭바 여유 확보(슬림 상단 간격 + paddingBottom 22dp) · 24바 파형 카드 전폭 분리 + #BFA992 고대비', () => {
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
      now: () => REF_NOW_2027_01_02,
    });
    const home = render(<ChildHome syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    try {
      // 1) CTA 하단 여백 >= 22dp 및 상단 섹션 슬림화
      expect(flat(home.getByTestId('child-home-cta-wrap').props.style).paddingBottom).toBeGreaterThanOrEqual(22);
      expect(flat(home.getByTestId('child-home-picker-card').props.style).gap).toBeLessThanOrEqual(8);
      expect(flat(home.getByTestId('child-home-compose-card').props.style).gap).toBeLessThanOrEqual(8);

      // 2) 엄마 답장 카드 24바 파형이 인용구+듣기 버튼 가로행 아래 카드 전폭으로 배치 + 비활성 바 #BFA992 고대비
      const replySection = home.getByTestId('child-home-reply-meta-wave');
      const replyRow = within(replySection).getByTestId('child-home-reply-top-row');
      expect(within(replyRow).queryByTestId('child-home-reply-waveform')).toBeNull();
      expect(within(replySection).getByTestId('child-home-reply-waveform')).toBeTruthy();

      const bars = home.getAllByTestId(/^child-home-reply-waveform-bar-\d+$/);
      expect(bars).toHaveLength(24);
      expect(flat(bars[0].props.style).backgroundColor).toBe('#BFA992');
    } finally {
      home.unmount();
    }
  });

  test('[V4.2-CE-4] MagazineSpreadModal p.1: 표지 수직 중앙 정렬 · 폴리오 "가화만사성" · 푸터 "큰글씨 사진책 · 음성 QR 수록" · 닫기 무테 웜 틴트(#EFE7DC)', () => {
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
      now: () => REF_NOW_2027_01_02,
    });
    const modal = render(<MagazineSpreadModal visible syncAdapter={adapter} onClose={jest.fn()} />);
    try {
      // 1) p.1 표지 수직 중앙 정렬 슬롯
      const centerSlot = modal.getByTestId('magazine-cover-center-slot');
      expect(flat(centerSlot.props.style).flex).toBe(1);
      expect(flat(centerSlot.props.style).justifyContent).toBe('center');

      // 2) 폴리오·푸터 아카이브/소식지 중복 0건
      const folioLabel = extractText(modal.getByTestId('magazine-folio-label-1'));
      expect(folioLabel).toBe('가화만사성');
      const colophon = modal.getByTestId('magazine-cover-colophon');
      expect(within(colophon).getByText('큰글씨 사진책 · 음성 QR 수록')).toBeTruthy();

      // 3) 닫기 버튼 무테두리 웜 틴트(#EFE7DC, borderWidth 0, elevation 0)
      const closeStyle = flat(modal.getByTestId('magazine-spread-close').props.style);
      expect(closeStyle.backgroundColor).toBe('#EFE7DC');
      expect(closeStyle.borderWidth).toBe(0);
      expect(closeStyle.elevation).toBe(0);
    } finally {
      modal.unmount();
    }
  });

  test('[V4.2-CE-5] ChildPrintStoreScreen: 풀폭 #DED4C5 헤어라인 헤더 구분선 & V4FamilyBookMockup 우측 2줄 균형 캡션(오후 고아 제거)', () => {
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
      now: () => REF_NOW_2027_01_02,
    });
    const print = render(<ChildPrintStoreScreen syncAdapter={adapter} onOpenSettings={jest.fn()} />);
    try {
      const topSafeBarStyle = flat(print.getByTestId('print-top-safe-bar').props.style);
      expect(topSafeBarStyle.paddingHorizontal ?? 0).toBe(0);
      const dividerStyle = flat(print.getByTestId('print-top-safe-divider').props.style);
      expect(dividerStyle.height).toBe(StyleSheet.hairlineWidth);
      expect(dividerStyle.backgroundColor).toBe('#DED4C5');

      const rightPage = print.getByTestId('v4-family-book-right-page');
      expect(within(rightPage).getByText('겨울 귤 까먹으며\n할머니와 웃던 오후')).toBeTruthy();
    } finally {
      print.unmount();
    }
  });

  test('[V4.2-CE-6] StandByDeskFrameView: 메타 순서를 "막내 지은 · 12월 26일 · 1 / 11"로 v42-02와 통일', () => {
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
      now: () => REF_NOW_2027_01_02,
    });
    const standby = render(
      <StandByDeskFrameView syncAdapter={adapter} clockLabel="오전 1:22" onExitStandBy={jest.fn()} />,
    );
    try {
      expect(extractText(standby.getByTestId('standby-date-meta'))).toBe(
        '막내 지은 · 12월 26일 · 1 / 11',
      );
    } finally {
      standby.unmount();
    }
  });
});
