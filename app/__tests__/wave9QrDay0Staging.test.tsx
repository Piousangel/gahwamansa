import React from 'react';
import {AccessibilityInfo, Animated, StyleSheet} from 'react-native';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {finishFlight} from '../src/app/splash';
import {resetFirstScreenMotion} from '../src/features/link/RoleSelect';
import {
  SENIOR_MOTION_SAFETY,
  computeElderCalmArrivalSpec,
  type ElderCalmArrivalStage,
} from '../src/shared/tactileStaging';
import {ElderCalmArrivalCue} from '../src/ui/tactile/ElderCalmArrivalCue';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {resetSharedFamilySyncAdapterForTest} from '../src/lib/syncConfig';
import {createFakeApi} from '../src/features/fakeApi';
import {SUNDAY_FORBIDDEN_WORDS_38, auditSundayStoryCopy} from '../src/shared/sundayStoryPolicy';
import {hybridColors} from '../src/theme/hybridTokens';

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

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  return [
    parseInt(c.slice(0, 2), 16),
    parseInt(c.slice(2, 4), 16),
    parseInt(c.slice(4, 6), 16),
  ];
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

function compositeHex(fgHex: string, bgHex: string, alpha: number): string {
  const fg = hexToRgb(fgHex);
  const bg = hexToRgb(bgHex);
  const mixed = fg.map((v, i) => Math.round(v * alpha + bg[i] * (1 - alpha)));
  return `#${mixed.map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

function flatStyle(style: unknown): Record<string, unknown> {
  if (typeof style === 'function') {
    return (StyleSheet.flatten(style({pressed: false})) ?? {}) as Record<string, unknown>;
  }
  return (StyleSheet.flatten(style as never) ?? {}) as Record<string, unknown>;
}

describe('Wave 9B-2 — 어르신 첫 10초 편안한 연결 연출(computeElderCalmArrivalSpec · 실배선 · 방화벽) TDD', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('[W9-01] 순수 엔진 computeElderCalmArrivalSpec: 4단계 스펙 · >=2200ms 호흡 · 0-CLS · reduceMotion 폴백 · 20pt+/48dp+ · 금지어 0건', () => {
    const stages: readonly ElderCalmArrivalStage[] = ['entry', 'confirming', 'connecting', 'arrived'];
    for (const stage of stages) {
      const full = computeElderCalmArrivalSpec(stage, false);
      expect(full.stage).toBe(stage);
      expect(full.reduceMotion).toBe(false);
      expect(full.preservesLayoutGeometry).toBe(true);
      expect(full.firstTenSecDurationMs).toBe(10000);
      expect(full.breathPeriodMs).toBeGreaterThanOrEqual(SENIOR_MOTION_SAFETY.minBreathPeriodMs);
      expect(full.breathPeriodMs).toBeLessThanOrEqual(SENIOR_MOTION_SAFETY.maxBreathPeriodMs);
      expect(full.maxFrequencyHz).toBeLessThan(0.5);
      expect(full.typography.minFontSizePt).toBeGreaterThanOrEqual(20);
      expect(full.typography.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2.0);
      expect(full.typography.minButtonHeightDp).toBeGreaterThanOrEqual(48);
      expect(full.typography.minGapDp).toBeGreaterThanOrEqual(12);
      expect(full.settleArc.anticipationMs + full.settleArc.glideMs + full.settleArc.settleMs).toBe(
        full.settleArc.totalDurationMs,
      );
      expect(auditSundayStoryCopy(`${full.headline} ${full.guidance} ${full.accessibilityLabel}`).hits).toEqual([]);

      const reduced = computeElderCalmArrivalSpec(stage, true);
      expect(reduced.reduceMotion).toBe(true);
      expect(reduced.settleArc.anticipationMs).toBe(0);
      expect(reduced.settleArc.glideMs).toBe(SENIOR_MOTION_SAFETY.reduceMotionFadeMs);
      expect(reduced.settleArc.settleMs).toBe(0);
    }

    // 적대적 입력 방어
    const fallback = computeElderCalmArrivalSpec('unknown' as never, false);
    expect(fallback.stage).toBe('entry');
  });

  test('[W9-02] ElderCalmArrivalCue UI: 20pt+/2.0x · 48dp+ 버튼 · >=12dp 간격 · reduceMotion 첫 프레임 플래시 0 · 언마운트 누수 0', async () => {
    let resolveReduce!: (val: boolean) => void;
    const pending = new Promise<boolean>(r => {
      resolveReduce = r;
    });
    const removeSpy = jest.fn();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(pending);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({remove: removeSpy} as never);
    const loopSpy = jest.spyOn(Animated, 'loop');
    const delaySpy = jest.spyOn(Animated, 'delay');

    const onAck = jest.fn();
    const view = render(
      <ElderCalmArrivalCue
        testID="test-elder-arrival"
        stage="connecting"
        onAcknowledge={onAck}
      />,
    );

    // OS 동작 줄이기 판정 전 첫 프레임 애니메이션 시작 0회
    expect(loopSpy).not.toHaveBeenCalled();
    expect(delaySpy).not.toHaveBeenCalled();

    const guidanceNode = view.getByTestId('test-elder-arrival-guidance');
    expect(flatStyle(guidanceNode.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(guidanceNode.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2.0);

    const ackBtn = view.getByTestId('test-elder-arrival-ack');
    expect(flatStyle(ackBtn.props.style).minHeight).toBeGreaterThanOrEqual(48);
    fireEvent.press(ackBtn);
    expect(onAck).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveReduce(true);
      await pending;
    });
    expect(loopSpy).not.toHaveBeenCalled();

    view.unmount();
    expect(removeSpy).toHaveBeenCalled();
  });

  test('[W9-03] ConnectScreen & ParentLivingFrameScreen 실배선: 첫 10초 호흡·단계 안착 연출 및 기존 핏/단독 링 정합', async () => {
    resetFirstScreenMotion();
    finishFlight();
    jest.useFakeTimers();
    try {
      const api = createFakeApi({parentTitle: '엄마', childFamily: true});
      const app = render(<AppRoot api={api} role="parent" />);

      // 1) 번호 입력 화면: connect-first opacity 미변형 + 0단계 단일화면 폴드 보존(하단 대형 카드 미부착)
      expect(StyleSheet.flatten(app.getByTestId('connect-first').props.style).opacity).toBeUndefined();
      expect(app.queryByTestId('connect-entry-calm-arrival')).toBeNull();

      // 2) 6자리 입력 -> ConfirmView 한지 펼침 + 편안한 연결 큐
      for (const d of '123456') {
        fireEvent.press(app.getByLabelText(`숫자 ${d}`));
      }
      await act(async () => {
        jest.advanceTimersByTime(310);
      });
      await waitFor(() => expect(app.getByTestId('connect-confirm-calm-arrival')).toBeTruthy());
      expect(app.getByTestId('confirm-hanji-spread')).toBeTruthy();
      app.unmount();
    } finally {
      jest.useRealTimers();
    }

    // 3) ParentLivingFrameScreen: 한지 펼침 + v3 1st-fold 주 CTA 단일화(하단 적층 도착 카드 0건) + 재생 중 중복 링 0건
    resetSharedFamilySyncAdapterForTest(null);
    const living = render(<ParentLivingFrameScreen />);
    expect(living.getByTestId('living-frame-hanji-spread')).toBeTruthy();
    expect(living.queryByTestId('living-frame-calm-arrival')).toBeNull();

    await act(async () => {
      fireEvent.press(living.getByTestId('living-frame-listen-btn'));
    });
    expect(living.getByTestId('living-frame-playing')).toBeTruthy();
    expect(living.getByTestId('living-frame-listen-btn').props.accessibilityLabel).toContain(
      '목소리 멈추기',
    );
    expect(living.queryByTestId('living-frame-calm-arrival')).toBeNull();
    living.unmount();
  });

  test('[W9-04] ParentStack BFS 무상업 방화벽 0건 · 38종 금지어 0건 · WCAG AAA/SC 1.4.11 알파 합성 명암비 검증', () => {
    const commercialRe =
      /Supporter|Paywall|PaidSheet|Pricing|Billing|Subscription|Checkout|ChildPrintStore|StoreScreen|family_subscription/i;
    const resolveLocal = (fromFile: string, spec: string): string | null => {
      if (!spec.startsWith('.')) {
        return null;
      }
      const base = path.resolve(path.dirname(fromFile), spec);
      for (const cand of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) {
        if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
          return cand;
        }
      }
      return null;
    };

    const visited = new Set<string>();
    const queue = [path.join(SRC_ROOT, 'app/ParentStack.tsx')];
    const violations: string[] = [];

    while (queue.length > 0) {
      const file = queue.shift()!;
      if (visited.has(file)) {
        continue;
      }
      visited.add(file);
      const src = fs.readFileSync(file, 'utf8');
      const rel = path.relative(SRC_ROOT, file);
      if (commercialRe.test(rel)) {
        violations.push(rel);
      }
      for (const m of src.matchAll(/(?:import|export)\s+(?:type\s+)?[\s\S]*?from\s+['"]([^'"]+)['"]/g)) {
        const next = resolveLocal(file, m[1]);
        if (next && !visited.has(next)) {
          queue.push(next);
        }
      }
    }
    expect(violations).toEqual([]);

    // 신규/수정 파일 금지어 38종 + 구독/매월/양장본/프리뷰/! 0건
    for (const rel of ['shared/tactileStaging.ts', 'ui/tactile/ElderCalmArrivalCue.tsx']) {
      const src = fs.readFileSync(path.join(SRC_ROOT, rel), 'utf8');
      const audit = auditSundayStoryCopy(src.replace(/!==|!=/g, ' '));
      expect({rel, hits: audit.hits.filter(h => h !== '!')}).toEqual({rel, hits: []});
      expect(SUNDAY_FORBIDDEN_WORDS_38.filter(w => src.includes(w))).toEqual([]);
      expect(/[가-힣][^'"`\n<>]*!/.test(src)).toBe(false);
    }

    // WCAG AAA >= 7.0:1 텍스트 & SC 1.4.11 >= 3.0:1 비텍스트 알파 합성
    const spec = computeElderCalmArrivalSpec('connecting', false);
    expect(contrastRatio(spec.colors.title, spec.colors.surface)).toBeGreaterThanOrEqual(7.0);
    expect(contrastRatio(spec.colors.body, spec.colors.surface)).toBeGreaterThanOrEqual(7.0);
    const effRing = compositeHex('#8C4718', hybridColors.pressedPaper, 0.72);
    expect(contrastRatio(effRing, hybridColors.pressedPaper)).toBeGreaterThanOrEqual(3.0);
  });

  test('[W9-05][H-01] ElderCalmArrivalCue: 외부 컨테이너 accessible 제거 → 확인 Pressable 버튼이 TalkBack/VoiceOver 트리에서 독립 포커스 가능', () => {
    const onAck = jest.fn();
    const view = render(
      <ElderCalmArrivalCue
        testID="a11y-arrival"
        stage="arrived"
        reduceMotionOverride={true}
        onAcknowledge={onAck}
      />,
    );

    const card = view.getByTestId('a11y-arrival');
    expect(card.props.accessible).not.toBe(true);
    expect(card.props.accessibilityRole).not.toBe('text');

    // 확인 버튼이 접근성 역할 쿼리(getByRole)로 실제 노출되며, Pressable 바깥 조상 노드에 accessible={true}가 없어야 함
    const ackByRole = view.getByRole('button', {name: '편안히 둘러보기'});
    expect(ackByRole).toBeTruthy();
    fireEvent.press(ackByRole);
    expect(onAck).toHaveBeenCalledTimes(1);

    const ackBtn = view.getByTestId('a11y-arrival-ack');
    let parent = ackBtn.parent;
    while (parent && parent.props?.testID === 'a11y-arrival-ack') {
      parent = parent.parent;
    }
    while (parent) {
      expect(parent.props?.accessible).not.toBe(true);
      parent = parent.parent;
    }
    view.unmount();
  });

  test('[W9-06][H-02] ElderCalmArrivalCue: OS reduceMotion 비동기 판정 전(pending) Frame-0 Animated.timing 호출 0회 & 해소 후 단일 모션', async () => {
    let resolveReduce!: (val: boolean) => void;
    const pending = new Promise<boolean>(r => {
      resolveReduce = r;
    });
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(pending);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({remove: jest.fn()} as never);
    const timingSpy = jest.spyOn(Animated, 'timing');

    // reduceMotionOverride 미지정(실앱과 동일) 마운트
    const view = render(<ElderCalmArrivalCue testID="frame0-arrival" stage="connecting" />);
    expect(timingSpy).not.toHaveBeenCalled();

    // OS가 reduceMotion=false 응답 시 비로소 단일 진입 모션 시작
    await act(async () => {
      resolveReduce(false);
      await pending;
    });
    expect(timingSpy).toHaveBeenCalled();
    view.unmount();
  });

  test('[W9-07][M-01][L-02] ConnectScreen 0단계 단일화면 보존 · ParentLivingFrameScreen 1st-fold 주 CTA 우선 및 하단 적층 도착 카드 0건 · 제목 색상 스펙 정합', async () => {
    resetSharedFamilySyncAdapterForTest(null);
    // 1) ParentLivingFrameScreen: v3 1st-fold 주 CTA(목소리 듣기)가 최우선으로 노출되고 하단 적층 도착 카드는 0건(제스처바 뒤 잘림 0px)
    const living = render(<ParentLivingFrameScreen />);
    expect(living.getByTestId('living-frame-listen-btn')).toBeTruthy();
    expect(living.queryByTestId('living-frame-calm-arrival')).toBeNull();

    // 재생 시작 후 정지해도 도착 카드가 중복 등장하지 않는다 (v4.1 P0-1 인라인 Pause 토글)
    await act(async () => {
      fireEvent.press(living.getByTestId('living-frame-listen-btn'));
    });
    expect(living.getByTestId('living-frame-playing')).toBeTruthy();
    expect(living.queryByTestId('living-frame-calm-arrival')).toBeNull();
    await act(async () => {
      fireEvent.press(living.getByTestId('living-frame-listen-btn'));
    });
    expect(living.queryByTestId('living-frame-playing')).toBeNull();
    expect(living.queryByTestId('living-frame-calm-arrival')).toBeNull();
    living.unmount();

    // 2) L-02: ElderCalmArrivalCue 헤드라인 렌더 색상이 spec.colors.title(#682312)과 1:1 일치
    const arrival = render(
      <ElderCalmArrivalCue testID="color-sync" stage="arrived" reduceMotionOverride={true} />,
    );
    const spec = computeElderCalmArrivalSpec('arrived', true);
    const statusText = arrival.getByTestId('color-sync-ring-status');
    expect(flatStyle(statusText.props.style).color).toBe(spec.colors.title);
    arrival.unmount();
  });
});

export {};
