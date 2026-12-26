// v5.1 폴라로이드 사진 카드 (어르신 홈·가족 앨범·자녀 홈·월간 소식지 공용).
// - -1.5deg 기울기(useReduceMotion() 또는 fontScale >= 1.5 또는 compactSpread/embedded 시 0deg 자동 수평 보정).
// - 4:3 / 16:10 비율, 반투명 글래스 칩(AAA), 단일 라운드 서피스 + 소프트 그림자(embedded 시 무테·무그림자).
// - ui/ 레이어 규칙 준수(copy·features·app import 0건).
import React from 'react';
import {Image, StyleSheet, Text as RNText, useWindowDimensions, View, type ImageSourcePropType} from 'react-native';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {useReduceMotion} from '../motion';
import {useAudience} from './audience';
import {ds} from './roles';
import {Text} from './Text';

export type PolaroidPhotoCardProps = {
  source: ImageSourcePropType;
  alt: string;
  /** 사진 좌하단 반투명 글래스 칩 (예: "가족 편지 · 오늘 아침") */
  glassChip?: string | null;
  /** 인화지 하단 큰 글씨 캡션 */
  caption?: string | null;
  captionTestID?: string;
  /** AI 그림 고지 1줄 (필요 시) */
  aiNotice?: string | null;
  /** 사진 비율 (기본 4/3, 거실 홈·소식지 펼침면 16/10, 컴팩트 시트 페이저 16/9) */
  aspect?: '4/3' | '16/10' | '16/9';
  /** 월간 소식지 A4 2쪽 펼침면용 컴팩트 마트(여백 축소 · 0deg 직립) */
  compactSpread?: boolean;
  /** 카드/페이지 내부 삽입용 무테 모드(box-in-box 중첩 테두리 제거) */
  embedded?: boolean;
  /** 컴팩트 썸네일 모드(자녀 홈 76×76 / 어르신 앨범 96×96) */
  compactThumb?: boolean;
  thumbSize?: 'child' | 'elder' | 'mini';
  testID?: string;
};

export function PolaroidPhotoCard({
  source,
  alt,
  glassChip,
  caption,
  captionTestID,
  aiNotice,
  aspect = '4/3',
  compactSpread = false,
  embedded = false,
  compactThumb = false,
  thumbSize = 'child',
  testID = 'polaroid-photo-card',
}: PolaroidPhotoCardProps) {
  const audience = useAudience();
  const reduceMotion = useReduceMotion();
  const {fontScale} = useWindowDimensions();
  const tiltOff = reduceMotion || fontScale >= 1.5 || compactThumb || compactSpread || embedded;

  if (compactThumb) {
    const sizeStyle =
      thumbSize === 'elder'
        ? styles.thumbElder
        : thumbSize === 'mini'
          ? styles.thumbMini
          : styles.thumbChild;
    const thumbTilt = !embedded && thumbSize === 'elder' && !reduceMotion && fontScale < 1.5 ? styles.tilted : styles.flat;
    return (
      <View
        testID={`${testID}-wrap`}
        style={[embedded ? styles.thumbEmbedded : styles.thumbFrame, sizeStyle, thumbTilt]}>
        <Image
          testID={testID}
          source={source}
          resizeMode="cover"
          accessible
          accessibilityRole="image"
          accessibilityLabel={alt}
          style={[styles.thumbImg, embedded ? styles.thumbImgEmbedded : null]}
        />
      </View>
    );
  }

  const photoRatioStyle = aspect === '16/9' ? styles.photo16x9 : aspect === '16/10' ? styles.photo16x10 : styles.photo4x3;
  const chipTextSizeStyle = compactSpread
    ? styles.glassChipTextSpread
    : audience === 'elder'
      ? styles.glassChipTextElder
      : styles.glassChipTextChild;
  return (
    <View
      testID={`${testID}-wrap`}
      style={[
        embedded ? styles.frameEmbedded : styles.frame,
        !embedded && (compactSpread ? styles.frameSpread : aspect === '16/10' ? styles.frameSlim : null),
        tiltOff ? styles.flat : styles.tilted,
      ]}>
      <View testID={`${testID}-ratio`} style={[styles.photoWrap, photoRatioStyle]}>
        <Image
          testID={testID}
          source={source}
          resizeMode="cover"
          accessible
          accessibilityRole="image"
          accessibilityLabel={alt}
          style={styles.photoBase}
        />
        {glassChip ? (
          <View testID={`${testID}-chip`} style={[styles.glassChip, compactSpread ? styles.glassChipSpread : null]}>
            <RNText
              {...koreanTextProps}
              maxFontSizeMultiplier={1.5}
              style={[styles.glassChipText, chipTextSizeStyle]}>
              {keepAllChildren(glassChip)}
            </RNText>
          </View>
        ) : null}
      </View>
      {caption ? (
        <View style={styles.captionBox}>
          <Text role={compactSpread ? 'sub' : audience === 'elder' ? 'bodyLg' : 'body'} testID={captionTestID ?? `${testID}-caption`}>
            {caption}
          </Text>
        </View>
      ) : null}
      {aiNotice ? (
        <Text role="sub" tone="muted" testID={`${testID}-ai-notice`}>
          {aiNotice}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: ds.color.paperEdge,
    padding: 10,
    paddingBottom: 14,
    gap: 8,
    boxShadow: '0px 6px 18px rgba(45, 34, 24, 0.10)',
  },
  frameSlim: {
    padding: 8,
    paddingBottom: 10,
    gap: 6,
  },
  frameSpread: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 5,
    paddingBottom: 7,
    gap: 5,
    boxShadow: '0px 2px 6px rgba(45, 34, 24, 0.06)',
  },
  frameEmbedded: {
    alignSelf: 'stretch',
    backgroundColor: 'transparent',
    borderWidth: 0,
    padding: 0,
    gap: 6,
    boxShadow: 'none',
  },
  tilted: {
    transform: [{rotate: '-1.5deg'}],
  },
  flat: {
    transform: [{rotate: '0deg'}],
  },
  photoWrap: {
    position: 'relative',
    width: '100%',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: ds.color.paperSoft,
  },
  photoBase: {
    width: '100%',
    height: '100%',
  },
  photo4x3: {
    aspectRatio: 4 / 3,
  },
  photo16x10: {
    aspectRatio: 16 / 10,
  },
  photo16x9: {
    aspectRatio: 16 / 9,
  },
  glassChip: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    maxWidth: '90%',
    backgroundColor: ds.tactile.glassChipBg,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  glassChipSpread: {
    left: 6,
    bottom: 6,
    maxWidth: '92%',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  glassChipText: {
    color: ds.color.onAction,
    fontWeight: '700',
    flexShrink: 1,
  },
  glassChipTextSpread: {
    fontSize: 12,
    lineHeight: 16,
  },
  glassChipTextElder: {
    fontSize: 20,
    lineHeight: 26,
  },
  glassChipTextChild: {
    fontSize: 13,
    lineHeight: 18,
  },
  captionBox: {
    paddingHorizontal: 4,
    paddingTop: 2,
  },
  thumbFrame: {
    backgroundColor: ds.color.card,
    borderWidth: 1,
    borderColor: ds.color.paperEdge,
    padding: 4,
    boxShadow: '0px 3px 8px rgba(45, 34, 24, 0.08)',
    flexShrink: 0,
  },
  thumbEmbedded: {
    borderWidth: 0,
    padding: 0,
    boxShadow: 'none',
    overflow: 'hidden',
    flexShrink: 0,
  },
  thumbChild: {
    width: 84,
    height: 84,
    borderRadius: 14,
  },
  thumbElder: {
    width: 96,
    height: 96,
    borderRadius: 12,
  },
  thumbMini: {
    width: 52,
    height: 52,
    borderRadius: 10,
    padding: 3,
  },
  thumbImg: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  thumbImgEmbedded: {
    borderRadius: 12,
  },
});
