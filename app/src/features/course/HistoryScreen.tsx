import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Pressable, StyleSheet, useWindowDimensions, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {ParentParams} from '../../app/ParentStack';
import {useSession} from '../../app/session';
import {Card, DsScreen, Heading, PolaroidPhotoCard, Text} from '../../ui/ds';
import {ds} from '../../ui/ds/roles';
import {useKeyedFold} from '../../ui/useKeyedFold';
import {keepTail} from '../../lib/keepTail';
import {Icon} from '../../ui/assets/icons';
import {resolveBundledPhotoSource} from '../../ui/assets/bundledPhotos';
import {useReduceMotion} from '../../ui/motion';
import {appCopy, copy, type Message} from '../../copy/copy';
import {pairShort} from '../../lib/childFormat';
import {HISTORY_MAX_DAYS, type HistoryDay} from '../../api/contract/history';
import {historyDateLabel} from './stamps';
import {errorMessage} from './useFinishStep';
import {useBusyLatch} from '../../ui/useBusyLatch';

const h = copy.history;
const UNIT_GAP = ds.space.group;

// 가로 카드의 글 칸 폭 = 창 폭 − (화면 여백 24×2 + 카드 안쪽 12×2 + 사진 96+8 + 화살표 24 + 사이 14×2 = 228)
const CARD_ROW_FIXED = 228;
/** N60: 글 칸에 날짜 앞부분 "12월 18일"(약 4.5글자 폭, 22pt 굵게)이 한 줄로 안 들어가면 세로 카드(사진·화살표 줄 아래 글 온 폭). */
export const stackDayCard = (width: number, fontScale: number) => width - CARD_ROW_FIXED < 4.5 * 22 * Math.min(fontScale, 2);

// "봄과 가을 중 고른 답"(11-7 #17c). 조사 와/과는 앞 선택지 받침으로
export const historyQuestion = (day: HistoryDay) => h.question.split('{두 선택지}').join(pairShort(day.question.option_a, day.question.option_b));

// P15 지난 날 목록(v5.1 3D 촉각 승격): DsScreen + BackLink + 3D 폴라로이드 E2 라운드 카드.
// ParentStack 전용(결제·광고 0%).
export function HistoryScreen({navigation}: NativeStackScreenProps<ParentParams, 'History'>) {
  const {api} = useSession();
  const [days, setDays] = useState<HistoryDay[] | null>(null);
  const [error, setError] = useState<Message | null>(null);
  const {busy: loading, begin: beginLoad, end: endLoad} = useBusyLatch();
  const alive = useRef(true);
  const seq = useRef(0);
  useEffect(
    () => () => {
      alive.current = false;
      seq.current += 1;
    },
    [],
  );
  const load = useCallback(async () => {
    if (!beginLoad()) {
      return;
    }
    const mine = ++seq.current;
    setError(null);
    try {
      const r = await api.parentHistory(HISTORY_MAX_DAYS);
      if (alive.current && mine === seq.current) {
        setDays(r.days);
      }
    } catch (e) {
      if (alive.current && mine === seq.current) {
        setError(errorMessage(e));
      }
    } finally {
      if (alive.current && mine === seq.current) {
        endLoad();
      }
    }
  }, [api, beginLoad, endLoad]);
  useEffect(() => {
    load();
  }, [load]);
  const toHome = () => navigation.popTo('CourseHome');
  const win = useWindowDimensions();
  const stack = stackDayCard(win.width, win.fontScale);
  const list = !error && days && days.length ? days : null;
  const {fold, onUnit} = useKeyedFold(list ? ['sub', ...list.map(d => d.session_date)] : [], 2, !!error);

  return (
    <DsScreen
      variant="step"
      back={{to: copy.course.to_home, onPress: toHome}}
      header={<Heading level={1}>{h.title}</Heading>}
      dock={error ? {primary: {label: error.button, loading, onPress: load}} : undefined}
      onViewport={fold.onViewport}>
      {error ? (
        <View accessibilityLiveRegion="polite" style={styles.gap}>
          <Heading level={2}>{error.title}</Heading>
          <Text role="body">{error.body}</Text>
        </View>
      ) : days === null ? (
        <Text role="bodyLg">{appCopy.loading}</Text>
      ) : days.length === 0 ? (
        <Text role="bodyLg">{h.empty}</Text>
      ) : (
        <View testID="history-fold" onLayout={fold.onBlock}>
          <View testID="history-unit-sub" onLayout={onUnit('sub')} style={fold.gapStyle(0)}>
            <Text role="sub" tone="muted">
              {h.sub}
            </Text>
          </View>
          {days.map((d, i) => (
            <View
              key={d.session_date}
              testID={`history-unit-${d.session_date}`}
              onLayout={onUnit(d.session_date)}
              style={[styles.unitGap, fold.gapStyle(i + 1)]}>
              <DayCard day={d} stack={stack} onPress={() => navigation.navigate('HistoryDay', {day: d})} />
            </View>
          ))}
          {days.length <= 2 ? (
            <View style={styles.unitGap} testID="history-few-days-notice">
              <Card tone="notice">
                <Text role="body" tone="muted">
                  {h.few_days_notice}
                </Text>
              </Card>
            </View>
          ) : null}
        </View>
      )}
    </DsScreen>
  );
}

// 하루 카드(v5.1 3D 폴라로이드 E2 라운드 카드): 사진 + 날짜, 고른 답(있을 때만), 낱말(중복 단어면 통합).
function DayCard({day, onPress, stack}: {day: HistoryDay; onPress: () => void; stack: boolean}) {
  const reduceMotion = useReduceMotion();
  const date = historyDateLabel(day.session_date);
  const thumb = <DayThumb day={day} />;
  const chevron = <Icon name="icon-chevron-right" size={24} color={ds.color.action} />;
  const sameWord =
    !!day.choice_label &&
    day.choice_label.trim() === day.photo.keyword.trim();

  const text = (
    <View style={stack ? styles.cardTextStack : styles.cardText}>
      <Text role="heading">{date}</Text>
      {day.choice_label ? (
        <Pair label={sameWord ? `${h.chosen} · ${h.word}` : h.chosen} value={day.choice_label} />
      ) : null}
      {sameWord ? null : <Pair label={h.word} value={day.photo.keyword} />}
    </View>
  );
  return (
    <Pressable
      testID={`history-item-${day.session_date}`}
      accessibilityRole="button"
      accessibilityLabel={(day.choice_label ? h.date_a11y.split('{답}').join(day.choice_label) : h.date_a11y_no_choice)
        .split('{날짜}')
        .join(date)
        .split('{낱말}')
        .join(day.photo.keyword)}
      onPress={onPress}
      style={({pressed}) => [
        styles.card,
        stack ? styles.cardStack : null,
        pressed ? [styles.pressed, !reduceMotion ? styles.pressedSink : null] : null,
      ]}>
      {stack ? (
        <>
          <View testID={`history-card-head-${day.session_date}`} style={styles.cardHead}>
            {thumb}
            {chevron}
          </View>
          {text}
        </>
      ) : (
        <>
          {thumb}
          {text}
          {chevron}
        </>
      )}
    </Pressable>
  );
}

function DayThumb({day}: {day: HistoryDay}) {
  const src = resolveBundledPhotoSource(day.photo.image_url, Math.max(0, day.day_index - 1), `${day.photo.caption} ${day.choice_label ?? ''}`);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {!src ? (
        <View style={styles.pendingBox}>
          <Icon name="icon-photo" size={28} color={ds.color.inkSub} />
        </View>
      ) : (
        <PolaroidPhotoCard source={src} alt={day.photo.caption} compactThumb thumbSize="elder" testID={`history-thumb-${day.session_date}`} />
      )}
    </View>
  );
}

// 이름표 + 값(두 줄). 읽기는 "이름표, 값" 한 덩어리. 이름표 끝 두 낱말은 같은 줄.
export function Pair({label, value, big}: {label: string; value: string; big?: boolean}) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={styles.pair}>
      <Text role="sub" tone="muted">
        {keepTail(label)}
      </Text>
      <Text role={big ? 'title' : 'heading'}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: {gap: 8},
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: ds.color.card,
    borderRadius: ds.radius.row + 12,
    borderWidth: 1.5,
    borderBottomWidth: ds.tactile.buttonLip.child,
    borderColor: ds.color.paperEdge,
    borderBottomColor: ds.color.cardLip,
    padding: 16,
    boxShadow: ds.tactile.surfaceElevation.e2,
  },
  pressed: {
    backgroundColor: ds.color.actionSoft,
    borderBottomWidth: 2,
  },
  pressedSink: {
    transform: [{translateY: 2}],
  },
  pendingBox: {
    width: 96,
    height: 92,
    backgroundColor: ds.color.paperSoft,
    borderRadius: ds.radius.row + 8,
    borderWidth: 1.5,
    borderColor: ds.color.paperEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: {flex: 1, minWidth: 0, gap: 6},
  cardStack: {flexDirection: 'column', alignItems: 'stretch'},
  cardHead: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  cardTextStack: {gap: 6},
  unitGap: {paddingTop: UNIT_GAP},
  pair: {gap: 2},
});
