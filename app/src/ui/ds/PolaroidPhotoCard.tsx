// v5.1 3D 촉각 폴라로이드 사진 카드 (어르신 홈·가족 앨범·자녀 홈 공용).
// - -1.5deg 기울기(useReduceMotion() 또는 fontScale >= 1.5 시 0deg 자동 수평 보정).
// - 4:3 비율, 반투명 글래스 칩(9.08:1 AAA), E3 그림자, 3D 하단 립.
// - ui/ 레이어 규칙 준수(copy·features·app import 0건).
import React from 'react';
import {Image, StyleSheet, Text as RNText, useWindowDimensions, View, type ImageSourcePropType} from 'react-native';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {useReduceMotion} from '../motion';
import {useAudience} from './audience';
import {ds, roleText} from './roles';
import {Text} from './Text';

export type PolaroidPhotoCardProps = {
  source: ImageSourcePropType;
  alt: string;
  /** 사진 우하단 반투명 글래스 칩 (예: "둘째 딸 · 오늘 아침") */
  glassChip?: string | null;
  /** 인화지 하단 큰 글씨 캡션 */
  caption?: string | null;
  /** AI 그림 고지 1줄 (필요 시) */
  aiNotice?: string | null;
  /** 컴팩트 썸네일 모드(자녀 홈 72×72) */
  compactThumb?: boolean;
  testID?: string;
};

export function PolaroidPhotoCard({
  source,
  alt,
  glassChip,
  caption,
  aiNotice,
  compactThumb = false,
  testID = 'polaroid-photo-card',
}: PolaroidPhotoCardProps) {
  const audience = useAudience();
  const reduceMotion = useReduceMotion();
  const {fontScale} = useWindowDimensions();
  const tiltOff = reduceMotion || fontScale >= 1.5 || compactThumb;

  if (compactThumb) {
    return (
      <View testID={`${testID}-wrap`} style={styles.thumbFrame}>
        <Image
          testID={testID}
          source={source}
          resizeMode="cover"
          accessible
          accessibilityRole="image"
          accessibilityLabel={alt}
          style={styles.thumbImg}
        />
      </View>
    );
  }

  const chipStyle = roleText('sub', audience).style;
  return (
    <View testID={`${testID}-wrap`} style={[styles.frame, tiltOff ? styles.flat : styles.tilted]}>
      <View style={styles.photoWrap}>
        <Image
          testID={testID}
          source={source}
          resizeMode="cover"
          accessible
          accessibilityRole="image"
          accessibilityLabel={alt}
          style={styles.photo}
        />
        {glassChip ? (
          <View testID={`${testID}-chip`} style={styles.glassChip}>
            <RNText
              {...koreanTextProps}
              maxFontSizeMultiplier={1.5}
              style={[
                styles.glassChipText,
                {
                  fontSize: audience === 'elder' ? Math.max(18, Number(chipStyle.fontSize ?? 20)) : 13,
                  lineHeight: audience === 'elder' ? 24 : 18,
                },
              ]}>
              {keepAllChildren(glassChip)}
            </RNText>
          </View>
        ) : null}
      </View>
      {caption ? (
        <View style={styles.captionBox}>
          <Text role={audience === 'elder' ? 'bodyLg' : 'body'} testID={`${testID}-caption`}>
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
    borderRadius: 16,
    borderWidth: 1.5,
    borderBottomWidth: ds.tactile.buttonLip.child,
    borderColor: ds.color.paperEdge,
    borderBottomColor: ds.color.cardLip,
    padding: 10,
    paddingBottom: 14,
    gap: 8,
    boxShadow: ds.tactile.surfaceElevation.e3,
  },
  tilted: {
    transform: [{rotate: '-1.5deg'}],
  },
  flat: {
    transform: [{rotate: '0deg'}],
  },
  photoWrap: {
    position: 'relative',
    alignSelf: 'stretch',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: ds.color.paperSoft,
  },
  photo: {
    width: '100%',
    aspectRatio: 4 / 3,
  },
  glassChip: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    backgroundColor: ds.tactile.glassChipBg,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  glassChipText: {
    color: ds.color.onAction,
    fontWeight: '700',
  },
  captionBox: {
    paddingHorizontal: 4,
    paddingTop: 2,
  },
  thumbFrame: {
    width: 76,
    height: 76,
    backgroundColor: ds.color.card,
    borderRadius: 12,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    borderColor: ds.color.paperEdge,
    borderBottomColor: ds.color.cardLip,
    padding: 4,
    boxShadow: ds.tactile.surfaceElevation.e1,
    flexShrink: 0,
  },
  thumbImg: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
});
