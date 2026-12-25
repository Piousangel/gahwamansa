// GAP-A1: Staging 전용 voicePhotoLetters(B3 가족 사진·음성 편지·음성 답장) 개발자 메뉴 토글 및 재부팅 복원 검증.
// FEATURE_DEFAULTS.voicePhotoLetters === false 불변, 토글 시 AsyncStorage('1'/'0') 저장 + setFeature + restart(role) 재마운트.
import React, {useContext} from 'react';
import {Pressable, Text} from 'react-native';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {DevMenuHost} from '../src/dev/DevMenuHost';
import {DevMenuContext} from '../src/dev/devGate';
import {createFakeApi} from '../src/features/fakeApi';
import {DEV_VOICE_PHOTO_LETTERS_KEY, FEATURE_DEFAULTS, isFeatureOn, resetFeaturesForTest} from '../src/lib/features';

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

function OpenMenu({appKey}: {appKey: number}) {
  const {open} = useContext(DevMenuContext);
  return (
    <>
      <Text testID="app-key">{String(appKey)}</Text>
      <Pressable accessibilityRole="button" onPress={open}>
        <Text>메뉴 열기</Text>
      </Pressable>
    </>
  );
}

test('기본 꺼짐(false) → 개발자 메뉴 토글 ON("1" 저장·재마운트) → 토글 OFF("0" 저장·재마운트)', async () => {
  expect(FEATURE_DEFAULTS.voicePhotoLetters).toBe(false);
  expect(isFeatureOn('voicePhotoLetters')).toBe(false);

  render(<DevMenuHost api={createFakeApi()}>{({appKey}) => <OpenMenu appKey={appKey} />}</DevMenuHost>);
  await waitFor(() => screen.getByRole('button', {name: '메뉴 열기'}));
  expect(screen.getByTestId('app-key')).toHaveTextContent('0');

  await act(async () => {
    fireEvent.press(screen.getByRole('button', {name: '메뉴 열기'}));
  });
  await act(async () => {
    fireEvent.press(screen.getByRole('button', {name: '가족 사진·음성 편지·음성 답장 켜기 (B3 Staging QA)'}));
  });
  expect(isFeatureOn('voicePhotoLetters')).toBe(true);
  expect(await mockShared.getItem(DEV_VOICE_PHOTO_LETTERS_KEY)).toBe('1');
  expect(screen.getByTestId('app-key')).toHaveTextContent('1');
  expect(screen.queryByTestId('dev-menu')).toBeNull();

  await act(async () => {
    fireEvent.press(screen.getByRole('button', {name: '메뉴 열기'}));
  });
  await act(async () => {
    fireEvent.press(screen.getByRole('button', {name: '가족 사진·음성 편지·음성 답장 끄기 (B3 Staging QA)'}));
  });
  expect(isFeatureOn('voicePhotoLetters')).toBe(false);
  expect(await mockShared.getItem(DEV_VOICE_PHOTO_LETTERS_KEY)).toBe('0');
  expect(screen.getByTestId('app-key')).toHaveTextContent('2');
});

test('재부팅 복원: 저장소에 DEV_VOICE_PHOTO_LETTERS_KEY="1" 이 있으면 첫 렌더(flagsReady) 전에 voicePhotoLetters=true 로 복원한다', async () => {
  await mockShared.setItem(DEV_VOICE_PHOTO_LETTERS_KEY, '1');
  const mounts: boolean[] = [];
  function Probe() {
    mounts.push(isFeatureOn('voicePhotoLetters'));
    return <Text testID="probe-ready">앱</Text>;
  }

  render(<DevMenuHost api={createFakeApi()}>{() => <Probe />}</DevMenuHost>);
  await waitFor(() => screen.getByTestId('probe-ready'));
  expect(isFeatureOn('voicePhotoLetters')).toBe(true);
  expect(mounts.length).toBeGreaterThan(0);
  expect(mounts.every(v => v === true)).toBe(true);
});

test('저장소에 DEV_VOICE_PHOTO_LETTERS_KEY="0" 또는 없음이면 기본 꺼짐(false)을 유지한다', async () => {
  await mockShared.setItem(DEV_VOICE_PHOTO_LETTERS_KEY, '0');
  const mounts: boolean[] = [];
  function Probe() {
    mounts.push(isFeatureOn('voicePhotoLetters'));
    return <Text testID="probe-off">앱</Text>;
  }

  render(<DevMenuHost api={createFakeApi()}>{() => <Probe />}</DevMenuHost>);
  await waitFor(() => screen.getByTestId('probe-off'));
  expect(isFeatureOn('voicePhotoLetters')).toBe(false);
  expect(mounts.every(v => v === false)).toBe(true);
});
