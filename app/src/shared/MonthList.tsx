import React, {useMemo, useRef} from 'react';
import {StyleSheet, View, type LayoutChangeEvent, type ViewStyle} from 'react-native';
import {Heading, Text} from '../ui/ds';
import {ds} from '../ui/ds/roles';
import {useFoldGap} from '../ui/ds/useFoldGap';
import {copy} from '../copy/copy';
import {formatAnswerDate} from '../lib/childFormat';
import {keepTail} from '../lib/keepTail';
import type {ChildParent, MonthItem} from '../features/types';

const m = copy.child.home.month;

/** '최근 한 달 고르신 것'을 보일 어르신만(서버 0068 month 키가 있는 분 = v6 이상 동의). 없으면 빈 배열 → 목록을 그리지 않는다 */
export function monthParents(parents: ChildParent[]): (ChildParent & {month: MonthItem[]})[] {
  return parents.filter((p): p is ChildParent & {month: MonthItem[]} => p.shared && Array.isArray(p.month));
}

// 접힘 단위(R-15, N53): 제목 · [호칭 머리] · 행(빈 목록이면 빈 문구) · 안내 줄. 간격은 부모 gap 대신 단위 위 여백(pad)이라
// 단위 높이만 쌓아도 위치가 맞는다(useFoldGap 은 높이 + 같은 간격으로 쌓는다). 모양은 예전 gap(목록 12·분 묶음 안 8)과 같다.
// glue = 다음 단위와 붙여 민다(제목·호칭 머리만 첫 화면 끝에 남지 않게, PR #83 재확인 L9 와 같은 규칙)
const LIST_GAP = 12;
const GROUP_GAP = 8;
type MonthUnit = {key: string; pad: number; glue: boolean};

export function monthUnits(parents: ChildParent[]): MonthUnit[] {
  const shown = monthParents(parents);
  if (!shown.length) {
    return [];
  }
  const many = parents.length > 1;
  const units: MonthUnit[] = [{key: 'title', pad: 0, glue: true}];
  for (const p of shown) {
    let pad = LIST_GAP; // 분 묶음의 첫 단위는 목록 간격, 묶음 안은 8
    if (many) {
      units.push({key: `head-${p.parentId}`, pad, glue: true});
      pad = GROUP_GAP;
    }
    if (!p.month.length) {
      units.push({key: `empty-${p.parentId}`, pad, glue: false});
    }
    p.month.forEach((_, i) => {
      units.push({key: `row-${p.parentId}-${i}`, pad: i === 0 ? pad : GROUP_GAP, glue: false});
    });
  }
  units.push({key: 'expire', pad: LIST_GAP, glue: false});
  return units;
}

/** MonthList 에 넘기는 접힘 손잡이(useMonthFold 가 만든다). 없으면 접힘 맞춤 없이 같은 모양(어르신 미리보기 P13 기기 틀 안) */
export type MonthFold = {
  onBlock: (e: LayoutChangeEvent) => void;
  onUnit: (key: string, h: number) => void;
  gapStyle: (i: number) => ViewStyle | undefined;
};

/**
 * 한 달 목록 접힘 맞춤(R-15, N53). 에뮬레이터 150%: 320×640 은 제목이, 360×780 은 첫 행의 여쭤볼 거리 줄이 '더 있음' 띠에 반쯤 걸쳤다.
 * onViewport 에는 DsScreen onViewport(본문 영역 − 띠)를 그대로 넘긴다. 목록(MonthList 바깥 View)은 본문의 바로 아래 자식이어야 한다.
 * 목록이 첫 화면 밖에서 시작하면(위 카드 접힘이 민 경우 포함) 밀지 않는다(foldPush). 한 화면보다 큰 행도 밀지 않는다.
 * 넘치지 않는 화면에서 띠 자리에 걸쳐 없던 넘침을 만드는 경우(P1c 리뷰 I1)는 fitBottom 없이 둔다: 목록이 내용 끝이고 아래 여백
 * (Dock 없음 28 + 내비 여백, 큰 글자 자녀 홈) ≥ 띠 24 라 다 들어가는 내용의 끝은 접힘 기준 위다. Dock 이 있으면(아래 여백 24) '더 있음'
 * 판정 여유 MORE_SLACK(4) 안에서만 마지막 단위(안내 줄)가 4 이하로 걸칠 수 있다 — 카드 접힘(cardsFold)과 같은 범위로 받아들인다.
 */
export function useMonthFold(parents: ChildParent[]) {
  const sig = monthUnits(parents)
    .map(u => (u.glue ? `*${u.key}` : u.key))
    .join('|');
  const keys = useMemo(() => (sig ? sig.split('|').map(k => k.replace(/^\*/, '')) : []), [sig]);
  const glue = useMemo(() => (sig ? sig.split('|').flatMap((k, i) => (k.startsWith('*') ? [i] : [])) : []), [sig]);
  const fold = useFoldGap(keys.length, 0, 0, glue);
  const hs = useRef<Record<string, number>>({});
  const handle: MonthFold = {
    onBlock: fold.onBlock,
    // 단위 이름으로 모아 지금 순서대로 넘긴다(행이 늘거나 줄어도 번호가 어긋나지 않게 — 자녀 홈 카드 단위와 같은 방식)
    onUnit: (key, h) => {
      hs.current[key] = h;
      const list = keys.map(k => hs.current[k]);
      if (list.length && list.every(x => x !== undefined)) {
        fold.onHeights(list as number[]);
      }
    },
    gapStyle: fold.gapStyle,
  };
  return {onViewport: fold.onViewport, fold: handle};
}

// 자녀 홈 '최근 한 달 고르신 것'(기획 v2.1 Q2, 콘텐츠 갈래 설계서 4절 W4). 자녀 C4 와 어르신 미리보기 P13(Q13)이 같이 쓴다(기능 간 import 대신 shared).
// - 사실 목록: 날짜 · 짧은 질문 / 고르신 보기. 서버 순서(날짜 내림차순) 그대로 — 다시 정렬·묶음·세기 없음, 숫자는 날짜뿐(Q3).
// - 답마다 '여쭤볼 거리' 한 줄(있을 때만, 그 답 바로 아래 — 리드 권장안, 오너 디자인 질문 5번 대기). 화면에는 '› 문장', 읽기는 '여쭤볼 거리, 문장'.
// - 어르신이 두 분 이상이면 분마다 호칭 머리 + 각자 목록(섞이면 오표시, dev-server-notes §1). 빈 목록은 '고르신 것이 여기 모여요'.
// - 날짜 표기는 기존 지난 답 카드와 같은 formatAnswerDate(오너 질문 1번 대기).
// - 행은 누르는 것이 아니다(accessible 한 덩어리, 역할 없음). 말줄임 없음 — 큰 글자 200%에서도 줄바꿈.
export function MonthList({parents, testID = 'month-list', fold}: {parents: ChildParent[]; testID?: string; fold?: MonthFold}) {
  const shown = monthParents(parents);
  if (!shown.length) {
    return null;
  }
  const many = parents.length > 1;
  const units = monthUnits(parents);
  const unit = (key: string, child: React.ReactNode) => {
    const i = units.findIndex(u => u.key === key);
    return (
      <View
        key={key}
        testID={`month-unit-${i}`}
        style={[{paddingTop: units[i].pad}, fold?.gapStyle(i)]}
        onLayout={fold ? e => fold.onUnit(key, e.nativeEvent.layout.height) : undefined}>
        {child}
      </View>
    );
  };
  return (
    <View testID={testID} style={styles.wrap} onLayout={fold?.onBlock}>
      {/* N51: 200%에서 "최근 한 달 고르신 / 것" → 끝 두 어절을 붙인다 */}
      {unit('title', <Heading level={2}>{keepTail(m.title)}</Heading>)}
      {shown.map(p => (
        <View key={`month-${p.parentId}`} testID="month-parent">
          {many
            ? unit(
                `head-${p.parentId}`,
                // #298 QA-1 L2: 분마다 머리는 머리글 — 화면 읽기가 분 단위로 건너뛸 수 있게
                <Text role="sub" tone="muted" accessibilityRole="header">
                  {p.title}
                </Text>,
              )
            : null}
          {p.month.length
            ? // 같은 날·같은 보기가 둘일 수 있어(질문이 다름) 순서까지 키에 넣는다. 목록은 서버 순서 그대로라 순서가 곧 자리다
              p.month.map((it, i) => unit(`row-${p.parentId}-${i}`, <MonthRow item={it} who={many ? p.title : null} />))
            : unit(
                `empty-${p.parentId}`,
                <Text role="body" testID="month-empty">
                  {m.empty}
                </Text>,
              )}
        </View>
      ))}
      {unit(
        'expire',
        <Text role="sub" tone="muted">
          {keepTail(m.expire_note)}
        </Text>,
      )}
    </View>
  );
}

function MonthRow({item, who}: {item: MonthItem; who: string | null}) {
  const date = formatAnswerDate(item.answeredDate);
  const label = [who, date, item.promptShort, item.choiceLabel, item.care ? `${m.care_label}, ${item.care}` : null].filter(Boolean).join(', ');
  return (
    <View testID="month-row" accessible accessibilityLabel={label} style={styles.row}>
      {/* N52: '·'는 날짜에 붙여(NBSP) 줄 첫머리로 가지 않게 */}
      <Text role="body" tone="muted">
        {`${date}\u00A0· ${keepTail(item.promptShort)}`}
      </Text>
      <Text role="answerRow">{item.choiceLabel}</Text>
      {item.care ? (
        <Text role="body" testID="month-care">
          {`${m.care_mark} ${keepTail(item.care)}`}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {alignSelf: 'stretch', marginTop: 8}, // 단위 사이 간격은 단위 위 여백(monthUnits pad)
  row: {backgroundColor: ds.color.card, borderRadius: ds.radius.row, padding: 16, gap: 4},
});
