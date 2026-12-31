import React, {useCallback} from 'react';
import {BackHandler, Pressable, StyleSheet, Text} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {
  GHDS_COLORS,
  GHDS_ELEVATION,
  GHDS_RADIUS,
  GHDS_SPACING,
  GHDS_TYPOGRAPHY,
} from '../../design-system';
import {hybridFontStyle} from '../../theme/typography';

export interface GhdsBackBarProps {
  readonly onBack: () => void;
  readonly to: string;
  readonly testID?: string;
}

/**
 * GHDS v1.1 어르신 상단 돌아가기 캡슐 바.
 * - 0px 톤 리프트 표면, 64dp 터치 영역, 하드웨어 뒤로가기 동기화를 비-상업 UI 계층에서 완결한다.
 */
export function GhdsBackBar({onBack, to, testID}: GhdsBackBarProps) {
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        onBack();
        return true;
      });
      return () => sub.remove();
    }, [onBack]),
  );

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={to}
      onPress={onBack}
      hitSlop={GHDS_SPACING.s2}
      style={({pressed}) => [styles.bar, pressed ? styles.pressed : null]}>
      <Text
        maxFontSizeMultiplier={GHDS_TYPOGRAPHY.invariants.childMaxFontScale}
        style={styles.label}>
        {`‹ ${to}`}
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
