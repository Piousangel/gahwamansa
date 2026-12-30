import React from 'react';
import {StyleSheet} from 'react-native';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {finishFlight} from '../src/app/splash';
import {createFakeApi} from '../src/features/fakeApi';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {ChildHome} from '../src/features/home/ChildHome';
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
  return 0.2126 * r + 0.7152 * g + 0.7152 * 0 + 0.0722 * b;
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

  test('[W5-01] 시니어 6자리 입력 정규화: 공백·하이픈·전각·카톡문구·초대 URL 추출 및 3+3 그룹핑(123 · 456)', () => {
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

  test('[W5-02] 오추출·XSS Fail-Closed 방어: 010 전화번호(10~11자리), 7자리 이상, 6자리 미만, XSS/스크립트 전면 차단', () => {
    expect(normalizeSeniorInviteCode('010-1234-5678')).toBeNull();
    expect(normalizeSeniorInviteCode('010 1234 5678')).toBeNull();
    expect(normalizeSeniorInviteCode('01012345678')).toBeNull();
    expect(normalizeSeniorInviteCode('02-1234-5678')).toBeNull();
    expect(normalizeSeniorInviteCode('1234567890')).toBeNull();
    expect(normalizeSeniorInviteCode('1234567')).toBeNull();
    expect(normalizeSeniorInviteCode('12345')).toBeNull();
    expect(normalizeSeniorInviteCode('엄마 전화 010-1234-5678 이에요')).toBeNull();
    expect(normalizeSeniorInviteCode('<script>alert(123456)</script>')).toBeNull();
    expect(normalizeSeniorInviteCode('<img src=x onerror=123456>')).toBeNull();
    expect(normalizeSeniorInviteCode(['javascript', ':alert(123456)'].join(''))).toBeNull();
    expect(normalizeSeniorInviteCode('http://gahwamansa.com/c#123456')).toBeNull();
    expect(normalizeSeniorInviteCode('')).toBeNull();
    expect(normalizeSeniorInviteCode(null)).toBeNull();
    expect(normalizeSeniorInviteCode(undefined)).toBeNull();

    expect(parseSeniorInviteInput('12345')).toEqual({ok: false, code: null, error: 'invalid_length'});
    expect(parseSeniorInviteInput('010-1234-5678')).toEqual({ok: false, code: null, error: 'invalid_code'});
    expect(parseSeniorInviteInput('<script>123456</script>')).toEqual({ok: false, code: null, error: 'invalid_code'});
    expect(parseSeniorInviteInput('엄마 초대번호 123-456 이에요')).toEqual({
      ok: true,
      code: '123456',
      formatted: '123 · 456',
    });
  });

  test('[W5-03] 6대 에러 상태 친절 복구 안내: 기술코드·영문·죄책감·금지어·감탄부호 0건 및 1탭 복구 액션 제공', () => {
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
    expect(seenActions.has('먼저 펼쳐보기로 돌아가기')).toBe(true);
  });

  test('[W5-04] 자녀 첫 60초 초대 공유 문구 포매터: 123-456 + 1탭 링크 + 부모님 안내 1줄 (금지어·!·PII 0건) 및 UI 1탭 복사·만료 재발급', async () => {
    const msg = buildChildInviteShareMessage({
      code: '123456',
      parentTitle: '엄마',
    });
    expect(msg).toContain('123-456');
    expect(msg).toContain('https://gahwamansa.com/c#123456');
    expect(msg).not.toContain('!');
    expect(msg).not.toMatch(FORBIDDEN_38_RE);

    // PII 방어: 허용되지 않은 자유 입력(이름·전화번호 등)은 안전한 '부모님' 호칭으로 폴백
    const piiAttempt = buildChildInviteShareMessage({
      code: '482915',
      parentTitle: '김영희 010-9999-8888',
    });
    expect(piiAttempt).toContain('482-915');
    expect(piiAttempt).toContain('https://gahwamansa.com/c#482915');
    expect(piiAttempt).not.toContain('김영희');
    expect(piiAttempt).not.toContain('010');

    // 비정상 입력 Fail-Closed
    expect(buildChildInviteShareMessage({code: '010-1234-5678'})).toBe('');
    expect(buildChildInviteShareMessage({code: '<script>123456</script>'})).toBe('');

    // ChildHome 1탭 초대 복사 연동
    const copySpy = jest.spyOn(clipboardMod, 'copyText').mockReturnValue(true);
    const childHome = render(<ChildHome />);
    fireEvent.press(childHome.getByTestId('child-home-invite-btn'));
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy.mock.calls[0][0]).toContain('https://gahwamansa.com/c#');
    expect(childHome.getByText('초대 링크 복사됨')).toBeTruthy();
    childHome.unmount();

    // ChildWaitScreen: 초대 문구 1탭 복사 피드백
    const waitApi = createFakeApi({who: 'child', childFamily: true});
    const waitView = render(<AppRoot api={waitApi} restore />);
    await waitFor(() => waitView.getByTestId('wait-copy-message'));
    fireEvent.press(waitView.getByTestId('wait-copy-message'));
    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(copySpy.mock.calls[1][0]).toContain('123-456');
    expect(copySpy.mock.calls[1][0]).toContain('https://gahwamansa.com/c#123456');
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

  test('[W5-05] 부모님 [먼저 펼쳐보기] → 1탭 실연결 브리지: 20pt+, 56dp+, gap>=12dp, 200% 스케일, WCAG AAA, 실제 ConnectScreen 전환', async () => {
    // 1) 단독 컴포넌트 토큰·접근성 정밀 검증
    const onOpenConnect = jest.fn();
    const standalone = render(<ParentLivingFrameScreen isLinked={false} onOpenConnect={onOpenConnect} />);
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
    expect(flatStyle(connectBtnText.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(connectBtnText.props.allowFontScaling).not.toBe(false);
    expect(connectBtnText.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);

    // WCAG AAA >= 7.0:1 (에스프레소 캡슐 + 눌린 종이 브리지 표면)
    expect(contrastRatio(hybridColors.cottonHanji, hybridColors.espresso)).toBeGreaterThanOrEqual(7.0);
    expect(contrastRatio(hybridColors.espressoMetaSoft, hybridColors.pressedPaper)).toBeGreaterThanOrEqual(7.0);

    fireEvent.press(connectBtn);
    expect(onOpenConnect).toHaveBeenCalledTimes(1);
    standalone.unmount();

    // 이미 연결된 어르신에게는 미연결 브리지를 숨긴다
    const linkedView = render(<ParentLivingFrameScreen isLinked={true} onOpenConnect={onOpenConnect} />);
    expect(linkedView.queryByTestId('living-frame-connect-bridge')).toBeNull();
    linkedView.unmount();

    // 2) E2E 네비게이션: RoleSelect [먼저 펼쳐보기] → ParentLivingFrame → 1탭 [가족 번호로 연결하기] → ConnectScreen
    render(<AppRoot api={createFakeApi()} />);
    await act(async () => {
      fireEvent.press(screen.getByTestId('onboarding-explore-btn'));
    });
    expect(screen.getByTestId('parent-living-frame')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('living-frame-connect-btn'));
    });
    await waitFor(() => screen.getByText('가족에게 받은 번호를 써 주세요'));
  });

  test('[W5-06] ConnectScreen 붙여넣기 자동 정규화(123 · 456) 및 만료/오프라인 친절 복구 UI (20pt+, 56dp+, 200%, AAA)', async () => {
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

    // 카톡 메시지 붙여넣기 → 123456 추출 + 123 · 456 표시 → 확인 화면 전환
    fireEvent.changeText(pasteInput, '엄마 초대번호 １２３-４５６ 이에요');
    expect(screen.getByText(/123 · 456/)).toBeTruthy();
    await waitFor(() => screen.getByRole('button', {name: '이 번호로 연결하기'}));
    await press('다른 번호 쓰기');

    // 만료 코드(111111) 입력 → 6대 에러 친절 복구 카드 + 1탭 복구 액션("자녀에게 새 번호 부탁하기" / "먼저 펼쳐보기로 돌아가기")
    await typeCode('111111');
    await waitFor(() => screen.getByTestId('connect-recovery-guide'));
    const recoveryTitle = screen.getByTestId('connect-recovery-title');
    expect(flatStyle(recoveryTitle.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(recoveryTitle.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);

    const requestNewBtn = screen.getByTestId('connect-recovery-request-new');
    expect(flatStyle(requestNewBtn.props.style).minHeight).toBeGreaterThanOrEqual(56);
    expect(screen.getByText('자녀에게 새 번호 부탁하기')).toBeTruthy();

    const previewBtn = screen.getByTestId('connect-recovery-preview');
    expect(flatStyle(previewBtn.props.style).minHeight).toBeGreaterThanOrEqual(56);
    expect(screen.getByText('먼저 펼쳐보기로 돌아가기')).toBeTruthy();

    // 1탭으로 먼저 펼쳐보기(LivingFrame) 복귀
    await act(async () => {
      fireEvent.press(previewBtn);
    });
    await waitFor(() => screen.getByTestId('parent-living-frame'));
  });

  test('[W5-07] ParentStack BFS 격리 불변량 및 신규 코드 금지어·allowFontScaling={false}·numberOfLines={1} 0건', () => {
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
      'features/link/inviteCodeFlow.ts',
      'features/frame/ParentLivingFrameScreen.tsx',
      'features/link/ConnectScreen.tsx',
    ];
    for (const rel of touched) {
      const src = fs.readFileSync(path.join(SRC_ROOT, rel), 'utf8');
      expect(src).not.toMatch(/allowFontScaling=\{false\}/);
      expect(src).not.toMatch(/numberOfLines=\{1\}/);
    }
  });
});
