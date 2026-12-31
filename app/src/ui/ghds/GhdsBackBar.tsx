import React, {useContext, useEffect} from 'react';
import {BackHandler, Pressable, StyleSheet, Text} from 'react-native';
import {NavigationContext} from '@react-navigation/native';
import {
  GHDS_COLORS,
  GHDS_ELEVATION,
  GHDS_RADIUS,
  GHDS_SPACING,
  GHDS_TYPOGRAPHY,
} from '../../design-system';
import {resolveBackDestination, type NavState} from '../../navigation/backRegistry';
import {hybridFontStyle} from '../../theme/typography';
import {keepAllChildren, koreanTextProps} from '../koreanText';

export interface GhdsBackBarProps {
  readonly onBack?: () => void;
  readonly to?: string;
  readonly audience?: 'elder' | 'child';
  readonly testID?: string;
}

/**
 * GHDS v1.2 하드웨어 뒤로가기 동기화 훅.
 * - NavigationContext가 있으면 포커스(focus/blur)에 맞춰 BackHandler를 바인딩한다.
 * - NavigationContainer 외부(단독 모달·단위 검증 등)에서도 예외 없이 BackHandler를 안전하게 연결·해제한다.
 */
export function useGhdsBackAction(onBack?: () => void) {
  const navigation = useContext(NavigationContext);

  useEffect(() => {
    if (!onBack) {
      return undefined;
    }
    let sub: ReturnType<typeof BackHandler.addEventListener> | null = null;
    const attach = () => {
      if (!sub) {
        sub = BackHandler.addEventListener('hardwareBackPress', () => {
          onBack();
          return true;
        });
      }
    };
    const detach = () => {
      if (sub) {
        sub.remove();
        sub = null;
      }
    };

    if (!navigation) {
      attach();
      return detach;
    }

    if (typeof navigation.isFocused !== 'function' || navigation.isFocused()) {
      attach();
    }
    const unsubFocus = navigation.addListener?.('focus', attach);
    const unsubBlur = navigation.addListener?.('blur', detach);
    return () => {
      unsubFocus?.();
      unsubBlur?.();
      detach();
    };
  }, [navigation, onBack]);
}

/**
 * GHDS v1.2 상단 돌아가기 캡슐 바 (시니어·자녀 비-상업 공용).
 * - 0px 톤 리프트 표면, 64dp 터치 영역, 고정 크롬 1.5x 확대 상한(elderFixedChromeMaxFontScale),
 *   하드웨어 뒤로가기 및 스택 목적지 문구 동기화를 비-상업 UI 계층에서 완결한다.
 */
export function GhdsBackBar({onBack, to, audience = 'elder', testID}: GhdsBackBarProps) {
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

  const isChild = audience === 'child';

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={resolvedTo}
      onPress={resolvedAction}
      hitSlop={GHDS_SPACING.s2}
      style={({pressed}) => [
        isChild ? styles.childBar : styles.bar,
        pressed ? styles.pressed : null,
      ]}>
      <Text
        {...koreanTextProps}
        maxFontSizeMultiplier={GHDS_TYPOGRAPHY.invariants.elderFixedChromeMaxFontScale}
        style={isChild ? styles.childLabel : styles.label}>
        {keepAllChildren(`‹ ${resolvedTo}`)}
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
  childBar: {
    minHeight: GHDS_SPACING.touchChildMin,
    minWidth: GHDS_SPACING.touchChildMin,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: GHDS_SPACING.s2,
    paddingVertical: GHDS_SPACING.s1,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: 'transparent',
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
  childLabel: {
    fontSize: GHDS_TYPOGRAPHY.roles.childStatus.fontSize,
    lineHeight: GHDS_TYPOGRAPHY.roles.childStatus.lineHeight,
    color: GHDS_COLORS.hanji.textSecondary,
    ...hybridFontStyle('sansSemiBold'),
  },
});
