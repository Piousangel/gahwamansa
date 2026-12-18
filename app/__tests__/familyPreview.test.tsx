// AP-06 P13 '가족에게 이렇게 보여요'(시안 P13_more, 디자인 확인 11-19 두 상태). 자녀 화면에 실제로 보이는 것(호칭·고른 답·날짜)만.
import React from 'react';
import {StyleSheet} from 'react-native';
import {act, fireEvent, getDefaultNormalizer, render, screen, waitFor, within} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi, FakeOptions} from '../src/features/fakeApi';
import {stackScreenOptions, backGestureOptions} from '../src/navigation/stackOptions';
import {press} from '../testUtils/flow';
import {renderParentScreen} from '../testUtils/parentScreen';
import {setupWarmAppRoot} from '../testUtils/warm';

// DV-1(2026-11-25): 파일의 첫 테스트가 콜드 스타트(첫 변환·로드)를 혼자 떠안아 부하 때 'Unable to find an element with testID: date-line'
// (waitFor 10초 초과)로 실패했다 → 파일 시작 때 예열(testUtils/warm). 이 파일은 시작 링크·스플래시를 검사하지 않는다
setupWarmAppRoot();

// 자녀 C4(child_summary.latest)·C5(child_answer_history) 와 같은 값 — fake 는 자녀·어르신이 같은 상태를 본다(0050 parent_preview_child_view)
const LATEST = {prompt: null, choiceLabel: '가을', answeredDate: '2025-11-16'};
const HISTORY = [
  {answeredDate: '2025-11-16', promptShort: '봄과 가을 중', choiceLabel: '가을'},
  {answeredDate: '2025-11-15', promptShort: '산과 바다 중', choiceLabel: '바다'},
  {answeredDate: '2025-11-13', promptShort: '곶감과 홍시 중', choiceLabel: '홍시'},
  {answeredDate: '2025-11-10', promptShort: '눈과 비 중', choiceLabel: '눈'},
];
const DATA = {latest: LATEST, history: HISTORY};

// 설정(P13)만 바로 그리고 미리보기로(대기열 71, 진짜 어르신 스택 — 홈 → 설정 이동은 검사 대상 아님)
async function openPreview(opts: FakeOptions) {
  await renderParentScreen({api: createFakeApi({linked: true, parentTitle: '엄마', ...opts})});
  await press('가족에게 이렇게 보여요');
  await waitFor(() => expect(screen.queryByTestId('preview-loading')).toBeNull());
  return screen.getByTestId('preview-device');
}

test('설정: 답 보여 주기 행 아래 "가족에게 이렇게 보여요" › 행', async () => {
  await renderParentScreen({api: createFakeApi({linked: true, consented: true})});
  const ids = screen.UNSAFE_root.findAll(n => ['settings-row-share', 'settings-row-preview', 'settings-row-family'].includes(n.props?.testID)).map(n => n.props.testID);
  expect([...new Set(ids)]).toEqual(['settings-row-share', 'settings-row-preview', 'settings-row-family']);
});

test('답 있음: 호칭의 최근 답 카드(고른 답·날짜) + 지난 답 2줄(날짜 · 짧은 질문 · 고른 답). 답 없는 날은 건너뛴다, 사진·낱말 없음', async () => {
  const device = await openPreview({consented: true, ...DATA});
  expect(within(device).getByText('가족 휴대폰 화면')).toBeTruthy();
  const latest = within(device).getByTestId('preview-latest');
  expect(latest.props.accessibilityLabel).toBe('엄마의 최근 답, 가을, 2025년 11월 16일');
  const older = within(device).getAllByTestId('preview-older');
  expect(older.map(o => o.props.accessibilityLabel)).toEqual(['2025년 11월 15일, 산과 바다 중, 바다', '2025년 11월 13일, 곶감과 홍시 중, 홍시']);
  expect(within(device).queryByText(/나무|사진/)).toBeNull();
  // N52: 끝 두 어절을 붙인다(360×780·100% "…주는 중인지도 / 보여요", "…보이지 / 않아요")
  // N53: 소개문은 문장마다 접힘 단위(보이는 글은 문장별 끝 두 어절 붙임), 화면 읽기는 원문 한 덩어리
  const sub = screen.getByTestId('preview-sub');
  expect(sub.props.accessible).toBe(true);
  expect(sub.props.accessibilityLabel).toBe('고르신 답과 날짜가 한 달 동안 모여 보여요. 답에 따라 여쭤볼 거리 한 줄이 함께 보여요. 연결된 날과 답을 보여 주는 중인지도 보여요');
  expect([0, 1, 2].map(i => [screen.getByTestId(`preview-sub-text-${i}`).props.children].flat().join(''))).toEqual([
    '고르신 답과 날짜가 한 달 동안 모여\u00A0보여요.',
    '답에 따라 여쭤볼 거리 한 줄이 함께\u00A0보여요.',
    '연결된 날과 답을 보여 주는 중인지도\u00A0보여요',
  ]);
  expect(screen.getByText('• 사진과 자판으로 쓴 글자는 보이지 않아요')).toBeTruthy();
  const raw = {normalizer: getDefaultNormalizer({collapseWhitespace: false})};
  expect(screen.getByText('• 사진과 자판으로 쓴 글자는 보이지\u00A0않아요', raw)).toBeTruthy();
  // N52: 카드 머리 "엄마의 최근 / 답"(200% 기기 틀 안) → 끝 두 어절을 붙인다. 읽기 이름은 보통 빈칸
  expect(within(latest).getByText('엄마의 최근\u00A0답', raw)).toBeTruthy();
  await press('알겠어요');
  await waitFor(() => screen.getByTestId('settings-row-preview'));
});

test('동의 거부·철회: "가족 휴대폰 화면" 윗줄 유지 + "엄마의 최근 답 / 지금은 답이 보이지 않아요", 고른 답 없음, 소개문은 sub_off', async () => {
  const device = await openPreview({consented: false, ...DATA});
  expect(within(device).getByText('가족 휴대폰 화면')).toBeTruthy();
  const card = within(device).getByTestId('preview-not-shared');
  expect(within(card).getByText('엄마의 최근 답')).toBeTruthy();
  expect(within(card).getByText('지금은 답이 보이지 않아요')).toBeTruthy();
  expect(within(device).queryByText('가을')).toBeNull();
  expect(screen.getByTestId('preview-sub').props.accessibilityLabel).toBe('지금은 고르신 답이 가족에게 보이지 않아요. 가족 화면에는 \'지금은 답이 보이지 않아요\'만 보여요'); // 라이터 sub_off
  expect([0, 1].map(i => [screen.getByTestId(`preview-sub-text-${i}`).props.children].flat().join(''))).toEqual([
    '지금은 고르신 답이 가족에게 보이지\u00A0않아요.',
    '가족 화면에는 \'지금은 답이 보이지 않아요\'만\u00A0보여요',
  ]);
  expect(within(card).getByText('엄마의 최근\u00A0답', {normalizer: getDefaultNormalizer({collapseWhitespace: false})})).toBeTruthy();
  expect(screen.queryByTestId('preview-notes')).toBeNull(); // 거부 상태에서는 '보이지 않아요' 두 줄 없음
});

test('0050 호칭은 summary.parents[0].title — 가족 기본 호칭(parent_title)과 다를 때도 본인 호칭으로(리뷰 L1)', async () => {
  // 가족 기본 호칭은 '엄마', 이 어르신의 호칭은 '어머니'. 미리보기는 자녀가 이 어르신 카드에서 보는 호칭을 써야 한다
  const device = await openPreview({consented: true, parents: [{parentId: 'parent-1', title: '어머니', latest: LATEST, history: HISTORY}]});
  expect(within(device).getByTestId('preview-latest').props.accessibilityLabel).toBe('어머니의 최근 답, 가을, 2025년 11월 16일');
  expect(within(device).queryByText(/^엄마/)).toBeNull();
});

test('아직 고른 답 없음: "고른 답이 생기면 여기에 보여요", 소개문은 그대로', async () => {
  const device = await openPreview({consented: true, latest: null, history: []});
  expect(within(within(device).getByTestId('preview-empty')).getByText('고르신 답이 생기면 여기에 보여요')).toBeTruthy();
  expect(screen.getByTestId('preview-sub').props.accessibilityLabel).toMatch(/^고르신 답과 날짜가 한 달 동안 모여/);
});

describe('N53(R-15): 첫 화면 끝에 걸친 소개문 문장·기기 틀 머리를 통째로 민다', () => {
  // 에뮬레이터 320×640·200%: 소개문 마지막 줄이 '더 있음' 띠에 반쯤 걸쳤다(문단 하나라 밀 수 없었음).
  // 150%: '가족 휴대폰 화면' 아래 카드 윗변 조각이 띠 위에 비쳤다.
  // 단위 = 소개문 문장들 + 기기 틀 머리(틀 위 간격 16 + 틀 안 첫 카드 아래 끝까지). 틀 전체는 한 화면보다 커도 머리만으로 판단한다
  const lay = (id: string, y: number, h: number) => fireEvent(screen.getByTestId(id), 'layout', {nativeEvent: {layout: {x: 0, y, width: 320, height: h}}});
  const mt = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style)?.marginTop;
  test('걸친 문장을 민다(200%)', async () => {
    await openPreview({consented: true, ...DATA});
    await act(async () => {
      lay('screen-body-area', 0, 424); // 접힘 = 424 − 띠 24 (하단 [알겠어요]가 있어 띠 아래 여백 0)
      lay('preview-fold', 60, 2000);
      lay('preview-sub-0', 0, 120); // 60~180
      lay('preview-sub-1', 0, 120); // 180~300
      lay('preview-sub-2', 0, 120); // 300~420 → 400 에 걸림
      lay('preview-head', 53, 200);
    });
    expect(mt('preview-sub-2')).toBe(400 - 300 + 1);
    expect(mt('preview-sub-1')).toBeUndefined();
    expect(mt('preview-device-unit')).toBeUndefined();
  });
  test('기기 틀 머리가 걸치면 틀째 민다(150%) — 틀 전체가 한 화면보다 커도', async () => {
    await openPreview({consented: true, ...DATA});
    await act(async () => {
      lay('screen-body-area', 0, 424);
      lay('preview-fold', 60, 2000);
      lay('preview-sub-0', 0, 60);
      lay('preview-sub-1', 0, 60);
      lay('preview-sub-2', 0, 60); // 소개문 60~240
      lay('preview-head', 53, 150); // 머리 = 16 + 53 + 150 = 219 → 240~459 걸림(틀 전체는 한 화면보다 커도 머리로만 판단)
    });
    expect(mt('preview-device-unit')).toBe(400 - 240 + 1);
    expect(mt('preview-sub-2')).toBeUndefined();
  });
  // 2차(에뮬레이터 360×780·100%): 소개문을 문장마다 나누면 한 줄 길어져 틀 안 '최근 한 달 고르신 것' 제목이 띠에 걸쳤다 →
  //   틀 안 한 달 목록 단위도 같은 묶음 뒤에 잇는다(첫 단위 높이 = 틀 머리 아래 끝 ~ 목록 위 끝 + 제목)
  const MONTH = [
    {answeredDate: '2025-11-16', promptShort: '봄과 가을 중', optionA: '봄', optionB: '가을', choiceLabel: '가을', care: '가을 산 같이 걷기'},
    {answeredDate: '2025-11-15', promptShort: '산과 바다 중', optionA: '산', optionB: '바다', choiceLabel: '바다', care: null},
  ];
  async function monthLayout(titleH: number, rowH: number) {
    await openPreview({consented: true, consentVersion: 'v6', latest: LATEST, month: MONTH});
    await act(async () => {
      lay('screen-body-area', 0, 424);
      lay('preview-fold', 60, 2000);
      lay('preview-sub-0', 0, 40);
      lay('preview-sub-1', 0, 40);
      lay('preview-sub-2', 0, 40); // 60~180
      lay('preview-head', 53, 120); // 틀 단위 16 + 173 → 180~369
      lay('month-list', 191, 600); // 틀 안 좌표: 머리 아래 끝 173 + 틀 gap 10 + 목록 위 여백 8
      lay('month-unit-0', 0, titleH);
      lay('month-unit-1', 0, rowH);
      lay('month-unit-2', 0, 100);
      lay('month-unit-3', 0, 40);
    });
  }
  test('틀 안 한 달 목록 제목이 걸치면 제목을 민다', async () => {
    await monthLayout(44, 100); // 제목 단위 18 + 44 → 369~431 걸림
    expect(mt('month-unit-0')).toBe(400 - 369 + 1);
    expect(mt('preview-device-unit')).toBeUndefined();
  });
  test('틀 안 첫 행이 걸치면 제목째 민다', async () => {
    await monthLayout(10, 100); // 제목 369~397, 첫 행(위 여백 포함) 397~497 걸림
    expect(mt('month-unit-0')).toBe(400 - 369 + 1);
    expect(mt('month-unit-1')).toBeUndefined();
  });
  test('다 들어가면 밀지 않는다', async () => {
    await openPreview({consented: true, ...DATA});
    await act(async () => {
      lay('screen-body-area', 0, 700);
      lay('preview-fold', 60, 2000);
      lay('preview-sub-0', 0, 60);
      lay('preview-sub-1', 0, 60);
      lay('preview-sub-2', 0, 60);
      lay('preview-head', 53, 150); // 머리 240~459, 창 676 안
    });
    expect(['preview-sub-0', 'preview-sub-1', 'preview-sub-2', 'preview-device-unit'].map(mt)).toEqual([undefined, undefined, undefined, undefined]);
  });
  test('틀 위 간격 16 은 단위(틀 감싸개) 위 여백 — 예전 본문 gap 과 같은 모양', async () => {
    await openPreview({consented: true, ...DATA});
    expect(StyleSheet.flatten(screen.getByTestId('preview-device-unit').props.style)?.paddingTop).toBe(16);
  });
});

test('스와이프 뒤로 자리(iOS 감사 2.4): 지금은 두 플랫폼 모두 기본 동작 그대로(gestureEnabled 를 넣지 않음)', () => {
  expect(backGestureOptions('android')).toEqual({});
  expect(backGestureOptions('ios')).toEqual({});
  expect(stackScreenOptions('android')).toEqual({headerShown: false});
  expect(stackScreenOptions('ios')).toEqual({headerShown: false});
});

test('리뷰 M2: 불러오기 실패(오프라인)면 빈 상태·기본 호칭을 보이지 않고 오류 줄 + 다시 하기 → 다시 불러오면 정상', async () => {
  await renderParentScreen({api: createFakeApi({linked: true, parentTitle: '엄마', consented: true, ...DATA, failParentHistory: 1})});
  await press('가족에게 이렇게 보여요');
  const failed = await waitFor(() => screen.getByTestId('preview-failed'));
  const device = screen.getByTestId('preview-device');
  expect(within(device).getByText('가족 휴대폰 화면')).toBeTruthy();
  expect(within(device).queryByTestId('preview-empty')).toBeNull(); // '고르신 답이 생기면 여기에 보여요'(답이 없다는 뜻) 금지
  expect(within(device).queryByText('고르신 답이 생기면 여기에 보여요')).toBeNull();
  expect(within(device).queryByText(/부모님의 최근 답|엄마의 최근 답/)).toBeNull();
  await act(async () => {
    fireEvent.press(within(failed).getByRole('button'));
  });
  await waitFor(() => screen.getByTestId('preview-latest'));
  expect(screen.getByTestId('preview-latest').props.accessibilityLabel).toBe('엄마의 최근 답, 가을, 2025년 11월 16일');
});

test('리뷰 M1: 날짜·짧은 질문은 자녀 C4·C5 와 같은 lib 함수(formatAnswerDate·pairShort)', () => {
  const lib = require('../src/lib/childFormat');
  const home = require('../src/features/home/formatDate');
  expect(home.formatAnswerDate).toBe(lib.formatAnswerDate); // 자녀 화면이 쓰는 것과 같은 함수
  expect(lib.formatAnswerDate('2025-11-16', new Date('2026-11-19T00:00:00Z'))).toBe('2025년 11월 16일');
  expect(lib.pairShort('산', '바다')).toBe('산과 바다 중');
});

// 0050 대조: 같은 상태를 자녀 C4 홈 카드·C5 지난 답과 어르신 미리보기로 각각 그려 표시 값이 같은지 본다(PR #11 리뷰 M1)
describe('자녀 C4·C5 와 같은 결과(0050 parent_preview_child_view)', () => {
  const RECENT = [
    {answeredDate: '2025-11-15', promptShort: '산과 바다 중', choiceLabel: '바다'},
    {answeredDate: '2025-11-13', promptShort: '곶감과 홍시 중', choiceLabel: '홍시'},
  ];
  // 마지막 답이 30일보다 오래돼 C5 목록(최근 30일)에는 없고 C4 에만 있는 경우(예전 parent_history 출처에서 달랐던 경우)
  const OLD_ONLY = {latest: {prompt: null, choiceLabel: '여름', answeredDate: '2025-09-01'}, history: [] as typeof RECENT};

  async function childView(opts: FakeOptions) {
    render(<AppRoot api={createFakeApi({parentTitle: '엄마', ...opts})} role="child" />);
    const card = await waitFor(() => screen.getByTestId('child-home-card'));
    const c4 = String(card.props.accessibilityLabel).split(', ').slice(0, 3); // 호칭의 최근 답, 답, 날짜
    await waitFor(() => screen.getByRole('tab', {name: '지난 날'}));
    await act(async () => {
      fireEvent.press(screen.getByRole('tab', {name: '지난 날'}));
    });
    await waitFor(() => screen.getByText('엄마의 지난 날'));
    const rows = screen.queryAllByTestId('child-past-item').map(r => String(r.props.accessibilityLabel));
    screen.unmount();
    return {c4, rows};
  }
  async function previewView(opts: FakeOptions) {
    const device = await openPreview(opts);
    const latest = within(device).getByTestId('preview-latest');
    const p4 = String(latest.props.accessibilityLabel).split(', ');
    const older = within(device).queryAllByTestId('preview-older').map(r => String(r.props.accessibilityLabel).split(', '));
    screen.unmount();
    return {p4, older};
  }

  test('최근 답 카드(호칭·답·날짜)와 지난 답 줄(날짜·서버 짧은 질문·답)이 자녀 화면과 같다', async () => {
    const opts = {consented: true, latest: LATEST, history: [HISTORY[0], ...RECENT]};
    const child = await childView(opts);
    const preview = await previewView(opts);
    expect(preview.p4).toEqual(child.c4);
    // 미리보기 지난 답 2줄 = 자녀 C5 목록에서 최근 답과 같은 날을 뺀 앞 2줄(날짜·짧은 질문·답이 같은 줄에 다 들어 있다)
    preview.older.forEach((parts, i) => {
      const row = child.rows[i + 1];
      parts.forEach(part => expect(row).toContain(part));
    });
    expect(preview.older).toHaveLength(2);
  });

  test('마지막 답이 30일보다 오래돼도 자녀 C4 와 같은 최근 답(예전 30일 출처 차이 해소)', async () => {
    const opts = {consented: true, ...OLD_ONLY};
    const child = await childView(opts);
    const preview = await previewView(opts);
    expect(preview.p4).toEqual(child.c4);
    expect(preview.older).toHaveLength(0);
  });
});
