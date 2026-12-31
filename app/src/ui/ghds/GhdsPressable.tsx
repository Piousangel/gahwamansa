import React, {forwardRef} from 'react';
import {
  Pressable,
  StyleSheet,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  GHDS_COLORS,
  GHDS_COMPONENT_STATES,
  GHDS_SPACING,
  type GhdsThemeName,
} from '../../design-system';

export type GhdsPressableRef = React.ComponentRef<typeof Pressable>;

export interface GhdsPressableProps extends Omit<PressableProps, 'style'> {
  readonly style?: StyleProp<ViewStyle>;
  readonly pressedStyle?: StyleProp<ViewStyle>;
  readonly pressedFeedback?: 'opacity' | 'surface';
  readonly theme?: GhdsThemeName;
}

/**
 * GHDS v1.2 비-상업 공용 누름 프리미티브.
 * - 최소 48dp 터치 영역(GHDS_SPACING.touchChildMin)과 GHDS_COMPONENT_STATES.pressed 톤·불투명도를 일원화한다.
 */
export const GhdsPressable = forwardRef<GhdsPressableRef, GhdsPressableProps>(
  function GhdsPressableInner(
    {style, pressedStyle, pressedFeedback = 'opacity', theme = 'hanji', ...rest},
    ref,
  ) {
    const defaultPressed =
      pressedFeedback === 'surface'
        ? {backgroundColor: GHDS_COLORS[theme].surfacePressed}
        : styles.pressedOpacity;

    return (
      <Pressable
        ref={ref}
        {...rest}
        style={({pressed}) => [
          styles.base,
          style,
          pressed ? (pressedStyle ?? defaultPressed) : null,
        ]}
      />
    );
  },
);

const styles = StyleSheet.create({
  base: {
    minHeight: GHDS_SPACING.touchChildMin,
  },
  pressedOpacity: {
    opacity: GHDS_COMPONENT_STATES.pressed.opacity,
  },
});
