// N57(12-18): C7 자녀 설정 접힘 맞춤을 묶음 단위 → 행 단위로, 모든 배율에서(R-15 '모든 배율에서 접힘 경계는 줄·요소 경계').
// 에뮬레이터 실측(docs/team/qa/evidence/2026-12-18-n57-c7-fold): 360×780 100·115·130%에서 '앱' 묶음 제목만 첫 화면 끝에 남고(115%는 띠에 반쯤 가림),
// 320×640 100%는 '로그인' 행, 130·150%는 '가족 연결' 행이 띠에 잘렸다. 예전에는 큰 글자(1.6 이상)에서만 켰다 —
// 100%·150%에서 계정 묶음을 통째로 밀면 첫 화면 절반이 비어서. 행 하나씩 밀면 빈 곳은 잘린 행 하나 높이뿐이다.
import {Platform, PermissionsAndroid, StyleSheet} from 'react-native';
import {act, fireEvent, screen, waitFor} from '@testing-library/react-native';
import {createFakeApi} from '../src/features/fakeApi';
import {renderChildScreen} from '../testUtils/childScreen';
import {MORE_BAND_H} from '../src/ui/ds/MoreBand';
import {space} from '../src/ui/tokens';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({width: 360, height: 780, scale: 3, fontScale: mockFontScale}),
}));
afterEach(() => {
  mockFontScale = 1;
  jest.restoreAllMocks();
});

const linkedApi = () => createFakeApi({consented: true, parentTitle: '엄마', childFamily: true, childLinked: true});
const units = () =>
  screen.UNSAFE_root.findAll(n => typeof n.type === 'string' && /^c7-unit-/.test(n.props?.testID ?? '')).map(n => (n.props.testID as string).replace('c7-unit-', ''));
const flat = (id: string) => (StyleSheet.flatten(screen.getByTestId(id).props.style) ?? {}) as Record<string, number | undefined>;
const mt = (key: string) => flat(`c7-unit-${key}`).marginTop ?? 0;
const lay = (id: string, h: number) => fireEvent(screen.getByTestId(id), 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 312, height: h}}});

/** 본문 영역 area, 단위 높이 hs(없으면 dflt)로 잰 값을 넣는다. 접힘 창 = area − 띠(24) − 아래 여백(jest 0) */
async function layFold(area: number, hs: Record<string, number>, dflt = 60) {
  const keys = units();
  await act(async () => {
    lay('screen-body-area', area);
    lay('c7-block', 0);
    keys.forEach(k => lay(`c7-unit-${k}`, hs[k] ?? dflt));
  });
  return keys;
}

async function renderLinked() {
  await renderChildScreen({api: linkedApi()});
  await waitFor(() => screen.getByTestId('c7-unit-account-logout'));
}

test('단위 = 행 하나씩, 묶음 제목은 그 묶음 첫 행 단위 안(제목만 홀로 남지 않게). 알림 행이 안 보이면 단위에서 빠진다', async () => {
  await renderLinked();
  await waitFor(() => screen.getByTestId('c7-unit-account-login'));
  expect(units()).toEqual([
    'parent-parent-1-name',
    'parent-parent-1-newphone',
    'account-login',
    'account-subscription',
    'account-logout',
    'account-delete',
    'account-withdrawal',
    'app-info',
    'app-policy',
    'role-reset-role',
    'foot',
  ]);
  // jest 기본은 알림 권한 상태를 모름 → '가족 연결' 행이 그려지지 않아 숨은 자리에만 있다
  expect(screen.getByTestId('c7-hidden-account-push')).toBeTruthy();
  const titleIn = (key: string, title: string) => screen.getByTestId(`c7-unit-${key}`).findAll(n => n.props.accessibilityRole === 'header' && n.props.children === title).length;
  expect(titleIn('parent-parent-1-name', '엄마')).toBeGreaterThan(0);
  expect(titleIn('account-login', '계정')).toBeGreaterThan(0);
  expect(titleIn('app-info', '앱')).toBeGreaterThan(0);
  expect(titleIn('role-reset-role', '가족 화면')).toBeGreaterThan(0);
  expect(titleIn('account-logout', '계정')).toBe(0);
});

test('평소 모습은 예전 한 장 카드: 묶음 안 행 사이 간격 없음, 첫 행만 위 모서리·끝 행만 아래 모서리, 묶음 사이만 간격', async () => {
  await renderLinked();
  await waitFor(() => screen.getByTestId('c7-unit-account-login'));
  await layFold(2000, {}); // 다 들어감 → 밀지 않음
  const seg = (k: string) => flat(`c7-seg-${k}`);
  expect(seg('account-login').borderTopLeftRadius).toBeGreaterThan(0);
  expect(seg('account-login').paddingTop).toBe(4);
  expect(seg('account-login').borderBottomLeftRadius ?? 0).toBe(0);
  expect(seg('account-subscription').borderTopLeftRadius ?? 0).toBe(0);
  expect(seg('account-logout').borderTopLeftRadius ?? 0).toBe(0);
  expect(seg('account-logout').borderBottomLeftRadius ?? 0).toBe(0);
  expect(seg('account-delete').borderBottomLeftRadius ?? 0).toBe(0);
  expect(seg('account-withdrawal').borderBottomLeftRadius).toBeGreaterThan(0);
  expect(seg('account-withdrawal').paddingBottom).toBe(4);
  expect(seg('app-info').borderTopLeftRadius).toBeGreaterThan(0);
  expect(seg('app-info').borderBottomLeftRadius ?? 0).toBe(0);
  expect(seg('app-policy').borderBottomLeftRadius).toBeGreaterThan(0);
  expect(seg('role-reset-role').borderTopLeftRadius).toBeGreaterThan(0);
  expect(seg('role-reset-role').borderBottomLeftRadius).toBeGreaterThan(0);
  // 묶음 첫 단위만 위 간격(첫 묶음 제외), 같은 카드 안 행은 0
  expect(flat('c7-unit-parent-parent-1-name').paddingTop ?? 0).toBe(0);
  expect(flat('c7-unit-parent-parent-1-newphone').paddingTop ?? 0).toBe(0);
  expect(flat('c7-unit-account-login').paddingTop).toBeGreaterThan(0);
  expect(flat('c7-unit-account-logout').paddingTop ?? 0).toBe(0);
  expect(flat('c7-unit-app-info').paddingTop).toBeGreaterThan(0);
  expect(flat('c7-unit-app-policy').paddingTop ?? 0).toBe(0);
  expect(flat('c7-unit-role-reset-role').paddingTop).toBeGreaterThan(0);
  units().forEach(k => expect(mt(k)).toBe(0));
});

test('100%(360×780 실측): 첫 화면 끝에 \'앱\' 제목만 걸치면 제목 + 행을 통째로 민다(예전엔 100%에서 접힘 계산이 꺼져 제목만 남았다)', async () => {
  await renderLinked();
  await waitFor(() => screen.getByTestId('c7-unit-account-login'));
  // 위에서부터: 엄마 이름 80 · 새 폰 90 · 계정(제목+로그인) 110 · 구독 40 · 로그아웃 40 · 지우기 20 · 탈퇴 20 = 400, 앱(제목+행) 400~500 · 접힘 = 440 − 24 = 416
  await layFold(440, {
    'parent-parent-1-name': 80,
    'parent-parent-1-newphone': 90,
    'account-login': 110,
    'account-subscription': 40,
    'account-logout': 40,
    'account-delete': 20,
    'account-withdrawal': 20,
    'app-info': 100,
    'app-policy': 60,
    'role-reset-role': 80,
    foot: 40,
  });
  expect(mt('app-info')).toBe(440 - MORE_BAND_H - 400 + 1);
  ['parent-parent-1-name', 'parent-parent-1-newphone', 'account-login', 'account-subscription', 'account-logout', 'account-delete', 'account-withdrawal', 'app-policy', 'role-reset-role', 'foot'].forEach(k => expect(mt(k)).toBe(0));
});

test('카드 안 행이 걸치면 그 행만 민다(계정 묶음 통째가 아니라) — 잘린 자리 위아래 조각 모서리를 둥글게', async () => {
  await renderLinked();
  await waitFor(() => screen.getByTestId('c7-unit-account-login'));
  // 이름 80 · 새 폰 90 · 계정(제목+로그인) 110 = 280, 구독 280~340 이 접힘 316 에 걸침
  await layFold(316, {'parent-parent-1-name': 80, 'parent-parent-1-newphone': 90, 'account-login': 110});
  expect(mt('account-subscription')).toBe(316 - MORE_BAND_H - 280 + 1);
  expect(mt('account-login')).toBe(0);
  expect(flat('c7-seg-account-login').borderBottomLeftRadius).toBeGreaterThan(0); // 첫 화면 쪽 조각 아래
  expect(flat('c7-seg-account-subscription').borderTopLeftRadius).toBeGreaterThan(0); // 민 조각 위
  // 모서리만 바뀌고 여백은 그대로(높이가 바뀌면 판정이 흔들린다)
  expect(flat('c7-seg-account-login').paddingBottom ?? 0).toBe(0);
  expect(flat('c7-seg-account-subscription').paddingTop ?? 0).toBe(0);
});

test('첫 행(제목 포함 단위)은 밀지 않는다 — 첫 화면이 비지 않게(from 1)', async () => {
  await renderLinked();
  await waitFor(() => screen.getByTestId('c7-unit-account-login'));
  await layFold(150, {'parent-parent-1-name': 140});
  expect(mt('parent-parent-1-name')).toBe(0);
});

test('200%: 계정 제목 + \'가족 연결\' 행이 걸치면 제목째 민다(알림 행이 보일 때)', async () => {
  mockFontScale = 2;
  const prevOS = Platform.OS;
  Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true, writable: true});
  Object.defineProperty(Platform, 'Version', {value: 34, configurable: true, writable: true});
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
  try {
    await renderLinked();
    await waitFor(() => screen.getByTestId('c7-unit-account-push'));
    expect(screen.queryByTestId('c7-hidden-account-push')).toBeNull();
    // 이름·새 폰 묶음 237(실측), 계정(제목+가족 연결) 237~452 가 접힘 446 에 걸침
    await layFold(446, {'parent-parent-1-name': 120, 'parent-parent-1-newphone': 117, 'account-push': 215});
    expect(mt('account-push')).toBe(446 - MORE_BAND_H - 237 + 1);
    expect(mt('parent-parent-1-newphone')).toBe(0);
  } finally {
    Object.defineProperty(Platform, 'OS', {value: prevOS, configurable: true, writable: true});
  }
});

// N57 리뷰(medium 1건, 동의 안 함 — 시험으로 고정): '들어맞는 화면에서 민다 → 없던 넘침'은 생기지 않는다.
// Dock 없는 DsScreen 은 본문 아래 여백(space.bottom + insets.bottom)이 넘침 판정(content − view > MORE_SLACK)에 들어간다(옛 Screen.tsx:86 의
// '아래 여백만 잘린 것은 넘침이 아니다'는 Dock 판정 dockHidesContent 만). 그래서 넘치지 않는 한계 = 영역 − (space.bottom − MORE_SLACK) − insets.bottom
// = 접힘 창(영역 − 띠 − insets.bottom). 띠 높이·아래 여백·여유 중 하나가 바뀌면 이 시험이 먼저 깨진다 → C7 에 fitBottom 을 따로 넘겨야 한다.
test('불변(v3): MoreBand 영구 제거로 띠 높이 = 0', () => {
  expect(MORE_BAND_H).toBe(0);
});

test('리뷰 예(영역 600·블록 끝 590, v3): 갈색 MoreBand 띠 0건, 블록 끝이 접힘 창 이하면 밀지 않는다', async () => {
  await renderLinked();
  await waitFor(() => screen.getByTestId('c7-unit-account-login'));
  const body = screen.getByTestId('screen-body');
  const contentFor = (blockBottom: number) => blockBottom + space.bottom; // jest insets.bottom 0
  await layFold(600, {
    'parent-parent-1-name': 60,
    'parent-parent-1-newphone': 60,
    'account-login': 60,
    'account-subscription': 40,
    'account-logout': 50,
    'account-delete': 50,
    'account-withdrawal': 40,
    'app-info': 60,
    'app-policy': 50,
    'role-reset-role': 50,
    foot: 40,
  });
  await act(async () => {
    fireEvent(body, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 312, height: 600}}});
    fireEvent(body, 'contentSizeChange', 312, contentFor(576));
  });
  expect(screen.queryByTestId('screen-more-band', {includeHiddenElements: true})).toBeNull();
  units().forEach(k => expect(mt(k)).toBe(0));
  await act(async () => {
    lay('c7-unit-foot', 54);
    fireEvent(body, 'contentSizeChange', 312, contentFor(590));
  });
  expect(screen.queryByTestId('screen-more-band', {includeHiddenElements: true})).toBeNull();
});
