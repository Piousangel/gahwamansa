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
import React from 'react';
import {StyleSheet} from 'react-native';
import {fireEvent, render, waitFor, within} from '@testing-library/react-native';
import {createMemoryCheckinStorage} from '../v5/checkin/dailyCheckin';
import {
  FAMILY_MEMORY_BOOK_PLANS,
  FamilyMemoryBookScreen,
  V5_CROSS_PLATFORM_CONFIG,
  createRevenueCatBillingStub,
  exportMemoryBookZipStub,
} from '../v5/child/FamilyMemoryBookScreen';
import {
  APPLE_SIGN_IN_GUIDELINE_REF,
  createAppleSignInAdapter,
} from '../v5/child/appleSignInContract';

const SRC_ROOT = path.resolve(__dirname, '..');

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function resolveLocalModule(fromFile: string, spec: string): string | null {
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return c;
    }
  }
  return null;
}

function collectRuntimeGraph(entryFile: string): Set<string> {
  const visited = new Set<string>();
  const queue = [entryFile];
  const SPEC_RE =
    /(?:^|[;\n])\s*(?:import|export)\s+(?!type\b)(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|\brequire\(\s*['"]([^'"]+)['"]\s*\)|(?<![.\w$])import\(\s*['"`]([^'"`$]+)['"`]\s*\)/g;

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) {
      continue;
    }
    visited.add(current);
    const stripped = stripComments(fs.readFileSync(current, 'utf8'));
    for (const m of stripped.matchAll(SPEC_RE)) {
      const spec = m[1] ?? m[2] ?? m[3];
      if (!spec || !spec.startsWith('.')) {
        continue;
      }
      const target = resolveLocalModule(current, spec);
      if (target && !visited.has(target)) {
        queue.push(target);
      }
    }
  }
  return visited;
}

describe('v5 Task 6: 자녀 전용 가족 추억록(₩2,900/월 · 90일 소프트 잠금 · StoreKit 2 · Sign in with Apple) & ParentStack 제로-페이월 BFS 가드', () => {
  test('ParentStack 전체 라우트·import 그래프 BFS에서 결제·가격·구독·진단·잠금·Apple로그인 문구 및 모듈이 0건이며 v5 어르신 4대 경험은 정상 배선된다', () => {
    const parentEntry = path.join(SRC_ROOT, 'app/ParentStack.tsx');
    const visited = collectRuntimeGraph(parentEntry);
    const relFiles = Array.from(visited).map(f => path.relative(SRC_ROOT, f));

    // 어르신 4대 핵심 경험이 ParentStack 그래프 안에 실앱 배선되어 있어야 한다
    expect(relFiles).toEqual(
      expect.arrayContaining([
        'v5/parent/ParentDailyJoyScreen.tsx',
        'v5/components/TearOffCalendar.tsx',
        'v5/components/TapWordCardModal.tsx',
        'v5/components/VoicePostcardComposer.tsx',
        'v5/components/BrainJoyGames.tsx',
      ]),
    );

    // 자녀 전용 모듈은 ParentStack 그래프에 0건이어야 한다
    expect(relFiles.filter(f => f.startsWith('v5/child/'))).toEqual([]);

    const FORBIDDEN_LITERALS = [
      '₩2,900',
      '₩24,900',
      '결제',
      '구독',
      '업그레이드',
      '치매 점수',
      '치매',
      '유료',
      '가격',
      '진단',
      '잠금 해제',
      'Sign in with Apple',
      'StoreKit',
      'RevenueCat',
    ];

    const violations: string[] = [];
    for (const file of visited) {
      const rel = path.relative(SRC_ROOT, file);
      // 공용 문구 사전(copy.ko.json)은 기존 앱의 자녀 화면 키까지 함께 담고 있으므로
      // ParentStack이 직접 렌더링하는 코드 파일(ts/tsx)을 전수 검사한다
      if (!/\.tsx?$/.test(rel)) {
        continue;
      }
      const code = stripComments(fs.readFileSync(file, 'utf8'));
      for (const word of FORBIDDEN_LITERALS) {
        if (code.includes(word)) {
          violations.push(`${rel}:${word}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  test('ChildStack은 FamilyMemoryBookScreen을 배선하며, 90일 소프트 잠금·₩2,900/월 5명 공유·StoreKit 2/Play Billing 통합·Sign in with Apple(4.8)·.m4a ZIP 내보내기를 제공한다', async () => {
    const childStackSrc = fs.readFileSync(path.join(SRC_ROOT, 'app/ChildStack.tsx'), 'utf8');
    expect(childStackSrc).toContain('FamilyMemoryBookScreen');
    expect(childStackSrc).toContain('postcardCount=');

    // H-1 & P0-1: 실제 자녀 로그인 화면(ChildLogin.tsx) 소셜 도크에 Apple HIG 규격(풀폭·60dp·#000000·SVG 심볼) 실배선 + 한지 배경 + 처음으로 1개 정리
    const childLoginSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'features/child/ChildLogin.tsx'),
      'utf8',
    );
    expect(childLoginSrc).toContain('appleSignInContract');
    expect(childLoginSrc).toContain("provider: 'apple'");
    expect(childLoginSrc).toContain('child-login-apple-btn');
    expect(childLoginSrc).toContain('Apple로 계속하기');
    expect(childLoginSrc).toContain('GHDS_COLORS.hanji.bgPrimary');
    expect(childLoginSrc).not.toContain('back={{to: t.back, onPress: resetRole}}');

    const socialBtnSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'ui/ds/SocialButton.tsx'),
      'utf8',
    );
    expect(socialBtnSrc).toContain("provider === 'apple'");
    expect(socialBtnSrc).toContain('apple-symbol');
    expect(socialBtnSrc).toContain('#000000');

    // P0-2: ParentDailyJoyScreen & FamilyMemoryBookScreen SafeAreaView edges=['top', 'bottom'] + overflow:'hidden' 클리핑
    const parentJoySrc = fs.readFileSync(
      path.join(SRC_ROOT, 'v5/parent/ParentDailyJoyScreen.tsx'),
      'utf8',
    );
    const memoryBookSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'v5/child/FamilyMemoryBookScreen.tsx'),
      'utf8',
    );
    for (const src of [parentJoySrc, memoryBookSrc]) {
      expect(src).toContain('SafeAreaView');
      expect(src).toMatch(/edges=\{\['top',\s*'bottom'\]\}/);
      expect(src).toContain("overflow: 'hidden'");
    }

    // Day 0 빈 가족 ParentMoreSheet에도 onOpenDailyJoy 연결 확인
    const livingFrameSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'features/frame/ParentLivingFrameScreen.tsx'),
      'utf8',
    );
    const dailyJoyMatches = livingFrameSrc.match(/onOpenDailyJoy=\{onOpenDailyJoy\}/g) ?? [];
    expect(dailyJoyMatches.length).toBeGreaterThanOrEqual(2);

    expect(FAMILY_MEMORY_BOOK_PLANS.monthly.priceKrw).toBe(2900);
    expect(FAMILY_MEMORY_BOOK_PLANS.annual.priceKrw).toBe(24900);
    expect(FAMILY_MEMORY_BOOK_PLANS.maxFamilySeats).toBe(5);
    expect(FAMILY_MEMORY_BOOK_PLANS.freeRetentionDays).toBe(30);
    expect(FAMILY_MEMORY_BOOK_PLANS.softLockGraceDays).toBe(90);

    // RevenueCat 통합 인터페이스 (Google Play Billing + Apple StoreKit 2)
    const billing = createRevenueCatBillingStub();
    expect(billing.provider).toBe('revenuecat');
    expect(billing.supportedStores).toEqual(['play_billing', 'storekit2']);
    const purchase = await billing.purchasePlan('monthly', 'ios');
    expect(purchase.store).toBe('storekit2');
    expect(purchase.entitlementActive).toBe(true);

    // 크로스플랫폼 정적 CDN + APNs + AAC-LC .m4a 슬롯
    expect(V5_CROSS_PLATFORM_CONFIG.audioCodec).toBe('AAC-LC');
    expect(V5_CROSS_PLATFORM_CONFIG.audioExtension).toBe('.m4a');
    expect(V5_CROSS_PLATFORM_CONFIG.pushProviders).toEqual(['fcm', 'apns']);
    expect(V5_CROSS_PLATFORM_CONFIG.staticCdnBaseUrl).toMatch(/^https:\/\//);

    // 자녀 전용 Sign in with Apple (App Store Guideline 4.8)
    expect(APPLE_SIGN_IN_GUIDELINE_REF).toBe('App Store Guideline 4.8');
    const appleAuth = createAppleSignInAdapter();
    expect(appleAuth.audience).toBe('child_only');
    expect(appleAuth.parentPasswordlessPreserved).toBe(true);

    // 오디오 포함 ZIP 내보내기 스텁 (.m4a)
    const zipResult = await exportMemoryBookZipStub({postcardCount: 12});
    expect(zipResult).toMatchObject({
      format: 'zip',
      audioCodec: 'AAC-LC',
      audioExtension: '.m4a',
      postcardCount: 12,
      status: 'queued_stub',
    });

    const onAddCustomWord = jest.fn();
    const wordStorage = createMemoryCheckinStorage();
    const normalDimSpy = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({width: 411, height: 891, scale: 2.625, fontScale: 1.0});
    try {
      const {getByTestId, getByText, unmount} = render(
        React.createElement(FamilyMemoryBookScreen, {
          onAddCustomWordCard: onAddCustomWord,
          wordStorage,
        }),
      );

      expect(getByTestId('family-memory-book-screen')).toBeTruthy();
      expect(getByText(/₩2,900\/월/)).toBeTruthy();
      expect(getByText(/₩24,900/)).toBeTruthy();
      expect(getByText(/최대 5명/)).toBeTruthy();
      expect(getByTestId('memory-book-soft-lock-notice')).toBeTruthy();
      expect(getByText(/90일 소프트 잠금/)).toBeTruthy();
      expect(getByTestId('child-apple-signin-entry')).toBeTruthy();

      // C-3: 1.0x에서 헤더 wrap/shrink 및 요금 칩 wrap/minWidth 보장
      const topRowStyle = StyleSheet.flatten(getByTestId('memory-book-top-row').props.style);
      const titleStyle = StyleSheet.flatten(getByTestId('memory-book-title').props.style);
      const planRowStyle = StyleSheet.flatten(getByTestId('memory-book-plan-row').props.style);
      const monthlyBtnStyle = StyleSheet.flatten(getByTestId('plan-monthly-btn').props.style);
      expect(topRowStyle.flexWrap).toBe('wrap');
      expect(titleStyle.flexShrink).toBe(1);
      expect(planRowStyle.flexWrap).toBe('wrap');
      expect(monthlyBtnStyle.minWidth).toBeGreaterThanOrEqual(140);

      fireEvent.changeText(getByTestId('custom-word-input'), '꿀잼');
      fireEvent.changeText(getByTestId('custom-meaning-input'), '아주 재미있다는 뜻이에요');
      fireEvent.press(getByTestId('custom-word-submit-btn'));
      expect(onAddCustomWord).toHaveBeenCalledWith({
        word: '꿀잼',
        easyMeaning: '아주 재미있다는 뜻이에요',
      });

      // L-1: 맞춤 단어 카드가 저장소에 영속화되어 재진입 시 복원된다
      unmount();
      const reopened = render(
        React.createElement(FamilyMemoryBookScreen, {
          wordStorage,
        }),
      );
      await waitFor(() => {
        expect(reopened.getByText('꿀잼')).toBeTruthy();
      });
    } finally {
      normalDimSpy.mockRestore();
    }
  });

  test('Round 2 P0 회귀 방지: fontScale=2.0에서 FamilyMemoryBookScreen 요금 칩 2종이 flex:1 세로 축소/반폭 고정/고정 height·lineHeight 없이 풀폭 무절단 렌더링된다', () => {
    const dimSpy = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({width: 360, height: 780, scale: 2.625, fontScale: 2.0});

    try {
      const {getByTestId} = render(
        React.createElement(FamilyMemoryBookScreen, {
          wordStorage: createMemoryCheckinStorage(),
        }),
      );

      const planRowStyle = StyleSheet.flatten(getByTestId('memory-book-plan-row').props.style);
      expect(planRowStyle.flexDirection).toBe('column');
      expect(planRowStyle.flexWrap).toBe('nowrap');

      for (const [btnId, labelRe] of [
        ['plan-monthly-btn', /₩2,900\/월/],
        ['plan-annual-btn', /연 ₩24,900/],
      ] as const) {
        const btn = getByTestId(btnId);
        const btnStyle = StyleSheet.flatten(btn.props.style);
        // Yoga column flex:1 (flexBasis:0) 세로 찌그러짐 및 반폭 고정 차단 검증
        expect(btnStyle.flex).toBeUndefined();
        expect(btnStyle.flexBasis).not.toBe(0);
        expect(btnStyle.height).toBeUndefined();
        expect(btnStyle.width).toBe('100%');
        expect(btnStyle.alignSelf).toBe('stretch');
        expect(btnStyle.flexGrow).toBe(0);
        expect(btnStyle.minHeight).toBeGreaterThanOrEqual(54);
        expect(btnStyle.paddingVertical).toBeGreaterThanOrEqual(14);
        expect(btnStyle.overflow).toBe('visible');

        const txt = within(btn).getByText(labelRe);
        const txtStyle = StyleSheet.flatten(txt.props.style);
        expect(txtStyle.lineHeight).toBeUndefined();
        expect(txt.props.numberOfLines).toBeUndefined();
      }

      // NEW P2-1: TapWordCardModal 2.0x 스크롤 힌트(persistentScrollbar) 확인
      const modalSrc = fs.readFileSync(
        path.join(SRC_ROOT, 'v5/components/TapWordCardModal.tsx'),
        'utf8',
      );
      expect(modalSrc).toContain('persistentScrollbar');
    } finally {
      dimSpy.mockRestore();
    }
  });
});
