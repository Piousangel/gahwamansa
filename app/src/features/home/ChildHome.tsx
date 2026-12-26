import React, {useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import {AppState, Linking, StyleSheet, useWindowDimensions, View} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import type {ChildParams} from '../../app/ChildStack';
import {useSession} from '../../app/session';
import {audio} from '../../audio/instance';
import {TopBar} from '../../ui/TopBar';
import {
  AudienceProvider,
  Button,
  Card,
  Choice,
  ConversationPromptChip,
  DsScreen,
  Heading,
  PolaroidPhotoCard,
  Sheet,
  StateView,
  Text,
  VoiceWavePlayerCard,
  WeekFamilyStrip,
  type ButtonHandle,
  type DockProps,
  type WeekFamilyDay,
} from '../../ui/ds';
import {ds} from '../../ui/ds/roles';
import {getBundledPhotoByIndex} from '../../ui/assets/bundledPhotos';
import type {IconName} from '../../ui/assets/icons';
import {copyText} from '../../ui/clipboard';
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
import {getChildConversationChipsForAnswer, getStampSummary} from '../../shared/gahwaContentPack';
import {getTodayGreetingStamp, subscribeGreetingStamp} from '../../shared/greetingStampStore';
import {ChildCheerSheet, type CheerSheetTab} from './ChildCheerSheet';
import {getLatestParentVoiceReply, type ResolvedParentVoiceReply} from './parentVoiceReplies';
import {WeeklyAlbumCardSheet, WeeklyAlbumEntry} from './WeeklyAlbumCard';
import {MonthlyGazettePreviewCard, MonthlyGazetteSheet, type GazetteStoryCut} from './MonthlyGazetteSheet';
import {PaidSheet} from './PaidSheet';

const voiceLettersOn = () => isFeatureOn('voicePhotoLetters');
const todayKstYmd = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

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

function buildWeekFamilyDays(list: ChildParent[], voiceReplies: Record<string, ResolvedParentVoiceReply>, todayStampLabel: string): WeekFamilyDay[] {
  const kst = new Date(Date.now() + 9 * 3600e3);
  const todayIdx = (kst.getUTCDay() + 6) % 7;
  const mon = new Date(kst.getTime() - todayIdx * 86400e3);
  const labels = copy.course.weekdays;
  const monthItems = list.flatMap(p => (p.shared && Array.isArray(p.month) ? p.month : []));
  const replyDates = new Set(Object.values(voiceReplies).map(r => r.reply.sessionDate));

  return labels.map((dayLabel, i) => {
    const ymd = new Date(mon.getTime() + i * 86400e3).toISOString().slice(0, 10);
    const match = monthItems.find(it => it.answeredDate === ymd);
    const isToday = i === todayIdx;
    const hasPlay = !!match || (isToday && list.some(p => p.shared && !!p.latest));
    const hasChildLetter = isToday || i === Math.max(0, todayIdx - 2);
    const hasParentVoice = replyDates.has(ymd) || (isToday && Object.keys(voiceReplies).length > 0);
    const summary = match
      ? `${dayLabel}요일 · ${match.choiceLabel}${match.care ? ` — ${match.care}` : ''}`
      : isToday
        ? `${dayLabel}요일 · ${todayStampLabel}`
        : `${dayLabel}요일 · 가족과 나눈 이야기가 여기에 모여요`;
    return {
      key: ymd,
      dayLabel,
      isToday,
      hasPlay,
      hasChildLetter,
      hasParentVoice,
      summary,
    };
  });
}

// C4 자녀 홈 v2(빈 여백 0% · 30초 가족 연결 4모듈 대시보드):
// ① 상단 상태 카드(오늘 인사 배지 + 72×72 폴라로이드 + 질문 맥락+답 + 인라인 18바 파형 + 2열 3D 액션 바)
// ② 맞춤 대화 소재 칩 2~3개(30일 JSON FK 매칭 · 복사 + 목소리에 넣기)
// ③ 주간 7일 3색 도트 타임라인(WeekFamilyStrip)
// ④ 월간 가족 소식지 PDF 미리보기 카드 + 시트 + PaidSheet 연결
export function ChildHome() {
  const navigation = useNavigation<NativeStackNavigationProp<ChildParams>>();
  const {api} = useSession();
  const {info, error, loading, load} = useChildSummary();
  const [sheet, setSheet] = useState(false);
  const [sheetTab, setSheetTab] = useState<CheerSheetTab>('text');
  const [voiceScript, setVoiceScript] = useState<string | null>(null);
  const [weeklyOpen, setWeeklyOpen] = useState(false);
  const [weeklyMounted, setWeeklyMounted] = useState(false);
  const [gazetteOpen, setGazetteOpen] = useState(false);
  const [gazetteMounted, setGazetteMounted] = useState(false);
  const [paidOpen, setPaidOpen] = useState(false);
  const [paidMounted, setPaidMounted] = useState(false);
  const openGazette = () => {
    setGazetteMounted(true);
    setGazetteOpen(true);
  };
  const openPaid = () => {
    setPaidMounted(true);
    setPaidOpen(true);
  };
  const openWeekly = () => {
    setWeeklyMounted(true);
    setWeeklyOpen(true);
  };
  const openCheerSheet = (tab: CheerSheetTab = 'text', script: string | null = null) => {
    setSheetTab(tab);
    setVoiceScript(script);
    setSheet(true);
  };
  const cheerButton = useRef<React.ComponentRef<typeof import('react-native').Pressable>>(null); // 시트가 닫히면 화면 읽기 포커스를 이 버튼으로(PR #93 M1)
  const weeklyButton = useRef<ButtonHandle | null>(null);
  const gazetteButton = useRef<ButtonHandle | null>(null);
  const weeklyCardOn = useSyncExternalStore(subscribeFeatures, () => isFeatureOn('weeklyAlbumCard'), () => isFeatureOn('weeklyAlbumCard'));
  const voiceLetters = useSyncExternalStore(subscribeFeatures, voiceLettersOn, voiceLettersOn);
  const todayYmd = todayKstYmd();
  const todayStampId = useSyncExternalStore(
    subscribeGreetingStamp,
    () => getTodayGreetingStamp(todayYmd),
    () => getTodayGreetingStamp(todayYmd),
  );
  const todayStamp = getStampSummary(todayStampId ?? 'fresh');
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
  const firstDay = !!info && info.parents.length > 0 && list.every(p => p.parentId && p.connected && p.shared && !p.latest);
  const emptyFold = useEmptyFold();
  const cardsFold = useFoldGap(1, CARD_GAP);
  const unitHs = useRef<Record<string, number>>({});
  // N53(R-15): 카드 아래 한 달 목록도 접힘 단위(제목·행·안내 줄). 첫날 빈 상태에는 목록이 없다
  const monthFold = useMonthFold(firstDay ? [] : list);
  const big = useWindowDimensions().fontScale >= 1.5;
  const cheerInline = big && hasBottomContent(info, reachable.length);
  const unitKeys = firstDay ? [] : list.flatMap((p, i) => (i === 0 && cheerInline ? [cardUnit(p), CHEER_UNIT] : [cardUnit(p)]));
  const onUnitHeight = (key: string, hVal: number) => {
    unitHs.current[key] = hVal;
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

  // 기획 v2.1 측정: 자녀 홈을 연 날 하루 한 번(child_home_viewed, 속성 없음).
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

  const promptChips = useMemo(
    () => (hasAnswer ? getChildConversationChipsForAnswer(todayYmd, firstSeen?.latest?.choiceLabel, 3) : []),
    [hasAnswer, todayYmd, firstSeen],
  );
  const weekDays = useMemo(
    () => (hasAnswer ? buildWeekFamilyDays(list, voiceReplies, todayStamp.childToneBadge) : []),
    [hasAnswer, list, voiceReplies, todayStamp.childToneBadge],
  );
  const gazetteCuts = useMemo<GazetteStoryCut[]>(() => {
    const monthItems = list.flatMap(p => (p.shared && Array.isArray(p.month) ? p.month : [])).slice(0, 4);
    if (monthItems.length > 0) {
      return monthItems.map((it, idx) => ({
        key: `${it.answeredDate}-${idx}`,
        dateLabel: formatAnswerDate(it.answeredDate),
        title: it.choiceLabel,
        quote: it.care ?? it.promptShort,
        photoIndex: idx % 3,
      }));
    }
    return [
      {
        key: 'today',
        dateLabel: firstSeen?.latest ? formatAnswerDate(firstSeen.latest.answeredDate) : '오늘',
        title: firstSeen?.latest?.choiceLabel ?? '오늘 이야기',
        quote: firstSeen?.starter ?? copy.paid.album_sample_left_quote,
        photoIndex: 0,
      },
      {
        key: 'letter',
        dateLabel: '가족 편지',
        title: '따뜻한 한마디',
        quote: copy.paid.album_sample_right_letter,
        photoIndex: 1,
      },
    ];
  }, [list, firstSeen]);
  const totalStories = useMemo(
    () => Math.max(1, list.reduce((acc, p) => acc + (p.shared && Array.isArray(p.month) ? p.month.length : p.latest ? 1 : 0), 0)),
    [list],
  );

  const handleCallParent = useCallback(() => {
    Linking.openURL('tel:').catch(() => {
      show({text: h.call_unavailable});
    });
  }, [show]);

  const handleCopyPrompt = useCallback(
    (text: string) => {
      copyText(text);
      show({text: h.prompt_copied});
    },
    [show],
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
        <Button kind="primary" size="dock" label={c.cheer.button} loading={sending} onPress={() => openCheerSheet('text', null)} buttonRef={cheerButton} />
      ) : null}
    </AudienceProvider>
  );
  const hasBottom = (!info || reachable.length > 0) && !big;
  const inline = cheerInline ? <View testID="child-home-cheer-inline">{bottom}</View> : null;
  const dock: DockProps | undefined = !hasBottom
    ? undefined
    : !info
      ? {primary: {label: c.cheer.button, onPress: () => {}, disabled: true, disabledReason: h.loading_reason}}
      : {primary: {label: c.cheer.button, onPress: () => openCheerSheet('text', null), loading: sending, buttonRef: cheerButton}};

  return (
    <View style={styles.flex}>
      <AudienceProvider value="child">
      <DsScreen
        variant="step"
        header={top}
        dock={dock}
        onViewport={vh => {
          emptyFold.onViewport(vh);
          cardsFold.onViewport(vh, vh + CARD_TAPE_OVER);
          monthFold.onViewport(vh);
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
            {dup ? <TitleDupNotice api={api} dup={dup} parents={list} onChanged={load} /> : null}
            {firstDay ? (
              <ChildHomeEmpty fold={emptyFold} action={inline} />
            ) : (
              <View style={styles.cards} onLayout={cardsFold.onBlock} testID="child-home-cards">
                {list.map((p, i) => (
                  <React.Fragment key={cardUnit(p)}>
                    <View
                      style={[styles.cardItem, cardsFold.gapStyle(unitKeys.indexOf(cardUnit(p)))]}
                      testID={`child-home-card-item-${i + 1}`}
                      onLayout={e => onUnitHeight(cardUnit(p), e.nativeEvent.layout.height)}>
                      <AnswerCard
                        parent={p}
                        withHeader={many}
                        voiceReply={voiceLetters ? voiceReplies[p.parentId] ?? null : null}
                        statusBadge={todayStamp.childToneBadge}
                        onSendMedia={reachable.length > 0 ? () => openCheerSheet(voiceLetters ? 'photo' : 'text', null) : undefined}
                        onCall={reachable.length > 0 ? handleCallParent : undefined}
                      />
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

            {/* B-5 모듈 2: 맞춤 대화 소재 칩 2~3개 (30일 JSON FK 매칭 · 복사 + 목소리에 넣기) */}
            {!firstDay && promptChips.length > 0 ? (
              <View style={styles.moduleBlock} testID="child-home-prompts">
                <Text role="bodyLg">{h.prompts_title}</Text>
                {promptChips.map(chip => (
                  <ConversationPromptChip
                    key={chip.key}
                    testID={`child-prompt-${chip.key}`}
                    promptText={chip.entry.callOpenerChip}
                    followUpHint={chip.entry.followUpHint}
                    copyLabel={h.prompt_copy}
                    useInVoiceLabel={h.prompt_use_voice}
                    onCopy={() => handleCopyPrompt(chip.entry.callOpenerChip)}
                    onUseInVoice={() => openCheerSheet('voice', chip.entry.callOpenerChip)}
                  />
                ))}
              </View>
            ) : null}

            {/* B-5 모듈 3: 주간 7일 3색 도트 타임라인 (스트릭·연속 압박 0%) */}
            {!firstDay && weekDays.length > 0 ? (
              <WeekFamilyStrip
                testID="child-home-week-strip"
                title={h.week_strip_title}
                legendPlay={h.week_legend_play}
                legendLetter={h.week_legend_letter}
                legendVoice={h.week_legend_voice}
                days={weekDays}
              />
            ) : null}

            {/* B-5 모듈 4: 월간 가족 소식지 PDF 미리보기 카드 */}
            {!firstDay && hasAnswer ? (
              <MonthlyGazettePreviewCard
                testID="child-home-gazette-entry"
                issueTitle={copy.paid.album_sample_issue}
                storyCount={totalStories}
                buttonRef={gazetteButton}
                onOpen={openGazette}
              />
            ) : null}

            {/* 기획 v2.1 Q2: '최근 한 달 고르신 것'(v6 동의 시 표시, 기존 MonthList 유지) */}
            {firstDay ? null : <MonthList parents={list} fold={monthFold.fold} />}
            {/* B안 Phase B4-A: 9:16 주간 가족 앨범 공유 카드 진입 */}
            {!firstDay && showWeeklyEntry ? (
              <WeeklyAlbumEntry testID="child-home-weekly-entry" buttonRef={weeklyButton} onOpen={openWeekly} />
            ) : null}
          </>
        )}
        {!info || (!firstDay && list.length === 0) ? inline : null}
      </DsScreen>
      </AudienceProvider>
      {voiceLetters ? (
        <ChildCheerSheet
          visible={sheet}
          api={api}
          targets={reachable}
          initialTab={sheetTab}
          voiceScriptPrompt={voiceScript}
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
      {gazetteMounted ? (
        <MonthlyGazetteSheet
          visible={gazetteOpen}
          issueTitle={copy.paid.album_sample_issue}
          cuts={gazetteCuts}
          onClose={() => setGazetteOpen(false)}
          onOpenPaid={openPaid}
          returnFocusRef={gazetteButton}
        />
      ) : null}
      {paidMounted ? (
        <PaidSheet api={api} visible={paidOpen} onClose={() => setPaidOpen(false)} returnFocusRef={gazetteButton} />
      ) : null}
    </View>
  );
}

// 모듈 1: 최근 답 카드(오늘 인사 배지 + 72×72 폴라로이드 + 질문 맥락 + 답 + 인라인 18바 파형 + 2열 3D 액션 바)
function AnswerCard({
  parent: p,
  withHeader,
  voiceReply = null,
  statusBadge,
  onSendMedia,
  onCall,
}: {
  parent: ChildParent;
  withHeader: boolean;
  voiceReply?: ResolvedParentVoiceReply | null;
  statusBadge: string;
  onSendMedia?: () => void;
  onCall?: () => void;
}) {
  const {fontScale} = useWindowDimensions();
  const compact = fontScale >= 1.5;
  const head = `${p.title}${c.title_suffix}`;
  const headShown = keepTail(head);
  const voiceBlock =
    p.shared && voiceReply ? (
      <View testID="child-home-voice-reply" style={styles.voiceReply}>
        <View style={styles.stitch} />
        <VoiceWavePlayerCard
          audience="child"
          sourceUri={voiceReply.url}
          durationMs={voiceReply.reply.durationMs}
          headingLabel={withTitle(c.voice_reply.card_title, p.title)}
          headingTestID="child-home-voice-reply-title"
          playLabel={c.voice_reply.play}
          pauseLabel={c.voice_reply.pause}
          loadingLabel={c.voice_reply.loading}
          errorLabel={c.voice_reply.play_failed}
          isNew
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

  const quickBar =
    onSendMedia && onCall && !withHeader ? (
      <View style={compact ? styles.quickCol : styles.quickRow} testID="child-home-quick-actions">
        <View style={styles.quickFlex}>
          <Button
            kind="primary"
            accent="blue"
            size="dock"
            label={h.action_send_media}
            onPress={onSendMedia}
            testID="child-home-send-media"
          />
        </View>
        <View style={styles.quickFlex}>
          <Button
            kind="secondary"
            size="dock"
            label={h.action_call}
            onPress={onCall}
            testID="child-home-call"
          />
        </View>
      </View>
    ) : null;

  const coreBody = (
    <>
      <View style={styles.cardHeadRow}>
        <Text role="sub" tone="muted">
          {headShown}
        </Text>
        <View style={styles.statusPill} testID="child-home-status-pill">
          <Text role="sub" tone="done">
            {statusBadge}
          </Text>
        </View>
      </View>

      <View style={compact ? styles.heroCol : styles.heroRow}>
        {compact ? null : (
          <PolaroidPhotoCard
            source={getBundledPhotoByIndex(0)}
            alt={p.latest.choiceLabel}
            compactThumb
            testID="child-home-thumb"
          />
        )}
        <View style={styles.heroCopy}>
          {p.latest.prompt ? (
            <Text role="sub" tone="muted" testID="child-home-prompt">
              {keepTail(p.latest.prompt)}
            </Text>
          ) : null}
          {/* R-21: answer 는 화면에 1개 — 어르신 한 분일 때만. 여러 분(withHeader)이면 행마다 answerRow */}
          <Text role={withHeader ? 'answerRow' : 'answer'}>{p.latest.choiceLabel}</Text>
          <Text role="body">{formatAnswerDate(p.latest.answeredDate)}</Text>
        </View>
      </View>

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
    </>
  );

  if (!voiceBlock && !quickBar) {
    return (
      <View testID="child-home-card" style={styles.card} accessible accessibilityLabel={summaryLabel}>
        <View style={styles.tape} />
        {coreBody}
      </View>
    );
  }
  return (
    <View testID="child-home-card" style={styles.card} accessibilityLabel={summaryLabel}>
      <View style={styles.tape} />
      <View accessible accessibilityLabel={summaryLabel} style={styles.cardSummary}>
        {coreBody}
      </View>
      {voiceBlock}
      {quickBar}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  cards: {gap: CARD_GAP, alignSelf: 'stretch'},
  cardItem: {gap: CARD_GAP, alignSelf: 'stretch'},
  moduleBlock: {alignSelf: 'stretch', gap: 10},
  centerText: {textAlign: 'center'},
  plain: {paddingVertical: 32, alignItems: 'center', gap: 8},
  card: {
    backgroundColor: ds.color.card,
    borderRadius: ds.radius.childCard + 12,
    borderWidth: 1.5,
    borderBottomWidth: ds.tactile.buttonLip.child,
    borderColor: ds.color.paperEdge,
    borderBottomColor: ds.color.cardLip,
    padding: 18,
    paddingTop: 24,
    gap: 8,
    marginTop: 8,
    boxShadow: ds.tactile.surfaceElevation.e1,
  },
  // 테이프: 장식(글자 없음)이라 고정 상자 예외(R-09)
  tape: {position: 'absolute', top: -10, alignSelf: 'center', width: 96, height: 24, backgroundColor: ds.deprecatedColor.tape, transform: [{rotate: '-3deg'}]},
  cardHeadRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6},
  statusPill: {backgroundColor: ds.color.doneSoft, borderRadius: ds.radius.row, paddingHorizontal: 10, paddingVertical: 3},
  heroRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
  heroCol: {flexDirection: 'column', gap: 8},
  heroCopy: {flex: 1, minWidth: 0, gap: 2},
  stitch: {borderTopWidth: 2, borderStyle: 'dashed', borderColor: ds.color.lineSoft, marginVertical: 6},
  starter: {gap: 4},
  cardSummary: {gap: 6},
  voiceReply: {alignSelf: 'stretch', gap: 8, marginTop: 2},
  quickRow: {flexDirection: 'row', gap: 8, marginTop: 4},
  quickCol: {flexDirection: 'column', gap: 8, marginTop: 4},
  quickFlex: {flex: 1, minWidth: 0},
});

/** 하단 버튼 자리에 그릴 것이 있는지(받기 전 = 비활성 버튼, 연결된 분이 있으면 응원) */
function hasBottomContent(info: ChildSummary | null | undefined, reachable: number): boolean {
  return !info || reachable > 0;
}
