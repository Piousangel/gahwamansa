/**
 * 가화만사성 v5.0 물리 종이 일력 찢기 (TearOffCalendar).
 * - Reanimated 4.8 + Gesture 3.5 종이 말림/찢어 내리기 물리 제스처 + >= 56dp 탭 폴백 버튼.
 * - 중첩 GestureHandlerRootView 제거 + activeOffsetY(12)/failOffsetX([-24, 24]) 및
 *   부모 ScrollView 스크롤 잠금 콜백(onScrollLockChange)으로 스크롤 충돌을 0건으로 차단한다.
 * - applySafeArea(기본 false)로 부모 ScrollView와의 하단 SafeArea 중복 패딩 차단.
 */
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {Gesture, GestureDetector} from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {Circle, Line, Path} from 'react-native-svg';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {useSafeInsetsOptional} from '../../ui/safeInsets';
import {
  defaultCheckinStorage,
  formatWeekdayKo,
  getSeasonalMorningGreeting,
  loadDailyCheckin,
  recordDailyTearOff,
  type CheckinStorage,
  type DailyCheckinRecord,
} from '../checkin/dailyCheckin';
import {playResolvedVoice, resolveVoicePlayback} from '../voice/voiceAdapter';
import {KoText as Text} from './KoText';

/** P2-2: 전통 한지 일력 계절 모티프(겨울 동백꽃·눈꽃 / 봄 매화 / 여름 연잎 / 가을 단풍) */
function SeasonalCalendarMotifSvg({month}: {readonly month: number}) {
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
      width={180}
      height={38}
      viewBox="0 0 180 38"
      accessibilityElementsHidden
      importantForAccessibility="no">
      {/* 좌측 은은한 눈꽃·잎선 */}
      <Line x1={22} y1={19} x2={58} y2={19} stroke={GHDS_COLORS.hanji.inkTrack} strokeWidth={1.2} />
      <Circle cx={34} cy={19} r={2.5} fill={GHDS_COLORS.hanji.hanjiPetal} />
      {/* 중앙 동백·계절 꽃 문양 */}
      <Circle cx={90} cy={11} r={6} fill={petalFill} opacity={0.85} />
      <Circle cx={98} cy={18} r={6} fill={petalFill} opacity={0.9} />
      <Circle cx={94} cy={26} r={6} fill={petalFill} opacity={0.85} />
      <Circle cx={86} cy={26} r={6} fill={petalFill} opacity={0.85} />
      <Circle cx={82} cy={18} r={6} fill={petalFill} opacity={0.9} />
      <Circle cx={90} cy={19} r={4.5} fill="#E2A43B" />
      {/* 잎사귀 */}
      <Path d="M74 22 Q67 16 64 23 Q70 27 74 22 Z" fill="#3B4A34" />
      <Path d="M106 22 Q113 16 116 23 Q110 27 106 22 Z" fill="#3B4A34" />
      {/* 우측 대칭선 */}
      <Line x1={122} y1={19} x2={158} y2={19} stroke={GHDS_COLORS.hanji.inkTrack} strokeWidth={1.2} />
      <Circle cx={146} cy={19} r={2.5} fill={GHDS_COLORS.hanji.hanjiPetal} />
    </Svg>
  );
}

export interface TearOffCalendarProps {
  readonly date?: Date;
  readonly storage?: CheckinStorage;
  readonly realMorningVoiceUri?: string | null;
  readonly applySafeArea?: boolean;
  readonly onScrollLockChange?: (locked: boolean) => void;
  readonly onCheckinComplete?: (record: DailyCheckinRecord) => void;
}

const TEAR_THRESHOLD_Y = 72;

export function TearOffCalendar({
  date,
  storage = defaultCheckinStorage,
  realMorningVoiceUri,
  applySafeArea = false,
  onScrollLockChange,
  onCheckinComplete,
}: TearOffCalendarProps) {
  const insets = useSafeInsetsOptional();
  const targetDate = useMemo(() => date ?? new Date(), [date]);
  const greeting = useMemo(() => getSeasonalMorningGreeting(targetDate), [targetDate]);
  const [record, setRecord] = useState<DailyCheckinRecord | null>(null);
  const [isTearing, setIsTearing] = useState(false);
  const mountedRef = useRef(true);
  const tearingLockRef = useRef(false);

  const translateY = useSharedValue(0);
  const rotateDeg = useSharedValue(0);
  const sheetOpacity = useSharedValue(1);

  useEffect(() => {
    mountedRef.current = true;
    loadDailyCheckin(storage, targetDate)
      .then(existing => {
        if (!mountedRef.current) {
          return;
        }
        if (existing) {
          setRecord(existing);
          translateY.value = 18;
          sheetOpacity.value = 1;
        }
      })
      .catch(() => {});
    return () => {
      mountedRef.current = false;
    };
  }, [sheetOpacity, storage, targetDate, translateY]);

  const notifyScrollLock = useCallback(
    (locked: boolean) => {
      onScrollLockChange?.(locked);
    },
    [onScrollLockChange],
  );

  const completeTear = useCallback(async () => {
    if (tearingLockRef.current || record) {
      return;
    }
    tearingLockRef.current = true;
    if (mountedRef.current) {
      setIsTearing(true);
    }

    translateY.value = withTiming(140, {duration: 280});
    rotateDeg.value = withTiming(-6, {duration: 280});
    sheetOpacity.value = withTiming(0.25, {duration: 280});

    try {
      const {created, record: saved} = await recordDailyTearOff(storage, targetDate);
      if (mountedRef.current) {
        setRecord(saved);
        setIsTearing(false);
        translateY.value = withSpring(0, {damping: 18, stiffness: 160});
        rotateDeg.value = withSpring(0, {damping: 18, stiffness: 160});
        sheetOpacity.value = withTiming(1, {duration: 220});
      }
      if (created) {
        onCheckinComplete?.(saved);
        const payload = resolveVoicePlayback({
          realVoiceUri: realMorningVoiceUri,
          bundledAssetUri: greeting.studioAudioUri,
          text: greeting.greetingText,
        });
        await playResolvedVoice(payload);
      }
    } finally {
      tearingLockRef.current = false;
    }
  }, [
    greeting.greetingText,
    greeting.studioAudioUri,
    onCheckinComplete,
    realMorningVoiceUri,
    record,
    rotateDeg,
    sheetOpacity,
    storage,
    targetDate,
    translateY,
  ]);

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
          const dy = Math.max(0, Math.min(180, event.translationY));
          translateY.value = dy;
          rotateDeg.value = -(dy / 180) * 8;
        })
        .onEnd(event => {
          if (event.translationY >= TEAR_THRESHOLD_Y) {
            runOnJS(completeTear)();
          } else {
            translateY.value = withSpring(0, {damping: 16, stiffness: 180});
            rotateDeg.value = withSpring(0, {damping: 16, stiffness: 180});
          }
        })
        .onFinalize(() => {
          runOnJS(notifyScrollLock)(false);
        }),
    [completeTear, isTearing, notifyScrollLock, record, rotateDeg, translateY],
  );

  const animatedSheetStyle = useAnimatedStyle(() => ({
    transform: [{translateY: translateY.value}, {rotate: `${rotateDeg.value}deg`}],
    opacity: sheetOpacity.value,
  }));

  const monthLabel = `${targetDate.getFullYear()}년 ${targetDate.getMonth() + 1}월`;
  const dayNumber = String(targetDate.getDate());
  const weekdayLabel = formatWeekdayKo(targetDate);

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
        <Text style={styles.bindingTitle}>{greeting.seasonLabel}</Text>
        <Text style={styles.bindingDate}>{monthLabel}</Text>
      </View>

      <View style={styles.perforationRow} accessible={false}>
        {Array.from({length: 14}).map((_, idx) => (
          <View key={`perf-${idx}`} style={styles.perforationDot} />
        ))}
      </View>

      <GestureDetector gesture={panGesture}>
        <Animated.View testID="tear-off-paper-sheet" style={[styles.paperSheet, animatedSheetStyle]}>
          <SeasonalCalendarMotifSvg month={targetDate.getMonth() + 1} />
          <Text style={styles.dayNumber}>{dayNumber}</Text>
          <Text style={styles.weekdayText}>{weekdayLabel}</Text>
          <Text style={styles.greetingText}>{greeting.greetingText}</Text>

          {record ? (
            <View testID="tear-off-done-badge" style={styles.doneBanner}>
              <Text style={styles.doneTitle}>오늘 일력을 기분 좋게 넘기셨어요</Text>
              <Text style={styles.doneSub}>
                가족에게 조용한 아침 안부가 자연스럽게 전해졌어요
              </Text>
            </View>
          ) : (
            <View style={styles.actionArea}>
              <Text style={styles.gestureHint}>종이를 아래로 슥 내리거나 버튼을 눌러 보세요</Text>
              <Pressable
                testID="tear-off-tap-fallback-btn"
                accessibilityRole="button"
                accessibilityLabel="오늘 일력 찢어 넘기기"
                onPress={() => {
                  completeTear().catch(() => {});
                }}
                style={styles.tearButton}>
                <Text style={styles.tearButtonText}>오늘 날짜 찢어 넘기기</Text>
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
    paddingVertical: 6,
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
  },
  perforationDot: {
    width: 10,
    height: 3,
    borderRadius: 2,
    backgroundColor: GHDS_COLORS.hanji.inkTrack,
  },
  paperSheet: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    paddingHorizontal: GHDS_SPACING.s5,
    paddingVertical: GHDS_SPACING.s5,
    alignItems: 'center',
    gap: GHDS_SPACING.s3,
  },
  dayNumber: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 64,
    fontWeight: '800',
    lineHeight: 74,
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
    gap: GHDS_SPACING.s3,
    paddingTop: GHDS_SPACING.s2,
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
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
    alignItems: 'center',
    justifyContent: 'center',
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
    gap: GHDS_SPACING.s1,
    alignItems: 'center',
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
});
