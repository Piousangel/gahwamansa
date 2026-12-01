// 실서버(real) 모드 개발자 메뉴(오너 승인 O-11 — 4단계 기본 켬). 예전에는 서버 계약(0061) 반영 전이라 실서버에서 켤 수 없게 막았다(#254 M1).
// 이제 기본 켬이고 서버 표지(0061·0067)가 없으면 앱이 3단계로 폴백하므로(fiveStepsOff.test) 메뉴 스위치는 실서버에서도 '끄기 시험용'으로 쓴다.
import React, {useContext} from 'react';
import {Pressable, Text} from 'react-native';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {DevMenuHost} from '../src/dev/DevMenuHost';
import {DevMenuContext} from '../src/dev/devGate';
import {createFakeApi} from '../src/features/fakeApi';
import {DEV_FEATURE_KEY, LEGACY_DEV_FEATURE_KEY, isFeatureOn, resetFeaturesForTest} from '../src/lib/features';

jest.mock('../src/lib/env', () => {
  const actual = jest.requireActual('../src/lib/env');
  return {...actual, getAppEnv: () => ({...actual.DEFAULT_ENV, APP_ENV: 'staging', API_MODE: 'real'})};
});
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
afterEach(() => {
  mockShared.clear();
  resetFeaturesForTest();
});

function OpenMenu() {
  const {open} = useContext(DevMenuContext);
  return (
    <Pressable accessibilityRole="button" onPress={open}>
      <Text>메뉴 열기</Text>
    </Pressable>
  );
}

async function openMenu() {
  render(<DevMenuHost api={createFakeApi()}>{() => <OpenMenu />}</DevMenuHost>);
  await waitFor(() => screen.getByRole('button', {name: '메뉴 열기'}));
  await act(async () => {
    fireEvent.press(screen.getByRole('button', {name: '메뉴 열기'}));
  });
}

test('실서버 모드: 기본 켬 — "4단계 끄기"가 활성, 누르면 꺼지고 기기에 off 가 남는다. 다시 누르면 켜짐', async () => {
  await openMenu();
  expect(isFeatureOn('fiveSteps')).toBe(true);
  const off = screen.getByRole('button', {name: '오늘 코스 4단계 끄기(3단계로)'});
  expect(off.props.accessibilityState?.disabled).toBeFalsy();
  expect(screen.getByText(/끄기는 3단계 폴백 시험용/)).toBeTruthy();
  expect(screen.queryByText(/실서버 모드에서는 아직 켤 수 없어요/)).toBeNull();
  await act(async () => {
    fireEvent.press(off);
  });
  expect(isFeatureOn('fiveSteps')).toBe(false);
  expect(await mockShared.getItem(DEV_FEATURE_KEY)).toBe('off');
  await act(async () => {
    fireEvent.press(screen.getByRole('button', {name: '메뉴 열기'}));
  });
  await act(async () => {
    fireEvent.press(screen.getByRole('button', {name: '오늘 코스 4단계 켜기(기능 스위치)'}));
  });
  expect(isFeatureOn('fiveSteps')).toBe(true);
  expect(await mockShared.getItem(DEV_FEATURE_KEY)).toBe('on');
});

test('실서버 모드: 메뉴가 남긴 "off"는 앱을 그리기 전에 읽는다 — 처음 그릴 때부터 꺼짐', async () => {
  await mockShared.setItem(DEV_FEATURE_KEY, 'off');
  const mounts: boolean[] = [];
  function Probe() {
    mounts.push(isFeatureOn('fiveSteps'));
    return <Text>앱</Text>;
  }
  render(<DevMenuHost api={createFakeApi()}>{() => <Probe />}</DevMenuHost>);
  await waitFor(() => screen.getByText('앱'));
  expect(mounts.length).toBeGreaterThan(0);
  expect(mounts.every(v => v === false)).toBe(true); // 켜진 채 그린 적이 없다
});

test('#312 리뷰 L1: 옛 키(기본 끔 시절 메뉴가 남긴 "off")는 읽지 않는다 — 실서버 모드에서 기본 켬 그대로, 메뉴도 "4단계 끄기"', async () => {
  expect(DEV_FEATURE_KEY).not.toBe(LEGACY_DEV_FEATURE_KEY);
  await mockShared.setItem(LEGACY_DEV_FEATURE_KEY, 'off');
  const mounts: boolean[] = [];
  function Probe() {
    mounts.push(isFeatureOn('fiveSteps'));
    return <OpenMenu />;
  }
  render(<DevMenuHost api={createFakeApi()}>{() => <Probe />}</DevMenuHost>);
  await waitFor(() => screen.getByRole('button', {name: '메뉴 열기'}));
  expect(mounts.every(v => v === true)).toBe(true);
  await act(async () => {
    fireEvent.press(screen.getByRole('button', {name: '메뉴 열기'}));
  });
  expect(screen.getByRole('button', {name: '오늘 코스 4단계 끄기(3단계로)'})).toBeTruthy();
  expect(isFeatureOn('fiveSteps')).toBe(true);
});
