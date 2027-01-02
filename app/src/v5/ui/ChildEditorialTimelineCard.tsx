/**
 * @childStackOnly
 * 가화만사성 v5.0 자녀용 에디토리얼 가족 타임라인·앨범 카드 (ChildEditorialTimelineCard).
 * - ChildStack 전용 모듈! ParentStack에서 절대 import하지 않는다.
 * - Kinfolk / 한지 포토북 감성의 세로 에디토리얼 타임라인으로 부모님의
 *   오늘의 일력 찢기 · 단어 톡 음성 · 60초 목소리 엽서 · 가족 사진을 한눈에 재생·보관한다.
 * - 4대 디자인 원칙 준수: 0px 무거운 폼 박스, 사진 위 텍스트 오버레이 0건(캡션은 사진 하단 분리).
 */
import React from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {hybridTypography} from '../../theme/typography';
import {KoText} from '../components/KoText';
import {SENIOR_PALETTE} from './seniorAccessibilityTokens';

export const CHILD_EDITORIAL_TIMELINE_STACK_SCOPE = 'ChildStack' as const;

export type ChildTimelineMomentKind =
  | 'calendar_tear'
  | 'word_talk_voice'
  | 'voice_postcard_60s'
  | 'family_photo';

export interface ChildTimelineItem {
  readonly id: string;
  readonly kind: ChildTimelineMomentKind;
  readonly dateLabel: string;
  readonly timeLabel: string;
  readonly parentName: string;
  readonly title: string;
  readonly body?: string;
  readonly wordBadge?: string;
  readonly audioUri?: string;
  readonly durationSec?: number;
  readonly photoUri?: string;
  readonly photoCaption?: string;
  readonly archived?: boolean;
}

export interface ChildEditorialTimelineCardProps {
  readonly item: ChildTimelineItem;
  readonly isPlaying?: boolean;
  readonly playbackProgress?: number;
  readonly isLastInTimeline?: boolean;
  readonly onTogglePlay?: (item: ChildTimelineItem) => void;
  readonly onToggleArchive?: (item: ChildTimelineItem) => void;
  readonly onPressCard?: (item: ChildTimelineItem) => void;
  readonly style?: StyleProp<ViewStyle>;
  readonly testID?: string;
}

export interface TimelineKindVisualMeta {
  readonly kind: ChildTimelineMomentKind;
  readonly kicker: string;
  readonly pinColor: string;
  readonly supportsAudio: boolean;
}

export const TIMELINE_KIND_META: Record<ChildTimelineMomentKind, TimelineKindVisualMeta> = {
  calendar_tear: {
    kind: 'calendar_tear',
    kicker: '오늘의 일력 찢기',
    pinColor: SENIOR_PALETTE.camelliaPoint,
    supportsAudio: false,
  },
  word_talk_voice: {
    kind: 'word_talk_voice',
    kicker: '단어 톡 음성',
    pinColor: SENIOR_PALETTE.pineAccent,
    supportsAudio: true,
  },
  voice_postcard_60s: {
    kind: 'voice_postcard_60s',
    kicker: '60초 목소리 엽서',
    pinColor: SENIOR_PALETTE.camelliaDeepCta,
    supportsAudio: true,
  },
  family_photo: {
    kind: 'family_photo',
    kicker: '우리 가족 사진첩',
    pinColor: SENIOR_PALETTE.inkPrimary,
    supportsAudio: false,
  },
};

export interface EditorialTimelineSummary {
  readonly totalCount: number;
  readonly calendarCount: number;
  readonly wordVoiceCount: number;
  readonly postcardCount: number;
  readonly photoCount: number;
  readonly voiceTotalCount: number;
  readonly archivedCount: number;
}

/**
 * 초 단위 음성 길이를 '0:42' / '1:00' 형식으로 변환한다.
 */
export function formatTimelineDuration(seconds: number): string {
  const safeSec = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  return `${mins}:${secs < 10 ? `0${secs}` : String(secs)}`;
}

/**
 * 자녀 타임라인 항목 묶음의 요약 집계를 반환한다.
 */
export function buildEditorialTimelineSummary(
  items: readonly ChildTimelineItem[],
): EditorialTimelineSummary {
  let calendarCount = 0;
  let wordVoiceCount = 0;
  let postcardCount = 0;
  let photoCount = 0;
  let archivedCount = 0;

  for (const item of items) {
    if (item.archived) {
      archivedCount += 1;
    }
    switch (item.kind) {
      case 'calendar_tear':
        calendarCount += 1;
        break;
      case 'word_talk_voice':
        wordVoiceCount += 1;
        break;
      case 'voice_postcard_60s':
        postcardCount += 1;
        break;
      case 'family_photo':
        photoCount += 1;
        break;
    }
  }

  return {
    totalCount: items.length,
    calendarCount,
    wordVoiceCount,
    postcardCount,
    photoCount,
    voiceTotalCount: wordVoiceCount + postcardCount,
    archivedCount,
  };
}

export function ChildEditorialTimelineCard({
  item,
  isPlaying = false,
  playbackProgress = 0,
  isLastInTimeline = false,
  onTogglePlay,
  onToggleArchive,
  onPressCard,
  style,
  testID = 'child-editorial-timeline-card',
}: ChildEditorialTimelineCardProps) {
  const meta = TIMELINE_KIND_META[item.kind];
  const hasAudio = meta.supportsAudio && (Boolean(item.audioUri) || (item.durationSec ?? 0) > 0);
  const clampedProgress = Math.max(0, Math.min(1, Number.isFinite(playbackProgress) ? playbackProgress : 0));
  const durationLabel = formatTimelineDuration(item.durationSec ?? 0);

  return (
    <View testID={testID} style={[styles.rowContainer, style]}>
      {/* 세로 에디토리얼 타임라인 레일 */}
      <View
        style={styles.railColumn}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        <View style={[styles.railPin, {backgroundColor: meta.pinColor}]} />
        {!isLastInTimeline ? <View style={styles.railLine} /> : null}
      </View>

      {/* Kinfolk · 한지 포토북 감성 카드 (0px 박스 테두리, 톤 리프트 표면) */}
      <View style={styles.cardSurface}>
        <Pressable
          testID={`${testID}-body-press`}
          disabled={!onPressCard}
          onPress={() => onPressCard?.(item)}
          style={styles.cardContent}>
          <View style={styles.kickerRow}>
            <KoText style={[hybridTypography.sansSemiBold(), styles.kickerText]}>
              {meta.kicker}
            </KoText>
            <KoText style={[hybridTypography.sansRegular(), styles.dateMetaText]}>
              {`${item.dateLabel} · ${item.timeLabel}`}
            </KoText>
          </View>

          <KoText style={[hybridTypography.serifBold(), styles.titleText]}>
            {item.title}
          </KoText>

          <KoText style={[hybridTypography.sansMedium(), styles.authorText]}>
            {item.parentName}
          </KoText>

          {item.wordBadge ? (
            <View style={styles.wordChip}>
              <KoText style={[hybridTypography.sansSemiBold(), styles.wordChipText]}>
                {`오늘의 낱말 · ${item.wordBadge}`}
              </KoText>
            </View>
          ) : null}

          {item.body ? (
            <KoText style={[hybridTypography.serifRegular(), styles.quoteBodyText]}>
              {item.body}
            </KoText>
          ) : null}

          {/* 사진 위 텍스트 오버레이 0건 — 캡션은 사진 아래로 깔끔히 분리 */}
          {item.photoUri ? (
            <View style={styles.photoFrameBlock}>
              <Image
                testID={`${testID}-photo`}
                source={{uri: item.photoUri}}
                accessibilityLabel={item.photoCaption ?? `${item.parentName} 가족 사진`}
                resizeMode="cover"
                style={styles.photoImage}
              />
              {item.photoCaption ? (
                <KoText style={[hybridTypography.serifRegular(), styles.photoCaptionText]}>
                  {item.photoCaption}
                </KoText>
              ) : null}
            </View>
          ) : null}
        </Pressable>

        {/* 음성 재생 바 (단어 톡 음성 · 60초 목소리 엽서) */}
        {hasAudio ? (
          <View style={styles.audioDock}>
            <Pressable
              testID={`${testID}-play-button`}
              accessibilityRole="button"
              accessibilityLabel={
                isPlaying ? `${item.title} 음성 멈추기` : `${item.title} 음성 듣기`
              }
              onPress={() => onTogglePlay?.(item)}
              style={({pressed}) => [
                styles.playButton,
                {
                  backgroundColor: pressed
                    ? SENIOR_PALETTE.camelliaDeepInk
                    : SENIOR_PALETTE.camelliaDeepCta,
                },
              ]}>
              <KoText style={[hybridTypography.sansBold(), styles.playButtonText]}>
                {isPlaying ? '일시정지' : '목소리 듣기'}
              </KoText>
            </Pressable>

            <View style={styles.progressColumn}>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {width: `${Math.round(clampedProgress * 100)}%`},
                  ]}
                />
              </View>
              <KoText style={[hybridTypography.sansMedium(), styles.durationText]}>
                {durationLabel}
              </KoText>
            </View>
          </View>
        ) : null}

        {/* 하단 앨범 보관 액션 */}
        <View style={styles.footerRow}>
          <Pressable
            testID={`${testID}-archive-button`}
            accessibilityRole="button"
            accessibilityState={{selected: Boolean(item.archived)}}
            accessibilityLabel={item.archived ? '앨범 보관됨' : '가족 앨범에 보관하기'}
            onPress={() => onToggleArchive?.(item)}
            style={({pressed}) => [
              styles.archiveButton,
              item.archived && styles.archiveButtonSaved,
              pressed && styles.archiveButtonPressed,
            ]}>
            <KoText
              style={[
                hybridTypography.sansSemiBold(),
                styles.archiveButtonText,
                item.archived && styles.archiveButtonTextSaved,
              ]}>
              {item.archived ? '앨범에 보관됨' : '앨범에 보관'}
            </KoText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rowContainer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 14,
  },
  railColumn: {
    width: 16,
    alignItems: 'center',
    paddingTop: 18,
  },
  railPin: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  railLine: {
    width: 2,
    flex: 1,
    marginTop: 8,
    backgroundColor: SENIOR_PALETTE.hanjiDivider,
    borderRadius: 999,
  },
  cardSurface: {
    flex: 1,
    backgroundColor: SENIOR_PALETTE.hanjiCard,
    borderRadius: 18,
    padding: 20,
    gap: 14,
    marginBottom: 16,
  },
  cardContent: {
    gap: 8,
  },
  kickerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  kickerText: {
    fontSize: 13,
    lineHeight: 18,
    color: SENIOR_PALETTE.camelliaDeepInk,
    letterSpacing: 0.4,
  },
  dateMetaText: {
    fontSize: 13,
    lineHeight: 18,
    color: SENIOR_PALETTE.inkSecondary,
  },
  titleText: {
    fontSize: 21,
    lineHeight: 30,
    color: SENIOR_PALETTE.inkPrimary,
  },
  authorText: {
    fontSize: 14,
    lineHeight: 20,
    color: SENIOR_PALETTE.pineAccent,
  },
  wordChip: {
    alignSelf: 'flex-start',
    backgroundColor: SENIOR_PALETTE.hanjiSurface,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  wordChipText: {
    fontSize: 14,
    lineHeight: 20,
    color: SENIOR_PALETTE.inkPrimary,
  },
  quoteBodyText: {
    fontSize: 16,
    lineHeight: 25,
    color: SENIOR_PALETTE.inkPrimary,
    marginTop: 2,
  },
  photoFrameBlock: {
    marginTop: 6,
    gap: 8,
  },
  photoImage: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 14,
    backgroundColor: SENIOR_PALETTE.hanjiSurface,
  },
  photoCaptionText: {
    fontSize: 14,
    lineHeight: 22,
    color: SENIOR_PALETTE.inkSecondary,
  },
  audioDock: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SENIOR_PALETTE.warmHighlight,
    borderRadius: 14,
    padding: 12,
    gap: 12,
  },
  playButton: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 999,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playButtonText: {
    fontSize: 15,
    lineHeight: 20,
    color: SENIOR_PALETTE.onDarkText,
  },
  progressColumn: {
    flex: 1,
    gap: 6,
  },
  progressTrack: {
    width: '100%',
    height: 4,
    borderRadius: 999,
    backgroundColor: SENIOR_PALETTE.hanjiDivider,
    overflow: 'hidden',
  },
  progressFill: {
    height: 4,
    borderRadius: 999,
    backgroundColor: SENIOR_PALETTE.camelliaPoint,
  },
  durationText: {
    fontSize: 13,
    lineHeight: 18,
    color: SENIOR_PALETTE.inkSecondary,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingTop: 4,
  },
  archiveButton: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 999,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: SENIOR_PALETTE.hanjiSurface,
  },
  archiveButtonSaved: {
    backgroundColor: SENIOR_PALETTE.pineAccent,
  },
  archiveButtonPressed: {
    opacity: 0.88,
  },
  archiveButtonText: {
    fontSize: 14,
    lineHeight: 20,
    color: SENIOR_PALETTE.inkPrimary,
  },
  archiveButtonTextSaved: {
    color: SENIOR_PALETTE.onDarkText,
  },
});
