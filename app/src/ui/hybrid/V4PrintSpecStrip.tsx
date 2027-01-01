import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {hybridFontStyle} from '../../theme/typography';
import {keepAllChildren, koreanTextProps} from '../koreanText';

export interface V4PrintSpecStripProps {
  readonly priceText?: string;
  readonly testID?: string;
}

const COTTON_BG = '#FCF9F3';
const RIM_COLOR = 'rgba(29, 24, 20, 0.08)';
const DIVIDER_COLOR = 'rgba(29, 24, 20, 0.08)';
const LABEL_COLOR = '#695D53';
const VALUE_COLOR = '#1D1814';
const PRICE_COLOR = '#762A18';

/**
 * 가화만사성 v4.1 — 종이 소식지 첫 폴드 에디토리얼 3열 스펙 스트립.
 * - 기존 1줄 텍스트와 하단 CTA 사이의 빈 여백 구멍을 해소하고 판형·용지·가격 위계를 정갈하게 제시.
 * - elevation: 0 플랫 서피스 + 1px 미세 림 + tabular-nums 가격 표기.
 */
export function V4PrintSpecStrip({
  priceText = '₩14,900',
  testID = 'print-spec-inline',
}: V4PrintSpecStripProps) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={`A5 16쪽 한지 · 음성 QR 영구 인쇄 · ${priceText}`}
      style={styles.strip}>
      <View style={styles.col}>
        <Text {...koreanTextProps} maxFontSizeMultiplier={1.4} style={styles.label}>
          {keepAllChildren('판형')}
        </Text>
        <Text {...koreanTextProps} maxFontSizeMultiplier={1.4} style={styles.value}>
          {keepAllChildren('A5 16쪽')}
        </Text>
      </View>

      <View style={styles.vDivider} accessible={false} />

      <View style={styles.col}>
        <Text {...koreanTextProps} maxFontSizeMultiplier={1.4} style={styles.label}>
          {keepAllChildren('용지 · 음성')}
        </Text>
        <Text {...koreanTextProps} maxFontSizeMultiplier={1.4} style={styles.value}>
          {keepAllChildren('코튼 한지 · QR')}
        </Text>
      </View>

      <View style={styles.vDivider} accessible={false} />

      <View style={styles.col}>
        <Text {...koreanTextProps} maxFontSizeMultiplier={1.4} style={styles.label}>
          {keepAllChildren('단권 가격')}
        </Text>
        <Text {...koreanTextProps} maxFontSizeMultiplier={1.4} style={[styles.value, styles.price]}>
          {priceText}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COTTON_BG,
    borderRadius: 14,
    borderCurve: 'continuous' as const,
    borderWidth: 1,
    borderColor: RIM_COLOR,
    paddingVertical: 12,
    paddingHorizontal: 8,
    elevation: 0,
  },
  col: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 4,
  },
  vDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    backgroundColor: DIVIDER_COLOR,
  },
  label: {
    fontSize: 11.5,
    lineHeight: 15,
    letterSpacing: -0.1,
    color: LABEL_COLOR,
    ...hybridFontStyle('sansMedium'),
  },
  value: {
    fontSize: 13.5,
    lineHeight: 18,
    letterSpacing: -0.2,
    color: VALUE_COLOR,
    fontVariant: ['tabular-nums'],
    ...hybridFontStyle('sansSemiBold'),
  },
  price: {
    color: PRICE_COLOR,
  },
});
