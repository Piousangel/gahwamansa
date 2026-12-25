// P7 완료 앨범 배치(시안 P7_album_ds4, 디자인 #95): 마운트 236/272·사진 150/96, 도장은 100% 사진 오른쪽 아래(90)·200% 캡션 위(-2),
// 이번 주 도장 줄은 7칸(찍은 날 ✓ + 읽기는 찍은 요일만), Dock 은 '알겠어요' 하나, 색은 토큰.
import React from 'react';
import {StyleSheet} from 'react-native';
import {act, render, screen, waitFor, within} from '@testing-library/react-native';
import {AccessibilityInfo} from 'react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {press, pressCourseNext} from '../testUtils/flow';
import {P7_MOUNT} from '../src/features/course/AlbumMount';
import {WeekStampStrip, setWeekStripForTest} from '../src/features/course/WeekStampStrip';
import {SealStamp} from '../src/ui/assets/album';
import {tokensV4} from '../src/ui/tokensV4';
import {setWeekStripForTest as setWeekStripForO6} from '../src/features/course/WeekStampStrip';
import {setupWarmAppRoot} from '../testUtils/warm';
import {pinThreeStepCourse} from '../testUtils/threeStepCourse';

// 3단계 코스를 전제로 쓴 시험(스위치 기본 켬 O-11 → 3단계 경로에 고정, testUtils/threeStepCourse)
pinThreeStepCourse();

// 첫 테스트만 콜드 스타트(첫 로드·첫 렌더)를 떠안지 않게 파일 시작 때 한 번 예열(#245 M2, testUtils/warm)
setupWarmAppRoot();
// 오너 결정 O-6(11-20)으로 도장 줄은 기본 꺼짐. 이 파일은 줄이 켜진 때의 동작(컴포넌트는 남김)을 검사하므로 켜고 시작한다
beforeEach(() => setWeekStripForO6(true));
afterEach(() => setWeekStripForO6(null));

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({width: 360, height: 640, scale: 3, fontScale: mockFontScale}),
}));
afterEach(() => {
  mockFontScale = 1;
  setWeekStripForTest(null);
  jest.restoreAllMocks();
});

async function toDone() {
  render(<AppRoot api={createFakeApi({linked: true, consented: true, realImage: true, completedSteps: ['photo', 'question']})} role="parent" restore />);
  await waitFor(() => screen.getByTestId('date-line'));
  await pressCourseNext();
  await waitFor(() => screen.getByRole('button', {name: '오늘은 넘어갈게요'}));
  await press('오늘은 넘어갈게요');
  await waitFor(() => screen.getByTestId('p7-mount'));
}
const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id, {includeHiddenElements: true}).props.style);

test('100%: 마운트 236·도장 사진 오른쪽 아래(90), 순서 마운트 → 제목 → 도장 줄 → 둘째 줄, Dock 은 알겠어요 하나', async () => {
  await toDone();
  expect(flat('p7-mount').width).toBe(P7_MOUNT.width.base);
  expect(flat('p7-seal-slot').top).toBe(P7_MOUNT.seal.top.base);
  const ids = screen.UNSAFE_root.findAll(n => ['p7-mount', 'p7-title', 'p7-week', 'p7-text'].includes(n.props?.testID) && typeof n.type === 'string').map(n => n.props.testID);
  expect([...new Set(ids)]).toEqual(['p7-mount', 'p7-title', 'p7-week', 'p7-text']);
  expect(within(screen.getByTestId('screen-dock')).getAllByRole('button').map(b => b.props.accessibilityLabel)).toEqual(['알겠어요']);
  expect(screen.getByTestId('p7-photo', {includeHiddenElements: true})).toBeTruthy();
});

test('200%: 마운트 272·도장은 캡션 위(-2, #95)', async () => {
  mockFontScale = 2;
  await toDone();
  expect(flat('p7-mount').width).toBe(P7_MOUNT.width.large);
  expect(flat('p7-seal-slot').top).toBe(P7_MOUNT.seal.top.large);
});

test('R-15: 첫 화면 끝이 도장 줄을 가르면 그 줄을 통째로 접힘 밖으로(마운트는 밀지 않음)', async () => {
  mockFontScale = 1.5; // 마운트가 맨 위인 가장 큰 배율(1.75 이상은 본문 먼저 — p7BodyFirst200.test)
  await toDone();
  const {fireEvent, act} = require('@testing-library/react-native');
  const lay = (id: string, y: number, h: number) => fireEvent(screen.getByTestId(id), 'layout', {nativeEvent: {layout: {x: 0, y, width: 320, height: h}}});
  const mt = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style)?.marginTop;
  await act(async () => {
    lay('screen-body-area', 0, 504); // 접힘 = 504 − 띠 24 = 480
    lay('p7-stage', 8, 600);
    lay('p7-item-mount', 0, 300); // 8~308
    lay('p7-item-title', 0, 132); // 324~456
    lay('p7-item-week', 0, 40); // 472~512 → 480 에 걸림
    lay('p7-item-text', 0, 64);
    lay('p7-item-family', 0, 110);
    lay('p7-item-read', 0, 64);
  });
  expect(mt('p7-item-week')).toBeGreaterThanOrEqual(480 - 472);
  expect(mt('p7-item-mount')).toBeUndefined();
  expect(mt('p7-item-title')).toBeUndefined();
  // 묶음 안 위 여백(padding)은 위치 계산에 안 들어가 판정이 어긋난다(에뮬레이터 실측 11-20) → 묶음에는 padding 을 두지 않는다
  expect(StyleSheet.flatten(screen.getByTestId('p7-stage').props.style).paddingTop).toBeUndefined();
});

test('도장 줄: 7칸, 찍은 날만 ✓, 읽기는 찍은 요일만(개수·빈 날 미언급), 색은 토큰', () => {
  render(<WeekStampStrip days={[true, false, true, false, false, false, false]} />);
  const row = screen.getByTestId('week-strip');
  expect(row.props.accessibilityLabel).toBe('이번 주 도장, 월요일, 수요일에 찍었어요');
  expect(screen.getAllByTestId(/^stamp-(on|empty)-\d$/)).toHaveLength(7);
  expect(StyleSheet.flatten(screen.getByTestId('stamp-on-0').props.style)).toMatchObject({backgroundColor: tokensV4.color.actionSoft, borderColor: tokensV4.color.action});
  expect(StyleSheet.flatten(screen.getByTestId('stamp-empty-1').props.style)).toMatchObject({backgroundColor: tokensV4.color.card, borderColor: tokensV4.color.line});
  expect(within(screen.getByTestId('stamp-on-0')).getByTestId('icon-check', {includeHiddenElements: true})).toBeTruthy();
});

test('인장 색은 토큰(brandSeal·brandSealDeep·brandSealGlyph)에서 — 토큰만 바꾸면 바뀐다', () => {
  render(<SealStamp testID="seal" />);
  const xml: string = screen.getByTestId('seal', {includeHiddenElements: true}).props.xml;
  expect(xml).toContain(tokensV4.deprecatedColor.brandSeal);
  expect(xml).toContain(tokensV4.deprecatedColor.brandSealDeep);
  expect(xml).toContain(tokensV4.deprecatedColor.brandSealGlyph);
});

test('리뷰 L3: 도장 줄을 끄면(오너 검토 중) P7 은 3개 묶음(마운트·제목·둘째 줄)이고 접힘 계산도 그대로, P3 에도 없다', async () => {
  setWeekStripForTest(false);
  mockFontScale = 1.5; // 마운트가 맨 위인 가장 큰 배율(1.75 이상은 본문 먼저 — p7BodyFirst200.test)
  await toDone();
  expect(screen.queryByTestId('p7-week')).toBeNull();
  expect(screen.queryByTestId('course-week', {includeHiddenElements: true})).toBeNull();
  const {fireEvent} = require('@testing-library/react-native');
  const lay = (id: string, y: number, h: number) => fireEvent(screen.getByTestId(id), 'layout', {nativeEvent: {layout: {x: 0, y, width: 320, height: h}}});
  const mt = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style)?.marginTop;
  await act(async () => {
    lay('screen-body-area', 0, 504); // 접힘 480
    lay('p7-stage', 8, 600);
    lay('p7-item-mount', 0, 300); // 8~308
    lay('p7-item-title', 0, 132); // 324~456
    lay('p7-item-text', 0, 64); // 472~536 → 걸림
    lay('p7-item-family', 0, 110);
    lay('p7-item-read', 0, 64);
  });
  expect(mt('p7-item-text')).toBeGreaterThanOrEqual(480 - 472);
  expect(mt('p7-item-title')).toBeUndefined();
});

test('리뷰 L1: 들어오면 화면 읽기 포커스는 제목(캡션보다 먼저)', async () => {
  const spy = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
  spy.mockClear();
  await toDone();
  const title = screen.getByTestId('p7-title');
  await waitFor(() => expect(spy.mock.calls.some(([node, ev]) => ev === 'focus' && (node as unknown as {props?: {testID?: string}})?.props?.testID === 'p7-title')).toBe(true), {timeout: 2000});
  expect(title.props.accessibilityRole).toBe('header');
  expect(title.props.accessibilityLabel).toBe('오늘 코스를 마쳤어요');
});

test('오너 결정 O-6: 기본값은 도장 줄 꺼짐(P7·P3 모두 없음), 컴포넌트는 남는다', async () => {
  setWeekStripForO6(null);
  await toDone();
  expect(screen.queryByTestId('p7-week')).toBeNull();
  expect(screen.queryByTestId('course-week', {includeHiddenElements: true})).toBeNull();
  expect(typeof WeekStampStrip).toBe('function');
});
