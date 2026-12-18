// N57(12-18): C7 자녀 설정 접힘 맞춤을 묶음 단위 → 행 단위로, 모든 배율에서(R-15 '모든 배율에서 접힘 경계는 줄·요소 경계').
// 에뮬레이터 실측(docs/team/qa/evidence/2026-12-18-n57-c7-fold): 360×780 100·115·130%에서 '앱' 묶음 제목만 첫 화면 끝에 남고(115%는 띠에 반쯤 가림),
// 320×640 100%는 '로그인' 행, 130·150%는 '가족 연결' 행이 띠에 잘렸다. 예전에는 큰 글자(1.6 이상)에서만 켰다 —
// 100%·150%에서 계정 묶음을 통째로 밀면 첫 화면 절반이 비어서. 행 하나씩 밀면 빈 곳은 잘린 행 하나 높이뿐이다.
import {Platform, PermissionsAndroid, StyleSheet} from 'react-native';
import {act, fireEvent, screen, waitFor} from '@testing-library/react-native';
import {createFakeApi} from '../src/features/fakeApi';
import {renderChildScreen} from '../testUtils/childScreen';
import {MORE_BAND_H} from '../src/ui/ds/MoreBand';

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
  expect(units()).toEqual(['parent-parent-1-name', 'parent-parent-1-newphone', 'account-login', 'account-logout', 'account-delete', 'app-info', 'foot']);
  // jest 기본은 알림 권한 상태를 모름 → '가족 연결' 행이 그려지지 않아 숨은 자리에만 있다
  expect(screen.getByTestId('c7-hidden-account-push')).toBeTruthy();
  const titleIn = (key: string, title: string) => screen.getByTestId(`c7-unit-${key}`).findAll(n => n.props.accessibilityRole === 'header' && n.props.children === title).length;
  expect(titleIn('parent-parent-1-name', '엄마')).toBeGreaterThan(0);
  expect(titleIn('account-login', '계정')).toBeGreaterThan(0);
  expect(titleIn('app-info', '앱')).toBeGreaterThan(0);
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
  expect(seg('account-logout').borderTopLeftRadius ?? 0).toBe(0);
  expect(seg('account-logout').borderBottomLeftRadius ?? 0).toBe(0);
  expect(seg('account-delete').borderBottomLeftRadius).toBeGreaterThan(0);
  expect(seg('account-delete').paddingBottom).toBe(4);
  expect(seg('app-info').borderTopLeftRadius).toBeGreaterThan(0);
  expect(seg('app-info').borderBottomLeftRadius).toBeGreaterThan(0);
  // 묶음 첫 단위만 위 간격(첫 묶음 제외), 같은 카드 안 행은 0
  expect(flat('c7-unit-parent-parent-1-name').paddingTop ?? 0).toBe(0);
  expect(flat('c7-unit-parent-parent-1-newphone').paddingTop ?? 0).toBe(0);
  expect(flat('c7-unit-account-login').paddingTop).toBeGreaterThan(0);
  expect(flat('c7-unit-account-logout').paddingTop ?? 0).toBe(0);
  expect(flat('c7-unit-app-info').paddingTop).toBeGreaterThan(0);
  units().forEach(k => expect(mt(k)).toBe(0));
});

test('100%(360×780 실측): 첫 화면 끝에 \'앱\' 제목만 걸치면 제목 + 행을 통째로 민다(예전엔 100%에서 접힘 계산이 꺼져 제목만 남았다)', async () => {
  await renderLinked();
  await waitFor(() => screen.getByTestId('c7-unit-account-login'));
  // 위에서부터: 엄마 이름 80 · 새 폰 90 · 계정(제목+로그인) 110 · 로그아웃 60 · 지우기 60 = 400, 앱(제목+행) 400~500 · 접힘 = 440 − 24 = 416
  await layFold(440, {'parent-parent-1-name': 80, 'parent-parent-1-newphone': 90, 'account-login': 110, 'account-logout': 60, 'account-delete': 60, 'app-info': 100, foot: 40});
  expect(mt('app-info')).toBe(440 - MORE_BAND_H - 400 + 1);
  ['parent-parent-1-name', 'parent-parent-1-newphone', 'account-login', 'account-logout', 'account-delete', 'foot'].forEach(k => expect(mt(k)).toBe(0));
});

test('카드 안 행이 걸치면 그 행만 민다(계정 묶음 통째가 아니라) — 잘린 자리 위아래 조각 모서리를 둥글게', async () => {
  await renderLinked();
  await waitFor(() => screen.getByTestId('c7-unit-account-login'));
  // 이름 80 · 새 폰 90 · 계정(제목+로그인) 110 = 280, 로그아웃 280~340 이 접힘 316 에 걸침
  await layFold(340, {'parent-parent-1-name': 80, 'parent-parent-1-newphone': 90, 'account-login': 110});
  expect(mt('account-logout')).toBe(340 - MORE_BAND_H - 280 + 1);
  expect(mt('account-login')).toBe(0);
  expect(flat('c7-seg-account-login').borderBottomLeftRadius).toBeGreaterThan(0); // 첫 화면 쪽 조각 아래
  expect(flat('c7-seg-account-logout').borderTopLeftRadius).toBeGreaterThan(0); // 민 조각 위
  // 모서리만 바뀌고 여백은 그대로(높이가 바뀌면 판정이 흔들린다)
  expect(flat('c7-seg-account-login').paddingBottom ?? 0).toBe(0);
  expect(flat('c7-seg-account-logout').paddingTop ?? 0).toBe(0);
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
    await layFold(470, {'parent-parent-1-name': 120, 'parent-parent-1-newphone': 117, 'account-push': 215});
    expect(mt('account-push')).toBe(470 - MORE_BAND_H - 237 + 1);
    expect(mt('parent-parent-1-newphone')).toBe(0);
  } finally {
    Object.defineProperty(Platform, 'OS', {value: prevOS, configurable: true, writable: true});
  }
});
