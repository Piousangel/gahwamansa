import React from 'react';
import {StyleSheet} from 'react-native';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {finishFlight} from '../src/app/splash';
import {createFakeApi} from '../src/features/fakeApi';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {ChildHome} from '../src/features/home/ChildHome';
import {resetSharedFamilySyncAdapterForTest} from '../src/lib/syncConfig';
import {resetFirstScreenMotion} from '../src/features/link/RoleSelect';
import {
  buildChildInviteShareMessage,
  formatInviteErrorGuide,
  formatSeniorInviteCode,
  INVITE_ERROR_KINDS,
  normalizeSeniorInviteCode,
  parseSeniorInviteInput,
} from '../src/features/link/inviteCodeFlow';
import {hybridColors} from '../src/theme/hybridTokens';
import * as clipboardMod from '../src/ui/clipboard';
import {press, typeCode} from '../testUtils/flow';

declare const __dirname: string;
const fs: {
  existsSync(p: string): boolean;
  readFileSync(p: string, e: 'utf8'): string;
  statSync(p: string): {isFile(): boolean};
} = require('fs');
const path: {
  dirname(p: string): string;
  join(...p: string[]): string;
  relative(a: string, b: string): string;
  resolve(...p: string[]): string;
} = require('path');

const SRC_ROOT = path.resolve(__dirname, '../src');

const FORBIDDEN_38_RE =
  /구독|치매|효도|감시|안부|평생|매일|못 ?했|아직|미완료|틀렸|치료|예방|진단|호전|이상 ?감지|자동 ?결제|무료 ?체험|테스트|수고했어요|응원해요|코드|프리뷰|파일럿|양장본|무신호|댓글 갈등/;

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function flatStyle(style: unknown): Record<string, unknown> {
  if (typeof style === 'function') {
    return (StyleSheet.flatten(style({pressed: false})) ?? {}) as Record<string, unknown>;
  }
  return (StyleSheet.flatten(style as never) ?? {}) as Record<string, unknown>;
}

function resolveLocal(fromFile: string, spec: string): string | null {
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return c;
    }
  }
  return null;
}

describe('Wave 5B-2 — 가화만사성 첫 60초 가족 초대·연결 전환 & 에러 복구', () => {
  beforeEach(() => {
    resetFirstScreenMotion();
    finishFlight();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('[W5-01] 시니어 6자리 입력 정규화: 공백·하이픈·전각·카톡문구·허용 초대 URL 추출 및 3+3 그룹핑(123 · 456)', () => {
    expect(normalizeSeniorInviteCode('123456')).toBe('123456');
    expect(normalizeSeniorInviteCode('123 456')).toBe('123456');
    expect(normalizeSeniorInviteCode('123-456')).toBe('123456');
    expect(normalizeSeniorInviteCode('123 · 456')).toBe('123456');
    expect(normalizeSeniorInviteCode('１２３４５６')).toBe('123456');
    expect(normalizeSeniorInviteCode('１２３－４５６')).toBe('123456');
    expect(normalizeSeniorInviteCode('１２３　４５６')).toBe('123456');
    expect(normalizeSeniorInviteCode('엄마 초대번호 123456 이에요')).toBe('123456');
    expect(normalizeSeniorInviteCode('엄마 초대번호 123-456 이에요')).toBe('123456');
    expect(normalizeSeniorInviteCode('https://gahwamansa.com/c#123456')).toBe('123456');
    expect(normalizeSeniorInviteCode('https://www.gahwamansa.com/c#123456')).toBe('123456');
    expect(normalizeSeniorInviteCode('https://gahwamansa.com/c#c=482915&t=mom&g=morning')).toBe('482915');
    expect(
      normalizeSeniorInviteCode('엄마 여기 눌러 주세요 https://gahwamansa.com/c#654321 번호는 654-321'),
    ).toBe('654321');
    expect(
      normalizeSeniorInviteCode('전화는 010-1234-5678로 주시고 초대번호 482-915 입력해 주세요'),
    ).toBe('482915');

    expect(formatSeniorInviteCode('123456')).toBe('123 · 456');
    expect(formatSeniorInviteCode('１２３４５６')).toBe('123 · 456');
    expect(formatSeniorInviteCode('1234')).toBe('123 · 4');
    expect(formatSeniorInviteCode('123')).toBe('123');
  });

  test('[W5-02 / C-01 / M-01] 오추출·스푸핑 URL·주민번호/계좌·다중번호·XSS Fail-Closed 전면 차단', () => {
    // 전화번호·국제번호·특수번호·장문 숫자 차단
    expect(normalizeSeniorInviteCode('010-1234-5678')).toBeNull();
    expect(normalizeSeniorInviteCode('010 1234 5678')).toBeNull();
    expect(normalizeSeniorInviteCode('01012345678')).toBeNull();
    expect(normalizeSeniorInviteCode('+82 10-1234-5678')).toBeNull();
    expect(normalizeSeniorInviteCode('070-1234-5678')).toBeNull();
    expect(normalizeSeniorInviteCode('0505-1234-5678')).toBeNull();
    expect(normalizeSeniorInviteCode('080-123-4567')).toBeNull();
    expect(normalizeSeniorInviteCode('02-1234-5678')).toBeNull();
    expect(normalizeSeniorInviteCode('1234567890')).toBeNull();
    expect(normalizeSeniorInviteCode('1234567')).toBeNull();
    expect(normalizeSeniorInviteCode('12345')).toBeNull();
    expect(normalizeSeniorInviteCode('엄마 전화 010-1234-5678 이에요')).toBeNull();

    // [M-01] 공백 결합 주민등록번호·계좌번호·다중 6자리 모호 입력 오추출 차단
    expect(normalizeSeniorInviteCode('주민번호 900101 - 1234567 입니다')).toBeNull();
    expect(normalizeSeniorInviteCode('계좌 110 - 123456 - 78901')).toBeNull();
    expect(normalizeSeniorInviteCode('인증번호 111111 말고 초대번호 222222')).toBeNull();

    // [C-01] 스푸핑 도메인 URL 및 비-HTTPS URL 원천 차단(Step 3 본문 폴백 재추출 포함 차단)
    expect(normalizeSeniorInviteCode('https://evil.com/c#123456')).toBeNull();
    expect(normalizeSeniorInviteCode('https://gahwamansa.com.evil.com/c#123456')).toBeNull();
    expect(normalizeSeniorInviteCode('엄마 여기 눌러요 https://evil.com/c#123456')).toBeNull();
    expect(normalizeSeniorInviteCode('엄마 링크 https://evil.com/phish 번호 123456')).toBeNull();
    expect(normalizeSeniorInviteCode('http://gahwamansa.com/c#123456')).toBeNull();

    // XSS · 널바이트 · 비정상 타입 Fail-Closed
    expect(normalizeSeniorInviteCode('<script>alert(123456)</script>')).toBeNull();
    expect(normalizeSeniorInviteCode('<img src=x onerror=123456>')).toBeNull();
    expect(normalizeSeniorInviteCode(['javascript', ':alert(123456)'].join(''))).toBeNull();
    expect(normalizeSeniorInviteCode('123456\0')).toBeNull();
    expect(normalizeSeniorInviteCode('')).toBeNull();
    expect(normalizeSeniorInviteCode(null)).toBeNull();
    expect(normalizeSeniorInviteCode(undefined)).toBeNull();

    expect(parseSeniorInviteInput('12345')).toEqual({ok: false, code: null, error: 'invalid_length'});
    expect(parseSeniorInviteInput('010-1234-5678')).toEqual({ok: false, code: null, error: 'invalid_code'});
    expect(parseSeniorInviteInput('https://evil.com/c#123456')).toEqual({ok: false, code: null, error: 'invalid_code'});
    expect(parseSeniorInviteInput('<script>123456</script>')).toEqual({ok: false, code: null, error: 'invalid_code'});
    expect(parseSeniorInviteInput('엄마 초대번호 123-456 이에요')).toEqual({
      ok: true,
      code: '123456',
      formatted: '123 · 456',
    });
  });

  test('[W5-03 / H-03] 6대 에러 상태 친절 복구 안내 및 미지 키 안전 폴백(절대 undefined 금지)', () => {
    expect(INVITE_ERROR_KINDS).toEqual([
      'invalid_length',
      'invalid_code',
      'expired_code',
      'already_linked',
      'network_offline',
      'rate_limited',
    ]);

    const seenActions = new Set<string>();
    for (const kind of INVITE_ERROR_KINDS) {
      const guide = formatInviteErrorGuide(kind);
      expect(guide.kind).toBe(kind);
      expect(guide.title.length).toBeGreaterThanOrEqual(6);
      expect(guide.body.length).toBeGreaterThanOrEqual(10);
      expect(guide.primaryAction.label.length).toBeGreaterThanOrEqual(4);
      expect(guide.secondaryAction.label.length).toBeGreaterThanOrEqual(4);

      const combined = `${guide.title} ${guide.body} ${guide.primaryAction.label} ${guide.secondaryAction.label}`;
      expect(combined).not.toMatch(/[A-Za-z]/);
      expect(combined).not.toContain('!');
      expect(combined).not.toMatch(FORBIDDEN_38_RE);
      expect(combined).not.toMatch(/400|401|403|404|429|500|503|RPC|HTTP|ERR/i);

      seenActions.add(guide.primaryAction.label);
      seenActions.add(guide.secondaryAction.label);
    }

    expect(seenActions.has('번호 다시 입력하기')).toBe(true);
    expect(seenActions.has('자녀에게 새 번호 부탁하기')).toBe(true);
    expect(seenActions.has('어르신 액자로 돌아가기')).toBe(true);
    expect(seenActions.has('가족 액자 열기')).toBe(true);

    // [H-03] 미지 에러 키·프로토타입 키 입력 시 invalid_code 안전 폴백
    expect(formatInviteErrorGuide('unknown_kind' as never)).toEqual(formatInviteErrorGuide('invalid_code'));
    expect(formatInviteErrorGuide('toString' as never)).toEqual(formatInviteErrorGuide('invalid_code'));
    expect(formatInviteErrorGuide(undefined as never)).toEqual(formatInviteErrorGuide('invalid_code'));
  });

  test('[W5-04 / C-01 / M-02 / L-02] 자녀 공유 문구 포매터 보안(호스트 화이트리스트·expiryLabel PII/금지어 차단·greetingKey 연동) 및 대기 화면 1탭 복사·재발급', async () => {
    const msg = buildChildInviteShareMessage({
      code: '123456',
      parentTitle: '엄마',
      expiryLabel: '12월 31일 오후 3시',
    });
    expect(msg).toContain('123-456');
    expect(msg).toContain('https://gahwamansa.com/c#123456');
    expect(msg).toContain('12월 31일 오후 3시까지 쓸 수 있어요.');
    expect(msg).not.toContain('!');
    expect(msg).not.toMatch(FORBIDDEN_38_RE);

    // [C-01] 피싱 linkHost 주입 시 무조건 gahwamansa.com 폴백, 스푸핑 URL code 입력 즉시 차단
    const phishingHostMsg = buildChildInviteShareMessage({
      code: '123456',
      parentTitle: '엄마',
      linkHost: 'evil.com',
    });
    expect(phishingHostMsg).toContain('https://gahwamansa.com/c#123456');
    expect(phishingHostMsg).not.toContain('evil.com');
    expect(
      buildChildInviteShareMessage({
        code: 'https://evil.com/c#123456',
        parentTitle: '엄마',
      }),
    ).toBe('');

    // [M-02] expiryLabel 금지어("구독 결제 전") 및 PII("김영희 01012345678") 100% 차단
    const bannedExpiry = buildChildInviteShareMessage({
      code: '123456',
      parentTitle: '엄마',
      expiryLabel: '구독 결제 전',
    });
    expect(bannedExpiry).not.toContain('구독');
    expect(bannedExpiry).not.toContain('결제');

    const piiExpiry = buildChildInviteShareMessage({
      code: '123456',
      parentTitle: '엄마',
      expiryLabel: '김영희 01012345678',
    });
    expect(piiExpiry).not.toContain('김영희');
    expect(piiExpiry).not.toContain('010');

    // PII 방어: 허용되지 않은 자유 호칭 입력은 안전한 '부모님'으로 폴백
    const piiAttempt = buildChildInviteShareMessage({
      code: '482915',
      parentTitle: '김영희 010-9999-8888',
    });
    expect(piiAttempt).toContain('482-915');
    expect(piiAttempt).toContain('https://gahwamansa.com/c#482915');
    expect(piiAttempt).not.toContain('김영희');
    expect(piiAttempt).not.toContain('010');

    // [L-02] greetingKey 전달 시 인사말 인용 + 해시 파라미터(#c=...&t=...&g=...) 공유 시트와 100% 일치
    const withGreeting = buildChildInviteShareMessage({
      code: '123456',
      parentTitle: '엄마',
      greetingKey: 'miss_you',
    });
    expect(withGreeting).toContain('“엄마, 보고 싶어서 준비했어요”');
    expect(withGreeting).toContain('https://gahwamansa.com/c#c=123456&t=mom&g=miss_you');
    expect(withGreeting).not.toContain('!');
    expect(withGreeting).not.toMatch(FORBIDDEN_38_RE);

    // 비정상 입력 Fail-Closed
    expect(buildChildInviteShareMessage({code: '010-1234-5678'})).toBe('');
    expect(buildChildInviteShareMessage({code: '<script>123456</script>'})).toBe('');

    // ChildWaitScreen: 선택한 greetingKey 반영해 1탭 초대 문구 복사
    const copySpy = jest.spyOn(clipboardMod, 'copyText').mockReturnValue(true);
    const waitApi = createFakeApi({who: 'child', childFamily: true, parentTitle: '엄마'});
    const waitView = render(<AppRoot api={waitApi} restore />);
    await waitFor(() => waitView.getByTestId('wait-copy-message'));
    fireEvent.press(waitView.getByText('엄마, 보고 싶어서 준비했어요'));
    fireEvent.press(waitView.getByTestId('wait-copy-message'));
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy.mock.calls[0][0]).toContain('123-456');
    expect(copySpy.mock.calls[0][0]).toContain('https://gahwamansa.com/c#c=123456&t=mom&g=miss_you');
    expect(waitView.getByTestId('wait-message-copied')).toBeTruthy();
    waitView.unmount();

    // ChildWaitScreen: 만료 시 1탭 재발급 유도
    const expiredApi = createFakeApi({who: 'child', childFamily: true, childCodeExpired: true});
    const issueSpy = jest.spyOn(expiredApi, 'issueInviteCode');
    const expView = render(<AppRoot api={expiredApi} restore />);
    await waitFor(() => expView.getByTestId('wait-expired-reissue'));
    await act(async () => {
      fireEvent.press(expView.getByTestId('wait-expired-reissue'));
    });
    await waitFor(() => expView.getByTestId('wait-code'));
    expect(issueSpy).toHaveBeenCalledTimes(1);
    expView.unmount();
  });

  test('[H-02] ChildHome 하드코딩 가짜 번호(482915) 제거 · copyText 실패 가드 · 2.5초 복원 · ChildStack 실배선', async () => {
    resetSharedFamilySyncAdapterForTest(null);
    jest.useFakeTimers();
    try {
      // 1) inviteCode 미전달 시 가짜 데모 번호 482915 절대 복사 금지 (초대 4/8 시트 → 번호 만들기)
      const copySpy = jest.spyOn(clipboardMod, 'copyText').mockReturnValue(true);
      const onInvite = jest.fn();
      const noCodeHome = render(<ChildHome onInviteFamily={onInvite} />);
      fireEvent.press(noCodeHome.getByTestId('child-home-invite-btn'));
      fireEvent.press(noCodeHome.getByTestId('child-invite-sheet-issue-btn'));
      expect(copySpy).not.toHaveBeenCalled();
      expect(onInvite).toHaveBeenCalledTimes(1);
      expect(noCodeHome.queryByText('초대 링크 복사됨')).toBeNull();
      noCodeHome.unmount();

      // 2) copyText가 false 반환 시 복사됨 배지 띄우지 않음
      copySpy.mockReturnValue(false);
      const failCopyHome = render(<ChildHome inviteCode="654321" parentTitle="아빠" />);
      fireEvent.press(failCopyHome.getByTestId('child-home-invite-btn'));
      fireEvent.press(failCopyHome.getByTestId('child-invite-sheet-copy-btn'));
      expect(copySpy).toHaveBeenCalledTimes(1);
      expect(failCopyHome.queryByText('초대 링크 복사됨')).toBeNull();
      failCopyHome.unmount();

      // 3) copyText 성공 시 실제 번호·실제 호칭 복사 + 2.5초 후 원래 라벨 복원
      copySpy.mockClear();
      copySpy.mockReturnValue(true);
      const okHome = render(<ChildHome inviteCode="654321" parentTitle="아빠" />);
      fireEvent.press(okHome.getByTestId('child-home-invite-btn'));
      fireEvent.press(okHome.getByTestId('child-invite-sheet-copy-btn'));
      expect(copySpy).toHaveBeenCalledTimes(1);
      expect(copySpy.mock.calls[0][0]).toContain('654-321');
      expect(copySpy.mock.calls[0][0]).toContain('아빠,');
      expect(copySpy.mock.calls[0][0]).not.toContain('482-915');
      expect(okHome.getAllByText('초대 링크 복사됨').length).toBeGreaterThanOrEqual(1);

      act(() => {
        jest.advanceTimersByTime(2500);
      });
      expect(okHome.getByText('초대 4/8')).toBeTruthy();
      okHome.unmount();
    } finally {
      jest.useRealTimers();
    }

    // 4) ChildStack SendTab 실배선: 서버 getChildState 실제 코드(123456)·실제 호칭(할머니) 복사 (가짜 482-915 금지)
    const copySpy2 = jest.spyOn(clipboardMod, 'copyText').mockReturnValue(true);
    copySpy2.mockClear();
    const childApi = createFakeApi({who: 'child', childFamily: true, parentTitle: '할머니'});
    const tabsView = render(<AppRoot api={childApi} role="child" />);
    await waitFor(() => tabsView.getByTestId('child-home-invite-btn'));
    // getChildState 비동기 적재 대기
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    fireEvent.press(tabsView.getByTestId('child-home-invite-btn'));
    fireEvent.press(tabsView.getByTestId('child-invite-sheet-copy-btn'));
    expect(copySpy2).toHaveBeenCalledTimes(1);
    expect(copySpy2.mock.calls[0][0]).toContain('123-456');
    expect(copySpy2.mock.calls[0][0]).toContain('할머니,');
    expect(copySpy2.mock.calls[0][0]).not.toContain('482-915');
    tabsView.unmount();

    // 5) ChildStack SendTab 만료/미발급 상태: 가짜 번호 복사 없이 실제 issueInviteCode 호출 + Code 화면 이동
    copySpy2.mockClear();
    const expiredChildApi = createFakeApi({
      who: 'child',
      childFamily: true,
      childCodeExpired: true,
      parentTitle: '아빠',
    });
    const issueSpy = jest.spyOn(expiredChildApi, 'issueInviteCode');
    const expTabsView = render(<AppRoot api={expiredChildApi} role="child" />);
    await waitFor(() => expTabsView.getByTestId('child-home-invite-btn'));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.press(expTabsView.getByTestId('child-home-invite-btn'));
    });
    await act(async () => {
      fireEvent.press(expTabsView.getByTestId('child-invite-sheet-issue-btn'));
    });
    await waitFor(() => expect(issueSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expTabsView.getByTestId('code-show'));
    expect(copySpy2).not.toHaveBeenCalled();
    expTabsView.unmount();
  });

  test('[W5-05 / H-01 / M-04] [먼저 펼쳐보기]→1탭 브리지(20pt+·58dp·flexShrink·AAA) & 이미 연결된 부모 restore 시 브리지 0% 노출', async () => {
    // 1) 단독 컴포넌트 더보기 시트 브리지 토큰·접근성·M-04 flexShrink 정밀 검증
    const onOpenConnect = jest.fn();
    const standalone = render(<ParentLivingFrameScreen isLinked={false} onOpenConnect={onOpenConnect} />);
    fireEvent.press(standalone.getByTestId('living-frame-more-btn'));
    const bridge = standalone.getByTestId('living-frame-connect-bridge');
    const bridgeStyle = flatStyle(bridge.props.style);
    expect(bridgeStyle.gap).toBeGreaterThanOrEqual(12);

    const bridgeGuide = standalone.getByTestId('living-frame-connect-guide');
    expect(flatStyle(bridgeGuide.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(bridgeGuide.props.allowFontScaling).not.toBe(false);
    expect(bridgeGuide.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);

    const connectBtn = standalone.getByTestId('living-frame-connect-btn');
    const connectBtnStyle = flatStyle(connectBtn.props.style);
    expect(connectBtnStyle.minHeight).toBeGreaterThanOrEqual(56);
    expect(connectBtnStyle.minWidth).toBeGreaterThanOrEqual(48);

    const connectBtnText = standalone.getByText('가족 번호로 연결하기');
    const connectTextStyle = flatStyle(connectBtnText.props.style);
    expect(connectTextStyle.fontSize).toBeGreaterThanOrEqual(20);
    expect(connectTextStyle.flexShrink).toBe(1);
    expect(connectTextStyle.textAlign).toBe('center');
    expect(connectBtnText.props.allowFontScaling).not.toBe(false);
    expect(connectBtnText.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);

    // WCAG AAA >= 7.0:1
    expect(contrastRatio(hybridColors.cottonHanji, hybridColors.espresso)).toBeGreaterThanOrEqual(7.0);
    expect(contrastRatio(hybridColors.espressoMetaSoft, hybridColors.pressedPaper)).toBeGreaterThanOrEqual(7.0);

    fireEvent.press(connectBtn);
    expect(onOpenConnect).toHaveBeenCalledTimes(1);
    standalone.unmount();

    // 이미 연결된 어르신에게는 더보기 시트에서도 미연결 브리지를 숨긴다
    const linkedView = render(<ParentLivingFrameScreen isLinked={true} onOpenConnect={onOpenConnect} />);
    fireEvent.press(linkedView.getByTestId('living-frame-more-btn'));
    expect(linkedView.queryByTestId('living-frame-connect-bridge')).toBeNull();
    linkedView.unmount();

    // 2) [H-01] 실연결 부모 재실행(restore=true, who='parent', linked=true) 시 브리지 0% 노출 및 startToday 동기화
    const restoredApi = createFakeApi({who: 'parent', linked: true});
    const startTodaySpy = jest.spyOn(restoredApi, 'startToday');
    const restoredView = render(<AppRoot api={restoredApi} restore />);
    await waitFor(() => restoredView.getByTestId('parent-living-frame'));
    await waitFor(() => expect(startTodaySpy).toHaveBeenCalledTimes(1));
    fireEvent.press(restoredView.getByTestId('living-frame-more-btn'));
    expect(restoredView.queryByTestId('living-frame-connect-bridge')).toBeNull();
    restoredView.unmount();

    // 3) E2E 네비게이션: RoleSelect [어르신 화면 열기] → ParentLivingFrame → 더보기 → [가족 번호로 연결하기] → ConnectScreen
    render(<AppRoot api={createFakeApi()} />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('onboarding-start-parent'));
    });
    expect(screen.getByTestId('parent-living-frame')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('living-frame-more-btn'));
    });
    expect(screen.getByTestId('living-frame-connect-bridge')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('living-frame-connect-btn'));
    });
    await waitFor(() => screen.getByText('가족에게 받은 번호를 써 주세요'));
  });

  test('[W5-06 / H-03 / M-03] ConnectScreen 붙여넣기 정규화·stale 초기화·6대 에러 액션 동적 배선(expired / already_linked / rate_limited)', async () => {
    render(<AppRoot api={createFakeApi()} role="parent" />);

    // 붙여넣기 토글 → 카톡 문구 붙여넣기 → 123 · 456 정규화 표시 & 확인 화면 진입
    fireEvent.press(screen.getByTestId('connect-paste-toggle'));
    const pasteInput = screen.getByTestId('connect-paste-input');
    expect(flatStyle(pasteInput.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(flatStyle(pasteInput.props.style).minHeight).toBeGreaterThanOrEqual(56);
    expect(pasteInput.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);

    // 010 번호 붙여넣기 → 오추출 차단 + 친절 오류 안내
    fireEvent.changeText(pasteInput, '엄마 전화 010-1234-5678 이에요');
    const pasteErr = screen.getByTestId('connect-paste-error');
    expect(flatStyle(pasteErr.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(pasteErr.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);
    expect(String(pasteErr.props.children)).not.toContain('!');
    expect(String(pasteErr.props.children)).not.toMatch(FORBIDDEN_38_RE);

    // [M-03] 키패드 직접 입력 시 stale 붙여넣기 오류 즉시 초기화
    fireEvent.press(screen.getByLabelText('숫자 1'));
    expect(screen.queryByTestId('connect-paste-error')).toBeNull();
    expect(screen.getByTestId('connect-paste-input').props.value).toBe('');
    fireEvent.press(screen.getByLabelText('모두 지움'));

    // 카톡 메시지 붙여넣기 → 123456 추출 + 123 · 456 표시 → 확인 화면 전환
    fireEvent.changeText(screen.getByTestId('connect-paste-input'), '엄마 초대번호 １２３-４５６ 이에요');
    expect(screen.getByText(/123 · 456/)).toBeTruthy();
    await waitFor(() => screen.getByRole('button', {name: '이 번호로 연결하기'}));
    await press('다른 번호 쓰기');

    // [M-03] 확인 화면에서 '다른 번호 쓰기' 복귀 후 stale pasteFormatted/pasteRaw 완전 초기화
    expect(screen.queryByText(/확인된 번호 · 123 · 456/)).toBeNull();
    expect(screen.getByTestId('connect-paste-input').props.value).toBe('');

    // [H-03] 1) 만료 코드(111111) → 동적 액션("자녀에게 새 번호 부탁하기" / "먼저 펼쳐보기로 돌아가기")
    await typeCode('111111');
    await waitFor(() => screen.getByTestId('connect-recovery-guide'));
    const recoveryTitle = screen.getByTestId('connect-recovery-title');
    expect(flatStyle(recoveryTitle.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(recoveryTitle.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);
    const requestNewBtn = screen.getByTestId('connect-recovery-request-new');
    expect(flatStyle(requestNewBtn.props.style).minHeight).toBeGreaterThanOrEqual(56);
    expect(screen.getByText('자녀에게 새 번호 부탁하기')).toBeTruthy();
    expect(screen.getByTestId('connect-recovery-preview')).toBeTruthy();
    await press('다른 번호 쓰기');

    // [H-03] 2) rate_limited(222222) → 동적 액션("번호 다시 입력하기" + "먼저 펼쳐보기로 돌아가기", 새 번호 부탁하기 비노출)
    await typeCode('222222');
    await waitFor(() => screen.getByTestId('connect-recovery-guide'));
    expect(screen.queryByTestId('connect-recovery-request-new')).toBeNull();
    const retryRecoveryBtn = screen.getByTestId('connect-recovery-retry');
    expect(screen.getByText('번호 다시 입력하기')).toBeTruthy();
    await act(async () => {
      fireEvent.press(retryRecoveryBtn);
    });
    await waitFor(() => screen.getByLabelText('연결 번호 6자리 쓰는 칸'));

    // [H-03] 3) already_linked(444444) → 동적 액션("가족 액자 열기", 새 번호 부탁하기 비노출) → 1탭 거실 액자 직행
    await typeCode('444444');
    await waitFor(() => screen.getByTestId('connect-recovery-guide'));
    expect(screen.queryByTestId('connect-recovery-request-new')).toBeNull();
    const openFrameBtn = screen.getByTestId('connect-recovery-open-frame');
    expect(screen.getByText('가족 액자 열기')).toBeTruthy();
    expect(flatStyle(openFrameBtn.props.style).minHeight).toBeGreaterThanOrEqual(56);
    await act(async () => {
      fireEvent.press(openFrameBtn);
    });
    await waitFor(() => screen.getByTestId('parent-living-frame'));
  });

  test('[W5-07 / L-01] ParentStack BFS 격리 불변량 및 신규 코드 금지어·allowFontScaling={false}·numberOfLines={1}·control-regex 0건', () => {
    const entry = path.join(SRC_ROOT, 'app/ParentStack.tsx');
    const visited = new Set<string>();
    const queue = [entry];
    const violations: string[] = [];
    const FORBIDDEN_MOD = /(?:ChildStack|ChildHome|ChildWaitScreen|ChildCodeScreen|ChildDigitalPassSheet|ChildPrintStoreScreen|PaidSheet|IAP|PortOne|Billing|Purchase)/i;
    const SPEC_RE = /(?:^|[;\n])\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|\brequire\(\s*['"]([^'"]+)['"]\s*\)/g;

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) {
        continue;
      }
      visited.add(current);
      const rel = path.relative(SRC_ROOT, current);
      if (FORBIDDEN_MOD.test(rel)) {
        violations.push(`module:${rel}`);
      }
      const raw = fs.readFileSync(current, 'utf8');
      for (const m of raw.matchAll(SPEC_RE)) {
        const spec = m[1] ?? m[2];
        if (!spec) {
          continue;
        }
        if (FORBIDDEN_MOD.test(spec)) {
          violations.push(`${rel}->${spec}`);
        }
        if (spec.startsWith('.')) {
          const target = resolveLocal(current, spec);
          if (target && !visited.has(target)) {
            queue.push(target);
          }
        }
      }
    }
    expect(violations).toEqual([]);

    const touched = [
      'shared/inviteCodeFlow.ts',
      'features/link/inviteCodeFlow.ts',
      'features/frame/ParentLivingFrameScreen.tsx',
      'features/link/ConnectScreen.tsx',
    ];
    for (const rel of touched) {
      const src = fs.readFileSync(path.join(SRC_ROOT, rel), 'utf8');
      expect(src).not.toMatch(/allowFontScaling=\{false\}/);
      expect(src).not.toMatch(/numberOfLines=\{1\}/);
      expect(src).not.toContain('\\u0000');
    }
  });

  test('[W5-08 / L-1] 스킴 생략 비허용 도메인 URL Fail-Closed 차단 및 공식 도메인(gahwamansa.com / www.gahwamansa.com) 정상 허용', () => {
    // 비허용 스킴 생략 URL·단축 URL·스푸핑·프로토콜 상대 URL·자격증명 위장 URL 전면 Fail-Closed
    expect(normalizeSeniorInviteCode('evil.com/c#123456')).toBeNull();
    expect(normalizeSeniorInviteCode('www.evil.com/c#123456')).toBeNull();
    expect(normalizeSeniorInviteCode('bit.ly/123456')).toBeNull();
    expect(normalizeSeniorInviteCode('gahwamansa.com.evil.com/c#123456')).toBeNull();
    expect(normalizeSeniorInviteCode('sub.gahwamansa.com/c#123456')).toBeNull();
    expect(normalizeSeniorInviteCode('엄마 여기 눌러요 evil.com/c#123456')).toBeNull();
    expect(normalizeSeniorInviteCode('엄마 링크 bit.ly/123456 번호 123456')).toBeNull();
    expect(normalizeSeniorInviteCode('엄마 여기 www.evil.com 번호 123456')).toBeNull();
    expect(normalizeSeniorInviteCode('//evil.com/c#123456')).toBeNull();
    expect(normalizeSeniorInviteCode('gahwamansa.com@evil.com/c#123456')).toBeNull();
    expect(normalizeSeniorInviteCode('gahwamansa.com/other#123456')).toBeNull();
    expect(parseSeniorInviteInput('evil.com/c#123456')).toEqual({
      ok: false,
      code: null,
      error: 'invalid_code',
    });
    expect(
      buildChildInviteShareMessage({
        code: 'evil.com/c#123456',
        parentTitle: '엄마',
      }),
    ).toBe('');

    // 공식 도메인 스킴 생략 초대 URL 정상 허용
    expect(normalizeSeniorInviteCode('gahwamansa.com/c#123456')).toBe('123456');
    expect(normalizeSeniorInviteCode('www.gahwamansa.com/c#123456')).toBe('123456');
    expect(normalizeSeniorInviteCode('gahwamansa.com/c#c=482915&t=mom&g=morning')).toBe('482915');
    expect(normalizeSeniorInviteCode('www.gahwamansa.com/c#c=482915&t=mom&g=morning')).toBe('482915');
    expect(normalizeSeniorInviteCode('엄마 여기 눌러 주세요 gahwamansa.com/c#654321')).toBe('654321');
    expect(
      normalizeSeniorInviteCode('엄마 여기 눌러 주세요 www.gahwamansa.com/c#654321 번호는 654-321'),
    ).toBe('654321');
    expect(parseSeniorInviteInput('gahwamansa.com/c#123456')).toEqual({
      ok: true,
      code: '123456',
      formatted: '123 · 456',
    });
  });

  test('[W5-09 / L-2] ChildStack SendTab 초대 번호 발급 핸들러 issuingRef 더블탭 래치: 초고속 연타 시 issueInviteCode 중복 호출 0건', async () => {
    const expiredChildApi = createFakeApi({
      who: 'child',
      childFamily: true,
      childCodeExpired: true,
      parentTitle: '엄마',
    });

    let resolveIssue!: (code: string) => void;
    const issueSpy = jest.spyOn(expiredChildApi, 'issueInviteCode').mockImplementation(
      () =>
        new Promise<string>(resolve => {
          resolveIssue = resolve;
        }),
    );

    const view = render(<AppRoot api={expiredChildApi} role="child" />);
    await waitFor(() => view.getByTestId('child-home-invite-btn'));
    // 초기 마운트 getChildState 비동기 적재 대기
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const inviteBtn = view.getByTestId('child-home-invite-btn');
    // 초고속 3연타: 시트 오픈 후 발급 버튼 초고속 연타 시 중복 issueInviteCode 호출 차단 검증
    await act(async () => {
      fireEvent.press(inviteBtn);
    });
    const issueBtn = view.getByTestId('child-invite-sheet-issue-btn');
    await act(async () => {
      fireEvent.press(issueBtn);
      fireEvent.press(issueBtn);
      fireEvent.press(issueBtn);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(issueSpy).toHaveBeenCalledTimes(1);

    // 발급 완료 후 Code 화면 정상 전환
    await act(async () => {
      resolveIssue('778899');
      await Promise.resolve();
      await Promise.resolve();
    });
    await waitFor(() => view.getByTestId('code-show'));
    expect(issueSpy).toHaveBeenCalledTimes(1);
    view.unmount();
  });
});
