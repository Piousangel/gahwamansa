import React from 'react';
import {
  Image,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {hybridFontStyle} from '../../theme/typography';
import {keepAllChildren, koreanTextProps} from '../koreanText';

export interface V4FamilyBookMockupProps {
  readonly issueLabel: string;
  readonly bookTitle: string;
  readonly leftPhoto: ImageSourcePropType;
  readonly leftPhotoAlt: string;
  readonly leftCaption: string;
  readonly rightPhoto: ImageSourcePropType;
  readonly rightPhotoAlt: string;
  readonly rightCaption: string;
  readonly rightMeta?: string;
  readonly height?: number;
  readonly testID?: string;
  readonly style?: StyleProp<ViewStyle>;
}

const LINEN_MAT_BG = '#EBE2D5';
const MAT_RIM = 'rgba(29, 24, 20, 0.08)';
const PAPER_LEFT_BG = '#FCF9F3';
const PAPER_RIGHT_BG = '#F9F4EB';
const PAPER_RIM = 'rgba(29, 24, 20, 0.12)';
const PAGE_BLOCK_EDGE = '#DFD4C4';
const PHOTO_RIM = 'rgba(29, 24, 20, 0.08)';
const TERRACOTTA = '#762A18';
const CHARCOAL = '#1D1814';
const META_INK = '#534940';
const FOLIO_INK = '#695D53';

// 중앙 책등 1px 접힘선과 좌우 은은한 종이 굴곡 음영 (Android elevation 0 유지)
const SPINE_SHADE_STRIPS = [
  'rgba(29, 24, 20, 0.02)',
  'rgba(29, 24, 20, 0.05)',
  'rgba(29, 24, 20, 0.10)',
  'rgba(29, 24, 20, 0.18)',
  'rgba(29, 24, 20, 0.09)',
  'rgba(29, 24, 20, 0.04)',
  'rgba(29, 24, 20, 0.02)',
] as const;

/**
 * 가화만사성 v4.1c — 종이 소식지 전용 A5 코튼 한지 2쪽 펼침면 실물 목업.
 * - 첫 화면 스톡 책자 정물 재사용 탈피: 실제 가족 번들 사진 2장 + 연월 에디토리얼 조판 + 중앙 책등 접힘선.
 * - 따뜻한 린넨 책상 매트(#EBE2D5 · radius 16 · 0.5px 미세 림 · elevation 0) 위 단정한 2레이어 구성.
 */
export function V4FamilyBookMockup({
  issueLabel,
  bookTitle,
  leftPhoto,
  leftPhotoAlt,
  leftCaption,
  rightPhoto,
  rightPhotoAlt,
  rightCaption,
  rightMeta = '음성 QR 수록 · A5 코튼 한지',
  height = 300,
  testID = 'print-magazine-photo',
  style,
}: V4FamilyBookMockupProps) {
  const shortIssue = issueLabel.split('·')[0]?.trim() || issueLabel;

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${shortIssue} ${bookTitle} 실물 2쪽 펼침면: ${leftPhotoAlt}, ${rightPhotoAlt}`}
      style={[styles.deskMat, {height}, style]}>
      <View style={styles.bookAssembly}>
        <View testID="v4-family-book-spread" style={styles.spreadSheet}>
          {/* 좌측 지면: 에디토리얼 표지 타이틀 + 실제 가족 사진 1 */}
          <View testID="v4-family-book-left-page" style={styles.leftPage}>
            <View style={styles.leftHead}>
              <Text
                {...koreanTextProps}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
                style={styles.issueEyebrow}>
                {keepAllChildren(shortIssue)}
              </Text>
              <Text
                {...koreanTextProps}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
                style={styles.bookHeadline}>
                {keepAllChildren(bookTitle)}
              </Text>
            </View>

            <View style={styles.photoPlate}>
              <Image
                testID="v4-family-book-photo-left"
                source={leftPhoto}
                resizeMode="cover"
                style={styles.plateImg}
              />
              <View pointerEvents="none" accessible={false} style={styles.plateInnerRim} />
            </View>

            <View style={styles.leftFooter}>
              <Text
                {...koreanTextProps}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
                style={styles.plateCaption}>
                {keepAllChildren(leftCaption)}
              </Text>
              <Text
                {...koreanTextProps}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
                style={styles.folioNum}>
                — 1 —
              </Text>
            </View>
          </View>

          {/* 중앙 책등 접힘선 */}
          <View testID="v4-family-book-spine" accessible={false} style={styles.spineGutter}>
            {SPINE_SHADE_STRIPS.map((shade, idx) => (
              <View
                key={idx}
                style={[
                  idx === 3 ? styles.spineCenterCrease : styles.spineShadeStrip,
                  {backgroundColor: shade},
                ]}
              />
            ))}
          </View>

          {/* 우측 지면: 실제 가족 사진 2 + 큰글씨 캡션 + 음성 QR 메모 */}
          <View testID="v4-family-book-right-page" style={styles.rightPage}>
            <View style={styles.photoPlate}>
              <Image
                testID="v4-family-book-photo-right"
                source={rightPhoto}
                resizeMode="cover"
                style={styles.plateImg}
              />
              <View pointerEvents="none" accessible={false} style={styles.plateInnerRim} />
            </View>

            <View style={styles.rightCaptionBlock}>
              <Text
                {...koreanTextProps}
                numberOfLines={2}
                maxFontSizeMultiplier={1.2}
                style={styles.rightCaptionText}>
                {keepAllChildren(rightCaption)}
              </Text>
              <Text
                {...koreanTextProps}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
                style={styles.rightMetaText}>
                {keepAllChildren(rightMeta)}
              </Text>
            </View>

            <Text
              {...koreanTextProps}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
              style={styles.folioNumRight}>
              — 2 —
            </Text>
          </View>
        </View>

        {/* 종이 묶음 하단 3px 면지 두께 엣지 (elevation 0 물리감) */}
        <View accessible={false} style={styles.paperBlockEdge} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  deskMat: {
    width: '100%',
    backgroundColor: LINEN_MAT_BG,
    borderRadius: 16,
    borderCurve: 'continuous' as const,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: MAT_RIM,
    paddingHorizontal: 14,
    paddingVertical: 18,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 0,
  },
  bookAssembly: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
  },
  spreadSheet: {
    flex: 1,
    width: '100%',
    flexDirection: 'row',
    backgroundColor: PAPER_LEFT_BG,
    borderRadius: 6,
    borderCurve: 'continuous' as const,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: PAPER_RIM,
    overflow: 'hidden',
    elevation: 0,
  },
  paperBlockEdge: {
    width: '96%',
    height: 3,
    backgroundColor: PAGE_BLOCK_EDGE,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  leftPage: {
    flex: 1,
    backgroundColor: PAPER_LEFT_BG,
    paddingTop: 12,
    paddingBottom: 9,
    paddingLeft: 11,
    paddingRight: 10,
    gap: 8,
  },
  rightPage: {
    flex: 1,
    backgroundColor: PAPER_RIGHT_BG,
    paddingTop: 12,
    paddingBottom: 9,
    paddingLeft: 10,
    paddingRight: 11,
    gap: 8,
  },
  leftHead: {
    gap: 2,
  },
  issueEyebrow: {
    fontSize: 9.5,
    lineHeight: 13,
    letterSpacing: 0.2,
    color: TERRACOTTA,
    fontVariant: ['tabular-nums'],
    ...hybridFontStyle('serifSemiBold'),
  },
  bookHeadline: {
    fontSize: 13,
    lineHeight: 17,
    letterSpacing: -0.35,
    color: CHARCOAL,
    ...hybridFontStyle('serifBold'),
  },
  photoPlate: {
    flex: 1,
    width: '100%',
    borderRadius: 2,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: LINEN_MAT_BG,
  },
  plateImg: {
    width: '100%',
    height: '100%',
  },
  plateInnerRim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: PHOTO_RIM,
    borderRadius: 2,
  },
  leftFooter: {
    gap: 3,
  },
  plateCaption: {
    fontSize: 9.5,
    lineHeight: 13,
    letterSpacing: -0.15,
    color: META_INK,
    ...hybridFontStyle('sansMedium'),
  },
  rightCaptionBlock: {
    gap: 2,
  },
  rightCaptionText: {
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: -0.22,
    color: CHARCOAL,
    ...hybridFontStyle('serifSemiBold'),
  },
  rightMetaText: {
    fontSize: 9,
    lineHeight: 12.5,
    letterSpacing: -0.1,
    color: TERRACOTTA,
    fontVariant: ['tabular-nums'],
    ...hybridFontStyle('sansMedium'),
  },
  folioNum: {
    fontSize: 8.5,
    lineHeight: 11,
    color: FOLIO_INK,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    ...hybridFontStyle('sansMedium'),
  },
  folioNumRight: {
    fontSize: 8.5,
    lineHeight: 11,
    color: FOLIO_INK,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    ...hybridFontStyle('sansMedium'),
  },
  spineGutter: {
    width: 9,
    height: '100%',
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  spineShadeStrip: {
    flex: 1,
    height: '100%',
  },
  spineCenterCrease: {
    width: 1,
    height: '100%',
  },
});
