import React from 'react';
import {AccessibilityInfo, Animated, NativeModules} from 'react-native';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {resetFirstScreenMotion} from '../src/features/link/RoleSelect';
import * as splash from '../src/app/splash';
import {BOOT_GRACE_MS, resetSplash} from '../src/app/splash';
import {SplashOverlay} from '../src/app/SplashOverlay';

declare const __dirname: string;
const fs: {readFileSync(f: string, e: 'utf8'): string; existsSync(f: string): boolean} = require('fs');
const android = (p: string) => `${__dirname}/../android/app/${p}`;

beforeEach(() => {
  resetFirstScreenMotion();
  resetSplash(); // 이 파일은 스플래시를 처음 상태부터 본다(jest.after.js 가 끝낸 상태를 되돌림)
  (NativeModules as {SplashModule?: unknown}).SplashModule = {hide: jest.fn()};
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('안드로이드: core-splashscreen 1.2.0 고정, 스플래시 테마(종이색 + 브랜드 D안 splash_icon PNG)', () => {
  expect(fs.readFileSync(android('build.gradle'), 'utf8')).toContain('androidx.core:core-splashscreen:1.2.0');
  expect(fs.readFileSync(android('src/main/AndroidManifest.xml'), 'utf8')).toContain('android:theme="@style/Theme.App.Starting"');
  const styles = fs.readFileSync(android('src/main/res/values/styles.xml'), 'utf8');
  expect(styles).toContain('<item name="windowSplashScreenBackground">@color/paper</item>');
  expect(styles).toContain('<item name="windowSplashScreenAnimatedIcon">@drawable/splash_icon</item>');
  expect(styles).toContain('<item name="postSplashScreenTheme">@style/AppTheme</item>');
  const main = fs.readFileSync(android('src/main/java/com/bumojasik/app/MainActivity.kt'), 'utf8');
  expect(main).toContain('installSplashScreen()');
  expect(main).toContain('SplashState.SAFETY_MS');
});

// D-22(12-17 staging release 녹화): 시스템 기본 퇴장은 스플래시 창을 흐리게 내린 뒤 앱 창을 흐린 데서 올려,
// 사이에 심볼 없는 빈 종이색 프레임(진하기 0%)이 끼었다. 아래 JS 화면에 같은 심볼이 이미 그려져 있으니 바로 뗀다
test('안드로이드: 스플래시를 걷을 때 시스템 퇴장 애니메이션 없이 바로 뗀다', () => {
  const main = fs.readFileSync(android('src/main/java/com/bumojasik/app/MainActivity.kt'), 'utf8');
  expect(main).toMatch(/setOnExitAnimationListener\s*\{\s*it\.remove\(\)/); // 뗀 뒤 알림은 splashRemoved.test(D-56)
});

// 리뷰(high): 3초 안전장치는 프로세스 전역 ready 를 켠다. 화면 틀이 다시 만들어지면(글자 크기 변경) 앞 틀의 것이 새 틀의 대기를 일찍 풀었다
test('안드로이드: 3초 안전장치는 화면 틀마다 걸고, 틀이 없어지면 취소한다', () => {
  const main = fs.readFileSync(android('src/main/java/com/bumojasik/app/MainActivity.kt'), 'utf8');
  expect(main).toMatch(/postDelayed\(splashSafety, SplashState\.SAFETY_MS\)/);
  expect(main).toMatch(/override fun onDestroy\(\)[\s\S]*removeCallbacks\(splashSafety\)/);
  // 리뷰(high) 6차: onDestroy 가 다음 틀의 onCreate 보다 늦을 수 있다(Android 11 이하 뒤로 가기로 끝낸 직후 다시 열기) → 안전장치도 자기 대기 번호로만 푼다
  expect(main).toMatch(/splashSafety = Runnable \{ SplashState\.release\(splashWaitId\) \}/);
  expect(main).toMatch(/splashWaitId = SystemClock\.uptimeMillis\(\)\s*SplashState\.begin\(splashWaitId\)/);
  expect(main).not.toMatch(/ready\.set\(true\)/);
});

// 브랜드 심볼 D안(살구 인장 '家' + 옛날 사진, DECISIONS 2026-11-17). 원본: design-system/assets/brand
const DPIS = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];
const brand = (p: string) => `${__dirname}/../../design-system/assets/brand/${p}`;
const same = (a: string, b: string) => {
  const r: {readFileSync(f: string): {equals(o: unknown): boolean}} = require('fs');
  return r.readFileSync(a).equals(r.readFileSync(b));
};

test('런처 아이콘: 적응형 전경·배경·단색 PNG 레이어 + 레거시 5밀도, 모두 브랜드 원본과 같은 파일', () => {
  for (const n of ['ic_launcher', 'ic_launcher_round']) {
    const xml = fs.readFileSync(android(`src/main/res/mipmap-anydpi-v26/${n}.xml`), 'utf8');
    expect(xml).toContain('@mipmap/ic_launcher_background');
    expect(xml).toContain('@mipmap/ic_launcher_foreground');
    expect(xml).toContain('@mipmap/ic_launcher_monochrome');
  }
  for (const n of ['ic_launcher', 'ic_launcher_round']) {
    expect(same(android(`src/main/res/mipmap-anydpi-v26/${n}.xml`), brand(`android/res/mipmap-anydpi-v26/${n}.xml`))).toBe(true);
  }
  for (const d of DPIS) {
    for (const n of ['ic_launcher', 'ic_launcher_round', 'ic_launcher_foreground', 'ic_launcher_background', 'ic_launcher_monochrome']) {
      expect(same(android(`src/main/res/mipmap-${d}/${n}.png`), brand(`android/res/mipmap-${d}/${n}.png`))).toBe(true);
    }
    expect(same(android(`src/main/res/drawable-${d}/splash_icon.png`), brand(`android/res/drawable-${d}/splash_icon.png`))).toBe(true);
  }
});

test('예전 해+폴라로이드 리소스는 없다', () => {
  for (const f of ['src/main/res/drawable/ic_launcher_foreground.xml', 'src/main/res/drawable/splash_symbol.xml']) {
    expect(fs.existsSync(android(f))).toBe(false);
  }
  expect(fs.existsSync(`${__dirname}/../src/ui/assets/symbol-sun-polaroid.svg`)).toBe(false);
});

// 09 환경 분리: staging flavor 는 브랜드 staging 에셋 폴더를 복사 없이 직접 연결, 이름은 "테스트 가화만사성"
test('스테이징 런처(배지 T)는 브랜드 원본 폴더를 연결하고, 앱 리소스에 복사본(아이콘)을 두지 않는다', () => {
  const gradle = fs.readFileSync(android('build.gradle'), 'utf8');
  expect(gradle).toContain('res.srcDirs += ["../../../design-system/assets/brand/android/staging/res"]');
  for (const d of DPIS) {
    expect(fs.existsSync(brand(`android/staging/res/mipmap-${d}/ic_launcher.png`))).toBe(true);
    expect(fs.existsSync(android(`src/staging/res/mipmap-${d}`))).toBe(false);
  }
  expect(fs.readFileSync(android('src/staging/res/values/strings.xml'), 'utf8')).toContain('<string name="app_name">테스트 가화만사성</string>');
});

// 사용자 피드백("D안이랑 좀 달라졌지"): 앱 안도 평면판이 아니라 D안 3D 그대로(네이티브 스플래시와 같은 그림)
test('앱 안 심볼은 D안 3D PNG(164: 대기·이동, 40: 워드마크 옆), 브랜드 폴더 렌더와 같은 파일, 평면판은 쓰지 않는다', () => {
  for (const n of ['symbol-3d-164', 'symbol-3d-40']) {
    for (const sfx of ['', '@2x', '@3x']) {
      expect(same(`${__dirname}/../src/ui/assets/${n}${sfx}.png`, brand(`png/${n}${sfx}.png`))).toBe(true);
    }
  }
  const src = fs.readFileSync(`${__dirname}/../src/ui/assets/brandSymbol.tsx`, 'utf8');
  expect(src).not.toMatch(/symbol-flat|SvgXml/);
});

test('BrandSymbol: 40 이하면 40 PNG, 그보다 크면 164 PNG', () => {
  const {BrandSymbol} = require('../src/ui/assets/brandSymbol');
  const {render: r} = require('@testing-library/react-native');
  const pick = (size: number) => {
    const {getByTestId, unmount} = r(<BrandSymbol size={size} />);
    const node = getByTestId('brand-symbol', {includeHiddenElements: true});
    const out = {src: node.props.source, style: node.props.style};
    unmount();
    return out;
  };
  expect(pick(40).src).toBe(require('../src/ui/assets/symbol-3d-40.png'));
  expect(pick(164).src).toBe(require('../src/ui/assets/symbol-3d-164.png'));
  expect(pick(164).style).toMatchObject({width: 164, height: 164});
});

// D-22(12-17 staging release 녹화): Android Image 기본 fadeDuration 300ms 때문에 이어받는 164 심볼이 투명에서 서서히 나타나,
// 시스템 스플래시가 걷힌 뒤 0.1~0.2초 빈 종이색이 보였다. 브랜드 심볼은 그리는 즉시 다 보여야 한다
test('BrandSymbol: 서서히 나타나지 않는다(fadeDuration 0)', () => {
  const {BrandSymbol} = require('../src/ui/assets/brandSymbol');
  const {render: r} = require('@testing-library/react-native');
  for (const size of [40, 164]) {
    const {getByTestId, unmount} = r(<BrandSymbol size={size} />);
    expect(getByTestId('brand-symbol', {includeHiddenElements: true}).props.fadeDuration).toBe(0);
    unmount();
  }
});

test('대기 화면 심볼은 네이티브 스플래시와 같은 크기·자리(288 캔버스의 64상자 → 164dp, 중심이 2dp 위)', () => {
  const {SPLASH_SYMBOL, SPLASH_LIFT} = require('../src/app/SplashOverlay');
  expect(SPLASH_SYMBOL).toBe(164);
  expect(SPLASH_LIFT).toBe(2);
  const gen = fs.readFileSync(brand('_src/gen.mjs'), 'utf8');
  expect(gen).toContain('place("3d", 62, 60, 164)'); // 디자이너 생성기의 스플래시 배치가 바뀌면 이 값도 함께
});

const layRoot = () => fireEvent(screen.getByTestId('app-root'), 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 360, height: 780}}});
// 떠 있는 164 심볼 그림이 불러와짐(Image onLoad / onError)
const symbolEvent = (name: 'load' | 'error') =>
  screen.queryAllByTestId('brand-symbol', {includeHiddenElements: true}).forEach(n => fireEvent(n, name));

test('JS 첫 화면이 그려지면(루트 onLayout + 떠 있는 심볼 그림) 네이티브 스플래시를 한 번만 걷는다', async () => {
  render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    layRoot();
    symbolEvent('load');
    layRoot();
    symbolEvent('load');
  });
  expect((NativeModules as {SplashModule: {hide: jest.Mock}}).SplashModule.hide).toHaveBeenCalledTimes(1);
});

// D-22(12-17 staging release 녹화): 루트 onLayout 에 바로 걷으면 이어받는 164 심볼 그림이 아직 디코딩 전이라,
// 시스템 스플래시가 흐려지는 동안 아래에 빈 종이색이 비쳐 심볼이 0~14% 진하기까지 옅어졌다(0.1~0.2초 깜빡임).
test('164 심볼이 떠 있으면(시작 대기) 그 그림이 불러와진 뒤에 걷는다', async () => {
  const hide = (NativeModules as {SplashModule: {hide: jest.Mock}}).SplashModule.hide;
  render(<AppRoot api={createFakeApi()} />);
  expect(screen.getByTestId('splash-hold')).toBeTruthy();
  await act(async () => {
    layRoot();
  });
  expect(hide).not.toHaveBeenCalled();
  await act(async () => {
    symbolEvent('load');
  });
  expect(hide).toHaveBeenCalledTimes(1);
});

test('심볼 그림을 못 불러와도(onError) 걷는다', async () => {
  const hide = (NativeModules as {SplashModule: {hide: jest.Mock}}).SplashModule.hide;
  render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    layRoot();
    symbolEvent('error');
  });
  expect(hide).toHaveBeenCalledTimes(1);
});

// 리뷰(high) 2차: 대기 심볼과 날아가는 심볼이 다른 Image 면, 바뀌는 순간 새 그림이 디코딩되는 동안 심볼 없는 프레임이 생기고
// 어느 그림이 불러와졌는지 가를 수 없었다 → 한 컴포넌트가 두 단계를 맡고 심볼 그림은 그대로 붙어 있다
test('대기에서 날아가기로 바뀌어도 심볼 그림(Image)은 하나가 그대로 붙어 있다 — 앞서 불러온 것으로 걷는다', async () => {
  jest.useFakeTimers();
  const hide = (NativeModules as {SplashModule: {hide: jest.Mock}}).SplashModule.hide;
  const {Image} = require('react-native');
  const symbolImages = () => screen.UNSAFE_queryAllByType(Image).filter(n => n.props.testID === 'brand-symbol' && n.props.style?.width === 164);
  render(<AppRoot api={createFakeApi()} />);
  const before = symbolImages();
  expect(before).toHaveLength(1);
  await act(async () => {
    symbolEvent('load'); // 대기 중 그림이 불러와짐(루트는 아직 안 그려짐)
    jest.advanceTimersByTime(200); // 시작 대기 끝 → 날아가기
  });
  expect(screen.getByTestId('splash-flight', {includeHiddenElements: true})).toBeTruthy();
  const after = symbolImages();
  expect(after).toHaveLength(1);
  expect(after[0].props.onLoad).toBe(before[0].props.onLoad);
  await act(async () => {
    layRoot();
  });
  expect(hide).toHaveBeenCalledTimes(1);
});

// 리뷰(high) 7차: 복원이 끝나도 시작 대기 덮개는 BOOT_GRACE_MS 동안 남는다. 넘겨받음만 보면 그동안 덮개 밑에서 모션이 돌았다
test('시작 대기 덮개가 걷히기 전에는(네이티브를 넘겨받았어도) 첫 화면 등장 모션을 시작하지 않는다', async () => {
  jest.useFakeTimers();
  const timing = jest.spyOn(Animated, 'timing');
  render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    layRoot();
    symbolEvent('load'); // 대기 중 넘겨받음
  });
  await act(async () => {
    jest.advanceTimersByTime(BOOT_GRACE_MS - 50); // 복원은 끝났지만 덮개는 아직
  });
  const area = screen.getByTestId('polaroid-area', {includeHiddenElements: true});
  await act(async () => {
    fireEvent(area, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 312, height: 161}}});
  });
  expect(screen.getByTestId('splash-hold', {includeHiddenElements: true})).toBeTruthy();
  const entrance = () => timing.mock.calls.filter(c => ((c[1] as {delay?: number}).delay ?? 0) > 0).length;
  expect(entrance()).toBe(0);
  await act(async () => {
    jest.advanceTimersByTime(100); // 덮개가 걷히고 날아가기
  });
  expect(screen.queryByTestId('splash-hold', {includeHiddenElements: true})).toBeNull();
  expect(entrance()).toBeGreaterThan(0);
});

// 리뷰(high) 8차: 넘겨받음을 프로세스에 하나로 두면, 글자 크기 변경으로 다시 만든 화면 틀은 아직 넘겨받지 않았는데도 '넘겨받음'으로 읽혔다
test('새 화면 틀(다시 마운트)에서도 그 틀이 넘겨받기 전에는 첫 화면 등장 모션을 시작하지 않는다', async () => {
  jest.useFakeTimers();
  const timing = jest.spyOn(Animated, 'timing');
  const first = render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    layRoot();
    symbolEvent('load'); // 첫 틀은 시작 대기 중에 넘겨받음
  });
  first.unmount(); // 첫 화면이 나오기 전에 글자 크기 변경
  await act(async () => {
    jest.advanceTimersByTime(BOOT_GRACE_MS + 50);
  });
  render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    jest.advanceTimersByTime(BOOT_GRACE_MS + 50);
  });
  expect(screen.queryByTestId('splash-hold', {includeHiddenElements: true})).toBeNull();
  const area = screen.getByTestId('polaroid-area', {includeHiddenElements: true});
  await act(async () => {
    fireEvent(area, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 312, height: 161}}});
  });
  const entrance = () => timing.mock.calls.filter(c => ((c[1] as {delay?: number}).delay ?? 0) > 0).length;
  expect(entrance()).toBe(0);
  await act(async () => {
    layRoot();
    symbolEvent('load'); // 새 틀이 넘겨받음
  });
  expect(entrance()).toBeGreaterThan(0);
});

// 네이티브 스플래시 모듈이 없으면(iOS 는 시스템 LaunchScreen 이 첫 프레임에 걷힘, 다른 화면 시험) 기다릴 것이 없다 — 이 PR 전과 같게
test('네이티브 스플래시 모듈이 없으면 처음부터 넘겨받은 것으로 보고 hide 를 부르지 않는다', async () => {
  jest.useFakeTimers();
  delete (NativeModules as {SplashModule?: unknown}).SplashModule;
  const timing = jest.spyOn(Animated, 'timing');
  render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    jest.advanceTimersByTime(BOOT_GRACE_MS + 50);
  });
  const area = screen.getByTestId('polaroid-area', {includeHiddenElements: true});
  await act(async () => {
    fireEvent(area, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 312, height: 161}}});
  });
  const entrance = () => timing.mock.calls.filter(c => ((c[1] as {delay?: number}).delay ?? 0) > 0).length;
  expect(entrance()).toBeGreaterThan(0); // 루트 onLayout·그림 불러오기 없이
});

// 리뷰(high) 9차: 대기 덮개가 걷힌 뒤 넘겨받기 전(그림을 기다리는 동안)에는 네이티브 스플래시가 덮고 있는데,
// 날아가기 단계가 터치를 통과시켜 보이지 않는 '부모님'·'자녀' 버튼이 눌릴 수 있었다 → 넘겨받기 전까지 터치를 막는다
test('넘겨받기 전에는 날아가기 단계도 터치를 막고, 넘겨받으면 통과시킨다', async () => {
  jest.useFakeTimers();
  render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    layRoot();
    jest.advanceTimersByTime(BOOT_GRACE_MS + 50); // 대기 끝, 그림은 아직
  });
  const flight = () => screen.getByTestId('splash-flight', {includeHiddenElements: true});
  expect(flight().props.pointerEvents).toBe('auto');
  await act(async () => {
    symbolEvent('load');
  });
  expect(flight().props.pointerEvents).toBe('none');
});

// 리뷰(high) 10차: 터치만 막으면 TalkBack 은 네이티브 스플래시 밑의 보이지 않는 버튼에 초점을 두고 두 번 탭으로 누를 수 있었다
test('넘겨받기 전에는 대기가 끝나도 뒤 화면을 화면 읽기에서 숨기고, 넘겨받으면 보인다', async () => {
  jest.useFakeTimers();
  render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    layRoot();
    jest.advanceTimersByTime(BOOT_GRACE_MS + 50); // 대기 끝, 그림은 아직
  });
  expect(screen.queryByTestId('intro-title', {includeHiddenElements: true})).toBeTruthy();
  expect(screen.queryByTestId('intro-title')).toBeNull();
  await act(async () => {
    symbolEvent('load');
  });
  expect(screen.queryByTestId('intro-title')).toBeTruthy();
});

// 리뷰(high) 2차: 첫 화면 등장 모션(소개 줄·사진)이 스플래시 밑에서 먼저 끝나면 순서 '심볼 이동 → 소개·사진'이 뒤집힌다
test('첫 화면 등장 모션은 네이티브 스플래시를 넘겨받은 뒤에 시작한다', async () => {
  // 가짜 시계(진짜 시계 + waitFor 1초는 컴퓨터 부하가 크면 시간이 넘어 실패했다, 12-17 부하 75)
  jest.useFakeTimers();
  const timing = jest.spyOn(Animated, 'timing');
  render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    jest.advanceTimersByTime(BOOT_GRACE_MS + 50);
  });
  const area = () => screen.queryByTestId('polaroid-area', {includeHiddenElements: true});
  expect(area()).toBeTruthy();
  // 시작 대기 덮개는 걷혔지만(아래 7차 시험이 덮개 쪽을 본다) 네이티브는 아직 넘겨받지 않음
  expect(screen.queryByTestId('splash-hold', {includeHiddenElements: true})).toBeNull();
  await act(async () => {
    fireEvent(area()!, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 312, height: 161}}});
  });
  // 첫 화면 등장 모션만 지연이 있다(소개 줄 150·270·390, 아이콘 원 150·230·310). 날아가는 심볼은 지연 없음
  const entrance = () => timing.mock.calls.filter(c => ((c[1] as {delay?: number}).delay ?? 0) > 0).length;
  expect(entrance()).toBe(0);
  await act(async () => {
    layRoot();
    symbolEvent('load');
  });
  expect(entrance()).toBeGreaterThan(0);
});

// 리뷰(high): 그림을 기다리는 동안 스플래시 밑에서 날아가기(450ms)·안전 타이머(1초)가 먼저 돌면 날아가기를 못 보거나 중간부터 본다
test('네이티브 스플래시를 걷기 전에는 날아가지 않는다(안전 타이머도 걷은 뒤부터)', async () => {
  jest.useFakeTimers();
  render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    jest.advanceTimersByTime(200);
  });
  await act(async () => {
    jest.advanceTimersByTime(1500);
  });
  expect(screen.getByTestId('splash-flight', {includeHiddenElements: true})).toBeTruthy();
  await act(async () => {
    layRoot();
    symbolEvent('load');
  });
  await act(async () => {
    jest.advanceTimersByTime(1500);
  });
  expect(screen.queryByTestId('splash-flight', {includeHiddenElements: true})).toBeNull();
});

test('JS 안전장치: 루트 onLayout·그림 이벤트가 끝내 오지 않아도 3초(네이티브와 같음) 뒤 걷고 날아가기를 끝낸다', async () => {
  jest.useFakeTimers();
  const hide = (NativeModules as {SplashModule: {hide: jest.Mock}}).SplashModule.hide;
  render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    jest.advanceTimersByTime(2900);
  });
  expect(hide).not.toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(200);
  });
  expect(hide).toHaveBeenCalledTimes(1);
  await act(async () => {
    jest.advanceTimersByTime(1500);
  });
  expect(screen.queryByTestId('splash-flight', {includeHiddenElements: true})).toBeNull();
});

// 리뷰(high) 10차: 그림 이벤트가 오지 않으면(캐시된 그림을 다시 그릴 때 등) 3초 가까이 스플래시가 남았다 → 루트가 그려진 뒤 그림은 500ms 까지만 기다린다
test('루트가 그려진 뒤 그림 이벤트는 500ms 까지만 기다린다', async () => {
  jest.useFakeTimers();
  const hide = (NativeModules as {SplashModule: {hide: jest.Mock}}).SplashModule.hide;
  render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    layRoot();
    jest.advanceTimersByTime(490);
  });
  expect(hide).not.toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(20);
  });
  expect(hide).toHaveBeenCalledTimes(1);
});

// 리뷰(high) 3차: 네이티브 3초는 화면 틀 onCreate 부터, JS 3초는 마운트부터 세어 네이티브가 먼저 떼면 심볼이 멈춘 채 남았다
// → 네이티브에 남은 안전 시간(safetyLeftMs)을 묻고 JS 는 그보다 100ms 먼저 걷는다.
// 리뷰(high) 4차: 상수(getConstants)는 JS 인스턴스마다 한 번 읽혀, 글자 크기 변경으로 화면 틀만 다시 만들면 낡은 값을 썼다 → 마운트마다 묻는다
test('JS 안전장치는 마운트마다 네이티브에 남은 시간을 묻고 그보다 100ms 먼저 걷는다', async () => {
  jest.useFakeTimers();
  const hide = jest.fn();
  const safetyLeftMs = jest.fn().mockReturnValueOnce(1200).mockReturnValueOnce(500);
  (NativeModules as {SplashModule?: unknown}).SplashModule = {hide, safetyLeftMs};
  const first = render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    jest.advanceTimersByTime(1050);
  });
  expect(hide).not.toHaveBeenCalled();
  await act(async () => {
    jest.advanceTimersByTime(100);
  });
  expect(hide).toHaveBeenCalledTimes(1);
  first.unmount(); // 글자 크기 변경 = 새 화면 틀(프로세스·JS 그대로)
  render(<AppRoot api={createFakeApi()} />);
  await act(async () => {
    jest.advanceTimersByTime(350);
  });
  expect(hide).toHaveBeenCalledTimes(1);
  await act(async () => {
    jest.advanceTimersByTime(100);
  });
  expect(hide).toHaveBeenCalledTimes(2);
  expect(safetyLeftMs).toHaveBeenCalledTimes(2);
});

test('안드로이드: 남은 안전 시간은 동기 메서드(safetyLeftMs)로 부를 때마다 계산한다(상수로 굳히지 않는다)', () => {
  const mod = fs.readFileSync(android('src/main/java/com/bumojasik/app/splash/SplashModule.kt'), 'utf8');
  expect(mod).toMatch(/@ReactMethod\(isBlockingSynchronousMethod = true\)\s*fun safetyLeftMs\(\): Double/);
  expect(mod).not.toMatch(/getConstants/);
});

// 리뷰(high) 5차: 걷기 신호(ready)는 프로세스에 하나라, 글자 크기 변경 직후 옛 화면 틀 JS 의 늦은 hide(안전 타이머·그림 이벤트)가
// 새 틀의 대기를 일찍 풀 수 있었다 → 대기마다 번호(waitId)를 두고, 마운트 때 받은 번호로 hide 한다(네이티브는 지금 번호만 받음)
test('hide 는 마운트 때 받은 대기 번호를 함께 보낸다 — 새 화면 틀은 새 번호', async () => {
  const hide = jest.fn();
  const waitId = jest.fn().mockReturnValueOnce(111).mockReturnValueOnce(222);
  (NativeModules as {SplashModule?: unknown}).SplashModule = {hide, waitId};
  const lay = async () => {
    await act(async () => {
      layRoot();
      symbolEvent('load');
      layRoot();
    });
  };
  const first = render(<AppRoot api={createFakeApi()} />);
  await lay();
  expect(hide).toHaveBeenLastCalledWith(111);
  first.unmount();
  render(<AppRoot api={createFakeApi()} />);
  await lay();
  expect(hide).toHaveBeenCalledTimes(2);
  expect(hide).toHaveBeenLastCalledWith(222);
  expect(waitId).toHaveBeenCalledTimes(2);
});

test('안드로이드: 대기 번호가 지금 것과 같을 때만 걷고, 번호 바꾸기·걷기는 한 자물쇠 안에서', () => {
  const mod = fs.readFileSync(android('src/main/java/com/bumojasik/app/splash/SplashModule.kt'), 'utf8');
  expect(mod).toMatch(/@ReactMethod\(isBlockingSynchronousMethod = true\)\s*fun waitId\(\): Double/);
  expect(mod).toMatch(/fun hide\(id: Double\)\s*\{\s*SplashState\.release\(id\.toLong\(\)\)/);
  const state = fs.readFileSync(android('src/main/java/com/bumojasik/app/splash/SplashState.kt'), 'utf8');
  expect(state).toMatch(/@Synchronized\s*fun begin\(/);
  expect(state).toMatch(/@Synchronized\s*fun release\(id: Long\)\s*\{\s*if \(id == startedAt\.get\(\)\)/);
  const main = fs.readFileSync(android('src/main/java/com/bumojasik/app/MainActivity.kt'), 'utf8');
  expect(main).toMatch(/SplashState\.begin\(splashWaitId\)/);
});

// D-56 리뷰: 걷힘 전에는 오프라인 화면도 대기 덮개(같은 심볼 그림)로 덮는다 → 심볼이 사라지지 않으니 그 그림을 기다려 걷는다
test('시작 대기 중 오프라인 화면으로 바뀌어도 덮개 심볼 그림이 불러와진 뒤에 걷는다', async () => {
  const hide = (NativeModules as {SplashModule: {hide: jest.Mock}}).SplashModule.hide;
  const api = createFakeApi();
  jest.spyOn(api, 'whoAmI').mockRejectedValue(new (require('../src/features/types').OfflineError)('x'));
  render(<AppRoot api={api} restore />);
  await act(async () => {
    layRoot();
  });
  expect(hide).not.toHaveBeenCalled();
  await waitFor(() => screen.getByText('인터넷이 잠깐 끊겼어요', {includeHiddenElements: true}));
  await act(async () => {
    symbolEvent('load');
  });
  expect(hide).toHaveBeenCalledTimes(1);
});

// D-22 후속(12-17 에뮬레이터): 앱이 켜진 채 글자 크기를 바꾸면(configChanges 에 fontScale 없음) 액티비티가 다시 만들어진다.
//   네이티브는 onCreate 마다 스플래시 대기(setKeepOnScreenCondition)를 다시 걸지만 JS 모듈 상태는 프로세스와 함께 남는다.
//   걷기 신호를 프로세스에 한 번만 보내면 새 액티비티는 3초 안전장치까지 그려지지 않았다(약 2초 멈춤 + 1초 검은 화면).
test('새 화면 틀(액티비티 재생성 = AppRoot 다시 마운트)마다 한 번 걷는다 — JS 모듈 상태는 남아 있어도', async () => {
  const hide = (NativeModules as {SplashModule: {hide: jest.Mock}}).SplashModule.hide;
  const lay = async () => {
    await act(async () => {
      layRoot();
      symbolEvent('load');
      layRoot();
    });
  };
  const first = render(<AppRoot api={createFakeApi()} />);
  await lay();
  expect(hide).toHaveBeenCalledTimes(1);
  first.unmount(); // 액티비티 종료(글자 크기 변경) — resetSplash 는 부르지 않는다(프로세스는 그대로)
  render(<AppRoot api={createFakeApi()} />);
  await lay();
  expect(hide).toHaveBeenCalledTimes(2);
});

test('복원 대기 화면은 "잠시만요" 글자 대신 심볼만, 2초가 넘으면 그때 "잠시만요"', async () => {
  jest.useFakeTimers();
  const api = createFakeApi();
  jest.spyOn(api, 'whoAmI').mockImplementation(() => new Promise(() => {}));
  render(<AppRoot api={api} restore />);
  expect(screen.getByTestId('splash-hold')).toBeTruthy();
  expect(screen.queryByText('잠시만요')).toBeNull();
  await act(async () => {
    jest.advanceTimersByTime(2100);
  });
  expect(screen.getByText('잠시만요')).toBeTruthy();
});

test('첫 실행: 가운데 심볼(164)이 워드마크 옆(40)으로 날아간다(450ms, 네이티브 드라이버)', () => {
  const timing = jest.spyOn(Animated, 'timing');
  const onDone = jest.fn();
  render(<SplashOverlay win={{width: 360, height: 780}} target={{x: 24, y: 60, size: 40}} mode="full" onDone={onDone} />);
  const calls = timing.mock.calls.map(c => c[1] as {duration: number; useNativeDriver: boolean});
  expect(calls.some(c => c.duration === 450 && c.useNativeDriver)).toBe(true);
  expect(screen.getByTestId('splash-flight', {includeHiddenElements: true})).toBeTruthy();
});

test('동작 줄이기: 이동 없이 300ms 페이드아웃만', () => {
  const timing = jest.spyOn(Animated, 'timing');
  render(<SplashOverlay win={{width: 360, height: 780}} target={{x: 24, y: 60, size: 40}} mode="reduce" onDone={() => {}} />);
  const durations = new Set(timing.mock.calls.map(c => (c[1] as {duration: number}).duration));
  expect([...durations]).toEqual([300]);
});

// D-55: 글자 1.6배 이상 첫 화면은 워드마크 줄이 질문·버튼 아래, 접힘 밖이다. 날아가면 카드 위를 가로질러 보이지 않는 자리로 사라졌다
// → 목표 자리가 첫 화면 밖이면 날아가지 않고 제자리에서 흐려진다(동작 줄이기와 같은 300ms)
test('D-55: 목표 자리가 첫 화면 밖이면 날아가지 않고 제자리에서 300ms 흐려진다', () => {
  const timing = jest.spyOn(Animated, 'timing');
  render(<SplashOverlay win={{width: 320, height: 640}} target={{x: 24, y: 900, size: 40, offscreen: true}} mode="full" onDone={() => {}} />);
  const durations = new Set(timing.mock.calls.map(c => (c[1] as {duration: number}).duration));
  expect([...durations]).toEqual([300]);
});

// 리뷰 3차: 날아가는 중에 목표가 다시 오면(배치가 바뀌어 다시 잼·자리 다시 마운트) 끝점이 바뀌어 심볼이 튀었다
// → 날아가기를 시작한 목표로 끝까지 간다
// jest 의 네이티브 드라이버 흉내는 애니메이션을 곧바로 끝낸다 → 끝을 손으로 부르는 가짜로 '날아가는 중'을 만든다
const heldTiming = () => {
  const runs: {duration: number; end: (r: {finished: boolean}) => void}[] = [];
  jest.spyOn(Animated, 'timing').mockImplementation((_v, cfg) => ({
    start: (cb?: (r: {finished: boolean}) => void) => {
      runs.push({duration: (cfg as {duration: number}).duration, end: r => cb?.(r)});
    },
    stop: () => {},
    reset: () => {},
  }));
  return runs;
};
// 끝점 = 마지막 그리기의 보간 출력 범위(translateX·translateY·scale)
type T = {x: number; y: number; size: number; offscreen?: boolean};
const flightEnd = (target: T, next?: T) => {
  const runs = heldTiming();
  const interp = jest.spyOn(Animated.Value.prototype, 'interpolate');
  const onDone = jest.fn();
  const props = {win: {width: 320, height: 640}, mode: 'full' as const, onDone};
  const view = render(<SplashOverlay {...props} target={target} />);
  if (next) {
    view.rerender(<SplashOverlay {...props} target={next} />);
    view.rerender(<SplashOverlay {...props} target={next} />); // 흐려지는 중 부모가 다시 그림(리뷰 4차: 가운데로 튀었다)
  }
  const out = interp.mock.calls.slice(-3).map(c => c[0].outputRange as readonly number[]);
  runs.forEach((r, i) => r.end({finished: i === runs.length - 1}));
  view.unmount();
  jest.restoreAllMocks();
  return {out, durations: runs.map(r => r.duration), done: onDone.mock.calls.length};
};
const A = {x: 24, y: 40, size: 40};
test('날아가는 중 같은 자리가 다시 오면(다시 잼) 그대로 날아간다', () => {
  const alone = flightEnd(A);
  expect(alone.out.flat().some(v => v !== 0 && v !== 1)).toBe(true); // 실제로 옮겨진다
  expect(flightEnd(A, {...A})).toEqual(alone);
});
// 리뷰 3·4차: 날아가는 중 목표가 바뀌면(배치가 바뀌어 다시 잼·첫 화면 밖) 끝점이 바뀌어 튀거나 왼쪽 위로 작아지거나 옛 자리에 앉은 뒤 튀었다
// → 그 자리에서 멈추고 300ms 흐려진다. 시작한 목표 기준 그대로라 다시 그려도 튀지 않는다. 끝 알림은 흐려짐이 한 번
test.each([
  ['다른 자리로', {x: 200, y: 400, size: 40}],
  ['첫 화면 밖으로', {x: 0, y: 0, size: 0, offscreen: true}],
])('날아가는 중 목표가 %s 바뀌면 그 자리에서 멈추고 300ms 흐려진다', (_name, next) => {
  const alone = flightEnd(A);
  const r = flightEnd(A, next);
  expect(r.durations).toEqual([450, 300]);
  expect(r.out).toEqual(alone.out);
  expect(r.done).toBe(1);
});
// 리뷰 5차: 목표가 늦게 와서 늦게 멈추고 흐려지면 1초 안전 타이머가 흐려지는 중에 덮개를 걷어 한 프레임에 사라졌다
// → 애니메이션을 시작할 때마다 안전 타이머를 그 길이에 맞춰 다시 건다
test('늦게 멈추고 흐려져도 안전 타이머가 흐려짐을 끊지 않는다', () => {
  jest.useFakeTimers();
  const runs = heldTiming();
  const onDone = jest.fn();
  const props = {win: {width: 320, height: 640}, mode: 'full' as const, onDone};
  const view = render(<SplashOverlay {...props} target={null} />);
  act(() => {
    jest.advanceTimersByTime(400); // 목표가 늦게 옴
  });
  view.rerender(<SplashOverlay {...props} target={A} />);
  act(() => {
    jest.advanceTimersByTime(400);
  });
  view.rerender(<SplashOverlay {...props} target={{x: 200, y: 400, size: 40}} />); // 800ms: 멈추고 흐려짐(1100ms 에 끝)
  act(() => {
    jest.advanceTimersByTime(250);
  });
  expect(onDone).not.toHaveBeenCalled(); // 1050ms
  expect(runs.map(r => r.duration)).toEqual([450, 300]);
  act(() => {
    jest.advanceTimersByTime(2000); // 흐려짐 끝 알림이 안 와도 안전 타이머가 결국 걷는다
  });
  expect(onDone).toHaveBeenCalled();
});

// 리뷰 8차: 날아가기 끝 알림이 흐려짐으로 넘어간 뒤 늦게 오면 덮개를 걷어 흐려짐이 잘렸다 / 날던 중 사라지면 끝 알림이 영영 안 왔다
test('흐려짐으로 넘어간 뒤 늦게 온 날아가기 끝 알림은 무시한다', () => {
  const runs = heldTiming();
  const onDone = jest.fn();
  const props = {win: {width: 320, height: 640}, mode: 'full' as const, onDone};
  const view = render(<SplashOverlay {...props} target={A} />);
  view.rerender(<SplashOverlay {...props} target={{x: 200, y: 400, size: 40}} />);
  runs[0].end({finished: true}); // 네이티브에서는 이미 끝났던 날아가기
  expect(onDone).not.toHaveBeenCalled();
  runs[1].end({finished: true});
  expect(onDone).toHaveBeenCalledTimes(1);
});
test('날던 중 사라지면(언마운트) 끝 알림을 한 번 보낸다', () => {
  const runs = heldTiming();
  const onDone = jest.fn();
  const view = render(<SplashOverlay win={{width: 320, height: 640}} mode="full" onDone={onDone} target={A} />);
  view.unmount();
  runs[0].end({finished: false}); // 떼어질 때 멈춘 날아가기
  expect(onDone).toHaveBeenCalledTimes(1);
});

// 리뷰 10차: 목표를 못 받아 안전 타이머가 걷으면 164 심볼이 한 프레임에 사라졌다 → 아직 아무것도 안 했으면 300ms 흐려지며 걷는다
test('목표를 1초 안에 못 받으면 제자리에서 300ms 흐려지며 걷는다', () => {
  jest.useFakeTimers();
  const runs = heldTiming();
  const onDone = jest.fn();
  render(<SplashOverlay win={{width: 320, height: 640}} mode="full" onDone={onDone} target={null} />);
  act(() => {
    jest.advanceTimersByTime(1000);
  });
  expect(runs.map(r => r.duration)).toEqual([300]);
  expect(onDone).not.toHaveBeenCalled();
  runs[0].end({finished: true});
  expect(onDone).toHaveBeenCalledTimes(1);
});

// 리뷰 11차: 흐려지는 중 사라지면(언마운트) 안전 타이머도 지워져 끝 알림이 영영 안 왔다
test('흐려지는 중 사라져도 끝 알림을 한 번 보낸다', () => {
  const runs = heldTiming();
  const onDone = jest.fn();
  const view = render(<SplashOverlay win={{width: 320, height: 640}} mode="full" onDone={onDone} target={{x: 0, y: 0, size: 0, offscreen: true}} />);
  expect(runs.map(r => r.duration)).toEqual([300]);
  view.unmount();
  expect(onDone).toHaveBeenCalledTimes(1);
  runs[0].end({finished: false}); // 떼어질 때 멈춘 흐려짐 알림이 뒤늦게 와도 한 번
  expect(onDone).toHaveBeenCalledTimes(1);
});

// 리뷰 12차: 복원 대기 뒤 첫 화면이 대기 덮개가 걷히는 커밋에 처음 마운트되면, 덮개는 그 그리기에서 읽은 옛 목표로 시작했다
// → 새 앱 루트가 마운트될 때(첫 화면보다 먼저) 옛 목표를 비운다
test('새 앱 루트가 마운트되면 첫 화면이 나오기 전에 옛 목표를 비운다', () => {
  splash.setSplashTarget({x: 24, y: 40, size: 40});
  const set = jest.spyOn(splash, 'setSplashTarget');
  render(<AppRoot api={createFakeApi()} restore />);
  expect(screen.queryByTestId('brand-symbol-seat', {includeHiddenElements: true})).toBeNull(); // 아직 복원 대기
  expect(set).toHaveBeenCalledWith(null);
});

test('내려앉은 뒤 목표가 바뀌어도 다시 흐려지거나 옮겨지지 않는다', () => {
  const runs = heldTiming();
  const onDone = jest.fn();
  const props = {win: {width: 320, height: 640}, mode: 'full' as const, onDone};
  const view = render(<SplashOverlay {...props} target={{x: 24, y: 40, size: 40}} />);
  act(() => runs[0].end({finished: true}));
  view.rerender(<SplashOverlay {...props} target={{x: 0, y: 0, size: 0, offscreen: true}} />);
  expect(runs.map(r => r.duration)).toEqual([450]);
  expect(onDone).toHaveBeenCalledTimes(1);
});

test('첫 실행: 시작 대기(심볼) 뒤 이어서 날아가는 심볼, 목표를 못 받아도 1초 뒤 사라진다, 두 번째 첫 화면에서는 없다', async () => {
  jest.useFakeTimers();
  const {unmount} = render(<AppRoot api={createFakeApi()} />);
  expect(screen.getByTestId('splash-hold')).toBeTruthy();
  await act(async () => {
    jest.advanceTimersByTime(200); // 대기 화면 없음 → 시작 대기 끝
  });
  expect(screen.queryByTestId('splash-hold')).toBeNull();
  expect(screen.getByTestId('splash-flight', {includeHiddenElements: true})).toBeTruthy();
  await act(async () => {
    layRoot();
    symbolEvent('load'); // 네이티브 스플래시가 걷혀야 날아가기·안전 타이머가 시작된다
  });
  await act(async () => {
    jest.advanceTimersByTime(1500);
  });
  expect(screen.queryByTestId('splash-flight', {includeHiddenElements: true})).toBeNull();
  unmount();
  render(<AppRoot api={createFakeApi()} />);
  expect(screen.queryByTestId('splash-flight', {includeHiddenElements: true})).toBeNull();
});

// 실기기 지적(20-splash.png): 자녀 세션 복원 중 ChildGate 의 좌상단 "잠시만요"가 보였다.
// 모든 시작 경로에서 처음에는 심볼 대기 화면 하나만, "잠시만요"는 2초가 넘을 때 심볼 아래에만.
const never = () => new Promise<never>(() => {});
describe.each([
  ['첫 실행(복원 확인 중)', () => {
    const api = createFakeApi();
    jest.spyOn(api, 'whoAmI').mockImplementation(never);
    return api;
  }],
  ['어르신 세션(코스 불러오는 중)', () => {
    const api = createFakeApi({who: 'parent', linked: true, consented: true});
    jest.spyOn(api, 'getTodayContent').mockImplementation(never);
    return api;
  }],
  ['자녀 세션(자녀 상태 확인 중 = ChildGate)', () => {
    const api = createFakeApi({who: 'child', childFamily: true});
    jest.spyOn(api, 'getChildState').mockImplementation(never);
    return api;
  }],
  ['자녀 세션(연결됨, 앨범 불러오는 중)', () => {
    const api = createFakeApi({who: 'child', childFamily: true, childLinked: true});
    jest.spyOn(api, 'fetchChildSummary').mockImplementation(never);
    return api;
  }],
  ['자녀 세션(연결 대기, 대기 화면 불러오는 중)', () => {
    const api = createFakeApi({who: 'child', childFamily: true});
    let n = 0;
    const real = api.getChildState.bind(api);
    jest.spyOn(api, 'getChildState').mockImplementation(() => (n++ === 0 ? real() : never()));
    return api;
  }],
])('시작 경로 %s', (_name, make) => {
  test('처음에는 심볼 대기 화면만(뒤 화면의 "잠시만요" 없음), 2초가 넘으면 심볼 아래에만 "잠시만요"', async () => {
    jest.useFakeTimers();
    render(<AppRoot api={make()} restore />);
    for (let i = 0; i < 10; i++) {
      await act(async () => {
        jest.advanceTimersByTime(100); // 1초: 경로를 따라 화면이 바뀌어도
      });
      expect(screen.getByTestId('splash-hold')).toBeTruthy();
      expect(screen.queryByText('잠시만요')).toBeNull();
    }
    await act(async () => {
      jest.advanceTimersByTime(1100);
    });
    expect(screen.getAllByText('잠시만요')).toHaveLength(1); // 뒤 화면 것은 화면 읽기·쿼리에서 숨겨짐
    expect(screen.getByTestId('splash-hold')).toHaveTextContent('잠시만요');
  });
});

test('오프라인: 시작 대기가 끝나고 오프라인 화면이 바로 보인다(대기 화면이 덮지 않음)', async () => {
  const api = createFakeApi();
  jest.spyOn(api, 'whoAmI').mockRejectedValue(new (require('../src/features/types').OfflineError)('x'));
  render(<AppRoot api={api} restore />);
  expect(screen.getByTestId('splash-hold')).toBeTruthy();
  await waitFor(() => screen.getByText('인터넷이 잠깐 끊겼어요'));
  expect(screen.queryByTestId('splash-hold')).toBeNull();
});

test('세션 복원이 끝나면 대기 화면이 걷히고 실제 화면(어르신 코스 홈)', async () => {
  render(<AppRoot api={createFakeApi({who: 'parent', linked: true, consented: true})} restore />);
  await waitFor(() => screen.getByTestId('date-line'));
  await waitFor(() => expect(screen.queryByTestId('splash-hold')).toBeNull());
});

test('날아오는 심볼이 도착하기 전에는 첫 화면의 진짜 심볼을 숨기고, 도착하면 보인다', async () => {
  const {finishFlight} = require('../src/app/splash');
  render(<AppRoot api={createFakeApi()} />);
  await act(async () => {});
  expect(screen.getByTestId('brand-symbol-seat', {includeHiddenElements: true})).toHaveStyle({opacity: 0});
  await act(async () => finishFlight());
  expect(screen.queryByTestId('splash-flight', {includeHiddenElements: true})).toBeNull();
  expect(screen.getByTestId('brand-symbol-seat', {includeHiddenElements: true})).not.toHaveStyle({opacity: 0});
});
