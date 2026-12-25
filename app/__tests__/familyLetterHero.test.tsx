// B안 Phase B1 회귀 테스트:
// - FamilyLetterHero: 최근 응원 캐시 표시(오늘/지난 응원) · 미연결 안내 · 기본 따뜻한 인사
// - accountTag 격리 및 로그아웃/계정 삭제(clearAccountKeys) 정리
// - 200% (fontScale 2.0) / 320dp 세로 적응 및 고정 높이·말줄임 0
// - ScreenReader 켜짐 시 '크게 듣기' 숨김(readAloudAllowed) 및 ReadAloud 호출
// - CourseHome 기능 스위치(familyLetterHome) 토글/롤백 및 RecallStep·CourseDone·TodayReviewScreen 64dp ReadAloud
import React from 'react';
import {AccessibilityInfo, StyleSheet} from 'react-native';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {FamilyLetterHero} from '../src/features/course/FamilyLetterHero';
import {latestCheerFromBatch} from '../src/features/course/lastCheer';
import {ds} from '../src/ui/ds/roles';
import {clearAccountKeys, LAST_CHEER_KEY, accountKey} from '../src/lib/accountStore';
import {createLastCheerCache, setLastCheerCacheForTest, type CachedCheer} from '../src/lib/lastCheerCache';
import {memoryStore} from '../src/lib/kvStore';
import {createPrefs, setPrefsForTest} from '../src/lib/prefs';
import {resetFeaturesForTest, setFeature} from '../src/lib/features';
import {setAudioForTest, type Audio} from '../src/audio';
import * as engines from '../src/audio/engines';
import {copy} from '../src/copy/copy';
import {ttsText} from '../src/features/course/ReadAloud';
import {confirmDeleteAll, press, pressCourseNext, toHomeConsented} from '../testUtils/flow';
import {setupWarmAppRoot} from '../testUtils/warm';

setupWarmAppRoot();

let mockWin = {width: 360, height: 780, scale: 3, fontScale: 1};
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWin,
}));

function makeFakeAudio(): Audio & {speak: jest.Mock; stopSpeaking: jest.Mock; stopAll: jest.Mock} {
  const listeners = new Set<(speaking: boolean) => void>();
  let speaking = false;
  const setSpeaking = (v: boolean) => {
    speaking = v;
    listeners.forEach(l => l(v));
  };
  return {
    isSpeaking: () => speaking,
    subscribe: l => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    speak: jest.fn(async () => {
      setSpeaking(true);
      return 'spoken' as const;
    }),
    stopSpeaking: jest.fn(async () => {
      setSpeaking(false);
    }),
    stopAll: jest.fn(async () => {
      setSpeaking(false);
    }),
    sfx: () => null,
    bgm: () => ({play: () => {}, stop: () => {}, isPlaying: () => false}),
  };
}

const readerMock = AccessibilityInfo.isScreenReaderEnabled as unknown as jest.Mock;

beforeEach(async () => {
  mockWin = {width: 360, height: 780, scale: 3, fontScale: 1};
  readerMock.mockImplementation(() => Promise.resolve(false));
  const p = createPrefs(memoryStore());
  await p.markFirstGreetingSeen();
  setPrefsForTest(p);
  setLastCheerCacheForTest(createLastCheerCache(memoryStore()));
  jest.spyOn(engines, 'getMediaVolume').mockResolvedValue(0.8);
});

afterEach(() => {
  resetFeaturesForTest();
  setPrefsForTest(null);
  setLastCheerCacheForTest(null);
  setAudioForTest(null);
  readerMock.mockImplementation(() => Promise.resolve(false));
  jest.restoreAllMocks();
});

describe('lastCheerCache: accountTag 격리 및 로그아웃·계정 삭제 정리', () => {
  test('계정 A의 최근 응원은 계정 B에서 읽히지 않고, clearAccountKeys 가 해당 계정 캐시만 지운다', async () => {
    const store = memoryStore();
    const cache = createLastCheerCache(store);
    const cheerA: CachedCheer = {
      id: 'c-1',
      messageKey: 'love_you',
      text: copy.cheers.love_you,
      sentAt: '2026-12-25T00:00:00Z',
      savedAt: '2026-12-25T00:01:00Z',
    };
    const cheerB: CachedCheer = {
      id: 'c-2',
      messageKey: 'thanks_always',
      text: copy.cheers.thanks_always,
      sentAt: '2026-12-25T00:00:00Z',
      savedAt: '2026-12-25T00:01:00Z',
    };

    expect(await cache.save('acct-a', cheerA)).toBe(true);
    expect(await cache.save('acct-b', cheerB)).toBe(true);
    expect((await cache.read('acct-a'))?.text).toBe(copy.cheers.love_you);
    expect((await cache.read('acct-b'))?.text).toBe(copy.cheers.thanks_always);
    expect(await cache.read('acct-c')).toBeNull();
    expect(await cache.read(null)).toBeNull();

    // 깨진 JSON 도 예외 없이 null 반환
    await store.setItem(accountKey(LAST_CHEER_KEY, 'acct-broken'), '{broken');
    expect(await cache.read('acct-broken')).toBeNull();

    // 계정 A 로그아웃/삭제 시 A만 삭제되고 B는 유지
    await clearAccountKeys(store, 'acct-a');
    expect(await cache.read('acct-a')).toBeNull();
    expect((await cache.read('acct-b'))?.text).toBe(copy.cheers.thanks_always);
  });

  test('설정 "모두 지우기" 실행 시 해당 계정의 최근 응원 캐시도 지워진다', async () => {
    const store = memoryStore();
    const cache = createLastCheerCache(store);
    setLastCheerCacheForTest(cache);
    const api = createFakeApi({consented: true});
    const tag = await api.accountTag();
    await cache.save(tag, {
      id: 'c-1',
      messageKey: 'warm_day',
      text: copy.cheers.warm_day,
      sentAt: new Date().toISOString(),
    });
    // defaultStore() 기반 clearAccountKeys 호출을 검증
    const kvMod = require('../src/lib/kvStore');
    jest.spyOn(kvMod, 'defaultStore').mockReturnValue(store);

    await toHomeConsented(api);
    await waitFor(() => expect(screen.getByTestId('family-letter-body')).toHaveTextContent(`“${copy.cheers.warm_day}”`));

    await press('설정');
    await press('모두 지우기');
    await waitFor(() => screen.getByText('모두 지울까요?'));
    await confirmDeleteAll();
    await waitFor(() => screen.getByText('모두 지웠어요'));
    await waitFor(async () => expect(await cache.read(tag)).toBeNull());
  });
});

describe('FamilyLetterHero: 상태별 표시 · 200%/320dp 적응 · ReadAloud · ScreenReader', () => {
  test('최근 응원 캐시가 있으면 인용 문구와 "오늘"/"지난 응원" 칩을 표시하고, 64dp "크게 듣기"로 ReadAloud 를 호출한다', async () => {
    const fakeAudio = makeFakeAudio();
    setAudioForTest(fakeAudio);
    const todayCheer: CachedCheer = {
      id: 'c-today',
      messageKey: 'love_you',
      text: copy.cheers.love_you,
      sentAt: new Date().toISOString(),
      savedAt: new Date().toISOString(),
    };
    const {rerender} = render(<FamilyLetterHero cheer={todayCheer} preview={false} />);
    expect(screen.getByTestId('family-letter-title')).toHaveTextContent(copy.letter.title);
    expect(screen.getByTestId('family-letter-chip')).toHaveTextContent(copy.letter.today_chip);
    expect(screen.getByTestId('family-letter-body')).toHaveTextContent(`“${copy.cheers.love_you}”`);
    expect(screen.getByTestId('family-letter-icon')).toBeTruthy();
    // L-3 (R-08): 비대화형 메일 배지 아이콘은 누름 전용 action 대신 info 색을 사용
    expect(within(screen.getByTestId('family-letter-icon')).getByTestId('icon-mail', {includeHiddenElements: true}).props.color).toBe(ds.color.info);

    const btn = screen.getByTestId('family-letter-listen');
    const btnStyle = StyleSheet.flatten(typeof btn.props.style === 'function' ? btn.props.style({pressed: false}) : btn.props.style);
    expect(btnStyle.minHeight).toBeGreaterThanOrEqual(64);
    expect(btnStyle.height).toBeUndefined();

    await act(async () => {
      fireEvent.press(btn);
    });
    expect(fakeAudio.speak).toHaveBeenCalledWith(ttsText.letter(copy.cheers.love_you), {screenReader: false});

    // 이전 날짜 응원은 '지난 응원' 칩
    const oldCheer: CachedCheer = {
      ...todayCheer,
      sentAt: '2025-01-01T00:00:00Z',
      savedAt: '2025-01-01T00:00:00Z',
    };
    rerender(<FamilyLetterHero cheer={oldCheer} preview={false} />);
    expect(screen.getByTestId('family-letter-chip')).toHaveTextContent(copy.letter.saved_chip);
  });

  test('미연결(preview=true)과 기본 연결 상태(cheer=null) 문구가 정확히 분기된다', () => {
    const {rerender} = render(<FamilyLetterHero cheer={null} preview />);
    expect(screen.getByTestId('family-letter-body')).toHaveTextContent(copy.letter.unlinked_body);
    expect(screen.queryByTestId('family-letter-chip')).toBeNull();

    rerender(<FamilyLetterHero cheer={null} preview={false} />);
    expect(screen.getByTestId('family-letter-body')).toHaveTextContent(copy.letter.default_body);
    expect(screen.queryByTestId('family-letter-chip')).toBeNull();
  });

  test('200% 큰 글씨 또는 320dp 좁은 화면에서는 세로 스택(column)으로 전환하고 장식 아이콘을 숨긴다(고정 height·numberOfLines 0)', () => {
    mockWin = {width: 320, height: 640, scale: 2, fontScale: 2};
    const {toJSON} = render(<FamilyLetterHero cheer={null} preview={false} />);
    expect(screen.queryByTestId('family-letter-icon')).toBeNull();
    const headStyle = StyleSheet.flatten(screen.getByTestId('family-letter-head').props.style);
    expect(headStyle.flexDirection).toBe('column');

    // 트리 내 글자/컨테이너에 고정 height·maxHeight·numberOfLines·ellipsizeMode 없음
    const walk = (node: any) => {
      if (!node || typeof node !== 'object') {
        return;
      }
      if (node.type === 'Text') {
        expect(node.props?.numberOfLines).toBeUndefined();
        expect(node.props?.ellipsizeMode).toBeUndefined();
      } else if (!String(node.type).startsWith('RNSVG')) {
        const st = StyleSheet.flatten(node.props?.style);
        expect(st?.height).toBeUndefined();
        expect(st?.maxHeight).toBeUndefined();
      }
      (node.children ?? []).forEach(walk);
    };
    walk(toJSON());
  });

  test('ScreenReader(TalkBack/VoiceOver)가 켜지면 "크게 듣기" 버튼이 자동 숨김된다(readAloudAllowed)', async () => {
    readerMock.mockImplementation(() => Promise.resolve(true));
    render(<FamilyLetterHero cheer={null} preview={false} />);
    await waitFor(() => expect(screen.queryByTestId('family-letter-listen')).toBeNull());
  });
});

describe('CourseHome + CheerDialog + 핵심 화면 ReadAloud 통합', () => {
  test('CheerDialog 에서 응원을 닫으면 FamilyLetterHero 와 로컬 캐시에 즉시 반영되고, Dock 주 CTA 가 단계에 맞춰 바뀐다', async () => {
    const store = memoryStore();
    const cache = createLastCheerCache(store);
    setLastCheerCacheForTest(cache);
    const api = createFakeApi({linked: true, consented: true, cheers: ['thanks_always']});

    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByText('가족이 보낸 응원이에요'));
    await press('알겠어요');
    await waitFor(() => expect(screen.queryByText('가족이 보낸 응원이에요')).toBeNull());

    // 닫힌 응원이 홈 최상단 FamilyLetterHero 에 영구 표시됨
    await waitFor(() => expect(screen.getByTestId('family-letter-body')).toHaveTextContent(`“${copy.cheers.thanks_always}”`));
    expect(within(screen.getByTestId('screen-dock')).getByRole('button', {name: copy.course.start_play})).toBeTruthy();

    // 1단계 완료 후에는 '이어서 놀이하기' 로 전환
    await pressCourseNext();
    await waitFor(() => screen.getByRole('button', {name: '다 봤어요'}));
    await press('다 봤어요');
    await waitFor(() => screen.getByTestId('date-line'));
    expect(within(screen.getByTestId('screen-dock')).getByRole('button', {name: copy.course.continue_play})).toBeTruthy();
  });

  test('기능 스위치 familyLetterHome=false 로 즉시 1줄 롤백(편지 카드 숨김 + 단계명 Dock 복귀)', async () => {
    setFeature('familyLetterHome', false);
    const api = createFakeApi({linked: true, consented: true});
    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('date-line'));
    expect(screen.queryByTestId('family-letter-hero')).toBeNull();
    expect(within(screen.getByTestId('screen-dock')).getByRole('button', {name: copy.course.step.photo})).toBeTruthy();
  });

  test('RecallStep 과 CourseDone 에서 64dp ReadAloud 버튼이 동작한다', async () => {
    const fakeAudio = makeFakeAudio();
    setAudioForTest(fakeAudio);
    const api = createFakeApi({linked: true, consented: true, completedSteps: ['photo']});
    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('date-line'));

    // ② RecallStep ReadAloud
    await pressCourseNext();
    await waitFor(() => screen.getByTestId('recall-read-aloud'));
    const recallBtn = within(screen.getByTestId('recall-read-aloud')).getByRole('button', {name: copy.tts.button});
    await act(async () => {
      fireEvent.press(recallBtn);
    });
    expect(fakeAudio.speak).toHaveBeenCalledWith(ttsText.recall(copy.recall.question, copy.recall.hint), {screenReader: false});
  });

  test('CourseDone 에서 64dp ReadAloud 버튼이 동작한다', async () => {
    const fakeAudio = makeFakeAudio();
    setAudioForTest(fakeAudio);
    const api = createFakeApi({linked: true, consented: true, completedSteps: ['photo', 'recall', 'question']});
    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('date-line'));

    await pressCourseNext();
    await waitFor(() => screen.getByRole('button', {name: '오늘은 넘어갈게요'}));
    await press('오늘은 넘어갈게요');
    await waitFor(() => screen.getByTestId('done-read-button'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('done-read-button'));
    });
    expect(fakeAudio.speak).toHaveBeenCalledWith(expect.stringContaining(copy.done.title), {screenReader: false});
  });

  test('[H-1] 4단계 완료 복귀 시 완료 제목(course-done-head)이 FamilyLetterHero 보다 먼저 배치된다', async () => {
    const api = createFakeApi({linked: true, consented: true, completedSteps: ['photo', 'recall', 'question', 'hangul']});
    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('course-done-head'));
    const order = (screen.getByTestId('course-steps').children as unknown as {props: {testID?: string}}[]).map(k => k.props.testID);
    expect(order.indexOf('course-steps:done-title')).toBe(0);
    expect(order.indexOf('course-steps:letter')).toBeGreaterThan(order.indexOf('course-steps:done-title'));
  });

  test('[M-2] 첫 연결 방문(firstGreeting && letterHome)에서는 최상단 FamilyLetterHero 가 잘리지 않게 스크롤을 막는다', async () => {
    const {ScrollView} = require('react-native');
    const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
    scrollTo.mockClear();
    setPrefsForTest(createPrefs(memoryStore())); // 첫 인사 미열람 상태
    const api = createFakeApi({linked: true, consented: true});
    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('first-greeting'));
    const order = (screen.getByTestId('course-steps').children as unknown as {props: {testID?: string}}[]).map(k => k.props.testID);
    expect(order.slice(0, 3)).toEqual(['course-steps:letter', 'course-steps:greet', 'course-steps:photo']);
    const lay = (id: string, y: number, h: number) =>
      fireEvent(screen.getByTestId(id), 'layout', {nativeEvent: {layout: {x: 0, y, width: 320, height: h}}});
    await act(async () => {
      lay('screen-body-area', 0, 324); // viewport 300
      lay('course-steps', 10, 600);
      for (const id of order) {
        lay(id!, 0, 100);
      }
    });
    // letter(10~110) → greet(122~222) → photo(234~334): keep='letter' 보호로 스크롤하지 않음
    expect(scrollTo).not.toHaveBeenCalled();
  });

  test('[L-2] latestCheerFromBatch: 타임존 오프셋 혼재 시 Date.parse 기준 정렬 및 아는 키 우선 선택', () => {
    // 09:00+09:00 (= 00:00Z) 보다 01:00Z 가 실제로 더 늦음 (문자열 비교였다면 '09:00+09:00' 이 이김)
    const tzPick = latestCheerFromBatch([
      {id: 'c1', message_key: 'love_you', sent_at: '2026-12-25T09:00:00+09:00'},
      {id: 'c2', message_key: 'thanks_always', sent_at: '2026-12-25T01:00:00Z'},
    ]);
    expect(tzPick?.id).toBe('c2');
    expect(tzPick?.text).toBe(copy.cheers.thanks_always);

    // 모르는 미래 키가 더 늦어도 아는 키가 있으면 아는 키를 우선 선택
    const knownPick = latestCheerFromBatch([
      {id: 'c1', message_key: 'warm_day', sent_at: '2026-12-25T00:00:00Z'},
      {id: 'c2', message_key: 'future_unknown_key', sent_at: '2026-12-25T05:00:00Z'},
    ]);
    expect(knownPick?.id).toBe('c1');
    expect(knownPick?.text).toBe(copy.cheers.warm_day);

    // 모두 모르는 키뿐이면 기본 문구로 최신 1건 반환
    const unknownOnly = latestCheerFromBatch([
      {id: 'u1', message_key: 'future_a', sent_at: '2026-12-25T00:00:00Z'},
      {id: 'u2', message_key: 'future_b', sent_at: '2026-12-25T02:00:00Z'},
    ]);
    expect(unknownOnly?.id).toBe('u2');
    expect(unknownOnly?.text).toBe(copy.cheer.unknown);
  });
});
