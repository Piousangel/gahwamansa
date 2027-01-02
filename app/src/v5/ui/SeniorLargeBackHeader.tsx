/**
 * 가화만사성 v5.0 어르신 큰 되돌리기 상단 헤더 (SeniorLargeBackHeader).
 * - ParentStack 전용 안전 컴포넌트(상업·자녀 모듈 의존성 0%).
 * - 한지 배경(#F5EFE6 · 백색 플래시 0%), 동백 포인트(#B84A39) 시각 앵커,
 *   56dp+ 큰 되돌리기 버튼('← 돌아가기'), font_scale 2.0 세로 전환으로 0px 클리핑을 보장한다.
 */
import React, {useCallback, useMemo} from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {hybridTypography} from '../../theme/typography';
import {triggerTactileHaptic} from '../../ui/haptic';
import {KoText} from '../components/KoText';
import {
  computeSeniorScaledMetrics,
  MIN_SENIOR_BODY_SP,
  MIN_SENIOR_GAP_DP,
  MIN_SENIOR_TITLE_SP,
  MIN_SENIOR_TOUCH_DP,
  SENIOR_PALETTE,
  shouldStackSeniorHeader,
} from './seniorAccessibilityTokens';

export const DEFAULT_SENIOR_BACK_LABEL = '← 돌아가기' as const;

export interface SeniorLargeBackHeaderProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly backLabel?: string;
  readonly onBack: () => void;
  readonly rightAction?: React.ReactNode;
  readonly hapticEnabled?: boolean;
  readonly onHaptic?: () => void;
  readonly fontScaleOverride?: number;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

export function SeniorLargeBackHeader({
  title,
  subtitle,
  backLabel = DEFAULT_SENIOR_BACK_LABEL,
  onBack,
  rightAction,
  hapticEnabled = true,
  onHaptic,
  fontScaleOverride,
  style,
  testID = 'senior-large-back-header',
}: SeniorLargeBackHeaderProps) {
  const {fontScale: windowFontScale} = useWindowDimensions();
  const effectiveScale = fontScaleOverride ?? windowFontScale ?? 1.0;

  const backMetrics = useMemo(
    () =>
      computeSeniorScaledMetrics({
        baseFontSize: MIN_SENIOR_BODY_SP,
        fontScale: effectiveScale,
        minTouchHeight: MIN_SENIOR_TOUCH_DP,
        basePaddingVertical: 12,
        basePaddingHorizontal: 18,
      }),
    [effectiveScale],
  );

  const titleMetrics = useMemo(
    () =>
      computeSeniorScaledMetrics({
        baseFontSize: MIN_SENIOR_TITLE_SP,
        fontScale: effectiveScale,
        minTouchHeight: MIN_SENIOR_TOUCH_DP,
      }),
    [effectiveScale],
  );

  const stacked = shouldStackSeniorHeader(effectiveScale);

  const handleBackPress = useCallback(() => {
    if (hapticEnabled) {
      if (onHaptic) {
        onHaptic();
      } else {
        triggerTactileHaptic('tap');
      }
    }
    onBack();
  }, [hapticEnabled, onBack, onHaptic]);

  return (
    <View
      testID={testID}
      accessibilityRole="header"
      style={[
        styles.container,
        {
          paddingVertical: backMetrics.verticalPadding,
          paddingHorizontal: backMetrics.horizontalPadding,
        },
        style,
      ]}>
      <View
        testID={`${testID}-top-row`}
        style={[
          styles.topRow,
          stacked ? styles.topRowStacked : styles.topRowHorizontal,
        ]}>
        <Pressable
          testID={`${testID}-back-button`}
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          accessibilityHint="이전 화면으로 돌아갑니다"
          hitSlop={backMetrics.hitSlop}
          onPress={handleBackPress}
          style={({pressed}) => [
            styles.backButton,
            stacked && styles.backButtonStacked,
            {
              minHeight: backMetrics.minTouchHeight,
              paddingVertical: Math.max(12, backMetrics.verticalPadding - 2),
              paddingHorizontal: backMetrics.horizontalPadding,
              backgroundColor: pressed
                ? SENIOR_PALETTE.hanjiPressed
                : SENIOR_PALETTE.hanjiCard,
            },
          ]}>
          <View style={styles.camelliaAccentPill} />
          <KoText
            testID={`${testID}-back-label`}
            maxFontSizeMultiplier={backMetrics.maxFontSizeMultiplier}
            style={[
              hybridTypography.sansBold(),
              styles.backLabelText,
              {
                fontSize: backMetrics.baseFontSize,
                lineHeight: backMetrics.lineHeight,
              },
            ]}>
            {backLabel}
          </KoText>
        </Pressable>

        {rightAction ? <View style={styles.rightSlot}>{rightAction}</View> : null}
      </View>

      <View style={styles.titleBlock}>
        <KoText
          testID={`${testID}-title`}
          maxFontSizeMultiplier={titleMetrics.maxFontSizeMultiplier}
          style={[
            hybridTypography.serifBold(),
            styles.titleText,
            {
              fontSize: titleMetrics.baseFontSize,
              lineHeight: titleMetrics.lineHeight,
            },
          ]}>
          {title}
        </KoText>

        {subtitle ? (
          <KoText
            testID={`${testID}-subtitle`}
            maxFontSizeMultiplier={backMetrics.maxFontSizeMultiplier}
            style={[
              hybridTypography.sansMedium(),
              styles.subtitleText,
              {
                fontSize: backMetrics.baseFontSize,
                lineHeight: backMetrics.lineHeight,
              },
            ]}>
            {subtitle}
          </KoText>
        ) : null}
      </View>

      <View style={styles.bottomAccentTrack}>
        <View style={styles.bottomCamelliaAccent} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: SENIOR_PALETTE.hanjiBackground,
    gap: MIN_SENIOR_GAP_DP,
  },
  topRow: {
    width: '100%',
    gap: MIN_SENIOR_GAP_DP,
  },
  topRowHorizontal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
  },
  topRowStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  backButton: {
    minWidth: 132,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: SENIOR_PALETTE.camelliaPoint,
    gap: 10,
    alignSelf: 'flex-start',
  },
  backButtonStacked: {
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  camelliaAccentPill: {
    width: 6,
    height: 24,
    borderRadius: 999,
    backgroundColor: SENIOR_PALETTE.camelliaPoint,
  },
  backLabelText: {
    flexShrink: 1,
    color: SENIOR_PALETTE.inkPrimary,
  },
  rightSlot: {
    flexShrink: 1,
    alignItems: 'flex-end',
  },
  titleBlock: {
    width: '100%',
    gap: 6,
  },
  titleText: {
    color: SENIOR_PALETTE.inkPrimary,
  },
  subtitleText: {
    color: SENIOR_PALETTE.pineAccent,
  },
  bottomAccentTrack: {
    width: '100%',
    height: 2,
    backgroundColor: SENIOR_PALETTE.hanjiDivider,
    borderRadius: 999,
    overflow: 'hidden',
  },
  bottomCamelliaAccent: {
    width: 64,
    height: 2,
    backgroundColor: SENIOR_PALETTE.camelliaPoint,
  },
});
