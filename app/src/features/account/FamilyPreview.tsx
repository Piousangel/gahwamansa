import React, {useCallback, useEffect, useRef, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {MoreBand, type ButtonHandle} from '../../ui/ds';
import {useNavigation, useRoute, type RouteProp} from '@react-navigation/native';
import {useSession} from '../../app/session';
import {Screen, type ScreenScroll} from '../../ui/Screen';
import {BackBar} from '../../app/BackBar';
import {Text20} from '../../ui/Text20';
import {BigButton} from '../../ui/BigButton';
import {Banner} from '../../ui/Banner';
import {color, radius, shadow} from '../../ui/tokens';
import {formatAnswerDate} from '../../lib/childFormat';
import {keepTail} from '../../lib/keepTail';
import {appCopy, copy, offlineMessage, Message} from '../../copy/copy';
import {isOffline} from '../types';
import type {ChildParent, HistoryItem, LatestAnswer} from '../types';
import {MonthList} from '../../shared/MonthList';
import {useBusyLatch} from '../../ui/useBusyLatch';
import {focusLater} from '../../ui/screenTitle';
import {StopShareConfirm, StopShareError, stopErrorMessage} from './ParentSettings';
import {stopSharing} from '../stopSharing';

const pv = copy.settings.preview;
const ch = copy.child;
const OLDER_ROWS = 2; // 시안: 최근 답 카드 아래 지난 답 2줄

type Data = {title: string; shared: boolean; latest: LatestAnswer | null; items: HistoryItem[]; me: ChildParent | null};
type Load = {kind: 'loading'} | {kind: 'ok'; data: Data} | {kind: 'failed'; message: Message; offline: boolean};

// P13 '가족에게 이렇게 보여요'(AP-06, 시안 P13_more '가족에게 이렇게 보여요(자녀 화면과 같은 내용)').
// 자녀 화면(C4 최근 답 카드·C5 지난 답 줄)에 실제로 보이는 것만 보여 준다: 호칭, 고른 답, 날짜(질문은 짧은 형 '산과 바다 중').
// 데이터는 서버 0050 parent_preview_child_view(자녀 child_summary·child_answer_history 와 같은 내부 함수, 본인 항목 1개)를
// 자녀 화면과 같은 파서로 읽은 값이다(PR #11 리뷰 M1): 최근 답은 기간 제한 없음(자녀 C4 와 같음), 지난 답 줄은 서버 prompt_short.
// 호칭은 summary.parents[0].title(가족 기본 호칭 parent_title 이 아님, 리뷰 L1). 날짜는 자녀와 같은 lib formatAnswerDate.
// - 동의 거부·철회: '{호칭}의 최근 답 / 지금은 답이 보이지 않아요', 소개문 sub_off, 아래 두 줄 없음(디자인 확인·리드 결정 11-19).
// - 아직 고른 답 없음: '고른 답이 생기면 여기에 보여요', 소개문·아래 두 줄 그대로.
// - 불러오기 실패·오프라인(PR #11 리뷰 M2): 빈 상태나 기본 호칭을 보이지 않는다(사실이 아닌 미리보기 금지). 기기 틀 안에는 카드 없이
//   오류 Banner(다음 할 일 = 다시 불러오기)만.
// - 기획 v2.1 Q13(from 'month', P7 그달 첫 한 줄에서): 보여 주는 중이면 아래 [그만 보여 주기] / [이대로 둘게요] 같은 무게 두 버튼.
//   다시 동의를 받는 화면이 아니다(동의 글·'보여 줄게요' 없음). 그만 보여 주기는 설정과 같은 확인 한 단계(StopShareConfirm) → 같은 철회 경로.
//   이대로 둘게요는 아무것도 바꾸지 않고 돌아간다. 멈춘 뒤에는 결과 한 줄 + 다시 불러온 '보여 주지 않는 중' 미리보기 + [알겠어요].
export function FamilyPreviewScreen() {
  const navigation = useNavigation();
  // 경로 값 모양은 ParentStack FamilyPreview 와 같다(features 는 app/ 을 import 하지 않는다)
  const route = useRoute<RouteProp<{FamilyPreview: {from?: 'month'} | undefined}, 'FamilyPreview'>>();
  const fromMonth = route.params?.from === 'month';
  const {api, consented, setConsented} = useSession();
  const [confirm, setConfirm] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [stopError, setStopError] = useState<Message | null>(null);
  const {busy, begin: beginBusy, end: endBusy} = useBusyLatch();
  const scroll = useRef<ScreenScroll>(null);
  const stopRef = useRef<ButtonHandle>(null);
  const showPanel = (e: {nativeEvent: {layout: {y: number; height: number}}}) => {
    const {y, height} = e.nativeEvent.layout;
    scroll.current?.showRange(y, y + height);
  };
  const [load, setLoad] = useState<Load>({kind: 'loading'});
  const seq = useRef(0); // 마지막 요청의 응답만 쓴다(그만 보여 주기 뒤 다시 불러올 때 앞 응답이 늦게 와 덮지 않게, Q13 리뷰)
  const fetchAll = useCallback(async () => {
    const my = ++seq.current;
    setLoad({kind: 'loading'});
    try {
      const {summary, history} = await api.parentPreviewChildView();
      if (my !== seq.current) {
        return;
      }
      const me = summary.parents[0];
      setLoad({
        kind: 'ok',
        data: {
          title: me?.title ?? summary.parentTitle,
          shared: me ? me.shared : summary.shared,
          latest: me?.latest ?? null,
          items: history[0]?.items ?? [],
          me: me ?? null,
        },
      });
    } catch (e) {
      if (my !== seq.current) {
        return;
      }
      const offline = isOffline(e);
      setLoad({kind: 'failed', message: offline ? offlineMessage : copy.errors.server, offline});
    }
  }, [api]);
  useEffect(() => {
    fetchAll();
  }, [fetchAll]);
  const stop = async () => {
    if (!beginBusy()) {
      return;
    }
    setStopError(null);
    try {
      await stopSharing(api);
      setConsented(false);
      setConfirm(false);
      setNotice(copy.settings.stopped);
      scroll.current?.showRange(0, 0); // 결과 한 줄(맨 위)이 보이게 — 확인 칸까지 내려가 있었을 수 있다
      fetchAll(); // 가족에게 이제 어떻게 보이는지(보여 주지 않는 중)를 다시 불러와 보인다
    } catch (e) {
      setStopError(stopErrorMessage(e));
    } finally {
      endBusy();
    }
  };

  const data = load.kind === 'ok' ? load.data : null;
  const head = data ? `${data.title}${ch.title_suffix}` : '';
  // N52: 기기 틀 안은 자녀 화면보다 좁아 200%에서 "엄마의 최근 / 답"이 됐다 → 보이는 머리만 끝 두 어절을 붙인다(읽기 이름은 head)
  const headShown = keepTail(head);
  // 보여 주는 중인지는 서버 값(자녀와 같은 shared). 불러오기 전·실패 때는 이 기기의 동의 상태로 소개문만 고른다
  const shared = data ? data.shared : consented;
  const latest = data?.shared ? data.latest : null;
  // Q13 두 버튼: P7 한 줄에서 왔고, 미리보기를 불러와 서버도 보여 주는 중이라고 할 때만(보기 전에 정하게 하지 않는다).
  // 불러오는 중·실패·보여 주지 않는 중·멈춘 뒤에는 [알겠어요] 하나
  const monthChoice = fromMonth && consented && !!data?.shared;
  const monthPending = fromMonth && consented && load.kind === 'loading' && !notice; // 불러오는 동안 하단 [알겠어요]가 떴다 사라지지 않게
  // Q13(기획 v2.1): 서버 0068 month 가 있으면(v6 동의) 자녀 C4 와 같은 '최근 한 달 고르신 것' 목록을 지난 답 두 줄 대신 보인다
  // (키가 있으면 빈 배열이어도 목록 — 빈 상태 문구. 지난 답 줄도 같은 30일이라 함께 비어 있다)
  const monthOn = !!data?.shared && Array.isArray(data.me?.month);
  // 지난 답 줄: 자녀 C5 목록에서 최근 답 카드와 같은 날을 뺀 앞 2줄(시안)
  const older = data?.shared && !monthOn
    ? data.items.filter(it => !(latest && it.answeredDate === latest.answeredDate && it.choiceLabel === latest.choiceLabel)).slice(0, OLDER_ROWS)
    : [];
  return (
    <Screen
      scrollRef={scroll}
      // #309 QA-2 L: 200%에서 결정 두 버튼이 본문 끝에만 있어 옛 28 흐림으로는 '아래 더 있음'이 약했다 →
      // ds 공용 '더 있음' 띠(R-19, 스크롤 영역 밖 — 글자에 겹치지 않음, DsScreen 과 같은 부품). showRange 는 띠를 뺀 실제 창(onLayout)으로 잰다
      moreBand={<MoreBand />}
      top={
        <>
          <BackBar />
          <Text20 size={30} weight="bold" accessibilityRole="header" style={styles.title}>{pv.title}</Text20>
        </>
      }
      // #309 QA-2 M1 리드 결정: P7 한 줄에서 왔으면 두 버튼은 하단 고정이 아니라 본문 끝(가족 화면을 다 본 뒤 정하게).
      // 그동안(불러오는 중 포함) 하단은 비운다. 실패·보여 주지 않는 중·멈춘 뒤에는 [알겠어요]
      bottom={monthPending || monthChoice ? undefined : <BigButton label={pv.ok} onPress={() => navigation.goBack()} />}>
      {notice ? <Text20 testID="preview-stopped" weight="bold" accessibilityLiveRegion="polite">{notice}</Text20> : null}
      {/* 거부·철회 상태: 라이터 확정 sub_off(11-19). 보여 주는 중이면 기존 sub */}
      {/* N52: 끝 두 어절을 붙인다(360×780·100% "…주는 중인지도 / 보여요") */}
      <Text20 testID="preview-sub" size={22} weight="bold" style={styles.ink}>{keepTail(shared ? pv.sub : pv.sub_off)}</Text20>
      {/* 리뷰 L3: 불러오기가 끝나 내용이 바뀌면 화면 읽기에 한 번 알린다(polite) */}
      <View testID="preview-device" style={styles.device} accessibilityLiveRegion="polite">
        <Text20 weight="bold" style={styles.sub}>{pv.device_label}</Text20>
        {load.kind === 'loading' ? (
          <Text20 testID="preview-loading">{appCopy.loading}</Text20>
        ) : load.kind === 'failed' ? (
          <Banner
            testID="preview-failed"
            kind={load.offline ? 'offline' : 'error'}
            text={load.message.title}
            action={{label: load.message.button, onPress: fetchAll}}
          />
        ) : latest ? (
          <>
            <View
              testID="preview-latest"
              accessible
              accessibilityLabel={[head, latest.choiceLabel, formatAnswerDate(latest.answeredDate)].join(', ')}
              style={styles.card}>
              <Text20 weight="bold" style={styles.sub}>{headShown}</Text20>
              <Text20 size={40} weight="bold" style={styles.ink}>{latest.choiceLabel}</Text20>
              <Text20 weight="bold" style={styles.sub}>{formatAnswerDate(latest.answeredDate)}</Text20>
            </View>
            {/* 글자는 이 화면을 읽는 어르신 크기(ds 기본 audience elder) — 자녀 크기로 줄이지 않는다(리뷰) */}
            {monthOn && data?.me ? <MonthList parents={[data.me]} /> : null}
            {older.map(d => (
              <View
                key={`${d.answeredDate}-${d.choiceLabel}`}
                testID="preview-older"
                accessible
                accessibilityLabel={`${formatAnswerDate(d.answeredDate)}, ${d.promptShort}, ${d.choiceLabel}`}
                style={styles.olderRow}>
                <Text20 weight="bold">{formatAnswerDate(d.answeredDate)}</Text20>
                <Text20>{` · ${d.promptShort} `}</Text20>
                <Text20 size={22} weight="bold" style={styles.ink}>{d.choiceLabel}</Text20>
              </View>
            ))}
          </>
        ) : (
          // 동의 거부·철회 또는 아직 답 없음: 자녀 C4 와 같은 머리 + 한 줄. 윗줄 '가족 휴대폰 화면'은 유지(디자인 확인 11-19)
          <View testID={shared ? 'preview-empty' : 'preview-not-shared'} accessible style={[styles.card, styles.cardState]}>
            <Text20 weight="bold" style={styles.sub}>{headShown}</Text20>
            <Text20 size={22}>{shared ? ch.no_answer : ch.not_shared}</Text20>
          </View>
        )}
      </View>
      {/* 거부·철회면 가족에게 가는 답이 없어 '보이지 않아요' 두 줄은 뺀다(라이터 권고·리드 결정 11-19) */}
      {shared ? (
        <View testID="preview-notes" style={styles.notes}>
          <Text20>{`• ${keepTail(pv.not_typed)}`}</Text20>
          <Text20>{`• ${keepTail(pv.not_days)}`}</Text20>
        </View>
      ) : null}
      {monthChoice && confirm ? (
        <StopShareConfirm
          busy={busy}
          onLayout={showPanel}
          onKeep={() => {
            setConfirm(false);
            focusLater(() => stopRef.current); // 닫으면 누른 [그만 보여 주기]로 초점을 되돌린다
          }}
          onStop={stop}
        />
      ) : monthChoice ? (
        // 같은 무게(같은 모양·크기), 순서는 기획 v2.1 Q13 그대로
        <View testID="preview-month-choice" style={styles.pair}>
          <BigButton variant="secondary" label={copy.settings.stop} buttonRef={stopRef} onPress={() => setConfirm(true)} />
          <BigButton variant="secondary" label={pv.keep_as_is} onPress={() => navigation.goBack()} />
        </View>
      ) : null}
      {stopError ? <StopShareError error={stopError} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {color: color.inkTitle, paddingBottom: 8},
  ink: {color: color.inkTitle},
  sub: {color: color.inkSub},
  device: {backgroundColor: color.paperSoft, borderRadius: radius.card, paddingVertical: 16, paddingHorizontal: 18, gap: 10},
  card: {backgroundColor: color.card, borderRadius: radius.card, paddingVertical: 16, paddingHorizontal: 18, gap: 6, boxShadow: shadow.soft},
  cardState: {minHeight: 150, justifyContent: 'center'}, // 답 있음 카드와 비슷하게(디자인 확인 11-19)
  olderRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline'},
  notes: {gap: 4, paddingLeft: 4},
  pair: {gap: 12, marginTop: 8},
});
