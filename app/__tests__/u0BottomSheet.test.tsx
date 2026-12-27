import React from 'react';
import {AccessibilityInfo, Modal, StyleSheet} from 'react-native';
import {act, fireEvent, render, screen} from '@testing-library/react-native';
import * as safeArea from 'react-native-safe-area-context';
import {BottomSheet} from '../src/ui/BottomSheet';
import {AudienceProvider} from '../src/ui/ds/audience';
import {FONT_SCALE_MAX, size, touch} from '../src/ui/tokens';

const base = {
  title: '곧 유료 서비스예요',
  body: '사전 신청만 받고 결제는 하지 않아요',
};

describe('BottomSheet(자녀 아래 시트)', () => {
  test('닫혀 있으면 그리지 않는다', () => {
    render(<BottomSheet closeLabel="닫기" visible={false} {...base} onClose={() => {}} />);
    expect(screen.queryByText(base.title)).toBeNull();
  });

  test('닫는 길 4가지: X·보조 버튼·밖 누르기·안드로이드 뒤로', () => {
    const onClose = jest.fn();
    const later = jest.fn();
    render(
      <BottomSheet closeLabel="닫기" visible {...base} onClose={onClose} primary={{label: '사전 신청하기', onPress: () => {}}} secondary={{label: '다음에 볼게요', onPress: later}} />,
    );
    fireEvent.press(screen.getByRole('button', {name: '닫기'}));
    fireEvent.press(screen.getByTestId('sheet-scrim', {includeHiddenElements: true}));
    act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose());
    expect(onClose).toHaveBeenCalledTimes(3);
    fireEvent.press(screen.getByRole('button', {name: '다음에 볼게요'}));
    expect(later).toHaveBeenCalled();
  });

  test('닫기·버튼 터치 56 이상, 제목·버튼 글자 배율 1.5', () => {
    render(<BottomSheet closeLabel="닫기" visible {...base} onClose={() => {}} primary={{label: '사전 신청하기', onPress: () => {}}} />);
    for (const b of screen.getAllByRole('button')) {
      const s = StyleSheet.flatten(b.props.style);
      expect(s.minHeight).toBeGreaterThanOrEqual(56);
    }
    const close = StyleSheet.flatten(screen.getByRole('button', {name: '닫기'}).props.style);
    expect(close.minWidth).toBeGreaterThanOrEqual(56);
    expect(screen.getByText(base.title).props.maxFontSizeMultiplier).toBe(FONT_SCALE_MAX);
    expect(screen.getByText('사전 신청하기').props.maxFontSizeMultiplier).toBe(FONT_SCALE_MAX);
  });

  test('글자 최소 20(자녀도 같은 기준, impl-drift #5): 제목 24, 본문·버튼·이유 20', () => {
    render(
      <BottomSheet closeLabel="닫기" visible {...base} onClose={() => {}} primary={{label: '사전 신청하기', onPress: () => {}, disabled: true, disabledReason: '이메일을 먼저 써 주세요'}} />,
    );
    expect(StyleSheet.flatten(screen.getByText(base.title).props.style).fontSize).toBe(24);
    expect(StyleSheet.flatten(screen.getByText(base.body).props.style).fontSize).toBe(20);
    expect(StyleSheet.flatten(screen.getByText('사전 신청하기').props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(StyleSheet.flatten(screen.getByText('이메일을 먼저 써 주세요', {includeHiddenElements: true}).props.style).fontSize).toBeGreaterThanOrEqual(20);
  });

  test('모달이라 뒤 화면을 읽지 않고, 열리면 포커스가 제목으로', () => {
    const spy = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    render(<BottomSheet closeLabel="닫기" visible {...base} onClose={() => {}} />);
    expect(screen.getByTestId('sheet-panel').props.accessibilityViewIsModal).toBe(true);
    jest.useFakeTimers();
    act(() => screen.UNSAFE_getByType(Modal).props.onShow?.());
    expect(spy).not.toHaveBeenCalled(); // R2: 300ms 뒤
    act(() => jest.advanceTimersByTime(300));
    expect(spy).toHaveBeenCalledWith(expect.anything(), 'focus');
    spy.mockRestore();
    jest.useRealTimers();
  });

  test('R12: 닫히면 연 버튼으로 포커스가 돌아간다(300ms 뒤)', () => {
    jest.useFakeTimers();
    const spy = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    const opener = {current: {tag: 'opener'}};
    render(<BottomSheet closeLabel="닫기" visible {...base} onClose={() => {}} returnFocusRef={opener} />);
    spy.mockClear();
    screen.rerender(<BottomSheet closeLabel="닫기" visible={false} {...base} onClose={() => {}} returnFocusRef={opener} />);
    act(() => jest.advanceTimersByTime(300));
    expect(spy).toHaveBeenCalledWith(opener.current, 'focus');
    spy.mockRestore();
    jest.useRealTimers();
  });

  test('R8: 비활성 버튼은 이유를 힌트로 읽는다', () => {
    render(<BottomSheet closeLabel="닫기" visible {...base} onClose={() => {}} primary={{label: '사전 신청하기', onPress: () => {}, disabled: true, disabledReason: '이메일을 먼저 써 주세요'}} />);
    const b = screen.getByRole('button', {name: '사전 신청하기'});
    expect(b.props.accessibilityState).toEqual(expect.objectContaining({disabled: true}));
    expect(b.props.accessibilityHint).toBe('이메일을 먼저 써 주세요');
  });

  test('M2: 오류는 시트 안 버튼 위 한 줄(polite, 글자 20)로 보인다', () => {
    render(<BottomSheet visible title="부르는 이름" onClose={jest.fn()} closeLabel="닫기" primary={{label: '저장', onPress: jest.fn()}} error="인터넷이 잠깐 끊겼어요" />);
    const region = screen.getByTestId('sheet-error-region');
    expect(region.props.accessibilityLiveRegion).toBe('polite');
    const e = screen.getByTestId('sheet-error');
    expect(e).toHaveTextContent('인터넷이 잠깐 끊겼어요');
    expect(e.props.accessibilityLiveRegion).toBeUndefined(); // 외부 상시 마운트 컨테이너에만 두어 TalkBack 2중 읽기 방지
    expect(StyleSheet.flatten(e.props.style).fontSize).toBe(20);
  });

  test('R5: 핸들은 장식이라 읽지 않는다', () => {
    render(<BottomSheet closeLabel="닫기" visible {...base} onClose={() => {}} />);
    expect(screen.getByTestId('sheet-handle', {includeHiddenElements: true}).props.importantForAccessibility).toBe('no');
  });

  test('audience 별 터치 최솟값: 어르신(기본)은 64dp 이상, 자녀는 56dp 이상', () => {
    const {unmount} = render(
      <BottomSheet closeLabel="닫기" visible {...base} onClose={() => {}} primary={{label: '확인', onPress: () => {}}} secondary={{label: '취소', onPress: () => {}}} />,
    );
    for (const b of screen.getAllByRole('button')) {
      expect(StyleSheet.flatten(b.props.style).minHeight).toBeGreaterThanOrEqual(size.touchMin);
    }
    expect(StyleSheet.flatten(screen.getByRole('button', {name: '닫기'}).props.style).minWidth).toBeGreaterThanOrEqual(size.touchMin);
    unmount();

    render(
      <AudienceProvider value="child">
        <BottomSheet closeLabel="닫기" visible {...base} onClose={() => {}} primary={{label: '확인', onPress: () => {}}} />
      </AudienceProvider>,
    );
    expect(StyleSheet.flatten(screen.getByRole('button', {name: '닫기'}).props.style).minHeight).toBe(touch.childRecommended);
    expect(StyleSheet.flatten(screen.getByRole('button', {name: '확인'}).props.style).minHeight).toBe(touch.childButton);
  });

  test('안전 영역 및 200% 넘침: 상단 상태바 여백을 확보하고 본문이 넘치면 더 있음 띠(MoreBand)가 나타나 끝까지 내리면 사라진다', () => {
    const insets = safeArea.useSafeAreaInsets as jest.Mock;
    const prev = insets.getMockImplementation();
    insets.mockReturnValue({top: 48, bottom: 24, left: 0, right: 0});
    try {
      render(<BottomSheet closeLabel="닫기" visible {...base} onClose={() => {}} />);
      const root = StyleSheet.flatten(screen.getByTestId('sheet-root').props.style);
      expect(root.paddingTop).toBe(60); // 48 + 12

      const scroll = screen.getByTestId('sheet-scroll');
      expect(screen.queryByTestId('more-band', {includeHiddenElements: true})).toBeNull();
      fireEvent(scroll, 'layout', {nativeEvent: {layout: {width: 320, height: 180}}});
      fireEvent(scroll, 'contentSizeChange', 320, 360);
      // v3: MoreBand 영구 제거 — 넘침 시에도 갈색 띠가 나타나지 않는다
      expect(screen.queryByTestId('more-band', {includeHiddenElements: true})).toBeNull();

      fireEvent.scroll(scroll, {nativeEvent: {contentOffset: {x: 0, y: 180}, contentSize: {width: 320, height: 360}, layoutMeasurement: {width: 320, height: 180}}});
      expect(screen.queryByTestId('more-band', {includeHiddenElements: true})).toBeNull();
    } finally {
      insets.mockImplementation(prev!);
    }
  });

  test('busy 중에는 X·밖 누르기·안드로이드 뒤로·주/보조 버튼이 모두 막히고, 무관한 disabledReason 은 보이지 않는다', () => {
    const onClose = jest.fn();
    const onPrimary = jest.fn();
    const onSecondary = jest.fn();
    render(
      <BottomSheet
        closeLabel="닫기"
        visible
        busy
        {...base}
        onClose={onClose}
        primary={{label: '실행', onPress: onPrimary, disabledReason: '조건을 먼저 채워 주세요'}}
        secondary={{label: '나중에', onPress: onSecondary}}
      />,
    );
    const closeBtn = screen.getByRole('button', {name: '닫기'});
    expect(closeBtn).toBeDisabled();
    fireEvent.press(closeBtn);
    fireEvent.press(screen.getByTestId('sheet-scrim', {includeHiddenElements: true}));
    act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose());
    expect(onClose).not.toHaveBeenCalled();

    const primaryBtn = screen.getByRole('button', {name: '실행'});
    const secondaryBtn = screen.getByRole('button', {name: '나중에'});
    expect(primaryBtn).toBeDisabled();
    expect(secondaryBtn).toBeDisabled();
    expect(screen.queryByText('조건을 먼저 채워 주세요', {includeHiddenElements: true})).toBeNull();
    fireEvent.press(primaryBtn);
    fireEvent.press(secondaryBtn);
    expect(onPrimary).not.toHaveBeenCalled();
    expect(onSecondary).not.toHaveBeenCalled();
    expect(screen.getByTestId('sheet-error-region', {includeHiddenElements: true}).props.accessibilityLiveRegion).toBe('polite');
  });
});
