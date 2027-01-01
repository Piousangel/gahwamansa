import React from 'react';
import {AccessibilityInfo, Animated, StyleSheet} from 'react-native';
import {act, fireEvent, render} from '@testing-library/react-native';
import {
  MILESTONE_BOOKLET_COVERS,
  applyMilestoneCoverToMagazine,
  auditMilestoneCoverCopy,
  buildMilestoneBookletCoverSpec,
  getMilestoneCoverTheme,
  recommendUpcomingMilestone,
  resolveTargetYearForMilestone,
  type MilestoneBookletId,
} from '../src/shared/milestoneBookletCovers';
import {MilestoneCoverShowcase} from '../src/features/home/MilestoneCoverShowcase';
import {ChildPrintStoreScreen} from '../src/features/home/ChildPrintStoreScreen';
import {createFamilySyncAdapter} from '../src/features/sync/familySyncAdapter';
import {buildMonthlyMagazine16p, POD_A5_BLEED_SPEC} from '../src/shared/podPdfCore';
import {createDefaultMonthlyMagazine} from '../src/shared/magazineLayoutCore';
import {SUNDAY_FORBIDDEN_WORDS_38, auditSundayStoryCopy} from '../src/shared/sundayStoryPolicy';
import {resetFeaturesForTest} from '../src/lib/features';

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

function relativeLuminanceRgb([r, g, b]: [number, number, number]): number {
  const [rl, gl, bl] = [r, g, b].map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
}

function compositeHex(fgHex: string, bgHex: string, alpha: number): [number, number, number] {
  const fg = hexToRgb(fgHex);
  const bg = hexToRgb(bgHex);
  return [
    Math.round(fg[0] * alpha + bg[0] * (1 - alpha)),
    Math.round(fg[1] * alpha + bg[1] * (1 - alpha)),
    Math.round(fg[2] * alpha + bg[2] * (1 - alpha)),
  ];
}

function contrastRatio(fgHex: string, bgHex: string, alpha = 1): number {
  const l1 = relativeLuminanceRgb(compositeHex(fgHex, bgHex, alpha));
  const l2 = relativeLuminanceRgb(hexToRgb(bgHex));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function flatStyle(style: unknown): Record<string, unknown> {
  if (typeof style === 'function') {
    return (StyleSheet.flatten(style({pressed: false})) ?? {}) as Record<string, unknown>;
  }
  return (StyleSheet.flatten(style as never) ?? {}) as Record<string, unknown>;
}

describe('Wave 10B-2 — 한국 가족 4대 기념일 특별 16쪽 한지 표지 & 소책자 미리보기 연출 TDD', () => {
  beforeEach(() => {
    resetFeaturesForTest();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('[W10-01] 4대 기념일 정본 테마(설날·어버이날·추석·생신): 팔레트·MaruBuri 에디토리얼 타이틀·폴백·금지어 0건', () => {
    expect(MILESTONE_BOOKLET_COVERS.map(c => c.id)).toEqual([
      'seollal',
      'parents_day',
      'chuseok',
      'birthday',
    ]);

    const seollal = getMilestoneCoverTheme('seollal');
    const parentsDay = getMilestoneCoverTheme('parents_day');
    const chuseok = getMilestoneCoverTheme('chuseok');
    const birthday = getMilestoneCoverTheme('birthday');

    expect(seollal.label).toBe('설날');
    expect(seollal.defaultTitle).toContain('새해의 첫 장');
    expect(parentsDay.label).toBe('어버이날');
    expect(parentsDay.palette.sealBg).toBe('#762A18');
    expect(parentsDay.palette.surface).toBe('#F5EFE6');
    expect(parentsDay.defaultTitle).toContain('고마운 마음을 한 권에 담아');
    expect(chuseok.label).toBe('추석');
    expect(chuseok.palette.surface).toBe('#231D19');
    expect(chuseok.defaultTitle).toContain('보름달 아래');
    expect(birthday.label).toBe('생신');
    expect(birthday.palette.spineAccent).toBe('#56614E');
    expect(birthday.defaultTitle).toContain('당신의 한 해를 기록한');

    // 알 수 없는 ID는 안전하게 기본 설날 테마로 폴백
    expect(getMilestoneCoverTheme('unknown' as never).id).toBe('seollal');
    expect(getMilestoneCoverTheme(null as never).id).toBe('seollal');

    for (const theme of MILESTONE_BOOKLET_COVERS) {
      expect(theme.typography.titleFontFamily).toContain('MaruBuri');
      expect(theme.verticalTitle.length).toBeGreaterThanOrEqual(2);
      const spec = buildMilestoneBookletCoverSpec(theme.id, {year: 2026});
      expect(auditMilestoneCoverCopy(spec)).toEqual({passed: true, hits: []});
    }
  });

  test('[W10-02] recommendUpcomingMilestone: 날짜 기반 다가오는 4대 기념일 추천 · 윤년/비윤년 · 1e16/음수/무효 날짜 안전 방어', () => {
    // 12월 -> 다음 해 설날 추천 (연도 동적 산출)
    const dec = recommendUpcomingMilestone('2026-12-30');
    expect(dec.milestoneId).toBe('seollal');
    expect(dec.targetYear).toBe(2027);
    expect(dec.usedFallbackDate).toBe(false);

    // 1월 -> 당해 설날 추천
    const jan = recommendUpcomingMilestone('2026-01-20');
    expect(jan.milestoneId).toBe('seollal');
    expect(jan.targetYear).toBe(2026);
    expect(jan.usedFallbackDate).toBe(false);

    // 4월 / 5월 8일 -> 어버이날 추천
    const apr = recommendUpcomingMilestone('2026-04-15');
    expect(apr.milestoneId).toBe('parents_day');
    expect(apr.targetYear).toBe(2026);

    const may8 = recommendUpcomingMilestone('2026-05-08');
    expect(may8.milestoneId).toBe('parents_day');

    // 8월 -> 추석 추천
    const aug = recommendUpcomingMilestone('2026-08-20');
    expect(aug.milestoneId).toBe('chuseok');
    expect(aug.targetYear).toBe(2026);

    // 10월 하순(추석 이후) -> 생신 추천
    const lateOct = recommendUpcomingMilestone('2026-10-20');
    expect(lateOct.milestoneId).toBe('birthday');

    // 명시적 부모님 생신 옵션이 35일 이내일 때 생신 우선 추천
    const nearBirthday = recommendUpcomingMilestone('2026-03-01', {
      birthdayMonth: 3,
      birthdayDay: 20,
    });
    expect(nearBirthday.milestoneId).toBe('birthday');
    expect(nearBirthday.usedFallbackDate).toBe(false);

    // 유효 윤년(2024-02-29) 정상 인식
    const validLeap = recommendUpcomingMilestone('2024-02-29');
    expect(validLeap.usedFallbackDate).toBe(false);
    expect(validLeap.referenceYear).toBe(2024);
    expect(validLeap.referenceMonth).toBe(2);
    expect(validLeap.referenceDay).toBe(29);
    expect(validLeap.milestoneId).toBe('parents_day');

    // 비윤년 무효 2월 29일('2026-02-29') 안전 폴백
    const invalidLeap = recommendUpcomingMilestone('2026-02-29');
    expect(invalidLeap.usedFallbackDate).toBe(true);
    expect(auditMilestoneCoverCopy(invalidLeap.reason).passed).toBe(true);

    // 적대적 날짜 입력 전수 방어 (NaN, Infinity, 1e16, 음수, Invalid Date)
    const hostileDates: readonly unknown[] = [
      new Date(Number.NaN),
      new Date('invalid'),
      1e16,
      -1e16,
      -86400000,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      'not-a-date',
      '',
    ];
    for (const bad of hostileDates) {
      const rec = recommendUpcomingMilestone(bad as never);
      expect(rec.usedFallbackDate).toBe(true);
      expect(['seollal', 'parents_day', 'chuseok', 'birthday']).toContain(rec.milestoneId);
      expect(Number.isInteger(rec.targetYear)).toBe(true);
      expect(rec.targetYear).toBeGreaterThanOrEqual(1970);
      expect(rec.targetYear).toBeLessThanOrEqual(2100);
      expect(auditMilestoneCoverCopy(rec.reason).passed).toBe(true);
    }
  });

  test('[W10-03] buildMilestoneBookletCoverSpec & auditMilestoneCoverCopy: PII·콜론 도메인·금지어 38종·BiDi·이모지 서로게이트 안전 절단 · POD/Magazine 호환', () => {
    const hostileInput = [
      '구독 매월 양장본 프리뷰 효도 치매 감시!',
      '900101-1234567 010-1234-5678 +82-10-9876-5432',
      '110-123-456789 mom@example.com https://evil.kr/a',
      'bit.ly/family 문의:naver.com/gift 링크:shop.co.kr/x',
      '\u202E숨긴문자\u200F\x00',
      '🌸🌕🎉'.repeat(30),
    ].join(' ');

    // 감사기가 원본 적대 텍스트의 모든 위반 항목을 탐지해야 함
    const rawAudit = auditMilestoneCoverCopy(hostileInput);
    expect(rawAudit.passed).toBe(false);
    expect(rawAudit.hits).toContain('구독');
    expect(rawAudit.hits).toContain('매월');
    expect(rawAudit.hits).toContain('양장본');
    expect(rawAudit.hits).toContain('프리뷰');
    expect(rawAudit.hits).toContain('!');
    expect(rawAudit.hits).toContain('pii:rrn');
    expect(rawAudit.hits).toContain('pii:phone');
    expect(rawAudit.hits).toContain('pii:bank_account');
    expect(rawAudit.hits).toContain('pii:email');
    expect(rawAudit.hits).toContain('pii:url');
    expect(rawAudit.hits).toContain('control_or_bidi');

    // 단독 콜론 결합 도메인도 감사기에서 정확히 탐지
    expect(auditMilestoneCoverCopy('안내:example.com/book').hits).toContain('pii:url');
    expect(auditMilestoneCoverCopy('주소:family.co.kr').hits).toContain('pii:url');

    // 빌더가 정화한 결과 스펙은 전수 감사 PASS + 이모지 서로게이트 절단 안전(lone surrogate 0건)
    const sanitized = buildMilestoneBookletCoverSpec('parents_day', {
      familyName: '김씨네 가족! 구독 010-5555-6666',
      year: 2027,
      dedication: hostileInput,
    });
    expect(sanitized.year).toBe(2027);
    expect(sanitized.familyName).toContain('김씨네 가족');
    expect(sanitized.familyName).not.toContain('구독');
    expect(sanitized.familyName).not.toContain('010-5555-6666');
    expect(auditMilestoneCoverCopy(sanitized)).toEqual({passed: true, hits: []});

    // 이모지 반복 절단 시 서로게이트 쌍이 반으로 잘리지 않음 확인
    const emojiSpec = buildMilestoneBookletCoverSpec('birthday', {
      dedication: `엄마 생신 축하드려요 ${'🌸'.repeat(80)}`,
      year: 2027,
    });
    expect(auditMilestoneCoverCopy(emojiSpec)).toEqual({passed: true, hits: []});

    // 무효 연도(NaN / -1 / 99999) 동적 안전 정규화
    const safeYearSpec = buildMilestoneBookletCoverSpec('seollal', {
      year: Number.NaN,
      referenceDate: '2028-01-15',
    });
    expect(safeYearSpec.year).toBe(2028);

    // POD 규격(16쪽 A5 148x210mm + 3mm bleed + 20pt) 및 MagazineLayoutCore 직호환 검증
    expect(sanitized.podPrintMeta.pageCount).toBe(POD_A5_BLEED_SPEC.pageCount);
    expect(sanitized.podPrintMeta.trimWidthMm).toBe(POD_A5_BLEED_SPEC.trimWidthMm);
    expect(sanitized.podPrintMeta.trimHeightMm).toBe(POD_A5_BLEED_SPEC.trimHeightMm);
    expect(sanitized.podPrintMeta.bodyFontPt).toBe(20);

    const baseDoc = createDefaultMonthlyMagazine({familyName: '김씨네 가족'});
    const styledDoc = applyMilestoneCoverToMagazine(baseDoc, sanitized);
    expect(styledDoc.pages).toHaveLength(16);
    expect(styledDoc.pages[0].kind).toBe('cover');
    if (styledDoc.pages[0].kind === 'cover') {
      expect(styledDoc.pages[0].title).toBe(sanitized.title);
      expect(styledDoc.pages[0].milestoneCover?.milestoneId).toBe('parents_day');
      expect(styledDoc.pages[0].milestoneCover?.dedication).toBe(sanitized.dedication);
    }

    const podBundle = buildMonthlyMagazine16p({
      familyName: sanitized.familyName,
      issueLabel: sanitized.issueLabel,
      seasonId: sanitized.theme.seasonId,
      milestoneCover: sanitized.magazineCoverMeta,
      photos: [],
    });
    expect(podBundle.copyAudit.passed).toBe(true);
  });

  test('[W10-04] MilestoneCoverShowcase UI: 4대 기념일 칩(>=48dp, >=12dp 간격, flexWrap) · 한지 펼침 동적 방향 전환 · 20pt+/2.0x · TalkBack 독립 포커스', () => {
    const onOpen = jest.fn();
    const view = render(
      <MilestoneCoverShowcase
        familyName="김씨네 가족"
        referenceDate="2026-12-30"
        reduceMotionOverride={true}
        onOpenMilestoneBooklet={onOpen}
      />,
    );

    const ids: readonly MilestoneBookletId[] = ['seollal', 'parents_day', 'chuseok', 'birthday'];
    // 칩 행 flexWrap + gap >= 12dp 확인
    const chipRow = view.getByTestId('milestone-cover-chips');
    const chipRowStyle = flatStyle(chipRow.props.style);
    expect(chipRowStyle.flexWrap).toBe('wrap');
    expect(Number(chipRowStyle.gap)).toBeGreaterThanOrEqual(12);

    // 4개 칩 모두 48dp+ & TalkBack 독립 포커스 (조상 accessible={true} 0건)
    for (const id of ids) {
      const chip = view.getByTestId(`milestone-chip-${id}`);
      expect(Number(flatStyle(chip.props.style).minHeight)).toBeGreaterThanOrEqual(48);
      let parent = chip.parent;
      while (parent && parent.props?.testID === `milestone-chip-${id}`) {
        parent = parent.parent;
      }
      while (parent) {
        expect(parent.props?.accessible).not.toBe(true);
        parent = parent.parent;
      }
    }

    // 큰글씨 20pt+ & maxFontSizeMultiplier >= 2.0
    const titleNode = view.getByTestId('milestone-cover-card-title');
    expect(Number(flatStyle(titleNode.props.style).fontSize)).toBeGreaterThanOrEqual(20);
    expect(titleNode.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2.0);
    const dedNode = view.getByTestId('milestone-cover-card-dedication');
    expect(Number(flatStyle(dedNode.props.style).fontSize)).toBeGreaterThanOrEqual(20);
    expect(dedNode.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2.0);

    // 칩 전환: 설날 -> 추석(index 0 -> 2), 추석 표지 반영 확인
    fireEvent.press(view.getByTestId('milestone-chip-chuseok'));
    expect(view.getByTestId('milestone-cover-card-title').props.children).toContain('보름달 아래');
    const chuseokSurface = flatStyle(view.getByTestId('milestone-cover-card').props.style);
    expect(chuseokSurface.backgroundColor).toBe('#231D19');

    // "이 표지로 16쪽 소책자 펼쳐보기" 버튼 독립 포커스 & 콜백 전달 확인
    const openBtn = view.getByRole('button', {name: '이 표지로 16쪽 소책자 펼쳐보기'});
    expect(openBtn).toBeTruthy();
    expect(Number(flatStyle(openBtn.props.style).minHeight)).toBeGreaterThanOrEqual(48);
    fireEvent.press(openBtn);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen.mock.calls[0][0].milestoneId).toBe('chuseok');

    // 역방향 전환: 추석 -> 설날
    fireEvent.press(view.getByTestId('milestone-chip-seollal'));
    expect(view.getByTestId('milestone-cover-card-title').props.children).toContain('새해의 첫 장');
    view.unmount();
  });

  test('[W10-05] MilestoneCoverShowcase: OS reduceMotion 비동기 판정 전 Frame-0 Animated.timing 호출 0회 & reduceMotion=true 시 크로스페이드 폴백 + 언마운트 리스너 정리', async () => {
    let resolveReduce!: (val: boolean) => void;
    const pending = new Promise<boolean>(r => {
      resolveReduce = r;
    });
    const removeSpy = jest.fn();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(pending);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({remove: removeSpy} as never);
    const timingSpy = jest.spyOn(Animated, 'timing');

    const view = render(
      <MilestoneCoverShowcase
        familyName="김씨네 가족"
        referenceDate="2026-12-30"
        onOpenMilestoneBooklet={() => {}}
      />,
    );

    // Frame-0 (reduceMotion 판정 전): Animated.timing 호출 0회 (플래시 0건)
    expect(timingSpy).not.toHaveBeenCalled();

    // reduceMotion=true 응답 시 Reanimated 크로스페이드(수평·3D 회전 0)로 안전 안착
    await act(async () => {
      resolveReduce(true);
      await pending;
    });
    expect(view.getByTestId('milestone-cover-hanji-transition-reduced')).toBeTruthy();

    view.unmount();
    expect(removeSpy).toHaveBeenCalled();
  });

  test('[W10-06] End-to-End 실배선: ChildPrintStoreScreen 4대 기념일 선택 -> MagazineSpreadModal 1쪽 표지 실제 적용·렌더링', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const printStore = render(<ChildPrintStoreScreen syncAdapter={adapter} />);

    // 1) 추석(chuseok) 표지 선택 후 "이 표지로 16쪽 소책자 펼쳐보기" 클릭
    fireEvent.press(printStore.getByTestId('milestone-chip-chuseok'));
    fireEvent.press(printStore.getByTestId('milestone-open-booklet-btn'));

    // MagazineSpreadModal 이 Page 1 (1 / 16쪽)로 열리고 1쪽 표지에 추석 테마·제목·헌사 실제 반영
    expect(printStore.getByTestId('magazine-spread-modal')).toBeTruthy();
    expect(printStore.getByTestId('magazine-spread-indicator').props.children).toContain('1 / 16');
    const page1 = printStore.getByTestId('magazine-page-1');
    expect(flatStyle(page1.props.style).backgroundColor).toBe('#231D19');
    expect(printStore.getByTestId('magazine-cover-milestone-badge').props.children).toBe('추석 특별판');
    expect(printStore.getByTestId('magazine-cover-milestone-vertical').props.children).toBe('한가위 달빛');
    expect(printStore.getByTestId('magazine-cover-milestone-title').props.children).toContain(
      '보름달 아래',
    );
    expect(printStore.getByTestId('magazine-cover-milestone-dedication').props.children).toBeTruthy();

    // 2) 닫고 어버이날(parents_day)로 전환 후 다시 열기 -> 1쪽 표지 즉시 교체 반영
    fireEvent.press(printStore.getByTestId('magazine-spread-close'));
    fireEvent.press(printStore.getByTestId('milestone-chip-parents_day'));
    fireEvent.press(printStore.getByTestId('milestone-open-booklet-btn'));

    const page1Parents = printStore.getByTestId('magazine-page-1');
    expect(flatStyle(page1Parents.props.style).backgroundColor).toBe('#F5EFE6');
    expect(printStore.getByTestId('magazine-cover-milestone-badge').props.children).toBe(
      '어버이날 특별판',
    );
    expect(printStore.getByTestId('magazine-cover-milestone-title').props.children).toContain(
      '고마운 마음을 한 권에 담아',
    );

    printStore.unmount();
  });

  test('[W10-07] ParentStack 무상업 방화벽 BFS 0 violations · 금지어 38종/구독/매월/양장본/프리뷰/! 0건 · 4대 표지 WCAG AAA & SC 1.4.11 전수 PASS', () => {
    const forbiddenRe =
      /(?:milestoneBookletCovers|MilestoneCoverShowcase|ChildPrintStoreScreen|MagazineSpreadModal|ChildStack|ChildDigitalPassSheet|PaidSheet|IAP|PortOne|Billing|Purchase|Subscription|Paywall)/i;
    const resolveLocal = (fromFile: string, spec: string): string | null => {
      if (!spec.startsWith('.')) {
        return null;
      }
      const base = path.resolve(path.dirname(fromFile), spec);
      for (const cand of [
        base,
        `${base}.ts`,
        `${base}.tsx`,
        path.join(base, 'index.ts'),
        path.join(base, 'index.tsx'),
      ]) {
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
      const rel = path.relative(SRC_ROOT, file);
      if (forbiddenRe.test(rel)) {
        violations.push(rel);
      }
      const src = fs.readFileSync(file, 'utf8');
      for (const m of src.matchAll(/(?:import|export)\s+(?:type\s+)?[\s\S]*?from\s+['"]([^'"]+)['"]/g)) {
        const next = resolveLocal(file, m[1]);
        if (next && !visited.has(next)) {
          queue.push(next);
        }
      }
    }
    expect(violations).toEqual([]);

    // 신규/수정 파일 금지어·감탄부호·1px border 전수 검사
    const checkedFiles = [
      'shared/milestoneBookletCovers.ts',
      'features/home/MilestoneCoverShowcase.tsx',
      'features/home/ChildPrintStoreScreen.tsx',
      'ui/stageA/MagazineSpreadModal.tsx',
    ];
    for (const rel of checkedFiles) {
      const src = fs.readFileSync(path.join(SRC_ROOT, rel), 'utf8');
      const stripped = src
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1')
        .replace(/!==|!=/g, ' ');
      const audit = auditSundayStoryCopy(stripped);
      expect({rel, hits: audit.hits.filter(h => h !== '!')}).toEqual({rel, hits: []});
      expect({rel, words38: SUNDAY_FORBIDDEN_WORDS_38.filter(w => stripped.includes(w))}).toEqual({
        rel,
        words38: [],
      });
      expect({rel, koreanExcl: /[가-힣][^'"`\n<>]*!/.test(stripped)}).toEqual({
        rel,
        koreanExcl: false,
      });
      expect({rel, onePxBorder: /borderWidth:\s*1\b/.test(stripped)}).toEqual({
        rel,
        onePxBorder: false,
      });
    }

    // 4대 기념일 표지 WCAG AAA (>=7.0:1 텍스트) & SC 1.4.11 (>=3.0:1 비텍스트, 알파 합성 포함)
    for (const theme of MILESTONE_BOOKLET_COVERS) {
      const p = theme.palette;
      const textPairs: readonly [string, string, string][] = [
        ['titleInk on surface', p.titleInk, p.surface],
        ['titleInk on innerMat', p.titleInk, p.innerMat],
        ['bodyInk on surface', p.bodyInk, p.surface],
        ['bodyInk on innerMat', p.bodyInk, p.innerMat],
        ['accentInk on surface', p.accentInk, p.surface],
        ['accentInk on innerMat', p.accentInk, p.innerMat],
        ['sealInk on sealBg', p.sealInk, p.sealBg],
      ];
      for (const [label, fg, bg] of textPairs) {
        const cr = contrastRatio(fg, bg, 1);
        expect({id: theme.id, label, cr: Number(cr.toFixed(2)), pass: cr >= 7.0}).toEqual({
          id: theme.id,
          label,
          cr: expect.any(Number),
          pass: true,
        });
      }

      const uiPairs: readonly [string, string, string, number][] = [
        ['sealBg on surface', p.sealBg, p.surface, 1],
        ['spineAccent on surface', p.spineAccent, p.surface, 1],
        ['spineAccent alpha on surface', p.spineAccent, p.surface, p.ornamentAlpha],
        ['ornamentStroke alpha on surface', p.ornamentStroke, p.surface, p.ornamentAlpha],
        ['ornamentStroke alpha on innerMat', p.ornamentStroke, p.innerMat, p.ornamentAlpha],
      ];
      for (const [label, fg, bg, alpha] of uiPairs) {
        const cr = contrastRatio(fg, bg, alpha);
        expect({id: theme.id, label, cr: Number(cr.toFixed(2)), pass: cr >= 3.0}).toEqual({
          id: theme.id,
          label,
          cr: expect.any(Number),
          pass: true,
        });
      }
    }
  });

  test('[W10-08][H-1] 적대적 PII·제로폭·BOM·다중공백·엔대시·구두점/쿼리/이모지 URL·금지어 19종 우회 전수 차단 & sanitizer->audit 100% 수렴', () => {
    const bypassProbes: readonly {readonly label: string; readonly input: string; readonly mustNotContain: RegExp}[] = [
      {label: '공백 구분 주민번호', input: '주민 900101 1234567 입니다', mustNotContain: /900101\s*1234567/},
      {label: '공백 구분 외국인번호', input: '외국인 900101 5234567 입니다', mustNotContain: /900101\s*5234567/},
      {label: '엔대시 구분 주민번호', input: '주민 900101\u20131234567 입니다', mustNotContain: /900101.*1234567/},
      {label: 'ZWSP 삽입 전화번호', input: '전화 010\u200B1234\u200B5678', mustNotContain: /010.*1234.*5678/},
      {label: 'ZWSP 삽입 주민번호', input: '주민 900101\u200B-1234567 입니다', mustNotContain: /900101.*1234567/},
      {label: 'ZWSP 삽입 이메일', input: '메일 mom@naver\u200B.com', mustNotContain: /mom@naver/i},
      {label: 'ZWSP 삽입 금지어', input: '정기 구\u200B독 매\u200B월 양\u200B장본 프\u2060리뷰', mustNotContain: /구\u200B?독|매\u200B?월|양\u200B?장본|프\u2060?리뷰/},
      {label: 'ZWNJ/SoftHyphen 삽입 금지어', input: '안내 구\u200C독 매\u00AD월', mustNotContain: /구.*독|매.*월/},
      {label: 'BOM 삽입 전화번호', input: '전화 0\uFEFF10-1234-5678', mustNotContain: /0\s*10.*1234.*5678/},
      {label: '다중 공백 전화번호', input: '전화 010  1234  5678', mustNotContain: /010\s+1234\s+5678/},
      {label: '공백+하이픈 전화번호', input: '전화 010 - 1234 - 5678', mustNotContain: /010.*1234.*5678/},
      {label: '괄호 국제전화 +82(0)10', input: '전화 +82(0)10-1234-5678', mustNotContain: /82.*10.*1234.*5678/},
      {label: '다중 공백 카드번호', input: '카드 1234  5678  9012  3456', mustNotContain: /1234\s+5678\s+9012\s+3456/},
      {label: '느낌표 후속 콜론 도메인', input: '링크:foo.kr!', mustNotContain: /foo\.kr/i},
      {label: '쿼리 포함 bare 도메인', input: '확인 evil.com?a=1', mustNotContain: /evil\.com/i},
      {label: '이모지 후속 bare 도메인', input: '확인 evil.com🌸', mustNotContain: /evil\.com/i},
      {label: '단축 t.co 도메인', input: '단축 t.co/abc123', mustNotContain: /t\.co/i},
      {label: 'youtu.be 도메인', input: '영상 youtu.be/abc123', mustNotContain: /youtu\.be/i},
      {label: 'evil.ai 도메인', input: '방문 evil.ai/path', mustNotContain: /evil\.ai/i},
    ];

    for (const probe of bypassProbes) {
      // 1) 감사기가 원본 적대 입력을 반드시 탐지해야 함
      const rawAudit = auditMilestoneCoverCopy(probe.input);
      expect({label: probe.label, rawPassed: rawAudit.passed}).toEqual({
        label: probe.label,
        rawPassed: false,
      });

      // 2) 빌더가 정화한 출력은 원본 누출 패턴 0건 + 자체 감사기 100% PASS
      const spec = buildMilestoneBookletCoverSpec('seollal', {
        familyName: '김씨네 가족',
        dedication: probe.input,
        year: 2027,
      });
      expect({label: probe.label, leaked: probe.mustNotContain.test(spec.dedication), out: spec.dedication}).toEqual({
        label: probe.label,
        leaked: false,
        out: expect.any(String),
      });
      expect({label: probe.label, audit: auditMilestoneCoverCopy(spec)}).toEqual({
        label: probe.label,
        audit: {passed: true, hits: []},
      });
    }

    // 복합 이모지(ZWJ 가족 이모지) 정상 보존 확인
    const emojiSpec = buildMilestoneBookletCoverSpec('birthday', {
      dedication: '우리 가족 👨‍👩‍👧‍👦 건강하세요',
      year: 2027,
    });
    expect(emojiSpec.dedication).toContain('👨‍👩‍👧‍👦');
    expect(auditMilestoneCoverCopy(emojiSpec)).toEqual({passed: true, hits: []});
  });

  test('[W10-09][M-1] FALLBACK_SAFE_DATE 하드코딩 2026 제거: 2028년 동적 시계 기준 null/무효 날짜 폴백이 2028년 반환', () => {
    const mockNow2028 = Date.UTC(2028, 6, 15, 3, 0, 0); // 2028-07-15 KST
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(mockNow2028);
    try {
      const recNull = recommendUpcomingMilestone(null);
      expect(recNull.usedFallbackDate).toBe(true);
      expect(recNull.referenceYear).toBe(2028);
      expect(recNull.referenceMonth).toBe(7);
      expect(recNull.targetYear).toBe(2028);
      expect(recNull.milestoneId).toBe('chuseok');

      const recInvalid = recommendUpcomingMilestone('invalid-date');
      expect(recInvalid.usedFallbackDate).toBe(true);
      expect(recInvalid.referenceYear).toBe(2028);

      const recHuge = recommendUpcomingMilestone(1e16);
      expect(recHuge.usedFallbackDate).toBe(true);
      expect(recHuge.referenceYear).toBe(2028);

      const specNull = buildMilestoneBookletCoverSpec('seollal', {referenceDate: null});
      expect(specNull.year).toBe(2028);

      // 선택적 now 주입으로도 동적 기준 시계 지정 가능
      const recInjected = recommendUpcomingMilestone('2026-02-29', {
        now: Date.UTC(2029, 3, 10, 3, 0, 0),
      });
      expect(recInjected.usedFallbackDate).toBe(true);
      expect(recInjected.referenceYear).toBe(2029);
      expect(recInjected.milestoneId).toBe('parents_day');
    } finally {
      nowSpy.mockRestore();
    }

    // 소스 내 하드코딩된 FALLBACK_SAFE_DATE 2026 제거 확인
    const engineSrc = fs.readFileSync(path.join(SRC_ROOT, 'shared/milestoneBookletCovers.ts'), 'utf8');
    expect(engineSrc).not.toMatch(/FALLBACK_SAFE_DATE\s*=\s*\{\s*year:\s*2026/);
  });

  test('[W10-10][M-2] MagazineSpreadModal 1쪽 표지 folioTop: flexWrap: wrap 및 자식 텍스트 flexShrink: 1로 360dp/1.5x 가로 오버플로우 0건', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const printStore = render(<ChildPrintStoreScreen syncAdapter={adapter} />);

    fireEvent.press(printStore.getByTestId('milestone-chip-chuseok'));
    fireEvent.press(printStore.getByTestId('milestone-open-booklet-btn'));

    const folioTop = printStore.getByTestId('magazine-folio-top-1');
    expect(flatStyle(folioTop.props.style).flexWrap).toBe('wrap');

    const folioLabel = printStore.getByTestId('magazine-folio-label-1');
    const folioPage = printStore.getByTestId('magazine-folio-page-1');
    expect(flatStyle(folioLabel.props.style).flexShrink).toBe(1);
    expect(flatStyle(folioPage.props.style).flexShrink).toBe(1);

    printStore.unmount();
  });

  test('[W10-11][L-1][L-2] 세로 낙관 인장(sealStamp)·정직한 타이포 orientation & 12월 기준 전 4대 기념일 차기 연도 일관성', () => {
    // L-1: 모든 테마가 1줄 정사각 낙관(sealStamp · 억지 줄바꿈 0건)과 정직한 horizontal large-print orientation 정의
    for (const theme of MILESTONE_BOOKLET_COVERS) {
      expect(theme.typography.orientation).toBe('editorial-large-print-with-vertical-seal');
      expect(theme.sealStamp).not.toContain('\n');
      expect(theme.sealStamp.length).toBe(2);
    }

    // L-2: 2026-12-30 기준 이미 지난 설날·어버이날·추석 및 연말 생신 모두 차기 2027년으로 일관 표시
    expect(resolveTargetYearForMilestone('seollal', '2026-12-30')).toBe(2027);
    expect(resolveTargetYearForMilestone('parents_day', '2026-12-30')).toBe(2027);
    expect(resolveTargetYearForMilestone('chuseok', '2026-12-30')).toBe(2027);
    expect(resolveTargetYearForMilestone('birthday', '2026-12-30')).toBe(2027);

    // 2026-06-15 기준 이미 지난 설날·어버이날은 2027년, 다가올 추석·생신은 2026년
    expect(resolveTargetYearForMilestone('seollal', '2026-06-15')).toBe(2027);
    expect(resolveTargetYearForMilestone('parents_day', '2026-06-15')).toBe(2027);
    expect(resolveTargetYearForMilestone('chuseok', '2026-06-15')).toBe(2026);
    expect(resolveTargetYearForMilestone('birthday', '2026-06-15')).toBe(2026);

    // MilestoneCoverShowcase UI에서 12월 기준 4대 기념일 전환 시 모두 2027년으로 일관 렌더링 + 세로 낙관 렌더 확인
    const view = render(
      <MilestoneCoverShowcase
        familyName="김씨네 가족"
        referenceDate="2026-12-30"
        reduceMotionOverride={true}
        onOpenMilestoneBooklet={() => {}}
      />,
    );
    expect(view.getByTestId('milestone-cover-vertical-seal')).toBeTruthy();
    for (const id of ['seollal', 'parents_day', 'chuseok', 'birthday'] as const) {
      fireEvent.press(view.getByTestId(`milestone-chip-${id}`));
      expect(view.getByTestId('milestone-cover-issue-line').props.children).toContain('2027년');
    }
    view.unmount();
  });
});

export {};
