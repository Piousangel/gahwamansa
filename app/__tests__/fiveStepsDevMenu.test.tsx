// 기능 스위치 fiveSteps 는 기본 켬(O-11). 끄고 켜는 길: staging·개발 빌드의 개발자 메뉴만(production 대역에는 메뉴 자체가 없다 — devMenu.test) — 3단계 폴백 시험용.
import React, {useContext} from 'react';
import {Pressable, Text} from 'react-native';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {DevMenuHost} from '../src/dev/DevMenuHost';
import {DevMenuContext} from '../src/dev/devGate';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {isFeatureOn, resetFeaturesForTest} from '../src/lib/features';
import {createPrefs, setPrefsForTest} from '../src/lib/prefs';
import {memoryStore} from '../src/lib/kvStore';
import {DEV_FEATURE_KEY, LEGACY_DEV_FEATURE_KEY} from '../src/lib/features';

// 기기 저장소: 메뉴가 쓰고 다음 시작 때 읽는 같은 저장소(jest 에는 AsyncStorage 네이티브가 없어 공유 메모리로 바꾼다)
const mockShared = (() => {
  const m = new Map<string, string>();
  return {
    getItem: async (k: string) => m.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      m.set(k, v);
    },
    removeItem: async (k: string) => {
      m.delete(k);
    },
    clear: () => m.clear(),
  };
})();
jest.mock('../src/lib/kvStore', () => ({...jest.requireActual('../src/lib/kvStore'), defaultStore: () => mockShared}));

beforeEach(async () => {
  const p = createPrefs(memoryStore());
  await p.markFirstGreetingSeen();
  setPrefsForTest(p);
});
afterEach(() => {
  mockShared.clear();
  resetFeaturesForTest();
  setPrefsForTest(null);
});

function OpenMenu() {
  const {open} = useContext(DevMenuContext);
  return (
    <Pressable accessibilityRole="button" onPress={open}>
      <Text>메뉴 열기</Text>
    </Pressable>
  );
}

test('기본 켬: 메뉴 없이 처음 그린 코스 홈부터 4행(⑤ 없음) → 메뉴 "4단계 끄기" → 앱을 처음부터 3행, 다시 "켜기" → 4행', async () => {
  const api = createFakeApi({linked: true, consented: true});
  render(
    <DevMenuHost api={api}>
      {({appKey}) => (
        <>
          <OpenMenu />
          <AppRoot key={appKey} api={api} role="parent" restore />
        </>
      )}
    </DevMenuHost>,
  );
  await waitFor(() => screen.getByTestId('step-wait-recall'));
  expect(isFeatureOn('fiveSteps')).toBe(true);
  expect(screen.getByTestId('step-wait-hangul')).toBeTruthy();
  expect(screen.queryByTestId('step-wait-pass_on')).toBeNull(); // 기획 v2.1 Q7: ⑤ 행 없음
  await act(async () => {
    fireEvent.press(screen.getByRole('button', {name: '메뉴 열기'}));
  });
  await act(async () => {
    fireEvent.press(screen.getByRole('button', {name: '오늘 코스 4단계 끄기(3단계로)'}));
  });
  expect(isFeatureOn('fiveSteps')).toBe(false);
  await waitFor(() => screen.getByTestId('step-wait-hangul'));
  expect(screen.queryByTestId('step-wait-recall')).toBeNull();
  await act(async () => {
    fireEvent.press(screen.getByRole('button', {name: '메뉴 열기'}));
  });
  await act(async () => {
    fireEvent.press(screen.getByRole('button', {name: '오늘 코스 4단계 켜기(기능 스위치)'}));
  });
  expect(isFeatureOn('fiveSteps')).toBe(true);
  await waitFor(() => screen.getByTestId('step-wait-recall'));
});

test('QA-1 L3: 메뉴가 남긴 "꺼짐"은 앱을 그리기 전에 읽는다 — 처음 그린 코스 홈부터 3행, 4단계로 먼저 그리지 않는다', async () => {
  await mockShared.setItem(DEV_FEATURE_KEY, 'off');
  const api = createFakeApi({linked: true, consented: true});
  const mounts: boolean[] = [];
  function Probe() {
    mounts.push(isFeatureOn('fiveSteps'));
    return null;
  }
  render(
    <DevMenuHost api={api}>
      {({appKey}) => (
        <>
          <Probe />
          <AppRoot key={appKey} api={api} role="parent" restore />
        </>
      )}
    </DevMenuHost>,
  );
  await waitFor(() => screen.getByTestId('step-wait-hangul'));
  expect(screen.queryByTestId('step-wait-recall')).toBeNull();
  expect(mounts.length).toBeGreaterThan(0);
  expect(mounts.every(v => v === false)).toBe(true); // 켜진 채 그린 적이 없다
});

test('QA-1 L3: 메뉴가 남긴 "켜짐"은 앱을 그리기 전에 읽는다 — 처음 그린 코스 홈부터 4행, 3단계로 먼저 그리지 않는다', async () => {
  await mockShared.setItem(DEV_FEATURE_KEY, 'on');
  const api = createFakeApi({linked: true, consented: true});
  const mounts: boolean[] = [];
  function Probe() {
    mounts.push(isFeatureOn('fiveSteps'));
    return null;
  }
  render(
    <DevMenuHost api={api}>
      {({appKey}) => (
        <>
          <Probe />
          <AppRoot key={appKey} api={api} role="parent" restore />
        </>
      )}
    </DevMenuHost>,
  );
  await waitFor(() => screen.getByTestId('step-wait-recall'));
  expect(mounts.length).toBeGreaterThan(0);
  expect(mounts.every(Boolean)).toBe(true); // 꺼진 채 그린 적이 없다
});

test('#312 리뷰 L1: 옛 키에 남은 "off"(예전 fake 모드에서 켰다 끈 기기)는 무시 — 코스 홈 4행(첫 렌더부터 켬은 실서버 쪽 mounts 시험이 본다, #313 QA-1 L2)', async () => {
  await mockShared.setItem(LEGACY_DEV_FEATURE_KEY, 'off');
  const api = createFakeApi({linked: true, consented: true});
  render(<DevMenuHost api={api}>{({appKey}) => <AppRoot key={appKey} api={api} role="parent" restore />}</DevMenuHost>);
  await waitFor(() => screen.getByTestId('step-wait-recall'));
  expect(isFeatureOn('fiveSteps')).toBe(true);
  expect(await mockShared.getItem(DEV_FEATURE_KEY)).toBeNull();
});
