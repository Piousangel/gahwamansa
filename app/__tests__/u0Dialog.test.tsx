import React from 'react';
import {AccessibilityInfo, Modal, Platform, StyleSheet, Text, TextInput} from 'react-native';
import {act, fireEvent, render, screen, within} from '@testing-library/react-native';
import * as safeArea from 'react-native-safe-area-context';
import {Dialog} from '../src/ui/Dialog';
import {MODAL_RETURN_FALLBACK_MS} from '../src/ui/a11y';
import {FONT_SCALE_MAX, FONT_SCALE_MAX_BODY} from '../src/ui/tokens';

const actions = (stay = jest.fn(), leave = jest.fn()) => [
  {label: '계속 할게요', onPress: stay},
  {label: '나중에 할게요', onPress: leave, kind: 'secondary' as const},
];

describe('Dialog(어르신 대화상자)', () => {
  test('닫혀 있으면 아무것도 그리지 않는다', () => {
    render(<Dialog visible={false} title="오늘은 여기까지 할까요?" actions={actions()} />);
    expect(screen.queryByText('오늘은 여기까지 할까요?')).toBeNull();
  });

  test('제목·본문·버튼을 보여 주고, 제목 1.5·본문 2.0 배율 상한', () => {
    render(<Dialog visible title="오늘은 여기까지 할까요?" body="지금까지 한 것은 저장돼 있어요" actions={actions()} />);
    const title = screen.getByText('오늘은 여기까지 할까요?');
    expect(StyleSheet.flatten(title.props.style).fontSize).toBe(32);
    expect(title.props.maxFontSizeMultiplier).toBe(FONT_SCALE_MAX);
    const body = screen.getByText('지금까지 한 것은 저장돼 있어요');
    expect(StyleSheet.flatten(body.props.style).fontSize).toBe(22);
    expect(body.props.maxFontSizeMultiplier).toBe(FONT_SCALE_MAX_BODY);
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  test('#194: 경고 띠는 카드 폭을 넘지 않고(maxWidth 100%) 글자가 줄어 줄바꿈된다 — 200%에서 오른쪽 안쪽 여백을 넘던 문제', () => {
    render(<Dialog visible title="정말 모두 지울까요?" warningLabel="되돌릴 수 없어요" actions={actions()} />);
    const band = StyleSheet.flatten(screen.getByTestId('dialog-warning', {includeHiddenElements: true}).props.style);
    expect(band).toMatchObject({maxWidth: '100%', alignSelf: 'flex-start', flexDirection: 'row'});
    const text = StyleSheet.flatten(screen.getByTestId('dialog-warning-text', {includeHiddenElements: true}).props.style);
    expect(text.flexShrink).toBe(1);
    expect(screen.getByTestId('dialog-warning-text', {includeHiddenElements: true}).props.numberOfLines ?? 0).toBe(0); // 자르지 않고 줄바꿈
  });

  test('children: 제목과 본문 사이에 내용(예: P6 음절 칸)을 넣고, 본문 스크롤 안에 같이 둔다', () => {
    render(
      <Dialog visible title="낱말을 한 번 더 볼까요?" body="쓰신 낱말 나모" actions={actions()}>
        <Text testID="dialog-child">칸</Text>
      </Dialog>,
    );
    expect(screen.getByTestId('dialog-child')).toBeTruthy();
    expect(screen.getByText('쓰신 낱말 나모')).toBeTruthy();
  });

  test('children 만 있고 본문이 없어도 그린다', () => {
    render(
      <Dialog visible title="제목" actions={actions()}>
        <Text testID="dialog-child">칸</Text>
      </Dialog>,
    );
    expect(screen.getByTestId('dialog-child')).toBeTruthy();
  });

  test('M2: 오류는 대화상자 안 버튼 위 한 줄(polite)로 보인다', () => {
    const {rerender} = render(<Dialog visible title="로그아웃할까요?" actions={actions()} />);
    expect(screen.queryByTestId('dialog-error')).toBeNull();
    expect(screen.getByTestId('dialog-error-region', {includeHiddenElements: true}).props.accessibilityLiveRegion).toBe('polite');
    rerender(<Dialog visible title="로그아웃할까요?" actions={actions()} error="잠깐 문제가 생겼어요" />);
    const region = screen.getByTestId('dialog-error-region');
    expect(region.props.accessibilityLiveRegion).toBe('polite');
    const e = screen.getByTestId('dialog-error');
    expect(e).toHaveTextContent('잠깐 문제가 생겼어요');
    expect(e.props.accessibilityLiveRegion).toBeUndefined(); // 외부 상시 마운트 컨테이너에만 두어 TalkBack 2중 읽기 방지
  });

  test('alertdialog 역할 + 뒤 화면 읽기 막음(포커스 가둠)', () => {
    render(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions()} />);
    const card = screen.getByTestId('dialog-card');
    expect(card.props.role).toBe('alertdialog');
    expect(card.props.accessibilityViewIsModal).toBe(true);
  });

  test('R2·R12: 열리면 300ms 뒤 화면 읽기 포커스가 제목으로 간다(창 전환 직후 튕김 방지)', () => {
    jest.useFakeTimers();
    const spy = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    render(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions()} />);
    act(() => {
      screen.UNSAFE_getByType(Modal).props.onShow?.();
    });
    expect(spy).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(300));
    expect(spy).toHaveBeenCalledWith(expect.anything(), 'focus');
    spy.mockRestore();
    jest.useRealTimers();
  });

  test('리뷰 M1: 안전한 선택지가 비활성·로딩 중이면 안드로이드 뒤로를 무시한다', () => {
    const stay = jest.fn();
    for (const extra of [{disabled: true}, {loading: true}]) {
      const {unmount} = render(
        <Dialog visible title="보낼까요?" actions={[{label: '보내기', onPress: stay, ...extra}, {label: '그만둘래요', onPress: () => {}}]} />,
      );
      act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose());
      unmount();
    }
    expect(stay).not.toHaveBeenCalled();
  });

  test('리뷰 M1: 같은 화면에서 두 번 눌러도(버튼·뒤로) 한 번만 실행(이중 요청 방지)', () => {
    const stay = jest.fn();
    render(<Dialog visible title="보낼까요?" actions={actions(stay)} />);
    fireEvent.press(screen.getByRole('button', {name: '계속 할게요'}));
    fireEvent.press(screen.getByRole('button', {name: '계속 할게요'}));
    act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose());
    expect(stay).toHaveBeenCalledTimes(1);
  });

  test('리뷰 L4: 닫혔다 다시 열 때 첫 프레임이 불투명도 0(깜빡임 없음)', () => {
    const {rerender} = render(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions()} />);
    act(() => screen.UNSAFE_getByType(Modal).props.onShow?.());
    rerender(<Dialog visible={false} title="오늘은 여기까지 할까요?" actions={actions()} />);
    rerender(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions()} />);
    expect(StyleSheet.flatten(screen.getByTestId('dialog-scrim').props.style).opacity).toBe(0);
  });

  test('밖(어두운 배경)을 눌러도 닫히지 않고, 닫기 X도 없다', () => {
    const stay = jest.fn();
    const leave = jest.fn();
    render(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions(stay, leave)} />);
    const scrim = screen.getByTestId('dialog-scrim');
    expect(scrim.props.onPress).toBeUndefined();
    expect(screen.queryByLabelText('닫기')).toBeNull();
    expect(stay).not.toHaveBeenCalled();
  });

  test('안드로이드 뒤로 = 맨 위(안전한) 선택지, onBack 을 주면 그것', () => {
    const stay = jest.fn();
    render(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions(stay)} />);
    act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose());
    expect(stay).toHaveBeenCalledTimes(1);

    const back = jest.fn();
    screen.rerender(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions(stay)} onBack={back} />);
    act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose());
    expect(back).toHaveBeenCalledTimes(1);
    expect(stay).toHaveBeenCalledTimes(1);
  });

  test('위험 대화상자: 주 버튼 "그만둘래요"가 위, "지우기"는 위험 외곽선', () => {
    const del = jest.fn();
    render(
      <Dialog
        visible
        warningLabel="조심하세요"
        title="내 기록을 지울까요?"
        body="지우면 되돌릴 수 없어요"
        actions={[
          {label: '그만둘래요', onPress: () => {}},
          {label: '지우기', onPress: del, kind: 'danger'},
        ]}
      />,
    );
    const [first, second] = screen.getAllByRole('button');
    expect(first.props.accessibilityLabel).toBe('그만둘래요');
    expect(second.props.accessibilityLabel).toBe('지우기');
    expect(StyleSheet.flatten(second.props.style).borderWidth).toBeGreaterThan(0);
    fireEvent.press(second);
    expect(del).toHaveBeenCalled();
    expect(screen.getByText('조심하세요', {includeHiddenElements: true})).toBeTruthy(); // 색만으로 구분하지 않음: 글자 칩
  });

  test('버튼 터치 높이 64 이상, 사이 간격 12 이상(BigButton 위아래 6+6)', () => {
    render(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions()} />);
    for (const b of screen.getAllByRole('button')) {
      expect(StyleSheet.flatten(b.props.style).minHeight).toBeGreaterThanOrEqual(64);
    }
    const wraps = screen.getAllByTestId('big-button');
    const gap = wraps.map(w => StyleSheet.flatten(w.props.style).marginVertical ?? 0).reduce((a, b) => a + b, 0);
    expect(gap).toBeGreaterThanOrEqual(12);
  });

  test('경고 칩은 되돌릴 수 없는 행동일 때만(warningLabel): 로그아웃 같은 확인엔 없음', () => {
    render(
      <Dialog
        visible
        title="로그아웃할까요?"
        actions={[
          {label: '그만둘래요', onPress: () => {}},
          {label: '로그아웃', onPress: () => {}, kind: 'secondary'},
        ]}
      />,
    );
    expect(screen.queryByText('조심하세요', {includeHiddenElements: true})).toBeNull();
  });

  test('R12: 닫히면 연 버튼으로 포커스가 돌아간다', () => {
    jest.useFakeTimers();
    const spy = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    const opener = {current: {tag: 'opener'}};
    render(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} />);
    spy.mockClear();
    screen.rerender(<Dialog visible={false} title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} />);
    act(() => jest.advanceTimersByTime(300));
    expect(spy).toHaveBeenCalledWith(opener.current, 'focus');
    spy.mockRestore();
    jest.useRealTimers();
  });

  // D-52(12-17 에뮬레이터, TalkBack 키보드로 연 버튼에 포커스 → 열기 → 뒤로): Android 는 창이 닫히면 TalkBack 이 아래 창의 마지막 포커스(= 연 버튼)로
  // 스스로 되돌린다. 앱이 300ms 에 보낸 되돌리기는 창이 닫히는 중이라 '응원 보내기'를 한 번 더 읽기만 했고, 늦게(1.5초) 보내면 TalkBack 의 '…Button' 읽기를 끊었다.
  // 그래서 Android 는 앱이 되돌리지 않는다. iOS VoiceOver 는 되돌림이 없어 위 시험 그대로
  test('D-52 Android: 닫혀도 앱은 연 버튼으로 포커스를 보내지 않는다(TalkBack 이 되돌림), 여는 포커스는 그대로', () => {
    const os = Platform.OS;
    Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true, writable: true});
    jest.useFakeTimers();
    const spy = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    try {
      const opener = {current: {tag: 'opener'}};
      render(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} />);
      act(() => screen.UNSAFE_getByType(Modal).props.onShow?.());
      act(() => jest.advanceTimersByTime(300));
      expect(spy).toHaveBeenCalledTimes(1); // 여는 포커스(제목)는 그대로
      spy.mockClear();
      screen.rerender(<Dialog visible={false} title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} />);
      act(() => jest.advanceTimersByTime(3000));
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
      jest.useRealTimers();
      Object.defineProperty(Platform, 'OS', {value: os, configurable: true, writable: true});
    }
  });

  // D-52 리뷰: 열려 있는 동안 연 버튼이 다른 요소로 바뀌면(다시 붙음) TalkBack 은 되돌아갈 요소가 없다.
  // 그때는 Android 도 앱이 되돌린다 — TalkBack 되돌림 시간 뒤에(읽기를 끊지 않게)
  // 12-17 후속: 여는 커밋에서 바뀐 것은 누를 때 손으로 넣은 ref(아래 시험)와 가를 수 없어 '열린 동안'만 본다
  test('D-52 Android: 열린 동안 연 버튼이 바뀌었으면 닫힌 뒤 MODAL_RETURN_FALLBACK_MS 에 새 연 버튼으로', () => {
    const os = Platform.OS;
    Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true, writable: true});
    jest.useFakeTimers();
    const spy = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    try {
      const opener: {current: unknown} = {current: {tag: 'inline-done'}};
      render(<Dialog visible={false} title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} />);
      screen.rerender(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} />);
      const dock = {tag: 'dock-done'};
      opener.current = dock; // 열린 동안 바뀜(다시 붙음)
      spy.mockClear();
      screen.rerender(<Dialog visible={false} title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} />);
      act(() => jest.advanceTimersByTime(MODAL_RETURN_FALLBACK_MS - 100));
      expect(spy).not.toHaveBeenCalled(); // TalkBack 되돌림 시간 안에는 보내지 않는다
      act(() => jest.advanceTimersByTime(200));
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(dock, 'focus');
    } finally {
      spy.mockRestore();
      jest.useRealTimers();
      Object.defineProperty(Platform, 'OS', {value: os, configurable: true, writable: true});
    }
  });

  // 12-17 후속(D-15 녹화): 누를 때 손으로 ref 에 행을 넣고 여는 화면(ChildSettings 이름 행·ParentFamily 그만두기 행)은
  // 닫혀 있는 동안 ref 가 비었거나(처음 들어옴) 지난번 행이다(다른 행). 그것을 '바뀜'으로 보면 2초 되돌리기가 돌아,
  // 그 사이 사용자가 옮긴 TalkBack 포커스를 행으로 끌어왔다(에뮬레이터 evidence/2026-12-17-d52-record-at-open)
  describe('D-52 Android: 누를 때 손으로 넣은 연 버튼은 바뀐 것이 아니다', () => {
    const os = Platform.OS;
    let spy: jest.SpyInstance;
    beforeEach(() => {
      Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true, writable: true});
      jest.useFakeTimers();
      spy = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    });
    afterEach(() => {
      spy.mockRestore();
      jest.useRealTimers();
      Object.defineProperty(Platform, 'OS', {value: os, configurable: true, writable: true});
    });
    const cycle = (opener: {current: unknown}, row: unknown) => {
      opener.current = row; // onPress: 행을 넣고
      screen.rerender(<Dialog visible title="무엇을 할까요?" actions={actions()} returnFocusRef={opener} />); // 연다
      spy.mockClear();
      screen.rerender(<Dialog visible={false} title="무엇을 할까요?" actions={actions()} returnFocusRef={opener} />);
      act(() => jest.advanceTimersByTime(MODAL_RETURN_FALLBACK_MS + 1000));
    };
    test('처음(닫혀 있는 동안 비어 있던 ref) — 되돌리지 않는다', () => {
      const opener: {current: unknown} = {current: null};
      render(<Dialog visible={false} title="무엇을 할까요?" actions={actions()} returnFocusRef={opener} />);
      cycle(opener, {tag: 'row-a'});
      expect(spy).not.toHaveBeenCalled();
    });
    test('열 때 연 버튼이 아직 없다가 나중에 붙어도 — 되돌리지 않는다(무엇이 열었는지 모름, 리뷰)', () => {
      const opener: {current: unknown} = {current: null};
      render(<Dialog visible={false} title="무엇을 할까요?" actions={actions()} returnFocusRef={opener} />);
      screen.rerender(<Dialog visible title="무엇을 할까요?" actions={actions()} returnFocusRef={opener} />);
      opener.current = {tag: 'late'};
      spy.mockClear();
      screen.rerender(<Dialog visible={false} title="무엇을 할까요?" actions={actions()} returnFocusRef={opener} />);
      act(() => jest.advanceTimersByTime(MODAL_RETURN_FALLBACK_MS + 1000));
      expect(spy).not.toHaveBeenCalled();
    });
    test('두 번째로 다른 행을 눌러 열어도 — 되돌리지 않는다', () => {
      const opener: {current: unknown} = {current: null};
      render(<Dialog visible={false} title="무엇을 할까요?" actions={actions()} returnFocusRef={opener} />);
      cycle(opener, {tag: 'row-a'});
      cycle(opener, {tag: 'row-b'});
      expect(spy).not.toHaveBeenCalled();
    });
  });

  // 12-17 후속 리뷰: 여는 그리기 안에서 연 버튼이 바뀌는 곳(200% 자판 '다 썼어요' → 자판이 닫히며 같은 ref 에 Dock 버튼)은
  // 값으로는 손으로 넣은 ref 와 가를 수 없다. 부르는 쪽이 returnFocusReplaced 로 알려 주면 닫힌 뒤 되돌린다
  // ('이대로 마칠게요' 뒤 저장이 느리거나 실패해 화면에 남을 때 TalkBack 은 돌아갈 요소가 없다)
  test('D-52 Android: returnFocusReplaced 면 여는 그리기에서 바뀐 연 버튼으로 닫힌 뒤 MODAL_RETURN_FALLBACK_MS 에', () => {
    const os = Platform.OS;
    Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true, writable: true});
    jest.useFakeTimers();
    const spy = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    try {
      const opener: {current: unknown} = {current: {tag: 'inline-done'}};
      render(<Dialog visible={false} title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} />);
      const dock = {tag: 'dock-done'};
      opener.current = dock; // 여는 그리기에서 바뀜
      screen.rerender(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} returnFocusReplaced />);
      spy.mockClear();
      screen.rerender(<Dialog visible={false} title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} returnFocusReplaced />);
      act(() => jest.advanceTimersByTime(MODAL_RETURN_FALLBACK_MS - 100));
      expect(spy).not.toHaveBeenCalled();
      act(() => jest.advanceTimersByTime(200));
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(dock, 'focus');
    } finally {
      spy.mockRestore();
      jest.useRealTimers();
      Object.defineProperty(Platform, 'OS', {value: os, configurable: true, writable: true});
    }
  });

  // 리뷰: returnFocusReplaced 는 닫히는 그리기의 값으로 본다 — 부르는 쪽이 닫으며 직접 포커스를 보내면('다시 써 볼게요' → 입력 칸) false 로 돌려 되돌리지 않게
  test('D-52 Android: 닫힐 때 returnFocusReplaced 를 끄면 되돌리지 않는다', () => {
    const os = Platform.OS;
    Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true, writable: true});
    jest.useFakeTimers();
    const spy = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    try {
      const opener: {current: unknown} = {current: {tag: 'inline-done'}};
      render(<Dialog visible={false} title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} />);
      opener.current = {tag: 'dock-done'};
      screen.rerender(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} returnFocusReplaced />);
      spy.mockClear();
      screen.rerender(<Dialog visible={false} title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} returnFocusReplaced={false} />);
      act(() => jest.advanceTimersByTime(MODAL_RETURN_FALLBACK_MS + 1000));
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
      jest.useRealTimers();
      Object.defineProperty(Platform, 'OS', {value: os, configurable: true, writable: true});
    }
  });

  // D-52 재검토: 닫힐 때 연 버튼이 없고(사라짐) 다음 커밋에 새 버튼이 붙는 경우 — 되돌리기를 잡아 두고 보낼 때 다시 읽는다
  // 보낼 때 입력 칸에 포커스가 있으면('다시 써 볼게요' → 입력 칸) 빼앗지 않는다
  describe('D-52 Android: 되돌릴 곳이 바뀐 경우의 경계', () => {
    const os = Platform.OS;
    let spy: jest.SpyInstance;
    beforeEach(() => {
      Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true, writable: true});
      jest.useFakeTimers();
      spy = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    });
    afterEach(() => {
      spy.mockRestore();
      jest.restoreAllMocks();
      jest.useRealTimers();
      Object.defineProperty(Platform, 'OS', {value: os, configurable: true, writable: true});
    });
    const openClose = (opener: {current: unknown}, whileOpen: () => void) => {
      render(<Dialog visible={false} title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} />);
      screen.rerender(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} />);
      whileOpen();
      spy.mockClear();
      screen.rerender(<Dialog visible={false} title="오늘은 여기까지 할까요?" actions={actions()} returnFocusRef={opener} />);
    };

    test('닫힐 때 연 버튼이 비어 있어도 잡아 두고, 보낼 때 붙은 새 버튼으로', () => {
      const opener: {current: unknown} = {current: {tag: 'inline-done'}};
      openClose(opener, () => {
        opener.current = null; // 열린 동안 사라짐
      });
      const later = {tag: 'dock-done'};
      opener.current = later; // 닫힌 뒤 붙음
      act(() => jest.advanceTimersByTime(MODAL_RETURN_FALLBACK_MS + 100));
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith(later, 'focus');
    });

    test('보낼 때도 비어 있으면 보내지 않는다', () => {
      const opener: {current: unknown} = {current: {tag: 'row'}};
      openClose(opener, () => {
        opener.current = null;
      });
      act(() => jest.advanceTimersByTime(MODAL_RETURN_FALLBACK_MS + 100));
      expect(spy).not.toHaveBeenCalled();
    });

    test('보낼 때 입력 칸에 포커스가 있으면 빼앗지 않는다(다시 써 볼게요)', () => {
      const opener: {current: unknown} = {current: {tag: 'inline-done'}};
      openClose(opener, () => {
        opener.current = {tag: 'dock-done'};
      });
      jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue({} as never);
      act(() => jest.advanceTimersByTime(MODAL_RETURN_FALLBACK_MS + 100));
      expect(spy).not.toHaveBeenCalled();
    });
  });

  test('R8: 비활성 선택지는 이유를 힌트로, 이유 줄은 중복으로 읽지 않는다', () => {
    render(
      <Dialog
        visible
        title="오늘은 여기까지 할까요?"
        actions={[{label: '보내기', onPress: () => {}, disabled: true, disabledReason: '인터넷이 돌아오면 누를 수 있어요'}]}
      />,
    );
    const b = screen.getByRole('button', {name: '보내기'});
    expect(b.props.accessibilityHint).toBe('인터넷이 돌아오면 누를 수 있어요');
    const reason = screen.getByText('인터넷이 돌아오면 누를 수 있어요', {includeHiddenElements: true});
    expect(reason.props.importantForAccessibility).toBe('no');
  });

  test('열고 닫을 때 위치 이동 없이 불투명도만 쓴다', () => {
    render(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions()} />);
    const fade = StyleSheet.flatten(screen.getByTestId('dialog-scrim').props.style);
    expect(fade.transform).toBeUndefined();
    expect(screen.UNSAFE_getByType(Modal).props.animationType).toBe('none');
  });

  test('안전 영역(edge-to-edge): 상태 표시줄·내비게이션 막대 여백을 scrim 상하 패딩에 반영한다', () => {
    const insets = safeArea.useSafeAreaInsets as jest.Mock;
    const prev = insets.getMockImplementation();
    insets.mockReturnValue({top: 48, bottom: 44, left: 0, right: 0});
    try {
      render(<Dialog visible title="오늘은 여기까지 할까요?" actions={actions()} />);
      const scrim = StyleSheet.flatten(screen.getByTestId('dialog-scrim').props.style);
      expect(scrim.paddingTop).toBe(60); // 48 + 12
      expect(scrim.paddingBottom).toBe(56); // 44 + 12
    } finally {
      insets.mockImplementation(prev!);
    }
  });

  test('200% 큰 글씨 넘침: 경고·제목·본문이 모두 dialog-scroll 안에 있고, 넘치면 더 있음 띠(MoreBand)가 나타나 끝까지 내리면 사라진다', () => {
    render(
      <Dialog visible warningLabel="되돌릴 수 없어요" title="정말 모두 지울까요?" body="긴 안내 문구" actions={actions()}>
        <Text testID="dialog-child">칸</Text>
      </Dialog>,
    );
    const scroll = screen.getByTestId('dialog-scroll');
    expect(within(scroll).getByTestId('dialog-warning', {includeHiddenElements: true})).toBeTruthy();
    expect(within(scroll).getByText('정말 모두 지울까요?')).toBeTruthy();
    expect(within(scroll).getByTestId('dialog-child')).toBeTruthy();
    expect(within(scroll).getByText('긴 안내 문구')).toBeTruthy();
    expect(within(scroll).queryByTestId('dialog-actions')).toBeNull();
    expect(screen.queryByTestId('more-band', {includeHiddenElements: true})).toBeNull();

    fireEvent(scroll, 'layout', {nativeEvent: {layout: {width: 280, height: 200}}});
    fireEvent(scroll, 'contentSizeChange', 280, 420);
    // v3: MoreBand 영구 제거 — 넘침 시에도 갈색 띠가 나타나지 않는다
    expect(screen.queryByTestId('more-band', {includeHiddenElements: true})).toBeNull();

    fireEvent.scroll(scroll, {nativeEvent: {contentOffset: {x: 0, y: 220}, contentSize: {width: 280, height: 420}, layoutMeasurement: {width: 280, height: 200}}});
    expect(screen.queryByTestId('more-band', {includeHiddenElements: true})).toBeNull();
  });

  test('진행 중(loading) 선택지가 하나라도 있으면 onBack 포함 안드로이드 뒤로와 다른 버튼 누르기를 모두 막는다', () => {
    const onBack = jest.fn();
    const cancel = jest.fn();
    render(
      <Dialog
        visible
        title="로그아웃할까요?"
        onBack={onBack}
        actions={[
          {label: '로그아웃', onPress: jest.fn(), loading: true},
          {label: '닫기', onPress: cancel, kind: 'secondary'},
        ]}
      />,
    );
    act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose());
    expect(onBack).not.toHaveBeenCalled();
    const closeBtn = screen.getByRole('button', {name: '닫기'});
    expect(closeBtn).toBeDisabled();
    fireEvent.press(closeBtn);
    expect(cancel).not.toHaveBeenCalled();
  });

  test('동일 틱 경합: 버튼을 누른 직후 onRequestClose(onBack 포함)가 오거나 onBack 직후 버튼이 눌려도 한쪽만 실행된다', () => {
    const stay = jest.fn();
    const onBack = jest.fn();
    const {unmount} = render(<Dialog visible title="로그아웃할까요?" onBack={onBack} actions={actions(stay)} />);
    const btn = screen.getByRole('button', {name: '계속 할게요'});
    const modal = screen.UNSAFE_getByType(Modal);
    act(() => {
      fireEvent.press(btn);
      modal.props.onRequestClose();
    });
    expect(stay).toHaveBeenCalledTimes(1);
    expect(onBack).not.toHaveBeenCalled();
    unmount();

    const stay2 = jest.fn();
    const onBack2 = jest.fn();
    render(<Dialog visible title="로그아웃할까요?" onBack={onBack2} actions={actions(stay2)} />);
    const btn2 = screen.getByRole('button', {name: '계속 할게요'});
    const modal2 = screen.UNSAFE_getByType(Modal);
    act(() => {
      modal2.props.onRequestClose();
      modal2.props.onRequestClose();
      fireEvent.press(btn2);
    });
    expect(onBack2).toHaveBeenCalledTimes(1);
    expect(stay2).not.toHaveBeenCalled();
  });

  test('경고 띠가 있으면 제목 헤더 accessibilityLabel 이 경고를 먼저 읽고, 경고 칩은 숨기며, 오류 live-region 은 미리 마운트된다', () => {
    render(<Dialog visible warningLabel="되돌릴 수 없어요" title="정말 모두 지울까요?" actions={actions()} />);
    expect(screen.getByRole('header', {name: '되돌릴 수 없어요. 정말 모두 지울까요?'})).toBeTruthy();
    const chip = screen.getByTestId('dialog-warning', {includeHiddenElements: true});
    expect(chip.props.accessibilityElementsHidden).toBe(true);
    expect(chip.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(screen.queryByText('되돌릴 수 없어요')).toBeNull(); // 접근성 트리(숨김 제외)에는 칩 글자가 따로 노출되지 않는다
    const region = screen.getByTestId('dialog-error-region', {includeHiddenElements: true});
    expect(region.props.accessibilityLiveRegion).toBe('polite');
  });
});
