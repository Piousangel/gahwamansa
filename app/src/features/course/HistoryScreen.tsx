import React, {useCallback, useEffect, useState} from 'react';
import {Image, LayoutChangeEvent, Pressable, StyleSheet, useWindowDimensions, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {ParentParams} from '../../app/ParentStack';
import {BackBar} from '../../app/BackBar';
import {useSession} from '../../app/session';
import {Screen, useMoreBandInset} from '../../ui/Screen';
import {MoreBand, MORE_BAND_H} from '../../ui/ds';
import {useFoldGap} from '../../ui/ds/useFoldGap';
import {keepTail} from '../../lib/keepTail';
import {Text20} from '../../ui/Text20';
import {BigButton} from '../../ui/BigButton';
import {Icon} from '../../ui/assets/icons';
import {color, layout, radius, shadow} from '../../ui/tokens';
import {appCopy, copy, type Message} from '../../copy/copy';
import {pairShort} from '../../lib/childFormat';
import {HISTORY_MAX_DAYS, type HistoryDay} from '../../api/contract/history';
import {historyDateLabel} from './stamps';
import {errorMessage} from './useFinishStep';

const h = copy.history;
const UNIT_GAP = layout.bodyPadding.gap; // 예전 본문 간격(16)을 단위 위 안쪽 여백으로(높이에 들어가 쌓기 계산이 맞다)

// 가로 카드의 글 칸 폭 = 창 폭 − (화면 여백 24×2 + 카드 안쪽 12×2 + 사진 96+8 + 화살표 24 + 사이 14×2 = 228)
const CARD_ROW_FIXED = 228;
/** N60: 글 칸에 날짜 앞부분 "12월 18일"(약 4.5글자 폭, 22pt 굵게)이 한 줄로 안 들어가면 세로 카드(사진·화살표 줄 아래 글 온 폭).
 *  큰 글자 문턱(1.6)이 아니라 폭으로 정한다 — 360dp 200%에서 "12월/18일/금요일"·"고르신/답"으로 갈렸고(에뮬레이터 실측), 같은 계산으로 360dp 150%·320dp 100%도 글 칸이 모자란다 */
export const stackDayCard = (width: number, fontScale: number) => width - CARD_ROW_FIXED < 4.5 * 22 * Math.min(fontScale, 2);

/**
 * 이름 붙인 접힘 단위(R-15) — P15 목록·P16 한 날이 같이 쓴다(N60). keys 순서대로 잰 높이를 접힘 계산에 넘긴다.
 * 옛 ui/Screen 에 Dock 이 없으면 본문 아래 여백(space.bottom + inset)이 넘침 판정에 들어가 접힘 창 = 넘치지 않는 한계라 fitBottom 은 필요 없다(C7·FamilyPreview 와 같음).
 * 쓰는 쪽: <Screen moreBand onBodyArea={onBodyArea}> … <View onLayout={fold.onBlock}> 단위마다 onLayout={onUnit(key)} style={fold.gapStyle(i)}
 */
export function useKeyedFold(keys: readonly string[], from: number, hasBottom: boolean) {
  const fold = useFoldGap(0, 0, from);
  const sig = keys.join('|');
  const [heights, setHeights] = useState<Record<string, number>>({});
  const onUnit = (key: string) => (e: LayoutChangeEvent) => {
    const hh = e.nativeEvent.layout.height;
    setHeights(cur => (cur[key] === hh ? cur : {...cur, [key]: hh}));
  };
  const onFoldHeights = fold.onHeights;
  useEffect(() => {
    const list = sig ? sig.split('|').map(k => heights[k]) : [];
    if (list.length && list.every(v => v !== undefined)) {
      onFoldHeights(list as number[]);
    }
    // onHeights 는 같은 값이면 상태를 바꾸지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, heights]);
  const bandInset = useMoreBandInset(hasBottom); // Screen 이 띠 아래에 두는 여백과 같은 값
  const onBodyArea = (area: number) => fold.onViewport(Math.max(0, area - MORE_BAND_H - bandInset));
  return {fold, onUnit, onBodyArea};
}

// "봄과 가을 중 고른 답"(11-7 #17c). 조사 와/과는 앞 선택지 받침으로
export const historyQuestion = (day: HistoryDay) => h.question.split('{두 선택지}').join(pairShort(day.question.option_a, day.question.option_b));

// P15 지난 날 목록(동결 시안 P15_history): 최근 30일, 폴라로이드 한 장 = 하루, 최신이 위, 빈 날 없음(달력 금지), 보기만.
// 데이터는 서버 parent_history(코스를 연 날만). 동의 거부·철회 날은 '고른 답' 줄만 빼고 문구를 넣지 않는다(11-3).
// 미연결 기기는 서버 기록이 없어 진입 자체를 숨긴다(코스 홈).
export function HistoryScreen({navigation}: NativeStackScreenProps<ParentParams, 'History'>) {
  const {api} = useSession();
  const [days, setDays] = useState<HistoryDay[] | null>(null);
  const [error, setError] = useState<Message | null>(null);
  const load = useCallback(() => {
    setError(null);
    let alive = true;
    api
      .parentHistory(HISTORY_MAX_DAYS)
      .then(r => alive && setDays(r.days))
      .catch(e => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [api]);
  useEffect(() => load(), [load]);
  const toHome = () => navigation.popTo('CourseHome');
  const win = useWindowDimensions();
  const stack = stackDayCard(win.width, win.fontScale);
  // 접힘 단위 = 보조 줄 + 카드 하나씩. 첫 카드는 밀지 않는다(from 2 — 밀면 첫 화면에 보조 줄만 남는다)
  const list = !error && days && days.length ? days : null;
  const {fold, onUnit, onBodyArea} = useKeyedFold(list ? ['sub', ...list.map(d => d.session_date)] : [], 2, !!error);

  return (
    <Screen
      top={
        <>
          <BackBar course onBack={toHome} />
          <Text20 size={28} weight="bold" accessibilityRole="header" style={styles.title}>{h.title}</Text20>
        </>
      }
      bottom={error ? <BigButton label={error.button} onPress={load} /> : undefined}
      // N60: 흐림 대신 공용 '더 있음' 띠(R-19) + 첫 화면 끝 카드 통째로 밀기(R-15). 예전 흐림은 끝 카드를 가르고 비쳤다(D-60 과 같은 결함)
      moreBand={<MoreBand />}
      onBodyArea={onBodyArea}>
      {error ? (
        <View accessibilityLiveRegion="polite" style={styles.gap}>
          <Text20 size={24} weight="bold">{error.title}</Text20>
          <Text20>{error.body}</Text20>
        </View>
      ) : days === null ? (
        <Text20 size={22}>{appCopy.loading}</Text20>
      ) : days.length === 0 ? (
        <Text20 size={22} style={styles.title}>{h.empty}</Text20>
      ) : (
        <View testID="history-fold" onLayout={fold.onBlock}>
          <View testID="history-unit-sub" onLayout={onUnit('sub')} style={fold.gapStyle(0)}>
            <Text20 style={styles.sub}>{h.sub}</Text20>
          </View>
          {days.map((d, i) => (
            <View key={d.session_date} testID={`history-unit-${d.session_date}`} onLayout={onUnit(d.session_date)} style={[styles.unitGap, fold.gapStyle(i + 1)]}>
              <DayCard day={d} stack={stack} onPress={() => navigation.navigate('HistoryDay', {day: d})} />
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

// 하루 카드(폴라로이드): 사진 + 날짜, 고른 답(있을 때만), 낱말. 누르면 한 날 화면.
// 글 칸이 좁으면(stackDayCard, N60): 사진·화살표 줄 아래에 글을 온 폭으로(폴라로이드처럼 사진 위·글 아래)
function DayCard({day, onPress, stack}: {day: HistoryDay; onPress: () => void; stack: boolean}) {
  const date = historyDateLabel(day.session_date);
  const thumb = <DayThumb day={day} />;
  const chevron = <Icon name="icon-chevron-right" size={24} color={color.ink} />;
  // 세로 카드에서는 flex 1(기준 0)이면 세로 묶음 안에서 높이가 0 으로 접힐 수 있어 따로
  const text = (
    <View style={stack ? styles.cardTextStack : styles.cardText}>
      <Text20 size={22} weight="bold" style={styles.title}>{date}</Text20>
      {day.choice_label ? <Pair label={h.chosen} value={day.choice_label} /> : null}
      <Pair label={h.word} value={day.photo.keyword} />
    </View>
  );
  return (
    <Pressable
      testID={`history-item-${day.session_date}`}
      accessibilityRole="button"
      // 카드 하나로 읽기(copy 11-17): 날짜·고른 답·낱말. '자세히 보기'는 버튼 역할 안내와 겹쳐 뺌
      accessibilityLabel={(day.choice_label ? h.date_a11y.split('{답}').join(day.choice_label) : h.date_a11y_no_choice)
        .split('{날짜}').join(date)
        .split('{낱말}').join(day.photo.keyword)}
      onPress={onPress}
      style={({pressed}) => [styles.card, stack ? styles.cardStack : null, pressed ? styles.pressed : null]}>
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
  const [failed, setFailed] = useState(false);
  return (
    <View style={styles.thumb} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {failed || day.photo.image_url.startsWith('pending://') ? (
        <View style={[styles.thumbImg, styles.pending]}>
          <Icon name="icon-photo" size={28} color={color.inkSub} />
        </View>
      ) : (
        <Image source={{uri: day.photo.image_url}} style={styles.thumbImg} onError={() => setFailed(true)} />
      )}
    </View>
  );
}

// 이름표 + 값(두 줄). 읽기는 "이름표, 값" 한 덩어리. 이름표 끝 두 낱말은 같은 줄(N60: 한 날 화면 200%에서 "봄과 가을 중 고르신 / 답"으로 갈렸다)
export function Pair({label, value, big}: {label: string; value: string; big?: boolean}) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={styles.pair}>
      <Text20 style={styles.sub}>{keepTail(label)}</Text20>
      <Text20 size={big ? 28 : 22} weight="bold" style={styles.title}>{value}</Text20>
    </View>
  );
}

const styles = StyleSheet.create({
  title: {color: color.inkTitle},
  sub: {color: color.inkSub},
  gap: {gap: 8},
  card: {flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: color.card, borderRadius: 4, padding: 12, boxShadow: shadow.lifted},
  pressed: {backgroundColor: color.actionSoft},
  thumb: {backgroundColor: color.card, padding: 4, paddingBottom: 10, boxShadow: shadow.soft, transform: [{rotate: '-2deg'}]},
  thumbImg: {width: 96, height: 84, backgroundColor: color.paperSoft, borderRadius: 2},
  pending: {alignItems: 'center', justifyContent: 'center'},
  cardText: {flex: 1, gap: 6},
  cardStack: {flexDirection: 'column', alignItems: 'stretch'},
  cardHead: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  cardTextStack: {gap: 6},
  unitGap: {paddingTop: UNIT_GAP},
  pair: {gap: 0, borderRadius: radius.chip},
});
