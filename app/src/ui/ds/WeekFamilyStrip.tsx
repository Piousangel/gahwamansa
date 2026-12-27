// v5.1 + v7 자녀 홈 주간 7일 가족 타임라인 스트립 (월~일 3색 실데이터 도트 + 날짜 탭 인라인 상세 드로어, 스트릭·압박 0%).
// - 초록(#14532D): 부모님 인사 도장 / 추억 놀이
// - 남청(#174A8B): 자녀 사진·목소리 편지
// - 테라코타(#9B3215): 부모님 음성 답장
// - ui/ 레이어 규칙 준수(copy·features·app import 0건).
import React, {useState} from 'react';
import {Pressable, StyleSheet, useWindowDimensions, View, type ImageSourcePropType} from 'react-native';
import {Icon} from '../assets/icons';
import {hapticKeyTap} from '../haptic';
import {PolaroidPhotoCard} from './PolaroidPhotoCard';
import {ds} from './roles';
import {Text} from './Text';

export type WeekFamilyDay = {
  key: string;
  dayLabel: string;
  dateShort?: string;
  isToday?: boolean;
  hasPlay: boolean;
  hasChildLetter: boolean;
  hasParentVoice: boolean;
  stampBadge?: string | null;
  choiceLabel?: string | null;
  promptShort?: string | null;
  careHint?: string | null;
  voiceDurationLabel?: string | null;
  hasVoicePlayable?: boolean;
  photoSource?: ImageSourcePropType | null;
  summary?: string;
};

export type WeekFamilyStripProps = {
  title: string;
  legendPlay: string;
  legendLetter: string;
  legendVoice: string;
  /** Phase 4 H1: voicePhotoLetters 꺼짐(출시 빌드)에서는 음성 답장 도트·범례를 숨긴다(기본 표시) */
  showVoiceLegend?: boolean;
  voicePlayLabel?: string;
  emptyBody?: string;
  emptyCtaLabel?: string;
  onPlayVoiceForDay?: (dayKey: string) => void;
  onSendLetterForDay?: (dayKey: string) => void;
  days: readonly WeekFamilyDay[];
  testID?: string;
};

export function WeekFamilyStrip({
  title,
  legendPlay,
  legendLetter,
  legendVoice,
  showVoiceLegend = true,
  voicePlayLabel,
  emptyBody,
  emptyCtaLabel,
  onPlayVoiceForDay,
  onSendLetterForDay,
  days,
  testID = 'week-family-strip',
}: WeekFamilyStripProps) {
  const {width, fontScale} = useWindowDimensions();
  const largeFont = fontScale >= 1.5;
  const twoRowGrid = largeFont || width <= 340;
  const defaultIdx = Math.max(0, days.findIndex(d => d.isToday));
  const [selectedKey, setSelectedKey] = useState<string>(days[defaultIdx]?.key ?? '');
  const selected = days.find(d => d.key === selectedKey) ?? days[defaultIdx] ?? null;

  const hasRecord = !!selected && (selected.hasPlay || selected.hasChildLetter || selected.hasParentVoice);

  const renderCell = (day: WeekFamilyDay) => {
    const active = day.key === selected?.key;
    return (
      <Pressable
        key={day.key}
        testID={`${testID}-day-${day.key}`}
        accessibilityRole="button"
        accessibilityLabel={`${day.dateShort ?? `${day.dayLabel}요일`}${day.summary ? `, ${day.summary}` : ''}`}
        accessibilityState={{selected: active}}
        onPress={() => {
          hapticKeyTap();
          setSelectedKey(day.key);
        }}
        style={[
          styles.cell,
          twoRowGrid ? styles.cellLarge : null,
          active ? styles.cellActive : null,
          day.isToday ? styles.cellToday : null,
        ]}>
        <Text role="sub" tone={active ? 'default' : 'muted'}>
          {day.dayLabel}
        </Text>
        <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.dot, day.hasPlay ? styles.dotPlay : styles.dotOff]} />
          <View style={[styles.dot, day.hasChildLetter ? styles.dotLetter : styles.dotOff]} />
          {showVoiceLegend ? (
            <View
              testID={`${testID}-day-${day.key}-voice-dot`}
              style={[styles.dot, day.hasParentVoice ? styles.dotVoice : styles.dotOff]}
            />
          ) : null}
        </View>
      </Pressable>
    );
  };

  return (
    <View testID={testID} style={styles.card}>
      <View style={styles.head}>
        <Text role="bodyLg">{title}</Text>
      </View>

      {twoRowGrid ? (
        <View style={styles.daysGridLarge} testID={`${testID}-grid-2row`}>
          <View style={styles.daysRow}>{days.slice(0, 4).map(renderCell)}</View>
          <View style={styles.daysRow}>{days.slice(4).map(renderCell)}</View>
        </View>
      ) : (
        <View style={styles.daysRow}>{days.map(renderCell)}</View>
      )}

      <View style={styles.legendRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.legendItem}>
          <View style={[styles.dot, styles.dotPlay]} />
          <Text role="sub" tone="muted">
            {legendPlay}
          </Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, styles.dotLetter]} />
          <Text role="sub" tone="muted">
            {legendLetter}
          </Text>
        </View>
        {showVoiceLegend ? (
          <View style={styles.legendItem} testID={`${testID}-legend-voice`}>
            <View style={[styles.dot, styles.dotVoice]} />
            <Text role="sub" tone="muted">
              {legendVoice}
            </Text>
          </View>
        ) : null}
      </View>

      {selected ? (
        <View
          testID={`${testID}-detail`}
          style={styles.detailDrawer}
          accessibilityLiveRegion="polite">
          <View style={styles.detailHead}>
            <Text role="body" testID={`${testID}-detail-date`}>
              {selected.dateShort ?? `${selected.dayLabel}요일`}
            </Text>
            {selected.stampBadge ? (
              <View style={styles.stampBadge} testID={`${testID}-detail-stamp`}>
                <Text role="sub" tone="done">
                  {selected.stampBadge}
                </Text>
              </View>
            ) : null}
          </View>

          {hasRecord ? (
            <>
              <View style={styles.detailBody}>
                {selected.photoSource && !largeFont ? (
                  <PolaroidPhotoCard
                    source={selected.photoSource}
                    alt={selected.choiceLabel ?? selected.dayLabel}
                    compactThumb
                    embedded
                    thumbSize="mini"
                    testID={`${testID}-detail-thumb`}
                  />
                ) : null}
                <View style={styles.detailCopy}>
                  {selected.choiceLabel ? (
                    <Text role="bodyLg" testID={`${testID}-detail-choice`}>
                      {`「${selected.choiceLabel}」`}
                    </Text>
                  ) : null}
                  {selected.careHint ? (
                    <Text role="sub" tone="muted">
                      {selected.careHint}
                    </Text>
                  ) : selected.summary ? (
                    <Text role="sub" tone="default" testID={`${testID}-summary`}>
                      {selected.summary}
                    </Text>
                  ) : null}
                </View>
              </View>
              {selected.hasParentVoice && selected.voiceDurationLabel ? (
                <View style={styles.voiceRow} testID={`${testID}-detail-voice`}>
                  <View style={styles.voiceMeta}>
                    <Icon name="icon-speaker" size={16} color={ds.color.action} />
                    <Text role="sub" tone="default">
                      {selected.voiceDurationLabel}
                    </Text>
                  </View>
                  {selected.hasVoicePlayable && onPlayVoiceForDay && voicePlayLabel ? (
                    <Pressable
                      testID={`${testID}-detail-voice-play`}
                      accessibilityRole="button"
                      accessibilityLabel={`${voicePlayLabel}, ${selected.voiceDurationLabel}`}
                      onPress={() => onPlayVoiceForDay(selected.key)}
                      style={styles.inlineActionBtn}>
                      <Text role="sub" tone="done" style={styles.btnLabel}>
                        {voicePlayLabel}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </>
          ) : (
            <View style={styles.emptyBox} testID={`${testID}-detail-empty`}>
              <Text role="sub" tone="muted" testID={`${testID}-summary`}>
                {emptyBody ?? selected.summary ?? ''}
              </Text>
              {onSendLetterForDay && emptyCtaLabel ? (
                <Pressable
                  testID={`${testID}-detail-send-letter`}
                  accessibilityRole="button"
                  accessibilityLabel={emptyCtaLabel}
                  onPress={() => onSendLetterForDay(selected.key)}
                  style={styles.inlineActionBtn}>
                  <Icon name="icon-mail" size={16} color={ds.color.done} />
                  <Text role="sub" tone="default" style={styles.btnLabel}>
                    {emptyCtaLabel}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: ds.color.paperEdge,
    padding: 16,
    gap: 10,
    boxShadow: '0px 3px 12px rgba(45, 34, 24, 0.07)',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  daysGridLarge: {
    gap: 6,
  },
  daysRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  cell: {
    flex: 1,
    minHeight: 54,
    borderRadius: 12,
    backgroundColor: ds.color.paperSoft,
    borderWidth: 1,
    borderColor: ds.color.paperEdge,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    gap: 6,
  },
  cellLarge: {
    minHeight: 58,
  },
  cellToday: {
    borderColor: ds.color.line,
  },
  cellActive: {
    backgroundColor: ds.color.actionSoft,
    borderWidth: 2,
    borderColor: ds.color.action,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  dotPlay: {
    backgroundColor: ds.color.done,
  },
  dotLetter: {
    backgroundColor: ds.color.action,
  },
  dotVoice: {
    backgroundColor: ds.color.line,
  },
  dotOff: {
    backgroundColor: ds.color.paperEdge,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  detailDrawer: {
    backgroundColor: ds.color.noticeSoft,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ds.color.paperEdge,
    padding: 12,
    gap: 8,
  },
  detailHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  stampBadge: {
    backgroundColor: ds.color.doneSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  detailBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  detailCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  voiceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 4,
    borderTopWidth: 1,
    borderColor: ds.color.lineGhost,
  },
  voiceMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  emptyBox: {
    gap: 8,
  },
  inlineActionBtn: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: ds.color.card,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: ds.color.line,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  btnLabel: {
    flexShrink: 1,
  },
});
