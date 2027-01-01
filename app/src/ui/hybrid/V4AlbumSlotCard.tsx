import React from 'react';
import {
  Image,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import {PhotoBook} from '../../components/icons/HybridEditorialIcons';
import {GHDS_COLORS} from '../../design-system';
import {hybridFontStyle} from '../../theme/typography';
import {keepAllChildren, koreanTextProps} from '../koreanText';

export interface V4AlbumSlotCardProps {
  readonly pageNumber: number;
  readonly isCurated: boolean;
  readonly statusLabel: string;
  readonly title: string;
  readonly photo?: ImageSourcePropType;
  readonly photoAlt?: string;
  readonly testID?: string;
}

/**
 * 가화만사성 v4.1 — FamilyAlbum / Apple Photos 급 비주얼 사진 썸네일 앨범 카드 (P0-5).
 * - 기존 2014 관공서 텍스트 대시보드 카드(`1쪽 · 표지 / 수록됨`)를 실제 가족 사진 썸네일 + 우상단 컴팩트 쪽수 배지 + 하단 1줄 제목으로 전면 교체.
 */
export function V4AlbumSlotCard({
  pageNumber,
  isCurated,
  statusLabel,
  title,
  photo,
  photoAlt,
  testID,
}: V4AlbumSlotCardProps) {
  return (
    <View testID={testID} style={styles.card}>
      <View style={styles.mediaWrap}>
        {isCurated && photo ? (
          <>
            <Image
              testID={`seasonal-calendar-slot-${pageNumber}-photo`}
              source={photo}
              resizeMode="cover"
              accessible
              accessibilityRole="image"
              accessibilityLabel={photoAlt ?? title}
              style={styles.photoImg}
            />
            <View pointerEvents="none" accessible={false} style={styles.photoInnerRim} />
          </>
        ) : (
          <View style={styles.restVisual} accessible={false}>
            <PhotoBook size={20} color="#786652" weight="duotone" />
            <Text
              {...koreanTextProps}
              maxFontSizeMultiplier={1.3}
              style={styles.restLabel}>
              {keepAllChildren('한지 여백')}
            </Text>
          </View>
        )}

        <View style={styles.pageBadge} accessible={false}>
          <Text
            {...koreanTextProps}
            maxFontSizeMultiplier={1.3}
            style={styles.pageBadgeText}>
            {`${pageNumber}쪽`}
          </Text>
        </View>
      </View>

      <View style={styles.captionWrap}>
        <Text
          {...koreanTextProps}
          numberOfLines={1}
          maxFontSizeMultiplier={1.4}
          style={styles.titleText}>
          {keepAllChildren(title)}
        </Text>
        <Text
          {...koreanTextProps}
          testID={`seasonal-calendar-slot-${pageNumber}-status`}
          maxFontSizeMultiplier={1.4}
          style={[styles.statusText, isCurated ? styles.statusCurated : styles.statusRest]}>
          {keepAllChildren(statusLabel)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexGrow: 1,
    flexBasis: '46%',
    minWidth: 136,
    backgroundColor: '#FCF9F3',
    borderRadius: 14,
    borderCurve: 'continuous' as const,
    borderWidth: 1,
    borderColor: '#E6DDD0',
    padding: 8,
    gap: 8,
    elevation: 0,
  },
  mediaWrap: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 10,
    borderCurve: 'continuous' as const,
    overflow: 'hidden',
    backgroundColor: '#EFE7DC',
    position: 'relative',
  },
  photoImg: {
    width: '100%',
    height: '100%',
  },
  photoInnerRim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(29, 24, 20, 0.08)',
  },
  restVisual: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#EFE7DC',
  },
  restLabel: {
    fontSize: 11.5,
    lineHeight: 15,
    color: '#695D53',
    ...hybridFontStyle('sansMedium'),
  },
  pageBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 99,
    backgroundColor: 'rgba(29, 24, 20, 0.72)',
  },
  pageBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    color: '#FCF9F3',
    fontVariant: ['tabular-nums'],
    ...hybridFontStyle('sansSemiBold'),
  },
  captionWrap: {
    gap: 2,
    paddingHorizontal: 2,
  },
  titleText: {
    fontSize: 13.5,
    lineHeight: 18,
    letterSpacing: -0.2,
    color: GHDS_COLORS.hanji.textPrimary,
    ...hybridFontStyle('sansSemiBold'),
  },
  statusText: {
    fontSize: 11.5,
    lineHeight: 16,
    letterSpacing: -0.1,
    ...hybridFontStyle('sansMedium'),
  },
  statusCurated: {
    color: GHDS_COLORS.hanji.textAccent,
  },
  statusRest: {
    color: GHDS_COLORS.hanji.textMuted,
  },
});
