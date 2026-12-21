/**
 * N55 D-60(R-15): 어르신 설정(P13, 옛 ui/Screen)의 첫 화면 끝이 줄·요소 경계에 오게 한다.
 * 에뮬레이터 320×640·130%: '가족에게 답 보여 주기' 카드 둘째 줄 위쪽이 아래 흐림 안에 비쳤다(접힘 맞춤 없음).
 * 단위 = 묶음 제목 · 보여 주는 범위 문장마다 · 행 하나씩(알림 행 묶음·앱 정보 행 묶음은 한 단위). 묶음 제목은 다음 단위와 붙여 민다(glue).
 * 접힘 기준 = 본문 영역 − '더 있음' 띠 24(하단 [돌아가기]가 있어 띠 아래 여백 0). 단위 사이 16 은 단위 위 안쪽 여백(높이에 포함)이다.
 */
import React from 'react';
import {AccessibilityInfo, StyleSheet} from 'react-native';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {press} from '../testUtils/flow';
import {copy} from '../src/copy/copy';
import {renderParentScreen} from '../testUtils/parentScreen';

const lay = (id: string, y: number, h: number) => fireEvent(screen.getByTestId(id), 'layout', {nativeEvent: {layout: {x: 0, y, width: 320, height: h}}});
const mt = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style)?.marginTop;
const units = () =>
  screen.UNSAFE_root.findAll(n => typeof n.props?.testID === 'string' && n.props.testID.startsWith('settings-unit-') && typeof n.type === 'string').map(
    n => n.props.testID as string,
  );

/** 묶음(위 끝 4)과 단위 높이를 넣는다. hs 에 없는 단위는 64 */
async function layFold(area: number, hs: Record<string, number>) {
  await waitFor(() => screen.getByTestId('notify-row')); // 알림 행은 읽은 뒤에 단위가 된다
  await act(async () => {
    lay('screen-body-area', 0, area);
    lay('settings-fold', 4, 3000);
    for (const id of units()) {
      lay(id, 0, hs[id.replace('settings-unit-', '')] ?? 64);
    }
  });
}

test('단위 순서: 묶음 제목 → 범위 문장들 → 답 보여 주기 → 미리보기 → 연결된 가족 → 알림과 소리 … (연결된 기기)', async () => {
  await renderParentScreen();
  const keys = units().map(id => id.replace('settings-unit-', ''));
  const n = copy.settings.share_scope.split('. ').length;
  expect(keys.slice(0, 1 + n + 3)).toEqual(['group-family', ...Array.from({length: n}, (_, i) => `scope-${i}`), 'share', 'preview', 'family']);
  expect(keys).toEqual(expect.arrayContaining(['group-sound', 'sfx', 'group-app', 'info', 'version', 'delete']));
  // 화면 읽기는 범위 글 한 덩어리(문장마다 나눈 것은 보이는 줄만)
  expect(screen.getByLabelText(copy.settings.share_scope)).toBeTruthy();
});

test('130%: 접힘에 걸친 \'가족에게 답 보여 주기\' 카드를 통째로 민다(D-60)', async () => {
  await renderParentScreen();
  // 접힘 = 424 − 24 = 400. 제목 4~44, 문장 44~164, 카드 164~440 → 걸림
  await layFold(424, {'group-family': 40, 'scope-0': 56, 'scope-1': 32, 'scope-2': 32, share: 276});
  expect(mt('settings-unit-share')).toBe(400 - 164 + 1);
  expect(mt('settings-unit-scope-2')).toBeUndefined();
  expect(mt('settings-unit-preview')).toBeUndefined();
});

test('범위 문장이 걸치면 그 문장만 민다(큰 글자, 문단째 밀면 첫 화면이 빈다)', async () => {
  await renderParentScreen();
  // 제목 4~44, 문장 44~244, 244~444 → 걸림
  await layFold(424, {'group-family': 40, 'scope-0': 200, 'scope-1': 200, 'scope-2': 200, share: 276});
  expect(mt('settings-unit-scope-1')).toBe(400 - 244 + 1);
  expect(mt('settings-unit-scope-0')).toBeUndefined();
});

test('묶음 제목 바로 뒤 행이 걸치면 제목째 민다(첫 화면 끝에 \'알림과 소리\' 제목만 남지 않게)', async () => {
  await renderParentScreen();
  // 제목 4~44, 문장 44~104, 카드 104~204, 미리보기 204~268, 가족 268~332, '알림과 소리' 332~386, 다음 행 386~466 → 걸림
  await layFold(424, {'group-family': 40, 'scope-0': 20, 'scope-1': 20, 'scope-2': 20, share: 100, 'group-sound': 54, notify: 80, sfx: 80});
  const next = units()[units().indexOf('settings-unit-group-sound') + 1];
  expect(mt('settings-unit-group-sound')).toBe(400 - 332 + 1);
  expect(mt(next)).toBeUndefined();
});

test('넘치지 않는 화면(내용이 다 들어감)에서는 밀지 않는다 — 띠가 안 나오는 자리에서 없던 넘침을 만들지 않게', async () => {
  await renderParentScreen();
  // 본문 영역 2000: 내용이 다 들어간다
  await layFold(2000, {});
  for (const id of units()) {
    expect(mt(id)).toBeUndefined();
  }
});

test('알림 행을 아직 못 읽어 그리지 않으면 그 단위는 없다(빈 칸·간격이 생기지 않게)', async () => {
  const api = createFakeApi({linked: true, consented: true});
  jest.spyOn(api, 'myPushSettings').mockRejectedValue(new Error('offline'));
  await renderParentScreen({api});
  expect(screen.queryByTestId('notify-row')).toBeNull();
  expect(units()).not.toContain('settings-unit-notify');
});

test('설정 화면은 \'더 있음\' 띠(R-19)를 쓴다 — 흐림 안에 줄이 비치지 않게', async () => {
  await renderParentScreen();
  await act(async () => {
    lay('screen-body', 0, 400);
    fireEvent(screen.getByTestId('screen-body'), 'contentSizeChange', 320, 1600);
  });
  expect(screen.queryByTestId('screen-more')).toBeNull();
  expect(screen.getByTestId('screen-more-band')).toBeTruthy();
});

describe('리뷰 N55: 펼친 칸(확인·알림·오류 줄)은 접힘 단위가 아니다 — 접힘은 펼친 것이 없는 화면으로 정한다', () => {
  test('확인 칸이 첫 화면 끝에 걸쳐 열려도 칸 위에 여백을 넣지 않는다(행과 칸이 떨어지지 않게)', async () => {
    await renderParentScreen();
    // 카드 104~204 는 첫 화면 안. 펼친 확인 칸(276)이 카드 아래 204~480 으로 접힘 400 에 걸친다
    await layFold(424, {'group-family': 40, 'scope-0': 20, 'scope-1': 20, 'scope-2': 20, share: 100});
    await press('그만 보여 주기');
    await act(async () => {
      lay('settings-unit-confirm', 164, 276); // 164~440 → 접힘 400 에 걸침
    });
    expect(mt('settings-unit-confirm')).toBeUndefined();
  });
  test('밀린 단위는 확인 칸이 그 앞에 끼어들어도 같은 단위다(번호가 아니라 이름으로) — 엉뚱한 단위에 여백이 붙어 스크롤이 튀지 않게', async () => {
    await renderParentScreen();
    // 제목 4~44, 문장 44~104, 카드 104~204, 미리보기 204~268, 가족 268~332, '알림과 소리' 332~386, 알림 행 386~466 → 걸림 → '알림과 소리'째 민다
    await layFold(424, {'group-family': 40, 'scope-0': 20, 'scope-1': 20, 'scope-2': 20, share: 100, 'group-sound': 54, notify: 80});
    expect(mt('settings-unit-group-sound')).toBe(400 - 332 + 1);
    await press('그만 보여 주기');
    await act(async () => {
      lay('settings-unit-confirm', 164, 276);
    });
    expect(mt('settings-unit-confirm')).toBeUndefined();
    expect(mt('settings-unit-preview')).toBeUndefined();
    expect(mt('settings-unit-group-sound')).toBe(400 - 332 + 1); // 펼친 동안은 쉬는 화면의 접힘 그대로
  });
});

describe('다시 보여 주기(confirm === resume) 펼침 시 제목 포커스 이동 대칭화', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    (AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock).mockImplementation(() => Promise.resolve(false));
  });

  const focusedTitleCalls = (send: jest.SpyInstance) =>
    send.mock.calls.filter(
      ([n, ev]) => ev === 'focus' && (n as {props?: {testID?: string; accessibilityLabel?: string}})?.props?.testID === 'settings-confirm-title',
    );

  test('일반 설정 진입에서 [다시 보여 주기]를 누르면 StopShareConfirm 과 대칭으로 확인 제목으로 초점이 이동한다', async () => {
    await renderParentScreen({api: createFakeApi({linked: true, consented: false})});
    const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    await press('다시 보여 주기');
    const title = await waitFor(() => screen.getByTestId('settings-confirm-title'));
    expect(title.props.accessibilityRole).toBe('header');
    expect(title.props.accessibilityLabel).toBe(copy.settings.resume_confirm);
    await waitFor(() => expect(focusedTitleCalls(send)).toHaveLength(1));

    // 닫고 다시 열어도 제목으로 초점이 다시 이동한다
    send.mockClear();
    await press(copy.settings.keep);
    expect(screen.queryByTestId('settings-confirm')).toBeNull();
    await press('다시 보여 주기');
    await waitFor(() => expect(focusedTitleCalls(send)).toHaveLength(1));
  });

  test('fromDeclined(P3 다시 정하기) 진입은 첫 포커스 중복 없이 1회, 닫고 다시 펼치면 제목으로 초점이 이동한다', async () => {
    (AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock).mockImplementation(() => Promise.resolve(true));
    const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    render(<AppRoot api={createFakeApi({linked: true, consented: false})} role="parent" restore />);
    await waitFor(() => screen.getByTestId('date-line'));
    await press('다시 정하기');
    await waitFor(() => screen.getByTestId('settings-confirm-title'));
    await waitFor(() => expect(focusedTitleCalls(send)).toHaveLength(1));

    send.mockClear();
    await press(copy.settings.keep);
    expect(screen.queryByTestId('settings-confirm')).toBeNull();
    await press('다시 보여 주기');
    await waitFor(() => expect(focusedTitleCalls(send)).toHaveLength(1));
  });
});
