declare const __dirname: string;
const fs: {
  readdirSync(p: string): string[];
  readFileSync(p: string, e: 'utf8'): string;
} = require('fs');
const path: {
  join(...p: string[]): string;
  resolve(...p: string[]): string;
} = require('path');

import {
  HANJI_MAX_FOLD_ANGLE_DEG,
  HANJI_ONE_TAP_MIN_TARGET_DP,
  HANJI_REDUCE_MOTION_FADE_MS,
  HANJI_TEAR_THRESHOLD,
  MAX_CELEBRATION_PETALS,
  PETAL_COLOR_CAMELLIA,
  PETAL_COLOR_WARM_GOLD,
  PETAL_MAX_OPACITY,
  PETAL_MAX_SWAY_ROTATION_DEG,
  SENIOR_BRAND_MOTION_COLORS,
  SENIOR_MAX_TILT_DEG,
  SENIOR_MIN_TOUCH_TARGET_DP,
  SENIOR_MOTION_MAX_DURATION_MS,
  SENIOR_MOTION_PRESETS,
  SENIOR_REDUCE_MOTION_DISSOLVE_MS,
  WAVEFORM_BAR_COUNT,
  WAVEFORM_IDLE_MAX_HEIGHT,
  WAVEFORM_MAX_BAR_HEIGHT,
  WAVEFORM_MAX_RECORDING_SECONDS,
  WAVEFORM_MIN_BAR_HEIGHT,
  WAVEFORM_REDUCE_MOTION_STEPS,
  clampSeniorDurationMs,
  clampSeniorRotationDeg,
  computeHanjiFoldAngleDeg,
  computeHanjiTearFrame,
  computeIdleBreathingBars,
  createHanjiTearController,
  createPetalCelebrationPlan,
  createVoiceWaveformEngine,
  isApprovedWarmCelebrationColor,
  isMotionSafeForSeniors,
  isZeroRedXCelebrationPlan,
  normalizeMicDbToUnit,
  normalizeTearProgress,
  releaseHanjiTearDrag,
  resolveHanjiHapticTier,
  resolveSeniorMotionPolicy,
  respectReduceMotion,
  samplePetalPosition,
  smoothWaveformBars,
  triggerOneTapHanjiTear,
} from '../v5/motion';

describe('G-S3: 가화만사성 어르신 촉각·물리 모션 Pod (한지일력·꽃잎·12바파형·ReduceMotion)', () => {
  describe('1. seniorMotionPolicy — 어르신 멀미 0% 프리셋 & Reduce Motion 존중', () => {
    test('fadeOnly 및 모든 전환 프리셋은 maxDurationMs <= 380, 급가속·흔들림·백색 플래시 0%를 만족한다', () => {
      expect(SENIOR_MOTION_MAX_DURATION_MS).toBe(380);
      expect(SENIOR_REDUCE_MOTION_DISSOLVE_MS).toBe(220);
      expect(SENIOR_MIN_TOUCH_TARGET_DP).toBeGreaterThanOrEqual(56);
      expect(SENIOR_MAX_TILT_DEG).toBe(14);
      expect(SENIOR_BRAND_MOTION_COLORS.hanjiBg).toBe('#F5EFE6');

      const presets = Object.values(SENIOR_MOTION_PRESETS);
      expect(presets.length).toBeGreaterThanOrEqual(4);
      for (const preset of presets) {
        expect(preset.durationMs).toBeLessThanOrEqual(380);
        expect(preset.maxRotationDeg).toBeLessThanOrEqual(14);
        expect(preset.allowShake).toBe(false);
        expect(preset.allowSuddenAcceleration).toBe(false);
        expect(preset.allowFlashWhite).toBe(false);
        expect(preset.backgroundColor).toBe('#F5EFE6');
      }

      expect(SENIOR_MOTION_PRESETS.fadeOnly.opacityOnly).toBe(true);
      expect(SENIOR_MOTION_PRESETS.fadeOnly.translateYPx).toBe(0);
    });

    test('OS Reduce Motion 또는 화면 읽기 활성 시 220ms 순수 투명도 디졸브로 강제 전환된다', () => {
      const reduced = resolveSeniorMotionPolicy({
        reduceMotion: true,
        requestedPreset: 'gentleReveal',
      });
      expect(reduced.reduceMotionActive).toBe(true);
      expect(reduced.preset.id).toBe('reduceMotionDissolve');
      expect(reduced.durationMs).toBe(220);
      expect(reduced.opacityOnly).toBe(true);
      expect(reduced.maxTiltDeg).toBe(0);
      expect(reduced.disableParticles).toBe(true);

      const readerReduced = resolveSeniorMotionPolicy({
        screenReaderEnabled: true,
        requestedPreset: 'hanjiDissolve',
      });
      expect(readerReduced.reduceMotionActive).toBe(true);
      expect(readerReduced.durationMs).toBe(220);

      expect(clampSeniorDurationMs(900, false)).toBe(380);
      expect(clampSeniorDurationMs(350, true)).toBe(220);
      expect(clampSeniorRotationDeg(45, false)).toBe(14);
      expect(clampSeniorRotationDeg(-30, false)).toBe(-14);
      expect(clampSeniorRotationDeg(12, true)).toBe(0);
      expect(respectReduceMotion(true, 'slide', 'fade')).toBe('fade');
      expect(respectReduceMotion(false, 'slide', 'fade')).toBe('slide');
    });

    test('isMotionSafeForSeniors는 380ms 초과·14deg 초과·흔들림·급가속·백색 플래시를 차단한다', () => {
      expect(
        isMotionSafeForSeniors({
          durationMs: 320,
          maxRotationDeg: 14,
          hasShake: false,
          hasSuddenAcceleration: false,
          hasWhiteFlash: false,
        }),
      ).toBe(true);
      expect(isMotionSafeForSeniors({durationMs: 420})).toBe(false);
      expect(isMotionSafeForSeniors({durationMs: 280, maxRotationDeg: 15})).toBe(
        false,
      );
      expect(isMotionSafeForSeniors({durationMs: 280, hasShake: true})).toBe(
        false,
      );
      expect(
        isMotionSafeForSeniors({durationMs: 280, hasSuddenAcceleration: true}),
      ).toBe(false);
      expect(
        isMotionSafeForSeniors({durationMs: 280, hasWhiteFlash: true}),
      ).toBe(false);
    });
  });

  describe('2. hanjiTearPhysics — 드래그 한지 일력 물리·햅틱·14deg 상한·1탭 대체·Reduce Motion', () => {
    test('드래그 진행도(0..1) 정규화 및 임계치(>= 0.58) 경계값을 정확히 판정한다', () => {
      expect(HANJI_TEAR_THRESHOLD).toBe(0.58);
      expect(normalizeTearProgress({dragY: -40})).toBe(0);
      expect(normalizeTearProgress({dragY: 999})).toBe(1);
      expect(normalizeTearProgress({progress: Number.NaN})).toBe(0);

      const justBelow = computeHanjiTearFrame({progress: 0.579});
      expect(justBelow.isThresholdReached).toBe(false);
      expect(justBelow.hapticTier).toBe('paper_rustle');

      const atThreshold = computeHanjiTearFrame({progress: 0.58});
      expect(atThreshold.isThresholdReached).toBe(true);
      expect(atThreshold.hapticTier).toBe('paper_tear_complete');

      const cancelRelease = releaseHanjiTearDrag({progress: 0.57});
      expect(cancelRelease.torn).toBe(false);
      expect(cancelRelease.hapticTier).toBe('none');

      const commitRelease = releaseHanjiTearDrag({progress: 0.58});
      expect(commitRelease.torn).toBe(true);
      expect(commitRelease.hapticTier).toBe('paper_tear_complete');
      expect(commitRelease.durationMs).toBeLessThanOrEqual(380);
    });

    test('종이 젖힘 각도는 어떤 과도한 드래그에도 최대 14deg를 넘지 않는다', () => {
      expect(HANJI_MAX_FOLD_ANGLE_DEG).toBe(14);
      expect(computeHanjiFoldAngleDeg(0)).toBe(0);
      expect(computeHanjiFoldAngleDeg(0.5)).toBeLessThanOrEqual(14);
      expect(computeHanjiFoldAngleDeg(1)).toBeLessThanOrEqual(14);
      expect(computeHanjiFoldAngleDeg(5)).toBe(14);

      const extremeFrame = computeHanjiTearFrame({dragY: 5000});
      expect(extremeFrame.foldAngleDeg).toBeLessThanOrEqual(14);
      expect(Math.abs(extremeFrame.signedFoldAngleDeg)).toBeLessThanOrEqual(14);
    });

    test('햅틱 티어는 paper_rustle -> paper_tear_complete 순서로 중복 없이 발화하고 찢김 후 멱등을 유지한다', () => {
      expect(resolveHanjiHapticTier(0.05)).toBe('none');
      expect(resolveHanjiHapticTier(0.25)).toBe('paper_rustle');
      expect(resolveHanjiHapticTier(0.6)).toBe('paper_tear_complete');
      expect(resolveHanjiHapticTier(0.9, true)).toBe('none');

      const ctrl = createHanjiTearController({dragDistancePx: 100});
      ctrl.onDrag(5);
      ctrl.onDrag(20);
      ctrl.onDrag(40);
      ctrl.onDrag(62);
      ctrl.onDrag(85);
      const commit = ctrl.onRelease();

      expect(commit.torn).toBe(true);
      expect(ctrl.getState().emittedHaptics).toEqual([
        'paper_rustle',
        'paper_tear_complete',
      ]);

      // 이미 찢긴 뒤 추가 드래그/릴리스에도 햅틱이 재발화되지 않아야 한다
      const secondCommit = ctrl.onRelease();
      expect(secondCommit.torn).toBe(true);
      expect(secondCommit.hapticTier).toBe('none');
      expect(ctrl.getState().emittedHaptics).toEqual([
        'paper_rustle',
        'paper_tear_complete',
      ]);
    });

    test('1탭 대체 찢기는 손가락 떨림이 있는 어르신도 56dp+ 버튼 1탭으로 100% 찢기를 완료한다', () => {
      expect(HANJI_ONE_TAP_MIN_TARGET_DP).toBeGreaterThanOrEqual(56);
      const oneTap = triggerOneTapHanjiTear({reduceMotion: false});
      expect(oneTap.torn).toBe(true);
      expect(oneTap.triggerSource).toBe('one_tap');
      expect(oneTap.progress).toBe(1);
      expect(oneTap.foldAngleDeg).toBeLessThanOrEqual(14);
      expect(oneTap.hapticTier).toBe('paper_tear_complete');
      expect(oneTap.accessibilityMinTargetDp).toBeGreaterThanOrEqual(56);

      const ctrl = createHanjiTearController();
      const ctrlTap = ctrl.triggerOneTap();
      expect(ctrlTap.torn).toBe(true);
      expect(ctrl.getState().torn).toBe(true);
      expect(ctrl.getState().emittedHaptics).toEqual(['paper_tear_complete']);
    });

    test('OS Reduce Motion 활성 시 젖힘 각도 0deg + 220ms 부드러운 페이드 디졸브로 자동 전환한다', () => {
      expect(HANJI_REDUCE_MOTION_FADE_MS).toBe(220);

      const frame = computeHanjiTearFrame({progress: 0.7, reduceMotion: true});
      expect(frame.mode).toBe('reduce_motion_fade');
      expect(frame.foldAngleDeg).toBe(0);
      expect(frame.perforationGapPx).toBe(0);
      expect(frame.transitionDurationMs).toBe(220);
      expect(frame.motionPreset).toBe('reduceMotionDissolve');
      expect(frame.sheetOpacity).toBeCloseTo(0.3, 2);

      const dragDone = releaseHanjiTearDrag({
        progress: 0.65,
        reduceMotion: true,
      });
      expect(dragDone.mode).toBe('reduce_motion_fade');
      expect(dragDone.foldAngleDeg).toBe(0);
      expect(dragDone.durationMs).toBe(220);
      expect(dragDone.opacityFrom).toBe(1);
      expect(dragDone.opacityTo).toBe(0);

      const tapDone = triggerOneTapHanjiTear({reduceMotion: true});
      expect(tapDone.mode).toBe('reduce_motion_fade');
      expect(tapDone.foldAngleDeg).toBe(0);
      expect(tapDone.durationMs).toBe(220);
    });
  });

  describe('3. petalCelebration — 빨간 X 0% · 동백/황금 온기 꽃잎(<= 8개) · Reduce Motion 정적 테두리', () => {
    test('꽃잎 개수는 항상 <= 8개로 제한되며 동백(#B84A39)·황금 온기(#E8B86D) 팔레트와 느린 낙하 곡선을 사용한다', () => {
      expect(MAX_CELEBRATION_PETALS).toBe(8);
      const plan = createPetalCelebrationPlan({count: 24, theme: 'camellia'});

      expect(plan.mode).toBe('drifting_petals');
      expect(plan.hasRedX).toBe(false);
      expect(plan.hasErrorShake).toBe(false);
      expect(plan.petals.length).toBeLessThanOrEqual(8);
      expect(plan.petals.length).toBe(8);
      expect(isZeroRedXCelebrationPlan(plan)).toBe(true);

      const colors = new Set(plan.petals.map(p => p.color));
      expect(colors.has(PETAL_COLOR_CAMELLIA)).toBe(true);
      expect(colors.has(PETAL_COLOR_WARM_GOLD)).toBe(true);

      for (const petal of plan.petals) {
        expect(isApprovedWarmCelebrationColor(petal.color)).toBe(true);
        expect(petal.durationMs).toBeGreaterThanOrEqual(1850);
        expect(petal.maxRotationDeg).toBeLessThanOrEqual(
          PETAL_MAX_SWAY_ROTATION_DEG,
        );
        expect(petal.maxOpacity).toBeLessThanOrEqual(PETAL_MAX_OPACITY);

        // 낙하 중 모든 시점에서 회전 <= 14deg 및 눈부심 상한 준수
        for (const t of [0, 300, 900, 1500, 2100, 3000]) {
          const sample = samplePetalPosition(petal, t);
          expect(Math.abs(sample.rotationDeg)).toBeLessThanOrEqual(14);
          expect(sample.opacity).toBeLessThanOrEqual(PETAL_MAX_OPACITY);
        }
      }
    });

    test('오답/재도전 격려(gentle_encouragement)에도 빨간 X 0% · 흔들림 0% · 따뜻한 테두리 광택만 제공한다', () => {
      const gentle = createPetalCelebrationPlan({
        feedbackKind: 'gentle_encouragement',
      });
      expect(gentle.hasRedX).toBe(false);
      expect(gentle.hasErrorShake).toBe(false);
      expect(gentle.mode).toBe('static_warm_border_glow');
      expect(gentle.petals.length).toBe(0);
      expect(gentle.staticBorderGlow.enabled).toBe(true);
      expect(gentle.staticBorderGlow.borderColor).toBe(PETAL_COLOR_WARM_GOLD);
      expect(isZeroRedXCelebrationPlan(gentle)).toBe(true);
      expect(isApprovedWarmCelebrationColor('#FF0000')).toBe(false);
      expect(isApprovedWarmCelebrationColor('#EF4444')).toBe(false);
    });

    test('OS Reduce Motion 활성 시 꽃잎 파티클 0개 + 정적 따뜻한 테두리 광택(220ms)으로 전환한다', () => {
      const reduced = createPetalCelebrationPlan({
        count: 8,
        reduceMotion: true,
      });
      expect(reduced.mode).toBe('static_warm_border_glow');
      expect(reduced.petals.length).toBe(0);
      expect(reduced.staticBorderGlow.enabled).toBe(true);
      expect(reduced.staticBorderGlow.isStatic).toBe(true);
      expect(reduced.staticBorderGlow.transitionDurationMs).toBe(220);
      expect(reduced.staticBorderGlow.backgroundTint).toBe('#F5EFE6');
      expect(isZeroRedXCelebrationPlan(reduced)).toBe(true);
    });
  });

  describe('4. voiceWaveformPhysics — 60초 목소리 엽서 12바 정규화·지수 평활화·숨쉬기·Reduce Motion 스텝 게이지', () => {
    test('마이크 dB(-60..0 dB) 정규화 및 12바 높이(0.14..1.0) 불변식을 유지한다', () => {
      expect(WAVEFORM_BAR_COUNT).toBe(12);
      expect(WAVEFORM_MIN_BAR_HEIGHT).toBe(0.14);
      expect(WAVEFORM_MAX_BAR_HEIGHT).toBe(1.0);
      expect(WAVEFORM_MAX_RECORDING_SECONDS).toBe(60);

      expect(normalizeMicDbToUnit(-90)).toBe(0);
      expect(normalizeMicDbToUnit(-60)).toBe(0);
      expect(normalizeMicDbToUnit(-30)).toBe(0.5);
      expect(normalizeMicDbToUnit(0)).toBe(1);
      expect(normalizeMicDbToUnit(12)).toBe(1);

      const engine = createVoiceWaveformEngine();
      const s1 = engine.updateFromDb(-12, {
        mode: 'recording',
        phaseMs: 400,
        elapsedSec: 18,
      });
      expect(s1.bars.length).toBe(12);
      expect(s1.elapsedSec).toBe(18);
      expect(s1.remainingSec).toBe(42);
      expect(s1.renderStyle).toBe('smooth_12bar');
      for (const h of s1.bars) {
        expect(h).toBeGreaterThanOrEqual(0.14);
        expect(h).toBeLessThanOrEqual(1.0);
      }

      // 60초 초과 입력은 안전하게 60초로 클램프된다
      const clamped60 = engine.updateFromDb(-10, {elapsedSec: 95});
      expect(clamped60.elapsedSec).toBe(60);
      expect(clamped60.remainingSec).toBe(0);
    });

    test('지수 평활화(EMA)는 급격한 -60dB -> 0dB 스파이크에서도 깜빡임 없이 부드럽게 상승·하강한다', () => {
      const baseline = Array.from({length: 12}, () => 0.14);
      const fullSpike = Array.from({length: 12}, () => 1.0);

      const step1 = smoothWaveformBars(baseline, fullSpike);
      const step2 = smoothWaveformBars(step1, fullSpike);
      const step3 = smoothWaveformBars(step2, fullSpike);

      // 첫 프레임에 1.0으로 급발진하지 않고 점진적으로 상승
      expect(step1[5]).toBeGreaterThan(0.14);
      expect(step1[5]).toBeLessThan(0.55);
      expect(step2[5]).toBeGreaterThan(step1[5]);
      expect(step3[5]).toBeGreaterThan(step2[5]);

      // 급하강 시에도 Release EMA가 더 부드럽게 감속한다
      const decay1 = smoothWaveformBars(step3, baseline);
      expect(decay1[5]).toBeLessThan(step3[5]);
      expect(decay1[5]).toBeGreaterThan(0.14);
    });

    test('무음/녹음 대기 시 0.14..0.34 범위의 부드러운 숨쉬기 리듬을 생성한다', () => {
      const t0 = computeIdleBreathingBars(0, false);
      const t900 = computeIdleBreathingBars(900, false);
      expect(t0.length).toBe(12);
      expect(t900.length).toBe(12);
      for (const h of [...t0, ...t900]) {
        expect(h).toBeGreaterThanOrEqual(0.14);
        expect(h).toBeLessThanOrEqual(WAVEFORM_IDLE_MAX_HEIGHT);
      }
      // 시간이 흐르며 부드럽게 호흡 변화
      expect(t900[5]).not.toBe(t0[5]);

      const engine = createVoiceWaveformEngine();
      const idleState = engine.tickIdle(1200);
      expect(idleState.isBreathingIdle).toBe(true);
      expect(idleState.bars.length).toBe(12);
    });

    test('OS Reduce Motion 활성 시 잔잔한 5단계 스텝 게이지로 전환하고 무음 흔들림을 0으로 고정한다', () => {
      const stepSet = new Set<number>(WAVEFORM_REDUCE_MOTION_STEPS);
      const engine = createVoiceWaveformEngine({reduceMotion: true});

      const idleA = engine.tickIdle(0);
      const idleB = engine.tickIdle(1800);
      expect(idleA.renderStyle).toBe('calm_step_gauge');
      expect(idleA.bars).toEqual(idleB.bars);

      const speaking = engine.updateFromDb(-15, {
        mode: 'recording',
        elapsedSec: 12,
      });
      expect(speaking.renderStyle).toBe('calm_step_gauge');
      expect(speaking.bars.length).toBe(12);
      expect(speaking.activeStepCount).toBeGreaterThan(0);
      for (const h of speaking.bars) {
        expect(stepSet.has(h)).toBe(true);
      }
    });
  });

  describe('5. 가화만사성 어르신 절대 가드레일 — 결제/가격/진단/금지 문구 0건', () => {
    test('app/src/v5/motion/ 전 파일에 어르신 금지 문구 및 원색 경고 적색 리터럴이 0건이다', () => {
      const motionDir = path.resolve(__dirname, '../v5/motion');
      const files = fs.readdirSync(motionDir).filter(f => f.endsWith('.ts'));
      expect(files.sort()).toEqual([
        'hanjiTearPhysics.ts',
        'index.ts',
        'petalCelebration.ts',
        'seniorMotionPolicy.ts',
        'voiceWaveformPhysics.ts',
      ]);

      const FORBIDDEN_LITERALS = [
        '₩2,900',
        '₩24,900',
        '결제',
        '구독',
        '업그레이드',
        '치매',
        '유료',
        '가격',
        '진단',
        '잠금 해제',
        'Sign in with Apple',
        'StoreKit',
        'RevenueCat',
        '#FF0000',
        '#EF4444',
        '#DC2626',
      ];

      for (const file of files) {
        const content = fs.readFileSync(path.join(motionDir, file), 'utf8');
        for (const token of FORBIDDEN_LITERALS) {
          expect(content.includes(token)).toBe(false);
        }
      }
    });
  });
});
