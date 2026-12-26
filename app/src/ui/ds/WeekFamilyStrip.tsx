// v5.1 자녀 홈 주간 7일 가족 타임라인 스트립 (월~일 3색 도트, 스트릭·연속 압박 0%).
// - 초록(#14532D): 부모님 인사 도장 / 추억 놀이
// - 남청(#174A8B): 자녀 사진·목소리 편지
// - 테라코타(#9B3215): 부모님 음성 답장
// - ui/ 레이어 규칙 준수(copy·features·app import 0건).
import React, {useState} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {ds} from './roles';
import {Text} from './Text';

export type WeekFamilyDay = {
  key: string;
  dayLabel: string;
  isToday?: boolean;
  hasPlay: boolean;
  hasChildLetter: boolean;
  hasParentVoice: boolean;
  summary?: string;
};

export type WeekFamilyStripProps = {
  title: string;
  legendPlay: string;
  legendLetter: string;
  legendVoice: string;
  days: readonly WeekFamilyDay[];
  testID?: string;
};

export function WeekFamilyStrip({
  title,
  legendPlay,
  legendLetter,
  legendVoice,
  days,
  testID = 'week-family-strip',
}: WeekFamilyStripProps) {
  const defaultIdx = Math.max(0, days.findIndex(d => d.isToday));
  const [selectedKey, setSelectedKey] = useState<string>(days[defaultIdx]?.key ?? '');
  const selected = days.find(d => d.key === selectedKey) ?? days[defaultIdx] ?? null;

  return (
    <View testID={testID} style={styles.card}>
      <View style={styles.head}>
        <Text role="bodyLg">{title}</Text>
      </View>

      <View style={styles.daysRow}>
        {days.map(day => {
          const active = day.key === selected?.key;
          return (
            <Pressable
              key={day.key}
              testID={`${testID}-day-${day.key}`}
              accessibilityRole="button"
              accessibilityLabel={`${day.dayLabel}${day.summary ? `, ${day.summary}` : ''}`}
              accessibilityState={{selected: active}}
              onPress={() => setSelectedKey(day.key)}
              style={[styles.cell, active ? styles.cellActive : null, day.isToday ? styles.cellToday : null]}>
              <Text role="sub" tone={active ? 'default' : 'muted'}>
                {day.dayLabel}
              </Text>
              <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <View style={[styles.dot, day.hasPlay ? styles.dotPlay : styles.dotOff]} />
                <View style={[styles.dot, day.hasChildLetter ? styles.dotLetter : styles.dotOff]} />
                <View style={[styles.dot, day.hasParentVoice ? styles.dotVoice : styles.dotOff]} />
              </View>
            </Pressable>
          );
        })}
      </View>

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
        <View style={styles.legendItem}>
          <View style={[styles.dot, styles.dotVoice]} />
          <Text role="sub" tone="muted">
            {legendVoice}
          </Text>
        </View>
      </View>

      {selected?.summary ? (
        <View testID={`${testID}-summary`} style={styles.summaryBox}>
          <Text role="sub" tone="default">
            {selected.summary}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.card,
    borderRadius: 18,
    borderWidth: 1.5,
    borderBottomWidth: ds.tactile.buttonLip.child,
    borderColor: ds.color.paperEdge,
    borderBottomColor: ds.color.cardLip,
    padding: 14,
    gap: 10,
    boxShadow: ds.tactile.surfaceElevation.e1,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    backgroundColor: ds.color.doneInk,
  },
  dotLetter: {
    backgroundColor: ds.color.actionBlue,
  },
  dotVoice: {
    backgroundColor: ds.color.warmTerracotta,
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
  summaryBox: {
    backgroundColor: ds.color.noticeSoft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
});
