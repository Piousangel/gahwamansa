// N60(12-18): P15 지난 날 목록·P16 한 날 — 옛 Screen 흐림이 첫 화면 끝 카드·마지막 줄을 가르던 것(R-15)과
// 좁은 글 칸에서 "12월/18일/금요일"·"고르신/답"으로 갈리던 것. 에뮬레이터 실측 docs/team/qa/evidence/2026-12-18-n60-history.
import {StyleSheet} from 'react-native';
import {act, fireEvent, screen, waitFor} from '@testing-library/react-native';
import {createFakeApi} from '../src/features/fakeApi';
import type {HistoryDay} from '../src/api/contract/history';
import {renderParentScreen} from '../testUtils/parentScreen';
import {MORE_BAND_H} from '../src/ui/ds/MoreBand';
import {press} from '../testUtils/flow';
import {stackDayCard} from '../src/features/course/HistoryScreen';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({width: 360, height: 780, scale: 3, fontScale: mockFontScale}),
}));
afterEach(() => {
  mockFontScale = 1;
});

const day = (date: string, keyword: string, a: string, b: string, pick: string | null): HistoryDay => ({
  session_date: date,
  day_index: 1,
  completed: true,
  photo: {caption: `${keyword} 사진`, image_url: 'https://example.test/x.jpg', keyword},
  question: {prompt: null, option_a: a, option_b: b},
  choice_label: pick,
});
const days = [
  day('2026-12-18', '느티나무', '봄', '가을', '봄'),
  day('2026-12-17', '시장', '시장 구경', '공원 산책', '시장 구경'),
  day('2026-12-16', '라디오', '라디오 듣기', '텔레비전 보기', null),
  day('2026-12-14', '국수', '국수', '수제비', '수제비'),
];

const ids = (re: RegExp) => screen.UNSAFE_root.findAll(n => typeof n.type === 'string' && re.test(n.props?.testID ?? '')).map(n => n.props.testID as string);
const flat = (id: string) => (StyleSheet.flatten(screen.getByTestId(id).props.style) ?? {}) as Record<string, unknown>;
const mt = (id: string) => (flat(id).marginTop as number | undefined) ?? 0;
const lay = (id: string, h: number) => fireEvent(screen.getByTestId(id), 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 312, height: h}}});
async function layFold(block: string, area: number, hs: Record<string, number>, re: RegExp) {
  await act(async () => {
    lay('screen-body-area', area);
    lay(block, 0);
    ids(re).forEach(id => lay(id, hs[id] ?? 100));
  });
}

async function openList() {
  await renderParentScreen({route: 'History', api: createFakeApi({linked: true, consented: true, parentDays: days}), ready: 'history-item-2026-12-18'});
}

describe('P15 지난 날 목록', () => {
  test('접힘 단위 = 보조 줄 + 카드 하나씩(최신이 위)', async () => {
    await openList();
    expect(ids(/^history-unit-/)).toEqual(['history-unit-sub', 'history-unit-2026-12-18', 'history-unit-2026-12-17', 'history-unit-2026-12-16', 'history-unit-2026-12-14']);
  });

  test('첫 화면 끝에 걸친 카드는 통째로 민다(예전엔 흐림이 카드를 갈랐다) — 첫 카드는 밀지 않는다', async () => {
    await openList();
    // 보조 40 · 카드 200 · 카드 200(240~440 이 접힘 400 − 24 = 376 에 걸림)
    await layFold('history-fold', 400, {'history-unit-sub': 40, 'history-unit-2026-12-18': 200, 'history-unit-2026-12-17': 200}, /^history-unit-/);
    expect(mt('history-unit-2026-12-17')).toBe(400 - MORE_BAND_H - 240 + 1);
    expect(mt('history-unit-2026-12-18')).toBe(0);
    // 첫 카드가 걸쳐도 밀지 않는다(밀면 첫 화면에 보조 줄만 남는다)
    await layFold('history-fold', 200, {'history-unit-sub': 40, 'history-unit-2026-12-18': 200}, /^history-unit-/);
    expect(mt('history-unit-2026-12-18')).toBe(0);
  });

  test('흐림 대신 공용 \'더 있음\' 띠(R-19)', async () => {
    await openList();
    const body = screen.getByTestId('screen-body');
    await act(async () => {
      fireEvent(body, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 312, height: 400}}});
      fireEvent(body, 'contentSizeChange', 312, 1200);
    });
    expect(screen.getByTestId('screen-more-band', {includeHiddenElements: true})).toBeTruthy();
    expect(screen.queryByTestId('screen-more', {includeHiddenElements: true})).toBeNull();
  });

  test('100%: 카드는 예전처럼 가로(사진 · 글 · 화살표)', async () => {
    await openList();
    expect(flat('history-item-2026-12-18').flexDirection).toBe('row');
    expect(screen.queryByTestId('history-card-head-2026-12-18')).toBeNull();
  });

  test('글 칸이 좁으면(360dp 200%) 사진·화살표 줄 아래에 글을 온 폭으로(글 칸이 좁아 "12월/18일/금요일"이 되던 것)', async () => {
    mockFontScale = 2;
    await openList();
    expect(flat('history-item-2026-12-18').flexDirection).toBe('column');
    expect(screen.getByTestId('history-card-head-2026-12-18')).toBeTruthy();
  });

  test('세로 카드 기준은 큰 글자 문턱이 아니라 글 칸 폭(날짜 "12월 18일"이 한 줄에 드는가) — 에뮬레이터 실측 조합', () => {
    expect(stackDayCard(360, 1)).toBe(false); // 글 칸 132 ≥ 99: "12월 18일 / 금요일"(실측)
    expect(stackDayCard(360, 1.2999999523162842)).toBe(false); // 130%(Android float): 128.7 — "12월 18일 / 금요일"(실측)
    expect(stackDayCard(360, 1.5)).toBe(true); // 150%: 148.5 > 132
    expect(stackDayCard(360, 2)).toBe(true); // "12월/18일/금요일"(실측)
    expect(stackDayCard(320, 1)).toBe(true); // 글 칸 92 < 99
    expect(stackDayCard(412, 1.5)).toBe(false); // 큰 휴대폰 150%: 글 칸 184
  });
  // 목록 카드의 '고르신 답'은 두 낱말뿐이라 keepTail 이 붙이지 않는다(붙이면 꺾일 곳이 없다) — 세로 카드가 온 폭을 줘서 한 줄에 든다
});

describe('P16 한 날', () => {
  async function openDay() {
    await openList();
    await press('12월 18일 금요일, 고르신 답 봄, 낱말 느티나무');
    await waitFor(() => screen.getByTestId('history-day-fold'));
  }

  test('접힘 단위 = 사진(+ AI가 만든 그림) · 고른 답 · 낱말 — 사진과 그 표시는 떨어지지 않는다', async () => {
    await openDay();
    expect(ids(/^history-day-unit-/)).toEqual(['history-day-unit-photo', 'history-day-unit-chosen', 'history-day-unit-word']);
    expect(screen.getByTestId('history-day-unit-photo').findAll(n => n.props.children === 'AI가 만든 그림').length).toBeGreaterThan(0);
  });

  test('마지막 낱말 줄이 첫 화면 끝에 걸치면 통째로 민다(예전엔 화면 끝에서 반쯤 잘렸다), 사진은 밀지 않는다', async () => {
    await openDay();
    // 사진 380 · 고른 답 136(380~516) · 낱말 116(516~632)이 접힘 560 − 24 = 536 에 걸림
    await layFold('history-day-fold', 560, {'history-day-unit-photo': 380, 'history-day-unit-chosen': 136, 'history-day-unit-word': 116}, /^history-day-unit-/);
    expect(mt('history-day-unit-word')).toBe(560 - MORE_BAND_H - 516 + 1);
    expect(mt('history-day-unit-chosen')).toBe(0);
    await layFold('history-day-fold', 300, {'history-day-unit-photo': 380}, /^history-day-unit-/);
    expect(mt('history-day-unit-photo')).toBe(0);
  });

  test('질문 이름표도 끝 두 낱말을 붙인다("봄과 가을 중 고르신 / 답" 방지)', async () => {
    await openDay();
    const raw = screen.UNSAFE_root.findAll(n => typeof n.type === 'string' && typeof n.props.children === 'string' && n.props.children.startsWith('봄과 가을 중'));
    expect(raw.length).toBeGreaterThan(0);
    raw.forEach(n => expect(n.props.children.endsWith('고르신\u00A0답')).toBe(true));
  });
});
