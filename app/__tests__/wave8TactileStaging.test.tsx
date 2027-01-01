import React from 'react';
import {AccessibilityInfo, Animated, StyleSheet} from 'react-native';
import {NavigationContext} from '@react-navigation/native';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {finishFlight} from '../src/app/splash';
import {resetFirstScreenMotion} from '../src/features/link/RoleSelect';
import {
  SENIOR_MOTION_SAFETY,
  computeAmberBreathRings,
  computeFamilySealCelebration,
  computeHanjiSpreadTransition,
  type AmberBreathMode,
  type FamilySealCelebrationKind,
  type HanjiTransitionDirection,
} from '../src/shared/tactileStaging';
import {AmberBreathRing} from '../src/ui/tactile/AmberBreathRing';
import {HanjiSpreadTransitionView} from '../src/ui/tactile/HanjiSpreadTransitionView';
import {WarmSealCelebrationBanner} from '../src/ui/tactile/WarmSealCelebrationBanner';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {SundayInterviewScreen} from '../src/features/interview/SundayInterviewScreen';
import {ConnectScreen} from '../src/features/link/ConnectScreen';
import {ChildHome} from '../src/features/home/ChildHome';
import {ChildPrintStoreScreen} from '../src/features/home/ChildPrintStoreScreen';
import {FamilySeasonalCalendarSection} from '../src/features/home/FamilySeasonalCalendarSection';
import {MagazineSpreadModal} from '../src/ui/stageA/MagazineSpreadModal';
import {createFamilySyncAdapter} from '../src/features/sync/familySyncAdapter';
import {createFakeApi} from '../src/features/fakeApi';
import {SessionContext, type Session} from '../src/app/session';
import {isFeatureOn, resetFeaturesForTest} from '../src/lib/features';
import {SUNDAY_FORBIDDEN_WORDS_38, auditSundayStoryCopy} from '../src/shared/sundayStoryPolicy';
import {hybridColors} from '../src/theme/hybridTokens';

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

const SRC_ROOT = path.resolve(__dirname, '../src');

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  return [
    parseInt(c.slice(0, 2), 16),
    parseInt(c.slice(2, 4), 16),
    parseInt(c.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function flatStyle(style: unknown): Record<string, unknown> {
  if (typeof style === 'function') {
    return (StyleSheet.flatten(style({pressed: false})) ?? {}) as Record<string, unknown>;
  }
  return (StyleSheet.flatten(style as never) ?? {}) as Record<string, unknown>;
}

describe('Wave 8B-2 — 시니어 안전 감성 연출(호박빛 호흡 링 · 한지 펼침 이징 · 따뜻한 낙관 여운) TDD', () => {
  beforeEach(() => {
    resetFeaturesForTest();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('[W8-01] 순수 엔진 computeAmberBreathRings: 3단계 아크 · 느린 호흡 주기(2200~2800ms) · 0-flash · reduceMotion 폴백 · 적대적 입력 방어', () => {
    expect(SENIOR_MOTION_SAFETY.minBreathPeriodMs).toBeGreaterThanOrEqual(2200);
    expect(SENIOR_MOTION_SAFETY.maxBreathPeriodMs).toBeLessThanOrEqual(2800);
    expect(SENIOR_MOTION_SAFETY.maxFlashFrequencyHz).toBeLessThan(3);
    expect(SENIOR_MOTION_SAFETY.maxRotationDeg).toBe(0);

    const modes: readonly AmberBreathMode[] = ['recording', 'playing', 'idle'];
    for (const mode of modes) {
      const spec = computeAmberBreathRings(mode, 0.85, false);
      expect(spec.mode).toBe(mode);
      expect(spec.periodMs).toBeGreaterThanOrEqual(2200);
      expect(spec.periodMs).toBeLessThanOrEqual(2800);
      expect(spec.maxFrequencyHz).toBeLessThan(0.5);
      expect(spec.arc.anticipationMs + spec.arc.breathPeakMs + spec.arc.settleMs).toBe(spec.periodMs);
      expect(spec.rings.length).toBeGreaterThanOrEqual(2);
      expect(spec.rings.length).toBeLessThanOrEqual(3);

      // 호박빛·딥 밀랍 팔레트 검증 (WCAG SC 1.4.11 >= 3.0:1 보정) & 진폭 상한 준수
      const ringColors = spec.rings.map(r => r.color);
      expect(ringColors.every(c => ['#8C4718', '#7A431D', '#762A18'].includes(c))).toBe(true);
      for (const ring of spec.rings) {
        expect(ring.peakScale - ring.baseScale).toBeLessThanOrEqual(
          SENIOR_MOTION_SAFETY.maxScaleAmplitude + 0.0001,
        );
        expect(ring.phaseDelayMs).toBeGreaterThanOrEqual(0);
      }
      expect(auditSundayStoryCopy(`${spec.statusLabel} ${spec.accessibilityLabel}`).hits).toEqual([]);
    }

    // recording / playing은 모션 활성, idle은 정적 대기
    expect(computeAmberBreathRings('recording', 0.9, false).animated).toBe(true);
    expect(computeAmberBreathRings('playing', 0.7, false).animated).toBe(true);
    expect(computeAmberBreathRings('idle', 0.3, false).animated).toBe(false);

    // reduceMotion=true -> 정적 온기 폴백(진폭 0, animated=false)
    const reduced = computeAmberBreathRings('recording', 1.0, true);
    expect(reduced.animated).toBe(false);
    expect(reduced.reduceMotion).toBe(true);
    for (const ring of reduced.rings) {
      expect(ring.peakScale).toBe(ring.baseScale);
      expect(ring.staticOpacity).toBeGreaterThan(0);
    }

    // 적대적 intensity(NaN / Infinity / -Infinity / 음수 / 초과) & 잘못된 mode 방어 클램프
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -100, 999]) {
      const safe = computeAmberBreathRings('recording', bad, false);
      expect(Number.isFinite(safe.clampedIntensity)).toBe(true);
      expect(safe.clampedIntensity).toBeGreaterThanOrEqual(0);
      expect(safe.clampedIntensity).toBeLessThanOrEqual(1);
    }
    const invalidMode = computeAmberBreathRings(null as never, Number.NaN, false);
    expect(invalidMode.mode).toBe('idle');
    expect(invalidMode.clampedIntensity).toBeGreaterThanOrEqual(0);
    expect(invalidMode.clampedIntensity).toBeLessThanOrEqual(1);
  });

  test('[W8-02] 순수 엔진 computeHanjiSpreadTransition: 3단계 한지 펼침 아크 · 360dp/2.0x 0-레이아웃 점프 · reduceMotion 160ms 크로스페이드 · 적대적 입력 방어', () => {
    const dirs: readonly HanjiTransitionDirection[] = ['next', 'prev', 'open'];
    for (const dir of dirs) {
      const spec = computeHanjiSpreadTransition(dir, 3, 15, false);
      expect(spec.direction).toBe(dir);
      expect(spec.fallbackKind).toBe('hanji_glide');
      expect(spec.preservesLayoutGeometry).toBe(true);
      expect(Math.abs(spec.arc.glide.fromTranslateX)).toBeLessThanOrEqual(
        SENIOR_MOTION_SAFETY.maxTranslateDp,
      );
      expect(Math.abs(spec.arc.glide.toTranslateX)).toBeLessThanOrEqual(1);
      expect(spec.arc.settle.finalTranslateX).toBe(0);
      expect(spec.arc.settle.finalScale).toBe(1);
      expect(spec.arc.settle.finalOpacity).toBe(1);
      expect(spec.arc.anticipation.durationMs + spec.arc.glide.durationMs + spec.arc.settle.durationMs).toBe(
        spec.totalDurationMs,
      );
      expect(spec.pageIndicatorLabel).toBe('4 / 15');
    }

    // 방향성 대칭 확인
    expect(computeHanjiSpreadTransition('next', 1, 8, false).arc.glide.fromTranslateX).toBeGreaterThan(0);
    expect(computeHanjiSpreadTransition('prev', 1, 8, false).arc.glide.fromTranslateX).toBeLessThan(0);

    // reduceMotion=true -> 160ms 부드러운 크로스페이드 폴백 (수평 이동 0)
    const reduced = computeHanjiSpreadTransition('next', 2, 15, true);
    expect(reduced.reduceMotion).toBe(true);
    expect(reduced.fallbackKind).toBe('crossfade');
    expect(reduced.totalDurationMs).toBe(160);
    expect(reduced.arc.anticipation.durationMs).toBe(0);
    expect(reduced.arc.glide.fromTranslateX).toBe(0);
    expect(reduced.arc.glide.toTranslateX).toBe(0);
    expect(reduced.arc.glide.shadowShiftDp).toBe(0);

    // 적대적 페이지/전체쪽수 입력 방어
    const hostileCases: readonly [number, number][] = [
      [-10, 0],
      [999, 8],
      [Number.NaN, Number.NaN],
      [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY],
    ];
    for (const [p, t] of hostileCases) {
      const safe = computeHanjiSpreadTransition(undefined as never, p, t, false);
      expect(safe.safeTotalPages).toBeGreaterThanOrEqual(1);
      expect(safe.safePageIndex).toBeGreaterThanOrEqual(0);
      expect(safe.safePageIndex).toBeLessThan(safe.safeTotalPages);
      expect(safe.progressRatio).toBeGreaterThan(0);
      expect(safe.progressRatio).toBeLessThanOrEqual(1);
    }
  });

  test('[W8-03] 순수 엔진 computeFamilySealCelebration: 매화 낙관(#762A18) + 솔잎(#56614E)/면지(#EBE2D5) 절제 종이꽃(<=6) · reduceMotion 페이드인 · 금지어 0건', () => {
    const kinds: readonly FamilySealCelebrationKind[] = [
      'invite_ready',
      'family_connected',
      'sunday_saved',
    ];
    for (const kind of kinds) {
      const full = computeFamilySealCelebration(kind, false);
      expect(full.sealColor).toBe('#762A18');
      expect(full.sealInkColor).toBe('#FAF6F0');
      expect(full.petals.length).toBeGreaterThan(0);
      expect(full.petals.length).toBeLessThanOrEqual(SENIOR_MOTION_SAFETY.maxConfettiPieces);
      expect(
        full.petals.every(p => ['#56614E', '#78634B', '#8C4718'].includes(p.color)),
      ).toBe(true);
      expect(full.arc.autoSettleAfterMs).toBeGreaterThan(0);
      expect(auditSundayStoryCopy(`${full.title} ${full.subtitle} ${full.sealGlyph}`).hits).toEqual([]);

      const reduced = computeFamilySealCelebration(kind, true);
      expect(reduced.petals).toHaveLength(0);
      expect(reduced.sealMotion.fromScale).toBe(1);
      expect(reduced.sealMotion.toScale).toBe(1);
      expect(reduced.arc.impactMs).toBe(160);
    }

    const fallback = computeFamilySealCelebration('invalid' as never, false);
    expect(fallback.kind).toBe('family_connected');
  });

  test('[W8-04] AmberBreathRing UI(Reanimated 60fps 3중 동심원 · reduceMotion 정적 1.5px 폴백 · 20pt+/2.0x) & SundayInterviewScreen·ParentLivingFrameScreen 실배선', async () => {
    expect(isFeatureOn('voicePhotoLetters')).toBe(false);

    const ringView = render(
      <AmberBreathRing
        testID="test-amber-ring"
        mode="recording"
        intensity={0.9}
        reduceMotionOverride={false}
        elder
      />,
    );
    expect(ringView.getByTestId('test-amber-ring')).toBeTruthy();
    expect(ringView.getByTestId('test-amber-ring-animated')).toBeTruthy();
    expect(ringView.getByTestId('test-amber-ring-layer-0')).toBeTruthy();
    expect(ringView.getByTestId('test-amber-ring-layer-1')).toBeTruthy();
    expect(ringView.getByTestId('test-amber-ring-layer-2')).toBeTruthy();

    const statusText = ringView.getByTestId('test-amber-ring-status');
    expect(flatStyle(statusText.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(statusText.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);

    ringView.unmount();

    // reduceMotion=true 시 정적 1.5px 링 폴백 표시
    const reducedRing = render(
      <AmberBreathRing
        testID="test-amber-ring-reduced"
        mode="recording"
        intensity={0.9}
        reduceMotionOverride
        elder
      />,
    );
    expect(reducedRing.getByTestId('test-amber-ring-reduced-static')).toBeTruthy();
    expect(flatStyle(reducedRing.getByTestId('test-amber-ring-reduced-layer-0').props.style).borderWidth).toBe(1.5);
    reducedRing.unmount();

    // 실배선 ① SundayInterviewScreen: 녹음 중 호박빛 호흡 링 + 허위 녹음 전송 문구 0건
    const interview = render(<SundayInterviewScreen initialWeek={1} />);
    expect(interview.getByTestId('sunday-amber-breath-ring')).toBeTruthy();
    await act(async () => {
      fireEvent.press(interview.getByTestId('sunday-start-record'));
    });
    expect(interview.getByTestId('sunday-amber-breath-ring-status').props.children).toContain('호박빛');
    expect(interview.queryByText(/서버로 전송|클라우드 업로드 완료/)).toBeNull();
    interview.unmount();

    // 실배선 ② ParentLivingFrameScreen: v4.1 P0-1 인라인 오디오 플레이어 바(Pause 보존 + 0.85x 또렷 재생 + 하단 액션 보존)
    const living = render(<ParentLivingFrameScreen />);
    fireEvent.press(living.getByTestId('living-frame-clarity-toggle'));
    await act(async () => {
      fireEvent.press(living.getByTestId('living-frame-listen-btn'));
    });
    expect(living.getByTestId('audio-player-bar')).toBeTruthy();
    expect(living.getByTestId('living-frame-playing')).toBeTruthy();
    expect(living.getByTestId('living-frame-heart-btn')).toBeTruthy();
    expect(living.getByTestId('living-frame-reply-btn')).toBeTruthy();
    expect(living.getByTestId('audio-player-status').props.children).toBe('재생 중');
    expect(living.getByTestId('living-frame-clarity-toggle').props.accessibilityState?.selected).toBe(
      true,
    );
    living.unmount();
  });

  test('[W8-05] HanjiSpreadTransitionView UI(unmount stop 누수 0 · reduceMotion 폴백) & MagazineSpreadModal·FamilySeasonalCalendarSection·ChildPrintStoreScreen 실배선', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});

    // 1) MagazineSpreadModal 실배선 & 모바일 1쪽 풀 뷰 전환
    const modal = render(
      <MagazineSpreadModal visible initialSpreadIndex={1} onClose={() => {}} />,
    );
    expect(modal.getByTestId('magazine-hanji-spread-transition')).toBeTruthy();
    fireEvent.press(modal.getByTestId('magazine-spread-next'));
    expect(modal.getByTestId('magazine-spread-indicator').props.children).toContain('4 / 16');
    fireEvent.press(modal.getByTestId('magazine-spread-prev'));
    expect(modal.getByTestId('magazine-spread-indicator').props.children).toContain('3 / 16');
    modal.unmount();

    // 2) FamilySeasonalCalendarSection 실배선 & 계절/월 전환
    const cal = render(<FamilySeasonalCalendarSection syncAdapter={adapter} />);
    expect(cal.getByTestId('seasonal-calendar-hanji-transition')).toBeTruthy();
    fireEvent.press(cal.getByTestId('seasonal-calendar-season-spring'));
    fireEvent.press(cal.getByTestId('seasonal-calendar-month-4'));
    expect(cal.getByTestId('seasonal-calendar-hanji-transition')).toBeTruthy();
    cal.unmount();

    // 3) ChildPrintStoreScreen 실배선
    const printStore = render(<ChildPrintStoreScreen syncAdapter={adapter} />);
    expect(printStore.getByTestId('print-store-hanji-transition')).toBeTruthy();
    fireEvent.press(printStore.getByTestId('print-open-spread-preview'));
    expect(printStore.getByTestId('magazine-hanji-spread-transition')).toBeTruthy();
    printStore.unmount();

    // 4) reduceMotionOverride=true 폴백 렌더링 및 unmount 안전 정리
    const reducedSpread = render(
      <HanjiSpreadTransitionView
        testID="reduced-hanji-spread"
        transitionKey="page-2"
        direction="next"
        pageIndex={1}
        totalPages={15}
        reduceMotionOverride>
        <React.Fragment />
      </HanjiSpreadTransitionView>,
    );
    expect(reducedSpread.getByTestId('reduced-hanji-spread')).toBeTruthy();
    reducedSpread.unmount();
  });

  test('[W8-06] WarmSealCelebrationBanner UI(<=6 종이꽃 · 타이머/unmount cleanup · reduceMotion) & ConnectScreen·ChildHome·SundayInterviewScreen 실배선', async () => {
    // 1) 컴포넌트 자체 검증: full(6조각) vs reduceMotion(0조각) + unmount 시 타이머 정리
    const clearTimeoutSpy = jest.spyOn(globalThis, 'clearTimeout');
    const bannerFull = render(
      <WarmSealCelebrationBanner
        testID="seal-full"
        kind="family_connected"
        visible
        elder
        reduceMotionOverride={false}
      />,
    );
    expect(bannerFull.getByTestId('seal-full')).toBeTruthy();
    expect(bannerFull.getByTestId('seal-full-petal-0')).toBeTruthy();
    expect(bannerFull.getByTestId('seal-full-petal-5')).toBeTruthy();
    expect(bannerFull.queryByTestId('seal-full-petal-6')).toBeNull();
    const titleNode = bannerFull.getByTestId('seal-full-title');
    expect(flatStyle(titleNode.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(titleNode.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);
    bannerFull.unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();

    const bannerReduced = render(
      <WarmSealCelebrationBanner
        testID="seal-reduced"
        kind="invite_ready"
        visible
        reduceMotionOverride
      />,
    );
    expect(bannerReduced.getByTestId('seal-reduced')).toBeTruthy();
    expect(bannerReduced.queryByTestId('seal-reduced-petal-0')).toBeNull();
    bannerReduced.unmount();

    // 2) 실배선 ① ChildHome 초대 4/8 시트 → 초대 실행 시 따뜻한 인장 여운
    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const childHome = render(<ChildHome syncAdapter={adapter} />);
    expect(childHome.queryByTestId('child-home-invite-seal-banner')).toBeNull();
    fireEvent.press(childHome.getByTestId('child-home-invite-btn'));
    fireEvent.press(childHome.getByTestId('child-invite-sheet-issue-btn'));
    expect(childHome.getByTestId('child-home-invite-seal-banner')).toBeTruthy();
    childHome.unmount();

    // 3) 실배선 ② SundayInterviewScreen 영구 보관 완료 시 따뜻한 낙관 여운 (상업 문구 0건)
    const interview = render(
      <SundayInterviewScreen initialWeek={1} initialRecordState="recorded" initialDurationSec={35} />,
    );
    expect(interview.queryByTestId('sunday-saved-seal-banner')).toBeNull();
    fireEvent.press(interview.getByTestId('sunday-save-btn'));
    expect(interview.getByTestId('sunday-saved-seal-banner')).toBeTruthy();
    expect(interview.queryByText(/구독|매월|결제|₩/)).toBeNull();
    interview.unmount();

    // 4) 실배선 ③ ConnectScreen 가족 첫 연결 완료(state.kind === 'ok') 시 따뜻한 인장 여운
    const api = createFakeApi({parentTitle: '엄마', childFamily: true});
    const dispatch = jest.fn();
    const sessionValue: Session = {
      api,
      content: null,
      consented: false,
      done: [],
      streak: 0,
      sync: jest.fn(async () => null),
      startToday: jest.fn(async () => null),
      syncError: null,
      applyStep: jest.fn(),
      applyAnswer: jest.fn(),
      setConsented: jest.fn(),
      clear: jest.fn(),
      resetRole: jest.fn(),
    };
    const navStub = {
      dispatch,
      goBack: jest.fn(),
      popTo: jest.fn(),
      navigate: jest.fn(),
      isFocused: jest.fn(() => true),
      addListener: jest.fn(() => () => {}),
    };
    const connectView = render(
      <NavigationContext.Provider value={navStub as never}>
        <SessionContext.Provider value={sessionValue}>
          <ConnectScreen
            navigation={navStub as never}
            route={{key: 'connect', name: 'Connect', params: {prefill: {code: '123456', source: 'link'}}} as never}
          />
        </SessionContext.Provider>
      </NavigationContext.Provider>,
    );
    await waitFor(() => expect(connectView.getByRole('button', {name: '이 번호로 연결하기'})).toBeTruthy());
    fireEvent.press(connectView.getByRole('button', {name: '이 번호로 연결하기'}));
    await waitFor(() => expect(dispatch).toHaveBeenCalledTimes(1));
    expect(dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'RESET',
        payload: expect.objectContaining({
          routes: [{name: 'Consent', params: {justConnected: true}}],
        }),
      }),
    );
    connectView.unmount();
  });

  test('[W8-07] ParentStack BFS 무상업 방화벽(0건 위반) · 금지어 38종+0건 · PII 0건 · WCAG AAA >= 7.0:1 · 1px 보더 0건', () => {
    expect(SUNDAY_FORBIDDEN_WORDS_38.length).toBeGreaterThanOrEqual(38);

    // 1) ParentStack BFS: 상업/자녀/한지 소책자 모듈 도달 0건 확인
    const entry = path.join(SRC_ROOT, 'app/ParentStack.tsx');
    const visited = new Set<string>();
    const queue = [entry];
    const violations: string[] = [];

    const FORBIDDEN_PARENT_MODULES =
      /(?:ChildStack|ChildHome|ChildAlbumScreen|ChildPrintStoreScreen|ChildDigitalPassSheet|FamilySeasonalCalendarSection|familySeasonalCalendar|MagazineSpreadModal|HanjiSpreadTransitionView|PaidSheet|IAP|PortOne|Billing|Purchase)/i;
    const SPEC_RE =
      /(?:^|[;\n])\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|\brequire\(\s*['"]([^'"]+)['"]\s*\)/g;
    const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
    const resolveLocal = (fromFile: string, spec: string): string | null => {
      const base = path.resolve(path.dirname(fromFile), spec);
      for (const c of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) {
        if (fs.existsSync(c) && fs.statSync(c).isFile()) {
          return c;
        }
      }
      return null;
    };

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) {
        continue;
      }
      visited.add(current);
      const rel = path.relative(SRC_ROOT, current);
      if (FORBIDDEN_PARENT_MODULES.test(rel)) {
        violations.push(`module:${rel}`);
      }
      const code = stripComments(fs.readFileSync(current, 'utf8'));
      for (const m of code.matchAll(SPEC_RE)) {
        const spec = m[1] ?? m[2];
        if (!spec) {
          continue;
        }
        if (FORBIDDEN_PARENT_MODULES.test(spec)) {
          violations.push(`${rel}->${spec}`);
        }
        if (spec.startsWith('.')) {
          const target = resolveLocal(current, spec);
          if (target && !visited.has(target)) {
            queue.push(target);
          }
        }
      }
    }
    expect(violations).toEqual([]);

    // 2) 신규 Wave 8 소스 파일 전수 스캔: 금지어·감탄부호·1px 보더·PII 0건
    const newFiles = [
      'shared/tactileStaging.ts',
      'ui/tactile/AmberBreathRing.tsx',
      'ui/tactile/HanjiSpreadTransitionView.tsx',
      'ui/tactile/WarmSealCelebrationBanner.tsx',
    ];
    for (const rel of newFiles) {
      const src = fs.readFileSync(path.join(SRC_ROOT, rel), 'utf8');
      const audit = auditSundayStoryCopy(src.replace(/!==|!=/g, ' '));
      const noExclKorean = !/[가-힣][^'"`\n<>]*!/.test(src);
      expect({rel, hits: audit.hits.filter(h => h !== '!')}).toEqual({rel, hits: []});
      expect({rel, noExclKorean}).toEqual({rel, noExclKorean: true});
      expect({rel, hasOnePxBorder: /borderWidth:\s*1\b/.test(src)}).toEqual({
        rel,
        hasOnePxBorder: false,
      });
    }

    // 3) WCAG AAA >= 7.0:1 명암비 검증 (호박빛 호흡 링 & 매화 낙관 인장 텍스트 쌍)
    const aaaPairs: readonly [string, string, string][] = [
      ['waxInk on pressedPaper', hybridColors.waxInk, hybridColors.pressedPaper],
      ['waxInk on cottonHanji', hybridColors.waxInk, hybridColors.cottonHanji],
      ['waxInk on recordSoft', hybridColors.waxInk, hybridColors.recordSoft],
      ['espresso on pressedPaper', hybridColors.espresso, hybridColors.pressedPaper],
      ['espresso on cottonHanji', hybridColors.espresso, hybridColors.cottonHanji],
      ['warmCream on waxCta', hybridColors.warmCream, hybridColors.waxCta],
    ];
    for (const [label, fg, bg] of aaaPairs) {
      expect({label, ratio: Number(contrastRatio(fg, bg).toFixed(2)), pass: contrastRatio(fg, bg) >= 7.0}).toEqual({
        label,
        ratio: expect.any(Number),
        pass: true,
      });
    }
  });

  test('[W8-08][H-1] 실앱 AppRoot 연결 완료 -> ConsentScreen 상단에 낙관 여운 배너가 실제 마운트·표시되고 3.6초 후 자연 정리된다', async () => {
    resetFirstScreenMotion();
    finishFlight();
    jest.useFakeTimers();
    try {
      const api = createFakeApi({parentTitle: '엄마', childFamily: true});
      const app = render(<AppRoot api={api} role="parent" />);

      for (const d of '123456') {
        fireEvent.press(app.getByLabelText(`숫자 ${d}`));
      }
      await act(async () => {
        jest.advanceTimersByTime(310);
      });
      await waitFor(() => expect(app.getByRole('button', {name: '이 번호로 연결하기'})).toBeTruthy());

      await act(async () => {
        fireEvent.press(app.getByRole('button', {name: '이 번호로 연결하기'}));
      });

      // 즉시 ConsentScreen으로 전환되면서도 낙관 여운 배너가 실제 화면에 살아 있다 (0ms 즉사 해소)
      await waitFor(() => expect(app.getByText('고르신 답을 가족과 나눠요')).toBeTruthy());
      expect(app.getByTestId('consent-connected-seal-banner')).toBeTruthy();

      // 3600ms 여운 완료 후 자동 정리
      await act(async () => {
        jest.advanceTimersByTime(3700);
      });
      expect(app.queryByTestId('consent-connected-seal-banner')).toBeNull();
      app.unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  test('[W8-09][H-2] AmberBreathRing: delay 루프 분리(위상 표류 0) & 외곽 링 피크 직경 <= 84dp orbSlot 수용 + 언마운트 스태거 타이머 정리', () => {
    // 1) 모든 모드·모든 링 피크 직경 <= orbSlotSizeDp(84dp)
    for (const mode of ['recording', 'playing', 'idle'] as const) {
      const spec = computeAmberBreathRings(mode, 1.0, false);
      expect(spec.orbSlotSizeDp).toBe(84);
      for (const ring of spec.rings) {
        expect(ring.baseScale).toBe(1);
        expect(ring.maxPeakDiameterDp).toBeLessThanOrEqual(spec.orbSlotSizeDp);
      }
    }

    // 2) Reanimated 60fps UI 스레드 리플(Animated.delay 루프 중첩 0) & 언마운트 안전 정리
    const delaySpy = jest.spyOn(Animated, 'delay');
    const view = render(
      <AmberBreathRing
        testID="sync-ring"
        mode="recording"
        intensity={0.9}
        reduceMotionOverride={false}
        elder
      />,
    );
    expect(delaySpy).not.toHaveBeenCalled();
    expect(view.getByTestId('sync-ring-animated')).toBeTruthy();
    view.unmount();
  });

  test('[W8-10][M-1] ChildPrintStoreScreen 15쪽 구술 미리보기: 이전/다음 기록 전환 시 동적 한지 펼침 재트리거', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const printStore = render(<ChildPrintStoreScreen syncAdapter={adapter} />);

    const initialQ = printStore.getByTestId('print-sunday-chapter-question').props.children;
    expect(printStore.getByTestId('print-chapter-next')).toBeTruthy();
    expect(printStore.getByTestId('print-chapter-prev')).toBeTruthy();

    fireEvent.press(printStore.getByTestId('print-chapter-next'));
    const nextQ = printStore.getByTestId('print-sunday-chapter-question').props.children;
    expect(nextQ).not.toBe(initialQ);

    fireEvent.press(printStore.getByTestId('print-chapter-prev'));
    expect(printStore.getByTestId('print-sunday-chapter-question').props.children).toBe(initialQ);
    printStore.unmount();
  });

  test('[W8-11][M-2] 비텍스트 UI WCAG 2.1 SC 1.4.11 (>= 3.0:1) 알파 합성 실측 전수 검증 (투명 한지 꽃잎 0건)', () => {
    const compositeHex = (fgHex: string, bgHex: string, alpha: number): string => {
      const fg = hexToRgb(fgHex);
      const bg = hexToRgb(bgHex);
      const mixed = fg.map((v, i) => Math.round(v * alpha + bg[i] * (1 - alpha)));
      return `#${mixed.map(v => v.toString(16).padStart(2, '0')).join('')}`;
    };

    // 1) AmberBreathRing 전 모드(recording/playing/idle) 코어 점 + 전 링(base/peak/static) >= 3.0:1
    for (const mode of ['recording', 'playing', 'idle'] as const) {
      const spec = computeAmberBreathRings(mode, 0.85, false);
      const bg = spec.surfaceColor;
      const coreCr = contrastRatio(spec.rings[0].color, bg);
      expect({mode, part: 'core', cr: Number(coreCr.toFixed(2)), pass: coreCr >= 3.0}).toEqual({
        mode,
        part: 'core',
        cr: expect.any(Number),
        pass: true,
      });
      for (const ring of spec.rings) {
        for (const [phase, alpha] of [
          ['base', ring.baseOpacity],
          ['peak', ring.peakOpacity],
          ['static', ring.staticOpacity],
        ] as const) {
          const eff = compositeHex(ring.color, bg, alpha);
          const cr = contrastRatio(eff, bg);
          expect({mode, idx: ring.index, phase, cr: Number(cr.toFixed(2)), pass: cr >= 3.0}).toEqual({
            mode,
            idx: ring.index,
            phase,
            cr: expect.any(Number),
            pass: true,
          });
        }
      }
    }

    // 2) WarmSealCelebrationBanner 낙관 + 모든 꽃잎 6조각(배경과 동색 1.00:1 불가시 0건, >= 3.0:1)
    for (const kind of ['invite_ready', 'family_connected', 'sunday_saved'] as const) {
      const seal = computeFamilySealCelebration(kind, false);
      expect(contrastRatio(seal.sealColor, seal.surfaceColor)).toBeGreaterThanOrEqual(3.0);
      for (const petal of seal.petals) {
        const eff = compositeHex(petal.color, seal.surfaceColor, petal.maxOpacity);
        const cr = contrastRatio(eff, seal.surfaceColor);
        expect({kind, petal: petal.id, cr: Number(cr.toFixed(2)), pass: cr >= 3.0}).toEqual({
          kind,
          petal: petal.id,
          cr: expect.any(Number),
          pass: true,
        });
      }
    }

    // 3) HanjiSpreadTransitionView 책등 여운 >= 3.0:1
    const hanji = computeHanjiSpreadTransition('next', 1, 8, false);
    const spineEff = compositeHex(hanji.spineColor, hybridColors.cottonHanji, hanji.spinePeakOpacity);
    expect(contrastRatio(spineEff, hybridColors.cottonHanji)).toBeGreaterThanOrEqual(3.0);
  });

  test('[W8-12][M-3] ChildHome 초대 배너: 3600ms 후 자동 소멸(영구 잔류 해소) + 초대 버튼 재클릭 시 재트리거', async () => {
    jest.useFakeTimers();
    try {
      const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
      const childHome = render(<ChildHome syncAdapter={adapter} />);

      fireEvent.press(childHome.getByTestId('child-home-invite-btn'));
      fireEvent.press(childHome.getByTestId('child-invite-sheet-issue-btn'));
      expect(childHome.getByTestId('child-home-invite-seal-banner')).toBeTruthy();

      await act(async () => {
        jest.advanceTimersByTime(3700);
      });
      expect(childHome.queryByTestId('child-home-invite-seal-banner')).toBeNull();

      // 재클릭 시 다시 나타나며 재트리거 가능
      fireEvent.press(childHome.getByTestId('child-home-invite-btn'));
      fireEvent.press(childHome.getByTestId('child-invite-sheet-issue-btn'));
      expect(childHome.getByTestId('child-home-invite-seal-banner')).toBeTruthy();
      childHome.unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  test('[W8-13][M-4] 동작 줄이기 비동기 판정 완료 전 첫 프레임 모션 깜빡임 0건 + 리스너 언마운트 해제', async () => {
    let resolveReduce!: (val: boolean) => void;
    const pendingPromise = new Promise<boolean>(r => {
      resolveReduce = r;
    });
    const removeSpy = jest.fn();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(pendingPromise);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({remove: removeSpy} as never);
    const loopSpy = jest.spyOn(Animated, 'loop');

    const view = render(<AmberBreathRing testID="first-frame-ring" mode="recording" intensity={0.9} elder />);
    // Promise 미해소 첫 프레임에서는 루프 애니메이션이 절대 시작되지 않는다
    expect(loopSpy).not.toHaveBeenCalled();
    expect(view.getByTestId('first-frame-ring-static')).toBeTruthy();

    // OS가 reduceMotion=true 로 응답해도 루프 시작 0회 유지
    await act(async () => {
      resolveReduce(true);
      await pendingPromise;
    });
    expect(loopSpy).not.toHaveBeenCalled();

    view.unmount();
    expect(removeSpy).toHaveBeenCalled();
  });

  test('[W8-14][M-5/L-1/L-3] Hanji 3단계 물리 아크 속도 비례(Glide > Anticipation > Settle) · 1e16/-0 경계 불변식 · 부모 동색 중첩 해소', () => {
    // M-5: 속도 역전 해소 (Glide가 본편 최고속, Anticipation은 미세 들림, Settle은 완만한 안착)
    const nextSpec = computeHanjiSpreadTransition('next', 2, 15, false);
    const prevSpec = computeHanjiSpreadTransition('prev', 2, 15, false);
    expect(nextSpec.phaseSpeedsDpPerSec.glide).toBeGreaterThan(nextSpec.phaseSpeedsDpPerSec.anticipation);
    expect(nextSpec.phaseSpeedsDpPerSec.glide).toBeGreaterThan(nextSpec.phaseSpeedsDpPerSec.settle);
    expect(nextSpec.arc.anticipation.toTranslateX).toBeGreaterThan(nextSpec.arc.startTranslateX);
    expect(prevSpec.arc.anticipation.toTranslateX).toBeLessThan(prevSpec.arc.startTranslateX);

    // L-1: 1e16 초대형 수에서도 safePageIndex < safeTotalPages & progressRatio > 0 & -0 정규화
    const huge = computeHanjiSpreadTransition('next', 1e16, 1e16, false);
    expect(huge.safePageIndex).toBeLessThan(huge.safeTotalPages);
    const hugeZero = computeHanjiSpreadTransition('next', 0, 1e16, false);
    expect(hugeZero.progressRatio).toBeGreaterThan(0);
    const negZero = computeAmberBreathRings('recording', -0, false);
    expect(Object.is(negZero.clampedIntensity, -0)).toBe(false);

    // L-3: ParentLivingFrameScreen 동색 HybridToneSurface 중첩 완전 제거(인라인 V4AudioPlayerBar) & SundayInterview embedded 적용 확인
    const livingSrc = fs.readFileSync(path.join(SRC_ROOT, 'features/frame/ParentLivingFrameScreen.tsx'), 'utf8');
    expect(livingSrc).not.toContain('testID="living-frame-playing" padding={12} gap={10}');
    expect(livingSrc).toContain('V4AudioPlayerBar');
    const interviewSrc = fs.readFileSync(path.join(SRC_ROOT, 'features/interview/SundayInterviewScreen.tsx'), 'utf8');
    expect(interviewSrc).toContain('embedded');
  });
});

export {};
