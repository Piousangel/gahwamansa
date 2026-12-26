// B-4 + v7 어르신 3분 놀이 ②: 옛 속담·노래 이어 말하기 (30일치 정품 JSON proverbSongCompletions + 결정론적 셔플).
// - 채점·오답·점수 0%: 어떤 보기를 골라도 따뜻한 반응 문구 + 햅틱 피드백 제공.
// - 360×780 100%에서 속담 카드 + 풀폭 크게 읽어 주기 + 2보기 전체가 첫 화면에 동시 안착.
// - ParentStack 전용: 결제·광고·유료 참조 0% (layerBaseline BFS 준수).
import React, {useCallback, useMemo, useState} from 'react';
import {StyleSheet, useWindowDimensions, View} from 'react-native';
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
  const {fontScale} = useWindowDimensions();
  const large = fontScale >= 1.5;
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
          kind: pickedId ? 'primary' : 'secondary',
          label: c.proverb_done_next,
          testID: 'proverb-done',
          onPress: toHome,
        },
      }}>
      <View style={styles.body} testID="proverb-step">
        <Text role="heading" testID="proverb-title">
          {c.proverb_card_title}
        </Text>

        <Card tone="paper" testID="proverb-prompt-card">
          <View style={styles.cardInner}>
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
                  size="dock"
                  icon="icon-speaker"
                  label={read.label}
                  loading={read.busy}
                  onPress={read.onPress}
                  testID="proverb-listen"
                />
                <ReadAloudNotice notice={read.notice} />
              </View>
            ) : null}
          </View>
        </Card>

        <Choice
          testID="proverb-choices"
          mode="radio"
          look="answer"
          minItemHeight={68}
          tagBelow={large}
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
    gap: 12,
  },
  cardInner: {
    alignSelf: 'stretch',
    gap: 10,
  },
  listenRow: {
    alignSelf: 'stretch',
    gap: 8,
    marginTop: 2,
  },
  reactionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ds.color.doneSoft,
    borderRadius: ds.radius.row + 10,
    borderWidth: 1,
    borderColor: ds.color.paperEdge,
    padding: 14,
  },
  reactionText: {
    flex: 1,
    minWidth: 0,
  },
});
