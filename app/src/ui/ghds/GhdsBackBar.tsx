import React, {useCallback, useContext} from 'react';
import {BackHandler, Pressable, StyleSheet, Text} from 'react-native';
import {NavigationContext, useFocusEffect} from '@react-navigation/native';
import {
  GHDS_COLORS,
  GHDS_ELEVATION,
  GHDS_RADIUS,
  GHDS_SPACING,
  GHDS_TYPOGRAPHY,
} from '../../design-system';
import {resolveBackDestination, type NavState} from '../../navigation/backRegistry';
import {hybridFontStyle} from '../../theme/typography';

export interface GhdsBackBarProps {
  readonly onBack?: () => void;
  readonly to?: string;
  readonly testID?: string;
}

/**
 * GHDS v1.2 하드웨어 뒤로가기 동기화 훅.
 * - onBack이 주어지면 포커스 중 하드웨어 뒤로가기를 해당 동작으로 연결한다.
 */
export function useGhdsBackAction(onBack?: () => void) {
  useFocusEffect(
    useCallback(() => {
      if (!onBack) {
        return undefined;
      }
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        onBack();
        return true;
      });
      return () => sub.remove();
    }, [onBack]),
  );
}

/**
 * GHDS v1.2 상단 돌아가기 캡슐 바 (시니어·자녀 비-상업 공용).
 * - 0px 톤 리프트 표면, 64dp 터치 영역, 고정 크롬 1.5x 확대 상한(elderFixedChromeMaxFontScale),
 *   하드웨어 뒤로가기 및 스택 목적지 문구 동기화를 비-상업 UI 계층에서 완결한다.
 */
export function GhdsBackBar({onBack, to, testID}: GhdsBackBarProps) {
  const navigation = useContext(NavigationContext);
  useGhdsBackAction(onBack);

  const resolvedAction =
    onBack ??
    (navigation && navigation.canGoBack() ? () => navigation.goBack() : undefined);
  const resolvedTo =
    to ??
    (navigation
      ? resolveBackDestination(navigation.getState() as unknown as NavState)
      : null);

  if (!resolvedAction || !resolvedTo) {
    return null;
  }

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={resolvedTo}
      onPress={resolvedAction}
      hitSlop={GHDS_SPACING.s2}
      style={({pressed}) => [styles.bar, pressed ? styles.pressed : null]}>
      <Text
        maxFontSizeMultiplier={GHDS_TYPOGRAPHY.invariants.elderFixedChromeMaxFontScale}
        style={styles.label}>
        {`‹ ${resolvedTo}`}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: GHDS_SPACING.touchElderRecord,
    minWidth: GHDS_SPACING.touchElderRecord,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: GHDS_SPACING.s45,
    paddingVertical: GHDS_SPACING.s2,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderWidth: GHDS_ELEVATION.borderlessSurface.borderWidth,
  },
  pressed: {
    backgroundColor: GHDS_COLORS.hanji.surfacePressed,
  },
  label: {
    fontSize: GHDS_TYPOGRAPHY.roles.elderTitle.fontSize,
    lineHeight: GHDS_TYPOGRAPHY.roles.elderTitle.lineHeight,
    color: GHDS_COLORS.hanji.textPrimary,
    ...hybridFontStyle('sansBold'),
  },
});
