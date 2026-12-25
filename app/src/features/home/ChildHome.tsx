import React, {useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import {AppState, StyleSheet, useWindowDimensions, View} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import type {ChildParams} from '../../app/ChildStack';
import {useSession} from '../../app/session';
import {audio} from '../../audio/instance';
import {TopBar} from '../../ui/TopBar';
import {AudienceProvider, Button, Card, Choice, DsScreen, Heading, Sheet, StateView, Text, type ButtonHandle, type DockProps} from '../../ui/ds';
import {ds} from '../../ui/ds/roles';
import type {IconName} from '../../ui/assets/icons';
import {useToast} from '../../ui/Toast';
import {useSendCheer} from './useSendCheer';
import {findTitleDup} from './titleDup';
import {TitleDupNotice} from './TitleDupNotice';
import {appCopy, copy, withTitle} from '../../copy/copy';
import {CHILD_CHEER_KEYS, ChildParent, ChildSummary} from '../types';
import {useChildSummary} from '../../shared/useChildData';
import {useBootLoading} from '../../app/splash';
import {formatAnswerDate} from './formatDate';
import {BrandSymbol} from '../../ui/assets/brandSymbol';
import {childErrorMessage} from '../../shared/childError';
import {daysSinceYmd} from '../../lib/childFormat';
import {keepTail} from '../../lib/keepTail';
import {track, trackDaily, trackOnce} from '../track';
import {ChildHomeEmpty, useEmptyFold} from './ChildHomeEmpty';
import {useFoldGap} from '../../ui/ds/useFoldGap';
import {MonthList, useMonthFold} from '../../shared/MonthList';
import {useBusyLatch} from '../../ui/useBusyLatch';
import {isFeatureOn, subscribeFeatures} from '../../lib/features';
import {buildWeeklyAlbumCard, weeklySourcesFromSummary} from '../../shared/weeklyAlbumCard';
import {VoicePlayBar} from '../../ui/VoicePlayBar';
import {ChildCheerSheet} from './ChildCheerSheet';
import {getLatestParentVoiceReply, type ResolvedParentVoiceReply} from './parentVoiceReplies';
import {WeeklyAlbumCardSheet, WeeklyAlbumEntry} from './WeeklyAlbumCard';

const voiceLettersOn = () => isFeatureOn('voicePhotoLetters');

/** 접힘 단위 이름: 카드는 어르신마다, 큰 글자 응원 버튼은 하나(N51) */
const CHEER_UNIT = 'cheer';
const cardUnit = (p: ChildParent) => `card-${p.parentId}`;
/** 카드 묶음 안 간격(본문 간격과 같게) */
const CARD_GAP = 16;
/** 카드 테이프가 카드 위로 나온 만큼(styles.tape top −10, 카드 marginTop 8 을 빼고 여유 4) */
const CARD_TAPE_OVER = 6;

/** 응원 문장별 사물 아이콘(시안 C4_cheer_sheet_ds4: 해·찻잔·새싹·쪽지, 하트·이모지 금지 Q5) */
const CHEER_ICON = {love_you: 'icon-sun', warm_day: 'icon-teacup', thanks_always: 'icon-sprout', peaceful_day: 'icon-note'} as const satisfies Record<(typeof CHILD_CHEER_KEYS)[number], IconName>;

const c = copy.child;
const h = c.home;

// 화면에 보일 어르신 목록. 옛 서버(parents 비어 있음)면 가족 호칭 한 명으로 본다.
function cards(info: ChildSummary): ChildParent[] {
  return info.parents.length
    ? info.parents
    : [{parentId: '', title: info.parentTitle, shared: info.shared, connected: true, latest: info.latest, starter: null}];
}

// C4 자녀 홈 v3: 상단 바(우리 집 앨범·설정) + 최근 답 카드(어르신별) + 연결 끊김 배너 + 하단 응원 보내기.
// 칩·연속일·참여·완료 여부 없음. 연결이 풀린 어르신만 있으면 응원 버튼을 뺀다.
export function ChildHome() {
  const navigation = useNavigation<NativeStackNavigationProp<ChildParams>>();
  const {api} = useSession();
  const {info, error, loading, load} = useChildSummary();
  const [sheet, setSheet] = useState(false);
  const [weeklyOpen, setWeeklyOpen] = useState(false);
  const [weeklyMounted, setWeeklyMounted] = useState(false);
  const openWeekly = () => {
    setWeeklyMounted(true);
    setWeeklyOpen(true);
  };
  const cheerButton = useRef<React.ComponentRef<typeof import('react-native').Pressable>>(null); // 시트가 닫히면 화면 읽기 포커스를 이 버튼으로(PR #93 M1)
  const weeklyButton = useRef<ButtonHandle | null>(null);
  const weeklyCardOn = useSyncExternalStore(subscribeFeatures, () => isFeatureOn('weeklyAlbumCard'), () => isFeatureOn('weeklyAlbumCard'));
  const voiceLetters = useSyncExternalStore(subscribeFeatures, voiceLettersOn, voiceLettersOn);
  const [voiceReplies, setVoiceReplies] = useState<Record<string, ResolvedParentVoiceReply>>({});
  const {busy: making, begin: beginMaking, end: endMaking} = useBusyLatch(); // 같은 틱 두 번 누름(중복 번호 발급·이전 번호 무효화) 차단(AP-14)
  const {show} = useToast();
  const {send, sending} = useSendCheer(api, load, cheerButton); // 토스트가 닫히면 초점을 응원 보내기로(#158 리뷰 M)
  useBootLoading(loading && !info && !error); // 앱 시작 중이면 스플래시 대기 화면이 덮는다

  const list = useMemo(() => (info ? cards(info) : []), [info]);
  const many = list.length > 1;
  // H-2: 부모 리렌더 시 ChildCheerSheet props 참조가 불필요하게 바뀌지 않도록 메모이제이션
  const reachable = useMemo(() => list.filter(p => p.connected && p.parentId), [list]); // 옛 서버(parent_id 없음)면 보낼 대상이 없다
  const dup = findTitleDup(list);
  const weeklyCard = useMemo(() => buildWeeklyAlbumCard(weeklySourcesFromSummary(list)), [list]);
  const showWeeklyEntry =
    weeklyCardOn &&
    !!info &&
    !error &&
    list.some(p => p.shared && (!!p.latest || (Array.isArray(p.month) && p.month.length > 0)));
  // C4 첫날 빈 상태 안 B(#59): 연결된 분이 모두 보여 주기로 했고 아직 고른 답이 없을 때(첫날). 나누지 않음·연결 끊김은 기존 카드
  //   리뷰 L1: 연결 0명(새 계약 parents 빈 배열)이면 옛 계약 호환 가짜 한 분(parentId '')이 생긴다 → 빈 상태 B 의 '보시면 보여요' 약속은 틀리므로 기존 카드
  const firstDay = !!info && info.parents.length > 0 && list.every(p => p.parentId && p.connected && p.shared && !p.latest);
  const emptyFold = useEmptyFold();
  const cardsFold = useFoldGap(1, CARD_GAP); // 첫 카드도 민다(호칭 겹침 안내 아래에서 걸칠 수 있음, #207 재캡처). 한 화면보다 큰 카드는 foldPush 가 밀지 않는다
  const unitHs = useRef<Record<string, number>>({});
  // N53(R-15): 카드 아래 한 달 목록도 접힘 단위(제목·행·안내 줄). 첫날 빈 상태에는 목록이 없다
  const monthFold = useMonthFold(firstDay ? [] : list);
  // N-10(전문가 리뷰 r2 H, 4:201): 200%에서 위 바 + 하단 응원 버튼 + 탭 바 = 화면 51%(R-12 40%). 큰 글자(150% 이상)에서는
  //   응원 버튼을 하단 고정에서 빼 카드 바로 아래 본문으로 둔다(R-12 단서·C3 '큰 글자 = Dock 주 하나' 결정 #83 ②와 같은 방식). 고정 틀 = 위 바 + 탭 바만
  const big = useWindowDimensions().fontScale >= 1.5;
  const cheerInline = big && hasBottomContent(info, reachable.length);
  // R-15 접힘 단위: 카드마다 하나, 큰 글자에서 첫 카드 다음 응원 버튼은 따로 하나(N51 — 카드와 한 단위였을 때는 둘을 합친 높이가
  //   한 화면보다 커서 밀지 못했고, 버튼이 '더 있음' 띠에 반쯤 가려졌다: 320×640·200%, 답 + 이야기 꺼내기 카드).
  //   따로 두면 카드가 첫 화면에 들 때 버튼만 접힘 밖으로 밀고, 카드가 걸치면 카드를 밀어 버튼이 바로 뒤를 따라간다.
  //   높이는 단위 이름으로 모아 지금 순서대로 넘긴다(버튼이 생기거나 없어져도 카드 번호가 어긋나지 않게)
  const unitKeys = firstDay ? [] : list.flatMap((p, i) => (i === 0 && cheerInline ? [cardUnit(p), CHEER_UNIT] : [cardUnit(p)]));
  const onUnitHeight = (key: string, h: number) => {
    unitHs.current[key] = h;
    const hs = unitKeys.map(k => unitHs.current[k]);
    if (hs.length && hs.every(x => x !== undefined)) {
      cardsFold.onHeights(hs as number[]);
    }
  };

  // B안 Phase B3-2: voicePhotoLetters 스위치 켬일 때만 어르신 최신 음성 답장 조회(꺼짐 시 호출 0)
  useEffect(() => {
    if (!voiceLetters || !info) {
      setVoiceReplies({});
      return undefined;
    }
    let alive = true;
    getLatestParentVoiceReply(api)
      .then(res => {
        if (alive) {
          setVoiceReplies(res);
        }
      })
      .catch(() => {
        if (alive) {
          setVoiceReplies({});
        }
      });
    return () => {
      alive = false;
    };
  }, [api, voiceLetters, info]);

  // M-1: 다른 탭·설정 화면 이동(blur) 시 재생 중인 어르신 음성 답장을 즉시 정지하고 임시 캐시를 정리한다
  useEffect(
    () =>
      navigation.addListener('blur', () => {
        audio().stopAll().catch(() => {});
      }),
    [navigation],
  );

  // AC-05 전환 분모: 이 기기에서 답 카드를 처음 본 때 한 번(child_first_answer_viewed{days_since_connect}). 답 내용·날짜는 싣지 않는다
  const firstSeen = list.find(p => p.shared && p.latest);
  const firstSeenDays = firstSeen?.connectedDate ? daysSinceYmd(firstSeen.connectedDate) : null;
  const hasAnswer = !!firstSeen;
  useEffect(() => {
    if (hasAnswer) {
      trackOnce(api, 'child_first_answer_viewed', firstSeenDays !== null ? {days_since_connect: firstSeenDays} : {}).catch(() => {});
    }
  }, [hasAnswer, firstSeenDays, api]);

  // 기획 v2.1 측정: 자녀 홈을 연 날 하루 한 번(child_home_viewed, 속성 없음). 이 화면에 들어올 때 + 앱이 다시 앞으로 올 때
  //   (자정을 넘겨 켜 둔 채 다음 날 다시 보는 경우). 같은 날 두 번째부터는 trackDaily 가 기기에서, 0066 서버가 한 번 더 거른다
  useFocusEffect(
    useCallback(() => {
      const fire = () => {
        trackDaily(api, 'child_home_viewed').catch(() => {});
      };
      if (AppState.currentState !== 'background') {
        fire();
      }
      const sub = AppState.addEventListener('change', s => {
        if (s === 'active') {
          fire();
        }
      });
      return () => sub.remove();
    }, [api]),
  );

  const makeCode = async (p: ChildParent) => {
    if (!beginMaking()) {
      return;
    }
    try {
      const code = await api.issueInviteCode(p.parentId || null);
      track(api, 'invite_code_issued', {purpose: p.parentId ? 'reconnect' : 'parent_code'}); // AC-05
      navigation.navigate('Code', {code, title: p.title});
    } catch (e) {
      show({text: childErrorMessage(e, h.error).title, kind: 'error', action: {label: h.error.button, onPress: () => makeCode(p)}});
    } finally {
      endMaking();
    }
  };

  const top = <TopBar title={h.bar_title} settingsLabel={copy.settings.open} onSettings={() => navigation.navigate('Settings')} />;

  // 받은 요약이 없을 때만 오류 화면. 이미 받은 것이 있으면 그대로 두고 오류 줄만 덧붙인다.
  if (error && !info) {
    return (
      <AudienceProvider value="child">
        <DsScreen variant="step" header={top}>
          <StateView testID="child-home-error" kind="error" title={error.title} body={error.body} action={{label: error.button, onPress: load}} />
        </DsScreen>
      </AudienceProvider>
    );
  }

  // 본문으로 내려올 때(큰 글자) 쓰는 같은 버튼(ds Button, 자녀 역할)
  const bottom = (
    <AudienceProvider value="child">
      {!info ? (
        <Button kind="primary" size="dock" label={c.cheer.button} disabled disabledReason={h.loading_reason} onPress={() => {}} />
      ) : reachable.length ? (
        <Button kind="primary" size="dock" label={c.cheer.button} loading={sending} onPress={() => setSheet(true)} buttonRef={cheerButton} />
      ) : null}
    </AudienceProvider>
  );
  const hasBottom = (!info || reachable.length > 0) && !big;
  // 큰 글자: 응원 버튼은 첫 카드(첫날이면 안내 한 줄) 바로 다음 — 어르신이 여럿이어도 버튼은 하나라 첫 카드 다음(#167 리뷰 M2)
  const inline = cheerInline ? <View testID="child-home-cheer-inline">{bottom}</View> : null;
  // DsScreen 이행(#167 캡처 후속): 하단 고정 = ds Dock 주 버튼. '더 있음'은 겹쳐 그리는 흐림이 아니라 스크롤 영역 밖 띠(R-19)라
  //   둘째 카드 머리가 흐림 밑에 반쯤 비치던 것이 없어진다. 접힘 기준도 DsScreen onViewport(본문 영역 − 띠) 하나
  const dock: DockProps | undefined = !hasBottom
    ? undefined
    : !info
      ? {primary: {label: c.cheer.button, onPress: () => {}, disabled: true, disabledReason: h.loading_reason}}
      : {primary: {label: c.cheer.button, onPress: () => setSheet(true), loading: sending, buttonRef: cheerButton}};

  return (
    <View style={styles.flex}>
      <AudienceProvider value="child">
      {/* 틀은 step(#207 리뷰): 지금 DsScreen 틀은 step·form·intro 셋뿐이고, 탭 화면에 맞는 list 틀은 빌드 1 끝으로 미뤄져 있다(SUMMARY Q8).
          step 은 Dock 상한 40%·자판 접힘 정책이 이 화면과 같다(입력 없음 — 접힐 일도 없음). list 틀이 생기면 그리로 옮긴다 */}
      <DsScreen
        variant="step"
        header={top}
        dock={dock}
        onViewport={h => {
          emptyFold.onViewport(h);
          cardsFold.onViewport(h, h + CARD_TAPE_OVER); // 카드 위 테이프가 카드 밖으로 나와 있어(−10), 민 카드의 테이프가 띠 위로 비치지 않게 그만큼 더
          monthFold.onViewport(h);
        }}>
        {error ? (
          <View accessibilityLiveRegion="polite">
            <Text role="body">{error.title}</Text>
          </View>
        ) : null}
        {!info ? (
          <StateView kind="loading" title={appCopy.loading} />
        ) : (
          <>
            {list
              .filter(p => !p.connected)
              .map(p => (
                <View key={`off-${p.parentId}`} accessibilityLiveRegion="polite">
                  <Card tone="notice" testID="child-home-disconnected">
                    <Heading level={2}>{withTitle(h.disconnected.title, p.title)}</Heading>
                    <Text role="body">{h.disconnected.body}</Text>
                    <Button kind="secondary" size="dock" label={h.disconnected.button} loading={making} onPress={() => makeCode(p)} />
                  </Card>
                </View>
              ))}
            {/* 호칭 겹침 안내(시안 C4_title_dup): 겹친 동안 닫을 수 없는 줄 + 이름 고르기 */}
            {dup ? <TitleDupNotice api={api} dup={dup} parents={list} onChanged={load} /> : null}
            {firstDay ? (
              <ChildHomeEmpty fold={emptyFold} action={inline} />
            ) : (
              // R-15(#207 캡처): 200%·130%에서 둘째 카드 머리가 첫 화면 끝(더 있음 띠 위)에 반쯤 걸쳤다 → 카드마다(큰 글자 응원 버튼도 따로, N51)
              //   접힘 밀기. 카드 수가 바뀌므로 높이를 한꺼번에 넘긴다(onHeights)
              <View style={styles.cards} onLayout={cardsFold.onBlock} testID="child-home-cards">
                {list.map((p, i) => (
                  <React.Fragment key={cardUnit(p)}>
                    <View
                      style={[styles.cardItem, cardsFold.gapStyle(unitKeys.indexOf(cardUnit(p)))]}
                      testID={`child-home-card-item-${i + 1}`}
                      onLayout={e => onUnitHeight(cardUnit(p), e.nativeEvent.layout.height)}>
                      <AnswerCard parent={p} withHeader={many} voiceReply={voiceLetters ? voiceReplies[p.parentId] ?? null : null} />
                    </View>
                    {i === 0 && inline ? (
                      <View
                        style={cardsFold.gapStyle(unitKeys.indexOf(CHEER_UNIT))}
                        testID="child-home-cheer-unit"
                        onLayout={e => onUnitHeight(CHEER_UNIT, e.nativeEvent.layout.height)}>
                        {inline}
                      </View>
                    ) : null}
                  </React.Fragment>
                ))}
              </View>
            )}
            {/* 기획 v2.1 Q2: 카드 아래 '최근 한 달 고르신 것'(서버 0068 month 가 있는 분만 — v5 면 그리지 않아 지금 화면 그대로).
                첫날 빈 상태(예시 카드)와 겹치지 않게 그때는 그리지 않는다 */}
            {firstDay ? null : <MonthList parents={list} fold={monthFold.fold} />}
            {/* B안 Phase B4-A: 9:16 주간 가족 앨범 공유 카드 진입(공유 중인 답이 있을 때만, 첫날 빈 상태 제외) */}
            {!firstDay && showWeeklyEntry ? (
              <WeeklyAlbumEntry testID="child-home-weekly-entry" buttonRef={weeklyButton} onOpen={openWeekly} />
            ) : null}
          </>
        )}
        {/* 받기 전(로딩)·카드가 없을 때는 본문 끝 */}
        {!info || (!firstDay && list.length === 0) ? inline : null}
      </DsScreen>
      </AudienceProvider>
      {/* 응원 시트 v4(시안 child/C4_cheer_sheet_ds4 #40): voicePhotoLetters 꺼짐 시 기존 4문구 Choice 100% 유지, 켬 시 3탭 시트 */}
      {voiceLetters ? (
        <ChildCheerSheet
          visible={sheet}
          api={api}
          targets={reachable}
          onClose={() => setSheet(false)}
          onSelectTextCheer={k => send(k, reachable)}
          returnFocusRef={cheerButton}
        />
      ) : (
        <AudienceProvider value="child">
          <Sheet visible={sheet} onClose={() => setSheet(false)} title={c.cheer.title} sub={c.cheer.hint} returnFocusRef={cheerButton} testID="sheet">
            <Choice
              mode="action"
              testID="cheer"
              items={CHILD_CHEER_KEYS.map(k => ({key: k, label: copy.cheers[k], icon: CHEER_ICON[k]}))}
              onSelect={k => {
                setSheet(false);
                send(k as (typeof CHILD_CHEER_KEYS)[number], reachable);
              }}
            />
          </Sheet>
        </AudienceProvider>
      )}
      {weeklyMounted ? (
        <WeeklyAlbumCardSheet visible={weeklyOpen} card={weeklyCard} onClose={() => setWeeklyOpen(false)} returnFocusRef={weeklyButton} />
      ) : null}
    </View>
  );
}

// 최근 답 카드(폴라로이드형 테이프 1곳 + 스티치 1줄). 어르신이 여럿이면 빈·나누지 않음 상태에도 호칭 머리를 단다.
// v4(V4-INDEX '시안 없음, 토큰 효과만'): 배치는 v3 그대로, 글자는 ds 역할(호칭 sub·답 answer(#103)·날짜 body·이야기 bodyLg), 면·선은 v4 토큰
function AnswerCard({
  parent: p,
  withHeader,
  voiceReply = null,
}: {
  parent: ChildParent;
  withHeader: boolean;
  voiceReply?: ResolvedParentVoiceReply | null;
}) {
  const head = `${p.title}${c.title_suffix}`;
  const headShown = keepTail(head); // N52: 좁은 칸·큰 글자에서 "엄마의 최근 / 답"이 되지 않게(읽기 이름은 head 그대로)
  const voiceBlock =
    p.shared && voiceReply ? (
      <View testID="child-home-voice-reply" style={styles.voiceReply}>
        <View style={styles.stitch} />
        <Text role="sub" tone="muted" testID="child-home-voice-reply-title">
          {withTitle(c.voice_reply.card_title, p.title)}
        </Text>
        <VoicePlayBar
          audience="child"
          sourceUri={voiceReply.url}
          durationMs={voiceReply.reply.durationMs}
          playLabel={c.voice_reply.play}
          pauseLabel={c.voice_reply.pause}
          loadingLabel={c.voice_reply.loading}
          errorLabel={c.voice_reply.play_failed}
          testID="child-home-voice-reply-play"
        />
      </View>
    ) : null;

  if (!p.shared || !p.latest) {
    return (
      <View style={withHeader ? styles.card : styles.plain}>
        {withHeader ? (
          <Text role="sub" tone="muted">
            {headShown}
          </Text>
        ) : (
          <BrandSymbol size={72} />
        )}
        {/* 한 분이면 심볼 아래 가운데(상태 화면), 여럿이면 호칭 머리·다른 카드·지난 날 탭처럼 왼쪽(N51 — 머리는 왼쪽, 문구만 가운데였다) */}
        <Text role="bodyLg" style={withHeader ? undefined : styles.centerText}>
          {!p.shared ? c.not_shared : c.no_answer}
        </Text>
        {voiceBlock}
      </View>
    );
  }
  const today = formatAnswerDate(p.latest.answeredDate) === '오늘';
  const summaryLabel = [
    head,
    p.latest.choiceLabel,
    formatAnswerDate(p.latest.answeredDate),
    p.starter ? `${h.starter_label}, ${p.starter}` : today ? `${p.latest.choiceLabel}${c.talk}` : h.talk_old,
  ].join(', ');
  if (!voiceBlock) {
    return (
      // 리뷰 L6: 카드 한 장을 한 덩어리로 읽는다(호칭의 최근 답, 답, 날짜, 이야기 문장)
      <View testID="child-home-card" style={styles.card} accessible accessibilityLabel={summaryLabel}>
        <View style={styles.tape} />
        <Text role="sub" tone="muted">
          {headShown}
        </Text>
        {/* R-21: answer 는 화면에 1개 — 어르신 한 분일 때만. 여러 분(withHeader)이면 행마다 answerRow(#125 리뷰 M1) */}
        <Text role={withHeader ? 'answerRow' : 'answer'}>{p.latest.choiceLabel}</Text>
        <Text role="body">{formatAnswerDate(p.latest.answeredDate)}</Text>
        <View style={styles.stitch} />
        {p.starter ? (
          // 기능 회의 B3(C4_starter): 첫마디가 있으면 기본 문장을 대체한다(둘 중 하나만)
          <View testID="child-home-starter" style={styles.starter}>
            <Text role="sub" tone="muted">
              {h.starter_label}
            </Text>
            <Text role="bodyLg">{p.starter}</Text>
          </View>
        ) : (
          <Text role="bodyLg">{today ? `${p.latest.choiceLabel}${c.talk}` : h.talk_old}</Text>
        )}
      </View>
    );
  }
  return (
    <View testID="child-home-card" style={styles.card}>
      <View style={styles.tape} />
      <View accessible accessibilityLabel={summaryLabel} style={styles.cardSummary}>
        <Text role="sub" tone="muted">
          {headShown}
        </Text>
        <Text role={withHeader ? 'answerRow' : 'answer'}>{p.latest.choiceLabel}</Text>
        <Text role="body">{formatAnswerDate(p.latest.answeredDate)}</Text>
        <View style={styles.stitch} />
        {p.starter ? (
          <View testID="child-home-starter" style={styles.starter}>
            <Text role="sub" tone="muted">
              {h.starter_label}
            </Text>
            <Text role="bodyLg">{p.starter}</Text>
          </View>
        ) : (
          <Text role="bodyLg">{today ? `${p.latest.choiceLabel}${c.talk}` : h.talk_old}</Text>
        )}
      </View>
      {voiceBlock}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  cards: {gap: CARD_GAP, alignSelf: 'stretch'},
  cardItem: {gap: CARD_GAP, alignSelf: 'stretch'},
  centerText: {textAlign: 'center'},
  plain: {paddingVertical: 32, alignItems: 'center', gap: 8},
  card: {backgroundColor: ds.color.card, borderRadius: ds.radius.childCard, padding: 20, paddingTop: 28, gap: 6, marginTop: 8},
  // 테이프: 장식(글자 없음)이라 고정 상자 예외(R-09)
  tape: {position: 'absolute', top: -10, alignSelf: 'center', width: 96, height: 24, backgroundColor: ds.deprecatedColor.tape, transform: [{rotate: '-3deg'}]},
  stitch: {borderTopWidth: 2, borderStyle: 'dashed', borderColor: ds.color.lineSoft, marginVertical: 8},
  starter: {gap: 4},
  cardSummary: {gap: 6},
  voiceReply: {alignSelf: 'stretch', gap: 8, marginTop: 4},
});

/** 하단 버튼 자리에 그릴 것이 있는지(받기 전 = 비활성 버튼, 연결된 분이 있으면 응원) */
function hasBottomContent(info: ChildSummary | null | undefined, reachable: number): boolean {
  return !info || reachable > 0;
}
