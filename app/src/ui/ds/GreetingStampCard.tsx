// v5.1 + v7 어르신 1탭 오늘 인사 도장 3D 촉각 카드.
// - 64dp 터치 칩 + 원형 이중 낙관 Reanimated 꾹 도장 바운스(1.48 → 0.92 → 1.0, useReduceMotion 0ms 폴백).
// - 확인 배너 스태거 페이드인 + announce() 단일 경로(중복 발화 방지).
// - ui/ 레이어 규칙 준수(copy·features·app import 0건).
import React, {useEffect, useRef} from 'react';
import {Pressable, StyleSheet, useWindowDimensions, View} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {Circle} from 'react-native-svg';
import {announce} from '../a11y';
import {Icon} from '../assets/icons';
import {useReduceMotion} from '../motion';
import {ds} from './roles';
import {Text} from './Text';

export type GreetingStampOption = {
  id: string;
  label: string;
  confirmMessage: string;
};

export type GreetingStampCardProps = {
  title: string;
  subtitle: string;
  options: readonly GreetingStampOption[];
  selectedId: string | null;
  sharedNote?: string | null;
  onSelect: (id: string) => void;
  testID?: string;
};

export function GreetingStampCard({
  title,
  subtitle,
  options,
  selectedId,
  sharedNote,
  onSelect,
  testID = 'greeting-stamp-card',
}: GreetingStampCardProps) {
  const reduceMotion = useReduceMotion();
  const {width, fontScale} = useWindowDimensions();
  const stackGrid = fontScale >= 1.5 || width <= 340;
  const picked = options.find(o => o.id === selectedId) ?? null;
  const prevPickedRef = useRef<string | null>(selectedId);

  const sealScale = useSharedValue(picked ? 1 : 1.48);
  const sealRotate = useSharedValue(picked ? (reduceMotion ? 0 : -4) : -14);
  const sealOpacity = useSharedValue(picked ? 1 : 0);
  const confirmOpacity = useSharedValue(picked ? 1 : 0);
  const confirmY = useSharedValue(0);

  useEffect(() => {
    if (!picked) {
      sealOpacity.value = 0;
      confirmOpacity.value = 0;
      prevPickedRef.current = null;
      return;
    }
    const changed = prevPickedRef.current !== picked.id;
    prevPickedRef.current = picked.id;

    if (reduceMotion) {
      sealScale.value = 1;
      sealRotate.value = 0;
      sealOpacity.value = 1;
      confirmOpacity.value = 1;
      confirmY.value = 0;
    } else if (changed) {
      sealScale.value = 1.48;
      sealRotate.value = -14;
      sealOpacity.value = 0;
      sealOpacity.value = withTiming(1, {duration: 80});
      sealScale.value = withSequence(
        withTiming(0.92, {duration: 110, easing: Easing.out(Easing.cubic)}),
        withSpring(1, {mass: 0.8, stiffness: 300, damping: 16}),
      );
      sealRotate.value = withTiming(-4, {duration: 140});
      confirmOpacity.value = 0;
      confirmY.value = 6;
      confirmOpacity.value = withDelay(90, withTiming(1, {duration: 220}));
      confirmY.value = withDelay(90, withTiming(0, {duration: 220}));
    } else {
      sealScale.value = 1;
      sealRotate.value = -4;
      sealOpacity.value = 1;
      confirmOpacity.value = 1;
      confirmY.value = 0;
    }

    if (changed) {
      announce(sharedNote ? `${picked.confirmMessage}. ${sharedNote}` : picked.confirmMessage);
    }
  }, [picked, reduceMotion, sharedNote, sealScale, sealRotate, sealOpacity, confirmOpacity, confirmY]);

  const sealAnimStyle = useAnimatedStyle(() => ({
    opacity: sealOpacity.value,
    transform: [{scale: sealScale.value}, {rotate: `${sealRotate.value}deg`}],
  }));

  const confirmAnimStyle = useAnimatedStyle(() => ({
    opacity: confirmOpacity.value,
    transform: [{translateY: confirmY.value}],
  }));

  return (
    <View testID={testID} style={styles.card}>
      <View style={styles.head}>
        <View style={styles.titleBox}>
          <Text role="bodyLg" testID={`${testID}-title`}>
            {title}
          </Text>
          <Text role="sub" tone="muted">
            {subtitle}
          </Text>
        </View>
        {picked ? (
          <Animated.View testID={`${testID}-seal`} style={[styles.sealBadge, sealAnimStyle]}>
            <View style={styles.sealRing} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Svg width={44} height={44} viewBox="0 0 44 44">
                <Circle cx={22} cy={22} r={20} stroke={ds.color.onAction} strokeWidth={1.6} fill="none" opacity={0.85} />
                <Circle cx={22} cy={22} r={16.5} stroke={ds.color.onAction} strokeWidth={1} fill="none" opacity={0.45} />
              </Svg>
            </View>
            <Icon name="icon-check" size={20} color={ds.color.onAction} />
          </Animated.View>
        ) : null}
      </View>

      <View style={stackGrid ? styles.gridStack : styles.grid} testID={`${testID}-grid`}>
        {options.map(opt => {
          const active = opt.id === selectedId;
          return (
            <Pressable
              key={opt.id}
              testID={`${testID}-opt-${opt.id}`}
              accessibilityRole="radio"
              accessibilityState={{checked: active, selected: active}}
              accessibilityLabel={opt.label}
              onPress={() => onSelect(opt.id)}
              style={({pressed}) => [
                styles.chip,
                stackGrid ? styles.chipStack : null,
                active ? styles.chipActive : styles.chipIdle,
                pressed ? [styles.chipPressed, !reduceMotion ? styles.pressScale : null] : null,
              ]}>
              {active ? <Icon name="icon-check" size={22} color={ds.color.doneInk} /> : null}
              <Text role="bodyLg" tone={active ? 'done' : 'default'} style={styles.chipLabel}>
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {picked ? (
        <Animated.View testID={`${testID}-confirm`} style={[styles.confirmBox, confirmAnimStyle]}>
          <Icon name="icon-check" size={22} color={ds.color.doneInk} />
          <View style={styles.confirmText}>
            <Text role="body" tone="done">
              {picked.confirmMessage}
            </Text>
            {sharedNote ? (
              <Text role="sub" tone="done" testID={`${testID}-shared-note`}>
                {sharedNote}
              </Text>
            ) : null}
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: ds.color.paperEdge,
    padding: 16,
    gap: 12,
    boxShadow: '0px 3px 12px rgba(45, 34, 24, 0.07)',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleBox: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  sealBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ds.color.doneInk,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    boxShadow: '0px 2px 6px rgba(20, 83, 45, 0.20)',
  },
  sealRing: {
    position: 'absolute',
    inset: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gridStack: {
    flexDirection: 'column',
    alignSelf: 'stretch',
    gap: 10,
  },
  chip: {
    flexGrow: 1,
    minWidth: 124,
    minHeight: 64,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  chipStack: {
    alignSelf: 'stretch',
    minWidth: 0,
  },
  chipLabel: {
    flexShrink: 1,
  },
  chipIdle: {
    backgroundColor: ds.color.paperSoft,
    borderWidth: 1.5,
    borderColor: ds.color.paperEdge,
  },
  chipActive: {
    backgroundColor: ds.color.doneSoft,
    borderWidth: 2,
    borderColor: ds.color.doneInk,
  },
  chipPressed: {
    backgroundColor: ds.color.actionSoft,
  },
  pressScale: {
    transform: [{scale: 0.975}],
  },
  confirmBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ds.color.doneSoft,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  confirmText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
});
