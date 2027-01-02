import React, {useEffect, useState} from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import {HybridIcon, type HybridIconName} from '../../components/icons/HybridEditorialIcons';
import {hybridFontStyle} from '../../theme/typography';
import {triggerTactileHaptic} from '../tactile/tactileHaptics';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {useReduceMotion} from '../motion';

export interface V4TabItem {
  readonly key: string;
  readonly label: string;
  readonly icon: HybridIconName;
  readonly testID?: string;
}

export interface V4SlidingTabBarProps {
  readonly tabs: readonly V4TabItem[];
  readonly activeIndex: number;
  readonly onSelectIndex: (index: number) => void;
  readonly bottomInset?: number;
  readonly onBarLayout?: (e: LayoutChangeEvent) => void;
  readonly reduceMotionOverride?: boolean;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

const INDICATOR_WIDTH = 24;
const TAB_ACTIVE_COLOR = '#762A18';
const TAB_INACTIVE_COLOR = '#695D53';
const TAB_SURFACE_COLOR = '#FCF9F3';
const TAB_HAIRLINE_COLOR = '#DED4C5';
const DEFAULT_BAR_WIDTH = 360;

/**
 * 가화만사성 v4 — 60fps Reanimated 슬라이딩 하단 탭바.
 * - 구형 두꺼운 갈색 윗줄(3px) 및 네모 활성 박스 배경 전면 삭제.
 * - 상단 0.5px(hairlineWidth) 미세 헤어라인(#DED4C5) + 정갈한 코튼 한지(#FCF9F3) 표면.
 * - phosphor-react-native: 활성 weight="fill"(#762A18), 비활성 weight="regular"(#695D53).
 * - 활성 탭 상단 슬림 필(32×2.5px)이 withSpring(damping 20, stiffness 280, mass 0.8)으로 부드럽게 슬라이딩 + 미세 햅틱.
 */
export function V4SlidingTabBar({
  tabs,
  activeIndex,
  onSelectIndex,
  bottomInset = 8,
  onBarLayout,
  reduceMotionOverride,
  testID = 'child-tab-bar',
  style,
}: V4SlidingTabBarProps) {
  const systemReduce = useReduceMotion();
  const effectiveReduce = reduceMotionOverride ?? systemReduce;
  const tabCount = Math.max(1, tabs.length);
  const safeActive = Math.max(0, Math.min(tabCount - 1, activeIndex));
  const [barWidth, setBarWidth] = useState(DEFAULT_BAR_WIDTH);

  const tabWidth = barWidth / tabCount;
  const targetX = safeActive * tabWidth + (tabWidth - INDICATOR_WIDTH) / 2;
  const indicatorX = useSharedValue(targetX);

  useEffect(() => {
    if (effectiveReduce) {
      indicatorX.value = targetX;
      return;
    }
    indicatorX.value = withSpring(targetX, {
      damping: 20,
      stiffness: 280,
      mass: 0.8,
    });
  }, [effectiveReduce, indicatorX, targetX]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{translateX: indicatorX.value}],
  }));

  const handleContainerLayout = (e: LayoutChangeEvent) => {
    const nextW = e.nativeEvent.layout.width;
    if (nextW > 0 && Math.abs(nextW - barWidth) > 1) {
      setBarWidth(nextW);
    }
    onBarLayout?.(e);
  };

  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      onLayout={handleContainerLayout}
      style={[styles.wrap, {paddingBottom: Math.max(8, bottomInset)}, style]}>
      <View testID="child-tab-top-hairline" accessible={false} style={styles.topHairline} />

      <View testID="child-tab-indicator-track" style={styles.indicatorTrack} accessible={false}>
        <Animated.View
          testID="child-tab-sliding-indicator"
          style={[styles.slidingIndicator, indicatorStyle]}
        />
      </View>

      <View style={styles.tabsRow}>
        {tabs.map((tab, idx) => {
          const focused = idx === safeActive;
          const tint = focused ? TAB_ACTIVE_COLOR : TAB_INACTIVE_COLOR;
          return (
            <Pressable
              key={tab.key}
              testID={tab.testID ?? `child-tab-${tab.key}`}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{selected: focused}}
              onPress={() => {
                if (!focused) {
                  triggerTactileHaptic('tap', {reduceMotion: effectiveReduce});
                }
                onSelectIndex(idx);
              }}
              style={({pressed}) => [styles.tabBtn, pressed ? styles.tabBtnPressed : null]}>
              <HybridIcon
                name={tab.icon}
                size={22}
                color={tint}
                weight={focused ? 'fill' : 'regular'}
              />
              <Text
                {...koreanTextProps}
                maxFontSizeMultiplier={1.4}
                style={[styles.tabLabel, focused ? styles.tabLabelActive : styles.tabLabelInactive]}>
                {keepAllChildren(tab.label)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: TAB_SURFACE_COLOR,
    borderWidth: 0,
  },
  topHairline: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
    backgroundColor: TAB_HAIRLINE_COLOR,
  },
  indicatorTrack: {
    marginTop: 5,
    height: 3,
    width: '100%',
    position: 'relative',
  },
  slidingIndicator: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: INDICATOR_WIDTH,
    height: 2.5,
    borderRadius: 99,
    backgroundColor: TAB_ACTIVE_COLOR,
  },
  tabsRow: {
    flexDirection: 'row',
    paddingTop: 5,
  },
  tabBtn: {
    flex: 1,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingBottom: 2,
    backgroundColor: 'transparent',
  },
  tabBtnPressed: {
    opacity: 0.72,
  },
  tabLabel: {
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: -0.18,
  },
  tabLabelActive: {
    color: TAB_ACTIVE_COLOR,
    ...hybridFontStyle('sansSemiBold'),
  },
  tabLabelInactive: {
    color: TAB_INACTIVE_COLOR,
    ...hybridFontStyle('sansMedium'),
  },
});
