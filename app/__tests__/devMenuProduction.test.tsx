// production 환경(실행 중 2차 방어, 보안 리뷰 L1·L4): 메뉴 구현이 번들에 있더라도 열리지 않고, 버전 줄은 누를 수 없는 글자
import React, {useContext} from 'react';
import {Text} from 'react-native';
import {act, fireEvent, render, screen} from '@testing-library/react-native';

jest.mock('../src/lib/env', () => {
  const actual = jest.requireActual('../src/lib/env');
  const env = {...actual.DEFAULT_ENV, APP_ENV: 'production', API_MODE: 'real'};
  return {...actual, getAppEnv: () => env};
});

import {DevMenuHost} from '../src/dev/DevMenuHost';
import {DevMenuContext, isDevMenuAllowed, useAppVersionTaps} from '../src/dev/devGate';
import {createFakeApi} from '../src/features/fakeApi';
import {DEV_VOICE_PHOTO_LETTERS_KEY, FEATURE_DEFAULTS, isFeatureOn, resetFeaturesForTest} from '../src/lib/features';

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

function Opener() {
  const {open} = useContext(DevMenuContext);
  const tap = useAppVersionTaps();
  return (
    <>
      <Text onPress={open}>열기</Text>
      <Text testID="tap-state">{tap ? 'pressable' : 'plain'}</Text>
    </>
  );
}

test('production 이면 DevMenuHost 구현도 open 을 무시하고, 버전 줄 탭 처리가 없다', async () => {
  render(<DevMenuHost api={createFakeApi()}>{() => <Opener />}</DevMenuHost>);
  await act(async () => {
    fireEvent.press(screen.getByText('열기'));
  });
  expect(screen.queryByTestId('dev-menu')).toBeNull();
  expect(screen.getByTestId('tap-state')).toHaveTextContent('plain');
});

test('production 설정 화면의 버전 줄은 Pressable 이 아니다(화면 읽기에 사용 안 함으로 읽히지 않게)', async () => {
  const {ChildAppInfo} = require('../src/features/child/ChildAppInfo');
  const {NavigationContainer} = require('@react-navigation/native');
  const {createNativeStackNavigator} = require('@react-navigation/native-stack');
  const Stack = createNativeStackNavigator();
  render(
    <NavigationContainer>
      <Stack.Navigator>
        <Stack.Screen name="AppInfo" component={ChildAppInfo} />
      </Stack.Navigator>
    </NavigationContainer>,
  );
  expect(await screen.findByTestId('version-line')).toBeTruthy();
  expect(screen.queryByTestId('version-tap')).toBeNull();
  expect(screen.getByTestId('version-line').props.accessibilityState?.disabled).toBeUndefined();
});

test('production 환경에서는 저장소에 DEV_VOICE_PHOTO_LETTERS_KEY="1" 이 있어도 voicePhotoLetters 가 절대 켜지지 않는다', async () => {
  expect(FEATURE_DEFAULTS.voicePhotoLetters).toBe(false);
  expect(isDevMenuAllowed('production', true)).toBe(false);
  expect(isDevMenuAllowed('production', false)).toBe(false);
  await mockShared.setItem(DEV_VOICE_PHOTO_LETTERS_KEY, '1');
  const observed: boolean[] = [];
  function Probe() {
    observed.push(isFeatureOn('voicePhotoLetters'));
    return <Text testID="voice-flag">{String(isFeatureOn('voicePhotoLetters'))}</Text>;
  }
  render(<DevMenuHost api={createFakeApi()}>{() => <Probe />}</DevMenuHost>);
  await act(async () => {
    await Promise.resolve();
  });
  expect(isFeatureOn('voicePhotoLetters')).toBe(false);
  expect(observed.length).toBeGreaterThan(0);
  expect(observed.every(v => v === false)).toBe(true);
  expect(screen.getByTestId('voice-flag')).toHaveTextContent('false');
});
