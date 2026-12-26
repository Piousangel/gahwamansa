// B-4 어르신 3분 놀이 ②: 옛 속담·노래 이어 말하기 (30일치 정품 JSON proverbSongCompletions + 결정론적 셔플).
// - 채점·오답·점수 0%: 어떤 보기를 골라도 따뜻한 반응 문구 + 햅틱 피드백 제공.
// - ParentStack 전용: 결제·광고·유료 참조 0% (layerBaseline BFS 준수).
// - DS v4 + v5.1 규칙 준수: ui/ds 만 사용(하드코딩 hex/fontSize/height 0, radiusAlias 0).
import React, {useCallback, useMemo, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {copy} from '../../copy/copy';
import {getTodayGahwaRounds, shuffleProverbChoicesForDay} from '../../shared/gahwaContentPack';
import {hapticConfirm} from '../../ui/haptic';
import {Button, Card, Choice, DsScreen, Text} from '../../ui/ds';
import {ds} from '../../ui/ds/roles';
import {Icon} from '../../ui/assets/icons';
import {ReadAloudNotice, useReadAloudAction} from './ReadAloud';
import {kstYmd} from './stamps';

const c = copy.course;

export function ProverbStep({navigation}: {navigation: {popTo(route: 'CourseHome'): void}}) {
  const today = kstYmd();
  const {proverbSong} = useMemo(() => getTodayGahwaRounds(today), [today]);
  const choices = useMemo(() => shuffleProverbChoicesForDay(proverbSong, today), [proverbSong, today]);
  const [pickedId, setPickedId] = useState<string | null>(null);

  const picked = useMemo(() => choices.find(x => x.choiceId === pickedId) ?? null, [choices, pickedId]);
  const reactionText = picked ? (picked.isClassic ? proverbSong.classicReaction : proverbSong.playfulReaction) : null;
  const spoken = `${proverbSong.promptLine}. ${proverbSong.hint}. ${choices.map(x => x.label).join(', ')}`;
  const read = useReadAloudAction(spoken, undefined, c.proverb_listen);

  const toHome = useCallback(() => navigation.popTo('CourseHome'), [navigation]);

  const onSelect = (key: string) => {
    setPickedId(key);
    hapticConfirm();
  };

  return (
    <DsScreen
      variant="step"
      back={{to: c.to_home, onPress: toHome}}
      dock={{
        primary: {
          label: c.proverb_done_next,
          testID: 'proverb-done',
          onPress: toHome,
        },
      }}>
      <View style={styles.body} testID="proverb-step">
        <Text role="heading" testID="proverb-title">
          {c.proverb_card_title}
        </Text>

        <Card tone="outlined" testID="proverb-prompt-card">
          <Text role="title" testID="proverb-prompt-line">
            {proverbSong.promptLine}
          </Text>
          <Text role="body" tone="muted">
            {proverbSong.hint}
          </Text>
          {read.allowed ? (
            <View style={styles.listenRow}>
              <Button
                kind="secondary"
                size="inline"
                icon="icon-speaker"
                label={read.label}
                loading={read.busy}
                onPress={read.onPress}
                testID="proverb-listen"
              />
              <ReadAloudNotice notice={read.notice} />
            </View>
          ) : null}
        </Card>

        <Choice
          testID="proverb-choices"
          mode="radio"
          look="answer"
          minItemHeight={72}
          items={choices.map(ch => ({key: ch.choiceId, label: ch.label}))}
          value={pickedId ?? undefined}
          selectedLabel={copy.question.chosen}
          onSelect={onSelect}
        />

        {reactionText ? (
          <View testID="proverb-reaction" style={styles.reactionBox} accessibilityLiveRegion="polite">
            <Icon name="icon-check" size={24} color={ds.color.doneInk} />
            <View style={styles.reactionText}>
              <Text role="bodyLg" tone="done">
                {reactionText}
              </Text>
            </View>
          </View>
        ) : null}
      </View>
    </DsScreen>
  );
}

const styles = StyleSheet.create({
  body: {
    alignSelf: 'stretch',
    gap: 16,
  },
  listenRow: {
    gap: 8,
    marginTop: 6,
  },
  reactionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ds.color.doneSoft,
    borderRadius: ds.radius.row,
    borderWidth: 2,
    borderColor: ds.color.doneInk,
    padding: 16,
  },
  reactionText: {
    flex: 1,
    minWidth: 0,
  },
});
