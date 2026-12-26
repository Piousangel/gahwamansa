// Studio OS v5 Wave 5 Stage 2: 자녀 전용 ChildReport D-7 ExpiryVaultBanner → 1탭 PaidSheet 단위·통합 테스트.
// ① 순수 판정 헬퍼 경계(D-8 숨김, D-7~D-1 노출, D-0/음수/NaN/미래/깨진 날짜 fail-closed 숨김, PII 0건)
// ② ExpiryVaultBanner 렌더링(따뜻한 한지·숲초록·갈색 톤, 빨간 공포색 0%, 무료 직접 저장 동등 안내, 48dp+ 터치, WCAG AAA/AA 대비, R-04 0 bold, 200%/320dp)
// ③ ChildReport 통합(D-7~D-1 기록 시 상단 배너 노출 → 1탭 PaidSheet 오픈 + paid_sheet_opened 계측 PII 0건 + 포커스 복귀, D-8/비공개 시 숨김, R-04 <= 3, R-22 위반 0건)
import React from 'react';
import {StyleSheet} from 'react-native';
import {fireEvent, render, screen, waitFor, within} from '@testing-library/react-native';
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {
  computeDaysRemaining,
  containsExpiryBannerPii,
  DEFAULT_RETENTION_DAYS,
  evaluateExpiryVaultBanner,
  EXPIRY_BANNER_BANNED_RE,
  resolveExpiryCandidateFromHistory,
  resolveExpiryDaysFromHistory,
  shouldShowExpiryVaultBanner,
} from '../src/shared/expiryVaultBanner';
import {ExpiryVaultBanner} from '../src/features/home/ExpiryVaultBanner';
import {ChildReport} from '../src/features/home/ChildReport';
import {SessionContext, type Session} from '../src/app/session';
import {EMPTY_PICKS} from '../src/features/course/fiveSteps';
import {createFakeApi} from '../src/features/fakeApi';
import type {Api, ParentHistory} from '../src/features/types';
import {ToastProvider} from '../src/ui/Toast';
import {AudienceProvider} from '../src/ui/ds';
import {ds} from '../src/ui/ds/roles';
import {accentUse, boldRoleCount, signViolations} from '../testUtils/designRules';

function contrastRatio(hexA: string, hexB: string): number {
  const lum = (hex: string) => {
    const clean = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map(i => {
      const s = parseInt(clean.slice(i, i + 2), 16) / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const l1 = lum(hexA);
  const l2 = lum(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function makeSession(api: Api): Session {
  return {
    api,
    content: null,
    consented: true,
    done: [],
    streak: 0,
    sync: async () => null,
    startToday: async () => null,
    syncError: null,
    applyStep: () => {},
    applyAnswer: () => {},
    setConsented: () => {},
    five: false,
    picks: EMPTY_PICKS,
    setPicks: () => {},
    applySaved: () => {},
    clear: () => {},
    resetRole: () => {},
  };
}

function renderChildReport(api: Api, props?: {nowMs?: number; expiryDaysRemaining?: number | null}) {
  const Stack = createNativeStackNavigator();
  const ScreenComp = () => <ChildReport nowMs={props?.nowMs} expiryDaysRemaining={props?.expiryDaysRemaining} />;
  return render(
    <SessionContext.Provider value={makeSession(api)}>
      <AudienceProvider value="child">
        <ToastProvider>
          <NavigationContainer>
            <Stack.Navigator screenOptions={{headerShown: false}}>
              <Stack.Screen name="Past" component={ScreenComp} />
            </Stack.Navigator>
          </NavigationContainer>
        </ToastProvider>
      </AudienceProvider>
    </SessionContext.Provider>,
  );
}

describe('Studio OS v5 Wave 5 Stage 2: expiryVaultBanner 순수 판정 헬퍼', () => {
  // 기준 시각: 2026-12-26 12:00:00 KST (UTC+9)
  const NOW_MS = Date.parse('2026-12-26T12:00:00+09:00');

  test('① 경계값 판정: D-8 숨김, D-7~D-1 노출, D-0/음수/NaN/Infinity fail-closed 숨김', () => {
    expect(DEFAULT_RETENTION_DAYS).toBe(31);
    expect(shouldShowExpiryVaultBanner(8)).toBe(false);
    expect(shouldShowExpiryVaultBanner(7.01)).toBe(false);
    expect(shouldShowExpiryVaultBanner(31)).toBe(false);

    for (let d = 7; d >= 1; d -= 1) {
      expect(shouldShowExpiryVaultBanner(d)).toBe(true);
      const model = evaluateExpiryVaultBanner({daysRemaining: d, parentTitle: '엄마'});
      expect(model.visible).toBe(true);
      expect(model.daysRemaining).toBe(d);
      expect(model.dDayLabel).toBe(`D-${d}`);
      expect(model.badgeText).toBe(`보관 안내 · D-${d}`);
      expect(model.title).toBe(`엄마의 목소리·사진 보관 기간이 곧 마무리돼요 (D-${d})`);
      expect(model.body).toContain('휴대폰에 무료로 직접 저장');
      expect(model.body).toContain('영구 보관함');
      expect(EXPIRY_BANNER_BANNED_RE.test(`${model.badgeText} ${model.title} ${model.body} ${model.ctaLabel}`)).toBe(false);
    }

    for (const invalid of [0, -1, -30, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, null, undefined]) {
      expect(shouldShowExpiryVaultBanner(invalid)).toBe(false);
      expect(evaluateExpiryVaultBanner({daysRemaining: invalid}).visible).toBe(false);
    }
    expect(evaluateExpiryVaultBanner(null).visible).toBe(false);
    expect(evaluateExpiryVaultBanner({daysRemaining: 3, retentionDays: 0}).visible).toBe(false);
    expect(evaluateExpiryVaultBanner({daysRemaining: 3, retentionDays: -5}).visible).toBe(false);
  });

  test('② createdAtIso(KST YYYY-MM-DD 및 ISO-8601) 기반 31일 만료 D-7 판정과 비정상 날짜 fail-closed', () => {
    // 2026-12-26 기준:
    // 2026-12-03 → 23일 경과 → 8일 남음(숨김)
    expect(computeDaysRemaining('2026-12-03', NOW_MS)).toBe(8);
    expect(evaluateExpiryVaultBanner({createdAtIso: '2026-12-03', nowMs: NOW_MS}).visible).toBe(false);

    // 2026-12-02 → 24일 경과 → 7일 남음(D-7 노출)
    expect(computeDaysRemaining('2026-12-02', NOW_MS)).toBe(7);
    const d7 = evaluateExpiryVaultBanner({createdAtIso: '2026-12-02', nowMs: NOW_MS});
    expect(d7.visible).toBe(true);
    expect(d7.dDayLabel).toBe('D-7');
    expect(d7.title).toContain('부모님 목소리·사진 보관 기간이 곧 마무리돼요 (D-7)');

    // 2026-11-26 → 30일 경과 → 1일 남음(D-1 노출)
    expect(computeDaysRemaining('2026-11-26', NOW_MS)).toBe(1);
    expect(evaluateExpiryVaultBanner({createdAtIso: '2026-11-26', nowMs: NOW_MS}).dDayLabel).toBe('D-1');

    // 2026-11-25 → 31일 경과 → 0일 남음(숨김)
    expect(computeDaysRemaining('2026-11-25', NOW_MS)).toBe(0);
    expect(evaluateExpiryVaultBanner({createdAtIso: '2026-11-25', nowMs: NOW_MS}).visible).toBe(false);

    // ISO-8601 타임스탬프 정확도 (25.5일 경과 → 5.5일 남음 → ceil = D-6)
    const iso25HalfDaysAgo = new Date(NOW_MS - 25.5 * 86_400_000).toISOString();
    expect(computeDaysRemaining(iso25HalfDaysAgo, NOW_MS)).toBe(6);
    expect(evaluateExpiryVaultBanner({createdAtIso: iso25HalfDaysAgo, nowMs: NOW_MS}).dDayLabel).toBe('D-6');

    // 미래 날짜, 존재하지 않는 달력 날짜(2월 30일), 깨진 문자열, NaN nowMs 는 모두 null → fail-closed 숨김
    for (const badDate of ['2026-12-27', '2026-12-27T00:00:00+09:00', '2026-02-30', '2026-02-30T00:00:00Z', 'not-a-date', '', '2026/12/01']) {
      expect(computeDaysRemaining(badDate, NOW_MS)).toBeNull();
      expect(evaluateExpiryVaultBanner({createdAtIso: badDate, nowMs: NOW_MS}).visible).toBe(false);
    }
    expect(computeDaysRemaining('2026-12-02', Number.NaN)).toBeNull();
  });

  test('③ PII·금지어·어르신 호칭 입력은 기본 문구로 안전 폴백해 PII 유출 0건을 보장한다', () => {
    const unsafeTitles = [
      'mom@example.com',
      '010-1234-5678',
      '123456',
      'https://evil.example',
      '어르신',
      '치매예방맘',
      '아주길고부적절한사용자입력이름문자열입니다',
    ];
    for (const bad of unsafeTitles) {
      const m = evaluateExpiryVaultBanner({daysRemaining: 4, parentTitle: bad});
      expect(m.visible).toBe(true);
      expect(m.title).toBe('부모님 목소리·사진 보관 기간이 곧 마무리돼요 (D-4)');
      expect(containsExpiryBannerPii(`${m.badgeText} ${m.title} ${m.body} ${m.ctaLabel} ${m.a11yLabel}`)).toBe(false);
      expect(m.title).not.toContain(bad);
    }
  });

  test('④ resolveExpiryCandidateFromHistory: 공개 중(shared=true) 기록 중 가장 임박한 D-7~D-1만 선택한다', () => {
    const list: ParentHistory[] = [
      {
        parentId: 'p1',
        title: '엄마',
        shared: false, // 비공개 부모님 기록은 무시
        items: [{answeredDate: '2026-11-27', promptShort: '봄과 가을 중', choiceLabel: '가을'}],
      },
      {
        parentId: 'p2',
        title: '아빠',
        shared: true,
        items: [
          {answeredDate: '2026-12-24', promptShort: '산과 바다 중', choiceLabel: '산'}, // D-29 (무시)
          {answeredDate: '2026-12-01', promptShort: '국수와 수제비 중', choiceLabel: '국수'}, // D-6
          {answeredDate: '2026-11-28', promptShort: '라디오와 텔레비전 중', choiceLabel: '라디오'}, // D-3 (최소)
          {answeredDate: '2026-11-10', promptShort: '옛날 기록', choiceLabel: '봄'}, // 만료됨 (무시)
        ],
      },
    ];
    expect(resolveExpiryDaysFromHistory(list, NOW_MS)).toBe(3);
    expect(resolveExpiryCandidateFromHistory(list, NOW_MS)).toEqual({daysRemaining: 3, parentTitle: null});

    // 단일 부모님일 때는 안전 호칭 유지
    const single: ParentHistory[] = [list[1]];
    expect(resolveExpiryCandidateFromHistory(single, NOW_MS)).toEqual({daysRemaining: 3, parentTitle: '아빠'});
  });
});

describe('Studio OS v5 Wave 5 Stage 2: ExpiryVaultBanner & ChildReport 1탭 PaidSheet 통합', () => {
  const NOW_MS = Date.parse('2026-12-26T12:00:00+09:00');

  test('① ExpiryVaultBanner 단독 렌더: 따뜻한 한지/숲초록/갈색 토큰, 48dp+ 터치, WCAG 대비, R-04 0 bold, 200%/320dp 대응', () => {
    const onOpenPaid = jest.fn();
    const model = evaluateExpiryVaultBanner({daysRemaining: 5, parentTitle: '엄마'});
    render(<ExpiryVaultBanner model={model} onOpenPaid={onOpenPaid} />);

    const banner = screen.getByTestId('child-expiry-vault-banner');
    expect(within(banner).getByText('보관 안내 · D-5')).toBeTruthy();
    expect(within(banner).getByText(/엄마의 목소리·사진 보관 기간이 곧 마무리돼요 \(D-5\)/)).toBeTruthy();
    expect(within(banner).getByText(/휴대폰에 무료로 직접 저장하거나/)).toBeTruthy();

    const cta = screen.getByTestId('child-expiry-vault-banner-cta');
    const ctaStyle = StyleSheet.flatten(cta.props.style);
    expect(ctaStyle.minHeight).toBeGreaterThanOrEqual(48);

    fireEvent.press(cta);
    expect(onOpenPaid).toHaveBeenCalledTimes(1);

    // R-04: 배너 자체는 굵기 700 역할 0개(ChildReport 상한 <= 3 보존), 빨간 공포색(dangerInk) 0건
    expect(boldRoleCount(banner)).toBe(0);
    expect(accentUse(banner).danger).toBe(false);
    expect(signViolations(banner)).toEqual([]);

    // WCAG 대비: 주요 텍스트/배지/버튼 AAA >= 7:1, 보조 텍스트 AA >= 4.5:1
    expect(contrastRatio(ds.color.doneInk, ds.color.doneSoft)).toBeGreaterThanOrEqual(7.0);
    expect(contrastRatio(ds.color.inkBody, ds.color.noticeSoft)).toBeGreaterThanOrEqual(7.0);
    expect(contrastRatio(ds.color.action, ds.color.noticeSoft)).toBeGreaterThanOrEqual(7.0);
    expect(contrastRatio(ds.color.inkSubChild, ds.color.noticeSoft)).toBeGreaterThanOrEqual(4.5);

    // 200% · 320dp 좁은 화면(compact)에서도 정상 렌더
    const RN = require('react-native');
    const spy = jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({width: 320, height: 640, scale: 2.75, fontScale: 2});
    try {
      render(<ExpiryVaultBanner model={model} onOpenPaid={onOpenPaid} testID="compact-banner" />);
      expect(screen.getByTestId('compact-banner-title')).toBeTruthy();
      expect(screen.getByTestId('compact-banner-cta')).toBeTruthy();
    } finally {
      spy.mockRestore();
    }
  });

  test('② ChildReport 통합: D-5 만료 임박 기록이 있으면 상단에 배너가 노출되고 1탭으로 PaidSheet가 열리며 paid_sheet_opened가 기록된다', async () => {
    const api = createFakeApi({
      consented: true,
      parentTitle: '엄마',
      accountTag: 'secret-wave5-tag',
      history: [
        {answeredDate: '2026-12-25', promptShort: '봄과 가을 중', choiceLabel: '가을', optionA: '봄', optionB: '가을'},
        {answeredDate: '2026-11-30', promptShort: '산과 바다 중', choiceLabel: '바다', optionA: '산', optionB: '바다'}, // 26일 경과 → D-5
      ],
    });
    const logSpy = jest.spyOn(api, 'logEvent');

    renderChildReport(api, {nowMs: NOW_MS});

    const banner = await screen.findByTestId('child-expiry-vault-banner');
    expect(within(banner).getByText('보관 안내 · D-5')).toBeTruthy();
    expect(within(banner).getByText(/엄마의 목소리·사진 보관 기간이 곧 마무리돼요 \(D-5\)/)).toBeTruthy();
    expect(within(banner).getByText(/휴대폰에 무료로 직접 저장하거나/)).toBeTruthy();

    // 화면 전체 R-04 굵기 <= 3, R-22 Sign 위반 0건, 빨간 경고색 0건
    expect(boldRoleCount(screen.UNSAFE_root)).toBeLessThanOrEqual(3);
    expect(signViolations(screen.UNSAFE_root)).toEqual([]);
    expect(accentUse(screen.UNSAFE_root).danger).toBe(false);

    // 1탭으로 리마스터된 PaidSheet 오픈 및 기존 paid_sheet_opened 계측(PII 0건) 연결
    fireEvent.press(screen.getByTestId('child-expiry-vault-banner-cta'));
    const sheet = await screen.findByTestId('paid-sheet');
    expect(within(sheet).getByText('부모님 화면은 평생 0원 · 광고와 결제창이 절대 뜨지 않아요')).toBeTruthy();
    expect(within(sheet).getByText('우리 집 부모님 목소리·사진 영구 보관함')).toBeTruthy();
    expect(within(sheet).getByText('월간 PDF 가족 앨범')).toBeTruthy();

    await waitFor(() => expect(logSpy).toHaveBeenCalledWith('paid_sheet_opened'));
    expect(JSON.stringify(logSpy.mock.calls)).not.toContain('secret-wave5-tag');

    // 무료로 계속하기로 깔끔히 닫기
    fireEvent.press(within(sheet).getByTestId('paid-continue-free'));
    await waitFor(() => expect(screen.queryByTestId('paid-sheet')).toBeNull());
  });

  test('③ ChildReport 통합: D-8(여유 있음) 또는 비공개(shared=false)에서는 배너를 숨긴다', async () => {
    const freshApi = createFakeApi({
      consented: true,
      parentTitle: '엄마',
      history: [{answeredDate: '2026-12-03', promptShort: '봄과 가을 중', choiceLabel: '가을', optionA: '봄', optionB: '가을'}], // D-8
    });
    const {unmount} = renderChildReport(freshApi, {nowMs: NOW_MS});
    await screen.findByTestId('child-past-fold');
    expect(screen.queryByTestId('child-expiry-vault-banner')).toBeNull();
    unmount();

    const privateApi = createFakeApi({
      consented: false,
      parentTitle: '엄마',
      history: [{answeredDate: '2026-11-30', promptShort: '봄과 가을 중', choiceLabel: '가을'}],
    });
    renderChildReport(privateApi, {nowMs: NOW_MS});
    await screen.findByTestId('child-past-empty');
    expect(screen.queryByTestId('child-expiry-vault-banner')).toBeNull();
  });

  test('④ ChildReport 어르신 2명 + D-7 배너 노출 상태에서도 R-04 굵기 <= 3과 R-22 위반 0건을 유지한다', async () => {
    const api = createFakeApi({
      parents: [
        {title: '엄마', history: [{answeredDate: '2026-11-29', promptShort: '봄과 가을 중', choiceLabel: '가을', optionA: '봄', optionB: '가을'}]}, // D-4
        {title: '아빠', history: [{answeredDate: '2026-12-20', promptShort: '산과 바다 중', choiceLabel: '산', optionA: '산', optionB: '바다'}]},
      ],
    });
    renderChildReport(api, {nowMs: NOW_MS});
    const banner = await screen.findByTestId('child-expiry-vault-banner');
    expect(within(banner).getByText('보관 안내 · D-4')).toBeTruthy();
    expect(within(banner).getByText(/부모님 목소리·사진 보관 기간이 곧 마무리돼요 \(D-4\)/)).toBeTruthy();
    expect(boldRoleCount(screen.UNSAFE_root)).toBeLessThanOrEqual(3);
    expect(signViolations(screen.UNSAFE_root)).toEqual([]);
  });

  test('⑤ ChildReport 테스트 주입 expiryDaysRemaining 경로도 shared=false 비공개 부모님에게는 배너를 노출하지 않고, shared=true 에서는 200%/320×640에서도 PaidSheet 월간 PDF 견본까지 연결된다', async () => {
    // 비공개(shared=false) 부모님은 expiryDaysRemaining 이 주입되어도 배너 숨김(프라이버시 fail-closed)
    const privateApi = createFakeApi({
      consented: false,
      parentTitle: '엄마',
      history: [{answeredDate: '2026-12-20', promptShort: '봄과 가을 중', choiceLabel: '가을', optionA: '봄', optionB: '가을'}],
    });
    const viewPrivate = renderChildReport(privateApi, {expiryDaysRemaining: 3});
    await screen.findByTestId('child-past-empty');
    expect(screen.queryByTestId('child-expiry-vault-banner')).toBeNull();
    viewPrivate.unmount();

    // 공개(shared=true) + 320×640 200% 글자 확대 환경에서 expiryDaysRemaining=3 배너 노출 → 1탭 PaidSheet 월간 PDF 앨범 견본 연결
    const RN = require('react-native');
    const spy = jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({width: 320, height: 640, scale: 2.75, fontScale: 2});
    try {
      const sharedApi = createFakeApi({
        consented: true,
        parentTitle: '엄마',
        history: [{answeredDate: '2026-12-20', promptShort: '봄과 가을 중', choiceLabel: '가을', optionA: '봄', optionB: '가을'}],
      });
      renderChildReport(sharedApi, {expiryDaysRemaining: 3});
      const banner = await screen.findByTestId('child-expiry-vault-banner');
      expect(within(banner).getByText('보관 안내 · D-3')).toBeTruthy();
      expect(within(banner).getByText(/엄마의 목소리·사진 보관 기간이 곧 마무리돼요 \(D-3\)/)).toBeTruthy();

      fireEvent.press(screen.getByTestId('child-expiry-vault-banner-cta'));
      const sheet = await screen.findByTestId('paid-sheet');
      expect(within(sheet).getByTestId('paid-album-sample')).toBeTruthy();
      expect(StyleSheet.flatten(within(sheet).getByTestId('paid-album-spread').props.style).flexDirection).toBe('column');
    } finally {
      spy.mockRestore();
    }
  });
});
