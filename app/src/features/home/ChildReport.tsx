import React, {useCallback, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import {LayoutChangeEvent, Pressable, StyleSheet, View, type ViewStyle} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import type {ChildParams} from '../../app/ChildStack';
import {TopBar} from '../../ui/TopBar';
import {Screen} from '../../ui/Screen';
import {AudienceProvider, Heading, MoreBand, SignPair, StateView, Text, type ButtonHandle} from '../../ui/ds';
import {useKeyedFold} from '../../ui/useKeyedFold';
import {ds} from '../../ui/ds/roles';
import {appCopy, copy, withTitle} from '../../copy/copy';
import type {HistoryItem, ParentHistory} from '../types';
import {formatAnswerDate} from './formatDate';
import {BrandSymbol} from '../../ui/assets/brandSymbol';
import {useAnswerHistory, useApi} from '../../shared/useChildData';
import {PaidSheet} from './PaidSheet';
import {ExpiryVaultBanner} from './ExpiryVaultBanner';
import {MonthlyGazettePreviewCard, MonthlyGazetteSheet, type GazetteStoryCut} from './MonthlyGazetteSheet';
import {evaluateExpiryVaultBanner, resolveExpiryCandidateFromHistory} from '../../shared/expiryVaultBanner';
import {track} from '../track';
import {keepTail} from '../../lib/keepTail';
import {isFeatureOn, subscribeFeatures} from '../../lib/features';
import {buildWeeklyAlbumCard, weeklySourcesFromHistory} from '../../shared/weeklyAlbumCard';
import {WeeklyAlbumCardSheet, WeeklyAlbumEntry} from './WeeklyAlbumCard';

const c = copy.child;
const p = c.past;
const UNIT_GAP = 16; // 예전 본문 간격(옛 Screen bodyPadding.gap) — 보조 줄·묶음·주제 행 사이
const ROW_GAP = 8; // 예전 묶음 안 간격(머리글–목록, 카드 사이)

/**
 * N62 접힘 단위 이름(R-15): 보조 줄 · (어르신이 여럿이면) 호칭 머리글 · 카드 하나씩(나누지 않음·답 없음이면 안내 한 줄) · 영구 보관함 행.
 * 머리글은 다음 단위와 붙여 민다(glue). 첫 카드(또는 안내)는 밀지 않는다(from — 밀면 첫 화면에 보조 줄만 남는다).
 */
export function pastFoldPlan(list: readonly ParentHistory[], many: boolean, topic: boolean) {
  const keys = ['sub'];
  const glue: number[] = [];
  let row = 0;
  for (const h of list) {
    if (many) {
      glue.push(keys.length);
      keys.push(`head-${h.parentId}`);
    }
    if (h.shared && h.items.length) {
      h.items.forEach(() => keys.push(`row-${row++}`));
    } else {
      keys.push(`note-${h.parentId}`);
    }
  }
  if (topic) {
    keys.push('topic');
  }
  return {keys, glue, from: many ? 3 : 2};
}

type UnitApi = {on: (key: string, extra?: number) => (e: LayoutChangeEvent) => void; gap: (key: string) => ViewStyle | undefined; push: (key: string) => number};

export type ChildReportProps = {
  /** 테스트·외부 연동용 기준 시각(ms). 생략 시 현재 시각(Date.now) */
  nowMs?: number;
  /** 테스트·미디어 보관 메타 연동용 만료 잔여 일수 직접 지정(1~7일 때 D-7 배너 노출) */
  expiryDaysRemaining?: number | null;
};

// C5 지난 답 v4(부품만 ui/ds): 어르신별 최근 30일 고른 답, 최신순. 날짜 카드 = 날짜 · 짧은 질문 한 줄 + 두 칸 나란히
// (C-4 안 1, D-4 2026-11-24 — 시안 docs/design/2026-11-24-d2-d3-c4/c4-child-history.html): A 왼쪽·B 오른쪽, 고른 칸만 노랑 팻말.
// 팻말이 카드마다 하나라 R-22 '화면당 1개'의 예외 자리(child-past-list > child-past-item, testUtils/designRules.R22_LIST_EXEMPT).
// 빈 날·개수·빈도·연속 집계 없음, 페이지 나눔 없음. 어르신이 2명 이상이면 호칭 머리글로 나누고 제목은 "지난 답".
export function ChildReport(props?: ChildReportProps) {
  const nowMs = props?.nowMs;
  const expiryDaysRemaining = props?.expiryDaysRemaining;
  const navigation = useNavigation<NativeStackNavigationProp<ChildParams>>();
  const {info, error, loading, load} = useAnswerHistory();
  const list = useMemo(() => info ?? [], [info]);
  const many = list.length > 1;
  const title = many ? p.title_many : withTitle(p.title, list[0]?.title ?? '부모님');
  const anyShared = list.length === 0 || list.some(x => x.shared);
  const api = useApi();
  const [paidOpen, setPaidOpen] = useState(false);
  const [paidOrigin, setPaidOrigin] = useState<'topic' | 'expiry' | 'gazette'>('topic');
  const [gazetteOpen, setGazetteOpen] = useState(false);
  const [weeklyOpen, setWeeklyOpen] = useState(false);
  const [weeklyMounted, setWeeklyMounted] = useState(false);
  const openWeekly = () => {
    setWeeklyMounted(true);
    setWeeklyOpen(true);
  };
  const topicRef = useRef<React.ComponentRef<typeof View>>(null);
  const expiryButtonRef = useRef<ButtonHandle | null>(null);
  const gazetteButtonRef = useRef<ButtonHandle | null>(null);
  const weeklyButton = useRef<ButtonHandle | null>(null);
  const openPaidFromTopic = useCallback(() => {
    setPaidOrigin('topic');
    setPaidOpen(true);
  }, []);
  const openPaidFromExpiry = useCallback(() => {
    setPaidOrigin('expiry');
    setPaidOpen(true);
  }, []);
  const openPaidFromGazette = useCallback(() => {
    setPaidOrigin('gazette');
    setPaidOpen(true);
  }, []);
  const gazetteCuts = useMemo<GazetteStoryCut[]>(() => {
    const items = list.flatMap(parent => (parent.shared ? parent.items : [])).slice(0, 4);
    if (items.length === 0) {
      return [
        {key: 'default-1', dateLabel: '이번 달', title: '우리 집 가족 이야기', quote: copy.paid.album_sample_left_quote, photoIndex: 0},
        {key: 'default-2', dateLabel: '가족 편지', title: '따뜻한 한마디', quote: copy.paid.album_sample_right_letter, photoIndex: 1},
      ];
    }
    return items.map((it, idx) => ({
      key: `${it.answeredDate}-${idx}`,
      dateLabel: formatAnswerDate(it.answeredDate),
      title: it.choiceLabel,
      quote: it.promptShort,
      photoIndex: idx % 3,
    }));
  }, [list]);
  const weeklyCardOn = useSyncExternalStore(subscribeFeatures, () => isFeatureOn('weeklyAlbumCard'), () => isFeatureOn('weeklyAlbumCard'));
  const weeklyCard = useMemo(() => buildWeeklyAlbumCard(weeklySourcesFromHistory(list)), [list]);
  const expiryBanner = useMemo(() => {
    if (expiryDaysRemaining !== undefined) {
      const sharedList = list.filter(h => h.shared);
      if (sharedList.length === 0) {
        return evaluateExpiryVaultBanner(null);
      }
      return evaluateExpiryVaultBanner({
        daysRemaining: expiryDaysRemaining,
        parentTitle: many ? null : sharedList[0]?.title ?? null,
      });
    }
    const candidate = resolveExpiryCandidateFromHistory(list, nowMs);
    if (!candidate) {
      return evaluateExpiryVaultBanner(null);
    }
    return evaluateExpiryVaultBanner({
      daysRemaining: candidate.daysRemaining,
      parentTitle: candidate.parentTitle,
    });
  }, [expiryDaysRemaining, list, many, nowMs]);
  // AC-05: 지난 답을 받아 보여 준 때, 화면에 들어올 때마다 한 번(child_report_viewed, 속성 없음)
  const loaded = !!info;
  useFocusEffect(
    useCallback(() => {
      if (loaded) {
        track(api, 'child_report_viewed');
      }
    }, [loaded, api]),
  );

  const showList = !(error && !info) && !(loading && !info) && !(!many && list[0] && !list[0].shared) && !(!many && !list[0]?.items.length);
  const showTopic = !!info && anyShared && !error;
  // N62: 옛 Screen 흐림이 첫 화면 끝 카드를 갈랐다(360×780 100%에서도 보기 칸이 탭 막대에 잘림). C5 리뷰 L3(11-20)는 v4 목록 틀까지 미뤘으나
  // #418 결정(부모 지난 날 지금 적용)에 맞춰 카드 단위 접힘 + 공용 띠. 탭 안이라 띠 아래 여백은 0(useMoreBandInset 이 탭을 안다)
  const plan = useMemo(() => pastFoldPlan(showList ? info ?? [] : [], many, showList && showTopic), [showList, info, many, showTopic]);
  const {fold, onUnit, onBodyArea} = useKeyedFold(plan.keys, plan.from, false, plan.glue);
  const unit: UnitApi = {
    on: onUnit,
    gap: key => fold.gapStyle(plan.keys.indexOf(key)),
    push: key => (fold.push && fold.push.index === plan.keys.indexOf(key) ? fold.push.space : 0),
  };
  const topicRow =
    info && anyShared && !error ? (
      <Pressable
        ref={topicRef}
        testID="child-past-topic"
        style={({pressed}) => [styles.topic, pressed ? styles.topicPressed : null]}
        accessibilityRole="button"
        accessibilityLabel={`${p.topic}, ${p.topic_badge}`}
        onPress={openPaidFromTopic}>
        <Text role="bodyLg" style={styles.topicLabel}>
          {p.topic}
        </Text>
        <View style={styles.badge}>
          <Text role="sub">{p.topic_badge}</Text>
        </View>
      </Pressable>
    ) : null;

  let body: React.ReactNode;
  if (error && !info) {
    body = <StateView testID="child-past-error" kind="error" title={error.title} body={error.body || undefined} action={{label: error.button, onPress: load}} />;
  } else if (loading && !info) {
    body = <StateView kind="loading" title={appCopy.loading} />;
  } else if (!many && list[0] && !list[0].shared) {
    body = <EmptyState text={c.not_shared} />;
  } else if (!many && !(list[0]?.items.length)) {
    body = <EmptyState text={c.no_answer} />;
  } else {
    let row = 0;
    body = (
      <View testID="child-past-fold" onLayout={fold.onBlock}>
        <View testID="child-past-unit-sub" onLayout={onUnit('sub')} style={unit.gap('sub')}>
          <Text role="sub" tone="muted">
            {p.sub}
          </Text>
        </View>
        {list.map(x => {
          const start = row;
          row += x.shared ? x.items.length : 0;
          return <ParentSection key={x.parentId} history={x} header={many} start={start} unit={unit} />;
        })}
        {topicRow ? (
          <View testID="child-past-unit-topic" onLayout={onUnit('topic')} style={[styles.unitGap, unit.gap('topic')]}>
            {topicRow}
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <Screen
      // N62: 제목 끝 두 어절을 붙인다(360×780 200% "엄마의 지난 / 날" 방지)
      top={<TopBar title={keepTail(title)} settingsLabel={copy.settings.open} onSettings={() => navigation.navigate('Settings')} />}
      // 띠·본문 영역 재기는 늘 단다(리뷰): 본문 영역은 불러오는 중에 한 번 재지고 크기가 같으면 다시 안 온다 — 목록일 때만 달면 접힘 창을 못 받는다
      moreBand={<MoreBand />}
      onBodyArea={onBodyArea}>
      <AudienceProvider value="child">
        <View testID="child-past" />
        {error && info ? (
          <View accessibilityLiveRegion="polite">
            <Text role="body">{error.title}</Text>
          </View>
        ) : null}
        {/* Studio OS v5 Wave 5 Stage 2: D-7 만료 임박 시 지난 날 상단에서 1탭으로 영구 보관함 PaidSheet 진입(child-past-fold 밖 배치로 접힘·R-22 보존) */}
        {expiryBanner.visible && showTopic ? (
          <ExpiryVaultBanner model={expiryBanner} buttonRef={expiryButtonRef} onOpenPaid={openPaidFromExpiry} />
        ) : null}
        {body}
        {/* AC-01: 가족 영구 보관함 · 월간 앨범 행('곧 유료' 배지, AC-09)을 누르면 C6 영구 보관함 시트. 목록이면 접힘 마지막 단위 안에 둔다 */}
        {showList ? null : topicRow}
        {/* B-5 월간 가족 소식지 PDF 미리보기 진입(child-past-fold 밖 배치로 접힘·R-22 보존) */}
        {showTopic && showList ? (
          <View style={styles.gazetteWrap}>
            <MonthlyGazettePreviewCard
              testID="child-past-gazette-entry"
              issueTitle={copy.paid.album_sample_issue}
              storyCount={list.reduce((sum, x) => sum + (x.shared ? x.items.length : 0), 0)}
              buttonRef={gazetteButtonRef}
              onOpen={() => setGazetteOpen(true)}
            />
          </View>
        ) : null}
        {/* B안 Phase B4-A: 9:16 주간 가족 앨범 공유 카드 진입(child-past-fold 밖 배치로 기존 접힘 단위·R-22 구조 100% 보존) */}
        {weeklyCardOn && showTopic ? (
          <WeeklyAlbumEntry testID="child-past-weekly-entry" buttonRef={weeklyButton} onOpen={openWeekly} />
        ) : null}
      </AudienceProvider>
      <PaidSheet
        api={api}
        visible={paidOpen}
        onClose={() => setPaidOpen(false)}
        returnFocusRef={paidOrigin === 'expiry' ? expiryButtonRef : paidOrigin === 'gazette' ? gazetteButtonRef : topicRef}
      />
      <MonthlyGazetteSheet
        visible={gazetteOpen}
        issueTitle={copy.paid.album_sample_issue}
        cuts={gazetteCuts}
        onClose={() => setGazetteOpen(false)}
        onOpenPaid={openPaidFromGazette}
        returnFocusRef={gazetteButtonRef}
      />
      {weeklyMounted ? (
        <WeeklyAlbumCardSheet visible={weeklyOpen} card={weeklyCard} onClose={() => setWeeklyOpen(false)} returnFocusRef={weeklyButton} />
      ) : null}
    </Screen>
  );
}

// 빈·보여 주지 않는 중: C4 와 같은 심볼(72) + 가운데 글자(C5_history)
function EmptyState({text}: {text: string}) {
  return (
    <View testID="child-past-empty" style={styles.empty}>
      <BrandSymbol size={72} />
      <Text role="bodyLg" style={styles.centerText}>
        {text}
      </Text>
    </View>
  );
}

// 접힘 단위로 펼친 묶음(N62): 머리글·안내는 감싸는 단위, 카드는 목록(child-past-list)의 직계 그대로 두고 카드 자체를 잰다(R-22 예외 구조).
// 예전 간격(묶음 위 16, 머리글–목록·카드 사이 8)은 단위 위 여백으로 — 카드는 marginTop(잴 때 extra 로 더함)
function ParentSection({history: h, header, start, unit}: {history: ParentHistory; header: boolean; start: number; unit: UnitApi}) {
  const head = `head-${h.parentId}`;
  const note = `note-${h.parentId}`;
  return (
    <>
      {header ? (
        <View testID={`child-past-unit-${head}`} onLayout={unit.on(head)} style={[styles.unitGap, unit.gap(head)]}>
          <Heading level={2}>{h.title}</Heading>
        </View>
      ) : null}
      {!h.shared || h.items.length === 0 ? (
        <View testID={`child-past-unit-${note}`} onLayout={unit.on(note)} style={[header ? styles.rowGap : styles.unitGap, unit.gap(note)]}>
          <Text role="body">{!h.shared ? c.not_shared : c.no_answer}</Text>
        </View>
      ) : (
        <View testID="child-past-list">
          {h.items.map((it, i) => {
            const key = `row-${start + i}`;
            const base = i === 0 && !header ? UNIT_GAP : ROW_GAP;
            return <Row key={`${h.parentId}-${it.answeredDate}-${it.choiceLabel}`} item={it} top={base + unit.push(key)} onLayout={unit.on(key, base)} />;
          })}
        </View>
      )}
    </>
  );
}

function Row({item, top, onLayout}: {item: HistoryItem; top: number; onLayout: (e: LayoutChangeEvent) => void}) {
  const date = formatAnswerDate(item.answeredDate);
  const q = item.promptShort;
  const label = p.row_a11y.split('{날짜}').join(date).split('{질문}').join(q).split('{답}').join(item.choiceLabel);
  // 카드 한 줄로 읽는다(날짜·질문·고른 답). 빈 날은 서버가 주지 않아 카드가 없다(11-18 U6)
  return (
    <View testID="child-past-item" style={[styles.row, {marginTop: top}]} onLayout={onLayout} accessible accessibilityLabel={label}>
      <Text role="sub" tone="muted">
        {`${date}\u00A0· ${keepTail(q)}`}
      </Text>
      <SignPair optionA={item.optionA} optionB={item.optionB} chosen={item.choiceLabel} readLabel={item.choiceLabel} testID="child-past-pair" />
    </View>
  );
}

const CARD_PAD_X = 16;

const styles = StyleSheet.create({
  flex: {flex: 1},
  centerText: {textAlign: 'center'},
  empty: {alignItems: 'center', gap: 8, paddingVertical: 32},
  unitGap: {paddingTop: UNIT_GAP},
  rowGap: {paddingTop: ROW_GAP},
  row: {gap: 8, backgroundColor: ds.color.card, borderRadius: ds.radius.childCard + 8, borderWidth: 1.5, borderBottomWidth: ds.tactile.buttonLip.child, borderColor: ds.color.paperEdge, borderBottomColor: ds.color.cardLip, paddingTop: 14, paddingBottom: 16, paddingHorizontal: CARD_PAD_X, boxShadow: ds.tactile.surfaceElevation.e1},
  topic: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, backgroundColor: ds.color.paperSoft, borderRadius: ds.radius.card + 8, borderWidth: 1.5, borderBottomWidth: 3.5, borderColor: ds.color.line, borderBottomColor: ds.color.cardLip, padding: 16, marginTop: 8, minHeight: ds.touch.child.min},
  topicLabel: {flexGrow: 1, flexShrink: 1, flexBasis: 140},
  topicPressed: {backgroundColor: ds.color.actionSoft},
  badge: {backgroundColor: ds.color.noticeSoft, borderRadius: ds.radius.chip, paddingHorizontal: 10, paddingVertical: 2},
  gazetteWrap: {marginTop: 12, alignSelf: 'stretch'},
});
