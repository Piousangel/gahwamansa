import React from 'react';
import {
  Platform,
  Text as RNText,
  type LayoutChangeEvent,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import {GHDS_COLORS, GHDS_TYPOGRAPHY, type GhdsThemeName} from '../../design-system';
import {hybridFontStyle, type HybridFontWeightKey} from '../../theme/typography';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {useScreenTitleRef} from '../screenTitle';

export type GhdsTextRole = keyof typeof GHDS_TYPOGRAPHY.roles;

export type GhdsTextTone =
  | 'primary'
  | 'secondary'
  | 'muted'
  | 'accent'
  | 'error'
  | 'warm'
  | 'onAccent';

function resolveToneColor(theme: GhdsThemeName, tone: GhdsTextTone): string {
  const palette = GHDS_COLORS[theme];
  switch (tone) {
    case 'secondary':
      return palette.textSecondary;
    case 'muted':
      return palette.textMuted;
    case 'accent':
      return palette.textAccent;
    case 'error':
      return palette.textError;
    case 'warm':
      return palette.textWarm;
    case 'onAccent':
      return palette.textOnAccent;
    case 'primary':
    default:
      return palette.textPrimary;
  }
}

export interface GhdsTextProps {
  readonly role?: GhdsTextRole;
  readonly tone?: GhdsTextTone;
  readonly theme?: GhdsThemeName;
  readonly colorOverride?: string;
  readonly emphasis?: 'regular' | 'bold';
  readonly align?: 'left' | 'center' | 'right';
  readonly numberOfLines?: number;
  readonly maxFontSizeMultiplier?: number;
  readonly style?: StyleProp<TextStyle>;
  readonly testID?: string;
  readonly accessibilityRole?: 'header' | 'text' | 'none';
  readonly accessibilityLabel?: string;
  readonly accessibilityLiveRegion?: 'none' | 'polite' | 'assertive';
  readonly textBreakStrategy?: 'simple' | 'highQuality' | 'balanced';
  readonly onLayout?: (e: LayoutChangeEvent) => void;
  readonly children: React.ReactNode;
}

const TABULAR_NUM_ROLES = new Set<GhdsTextRole>([
  'nightClock',
  'elderCodeDisplay',
  'elderCodeDisplayOneLine',
  'elderButton',
  'elderMeta',
  'childMetaLabel',
  'childCaption',
]);

/**
 * GHDS v1.2 정본 타이포그래피 프리미티브.
 * - 크기·줄높이·자간·폰트 확대 상한·색상을 전량 GHDS_TYPOGRAPHY 및 GHDS_COLORS SSOT에서 도출한다.
 * - 100% 비-상업 순수 UI 계층으로 부모·자녀 화면 양쪽에서 안전하게 사용한다.
 */
export function GhdsText({
  role = 'elderBody',
  tone = 'primary',
  theme = 'hanji',
  colorOverride,
  emphasis,
  align,
  numberOfLines,
  maxFontSizeMultiplier,
  style,
  testID,
  accessibilityRole,
  accessibilityLabel,
  accessibilityLiveRegion,
  textBreakStrategy,
  onLayout,
  children,
}: GhdsTextProps) {
  const spec = GHDS_TYPOGRAPHY.roles[role];
  const fontKey: HybridFontWeightKey =
    emphasis === 'bold'
      ? spec.fontKey.startsWith('serif')
        ? 'serifBold'
        : 'sansBold'
      : (spec.fontKey as HybridFontWeightKey);
  const titleRef = useScreenTitleRef(accessibilityRole === 'header');
  const resolvedA11yLabel =
    accessibilityLabel ??
    (Platform.OS === 'android' && typeof children === 'string' ? children : undefined);

  return (
    <RNText
      ref={titleRef}
      {...koreanTextProps}
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={resolvedA11yLabel}
      accessibilityLiveRegion={accessibilityLiveRegion}
      textBreakStrategy={textBreakStrategy}
      numberOfLines={numberOfLines}
      onLayout={onLayout}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? spec.maxFontSizeMultiplier}
      style={[
        {
          fontSize: spec.fontSize,
          lineHeight: spec.lineHeight,
          letterSpacing: spec.letterSpacing,
          color: colorOverride ?? resolveToneColor(theme, tone),
        },
        TABULAR_NUM_ROLES.has(role) ? {fontVariant: ['tabular-nums']} : null,
        hybridFontStyle(fontKey),
        align ? {textAlign: align} : null,
        style,
      ]}>
      {keepAllChildren(children)}
    </RNText>
  );
}
