import React from 'react';
import {AccessibilityInfo, DeviceEventEmitter, NativeModules, Platform, StyleSheet} from 'react-native';
import {act, fireEvent, render, screen} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {SplashOverlay} from '../src/app/SplashOverlay';
import {resetSplash, SPLASH_REMOVE_WAIT_MS, SYMBOL_LOAD_CAP_MS, useNativeSplashHandOff} from '../src/app/splash';
import {createFakeApi} from '../src/features/fakeApi';
import {resetFirstScreenMotion} from '../src/features/link/RoleSelect';
import {GHDS_COLORS} from '../src/design-system';

// D-56(12-17 release 녹화): 네이티브 스플래시를 바로 떼면 시스템이 스플래시 복사본을 앱 창에 붙이기 전에 앱 첫 프레임이 한 번 보였다
// (첫 화면 → 스플래시 → 첫 화면). 스플래시가 시작 대기보다 오래 남으면 날아가기·흐려짐이 그 밑에서 돌아 안 보이기도 했다.
// JS 가 스플래시가 실제로 걷힌 때를 몰랐기 때문 → 네이티브가 복사본을 뗀 뒤 알리고(SplashRemoved), 그때까지 종이 덮개를 유지한다
declare const __dirname: string;
const fs: {readFileSync(f: string, e: 'utf8'): string} = require('fs');
const android = (p: string) => `${__dirname}/../android/app/${p}`;

const WAIT = 7;
let removedId: jest.Mock;
beforeEach(() => {
  resetFirstScreenMotion();
  resetSplash();
  removedId = jest.fn(() => -1);
  (NativeModules as {SplashModule?: unknown}).SplashModule = {hide: jest.fn(), waitId: () => WAIT, removedId, safetyLeftMs: () => 3000};
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const handOff = async () => {
  await act(async () => {
    fireEvent(screen.getByTestId('app-root'), 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 360, height: 780}}});
    screen.queryAllByTestId('brand-symbol', {includeHiddenElements: true}).forEach(n => fireEvent(n, 'load'));
    jest.advanceTimersByTime(200); // 시작 대기 끝
  });
};
const hide = () => (NativeModules as {SplashModule: {hide: jest.Mock}}).SplashModule.hide;
// 덮개가 따뜻한 한지색(#F5EFE6)으로 화면을 덮고 있는지
const papered = () =>
  screen
    .queryAllByTestId('splash-flight', {includeHiddenElements: true})
    .concat(screen.queryAllByTestId('splash-hold', {includeHiddenElements: true}))
    .some(n => n.findAll(c => StyleSheet.flatten(c.props.style)?.backgroundColor === GHDS_COLORS.hanji.bgPrimary, {deep: true}).length > 0);
const flightTimers = () => jest.getTimerCount();

test('걷기를 부른 뒤에도 네이티브가 복사본을 뗐다고 알릴 때까지 종이 덮개를 유지한다', async () => {
  render(<AppRoot api={createFakeApi()} />);
  await handOff();
  expect(hide()).toHaveBeenCalledWith(WAIT);
  expect(papered()).toBe(true);
  await act(async () => {
    DeviceEventEmitter.emit('SplashRemoved', WAIT);
  });
  expect(papered()).toBe(false);
});

test('다른 화면 틀의 뗌 알림은 무시한다', async () => {
  render(<AppRoot api={createFakeApi()} />);
  await handOff();
  await act(async () => {
    DeviceEventEmitter.emit('SplashRemoved', WAIT + 1);
  });
  expect(papered()).toBe(true);
});

test('뗌 알림이 오지 않으면 안전망 시간 뒤 걷힌 것으로 본다', async () => {
  render(<AppRoot api={createFakeApi()} />);
  await handOff();
  expect(papered()).toBe(true);
  await act(async () => {
    jest.advanceTimersByTime(SPLASH_REMOVE_WAIT_MS + 10);
  });
  expect(papered()).toBe(false);
});

// 리뷰(high) 1차: 느린 기기에서는 걷기 → 복사본 뗌이 수백 ms 걸릴 수 있다. 상한이 짧으면 같은 깜빡임·스플래시 밑 날아가기가 다시 난다
test('뗌 알림이 늦어도(느린 기기) 1초까지는 덮개를 유지한다', async () => {
  expect(SPLASH_REMOVE_WAIT_MS).toBeGreaterThanOrEqual(1000);
  render(<AppRoot api={createFakeApi()} />);
  await handOff();
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(papered()).toBe(true);
});

// 스플래시가 없는 화면 틀(글자 크기 변경으로 다시 만듦, Android 12+)은 네이티브가 onCreate 에서 바로 '뗌' 으로 적는다 →
// 마운트 때부터 걷힘(덮개 없음). 그래도 걷기(hide)는 부른다 — 대기 조건(keep-on-screen)이 그리기를 막고 있다(D-50)
type HandOff = {hidden: boolean; covering: boolean; onRootLayout: () => void; onSymbolLoad: () => void};
function HandOffProbe({onState}: {onState: (s: HandOff) => void}) {
  const h = useNativeSplashHandOff(false);
  onState(h);
  return null;
}
test('12 이상(시험 기본)은 걷힘 전에 덮개를 쓴다', () => {
  let h: HandOff | null = null;
  render(<HandOffProbe onState={s => { h = s; }} />);
  expect(h!.covering).toBe(true);
});
test('마운트 때 이 틀이 이미 뗌이면 처음부터 걷힘이고, 걷기는 그래도 한 번 부른다', async () => {
  removedId.mockReturnValue(WAIT);
  const seen: boolean[] = [];
  let lay = () => {};
  render(<HandOffProbe onState={s => { seen.push(s.hidden); lay = s.onRootLayout; }} />);
  expect(seen[0]).toBe(true);
  await act(async () => {
    lay();
  });
  expect(hide()).toHaveBeenCalledTimes(1);
  expect(hide()).toHaveBeenCalledWith(WAIT);
});

// 리뷰(high) 2차 리뷰 2: 걷힘 전 덮개는 시작 대기·날아가기가 아니어도 164 심볼을 그린다(다시 만든 틀·오프라인).
// 그 그림이 불러와지기 전에 걷으면 D-22 의 심볼 없는 빈 종이 프레임이 다시 난다 → 걷힘 전에는 심볼이 떠 있는 것으로 보고 기다린다
test('걷힘 전에는 시작 대기가 아니어도 덮개 심볼 그림이 불러와진 뒤에 걷는다', async () => {
  let h: HandOff | null = null;
  render(<HandOffProbe onState={s => { h = s; }} />);
  expect(h!.hidden).toBe(false);
  await act(async () => {
    h!.onRootLayout();
  });
  expect(hide()).not.toHaveBeenCalled();
  await act(async () => {
    h!.onSymbolLoad();
  });
  expect(hide()).toHaveBeenCalledTimes(1);
});
test('덮개 심볼 그림 이벤트가 오지 않아도 상한 뒤에는 걷는다', async () => {
  let h: HandOff | null = null;
  render(<HandOffProbe onState={s => { h = s; }} />);
  await act(async () => {
    h!.onRootLayout();
    jest.advanceTimersByTime(SYMBOL_LOAD_CAP_MS + 10);
  });
  expect(hide()).toHaveBeenCalledTimes(1);
});

// 리뷰(high) 3차: 뗌 알림 구독은 그린 뒤(useEffect)에 걸린다. 그 사이에 온 알림은 버려지므로, 구독 직후 뗀 번호를 한 번 더 본다
test('구독 전에 지나간 뗌 알림도 구독 직후 뗀 번호로 걷힌다', async () => {
  let removedNow = -1;
  removedId.mockImplementation(() => removedNow);
  const seen: boolean[] = [];
  function LateProbe() {
    const h = useNativeSplashHandOff(false);
    seen.push(h.hidden);
    removedNow = WAIT; // 그리기와 구독 사이에 네이티브가 떼고 알림(구독 전이라 버려짐)
    return null;
  }
  render(<LateProbe />);
  await act(async () => {});
  expect(seen[0]).toBe(false);
  expect(seen[seen.length - 1]).toBe(true);
});

// 3차 반영 중 겪은 것: 뗌을 보고 걷기 끝(done)까지 켜면 스플래시 없는 틀에서 hide 를 안 불러 대기 조건이 그리기를 3초 막았다(D-50)
test('뗌 알림을 먼저 받아도 걷기(hide)는 루트가 그려질 때 부른다', async () => {
  let h: HandOff | null = null;
  render(<HandOffProbe onState={s => { h = s; }} />);
  await act(async () => {
    DeviceEventEmitter.emit('SplashRemoved', WAIT);
  });
  expect(h!.hidden).toBe(true);
  await act(async () => {
    h!.onRootLayout();
  });
  expect(hide()).toHaveBeenCalledWith(WAIT);
});

// 리뷰(high) 4차: Android 11 이하는 라이브러리가 스플래시 뷰를 앱 창 안에 그려 '복사본이 붙기 전 앱 프레임' 경합이 없다.
// 뗌 추적(덮개·심볼 대기·알림 기다림)을 켜면 다시 만든 틀이 캐시 그림 이벤트를 기다려 늦게 걷혔다 → 12 미만은 이 PR 전 동작
describe('Android 11 이하', () => {
  const orig = {OS: Platform.OS, Version: Platform.Version};
  beforeEach(() => {
    Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true, writable: true});
    Object.defineProperty(Platform, 'Version', {value: 30, configurable: true, writable: true});
  });
  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {value: orig.OS, configurable: true, writable: true});
    Object.defineProperty(Platform, 'Version', {value: orig.Version, configurable: true, writable: true});
  });
  test('뗌을 기다리지 않고 루트가 그려지면 바로 걷고 걷힘이다(심볼이 없으면 그림도 안 기다림)', async () => {
    let h: HandOff | null = null;
    render(<HandOffProbe onState={s => { h = s; }} />);
    await act(async () => {
      h!.onRootLayout();
    });
    expect(hide()).toHaveBeenCalledTimes(1);
    expect(h!.hidden).toBe(true);
  });
  test('걷기 전에도 덮개를 쓰지 않는다(첫 화면이 라이브러리 스플래시 뷰 밑에 바로)', () => {
    let h: HandOff | null = null;
    render(<HandOffProbe onState={s => { h = s; }} />);
    expect(h!.hidden).toBe(false);
    expect(h!.covering).toBe(false);
  });
});

// 리뷰(high) 2차: 오프라인 화면은 날아가기 덮개가 없어, 복사본이 붙기 전 앱 프레임에 오프라인 화면이 비쳤다(오프라인 → 스플래시 → 오프라인)
test('걷힘 전에 오프라인 화면이 나와도 종이·심볼 덮개로 덮고, 뗌 알림 뒤에 보인다', async () => {
  const api = createFakeApi();
  jest.spyOn(api, 'whoAmI').mockRejectedValue(new (require('../src/features/types').OfflineError)('x'));
  render(<AppRoot api={api} restore />);
  await act(async () => {
    fireEvent(screen.getByTestId('app-root'), 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 360, height: 780}}});
  });
  await act(async () => {
    jest.advanceTimersByTime(200); // 시작 대기 끝 → 오프라인 화면, 덮개 심볼은 그대로
  });
  screen.getByText('인터넷이 잠깐 끊겼어요', {includeHiddenElements: true});
  expect(hide()).not.toHaveBeenCalled(); // 덮개 심볼 그림을 기다린다
  await act(async () => {
    screen.queryAllByTestId('brand-symbol', {includeHiddenElements: true}).forEach(n => fireEvent(n, 'load'));
  });
  expect(hide()).toHaveBeenCalledTimes(1);
  expect(papered()).toBe(true);
  expect(screen.queryAllByTestId('brand-symbol', {includeHiddenElements: true}).length).toBeGreaterThan(0);
  await act(async () => {
    DeviceEventEmitter.emit('SplashRemoved', WAIT);
  });
  expect(papered()).toBe(false);
  screen.getByText('인터넷이 잠깐 끊겼어요');
});

test('이 화면 틀의 스플래시가 이미 떼어졌으면(같은 틀에서 다시 마운트) 걷기 때 바로 걷힌 것으로 본다', async () => {
  removedId.mockReturnValue(WAIT);
  render(<AppRoot api={createFakeApi()} />);
  await handOff();
  expect(papered()).toBe(false);
});

test('네이티브 안전장치가 먼저 걷어도(JS 가 걷기 전) 뗌 알림을 받으면 걷힌 것으로 본다', async () => {
  render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    jest.advanceTimersByTime(200); // 루트·그림 이벤트 없음 → JS 는 아직 안 걷음
  });
  expect(hide()).not.toHaveBeenCalled();
  expect(papered()).toBe(true);
  await act(async () => {
    DeviceEventEmitter.emit('SplashRemoved', WAIT);
  });
  expect(papered()).toBe(false);
});

test('넘겨받기 전 날아가기 덮개도 종이색으로 덮는다(복사본이 붙기 전 앱 프레임이 스플래시와 같게)', () => {
  render(<SplashOverlay win={{width: 360, height: 780}} target={null} mode="full" active={false} onDone={() => {}} />);
  expect(papered()).toBe(true);
  expect(flightTimers()).toBe(0); // 안전 타이머도 아직
});

test('안드로이드: 복사본을 뗀 뒤 대기 번호로 알린다(SplashRemoved), 뗀 번호는 동기 메서드로도 묻는다', () => {
  const main = fs.readFileSync(android('src/main/java/com/bumojasik/app/MainActivity.kt'), 'utf8');
  expect(main).toMatch(/setOnExitAnimationListener\s*\{\s*it\.remove\(\)\s*SplashState\.removed\(splashWaitId\)\s*\}/);
  const mod = fs.readFileSync(android('src/main/java/com/bumojasik/app/splash/SplashModule.kt'), 'utf8');
  expect(mod).toMatch(/@ReactMethod\(isBlockingSynchronousMethod = true\)\s*fun removedId\(\): Double/);
  expect(mod).toMatch(/emitDeviceEvent\("SplashRemoved"/);
  const state = fs.readFileSync(android('src/main/java/com/bumojasik/app/splash/SplashState.kt'), 'utf8');
  expect(state).toMatch(/fun removed\(id: Long\)/);
  // 리뷰(high) 3차: 앞 틀의 늦은 퇴장 콜백이 새 틀의 '뗌' 번호를 옛 번호로 덮어쓰지 않게 — 지금 틀 번호만, begin 과 한 자물쇠
  expect(state).toMatch(/fun removed\(id: Long\) \{\s*synchronized\(this\) \{\s*if \(id != startedAt\.get\(\)\) \{?\s*return/);
});

// 리뷰(high) 1차: 스플래시 없이 다시 만든 화면 틀은 퇴장 콜백이 오지 않는다 → 안전망 시간을 기다리지 않게 네이티브가 바로 적는다.
// 2차: 설정 변경만이 아니다 — 뒤에서 지워진 틀로 같은 작업 안에서 돌아올 때(카카오 로그인 등)도 시스템 스플래시가 없다.
// 프로세스가 살아 있고(앞 틀이 대기를 건 적 있음) 저장된 상태로 다시 만든 틀이면 스플래시 없음으로 본다.
// Android 11 이하(라이브러리가 창 안에 스플래시 뷰를 그림)는 다시 만들어도 퇴장 콜백이 오므로 12 이상만
test('안드로이드: 살아 있는 프로세스에서 저장된 상태로 다시 만든 틀(12 이상)은 onCreate 에서 바로 뗌으로 적는다', () => {
  const main = fs.readFileSync(android('src/main/java/com/bumojasik/app/MainActivity.kt'), 'utf8');
  // 리뷰(high) 5차: 처음 켤 때 스플래시가 아직 떠 있는 동안 설정이 바뀌어 다시 만든 틀은 스플래시가 이어진다 →
  // 앞 틀의 스플래시가 이미 떼어졌을 때만(removedAt == 앞 틀 번호) 스플래시 없음
  expect(main).toMatch(/val prevWaitId = SplashState\.startedAt\.get\(\)\s*val noSplash = savedInstanceState != null && prevWaitId != 0L && SplashState\.removedAt\.get\(\) == prevWaitId\s*splashWaitId = SystemClock\.uptimeMillis\(\)/);
  expect(main).toMatch(/if \(noSplash && Build\.VERSION\.SDK_INT >= Build\.VERSION_CODES\.S\) \{?\s*SplashState\.removed\(splashWaitId\)/);
  expect(main).not.toMatch(/recreating/);
});

test('Wave B: JS 스플래시 인계는 #F5EFE6 + v5 동백꽃 마크를 사용하고, stagingRelease는 구 Gate 0 아이콘을 덮어쓰지 않는다', () => {
  expect(GHDS_COLORS.hanji.bgPrimary).toBe('#F5EFE6');
  const overlaySrc = fs.readFileSync(`${__dirname}/../src/app/SplashOverlay.tsx`, 'utf8');
  expect(overlaySrc).toContain('v5-splash-mark.png');
  expect(overlaySrc).toContain('GHDS_COLORS.hanji.bgPrimary');
  expect(overlaySrc).not.toContain('BrandSymbol');

  const buildGradle = fs.readFileSync(android('build.gradle'), 'utf8');
  expect(buildGradle).not.toContain('design-system/assets/brand/android/staging/res');
});
