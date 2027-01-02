/**
 * 가화만사성 v5.0 물리 한지 종이 일력 찢기 (TearOffCalendar).
 * - Reanimated 4.8 + Gesture 3.5 + PanResponder 종이 잡아당겨 찢기 물리(0..1 절취선 벌어짐 · 종이 기울기 ·
 *   임계점 햅틱 · 종이 찢어짐 피드백 · 펄럭이며 날아가는 애니메이션) + >= 58dp 1탭 접근성 버튼.
 * - 중첩 GestureHandlerRootView 제거 + activeOffsetY(12)/failOffsetX([-24, 24]) 및
 *   부모 ScrollView 스크롤 잠금 콜백(onScrollLockChange)으로 스크롤 충돌을 0건으로 차단한다.
 * - 찢기 완료 시 오늘의 가족 메시지·인사말 + 음성 출처 배지 + 12바 파형을 함께 선보인다.
 */
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AccessibilityInfo,
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  Vibration,
  View,
  type GestureResponderEvent,
} from 'react-native';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {Circle, Line, Path} from 'react-native-svg';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {triggerTactileHaptic} from '../../ui/haptic';
import {useSafeInsetsOptional} from '../../ui/safeInsets';
import {
  defaultCheckinStorage,
  formatWeekdayKo,
  getDailyGreetingForTime,
  loadDailyCheckin,
  recordDailyTearOff,
  type CheckinStorage,
  type DailyCheckinRecord,
} from '../checkin/dailyCheckin';
import {getSeasonalWatercolor} from '../content/hanjiWatercolorRegistry';
import {getCalendarEntryForDate} from '../content/seasonalCalendar365';
import {
  HANJI_MAX_FOLD_ANGLE_DEG,
  HANJI_REDUCE_MOTION_FADE_MS,
  computeHanjiFoldAngleDeg,
  resolveHanjiHapticTier,
  triggerOneTapHanjiTear,
  type HanjiHapticTier,
} from '../motion/hanjiTearPhysics';
import {
  playResolvedVoice,
  resolveVoicePlayback,
  type VoiceBadgeMeta,
} from '../voice/voiceAdapter';
import {KoText as Text} from './KoText';
import {VoiceSourceBadge} from './VoiceSourceBadge';
import {VoiceWaveform12Bar} from './VoiceWaveform12Bar';

export const TEAR_THRESHOLD_Y = 72;
export const TEAR_MAX_PULL_Y = 180;

export interface TearOffCalendarViewportInput {
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly fontScale: number;
  readonly insetTop?: number;
  readonly insetBottom?: number;
}

export interface TearOffCalendarViewportLayout {
  readonly isCompactViewport: boolean;
  readonly isLargeFont: boolean;
  readonly isExtraLargeFont: boolean;
  readonly dayFontSize: number;
  readonly dayMaxScale: number;
  readonly motifHeight: number;
  readonly sheetPaddingV: number;
  readonly sheetPaddingH: number;
  readonly sheetGap: number;
  readonly actionAreaPaddingBottom: number;
  readonly ctaMinHeight: number;
  readonly usableViewportHeight: number;
  readonly estimatedCardHeight: number;
  readonly gestureCollisionPx: number;
  readonly fitsSingleViewport: boolean;
}

/**
 * 360dp 소형 기기 및 fontScale 2.0 환경에서 물리 한지 일력 찢기 영역과 하단 CTA 버튼이
 * 스크롤·잘림·제스처바 충돌 없이 한눈에 0px 잘림으로 노출되도록 여백·크기를 정밀 계산한다.
 */
export function computeTearOffCalendarViewportLayout(
  input: TearOffCalendarViewportInput,
): TearOffCalendarViewportLayout {
  const safeW = Number.isFinite(input.viewportWidth) && input.viewportWidth > 0 ? input.viewportWidth : 390;
  const safeH = Number.isFinite(input.viewportHeight) && input.viewportHeight > 0 ? input.viewportHeight : 844;
  const safeScale = Number.isFinite(input.fontScale) && input.fontScale > 0 ? input.fontScale : 1.0;
  const safeTop = Math.max(0, input.insetTop ?? 0);
  const safeBottom = Math.max(0, input.insetBottom ?? 0);

  const isCompactViewport = safeW <= 360 || safeH <= 720;
  const isLargeFont = safeScale >= 1.35;
  const isExtraLargeFont = safeScale >= 1.75;

  const dayFontSize = isExtraLargeFont ? 42 : isCompactViewport ? 50 : 60;
  const dayMaxScale = isExtraLargeFont ? 1.3 : 1.45;
  const motifHeight = isExtraLargeFont ? 24 : isCompactViewport ? 30 : 38;
  const sheetPaddingV = isExtraLargeFont ? GHDS_SPACING.s35 : isCompactViewport ? GHDS_SPACING.s4 : GHDS_SPACING.s5;
  const sheetPaddingH = isCompactViewport ? GHDS_SPACING.s4 : GHDS_SPACING.s5;
  const sheetGap = isExtraLargeFont ? GHDS_SPACING.s2 : GHDS_SPACING.s3;
  const actionAreaPaddingBottom = Math.max(GHDS_SPACING.s2, safeBottom > 0 ? GHDS_SPACING.s3 : GHDS_SPACING.s2);
  const ctaMinHeight = 58;

  const usableViewportHeight = Math.max(360, safeH - safeTop - safeBottom - 16);
  const bindingH = isExtraLargeFont ? 54 : 46;
  const perforationH = 14;
  const dayBlockH = Math.round(dayFontSize * Math.min(safeScale, dayMaxScale)) + (isExtraLargeFont ? 36 : 30);
  const greetingH = isExtraLargeFont ? 68 : isLargeFont ? 58 : 48;
  const ctaBlockH = ctaMinHeight + (isExtraLargeFont ? 52 : 42) + actionAreaPaddingBottom;
  const estimatedCardHeight =
    bindingH + perforationH + sheetPaddingV * 2 + motifHeight + dayBlockH + greetingH + ctaBlockH + sheetGap * 3;
  const gestureCollisionPx = Math.max(0, estimatedCardHeight - usableViewportHeight);

  return {
    isCompactViewport,
    isLargeFont,
    isExtraLargeFont,
    dayFontSize,
    dayMaxScale,
    motifHeight,
    sheetPaddingV,
    sheetPaddingH,
    sheetGap,
    actionAreaPaddingBottom,
    ctaMinHeight,
    usableViewportHeight,
    estimatedCardHeight,
    gestureCollisionPx,
    fitsSingleViewport: gestureCollisionPx === 0,
  };
}

export interface TearPhysicsState {
  readonly clampedY: number;
  readonly progress: number;
  readonly rotateDeg: number;
  readonly perforationGapPx: number;
  readonly perforationDotOpacity: number;
  readonly thresholdReached: boolean;
  readonly hapticTier: HanjiHapticTier;
}

/**
 * 한지 일력 잡아당기기 물리 계산기 (0..1 진행률).
 * - hanjiTearPhysics와 실연동해 어르신 멀미 방지 최대 14deg 젖힘 상한과 Reduce Motion(0deg)을 강제한다.
 */
export function computeTearPhysics(
  dy: number,
  reduceMotion = false,
): TearPhysicsState {
  const safeDy = Number.isFinite(dy) ? dy : 0;
  const clampedY = Math.max(0, Math.min(TEAR_MAX_PULL_Y, safeDy));
  const progress = Math.max(0, Math.min(1, clampedY / TEAR_THRESHOLD_Y));
  const pullRatio = clampedY / TEAR_MAX_PULL_Y;
  const foldAngle = computeHanjiFoldAngleDeg(pullRatio, reduceMotion);
  const rotateDeg = foldAngle === 0 ? 0 : -foldAngle;
  const perforationGapPx = reduceMotion
    ? 4
    : Number((4 + progress * 16).toFixed(1));
  const perforationDotOpacity = Number((1 - progress * 0.65).toFixed(2));
  const hapticTier = resolveHanjiHapticTier(progress);
  return {
    clampedY,
    progress,
    rotateDeg,
    perforationGapPx,
    perforationDotOpacity,
    thresholdReached: clampedY >= TEAR_THRESHOLD_Y,
    hapticTier,
  };
}

function fireSoftHaptic(kind: 'threshold' | 'tear'): void {
  try {
    const fired = triggerTactileHaptic(kind === 'tear' ? 'recordSave' : 'pageTurn');
    if (!fired) {
      if (kind === 'tear') {
        Vibration.vibrate([0, 18, 26, 12]);
      } else {
        Vibration.vibrate(14);
      }
    }
  } catch {
    // 햅틱/진동 미지원 단말 안전 격리
  }
}

/** P2-2: 전통 한지 일력 계절 모티프(겨울 동백꽃·눈꽃 / 봄 매화 / 여름 연잎 / 가을 단풍) */
function SeasonalCalendarMotifSvg({
  month,
  height = 38,
}: {
  readonly month: number;
  readonly height?: number;
}) {
  const petalFill =
    month >= 3 && month <= 5
      ? '#C96B6B'
      : month >= 6 && month <= 8
        ? '#3B4A34'
        : month >= 9 && month <= 11
          ? '#A8462E'
          : '#9A2E22';

  return (
    <Svg
      testID="calendar-seasonal-motif-svg"
      width={Math.round((height / 38) * 180)}
      height={height}
      viewBox="0 0 180 38"
      accessibilityElementsHidden
      importantForAccessibility="no">
      <Line x1={22} y1={19} x2={58} y2={19} stroke={GHDS_COLORS.hanji.inkTrack} strokeWidth={1.2} />
      <Circle cx={34} cy={19} r={2.5} fill={GHDS_COLORS.hanji.hanjiPetal} />
      <Circle cx={90} cy={11} r={6} fill={petalFill} opacity={0.85} />
      <Circle cx={98} cy={18} r={6} fill={petalFill} opacity={0.9} />
      <Circle cx={94} cy={26} r={6} fill={petalFill} opacity={0.85} />
      <Circle cx={86} cy={26} r={6} fill={petalFill} opacity={0.85} />
      <Circle cx={82} cy={18} r={6} fill={petalFill} opacity={0.9} />
      <Circle cx={90} cy={19} r={4.5} fill="#E2A43B" />
      <Path d="M74 22 Q67 16 64 23 Q70 27 74 22 Z" fill="#3B4A34" />
      <Path d="M106 22 Q113 16 116 23 Q110 27 106 22 Z" fill="#3B4A34" />
      <Line x1={122} y1={19} x2={158} y2={19} stroke={GHDS_COLORS.hanji.inkTrack} strokeWidth={1.2} />
      <Circle cx={146} cy={19} r={2.5} fill={GHDS_COLORS.hanji.hanjiPetal} />
    </Svg>
  );
}

export interface TearOffCalendarProps {
  readonly date?: Date;
  readonly storage?: CheckinStorage;
  readonly realMorningVoiceUri?: string | null;
  readonly familyMessage?: string | null;
  readonly familySpeakerName?: string | null;
  readonly applySafeArea?: boolean;
  readonly onScrollLockChange?: (locked: boolean) => void;
  readonly onCheckinComplete?: (record: DailyCheckinRecord) => void;
  readonly onTearSoundFeedback?: () => void;
}

export function TearOffCalendar({
  date,
  storage = defaultCheckinStorage,
  realMorningVoiceUri,
  familyMessage,
  familySpeakerName,
  applySafeArea = false,
  onScrollLockChange,
  onCheckinComplete,
  onTearSoundFeedback,
}: TearOffCalendarProps) {
  const insets = useSafeInsetsOptional();
  const {width: winW, height: winH, fontScale} = useWindowDimensions();
  const layout = useMemo(
    () =>
      computeTearOffCalendarViewportLayout({
        viewportWidth: winW,
        viewportHeight: winH,
        fontScale,
        insetTop: insets.top,
        insetBottom: insets.bottom,
      }),
    [fontScale, insets.bottom, insets.top, winH, winW],
  );
  const targetDate = useMemo(() => date ?? new Date(), [date]);
  const greeting = useMemo(() => getDailyGreetingForTime(targetDate), [targetDate]);
  const calendarEntry = useMemo(
    () => getCalendarEntryForDate(targetDate),
    [targetDate],
  );
  const seasonalWatercolor = useMemo(
    () => getSeasonalWatercolor(calendarEntry.season),
    [calendarEntry.season],
  );
  const [record, setRecord] = useState<DailyCheckinRecord | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [watercolorFailed, setWatercolorFailed] = useState(false);
  const [isTearing, setIsTearing] = useState(false);
  const [pullStage, setPullStage] = useState<'idle' | 'pulling' | 'ready'>('idle');
  const [pullProgressState, setPullProgressState] = useState(0);
  const [tearCueVisible, setTearCueVisible] = useState(false);
  const [isPlayingGreeting, setIsPlayingGreeting] = useState(false);
  const [greetingProgress, setGreetingProgress] = useState(0);
  const [activeBadge, setActiveBadge] = useState<VoiceBadgeMeta | null>(null);

  const mountedRef = useRef(true);
  const tearingLockRef = useRef(false);
  const thresholdHapticFiredRef = useRef(false);
  const dragStartYRef = useRef<number | null>(null);
  const greetingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const translateY = useSharedValue(0);
  const translateX = useSharedValue(0);
  const rotateDeg = useSharedValue(0);
  const sheetOpacity = useSharedValue(1);
  const perforationGap = useSharedValue(4);
  const perforationOpacity = useSharedValue(1);
  const revealOpacity = useSharedValue(1);

  const clearGreetingTimer = useCallback(() => {
    if (greetingTimerRef.current) {
      clearInterval(greetingTimerRef.current);
      greetingTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then(enabled => {
        if (mountedRef.current) {
          setReduceMotion(Boolean(enabled));
        }
      })
      .catch(() => {});
    const reduceSub = AccessibilityInfo.addEventListener?.(
      'reduceMotionChanged',
      enabled => {
        if (mountedRef.current) {
          setReduceMotion(Boolean(enabled));
        }
      },
    );
    loadDailyCheckin(storage, targetDate)
      .then(existing => {
        if (!mountedRef.current) {
          return;
        }
        if (existing) {
          setRecord(existing);
          translateY.value = 0;
          sheetOpacity.value = 1;
        }
      })
      .catch(() => {});
    return () => {
      mountedRef.current = false;
      reduceSub?.remove?.();
      clearGreetingTimer();
    };
  }, [clearGreetingTimer, sheetOpacity, storage, targetDate, translateY]);

  const notifyScrollLock = useCallback(
    (locked: boolean) => {
      onScrollLockChange?.(locked);
    },
    [onScrollLockChange],
  );

  const playGreetingVoice = useCallback(async () => {
    clearGreetingTimer();
    const spokenScript = familyMessage?.trim()
      ? `${greeting.greetingText} ${familyMessage.trim()}`
      : greeting.greetingText;
    const payload = resolveVoicePlayback({
      realVoiceUri: realMorningVoiceUri,
      bundledAssetUri: greeting.studioAudioUri,
      familySpeakerName,
      preferDynamicSeniorRate: true,
      text: spokenScript,
    });
    if (mountedRef.current) {
      setActiveBadge(payload.voiceBadge);
      setIsPlayingGreeting(true);
      setGreetingProgress(0.08);
    }

    let step = 0;
    greetingTimerRef.current = setInterval(() => {
      step += 1;
      if (mountedRef.current) {
        setGreetingProgress(Math.min(0.95, 0.08 + step * 0.09));
      }
      if (step >= 10) {
        clearGreetingTimer();
      }
    }, 320);

    const res = await playResolvedVoice(payload);
    clearGreetingTimer();
    if (mountedRef.current) {
      if (res.voiceBadge) {
        setActiveBadge(res.voiceBadge);
      }
      setGreetingProgress(1);
      setIsPlayingGreeting(false);
    }
  }, [
    clearGreetingTimer,
    familyMessage,
    familySpeakerName,
    greeting.greetingText,
    greeting.studioAudioUri,
    realMorningVoiceUri,
  ]);

  const applyPullDy = useCallback((dy: number) => {
    const physics = computeTearPhysics(dy, reduceMotion);
    translateY.value = reduceMotion ? 0 : physics.clampedY;
    rotateDeg.value = physics.rotateDeg;
    perforationGap.value = physics.perforationGapPx;
    perforationOpacity.value = physics.perforationDotOpacity;

    if (physics.thresholdReached && !thresholdHapticFiredRef.current) {
      thresholdHapticFiredRef.current = true;
      fireSoftHaptic('threshold');
    } else if (!physics.thresholdReached) {
      thresholdHapticFiredRef.current = false;
    }

    if (mountedRef.current) {
      setPullProgressState(physics.progress);
      setPullStage(
        physics.thresholdReached ? 'ready' : physics.progress > 0.12 ? 'pulling' : 'idle',
      );
    }
  }, [perforationGap, perforationOpacity, reduceMotion, rotateDeg, translateY]);

  const resetPullVisuals = useCallback(() => {
    thresholdHapticFiredRef.current = false;
    translateY.value = withSpring(0, {damping: 16, stiffness: 180});
    translateX.value = withSpring(0, {damping: 16, stiffness: 180});
    rotateDeg.value = withSpring(0, {damping: 16, stiffness: 180});
    perforationGap.value = withSpring(4, {damping: 16, stiffness: 180});
    perforationOpacity.value = withTiming(1, {duration: 180});
    if (mountedRef.current) {
      setPullProgressState(0);
      setPullStage('idle');
    }
  }, [perforationGap, perforationOpacity, rotateDeg, translateX, translateY]);

  const completeTear = useCallback(async () => {
    if (tearingLockRef.current || record) {
      return;
    }
    tearingLockRef.current = true;
    fireSoftHaptic('tear');
    onTearSoundFeedback?.();

    if (mountedRef.current) {
      setIsTearing(true);
      setTearCueVisible(true);
      setPullStage('idle');
      setPullProgressState(0);
    }

    // hanjiTearPhysics 14deg 상한 & Reduce Motion 220ms 페이드 디졸브 연동
    const commitPlan = triggerOneTapHanjiTear({reduceMotion});
    if (commitPlan.mode === 'reduce_motion_fade') {
      rotateDeg.value = 0;
      translateX.value = 0;
      translateY.value = 0;
      sheetOpacity.value = withTiming(0.25, {duration: HANJI_REDUCE_MOTION_FADE_MS});
    } else {
      perforationGap.value = withTiming(22, {duration: 160});
      perforationOpacity.value = withTiming(0.15, {duration: 160});
      translateX.value = withSequence(
        withTiming(8, {duration: 90, easing: Easing.out(Easing.quad)}),
        withTiming(-24, {duration: 240, easing: Easing.in(Easing.cubic)}),
      );
      translateY.value = withSequence(
        withTiming(96, {duration: 110, easing: Easing.out(Easing.quad)}),
        withTiming(190, {duration: 240, easing: Easing.in(Easing.cubic)}),
      );
      rotateDeg.value = withSequence(
        withTiming(-5, {duration: 90}),
        withTiming(-HANJI_MAX_FOLD_ANGLE_DEG, {duration: 240}),
      );
      sheetOpacity.value = withTiming(0.1, {duration: 280});
    }

    try {
      const {created, record: saved} = await recordDailyTearOff(storage, targetDate);
      if (mountedRef.current) {
        setRecord(saved);
        setIsTearing(false);
        translateX.value = 0;
        translateY.value = withSpring(0, {damping: 18, stiffness: 160});
        rotateDeg.value = withSpring(0, {damping: 18, stiffness: 160});
        perforationGap.value = withSpring(4, {damping: 18, stiffness: 160});
        perforationOpacity.value = withTiming(1, {duration: 220});
        sheetOpacity.value = withTiming(1, {duration: 260});
        revealOpacity.value = 0;
        revealOpacity.value = withTiming(1, {duration: 320, easing: Easing.out(Easing.cubic)});
      }
      if (created) {
        onCheckinComplete?.(saved);
        await playGreetingVoice();
      }
    } finally {
      tearingLockRef.current = false;
    }
  }, [
    onCheckinComplete,
    onTearSoundFeedback,
    perforationGap,
    perforationOpacity,
    playGreetingVoice,
    record,
    reduceMotion,
    revealOpacity,
    rotateDeg,
    sheetOpacity,
    storage,
    targetDate,
    translateX,
    translateY,
  ]);

  const handleJsPanUpdate = useCallback(
    (dy: number) => {
      applyPullDy(dy);
    },
    [applyPullDy],
  );

  const handleJsPanRelease = useCallback(
    (dy: number) => {
      if (computeTearPhysics(dy).thresholdReached) {
        completeTear().catch(() => {});
      } else {
        resetPullVisuals();
      }
    },
    [completeTear, resetPullVisuals],
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!record && !isTearing)
        .activeOffsetY(12)
        .failOffsetX([-24, 24])
        .onBegin(() => {
          runOnJS(notifyScrollLock)(true);
        })
        .onUpdate(event => {
          runOnJS(handleJsPanUpdate)(event.translationY);
        })
        .onEnd(event => {
          runOnJS(handleJsPanRelease)(event.translationY);
        })
        .onFinalize(() => {
          runOnJS(notifyScrollLock)(false);
        }),
    [handleJsPanRelease, handleJsPanUpdate, isTearing, notifyScrollLock, record],
  );

  const extractDragDy = (evt: GestureResponderEvent, gestureDy?: number): number => {
    if (typeof gestureDy === 'number' && Number.isFinite(gestureDy) && gestureDy !== 0) {
      return gestureDy;
    }
    const pageY = evt?.nativeEvent?.pageY;
    if (typeof pageY === 'number' && dragStartYRef.current !== null) {
      return pageY - dragStartYRef.current;
    }
    return 0;
  };

  const dragPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_evt, gestureState) =>
          !record && !isTearing && gestureState.dy > 8 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx),
        onPanResponderGrant: evt => {
          dragStartYRef.current = evt?.nativeEvent?.pageY ?? 0;
          notifyScrollLock(true);
        },
        onPanResponderMove: (evt, gestureState) => {
          if (record || isTearing) {
            return;
          }
          const dy = extractDragDy(evt, gestureState?.dy);
          applyPullDy(dy);
        },
        onPanResponderRelease: (evt, gestureState) => {
          notifyScrollLock(false);
          const dy = extractDragDy(evt, gestureState?.dy);
          dragStartYRef.current = null;
          if (!record && !isTearing) {
            handleJsPanRelease(dy);
          }
        },
        onPanResponderTerminate: () => {
          dragStartYRef.current = null;
          notifyScrollLock(false);
          resetPullVisuals();
        },
      }),
    [applyPullDy, handleJsPanRelease, isTearing, notifyScrollLock, record, resetPullVisuals],
  );

  const animatedSheetStyle = useAnimatedStyle(() => ({
    transform: [
      {translateX: translateX.value},
      {translateY: translateY.value},
      {rotate: `${rotateDeg.value}deg`},
    ],
    opacity: sheetOpacity.value,
  }));

  const animatedPerforationStyle = useAnimatedStyle(() => ({
    paddingVertical: perforationGap.value,
    opacity: perforationOpacity.value,
  }));

  const animatedRevealStyle = useAnimatedStyle(() => ({
    opacity: revealOpacity.value,
  }));

  const monthLabel = `${targetDate.getFullYear()}년 ${targetDate.getMonth() + 1}월`;
  const dayNumber = String(targetDate.getDate());
  const weekdayLabel = formatWeekdayKo(targetDate);

  const pullHintCopy =
    pullStage === 'ready'
      ? '톡! 손을 놓으시면 오늘의 이야기가 열려요'
      : pullStage === 'pulling'
        ? '조금만 더 아래로 당기면 시원하게 찢어져요'
        : '종이를 아래로 슥 잡아당기거나 버튼을 눌러 보세요';

  return (
    <View
      testID="tear-off-calendar-root"
      style={[
        styles.wrapper,
        applySafeArea
          ? {
              paddingTop: Math.max(GHDS_SPACING.s3, insets.top > 0 ? GHDS_SPACING.s2 : 0),
              paddingBottom: Math.max(GHDS_SPACING.s3, insets.bottom > 0 ? GHDS_SPACING.s2 : 0),
            }
          : null,
      ]}>
      <View style={styles.bindingBar}>
        <Text testID="tear-off-solar-term-label" style={styles.bindingTitle}>
          {`${calendarEntry.solarTerm ? calendarEntry.solarTerm.name : calendarEntry.currentSolarTerm.name} · ${greeting.seasonLabel}`}
        </Text>
        <Text style={styles.bindingDate}>{monthLabel}</Text>
      </View>

      {/* 상단 절취선 점선: 아래로 당긴 거리(0..1)에 따라 벌어지며 찢어지는 손맛 표현 */}
      <Animated.View
        testID="tear-off-perforation-row"
        style={[styles.perforationRow, animatedPerforationStyle]}
        accessible={false}>
        {Array.from({length: 14}).map((_, idx) => (
          <View key={`perf-${idx}`} style={styles.perforationDot} />
        ))}
      </Animated.View>

      {pullProgressState > 0 && !record ? (
        <View style={styles.tearProgressTrack} accessible={false}>
          <View
            style={[
              styles.tearProgressFill,
              {width: `${Math.round(pullProgressState * 100)}%`},
            ]}
          />
        </View>
      ) : null}

      <GestureDetector gesture={panGesture}>
        <Animated.View
          testID="tear-off-paper-sheet"
          style={[
            styles.paperSheet,
            {
              paddingHorizontal: layout.sheetPaddingH,
              paddingVertical: layout.sheetPaddingV,
              gap: layout.sheetGap,
            },
            animatedSheetStyle,
          ]}>
          {/* PanResponder 드래그 핸들 영역 (어르신 드래그 & 접근성 손잡이) */}
          <View
            testID="tear-off-drag-handle"
            {...dragPanResponder.panHandlers}
            style={styles.dragArea}>
            {!record ? (
              <View style={styles.pullGripPill} accessible={false}>
                <View style={styles.pullGripBar} />
              </View>
            ) : null}
            {!watercolorFailed ? (
              <View
                style={[
                  styles.watercolorVignetteWrap,
                  {backgroundColor: seasonalWatercolor.fallbackBgHex},
                ]}>
                <Image
                  testID="tear-off-seasonal-watercolor"
                  source={seasonalWatercolor.source}
                  style={styles.watercolorVignetteImg}
                  resizeMode="cover"
                  accessibilityLabel={seasonalWatercolor.altKo}
                  onError={() => setWatercolorFailed(true)}
                />
              </View>
            ) : null}
            <SeasonalCalendarMotifSvg
              month={targetDate.getMonth() + 1}
              height={layout.motifHeight}
            />
            <Text
              testID="tear-off-day-number"
              maxFontSizeMultiplier={layout.dayMaxScale}
              style={[
                styles.dayNumber,
                {fontSize: layout.dayFontSize},
                layout.isLargeFont ? styles.unclippedLine : null,
              ]}>
              {dayNumber}
            </Text>
            <Text style={styles.weekdayText}>{weekdayLabel}</Text>
            <Text
              style={[
                styles.greetingText,
                layout.isLargeFont ? styles.unclippedLine : null,
              ]}>
              {greeting.greetingText}
            </Text>
          </View>

          {record ? (
            <Animated.View
              testID="tear-off-done-badge"
              style={[styles.doneBanner, animatedRevealStyle]}>
              {tearCueVisible ? (
                <Text testID="tear-off-sensory-cue" style={styles.tearCueText}>
                  스르륵— 오늘 한지 일력을 기분 좋게 넘겼어요
                </Text>
              ) : null}
              <Text style={styles.doneTitle}>오늘 일력을 기분 좋게 넘기셨어요</Text>
              <Text testID="tear-off-solar-copy" style={styles.solarCopyText}>
                {calendarEntry.primaryHanjiCopy}
              </Text>
              <Text style={styles.doneSub}>
                가족에게 조용한 오늘 안부가 자연스럽게 전해졌어요
              </Text>

              {familyMessage?.trim() ? (
                <View testID="tear-off-family-message-card" style={styles.familyMessageCard}>
                  <Text style={styles.familyMessageSender}>
                    {familySpeakerName?.trim()
                      ? `${familySpeakerName.trim()}님의 오늘 한마디`
                      : '우리 가족의 오늘 한마디'}
                  </Text>
                  <Text style={styles.familyMessageBody}>{familyMessage.trim()}</Text>
                </View>
              ) : null}

              {activeBadge ? <VoiceSourceBadge badge={activeBadge} /> : null}
              {isPlayingGreeting ? (
                <VoiceWaveform12Bar
                  isPlaying={isPlayingGreeting}
                  progress={greetingProgress}
                  height={36}
                  width={200}
                />
              ) : null}

              <Pressable
                testID="tear-off-replay-greeting-btn"
                accessibilityRole="button"
                accessibilityLabel="오늘의 인사 다시 듣기"
                onPress={() => {
                  playGreetingVoice().catch(() => {});
                }}
                style={styles.replayBtn}>
                <Text style={styles.replayBtnText}>
                  {isPlayingGreeting ? '다정하게 읽어 드리는 중' : '오늘 인사 다시 듣기'}
                </Text>
              </Pressable>
            </Animated.View>
          ) : (
            <View
              testID="tear-off-cta-viewport-area"
              style={[
                styles.actionArea,
                {paddingBottom: layout.actionAreaPaddingBottom},
              ]}>
              <Text
                testID="tear-off-gesture-hint"
                style={[
                  styles.gestureHint,
                  layout.isLargeFont ? styles.unclippedLine : null,
                ]}>
                {pullHintCopy}
              </Text>
              <Pressable
                testID="tear-off-tap-fallback-btn"
                accessibilityRole="button"
                accessibilityLabel="오늘 일력 찢어 넘기기"
                onPress={() => {
                  completeTear().catch(() => {});
                }}
                style={[styles.tearButton, {minHeight: layout.ctaMinHeight}]}>
                <Text
                  style={[
                    styles.tearButtonText,
                    layout.isLargeFont ? styles.unclippedLine : null,
                  ]}>
                  오늘 날짜 찢어 넘기기
                </Text>
              </Pressable>
            </View>
          )}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.sheet,
    overflow: 'hidden',
  },
  bindingBar: {
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    paddingHorizontal: GHDS_SPACING.s5,
    paddingVertical: GHDS_SPACING.s35,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
  },
  bindingTitle: {
    color: GHDS_COLORS.hanji.textOnAccent,
    fontSize: 17,
    fontWeight: '700',
  },
  bindingDate: {
    color: GHDS_COLORS.hanji.textOnAccent,
    fontSize: 18,
    fontWeight: '800',
  },
  perforationRow: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'center',
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
  },
  perforationDot: {
    width: 10,
    height: 3,
    borderRadius: 2,
    backgroundColor: GHDS_COLORS.hanji.inkTrack,
  },
  tearProgressTrack: {
    width: '100%',
    height: 4,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
  },
  tearProgressFill: {
    height: 4,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
  },
  paperSheet: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    paddingHorizontal: GHDS_SPACING.s5,
    paddingVertical: GHDS_SPACING.s5,
    alignItems: 'center',
    gap: GHDS_SPACING.s3,
  },
  dragArea: {
    width: '100%',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
  },
  pullGripPill: {
    paddingVertical: 4,
    alignItems: 'center',
  },
  pullGripBar: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: GHDS_COLORS.hanji.hanjiPetal,
    opacity: 0.55,
  },
  watercolorVignetteWrap: {
    width: '100%',
    height: 56,
    borderRadius: GHDS_RADIUS.tile,
    overflow: 'hidden',
  },
  watercolorVignetteImg: {
    width: '100%',
    height: '100%',
  },
  solarCopyText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 17,
    lineHeight: 26,
    textAlign: 'center',
    fontWeight: '600',
  },
  dayNumber: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 60,
    fontWeight: '800',
  },
  unclippedLine: {
    lineHeight: undefined,
  },
  weekdayText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 22,
    fontWeight: '700',
  },
  greetingText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 19,
    lineHeight: 29,
    textAlign: 'center',
  },
  actionArea: {
    width: '100%',
    gap: GHDS_SPACING.s2,
    paddingTop: GHDS_SPACING.s1,
    overflow: 'visible',
  },
  gestureHint: {
    color: GHDS_COLORS.hanji.textSecondary,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
  tearButton: {
    minHeight: 58,
    width: '100%',
    alignSelf: 'stretch',
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s35,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  tearButtonText: {
    color: GHDS_COLORS.hanji.textOnAccent,
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },
  doneBanner: {
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s4,
    gap: GHDS_SPACING.s2,
    alignItems: 'center',
  },
  tearCueText: {
    color: GHDS_COLORS.hanji.voiceAmberCore,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  doneTitle: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },
  doneSub: {
    color: GHDS_COLORS.hanji.textSecondary,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
  familyMessageCard: {
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s35,
    gap: 4,
    marginTop: 4,
  },
  familyMessageSender: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 15,
    fontWeight: '700',
  },
  familyMessageBody: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 18,
    lineHeight: 27,
  },
  replayBtn: {
    minHeight: 56,
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  replayBtnText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
});
