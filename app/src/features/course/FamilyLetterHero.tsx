import React from 'react';
import {StyleSheet, useWindowDimensions, View} from 'react-native';
import {Button, Card, Text} from '../../ui/ds';
import {ds} from '../../ui/ds/roles';
import {Icon} from '../../ui/assets/icons';
import {copy} from '../../copy/copy';
import type {CachedCheer} from '../../lib/lastCheerCache';
import {ReadAloudNotice, ttsText, useReadAloudAction} from './ReadAloud';
import {kstYmd} from './stamps';

const l = copy.letter;

function isTodayKst(iso: string): boolean {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) {
    return false;
  }
  return kstYmd(new Date(ms)) === kstYmd();
}

// B안 Phase B1: 어르신 홈 최상단 '오늘의 가족 편지' 카드.
// - 최근 자녀 응원(로컬 캐시) / 미연결 안내 / 기본 따뜻한 인사를 한지 카드로 보여 준다.
// - 64dp '크게 듣기' 보조 버튼(ScreenReader 켜짐 시 readAloudAllowed 규칙으로 자동 숨김).
// - fontScale >= 1.5 또는 폭 <= 320dp 에서는 장식 아이콘을 숨기고 세로 스택으로 전환해 글자 꺾임을 막는다.
// - 인물 예시 사진 금지(추상 편지봉투 아이콘만 사용 — 토스 시니어 오인지 ② 차단).
// - 고정 height/maxHeight·numberOfLines·ellipsizeMode·하드코딩 색/글자 크기 0(ui/ds 컴포넌트만 사용).
export function FamilyLetterHero({cheer, preview}: {cheer: CachedCheer | null; preview: boolean}) {
  const {width, fontScale} = useWindowDimensions();
  const compact = fontScale >= 1.5 || width <= 320;
  const activeCheer = preview ? null : cheer;
  const spokenBody = activeCheer ? activeCheer.text : preview ? l.unlinked_body : l.default_body;
  const shownBody = activeCheer ? `“${activeCheer.text}”` : spokenBody;
  const chipLabel = activeCheer ? (isTodayKst(activeCheer.sentAt) || isTodayKst(activeCheer.savedAt) ? l.today_chip : l.saved_chip) : null;
  const read = useReadAloudAction(ttsText.letter(spokenBody), undefined, l.listen);

  return (
    <Card tone="outlined" testID="family-letter-hero">
      <View style={compact ? styles.headCol : styles.headRow} testID="family-letter-head">
        {compact ? null : (
          <View style={styles.badge} testID="family-letter-icon">
            <Icon name="icon-mail" size={24} color={ds.color.action} />
          </View>
        )}
        <View style={styles.titleRow}>
          <Text role="label" testID="family-letter-title">
            {l.title}
          </Text>
          {chipLabel ? (
            <View style={styles.chip} testID="family-letter-chip">
              <Text role="sub">{chipLabel}</Text>
            </View>
          ) : null}
        </View>
      </View>
      <Text role="bodyLg" testID="family-letter-body">
        {shownBody}
      </Text>
      {read.allowed ? (
        <View style={styles.listenWrap} testID="family-letter-listen-wrap">
          <Button
            kind="secondary"
            size="inline"
            icon="icon-speaker"
            label={read.label}
            loading={read.busy}
            onPress={read.onPress}
            testID="family-letter-listen"
          />
          <ReadAloudNotice notice={read.notice} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  headRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 6},
  headCol: {flexDirection: 'column', alignItems: 'flex-start', rowGap: 6},
  badge: {
    backgroundColor: ds.color.actionSoft,
    borderRadius: ds.radius.row,
    padding: 8,
  },
  titleRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4, flexShrink: 1},
  chip: {
    backgroundColor: ds.color.actionSoft,
    borderRadius: ds.radius.row,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  listenWrap: {gap: 8, marginTop: 4},
});
