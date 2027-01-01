import React from 'react';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {
  FOUR_SEASON_FAMILY_LETTERS,
  FOUR_SEASON_SUNDAY_ARCHIVE,
} from '../src/data/fourSeasonFamilySeed';
import {createFakeApi} from '../src/features/fakeApi';
import {
  configureSharedFamilySyncAdapter,
  createFamilySyncAdapter,
  resetSharedFamilySyncAdapterForTest,
} from '../src/lib/syncConfig';
import {
  auditFamilyCalendarCopy,
  buildFamilySeasonalCalendar,
} from '../src/shared/familySeasonalCalendar';
import {PG_POLICY_TABS} from '../src/shared/pgPolicyContent';
import {auditSundayStoryCopy} from '../src/shared/sundayStoryPolicy';
import {GHDS_COLORS} from '../src/design-system';
import {setupWarmAppRoot} from '../testUtils/warm';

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

setupWarmAppRoot();

const SRC_ROOT = path.resolve(__dirname, '../src');

const FAKE_PII_RES: readonly RegExp[] = [
  /\b\d{3}-\d{2}-\d{5}\b/,
  /\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b/,
  /\b(?:02|0[3-6][1-5]|070)[-\s]?\d{3,4}[-\s]?\d{4}\b/,
  /\b(?:15\d{2}|16\d{2}|18\d{2})-\d{4}\b/,
  /\b\d{6}[-\s]?[1-4]\d{6}\b/,
];

afterEach(() => {
  resetSharedFamilySyncAdapterForTest(null);
  jest.restoreAllMocks();
});

describe('Wave 1B — 로그인 없는 어르신↔자녀 풀 체험 모드 · 4계절 시드 · 인앱 PG 정책 뷰어 · 방화벽', () => {
  test('[W1B-01] RoleSelect 1탭 즉시 진입: 어르신 화면 열기(어르신 액자) & 자녀 화면 열기(자녀 3탭) & ChildLogin 로그인 없이 둘러보기', async () => {
    configureSharedFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    const api = createFakeApi({demoSeed: true});
    const {unmount} = render(<AppRoot api={api} />);

    // 1) RoleSelect에서 자녀 화면 열기 1탭 → 로그인 없이 바로 ChildHome(3탭) 진입
    const childBtn = screen.getByTestId('onboarding-start-child');
    await act(async () => {
      fireEvent.press(childBtn);
    });
    await waitFor(() => screen.getByTestId('child-home-screen'));
    expect(screen.queryByText(/\b(?:Demo|Mock|Dev|Test)\b/i)).toBeNull();
    unmount();

    // 2) ChildLogin(Gate 경로) → 로그인 없이 자녀 화면 둘러보기 1탭 → ChildHome 진입
    const second = render(
      <AppRoot api={createFakeApi({demoSeed: true})} role="child" initialChildRoute="Gate" />,
    );
    await waitFor(() => second.getByTestId('child-login-browse-btn'));
    await act(async () => {
      fireEvent.press(second.getByTestId('child-login-browse-btn'));
    });
    await waitFor(() => second.getByTestId('child-home-screen'));
    second.unmount();
  });

  test('[W1B-02] 어르신 ↔ 자녀 양방향 자연스러운 역할 전환 및 처음 화면 복귀 (ParentStack 상업 침투 0)', async () => {
    configureSharedFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    render(<AppRoot api={createFakeApi({demoSeed: true})} />);

    // 1) 어르신 화면 열기 → 어르신 액자 진입
    await act(async () => {
      fireEvent.press(screen.getByTestId('onboarding-start-parent'));
    });
    await waitFor(() => screen.getByTestId('parent-living-frame'));

    // 2) 어르신 액자 더보기 시트 → 자녀 화면으로 바꾸기(v4.3 M-1 2단계 길게 누르기+확인 보호) → 자녀 홈 즉시 진입
    await act(async () => {
      fireEvent.press(screen.getByTestId('living-frame-more-btn'));
    });
    await act(async () => {
      fireEvent(screen.getByTestId('living-frame-switch-child-btn'), 'longPress');
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('parent-more-confirm-reset-role'));
    });
    await waitFor(() => screen.getByTestId('child-home-screen'));

    // 3) 자녀 홈 → 사진 올리기 → 확인 카드의 '어르신 액자에서 확인하기' → 어르신 액자 즉시 복귀 (v3 A-H03: 발송 전 중복 전환 버튼 제거)
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-home-submit-btn'));
    });
    await waitFor(() => screen.getByTestId('child-home-switch-parent-btn'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-home-switch-parent-btn'));
    });
    await waitFor(() => screen.getByTestId('parent-living-frame'));

    // 4) 어르신 액자 더보기 시트 → 처음 화면으로(v4.3 M-1 2단계 길게 누르기+확인 보호) → RoleSelect 복귀
    await act(async () => {
      fireEvent.press(screen.getByTestId('living-frame-more-btn'));
    });
    await act(async () => {
      fireEvent(screen.getByTestId('living-frame-reset-role-btn'), 'longPress');
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('parent-more-confirm-reset-role'));
    });
    await waitFor(() => screen.getByTestId('onboarding-start-parent'));
  });

  test('[W1B-03] 양방향 실시간 동기화 루프: 자녀 사진·음성 전송 → 어르신 액자 즉시 반영 & 어르신 일요 구술 저장 → 자녀 앨범·소책자 반영', async () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    resetSharedFamilySyncAdapterForTest(adapter);
    render(<AppRoot api={createFakeApi({demoSeed: true})} />);

    // 1) 자녀 화면 바로 진입 → 사진첩 폴백 동작 확인 & 메모 입력 후 엄마 액자에 올리기
    await act(async () => {
      fireEvent.press(screen.getByTestId('onboarding-start-child'));
    });
    await waitFor(() => screen.getByTestId('child-home-screen'));

    await act(async () => {
      fireEvent.press(screen.getByTestId('child-home-pick-photo-btn'));
    });
    expect(screen.getByTestId('child-home-sent-notice').props.children).toContain('가족 사진첩에서 다음 사진을 골랐어요');

    fireEvent.changeText(
      screen.getByTestId('child-home-memo-input'),
      '엄마, 오늘 새해 아침에 떡국 끓여 먹고 생각나서 올렸어요',
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-home-submit-btn'));
    });
    expect(screen.getByTestId('child-home-sent-notice')).toBeTruthy();

    // 2) 부모님 액자로 전환 → 방금 자녀가 올린 새 소식이 첫 장에 즉시 반영
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-home-switch-parent-btn'));
    });
    await waitFor(() => screen.getByTestId('parent-living-frame'));
    expect(screen.getByTestId('living-frame-caption').props.children).toContain(
      '떡국 끓여 먹고 생각나서 올렸어요',
    );

    // 3) 어르신 야간 True Black OLED 탁상 액자 1탭 진입·복귀 확인
    await act(async () => {
      fireEvent.press(screen.getByTestId('living-frame-standby-btn'));
    });
    await waitFor(() => screen.getByTestId('parent-standby-frame'));
    expect(GHDS_COLORS.nightOled.bgPrimary).toBe('#000000');
    expect(GHDS_COLORS.nightOled.accentPrimary).toBe('#E89872');
    await act(async () => {
      fireEvent.press(screen.getByTestId('standby-exit-btn'));
    });
    await waitFor(() => screen.getByTestId('parent-living-frame'));

    // 4) 더보기 시트 → 일요일 52주 구술 녹음(마이크 미지원 폴백) → 영구 보관 → WarmSealCelebrationBanner 확인
    await act(async () => {
      fireEvent.press(screen.getByTestId('living-frame-more-btn'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('living-frame-sunday-btn'));
    });
    await waitFor(() => screen.getByTestId('parent-sunday-interview'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('sunday-start-record'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('sunday-stop-record'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('sunday-save-btn'));
    });
    expect(screen.getByTestId('sunday-saved-seal-banner')).toBeTruthy();
  });

  test('[W1B-04] 4계절 한국 가족 시드: 봄·여름·가을·겨울 0% 빈 계절 · 번들 에셋 · 금지어/PII/감탄부호 0건', () => {
    expect(FOUR_SEASON_FAMILY_LETTERS.length).toBeGreaterThanOrEqual(10);
    expect(FOUR_SEASON_SUNDAY_ARCHIVE.length).toBe(5);

    const cal = buildFamilySeasonalCalendar({
      photos: FOUR_SEASON_FAMILY_LETTERS,
      sundayStories: FOUR_SEASON_SUNDAY_ARCHIVE,
      referenceNowMs: Date.UTC(2026, 11, 29, 3, 0, 0),
    });

    // 봄·여름·가을·겨울 모든 계절에 최소 1건 이상의 가족 이야기가 존재 (Empty Season 0%)
    for (const season of cal.seasons) {
      expect({season: season.id, total: season.totalMoments}).toEqual({
        season: season.id,
        total: expect.any(Number),
      });
      expect(season.totalMoments).toBeGreaterThanOrEqual(1);
    }

    // 모든 시드 문구에 금지어·감탄부호·가짜 PII·네트워크 URL 0건
    for (const entry of FOUR_SEASON_FAMILY_LETTERS) {
      const combined = `${entry.senderName} ${entry.senderRoleLabel} ${entry.dateLabel} ${entry.folioSeason ?? ''} ${entry.caption} ${entry.voiceTranscript} ${entry.thumbLabel} ${entry.photoAlt}`.replace(
        /\n/g,
        ' ',
      );
      expect(auditFamilyCalendarCopy(combined).hits).toEqual([]);
      expect(typeof entry.photo === 'object' && entry.photo !== null && 'uri' in entry.photo).toBe(false);
    }
    for (const story of FOUR_SEASON_SUNDAY_ARCHIVE) {
      const combined = `${story.chapterTitle} ${story.question} ${story.recordedDate} ${story.rawTranscript} ${story.editedTranscript}`;
      expect(auditFamilyCalendarCopy(combined).hits).toEqual([]);
    }
  });

  test('[W1B-05] ChildStack 인앱 토스페이먼츠 PG 정책 뷰어: ChildPrintStore & ChildSettings 1탭 진입 · 4탭 전수 검증 · 금지어/가짜PII 0건', async () => {
    configureSharedFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    render(<AppRoot api={createFakeApi({demoSeed: true})} />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('onboarding-start-child'));
    });
    await waitFor(() => screen.getByTestId('child-home-screen'));

    // 1) ChildSettings에서 1탭으로 PG 정책 뷰어 진입 + 역할 전환 버튼 존재 확인
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-home-settings-btn'));
    });
    await waitFor(() => screen.getByTestId('child-settings-pg-policy'));
    expect(screen.getByTestId('child-settings-switch-parent')).toBeTruthy();
    expect(screen.getByTestId('child-settings-reset-role')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByTestId('child-settings-pg-policy'));
    });
    await waitFor(() => screen.getByTestId('child-pg-policy-screen'));

    // 2) 교환·환불 탭(기본) 핵심 법정 고지 검증
    expect(screen.getByTestId('pg-policy-panel-refund')).toBeTruthy();
    expect(screen.getByText(/제17조 제2항/)).toBeTruthy();
    expect(screen.getByText(/100% 무료 재인쇄/)).toBeTruthy();

    // 3) 제작·배송 탭 전환 & ₩14,900 / ₩22,900 / ₩45,000 검증
    await act(async () => {
      fireEvent.press(screen.getByTestId('pg-policy-tab-shipping'));
    });
    expect(screen.getByTestId('pg-policy-panel-shipping')).toBeTruthy();
    expect(screen.getByText(/₩14,900/)).toBeTruthy();
    expect(screen.getByText(/₩22,900/)).toBeTruthy();
    expect(screen.getByText(/₩45,000/)).toBeTruthy();

    // 4) 약관·개인정보 탭 전환 & 제28조의8 국외이전·토스페이먼츠 검증
    await act(async () => {
      fireEvent.press(screen.getByTestId('pg-policy-tab-legal'));
    });
    expect(screen.getByTestId('pg-policy-panel-legal')).toBeTruthy();
    expect(screen.getByText(/제28조의8/)).toBeTruthy();
    expect(screen.getByText(/privacy@supabase\.com/)).toBeTruthy();

    // 5) 사업자 정보 탭 전환 & 6대 대괄호 플레이스홀더 검증 (가짜 번호 0건)
    await act(async () => {
      fireEvent.press(screen.getByTestId('pg-policy-tab-business'));
    });
    expect(screen.getByTestId('pg-policy-panel-business')).toBeTruthy();
    expect(screen.getByText('[사업자등록 확정 후 기입 예정]')).toBeTruthy();
    expect(screen.getByText('[개업 승인 후 기입 예정]')).toBeTruthy();
    expect(screen.getByText('[통신판매업 신고 완료 후 기입 예정]')).toBeTruthy();

    // 5b) 종이 소식지 탭(ChildPrintStoreScreen)에서도 ₩14,900 단권 가격 및 1탭 PG 정책 뷰어 진입 확인
    const printDirect = render(
      <AppRoot api={createFakeApi({demoSeed: true})} role="child" />,
    );
    await waitFor(() => printDirect.getByTestId('child-home-screen'));
    await act(async () => {
      fireEvent.press(printDirect.getByText('종이 소식지'));
    });
    await waitFor(() => printDirect.getByTestId('child-print-store'));
    expect(printDirect.getByText('1권 ₩14,900')).toBeTruthy();
    await act(async () => {
      fireEvent.press(printDirect.getByTestId('print-open-pg-policy-btn'));
    });
    await waitFor(() => printDirect.getByTestId('child-pg-policy-screen'));
    printDirect.unmount();

    // 6) 정책 데이터 전수 금지어·감탄부호·가짜 PII 0건 감사
    for (const tab of PG_POLICY_TABS) {
      const chunks = [tab.label, tab.eyebrow, tab.title, tab.lead];
      for (const sec of tab.sections) {
        chunks.push(sec.heading);
        if (sec.summary) {
          chunks.push(sec.summary);
        }
        if (sec.bullets) {
          chunks.push(...sec.bullets);
        }
        if (sec.rows) {
          for (const r of sec.rows) {
            chunks.push(r.label, r.value);
          }
        }
      }
      const joined = chunks.join(' ');
      expect({tab: tab.id, hits: auditSundayStoryCopy(joined).hits}).toEqual({
        tab: tab.id,
        hits: [],
      });
      for (const re of FAKE_PII_RES) {
        expect({tab: tab.id, re: re.source, hit: re.test(joined)}).toEqual({
          tab: tab.id,
          re: re.source,
          hit: false,
        });
      }
    }
  });

  test('[W1B-06] ParentStack BFS 물리 방화벽: ChildPgPolicyScreen · pgPolicyContent · ChildStack 상업 모듈 도달 0건', () => {
    const entry = path.join(SRC_ROOT, 'app/ParentStack.tsx');
    const visited = new Set<string>();
    const queue: string[] = [entry];
    const violations: string[] = [];

    const FORBIDDEN =
      /(?:ChildStack|ChildPgPolicyScreen|pgPolicyContent|ChildPrintStoreScreen|ChildDigitalPassSheet|ChildHome|ChildAlbumScreen|ChildSettings|ChildLogin|PaidSheet|IAP|PortOne|Billing|Purchase|Subscription)/i;
    const SPEC_RE =
      /(?:^|[;\n])\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|\brequire\(\s*['"]([^'"]+)['"]\s*\)/g;

    const resolveLocal = (fromFile: string, spec: string): string | null => {
      const base = path.resolve(path.dirname(fromFile), spec);
      for (const c of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) {
        if (fs.existsSync(c) && fs.statSync(c).isFile()) {
          return c;
        }
      }
      return null;
    };

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) {
        continue;
      }
      visited.add(current);
      const rel = path.relative(SRC_ROOT, current);
      if (FORBIDDEN.test(rel)) {
        violations.push(`module:${rel}`);
      }
      const code = fs
        .readFileSync(current, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1');
      for (const m of code.matchAll(SPEC_RE)) {
        const spec = m[1] ?? m[2];
        if (!spec) {
          continue;
        }
        if (FORBIDDEN.test(spec)) {
          violations.push(`${rel}->${spec}`);
        }
        if (spec.startsWith('.')) {
          const next = resolveLocal(current, spec);
          if (next && !visited.has(next)) {
            queue.push(next);
          }
        }
      }
    }

    expect(visited.size).toBeGreaterThan(20);
    expect(violations).toEqual([]);
  });
});
