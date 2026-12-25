// B안 Phase B2 회귀 테스트:
// - 닫힌 6종 초대 인사말 프리셋 · 해시 URL 빌더/파서(#c=123456&t=mom&g=morning, #123456 하위 호환) · 알 수 없는 키/XSS 방어
// - inviteCode.ts 링크·Install Referrer·저장소·애널리틱스 PII 0 검증
// - ChildCodeScreen / ChildWaitScreen 1탭 인사말 선택 → 공유 문구/링크 반영 · R-04 자녀 굵기 상한(<=3) · 48dp+ 터치 · 200% wrap · '복사하기' 유지
// - ConnectScreen 프리필 편지 카드 + 64dp '크게 듣기'(ScreenReader 켜짐 시 자동 숨김) + '연결하고 오늘 편지 열기' + 200%/320dp 대응
// - CourseDone 연결+동의 시 가족 앨범 카드 + 64dp ReadAloud 연동 vs 미연결/미동의 시 비노출
import React from 'react';
import {AccessibilityInfo, Linking, Share, StyleSheet} from 'react-native';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {
  buildInviteHash,
  buildInviteShareMessage,
  buildInviteUrl,
  DEFAULT_INVITE_GREETING,
  formatInviteGreeting,
  INVITE_GREETING_ITEMS,
  INVITE_GREETING_KEYS,
  INVITE_GREETINGS,
  INVITE_TITLE_KEYS,
  isInviteGreetingKey,
  isInviteTitleKey,
  parseInviteHash,
  titleKeyFromLabel,
  titleLabelFromKey,
} from '../src/shared/inviteGreeting';
import {
  applyInvite,
  EMPTY_INVITE_STORE,
  familyCodeBanner,
  inviteAnalyticsEvent,
  inviteFromInstallReferrer,
  inviteFromInviteLink,
  parseInviteStore,
  serializeInviteStore,
} from '../src/lib/linkSources/inviteCode';
import {__resetInviteSourcesForTests} from '../src/lib/linkSources/native';
import * as envMod from '../src/lib/env';
import {setAudioForTest, type Audio} from '../src/audio';
import * as engines from '../src/audio/engines';
import {copy} from '../src/copy/copy';
import {ttsText} from '../src/shared/ReadAloud';
import {createPrefs, setPrefsForTest} from '../src/lib/prefs';
import {memoryStore} from '../src/lib/kvStore';
import {press, pressCourseNext} from '../testUtils/flow';
import {renderChildScreen} from '../testUtils/childScreen';
import {renderParentScreen} from '../testUtils/parentScreen';
import {boldRoleCount} from '../testUtils/designRules';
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
  __resetInviteSourcesForTests({appLinkHost: 'example.test'});
  const p = createPrefs(memoryStore());
  await p.markFirstGreetingSeen();
  setPrefsForTest(p);
  jest.spyOn(engines, 'getMediaVolume').mockResolvedValue(0.8);
});

afterEach(() => {
  setPrefsForTest(null);
  setAudioForTest(null);
  readerMock.mockImplementation(() => Promise.resolve(false));
  jest.restoreAllMocks();
});

const withInitialLink = (url: string | null) => {
  jest.spyOn(Linking, 'getInitialURL').mockResolvedValue(url);
  jest.spyOn(Linking, 'addEventListener').mockImplementation((() => ({remove: jest.fn()})) as never);
};

describe('inviteGreeting: 닫힌 6종 프리셋 · 해시 빌더/파서 · 하위호환 · XSS/오입력 방어', () => {
  test('닫힌 6종 프리셋만 존재하고 금지어·의료·죄책감 단어가 0건이다', () => {
    expect(INVITE_GREETING_KEYS).toHaveLength(6);
    expect(INVITE_GREETING_ITEMS).toHaveLength(6);
    expect(isInviteGreetingKey(DEFAULT_INVITE_GREETING)).toBe(true);
    const banned = /치매|치료|예방|진단|호전|감시|효도|불효|후회|안부|안심|어르신|아직|못 ?했|틀렸|미완료|\d+일째/;
    for (const key of INVITE_GREETING_KEYS) {
      expect(INVITE_GREETINGS[key]).toBeTruthy();
      expect(INVITE_GREETINGS[key]).not.toMatch(banned);
    }
    expect(isInviteGreetingKey('__proto__')).toBe(false);
    expect(isInviteGreetingKey('constructor')).toBe(false);
    expect(isInviteTitleKey('constructor')).toBe(false);
    expect(titleKeyFromLabel('constructor')).toBeNull();
    expect(titleKeyFromLabel('엄마')).toBe('mom');
  });

  test('해시 빌더·파서: 신규(#c=123456&t=mom&g=morning)와 기존(#123456) 모두 정확히 처리한다', () => {
    expect(buildInviteHash('123456')).toBe('#123456');
    expect(buildInviteHash('123456', {titleKey: 'mom', greetingKey: 'morning'})).toBe('#c=123456&t=mom&g=morning');
    expect(buildInviteUrl('https://example.test/c/', '123456', {titleKey: 'mom', greetingKey: 'morning'})).toBe(
      'https://example.test/c#c=123456&t=mom&g=morning',
    );
    expect(buildInviteUrl('http://example.test/c', '123456', {greetingKey: 'morning'})).toBeNull();

    expect(parseInviteHash('#123456')).toEqual({code: '123456', titleKey: null, greetingKey: null});
    expect(parseInviteHash('#123%20456')).toEqual({code: '123456', titleKey: null, greetingKey: null});
    expect(parseInviteHash('#c=123456&t=mom&g=morning')).toEqual({
      code: '123456',
      titleKey: 'mom',
      greetingKey: 'morning',
    });
    expect(parseInviteHash('#c=654-321&g=love_you')).toEqual({
      code: '654321',
      titleKey: null,
      greetingKey: 'love_you',
    });
    // [H-1] 메신저/웹뷰/인텐트에서 퍼센트 인코딩된 해시(#c%3D123456%26t%3Dmom%26g%3Dmorning)도 정상 파싱한다
    expect(parseInviteHash('#c%3D123456%26t%3Dmom%26g%3Dmorning')).toEqual({
      code: '123456',
      titleKey: 'mom',
      greetingKey: 'morning',
    });
    expect(parseInviteHash('#c%3D123456%26t%3D%3Cscript%3E%26g%3D__proto__')).toEqual({
      code: '123456',
      titleKey: null,
      greetingKey: null,
    });
  });

  test('알 수 없는 키·프로토타입 키·XSS 페이로드·과도한 길이는 안전 무시하거나 차단한다', () => {
    expect(parseInviteHash('#c=123456&t=<script>alert(1)</script>&g=unknown&extra=1')).toEqual({
      code: '123456',
      titleKey: null,
      greetingKey: null,
    });
    expect(parseInviteHash('#c=123456&t=__proto__&g=constructor')).toEqual({
      code: '123456',
      titleKey: null,
      greetingKey: null,
    });
    expect(parseInviteHash('#<img src=x onerror=alert(1)>')).toBeNull();
    expect(parseInviteHash('#c=12345&g=morning')).toBeNull();
    expect(parseInviteHash(`#c=123456&x=${'a'.repeat(300)}`)).toBeNull();
  });

  test('공유 문구 빌더는 선택한 인사말을 첫 줄 인용으로 담고 기존 번호 단독 줄·안심 줄을 유지한다', () => {
    const msg = buildInviteShareMessage({
      share: copy.code.share,
      safe: copy.safe.money,
      code: '482915',
      expiry: '12월 31일 오후 3시',
      link: 'https://example.test/c#c=482915&t=mom&g=miss_you',
      greetingKey: 'miss_you',
      titleLabel: '엄마',
    });
    const lines = msg.split('\n');
    expect(lines[0]).toBe('“엄마, 보고 싶어서 만들었어요”');
    expect(lines).toContain('https://example.test/c#c=482915&t=mom&g=miss_you');
    expect(lines).toContain('482 915');
    expect(lines[lines.length - 1]).toContain(copy.safe.money);
  });
});

describe('inviteCode.ts: 링크·Install Referrer greetingKey 파싱 및 애널리틱스 PII 0', () => {
  const now = 2_000_000_000;

  test('inviteFromInviteLink / inviteFromInstallReferrer 가 닫힌 t·g 를 추출하고 알 수 없는 값은 무시한다', () => {
    expect(inviteFromInviteLink('https://example.test/c#c=123456&t=mom&g=morning', 'example.test')).toEqual({
      code: '123456',
      titleKey: 'mom',
      greetingKey: 'morning',
    });
    // [H-1] 퍼센트 인코딩된 해시 링크도 정상 추출한다
    expect(inviteFromInviteLink('https://example.test/c#c%3D123456%26t%3Dmom%26g%3Dmorning', 'example.test')).toEqual({
      code: '123456',
      titleKey: 'mom',
      greetingKey: 'morning',
    });
    expect(inviteFromInviteLink('https://example.test/c#123456', 'example.test')).toEqual({
      code: '123456',
      titleKey: null,
      greetingKey: null,
    });
    expect(inviteFromInviteLink('https://evil.test/c#c=123456&t=mom&g=morning', 'example.test')).toBeNull();
    expect(inviteFromInstallReferrer('code=123456&t=dad&g=thanks', now - 10, now)).toEqual({
      code: '123456',
      titleKey: 'dad',
      greetingKey: 'thanks',
    });
    expect(inviteFromInstallReferrer('code=123456&t=evil&g=<svg>', now - 10, now)).toEqual({
      code: '123456',
      titleKey: null,
      greetingKey: null,
    });
  });

  test('저장·복원 시 greetingKey/titleKey 가 유지되고, 분석 이벤트는 source 만 보낸다(PII 0)', () => {
    const store = applyInvite(
      EMPTY_INVITE_STORE,
      {code: '123456', source: 'app_link', greetingKey: 'together', titleKey: 'mom'},
      {nowSec: now},
    );
    const restored = parseInviteStore(serializeInviteStore(store), now + 10);
    expect(familyCodeBanner(restored, now + 10)).toEqual({
      visible: true,
      code: '123456',
      source: 'app_link',
      greetingKey: 'together',
      titleKey: 'mom',
    });

    const ev = inviteAnalyticsEvent({code: '123456', source: 'app_link', greetingKey: 'together', titleKey: 'mom'});
    expect(ev).toEqual({name: 'code_prefilled', params: {source: 'app_link'}});
    expect(JSON.stringify(ev)).not.toMatch(/123456|together|mom/);
  });
});

describe('자녀 초대 플로우(ChildWaitScreen · ChildCodeScreen): 1탭 인사 선택 · 공유 · R-04 · 48dp+ · 200%', () => {
  test('ChildWaitScreen: 기본 인사말로 즉시 공유 가능, 1탭 변경 후 카톡 공유 링크·문구에 반영되며 복사하기·R-04<=3 유지', async () => {
    jest
      .spyOn(envMod, 'appShareLink')
      .mockImplementation((code, opts) => buildInviteUrl('https://example.test/c', code, opts));
    const share = jest.spyOn(Share, 'share').mockResolvedValue({action: 'sharedAction'} as never);
    render(<AppRoot api={createFakeApi({who: 'child', childFamily: true, parentTitle: '엄마'})} restore />);
    await waitFor(() => screen.getByTestId('wait-greeting-picker'));

    // 기본값 선택됨 + R-04 자녀 굵기 상한(<= 3) + '복사하기' 유지
    expect(screen.getByRole('radio', {name: '엄마, 매일 아침 인사 나눌게요', checked: true})).toBeTruthy();
    expect(screen.getByRole('button', {name: '복사하기'})).toBeTruthy();
    expect(boldRoleCount(screen.root)).toBeLessThanOrEqual(3);

    // 48dp+ 터치 확인 (child Choice minHeight = 56dp)
    const choiceEl = screen.getByTestId('wait-greeting-picker-choice-miss_you');
    const styleFn = choiceEl.props.style;
    const flat = StyleSheet.flatten(typeof styleFn === 'function' ? styleFn({pressed: false}) : styleFn);
    expect(flat.minHeight).toBeGreaterThanOrEqual(48);

    // 1탭으로 다른 인사말 선택 → 공유 문구/해시 URL 반영
    fireEvent.press(choiceEl);
    expect(screen.getByRole('radio', {name: '엄마, 보고 싶어서 만들었어요', checked: true})).toBeTruthy();
    await press('번호 보내기');
    expect(share).toHaveBeenCalledTimes(1);
    const sharedMessage = (share.mock.calls[0][0] as {message: string}).message;
    expect(sharedMessage).toContain('“엄마, 보고 싶어서 만들었어요”');
    expect(sharedMessage).toContain('https://example.test/c#c=123456&t=mom&g=miss_you');
    expect(sharedMessage).toContain('\n123 456\n');
  });

  test('ChildCodeScreen(재연결 번호): 1탭 인사말 선택 후 공유 문구에 반영되고 200%에서 줄바꿈·R-04<=3 유지', async () => {
    mockWin = {width: 320, height: 640, scale: 3, fontScale: 2};
    jest
      .spyOn(envMod, 'appShareLink')
      .mockImplementation((code, opts) => buildInviteUrl('https://example.test/c', code, opts));
    const share = jest.spyOn(Share, 'share').mockResolvedValue({action: 'sharedAction'} as never);
    await renderChildScreen({api: createFakeApi({consented: true, parentTitle: '엄마'})});
    await press(/새 폰 연결 번호/);
    await waitFor(() => screen.getByTestId('code-greeting-picker'));

    // 새로 추가한 인사말 선택 카드는 굵기(700) 역할을 0개 추가해 R-04 위반 증가 0
    expect(boldRoleCount(screen.getByTestId('code-greeting-picker'))).toBe(0);
    const choiceEl = screen.getByTestId('code-greeting-picker-choice-thanks');
    fireEvent.press(choiceEl);
    await press('번호 보내기');
    expect(share).toHaveBeenCalledTimes(1);
    const sharedMessage = (share.mock.calls[0][0] as {message: string}).message;
    expect(sharedMessage).toContain('“엄마, 늘 고마워요, 자주 소식 전할게요”');
    expect(sharedMessage).toContain('#c=123456&t=mom&g=thanks');
  });
});

describe('부모 3초 감동 진입(ConnectScreen): 프리필 편지 카드 · 64dp 크게 듣기 · ScreenReader · 200%/320dp', () => {
  test('#c=123456&t=mom&g=morning 프리필 시 편지 카드 + 64dp 크게 듣기 + "연결하고 편지 열기" CTA 가 노출된다', async () => {
    const fakeAudio = makeFakeAudio();
    setAudioForTest(fakeAudio);
    withInitialLink('https://example.test/c#c=123456&t=mom&g=morning');
    const api = createFakeApi({parentTitle: '엄마', childFamily: true});
    const log = jest.spyOn(api, 'logEvent');
    render(<AppRoot api={api} />);

    await waitFor(() => screen.getByText('가족이 보낸 번호가 있어요'));
    await press(/부모님 휴대폰이에요/);
    await waitFor(() => screen.getByTestId('confirm-greeting-card'));

    expect(screen.getByTestId('confirm-greeting-title')).toHaveTextContent(copy.connect_confirm.greeting_title);
    expect(screen.getByTestId('confirm-greeting-body')).toHaveTextContent(
      `“${formatInviteGreeting('morning', 'mom')}”`,
    );

    const listenBtn = screen.getByTestId('confirm-greeting-listen');
    const btnStyle = StyleSheet.flatten(
      typeof listenBtn.props.style === 'function' ? listenBtn.props.style({pressed: false}) : listenBtn.props.style,
    );
    expect(btnStyle.minHeight).toBeGreaterThanOrEqual(64);
    await act(async () => {
      fireEvent.press(listenBtn);
    });
    expect(fakeAudio.speak).toHaveBeenCalledWith(ttsText.invite('엄마, 매일 아침 인사 나눌게요'), {
      screenReader: false,
    });

    // 애널리틱스에 번호·호칭·인사 키 미전송 확인
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/123456|morning|엄마/);

    // 행동유도형 주 CTA 로 동의 화면 진입
    await press(copy.connect_confirm.yes_letter);
    await waitFor(() => screen.getByText('고르신 답을 가족과 나눠요'));
  });

  test('ScreenReader 켜짐 시 프리필 편지 카드의 크게 듣기 버튼이 자동 숨김된다', async () => {
    readerMock.mockImplementation(() => Promise.resolve(true));
    withInitialLink('https://example.test/c#c=123456&t=mom&g=love_you');
    render(<AppRoot api={createFakeApi({parentTitle: '엄마', childFamily: true})} />);

    await waitFor(() => screen.getByText('가족이 보낸 번호가 있어요'));
    await press(/부모님 휴대폰이에요/);
    await waitFor(() => screen.getByTestId('confirm-greeting-card'));
    expect(screen.queryByTestId('confirm-greeting-listen')).toBeNull();
  });

  test('200% · 320dp 에서도 편지 카드가 장식 아이콘을 숨기고 접힘 항목으로 안전하게 표시된다', async () => {
    mockWin = {width: 320, height: 640, scale: 3, fontScale: 2};
    withInitialLink('https://example.test/c#c=123456&t=mom&g=together');
    render(<AppRoot api={createFakeApi({parentTitle: '엄마', childFamily: true})} />);

    await waitFor(() => screen.getByText('가족이 보낸 번호가 있어요'));
    await press(/부모님 휴대폰이에요/);
    await waitFor(() => screen.getByTestId('confirm-greeting-card'));
    expect(screen.queryByTestId('confirm-greeting-icon')).toBeNull();
    expect(screen.getByTestId('confirm-item-greeting')).toBeTruthy();
    expect(within(screen.getByTestId('screen-dock')).getByRole('button', {name: copy.connect_confirm.yes_letter})).toBeTruthy();
  });
});

describe('CourseDone 완료 가족 앨범 카드: 연결+동의 시 노출 + ReadAloud 연동 vs 미연결/미동의 시 비노출', () => {
  test('연결+동의된 어르신 완료 화면: 가족 앨범 카드 노출 + ReadAloud 문장에 포함 + 200%/320dp 대응 + 알겠어요 유지', async () => {
    mockWin = {width: 320, height: 640, scale: 3, fontScale: 2};
    const fakeAudio = makeFakeAudio();
    setAudioForTest(fakeAudio);
    const api = createFakeApi({linked: true, consented: true, completedSteps: ['photo', 'recall', 'question']});
    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('date-line'));

    await pressCourseNext();
    await waitFor(() => screen.getByRole('button', {name: '오늘은 넘어갈게요'}));
    await press('오늘은 넘어갈게요');

    await waitFor(() => screen.getByTestId('done-family-card'));
    expect(screen.getByTestId('done-family-title')).toHaveTextContent(copy.done.family_card_title);
    expect(screen.getByTestId('done-family-body')).toHaveTextContent(copy.done.family_card);
    // 200%/320dp 에서는 장식 아이콘 숨김
    expect(screen.queryByTestId('done-family-icon')).toBeNull();
    // Dock 은 기존 '알겠어요' 1개 유지
    expect(within(screen.getByTestId('screen-dock')).getAllByRole('button').map(b => b.props.accessibilityLabel)).toEqual([
      copy.done.button,
    ]);

    // 64dp ReadAloud 연동 확인
    const readBtn = screen.getByTestId('done-read-button');
    const btnStyle = StyleSheet.flatten(
      typeof readBtn.props.style === 'function' ? readBtn.props.style({pressed: false}) : readBtn.props.style,
    );
    expect(btnStyle.minHeight).toBeGreaterThanOrEqual(64);
    await act(async () => {
      fireEvent.press(readBtn);
    });
    expect(fakeAudio.speak).toHaveBeenCalledWith(expect.stringContaining(copy.done.family_card), {
      screenReader: false,
    });
  });

  test('미연결 어르신 완료 화면: 가족 앨범 카드가 노출되지 않고 ReadAloud 에도 포함되지 않는다', async () => {
    const fakeAudio = makeFakeAudio();
    setAudioForTest(fakeAudio);
    const api = createFakeApi({linked: false, consented: false, completedSteps: ['photo', 'recall', 'question', 'hangul']});
    await renderParentScreen({route: 'CourseDone', api, ready: 'p7-title'});
    await waitFor(() => screen.getByTestId('done-read-button'));
    expect(screen.queryByTestId('done-family-card')).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByTestId('done-read-button'));
    });
    expect(fakeAudio.speak).not.toHaveBeenCalledWith(expect.stringContaining(copy.done.family_card), expect.anything());
  });

  test('연결됐지만 답 보여 주기 미동의 어르신 완료 화면: 가족 앨범 카드가 노출되지 않는다', async () => {
    const api = createFakeApi({linked: true, consented: false, completedSteps: ['photo', 'recall', 'question']});
    render(<AppRoot api={api} role="parent" restore />);
    await waitFor(() => screen.getByTestId('date-line'));

    await pressCourseNext();
    await waitFor(() => screen.getByRole('button', {name: '오늘은 넘어갈게요'}));
    await press('오늘은 넘어갈게요');

    await waitFor(() => screen.getByTestId('p7-title'));
    expect(screen.queryByTestId('done-family-card')).toBeNull();
  });
});

describe('[H-1 · L-1] 닫힌 6종 인사·7종 호칭 4중 정의 교차 동기화 및 InviteIntent.kt 인코딩 규칙', () => {
  const fs = require('fs') as {readFileSync(p: string, e: 'utf8'): string};
  const path = require('path') as {join(...p: string[]): string};
  const repoRoot = path.join(__dirname, '../..');

  function parseJsObjectLiteral(src: string, varName: string): Record<string, string> {
    const m = new RegExp(`var\\s+${varName}\\s*=\\s*(\\{[\\s\\S]*?\\});`).exec(src);
    expect(m).not.toBeNull();
    // eslint-disable-next-line no-new-func
    return new Function(`return (${m![1]});`)() as Record<string, string>;
  }

  function parseKotlinSetOf(src: string, name: string): string[] {
    const m = new RegExp(`${name}\\s*=\\s*setOf\\(([^)]+)\\)`).exec(src);
    expect(m).not.toBeNull();
    return [...m![1].matchAll(/"([^"]+)"/g)].map(x => x[1]);
  }

  test('inviteGreeting.ts · site/c/platform.js · site/c/index.html · InviteIntent.kt 의 6종 인사·7종 호칭이 1:1 일치한다', () => {
    const appTitles = Object.fromEntries(INVITE_TITLE_KEYS.map(k => [k, titleLabelFromKey(k)]));
    const platform = require('../../site/c/platform.js') as {
      INVITE_GREETINGS: Record<string, string>;
      INVITE_TITLES: Record<string, string>;
    };
    const siteHtml = fs.readFileSync(path.join(repoRoot, 'site/c/index.html'), 'utf8');
    const fallbackGreetings = parseJsObjectLiteral(siteHtml, 'FALLBACK_GREETINGS');
    const fallbackTitles = parseJsObjectLiteral(siteHtml, 'FALLBACK_TITLES');
    const kotlinSrc = fs.readFileSync(
      path.join(repoRoot, 'app/android/app/src/main/java/com/bumojasik/app/invite/InviteIntent.kt'),
      'utf8',
    );
    const ktTitles = parseKotlinSetOf(kotlinSrc, 'TITLE_KEYS');
    const ktGreetings = parseKotlinSetOf(kotlinSrc, 'GREETING_KEYS');

    // 문구 + 키 1:1 일치 (TS ↔ platform.js ↔ index.html 폴백)
    expect(platform.INVITE_GREETINGS).toEqual(INVITE_GREETINGS);
    expect(fallbackGreetings).toEqual(INVITE_GREETINGS);
    expect(platform.INVITE_TITLES).toEqual(appTitles);
    expect(fallbackTitles).toEqual(appTitles);

    // 키 집합 1:1 일치 (TS ↔ InviteIntent.kt)
    expect(ktGreetings).toEqual([...INVITE_GREETING_KEYS]);
    expect(ktTitles).toEqual([...INVITE_TITLE_KEYS]);

    // [H-1] InviteIntent.kt 는 '='·'&' 이중 인코딩을 막기 위해 encodedFragment 를 사용한다
    expect(kotlinSrc).toMatch(/\.encodedFragment\(fragment\)/);
    expect(kotlinSrc).not.toMatch(/\.fragment\(fragment\)/);
  });
});
