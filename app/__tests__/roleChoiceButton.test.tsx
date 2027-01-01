import React from 'react';
import {StyleSheet} from 'react-native';
import {fireEvent, render, screen, within} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {RoleChoiceButton, roleChoiceStyle} from '../src/features/link/RoleChoiceButton';
import {color} from '../src/ui/tokens';
import {setupWarmAppRoot} from '../testUtils/warm';

// 첫 테스트만 콜드 스타트(첫 로드·첫 렌더)를 떠안지 않게 파일 시작 때 한 번 예열(#245 M2, testUtils/warm)
setupWarmAppRoot();

const style = (el: {props: Record<string, any>}, pressed = false): Record<string, any> => {
  const st = el.props.style;
  return StyleSheet.flatten(typeof st === 'function' ? st({pressed}) : st) ?? {};
};

test('v4 역할 선택 스쿼클 버튼: 어르신 화면 열기(#762A18 · 64dp · 1px 림) · 자녀 화면 열기(#EBE2D5 · 60dp · 1px 림) 2버튼 통합 (중복 링크 0건)', () => {
  render(<AppRoot api={createFakeApi()} />);
  const parent = screen.getByRole('button', {name: '어르신 화면 열기'});
  const child = screen.getByRole('button', {name: '자녀 화면 열기'});
  expect(screen.queryByRole('button', {name: '먼저 펼쳐보기'})).toBeNull();
  const ps = style(parent);
  const cs = style(child);
  expect(ps.backgroundColor).toBe('#762A18');
  expect(ps.borderWidth).toBe(1);
  expect(ps.borderRadius).toBe(14);
  expect(ps.elevation).toBe(0);
  expect(ps.minHeight).toBe(64);
  expect(cs.backgroundColor).toBe('#EBE2D5');
  expect(cs.borderWidth).toBe(1);
  expect(cs.borderRadius).toBe(14);
  expect(cs.elevation).toBe(0);
  expect(cs.minHeight).toBe(60);
  expect(within(parent).getByText('어르신 화면 열기')).toBeTruthy();
  expect(within(child).getByText('자녀 화면 열기')).toBeTruthy();
});

test('눌림: 부드러운 scale(0.98) + 면 actionSoft(하단 립 없음). 손을 떼면 바로 이동(다음 단계 없음)', () => {
  const s: Record<string, unknown> = StyleSheet.flatten(roleChoiceStyle('parent', true)) ?? {};
  expect(s.borderBottomWidth).toBeUndefined();
  expect(s.transform).toEqual([{scale: 0.98}]);
  expect(s.backgroundColor).toBe(color.actionSoft);
  expect((StyleSheet.flatten(roleChoiceStyle('parent', false)) as Record<string, unknown>).borderBottomWidth).toBeUndefined();
  const onPress = jest.fn();
  render(<RoleChoiceButton tone="parent" title="부모님 휴대폰이에요" sub="가족에게 받은 번호를 써요" onPress={onPress} />);
  fireEvent.press(screen.getByRole('button'));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('제목 26 상한·굵게·inkTitle, 둘째 줄 20 inkBody(읽는 글, 디자인 시스템 패널 r1)', () => {
  render(<RoleChoiceButton tone="child" title="자녀 휴대폰이에요" sub="부모님께 보낼 번호를 만들어요" onPress={() => {}} />);
  const t = StyleSheet.flatten(screen.getByText('자녀 휴대폰이에요').props.style);
  expect(t.fontSize).toBe(26);
  expect(t.color).toBe(color.inkTitle);
  const sub = StyleSheet.flatten(screen.getByText('부모님께 보낼 번호를 만들어요').props.style);
  expect(sub.fontSize).toBe(20);
  expect(sub.color).toBe(color.inkBody);
});
