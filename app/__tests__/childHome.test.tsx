import React from 'react';
import {StyleSheet} from 'react-native';
import {act, fireEvent, getDefaultNormalizer, render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {formatAnswerDate} from '../src/features/home/formatDate';
import {ds} from '../src/ui/ds/roles';
import {setupWarmAppRoot} from '../testUtils/warm';

// 첫 테스트만 콜드 스타트(첫 로드·첫 렌더)를 떠안지 않게 파일 시작 때 한 번 예열(#245 M2, testUtils/warm)
setupWarmAppRoot();

const FORBIDDEN = [/아직/, /못 했/, /안 했/, /일째/, /연속/, /참여/, /미완료/];

function expectNoPressure() {
  for (const re of FORBIDDEN) {
    expect(screen.queryByText(re)).toBeNull();
  }
}

test('최근 답: 호칭 제목, 선택지, 날짜, 대화 제안을 보여 준다', async () => {
  const api = createFakeApi({
    consented: true,
    parentTitle: '엄마',
    latest: {prompt: '더 좋아하는 계절은요?', choiceLabel: '가을', answeredDate: '2020-11-16'},
  });
  render(<AppRoot api={api} role="child" />);
  await waitFor(() => screen.getByText('엄마의 최근 답'));
  expect(screen.getByText('가을')).toBeTruthy();
  // 디자인 #103: 홈 최근 답은 answer(40/52·400·확대 상한 1.3)
  expect(StyleSheet.flatten(screen.getByText('가을').props.style)).toMatchObject({fontSize: 40, lineHeight: 52, fontWeight: '700'});
  expect(screen.getByText('가을').props.maxFontSizeMultiplier).toBe(1.3);
  expect(screen.getByText('2020년 11월 16일')).toBeTruthy(); // 오래된 날짜도 그대로
  expect(screen.getByText('이 답으로 이야기를 시작해 봐요')).toBeTruthy(); // 지난 날 답(C4 확정)
  expectNoPressure();
});

test('N52: 카드 머리 "엄마의 최근 답"은 끝 두 어절을 붙인다(좁은 칸·큰 글자에서 "답"만 다음 줄로 가지 않게, 읽기 이름은 보통 빈칸)', async () => {
  const raw = {normalizer: getDefaultNormalizer({collapseWhitespace: false})};
  const api = createFakeApi({
    parents: [
      {title: '큰 이모', latest: {prompt: null, choiceLabel: '가을', answeredDate: '2020-11-16'}},
      {title: '아빠', shared: false},
    ],
  });
  render(<AppRoot api={api} role="child" />);
  await waitFor(() => screen.getByText('큰 이모의 최근\u00A0답', raw));
  expect(screen.getByText('아빠의 최근\u00A0답', raw)).toBeTruthy(); // 나누지 않는 분 카드 머리도
  expect(screen.getAllByTestId('child-home-card')[0].props.accessibilityLabel).toMatch(/^큰 이모의 최근 답, 가을, /);
});

test('C4 첫날 빈 상태 안 B(#59): 한 줄 + 흐린 예시 카드 2장(예시 칩·점선, 누르는 것 아님) + 이야기 꺼내기 한 줄', async () => {
  render(<AppRoot api={createFakeApi({consented: true, parentTitle: '아빠', latest: null})} role="child" />);
  await waitFor(() => screen.getByTestId('child-home-empty'));
  expect(screen.getByText('부모님이 오늘 둘 중 하나를 고르시면 여기에 답이 보여요')).toBeTruthy();
  for (const i of [1, 2]) {
    const card = screen.getByTestId(`child-home-example-${i}`);
    expect(card.props.accessibilityLabel).toMatch(/^예시, /); // 실제 답으로 오인하지 않게 '예시'부터 읽는다
    expect(StyleSheet.flatten(card.props.style).borderStyle).not.toBe('dashed'); // Phase 4 M2: 점선 0건 — 종이 면 + 1px 실선으로 예시 구분
    expect(StyleSheet.flatten(card.props.style)).toMatchObject({borderWidth: 1, backgroundColor: ds.color.paperSoft});
    expect(card.props.accessibilityRole).toBeUndefined(); // 누르는 것 아님
  }
  expect(screen.getByTestId('child-home-example-1').props.accessibilityLabel).toBe('예시, 이렇게 보여요, 봄과 가을 중 가을'); // 토스 패널 r1: 보기 안의 답
  expect(screen.getByTestId('child-home-example-2').props.accessibilityLabel).toBe('예시, 지난 답, 산과 바다 중 바다');
  // 리뷰 M1·디자인 #92(a): 이야기 꺼내기도 예시 — 같은 모양(점선), 읽기 이름 '예시, 이야기 꺼내기, …'
  const starter = screen.getByTestId('child-home-empty-starter');
  expect(starter.props.accessibilityLabel).toBe('예시, 이야기 꺼내기, 가을에 자주 가시던 곳이 있었는지 여쭤봐요');
  expect(StyleSheet.flatten(starter.props.style).borderStyle).not.toBe('dashed');
  expect(StyleSheet.flatten(starter.props.style)).toMatchObject({borderWidth: 1, backgroundColor: ds.color.paperSoft});
  expect(screen.queryByText(/11월 1[56]일/)).toBeNull(); // 디자인 #89: 예시에 실제 날짜 없음
  // 재확인 L7: 읽기 이름에 '○' 기호가 없다(보이는 줄에만 ○월 ○일)
  for (const id of ['child-home-example-1', 'child-home-example-2', 'child-home-empty-starter']) {
    expect(screen.getByTestId(id).props.accessibilityLabel).not.toMatch(/○/);
  }
  // 디자인 #94: 첫 예시 제목은 실제 카드('…의 최근 답')와 다른 '이렇게 보여요', 예시 칩 글자는 자녀 하한 16·줄높이 24(확대 비례)
  expect(screen.getByText('이렇게 보여요')).toBeTruthy();
  expect(screen.queryByText('부모님의 최근 답')).toBeNull();
  const chip = StyleSheet.flatten(screen.getAllByText('예시')[0].props.style);
  expect(chip.fontSize).toBeGreaterThanOrEqual(16);
  expect(chip.lineHeight).toBe(24);
  expect(screen.queryByText('아빠의 최근 답')).toBeNull(); // 예시에는 실제 호칭을 쓰지 않는다(가짜 개인정보 없음)
  expect(screen.queryByText('고르신 답이 생기면 여기에 보여요')).toBeNull();
  expectNoPressure();
});

test('C4 빈 상태 접힘 경계(R-15): 첫 화면 끝이 예시 카드를 가르면 그 카드 위에 잰 만큼 간격, 안내 한 줄은 밀지 않는다', async () => {
  render(<AppRoot api={createFakeApi({consented: true, parentTitle: '아빠', latest: null})} role="child" />);
  await waitFor(() => screen.getByTestId('child-home-empty'));
  const lay = (id: string, y: number, h: number) => fireEvent(screen.getByTestId(id), 'layout', {nativeEvent: {layout: {x: 0, y, width: 320, height: h}}});
  const mt = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style).marginTop;
  await act(async () => {
    lay('screen-body-area', 0, 300); // v3: MoreBand 제거 → 접힘 = 본문 영역 300
    lay('child-home-empty', 20, 400); // 묶음 위 끝 20, 사이 14
    lay('child-home-empty-line', 0, 112); // 20~132
    lay('child-home-example-1', 0, 120); // 146~266
    lay('child-home-example-2', 0, 120); // 280~400 → 300 에 걸림
    lay('child-home-empty-starter', 0, 90);
  });
  expect(mt('child-home-example-2')).toBe(300 - 280 + 1); // foldPush 공용 +1(PR 91 L1). 민 카드는 접힘(띠 위 끝) 바로 아래로
  expect(mt('child-home-example-1')).toBeUndefined();
  expect(screen.queryByTestId('screen-more')).toBeNull(); // 옛 Screen 의 겹쳐 그리는 흐림은 없다(DsScreen 은 스크롤 밖 띠)
  // 흐림이 없어져 '흐림 구간에서 시작하는 요소'(옛 재확인 L6)는 없다: 접힘 아래에서 시작하면 이미 첫 화면 밖이라 밀지 않는다
  await act(async () => {
    lay('child-home-example-1', 0, 160); // 146~306 → 카드 1 이 걸림, 카드 2 는 320~ 접힘 밖
  });
  expect(mt('child-home-example-1')).toBe(300 - 146 + 1);
  expect(mt('child-home-example-2')).toBeUndefined();
  // 창이 커져 다 들어가면 간격 없음
  await act(async () => {
    lay('screen-body-area', 0, 800);
  });
  expect(mt('child-home-example-1')).toBeUndefined();
  expect(mt('child-home-example-2')).toBeUndefined();
});

test('#207 캡처(R-15): 어르신이 둘이면 둘째 카드가 첫 화면 끝에 걸칠 때 통째로 민다, 첫 카드도 걸치면 민다', async () => {
  // jest 프리셋 글자 배율은 2(큰 글자) → 응원 버튼은 첫 카드 다음 본문에 따로 한 단위(N51)
  const latest = {prompt: null, choiceLabel: '가을', answeredDate: '2020-01-02'};
  render(<AppRoot api={createFakeApi({consented: true, parents: [{title: '엄마', latest}, {title: '아빠', latest}]})} role="child" />);
  await waitFor(() => screen.getByTestId('child-home-cheer-unit'));
  const lay = (id: string, y: number, h: number) => fireEvent(screen.getByTestId(id), 'layout', {nativeEvent: {layout: {x: 0, y, width: 320, height: h}}});
  const mt = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style)?.marginTop;
  await act(async () => {
    lay('screen-body-area', 0, 400); // 접힘 = 424 − 띠 24 = 400
    lay('child-home-cards', 10, 700);
    lay('child-home-card-item-1', 0, 244); // 10~254
    lay('child-home-cheer-unit', 0, 56); // 270~326
    lay('child-home-card-item-2', 0, 260); // 342~602 → 400 에 걸림
  });
  expect(mt('child-home-card-item-2')).toBe(400 - 342 + 1); // v3: 테이프 제거 → 접힘 400 기준
  expect(mt('child-home-card-item-1')).toBeUndefined();
  expect(mt('child-home-cheer-unit')).toBeUndefined();
  // 첫 카드도 걸치면 민다(호칭 겹침 안내 아래 — #207 재캡처). 버튼은 카드 바로 뒤를 따라간다
  await act(async () => {
    lay('child-home-cards', 250, 700);
  });
  expect(mt('child-home-card-item-1')).toBe(400 - 250 + 1);
  expect(mt('child-home-cheer-unit')).toBeUndefined();
  // 한 화면보다 큰 카드는 밀지 않는다(밀어도 또 잘림)
  await act(async () => {
    lay('child-home-card-item-1', 0, 450);
  });
  expect(mt('child-home-card-item-1')).toBeUndefined();
});

test('N51(R-15): 큰 글자에서 첫 카드 + 응원 버튼이 한 화면보다 크면 버튼만 민다(버튼 조각이 첫 화면 끝 띠에 걸리지 않게)', async () => {
  // 320×640·200% 에뮬레이터: 답 + 이야기 꺼내기 카드 다음 응원 버튼이 '더 있음' 띠에 반쯤 가려졌다.
  // 예전에는 카드와 버튼이 한 단위라 둘을 합친 높이가 한 화면보다 커서 밀지 않았다
  const api = createFakeApi({consented: true, parentTitle: '엄마', latest: {prompt: null, choiceLabel: '봄', answeredDate: '2020-01-02'}, starter: '봄에 제일 좋았던 꽃이 뭐였어요?'});
  render(<AppRoot api={api} role="child" />);
  await waitFor(() => screen.getByTestId('child-home-cheer-unit'));
  const lay = (id: string, y: number, h: number) => fireEvent(screen.getByTestId(id), 'layout', {nativeEvent: {layout: {x: 0, y, width: 320, height: h}}});
  const mt = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style)?.marginTop;
  await act(async () => {
    lay('screen-body-area', 0, 400); // 접힘 400
    lay('child-home-cards', 10, 420);
    lay('child-home-card-item-1', 0, 330); // 10~340 첫 화면 안
    lay('child-home-cheer-unit', 0, 56); // 356~412 → 400 에 걸림. 카드 + 버튼 = 402 > 400
  });
  expect(mt('child-home-cheer-unit')).toBe(400 - 356 + 1);
  expect(mt('child-home-card-item-1')).toBeUndefined();
  // 버튼이 첫 화면 안에 들면 그대로
  await act(async () => {
    lay('child-home-card-item-1', 0, 300); // 버튼 326~382
  });
  expect(mt('child-home-cheer-unit')).toBeUndefined();
});

describe('N53(R-15): 한 달 목록도 접힘 단위 — 제목·행·안내 줄 중 첫 화면 끝에 걸친 것을 통째로 민다', () => {
  // 에뮬레이터: 320×640·150% 는 '최근 한 달 고르신 것' 제목이, 360×780·150% 는 첫 행의 여쭤볼 거리 줄이 '더 있음' 띠에 반쯤 걸쳤다.
  // 목록은 카드 묶음 다음 형제(month-list)이고, 단위는 제목(0) · 행 1..n · 안내 줄. 제목은 다음 단위와 붙여 민다(제목만 남지 않게)
  const MONTH = [
    {answeredDate: '2020-01-02', promptShort: '봄과 가을 중', optionA: '봄', optionB: '가을', choiceLabel: '봄', care: '봄꽃 길 같이 걷기'},
    {answeredDate: '2020-01-01', promptShort: '산과 바다 중', optionA: '산', optionB: '바다', choiceLabel: '바다', care: null},
  ];
  const lay = (id: string, y: number, h: number) => fireEvent(screen.getByTestId(id), 'layout', {nativeEvent: {layout: {x: 0, y, width: 320, height: h}}});
  const mt = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style)?.marginTop;
  async function open() {
    render(<AppRoot api={createFakeApi({parents: [{title: '엄마', latest: {prompt: null, choiceLabel: '봄', answeredDate: '2020-01-02'}, month: MONTH}]})} role="child" />);
    await waitFor(() => screen.getByTestId('month-unit-3'));
    await act(async () => {
      lay('screen-body-area', 0, 400); // 접힘 400
      lay('child-home-cards', 10, 260);
      lay('child-home-card-item-1', 0, 180); // 10~190
      lay('child-home-cheer-unit', 0, 56); // 206~262 첫 화면 안
    });
  }
  test('제목이 걸치면 제목을 민다(320×640·150%)', async () => {
    await open();
    await act(async () => {
      lay('month-list', 370, 600);
      lay('month-unit-0', 0, 44); // 제목 370~414 → 400 에 걸림
      lay('month-unit-1', 0, 160);
      lay('month-unit-2', 0, 120);
      lay('month-unit-3', 0, 40); // 안내 줄
    });
    expect(mt('month-unit-0')).toBe(400 - 370 + 1);
    expect(mt('month-unit-1')).toBeUndefined();
  });
  test('첫 행이 걸치면 제목째 민다(360×780·150% — 제목만 첫 화면 끝에 남지 않게)', async () => {
    await open();
    await act(async () => {
      lay('month-list', 290, 600);
      lay('month-unit-0', 0, 44); // 290~334
      lay('month-unit-1', 0, 140); // 334~474 → 걸림(단위 높이에 위 간격 12 포함)
      lay('month-unit-2', 0, 120);
      lay('month-unit-3', 0, 40);
    });
    expect(mt('month-unit-0')).toBe(400 - 290 + 1);
    expect(mt('month-unit-1')).toBeUndefined();
  });
  test('둘째 행이 걸치면 그 행만 민다', async () => {
    await open();
    await act(async () => {
      lay('month-list', 200, 600);
      lay('month-unit-0', 0, 44); // 200~244
      lay('month-unit-1', 0, 100); // 244~344
      lay('month-unit-2', 0, 100); // 344~444 → 걸림
      lay('month-unit-3', 0, 40);
    });
    expect(mt('month-unit-2')).toBe(400 - 344 + 1);
    expect(mt('month-unit-0')).toBeUndefined();
  });
  test('목록이 첫 화면 밖에서 시작하면(위 카드·응원 버튼을 민 경우 등) 밀지 않는다, 한 화면보다 큰 행도 밀지 않는다', async () => {
    await open();
    await act(async () => {
      lay('month-list', 420, 600);
      lay('month-unit-0', 0, 44);
      lay('month-unit-1', 0, 140);
      lay('month-unit-2', 0, 120);
      lay('month-unit-3', 0, 40);
    });
    expect([0, 1, 2, 3].map(i => mt(`month-unit-${i}`))).toEqual([undefined, undefined, undefined, undefined]);
    await act(async () => {
      lay('month-list', 100, 900);
      lay('month-unit-0', 0, 44); // 100~144
      lay('month-unit-1', 0, 500); // 144~644, 창(400)보다 큼
    });
    expect([0, 1].map(i => mt(`month-unit-${i}`))).toEqual([undefined, undefined]);
  });
  test('리뷰: 어르신이 여럿이면 첫 행이 걸칠 때 호칭 머리와 목록 제목까지 붙여 민다(제목만 남지 않게)', async () => {
    const latest = {prompt: null, choiceLabel: '봄', answeredDate: '2020-01-02'};
    render(
      <AppRoot
        api={createFakeApi({parents: [{title: '엄마', latest, month: MONTH}, {title: '아빠', latest, month: MONTH.slice(1)}]})}
        role="child"
      />,
    );
    // 단위: 제목(0) · 엄마 머리(1) · 행(2) · 행(3) · 아빠 머리(4) · 행(5) · 안내 줄(6)
    await waitFor(() => screen.getByTestId('month-unit-6'));
    const pt = (i: number) => StyleSheet.flatten(screen.getByTestId(`month-unit-${i}`).props.style)?.paddingTop ?? 0;
    expect([0, 1, 2, 3, 4, 5, 6].map(pt)).toEqual([0, 12, 8, 8, 12, 8, 12]); // 분 묶음 첫 단위 12, 묶음 안 8
    await act(async () => {
      lay('screen-body-area', 0, 400);
      lay('child-home-cards', 10, 200);
      lay('child-home-card-item-1', 0, 80);
      lay('child-home-cheer-unit', 0, 56);
      lay('child-home-card-item-2', 0, 80);
      lay('month-list', 300, 800);
      lay('month-unit-0', 0, 44); // 300~344
      lay('month-unit-1', 0, 36); // 344~380
      lay('month-unit-2', 0, 140); // 380~520 → 걸림
      lay('month-unit-3', 0, 100);
      lay('month-unit-4', 0, 36);
      lay('month-unit-5', 0, 100);
      lay('month-unit-6', 0, 40);
    });
    expect(mt('month-unit-0')).toBe(400 - 300 + 1);
    expect(mt('month-unit-1')).toBeUndefined();
  });
  test('간격은 단위 위 여백으로 — 제목 아래 12, 행 사이 8, 안내 줄 위 12(예전 gap 과 같은 모양)', async () => {
    await open();
    const pt = (i: number) => StyleSheet.flatten(screen.getByTestId(`month-unit-${i}`).props.style)?.paddingTop ?? 0;
    expect([0, 1, 2, 3].map(pt)).toEqual([0, 12, 8, 12]);
  });
});

test('N51: 어르신이 여럿이면 나누지 않는 분 카드 문구는 호칭 머리처럼 왼쪽, 한 분이면 가운데(심볼 아래)', async () => {
  const latest = {prompt: null, choiceLabel: '봄', answeredDate: '2020-01-02'};
  const align = () => StyleSheet.flatten(screen.getByText('지금은 답이 보이지 않아요').props.style)?.textAlign;
  render(<AppRoot api={createFakeApi({consented: true, parents: [{title: '엄마', latest}, {title: '아빠', shared: false}]})} role="child" />);
  await waitFor(() => screen.getByText('지금은 답이 보이지 않아요'));
  expect(align()).not.toBe('center');
  screen.unmount();
  render(<AppRoot api={createFakeApi({consented: false})} role="child" />);
  await waitFor(() => screen.getByText('지금은 답이 보이지 않아요'));
  expect(align()).toBe('center');
});

test('리뷰 L3 ①: 동의한 분(답 없음) + 나누지 않는 분이 섞이면 빈 상태 대신 기존 카드', async () => {
  const api = createFakeApi({consented: true, parents: [{title: '엄마'}, {title: '아빠', shared: false}]});
  render(<AppRoot api={api} role="child" />);
  await waitFor(() => screen.getByText('지금은 답이 보이지 않아요'));
  expect(screen.queryByTestId('child-home-empty')).toBeNull();
});

test('리뷰 L3 ②: 빈 상태에서 다시 불러와 첫 답이 생기면 실제 답 카드로 바뀐다', async () => {
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const {AppState} = require('react-native');
  const handlers: ((st: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, h: (st: string) => void) => {
    handlers.push(h);
    return {remove: () => {}};
  }) as never);
  const api = createFakeApi({consented: true, parentTitle: '아빠', latest: null});
  const get = api.fetchChildSummary.bind(api);
  let answered = false;
  jest.spyOn(api, 'fetchChildSummary').mockImplementation(async () => {
    const s = await get();
    return answered ? {...s, parents: s.parents.map(p => ({...p, latest: {prompt: '봄과 가을', choiceLabel: '봄', answeredDate: today}}))} : s;
  });
  render(<AppRoot api={api} role="child" />);
  await waitFor(() => screen.getByTestId('child-home-empty'));
  answered = true;
  await act(async () => {
    handlers.forEach(h => h('active')); // 앞으로 돌아오면 다시 불러온다(useFocusLoad)
  });
  await waitFor(() => screen.getByText('봄'));
  expect(screen.queryByTestId('child-home-empty')).toBeNull();
});

test('리뷰 L1: 연결 0명(새 계약 parents 빈 배열)이면 빈 상태 B 를 보이지 않는다', async () => {
  const api = createFakeApi({consented: true, parentTitle: '아빠', latest: null});
  const get = api.fetchChildSummary.bind(api);
  jest.spyOn(api, 'fetchChildSummary').mockImplementation(async () => ({...(await get()), parents: []}));
  render(<AppRoot api={api} role="child" />);
  await waitFor(() => screen.getByText('고르신 답이 생기면 여기에 보여요'));
  expect(screen.queryByTestId('child-home-empty')).toBeNull();
});

test('답이 하나라도 있으면 빈 상태 대신 실제 답 카드(첫날 화면은 아무 답도 없을 때만)', async () => {
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const api = createFakeApi({consented: true, parents: [{title: '엄마', latest: {prompt: '봄과 가을', choiceLabel: '봄', answeredDate: today}}, {title: '아빠'}]});
  render(<AppRoot api={api} role="child" />);
  await waitFor(() => screen.getByText('엄마의 최근 답'));
  expect(screen.queryByTestId('child-home-empty')).toBeNull();
});

test('어르신이 답을 나누지 않으면 그렇게 알린다', async () => {
  render(<AppRoot api={createFakeApi({consented: false})} role="child" />);
  await waitFor(() => screen.getByText('지금은 답이 보이지 않아요'));
  expectNoPressure();
});

test('조회 실패는 오류 상태이고 다시 불러올 수 있다', async () => {
  render(<AppRoot api={createFakeApi({failChildHome: 1, consented: true, latest: null})} role="child" />);
  await waitFor(() => screen.getByText('인터넷이 잠깐 끊겼어요'));
  expect(screen.queryByTestId('child-home-empty')).toBeNull();
});

test('날짜 표시: 오늘이면 "오늘", 올해면 월·일, 다른 해는 연도 포함', () => {
  const now = new Date('2026-11-17T03:00:00Z'); // KST 12시
  expect(formatAnswerDate('2026-11-17', now)).toBe('오늘');
  expect(formatAnswerDate('2026-11-16', now)).toBe('11월 16일');
  expect(formatAnswerDate('2025-12-01', now)).toBe('2025년 12월 1일');
});

test('fake: 호칭은 닫힌 목록만, 철회하면 저장된 답이 사라진다', async () => {
  const api = createFakeApi();
  expect(await api.setParentTitle('엄마')).toEqual({ok: true});
  expect(await api.setParentTitle('사장님')).toEqual({ok: false, reason: 'invalid_title'});
  expect((await api.fetchChildSummary()).parentTitle).toBe('엄마');
  await api.giveConsent('v2');
  await api.saveAnswer({questionId: 'q-1', choice: 'A'});
  expect((await api.fetchChildSummary()).latest?.choiceLabel).toBe('봄');
  await api.withdrawConsent();
  const s = await api.fetchChildSummary();
  expect(s.shared).toBe(false);
  expect(s.latest).toBeNull();
});

test('#125 리뷰 M1(R-21 answer 는 화면에 1개): 어르신 여러 분이면 카드마다 answerRow(26/36), 한 분이면 answer(40)', async () => {
  const day = '2020-11-16';
  const api = createFakeApi({
    who: 'child',
    childFamily: true,
    childLinked: true,
    consented: true,
    parents: [
      {title: '엄마', latest: {prompt: '봄과 가을', choiceLabel: '가을', answeredDate: day}},
      {title: '아빠', latest: {prompt: '산과 바다', choiceLabel: '바다', answeredDate: day}},
    ],
  });
  render(<AppRoot api={api} role="child" />);
  await waitFor(() => screen.getByText('가을'));
  for (const w of ['가을', '바다']) {
    expect(StyleSheet.flatten(screen.getByText(w).props.style)).toMatchObject({fontSize: 26, lineHeight: 36, fontWeight: '700'});
    expect(screen.getByText(w).props.maxFontSizeMultiplier).toBe(1.5);
  }
});
