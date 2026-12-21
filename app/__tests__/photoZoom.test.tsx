import React from 'react';
import {AccessibilityInfo, BackHandler, ScrollView, StyleSheet} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {PhotoZoom} from '../src/features/course/PhotoZoom';
import {size, space} from '../src/ui/tokens';
import {createFakeApi, FakeOptions} from '../src/features/fakeApi';
import {createPrefs, setPrefsForTest, type Prefs} from '../src/lib/prefs';
import {memoryStore} from '../src/lib/kvStore';
import {createLocalStamps, setLocalStampsForTest} from '../src/lib/localStamps';
import {EVENT_NAMES} from '../src/api/contract/events';
import {press, pressCourseNext, pressBackLink} from '../testUtils/flow';
import {setupWarmAppRoot} from '../testUtils/warm';

// 첫 테스트만 콜드 스타트(첫 로드·첫 렌더)를 떠안지 않게 파일 시작 때 한 번 예열(#245 M2, testUtils/warm)
setupWarmAppRoot();

// AP-05 B1 사진 크게 보기(시안 P4_zoom_review + 디자인 W0 DZ-06):
// 폴라로이드 전체가 누름 영역, '닫기'(64)·시스템 뒤로로만 닫음(사진 다시 눌러 닫기 없음), 첫 안내는 한 번 열 때까지·최대 P4 세 번째 방문,
// 사진을 못 불러왔으면 진입 없음, 이벤트 photo_zoom_opened{day_index}.
let prefs: Prefs;
beforeEach(() => {
  prefs = createPrefs(memoryStore());
  setPrefsForTest(prefs);
  setLocalStampsForTest(createLocalStamps(memoryStore()));
});
afterEach(() => {
  setPrefsForTest(null);
  setLocalStampsForTest(null);
  jest.restoreAllMocks();
  (AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock).mockImplementation(() => Promise.resolve(false));
  (AccessibilityInfo.isReduceMotionEnabled as unknown as jest.Mock).mockImplementation(() => Promise.resolve(false));
});

const OPEN = '오늘 사진, 마을 입구 나무, AI가 만든 그림';
async function toPhoto(opts: FakeOptions = {}) {
  const api = createFakeApi({linked: true, consented: true, realImage: true, ...opts});
  render(<AppRoot api={api} role="parent" restore />);
  await waitFor(() => screen.getByTestId('date-line'));
  await pressCourseNext();
  await waitFor(() => screen.getByRole('button', {name: '다 봤어요'}));
  return api;
}
const loadPhoto = async () => {
  await act(async () => {
    fireEvent(screen.getByTestId('photo-image'), 'load');
  });
};

test('계약: photo_zoom_opened 이벤트 이름(0034 정식)', () => {
  expect(EVENT_NAMES).toContain('photo_zoom_opened');
});

test('사진이 열리면 폴라로이드 전체가 버튼(읽기 라벨), 누르면 크게 보기: 닫기·캡션·AI 표기, 이벤트 1회', async () => {
  const api = await toPhoto();
  const log = jest.spyOn(api, 'logEvent');
  expect(screen.queryByRole('button', {name: OPEN})).toBeNull(); // 불러오기 전에는 진입 없음
  await loadPhoto();
  await press(OPEN);
  await waitFor(() => screen.getByTestId('zoom-view'));
  expect(screen.getByLabelText('사진 크게 보기, 마을 입구 나무, AI가 만든 그림')).toBeTruthy();
  expect(screen.getByRole('button', {name: '닫기'})).toBeTruthy();
  expect(log).toHaveBeenCalledWith('photo_zoom_opened', {day_index: 1});
});

test('사진을 다시 눌러도 닫히지 않는다(실수 방지), 닫기·시스템 뒤로로 닫는다', async () => {
  const handlers: (() => boolean)[] = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(((_: string, h: () => boolean) => {
    handlers.push(h);
    return {remove: () => handlers.splice(handlers.indexOf(h), 1)};
  }) as never);
  await toPhoto();
  await loadPhoto();
  await press(OPEN);
  await waitFor(() => screen.getByTestId('zoom-view'));
  fireEvent.press(screen.getByTestId('zoom-photo'));
  expect(screen.getByTestId('zoom-view')).toBeTruthy();
  await press('닫기');
  await waitFor(() => expect(screen.queryByTestId('zoom-view')).toBeNull());
  await press(OPEN);
  await waitFor(() => screen.getByTestId('zoom-view'));
  // Modal 의 onRequestClose(안드로이드 뒤로)
  await act(async () => {
    fireEvent(screen.getByTestId('zoom-modal'), 'requestClose');
  });
  await waitFor(() => expect(screen.queryByTestId('zoom-view')).toBeNull());
});

test('사진을 못 불러왔으면 크게 보기 진입이 없다', async () => {
  await toPhoto();
  await act(async () => {
    fireEvent(screen.getByTestId('photo-image'), 'error');
  });
  expect(screen.queryByRole('button', {name: OPEN})).toBeNull();
  expect(screen.queryByText('사진을 누르면 크게 보여요')).toBeNull();
});

test('첫 안내: 한 번 열기 전까지 보이고, 열면 다시 안 보인다', async () => {
  await toPhoto();
  await loadPhoto();
  await waitFor(() => screen.getByText('사진을 누르면 크게 보여요'));
  await press(OPEN);
  await press('닫기');
  await waitFor(() => expect(screen.queryByText('사진을 누르면 크게 보여요')).toBeNull());
  expect(await prefs.zoomOpened()).toBe(true);
});

test('첫 안내: 열지 않으면 P4 세 번째 방문까지만', async () => {
  await prefs.countPhotoVisit('2026-11-01');
  await prefs.countPhotoVisit('2026-11-02'); // 이미 두 번(다른 날) 방문
  await toPhoto();
  await loadPhoto();
  await waitFor(() => screen.getByText('사진을 누르면 크게 보여요')); // 세 번째
  expect(await prefs.photoVisits()).toBe(3);
  const p2 = createPrefs(memoryStore());
  await p2.countPhotoVisit('2026-11-01');
  await p2.countPhotoVisit('2026-11-02');
  await p2.countPhotoVisit('2026-11-03');
  setPrefsForTest(p2);
  screen.unmount();
  await toPhoto();
  await loadPhoto();
  await new Promise<void>(r => setTimeout(() => r(), 50));
  expect(screen.queryByText('사진을 누르면 크게 보여요')).toBeNull(); // 네 번째
});

test('보기 전용(B2) P4 에서도 같은 크게 보기, 계측·방문 수는 0(리드 결정, 리뷰 M2·L3)', async () => {
  const api = createFakeApi({linked: true, consented: true, realImage: true, completedSteps: ['photo', 'question', 'hangul']});
  const log = jest.spyOn(api, 'logEvent');
  render(<AppRoot api={api} role="parent" restore />);
  await waitFor(() => screen.getByTestId('date-line'));
  await press(/^사진 보기, 했어요/); // D-3 뒤 Dock '오늘 코스 다시 보기'는 '오늘 한 장'으로 — P4 보기 전용은 했어요 행으로 연다
  await waitFor(() => screen.getByLabelText('사진 보기, 다시 보는 중'));
  await loadPhoto();
  await press(OPEN);
  await waitFor(() => screen.getByTestId('zoom-view'));
  expect(log.mock.calls.filter(c => c[0] === 'photo_zoom_opened')).toHaveLength(0);
  expect(await prefs.photoVisits()).toBe(0);
});

test('방문 수는 같은 날 다시 들어와도 한 번만', async () => {
  await toPhoto();
  await waitFor(async () => expect(await prefs.photoVisits()).toBe(1));
  await pressBackLink();
  await waitFor(() => screen.getByTestId('date-line'));
  await pressCourseNext();
  await waitFor(() => screen.getByRole('button', {name: '다 봤어요'}));
  await new Promise<void>(r => setTimeout(() => r(), 30));
  expect(await prefs.photoVisits()).toBe(1);
});

test('포커스: 열면 사진 라벨로, 닫으면 폴라로이드로. 읽기 순서는 사진 → 닫기', async () => {
  await toPhoto();
  await loadPhoto();
  const send = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent');
  const focusedIds = () => send.mock.calls.map(c => (c[0] as unknown as {props?: {testID?: string}})?.props?.testID);
  await press(OPEN);
  await waitFor(() => expect(focusedIds()).toContain('zoom-photo'));
  // 사진이 닫기보다 앞(트리 순서 = 읽기 순서)
  const view = screen.getByTestId('zoom-view');
  const order: string[] = [];
  const walk = (n: {props?: {testID?: string; accessibilityLabel?: string}; children?: unknown[]}) => {
    if (n.props?.testID === 'zoom-photo') order.push('photo');
    if (n.props?.accessibilityLabel === '닫기') order.push('close');
    (n.children ?? []).forEach(ch => typeof ch === 'object' && ch && walk(ch as never));
  };
  walk(view as never);
  expect(order.filter((x, i) => x !== order[i - 1])).toEqual(['photo', 'close']);
  send.mockClear();
  await press('닫기');
  await waitFor(() => expect(focusedIds()).toContain('photo-polaroid'));
});

test('320×640 200% 장문 캡션: 상단 닫기는 고정되고 사진·캡션 본문은 세로 스크롤 가능(재오픈 시 맨 위로 복귀)', async () => {
  const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
  scrollTo.mockClear();
  const longCaption =
    '봄바람이 살랑살랑 불어오는 오래된 마을 입구 커다란 느티나무 아래에서 이웃들과 함께 차를 마시며 옛이야기를 나누는 따뜻한 오후 풍경';
  const metrics = {frame: {x: 0, y: 0, width: 320, height: 640}, insets: {top: 24, bottom: 24, left: 0, right: 0}};
  const onClose = jest.fn();
  const {rerender} = render(
    <SafeAreaProvider initialMetrics={metrics}>
      <PhotoZoom visible uri="https://example.test/photo.jpg" caption={longCaption} onClose={onClose} />
    </SafeAreaProvider>,
  );
  await waitFor(() => screen.getByTestId('zoom-scroll'));

  const root = screen.getByTestId('zoom-view');
  const scroll = screen.getByTestId('zoom-scroll');
  const closeBtn = screen.getByRole('button', {name: '닫기'});
  const rootStyle = StyleSheet.flatten(root.props.style);
  const scrollStyle = StyleSheet.flatten(scroll.props.style);
  const contentStyle = StyleSheet.flatten(scroll.props.contentContainerStyle);
  const closeStyle = StyleSheet.flatten(typeof closeBtn.props.style === 'function' ? closeBtn.props.style({pressed: false}) : closeBtn.props.style);

  // 상단 닫기 버튼 영역을 비워 두고(고정) 본문은 ScrollView 로 스크롤한다
  expect(rootStyle.paddingTop).toBeGreaterThanOrEqual(metrics.insets.top + space.sm + size.touchMin);
  expect(closeStyle.position).toBe('absolute');
  expect(closeStyle.top).toBe(metrics.insets.top + space.sm);
  expect(closeStyle.minHeight).toBeGreaterThanOrEqual(size.touchMin);
  expect(scrollStyle.flex).toBe(1);
  expect(contentStyle.flexGrow).toBe(1);
  expect(contentStyle.justifyContent).toBe('center');
  expect(contentStyle.paddingBottom).toBeGreaterThanOrEqual(metrics.insets.bottom + space.lg);

  // 사진·장문 캡션·AI 표기는 스크롤 본문 안에 있고, 닫기 버튼은 스크롤 밖(고정)에 있다
  const insideScroll = scroll.findAll(n => n.props?.testID === 'zoom-photo');
  expect(insideScroll.length).toBeGreaterThan(0);
  expect(scroll.findAll(n => n.props?.accessibilityLabel === '닫기')).toHaveLength(0);
  expect(screen.getByLabelText(`사진 크게 보기, ${longCaption}, AI가 만든 그림`)).toBeTruthy();

  // 다시 열 때 스크롤 위치를 맨 위로 되돌린다
  scrollTo.mockClear();
  await act(async () => {
    rerender(
      <SafeAreaProvider initialMetrics={metrics}>
        <PhotoZoom visible={false} uri="https://example.test/photo.jpg" caption={longCaption} onClose={onClose} />
      </SafeAreaProvider>,
    );
  });
  await act(async () => {
    rerender(
      <SafeAreaProvider initialMetrics={metrics}>
        <PhotoZoom visible uri="https://example.test/photo.jpg" caption={longCaption} onClose={onClose} />
      </SafeAreaProvider>,
    );
  });
  expect(scrollTo).toHaveBeenCalledWith({y: 0, animated: false});
});
