import {BACK_TO, backDestination} from '../src/app/backDestination';
import {copy} from '../src/copy/copy';

// W-09: 뒤로 바는 스택 바로 아래 화면 이름으로 간다('‹ 이전' 없음)
const r = (name: string, state?: {index?: number; routes: {name: string}[]}) => ({name, state});

test('스택 바로 아래 화면의 목적지', () => {
  expect(backDestination({index: 1, routes: [r('LivingFrame'), r('Settings')]})).toBe('가족 액자로');
  expect(backDestination({index: 2, routes: [r('LivingFrame'), r('Settings'), r('Web')]})).toBe(copy.nav.to.Settings);
  expect(backDestination({index: 1, routes: [r('SundayInterview'), r('Settings')]})).toBe('일요일 이야기로');
});

test('탭 위에서 연 화면은 보고 있던 탭으로, 탭 상태가 아직 없으면 첫 탭(보내기)', () => {
  expect(backDestination({index: 1, routes: [r('Tabs', {index: 1, routes: [r('Send'), r('Album'), r('Print')]}), r('Settings')]})).toBe('가족 앨범으로');
  expect(backDestination({index: 1, routes: [r('Tabs', {index: 2, routes: [r('Send'), r('Album'), r('Print')]}), r('Settings')]})).toBe('종이 소식지로');
  expect(backDestination({index: 1, routes: [r('Tabs'), r('Settings')]})).toBe('보내기로');
});

test('아래 화면이 없거나 모르는 화면이면 null(뒤로 바가 숨는다 — "이전"으로 돌아가지 않음)', () => {
  expect(backDestination(undefined)).toBeNull();
  expect(backDestination({index: 0, routes: [r('CourseHome')]})).toBeNull();
  expect(backDestination({index: 1, routes: [r('Unknown'), r('Settings')]})).toBeNull();
});

test('표의 값은 모두 …로 형식이다', () => {
  for (const v of Object.values(BACK_TO)) {
    expect(v).toMatch(/로$/);
  }
});

test('ds 닫기 말(DISMISS_TEXT)은 문구 파일 dismiss 와 같다(ui 는 copy 를 모르므로 사본, A5)', () => {
  const {DISMISS_TEXT} = require('../src/ui/ds/dismiss');
  expect(DISMISS_TEXT).toEqual(copy.dismiss);
});
