// 기획 v2.1 Q13: 그달 첫 P7 마침 화면 아래 한 줄 '가족에게 이렇게 보여요' → 실제 자녀 화면 미리보기 + [그만 보여 주기]/[이대로 둘게요].
// 푸시 아님 · 다시 동의를 받지 않음 · 그만 보여 주기는 설정과 같은 확인 한 단계(같은 철회 경로).
import {act, fireEvent, screen, waitFor, within} from '@testing-library/react-native';
import {renderParentScreen} from '../testUtils/parentScreen';
import {createFakeApi, type FakeOptions} from '../src/features/fakeApi';
import {createPrefs, setPrefsForTest, type Prefs} from '../src/lib/prefs';
import {memoryStore, type KeyValueStore} from '../src/lib/kvStore';
import {accountKey, clearAccountKeys, MONTH_PREVIEW_KEY} from '../src/lib/accountStore';
import {claimMonthPreview, kstYm, monthPreviewDue} from '../src/features/course/monthPreview';
import {copy} from '../src/copy/copy';
import {AccessibilityInfo} from 'react-native';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({width: 320, height: 640, scale: 2.75, fontScale: mockFontScale}),
}));

let store: KeyValueStore;
let p: Prefs;
beforeEach(() => {
  store = memoryStore();
  p = createPrefs(store);
  setPrefsForTest(p);
});
afterEach(() => {
  setPrefsForTest(null);
  mockFontScale = 1;
  (AccessibilityInfo.isReduceMotionEnabled as unknown as jest.Mock).mockImplementation(() => Promise.resolve(false));
});

const LINE = copy.done.month_preview;

describe('그달 첫 판정(claimMonthPreview)', () => {
  const at = (iso: string) => new Date(iso);
  test('그달 첫 1회만, 같은 달 두 번째는 안 뜸', async () => {
    expect(await claimMonthPreview({shared: true, tag: 'a', now: at('2026-12-03T03:00:00Z'), prefs: p})).toBe(true);
    expect(await claimMonthPreview({shared: true, tag: 'a', now: at('2026-12-03T05:00:00Z'), prefs: p})).toBe(false);
    expect(await claimMonthPreview({shared: true, tag: 'a', now: at('2026-12-28T05:00:00Z'), prefs: p})).toBe(false);
  });
  test('KST 달 경계: UTC 11-30 15:00 = KST 12-01 00:00 이면 새 달', async () => {
    expect(kstYm(at('2026-11-30T14:59:59Z'))).toBe('2026-11');
    expect(kstYm(at('2026-11-30T15:00:00Z'))).toBe('2026-12');
    expect(await claimMonthPreview({shared: true, tag: 'a', now: at('2026-11-30T14:00:00Z'), prefs: p})).toBe(true); // KST 11-30 23시
    expect(await claimMonthPreview({shared: true, tag: 'a', now: at('2026-11-30T15:30:00Z'), prefs: p})).toBe(true); // KST 12-01 00:30
    expect(await claimMonthPreview({shared: true, tag: 'a', now: at('2026-12-31T14:59:00Z'), prefs: p})).toBe(false); // KST 12-31 23:59
    expect(await claimMonthPreview({shared: true, tag: 'a', now: at('2026-12-31T15:00:00Z'), prefs: p})).toBe(true); // KST 1월
  });
  test('답을 보여 주지 않는 중이면 안 뜨고, 그달 기록도 남기지 않는다(그 뒤 보여 주기를 켜면 그달에 뜰 수 있음)', async () => {
    const now = at('2026-12-03T03:00:00Z');
    expect(await claimMonthPreview({shared: false, tag: 'a', now, prefs: p})).toBe(false);
    expect(await store.getItem(accountKey(MONTH_PREVIEW_KEY, 'a'))).toBeNull();
    expect(await claimMonthPreview({shared: true, tag: 'a', now, prefs: p})).toBe(true);
  });
  test('계정별: 같은 기기 다른 계정은 따로, 계정 가명값이 없으면 안 뜸', async () => {
    const now = at('2026-12-03T03:00:00Z');
    expect(await claimMonthPreview({shared: true, tag: 'a', now, prefs: p})).toBe(true);
    expect(await claimMonthPreview({shared: true, tag: 'b', now, prefs: p})).toBe(true);
    expect(await claimMonthPreview({shared: true, tag: null, now, prefs: p})).toBe(false);
  });
  test('로그아웃·계정 삭제(clearAccountKeys) 때 그 계정 기록을 지운다', async () => {
    await claimMonthPreview({shared: true, tag: 'a', now: at('2026-12-03T03:00:00Z'), prefs: p});
    await clearAccountKeys(store, 'a');
    expect(await store.getItem(accountKey(MONTH_PREVIEW_KEY, 'a'))).toBeNull();
  });
  test('저장소 읽기 실패면 띄우지 않는다(같은 달에 거듭 뜨지 않게, 안전한 쪽)', async () => {
    const broken: KeyValueStore = {getItem: async () => Promise.reject(new Error('x')), setItem: async () => {}, removeItem: async () => {}};
    expect(await claimMonthPreview({shared: true, tag: 'a', now: at('2026-12-03T03:00:00Z'), prefs: createPrefs(broken)})).toBe(false);
  });
  test('기록(쓰기) 실패면 띄우지 않는다(매 P7 마다 뜨지 않게, 리뷰)', async () => {
    const noWrite: KeyValueStore = {getItem: async () => null, setItem: async () => Promise.reject(new Error('x')), removeItem: async () => {}};
    expect(await claimMonthPreview({shared: true, tag: 'a', now: at('2026-12-03T03:00:00Z'), prefs: createPrefs(noWrite)})).toBe(false);
  });
  test('판정(monthPreviewDue)은 기록하지 않는다 — 줄을 그릴 때 기록', async () => {
    expect(await monthPreviewDue({shared: true, tag: 'a', now: at('2026-12-03T03:00:00Z'), prefs: p})).toBe('2026-12');
    expect(await store.getItem(accountKey(MONTH_PREVIEW_KEY, 'a'))).toBeNull();
  });
});

async function openDone(opts: FakeOptions = {}) {
  const api = createFakeApi({linked: true, consented: true, completedSteps: ['photo', 'question', 'hangul'], ...opts});
  await renderParentScreen({route: 'CourseDone', api, ready: 'p7-title'});
  await waitFor(() => screen.getByText(/도장을 찍었어요/));
  return api;
}
const settle = () =>
  act(async () => {
    await new Promise<void>(r => setTimeout(r, 1500)); // P7 연출(1초 안)이 끝난 뒤에도 안 뜨는지
  });
const lineShown = () => screen.queryByRole('link', {name: LINE}) ?? screen.queryByRole('button', {name: LINE});

describe('P7 한 줄', () => {
  test('그달 첫 P7: 본문 아래 한 줄이 뜬다(마지막 항목, 동작 그대로)', async () => {
    await openDone();
    await waitFor(() => expect(lineShown()).toBeTruthy());
    const ids = screen.UNSAFE_root.findAll(n => typeof n.props?.testID === 'string' && n.props.testID.startsWith('p7-item-')).map(n => n.props.testID);
    expect([...new Set(ids)].pop()).toBe('p7-item-month');
    expect(await store.getItem(accountKey(MONTH_PREVIEW_KEY, 'fake-account'))).toBe(kstYm());
  });
  test('같은 달 두 번째 P7 에는 안 뜬다', async () => {
    await store.setItem(accountKey(MONTH_PREVIEW_KEY, 'fake-account'), kstYm());
    await openDone();
    await settle();
    expect(lineShown()).toBeNull();
  });
  test('다른 계정이 이 달에 봤어도 이 계정 첫 P7 이면 뜬다', async () => {
    await store.setItem(accountKey(MONTH_PREVIEW_KEY, 'other'), kstYm());
    await openDone();
    await waitFor(() => expect(lineShown()).toBeTruthy());
  });
  test('동의 없음(거부·철회)이면 안 뜨고 기록도 없다', async () => {
    await openDone({consented: false});
    await settle();
    expect(lineShown()).toBeNull();
    expect(await store.getItem(accountKey(MONTH_PREVIEW_KEY, 'fake-account'))).toBeNull();
  });
  test('연출 중에 [알겠어요]로 나가면 그달 기록을 남기지 않는다(다음 P7 에 뜸, 리뷰)', async () => {
    (AccessibilityInfo.isReduceMotionEnabled as unknown as jest.Mock).mockImplementation(() => new Promise(() => {})); // 연출 판정 전에 머문다
    await renderParentScreen({route: 'CourseDone', api: createFakeApi({linked: true, consented: true}), ready: 'p7-title'});
    await settle();
    expect(lineShown()).toBeNull();
    expect(await store.getItem(accountKey(MONTH_PREVIEW_KEY, 'fake-account'))).toBeNull();
  });
  test('기기 저장(쓰기)이 안 되면 줄을 그리지 않는다', async () => {
    setPrefsForTest(createPrefs({getItem: async () => null, setItem: async () => Promise.reject(new Error('x')), removeItem: async () => {}}));
    await openDone();
    await settle();
    expect(lineShown()).toBeNull();
  });
  test('큰 글자 200%(본문 먼저 배치): 줄은 마운트 아래 맨 끝, 숨기지 않음, 읽기 이름 = 보이는 글', async () => {
    mockFontScale = 2;
    await openDone();
    await waitFor(() => expect(lineShown()).toBeTruthy());
    const ids = [...new Set(screen.UNSAFE_root.findAll(n => typeof n.props?.testID === 'string' && n.props.testID.startsWith('p7-item-')).map(n => n.props.testID))];
    expect(ids.slice(-4)).toEqual(['p7-item-mount', 'p7-item-family', 'p7-item-read', 'p7-item-month']);
    expect(screen.getByTestId('p7-month-preview')).toBeTruthy();
  });
  test('한 줄은 P7 나머지처럼 가운데 정렬(#309 QA-2 L2)', async () => {
    await openDone();
    await waitFor(() => expect(lineShown()).toBeTruthy());
    const {StyleSheet} = require('react-native');
    expect(StyleSheet.flatten(screen.getByTestId('p7-month-preview-wrap').props.style).alignSelf).toBe('center');
  });
  test('동작 줄이기(화면 읽기 포함)에서도 연출 끝 상태 뒤 한 줄이 뜬다', async () => {
    (AccessibilityInfo.isReduceMotionEnabled as unknown as jest.Mock).mockImplementation(() => Promise.resolve(true));
    await openDone();
    await waitFor(() => expect(lineShown()).toBeTruthy());
  });
  test('미연결이면 안 뜬다', async () => {
    await openDone({linked: false});
    await settle();
    expect(lineShown()).toBeNull();
  });
});

async function openFromLine(opts: FakeOptions = {}) {
  const api = await openDone(opts);
  const line = await waitFor(() => {
    const l = lineShown();
    expect(l).toBeTruthy();
    return l!;
  });
  await act(async () => {
    fireEvent.press(line);
  });
  await waitFor(() => expect(screen.queryByTestId('preview-loading')).toBeNull());
  return api;
}

describe('미리보기(P13 재사용) + 같은 무게 두 버튼', () => {
  test('실제 자녀 화면 미리보기와 [그만 보여 주기]/[이대로 둘게요] — 같은 모양, 다시 동의 묻는 글 없음', async () => {
    await openFromLine({latest: {prompt: null, choiceLabel: '가을', answeredDate: '2025-11-16'}, history: []});
    expect(screen.getByTestId('preview-device')).toBeTruthy();
    expect(screen.getByTestId('preview-latest')).toBeTruthy();
    const stop = screen.getByRole('button', {name: copy.settings.stop});
    const keep = screen.getByRole('button', {name: copy.settings.preview.keep_as_is});
    expect(StyleSheetFlat(stop)).toEqual(StyleSheetFlat(keep)); // 같은 무게(같은 모양)
    expect(screen.queryByRole('button', {name: copy.settings.preview.ok})).toBeNull();
    expect(screen.queryByText(copy.consent.title)).toBeNull(); // 동의 화면 글을 다시 보이지 않는다
    expect(screen.queryByRole('button', {name: copy.settings.resume_yes})).toBeNull();
    // #309 QA-2 M1 리드 결정: 두 버튼은 하단 고정이 아니라 미리보기 본문 끝(가족 화면 아래), 하단 고정 영역 없음
    expect(screen.queryByTestId('screen-dock')).toBeNull();
    const choice = screen.getByTestId('preview-month-choice');
    expect(within(choice).getAllByRole('button').map(b => b.props.accessibilityLabel ?? '')).toHaveLength(2);
    const body = screen.getByTestId('screen-body');
    const order = body.findAll(n => ['preview-device', 'preview-notes', 'preview-month-choice'].includes(n.props?.testID)).map(n => n.props.testID);
    expect([...new Set(order)]).toEqual(['preview-device', 'preview-notes', 'preview-month-choice']);
  });
  test('확인 칸이 열리면 화면 읽기 초점이 칸 제목(머리글)으로 간다(#309 QA-2 M2), 닫으면 [그만 보여 주기]로', async () => {
    await openFromLine();
    const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    await act(async () => {
      fireEvent.press(screen.getByRole('button', {name: copy.settings.stop}));
    });
    const title = screen.getByTestId('settings-confirm-title');
    expect(title.props.accessibilityRole).toBe('header');
    expect(title.props.accessibilityLabel).toBe(copy.settings.stop_title);
    // 초점을 받은 요소(테스트 렌더러의 호스트 컴포넌트)를 testID·읽기 이름으로 본다
    const focusedIds = () => send.mock.calls.filter(([, ev]) => ev === 'focus').map(([n]) => {
      const props = (n as {props?: {testID?: string; accessibilityLabel?: string}}).props ?? {};
      return props.testID ?? props.accessibilityLabel;
    });
    await waitFor(() => expect(focusedIds()).toContain('settings-confirm-title'));
    send.mockClear();
    await act(async () => {
      fireEvent.press(within(screen.getByTestId('settings-confirm')).getByRole('button', {name: copy.settings.keep}));
    });
    await waitFor(() => expect(focusedIds()).toContain(copy.settings.stop));
    send.mockRestore();
  });
  test('[이대로 둘게요] → P7 로 돌아가고 동의는 그대로', async () => {
    const api = await openFromLine();
    const withdraw = jest.spyOn(api, 'withdrawConsent');
    const give = jest.spyOn(api, 'giveConsent');
    const log = jest.spyOn(api, 'logEvent');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', {name: copy.settings.preview.keep_as_is}));
    });
    await waitFor(() => screen.getByTestId('p7-title'));
    expect(withdraw).not.toHaveBeenCalled();
    expect(give).not.toHaveBeenCalled(); // 다시 동의를 받지 않는다(#309 QA-3 L1)
    expect(log.mock.calls.map(c => c[0]).filter(n => /consent/.test(String(n)))).toEqual([]); // 동의 이벤트 없음
  });
  test('[그만 보여 주기] → 설정과 같은 확인 한 단계 → 철회(consent_revoked) → 보여 주지 않는 중 미리보기', async () => {
    const api = await openFromLine();
    const withdraw = jest.spyOn(api, 'withdrawConsent');
    const log = jest.spyOn(api, 'logEvent');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', {name: copy.settings.stop}));
    });
    const panel = screen.getByTestId('settings-confirm');
    expect(within(panel).getByText(copy.settings.stop_title)).toBeTruthy();
    expect(within(panel).getByText(copy.settings.stop_body)).toBeTruthy();
    expect(withdraw).not.toHaveBeenCalled(); // 한 번 더 확인 전에는 철회하지 않는다
    // 닫기 → 그대로
    await act(async () => {
      fireEvent.press(within(panel).getByRole('button', {name: copy.settings.keep}));
    });
    expect(screen.queryByTestId('settings-confirm')).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', {name: copy.settings.stop}));
    });
    await act(async () => {
      fireEvent.press(within(screen.getByTestId('settings-confirm')).getByRole('button', {name: copy.settings.stop}));
    });
    await waitFor(() => screen.getByText(copy.settings.stopped));
    expect(withdraw).toHaveBeenCalledTimes(1);
    expect(log.mock.calls.map(c => c[0]).filter(n => n === 'consent_revoked')).toHaveLength(1); // 설정·P16 과 같은 공용 철회(#309 QA-3 L2)
    await waitFor(() => screen.getByTestId('preview-not-shared'));
    expect(screen.queryByRole('button', {name: copy.settings.preview.keep_as_is})).toBeNull();
    // 돌아가면 P7 의 한 줄은 사라진다(보여 주지 않는 중)
    await act(async () => {
      fireEvent.press(screen.getByRole('button', {name: copy.settings.preview.ok}));
    });
    await waitFor(() => screen.getByTestId('p7-title'));
    expect(lineShown()).toBeNull();
  });
  test('미리보기를 불러오지 못하면 두 버튼 대신 [알겠어요] — 보기 전에 정하게 하지 않는다(리뷰)', async () => {
    const api = await openDone();
    await waitFor(() => expect(lineShown()).toBeTruthy());
    jest.spyOn(api, 'parentPreviewChildView').mockRejectedValue(new Error('x'));
    await act(async () => {
      fireEvent.press(lineShown()!);
    });
    await waitFor(() => screen.getByTestId('preview-failed'));
    expect(screen.queryByRole('button', {name: copy.settings.preview.keep_as_is})).toBeNull();
    expect(screen.queryByRole('button', {name: copy.settings.stop})).toBeNull();
    expect(screen.getByRole('button', {name: copy.settings.preview.ok})).toBeTruthy();
  });
  test('설정의 같은 확인 칸도 열리면 초점이 칸 제목으로(공용 StopShareConfirm, #309 QA-2 M2)', async () => {
    await renderParentScreen();
    const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    await act(async () => {
      fireEvent.press(screen.getAllByRole('button', {name: new RegExp(copy.settings.stop)})[0]);
    });
    expect(screen.getByTestId('settings-confirm-title').props.accessibilityRole).toBe('header');
    await waitFor(() =>
      expect(send.mock.calls.filter(([, ev]) => ev === 'focus').map(([n]) => (n as {props?: {testID?: string}}).props?.testID)).toContain('settings-confirm-title'),
    );
    send.mockRestore();
  });
  test('200%: 결정 두 버튼이 본문 끝에 있으면 ds \'더 있음\' 띠(옛 흐림 아님), 끝까지 내리면 사라짐 + 확인 칸 showRange 그대로(#309 QA-2 L)', async () => {
    mockFontScale = 2;
    await openFromLine();
    const {ScrollView} = require('react-native');
    const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
    const body = screen.getByTestId('screen-body');
    const H = {includeHiddenElements: true};
    await act(async () => {
      fireEvent(body, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 320, height: 300}}});
      fireEvent(body, 'contentSizeChange', 320, 1200);
    });
    expect(screen.getByTestId('more-band', H)).toBeTruthy();
    expect(screen.queryByTestId('screen-more', H)).toBeNull();
    // 끝까지 내리면 띠가 없어진다
    await act(async () => {
      fireEvent(body, 'momentumScrollEnd', {nativeEvent: {contentOffset: {y: 900}, contentSize: {height: 1200}, layoutMeasurement: {height: 300}}});
    });
    expect(screen.queryByTestId('more-band', H)).toBeNull();
    // 위로 돌아가 확인 칸을 열면 칸 끝까지 보이게 스크롤한다(showRange 회귀 없음)
    await act(async () => {
      fireEvent(body, 'momentumScrollEnd', {nativeEvent: {contentOffset: {y: 0}, contentSize: {height: 1200}, layoutMeasurement: {height: 300}}});
    });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', {name: copy.settings.stop}));
    });
    scrollTo.mockClear();
    await act(async () => {
      fireEvent(screen.getByTestId('settings-confirm'), 'layout', {nativeEvent: {layout: {x: 0, y: 900, width: 300, height: 260}}});
    });
    expect(scrollTo).toHaveBeenLastCalledWith({y: 900 + 260 - 300 + 12, animated: true});
  });
  test('설정에서 연 미리보기는 그대로 [알겠어요] 하나', async () => {
    await renderParentScreen({route: 'FamilyPreview', ready: 'preview-device'});
    await waitFor(() => expect(screen.queryByTestId('preview-loading')).toBeNull());
    expect(screen.getByRole('button', {name: copy.settings.preview.ok})).toBeTruthy();
    expect(screen.queryByRole('button', {name: copy.settings.preview.keep_as_is})).toBeNull();
  });
});

function StyleSheetFlat(el: {props: {style?: unknown}}) {
  const {StyleSheet} = require('react-native');
  return StyleSheet.flatten(typeof el.props.style === 'function' ? el.props.style({pressed: false}) : el.props.style);
}

describe('useFoldGap: 요소 수가 늦게 늘면 따라간다(P7 Q13 한 줄, 리뷰)', () => {
  test('3 → 4개가 되면 넷째 요소도 접힘 판정에 든다', () => {
    const {renderHook} = require('@testing-library/react-native');
    const {useFoldGap} = require('../src/ui/ds/useFoldGap');
    const lay = (y: number, height: number) => ({nativeEvent: {layout: {x: 0, y, width: 300, height}}});
    const {result, rerender} = renderHook(({n}: {n: number}) => useFoldGap(n, 16, 1), {initialProps: {n: 3}});
    act(() => {
      result.current.onViewport(400);
      result.current.onBlock(lay(0, 0));
      [100, 100, 100].forEach((h, i) => result.current.onItem(i)(lay(0, h)));
    });
    expect([0, 1, 2, 3].map(i => result.current.gapStyle(i))).toEqual([undefined, undefined, undefined, undefined]);
    rerender({n: 4});
    act(() => result.current.onItem(3)(lay(0, 80))); // 3*100 + 3*16 = 348 에서 시작, 428 에서 끝 → 400 접힘에 걸림
    expect(result.current.gapStyle(3)).toEqual({marginTop: expect.any(Number)});
  });
  test('4 → 3개로 줄면(철회 뒤 한 줄이 사라짐) 넷째 간격이 풀리고 남은 요소로 다시 판정한다(#309 QA-2 L5)', () => {
    const {renderHook} = require('@testing-library/react-native');
    const {useFoldGap} = require('../src/ui/ds/useFoldGap');
    const lay = (y: number, height: number) => ({nativeEvent: {layout: {x: 0, y, width: 300, height}}});
    const {result, rerender} = renderHook(({n}: {n: number}) => useFoldGap(n, 16, 1), {initialProps: {n: 4}});
    act(() => {
      result.current.onViewport(400);
      result.current.onBlock(lay(0, 0));
      [100, 100, 100, 80].forEach((h, i) => result.current.onItem(i)(lay(0, h)));
    });
    expect(result.current.gapStyle(3)).toEqual({marginTop: expect.any(Number)});
    rerender({n: 3});
    expect([0, 1, 2, 3].map(i => result.current.gapStyle(i))).toEqual([undefined, undefined, undefined, undefined]);
  });
});
