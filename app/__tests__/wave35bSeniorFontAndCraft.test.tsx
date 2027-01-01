import React from 'react';
import {AccessibilityInfo, Platform, StyleSheet} from 'react-native';
import {act, fireEvent, render, waitFor, within} from '@testing-library/react-native';
import {
  FOUR_SEASON_FAMILY_LETTERS,
  FOUR_SEASON_SUNDAY_ARCHIVE,
} from '../src/data/fourSeasonFamilySeed';
import {GHDS_COLORS} from '../src/design-system';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {StandByDeskFrameView} from '../src/features/frame/StandByDeskFrameView';
import {ChildAlbumScreen} from '../src/features/home/ChildAlbumScreen';
import {ChildHome} from '../src/features/home/ChildHome';
import {ChildPrintStoreScreen} from '../src/features/home/ChildPrintStoreScreen';
import {FamilySeasonalCalendarSection} from '../src/features/home/FamilySeasonalCalendarSection';
import {SundayInterviewScreen} from '../src/features/interview/SundayInterviewScreen';
import {RoleSelect, resetFirstScreenMotion} from '../src/features/link/RoleSelect';
import {createFamilySyncAdapter} from '../src/features/sync/familySyncAdapter';
import {AppRoot} from '../src/app/AppRoot';
import {finishFlight} from '../src/app/splash';
import {createFakeApi} from '../src/features/fakeApi';
import {auditFamilyCalendarCopy} from '../src/shared/familySeasonalCalendar';
import {
  applyMilestoneCoverToMagazine,
  buildMilestoneBookletCoverSpec,
} from '../src/shared/milestoneBookletCovers';
import {buildMonthlyMagazine} from '../src/shared/magazineLayoutCore';
import {buildSundayChapterBookPreview} from '../src/shared/sundayStoryEngine';
import {computeFamilySealCelebration} from '../src/shared/tactileStaging';
import {WORD_JOINER} from '../src/ui/koreanText';
import {MagazineSpreadModal} from '../src/ui/stageA/MagazineSpreadModal';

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

const RN = require('react-native');
const SRC_ROOT = path.resolve(__dirname, '../src');

const flat = (style: unknown): Record<string, any> =>
  (StyleSheet.flatten(typeof style === 'function' ? style({pressed: false}) : style) ?? {}) as Record<
    string,
    any
  >;

const mockDims = (width: number, height: number, fontScale: number) =>
  jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({
    width,
    height,
    scale: 2.625,
    fontScale,
  });

const DEC_2026_KST_MS = Date.UTC(2026, 11, 29, 3, 0, 0);

describe('Wave 3.5B — 1.5x ~ 2.0x 시니어 대형 폰트 전 화면 철벽 방어', () => {
  beforeEach(() => {
    resetFirstScreenMotion();
    finishFlight();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test.each([1.5, 2.0])(
    '[W35B-FONT-01] RoleSelect(%sx): 단정 2버튼(어르신 화면 열기 64dp/20pt+ · 자녀 화면 열기 60dp+) 유지 및 중복 탐색 링크 0건',
    fontScale => {
      mockDims(360, 780, fontScale);
      const view = render(<RoleSelect onChoose={jest.fn()} />);

      const startParent = view.getByTestId('onboarding-start-parent');
      expect(flat(startParent.props.style).minHeight).toBeGreaterThanOrEqual(64);
      const startParentLabel = view.getByText('어르신 화면 열기');
      expect(flat(startParentLabel.props.style).fontSize).toBeGreaterThanOrEqual(20);

      const startChild = view.getByTestId('onboarding-start-child');
      expect(flat(startChild.props.style).minHeight).toBeGreaterThanOrEqual(60);
      expect(view.queryByTestId('onboarding-explore-btn')).toBeNull();
      expect(view.queryByTestId('onboarding-explore-child-btn')).toBeNull();
      view.unmount();
    },
  );

  test.each([1.5, 2.0])(
    '[W35B-FONT-02] ParentLivingFrameScreen(%sx): 반응형 히어로 + 1.5x 2열 보조 유지 / 2.0x 풀폭 적층(20pt+/56dp+ · 겹침 0px)',
    fontScale => {
      mockDims(360, 780, fontScale);
      const view = render(
        <ParentLivingFrameScreen
          entries={FOUR_SEASON_FAMILY_LETTERS}
          onOpenStandBy={jest.fn()}
          onOpenSettings={jest.fn()}
          onSwitchToChild={jest.fn()}
        />,
      );
      try {
        // v4.1 P0-2: 2.0x에서도 인물 사진 압착 방지(>= 300dp) + 안전 스크롤 보존
        const photoStyle = flat(view.getByTestId('living-frame-photo').props.style);
        expect(photoStyle.height).toBeGreaterThanOrEqual(300);
        expect(photoStyle.height).toBeLessThanOrEqual(380);

        // v4.1 P0-3: 1.45x 이상 풀폭 적층으로 1.5x/2.0x 모두 넉넉한 터치 여백 보장
        const gestureBarStyle = flat(view.getByTestId('living-frame-gesture-bar').props.style);
        expect(gestureBarStyle.flexDirection).toBe(fontScale >= 1.45 ? 'column' : 'row');

        for (const id of ['living-frame-heart-btn', 'living-frame-reply-btn']) {
          const btnStyle = flat(view.getByTestId(id).props.style);
          expect(btnStyle.minHeight).toBeGreaterThanOrEqual(56);
          if (fontScale >= 1.45) {
            expect(btnStyle.width).toBe('100%');
          }
        }

        // 마음 전하기 토글 시에도 배너와 히어로가 안전하게 수용된다
        fireEvent.press(view.getByTestId('living-frame-heart-btn'));
        expect(view.getByTestId('living-frame-heart-echo')).toBeTruthy();
        const heartLabel = view.getByText('마음 전함');
        expect(flat(heartLabel.props.style).fontSize).toBeGreaterThanOrEqual(20);
        const photoAfter = flat(view.getByTestId('living-frame-photo').props.style);
        expect(photoAfter.height).toBeGreaterThanOrEqual(fontScale >= 1.8 ? 300 : 264);
        expect(photoAfter.height).toBeLessThanOrEqual(340);
      } finally {
        view.unmount();
      }
    },
  );

  test.each([1.5, 2.0])(
    '[W35B-FONT-03] StandByDeskFrameView(%sx): 야간 대형 시계 maxFontSizeMultiplier<=1.15 + 사진/하단 3버튼 안전 적응',
    fontScale => {
      mockDims(360, 780, fontScale);
      const view = render(
        <StandByDeskFrameView
          entries={FOUR_SEASON_FAMILY_LETTERS}
          initialIndex={0}
          clockLabel="오후 10:18"
          onExitStandBy={jest.fn()}
        />,
      );

      const clockNode = view.getByTestId('standby-clock');
      expect(clockNode.props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.15);

      const photoStyle = flat(view.getByTestId('standby-photo').props.style);
      expect(photoStyle.height).toBeLessThanOrEqual(fontScale >= 1.8 ? 220 : 256);

      const belowRowStyle = flat(view.getByTestId('standby-below-row').props.style);
      expect(belowRowStyle.flexDirection).toBe('column');
      for (const id of ['standby-prev', 'standby-hide-controls', 'standby-next']) {
        const btnStyle = flat(view.getByTestId(id).props.style);
        expect(btnStyle.width).toBe('100%');
        expect(btnStyle.minHeight).toBeGreaterThanOrEqual(58);
      }
      view.unmount();
    },
  );

  test.each([1.5, 2.0])(
    '[W35B-FONT-04] SundayInterviewScreen(%sx): 4계절 칩·질문 이동 버튼 풀폭 적층(58dp+) + 컴팩트 사진 + 녹음 CTA 64dp 유지',
    fontScale => {
      mockDims(360, 780, fontScale);
      const view = render(<SundayInterviewScreen initialWeek={11} onBack={jest.fn()} />);

      const chapterGridStyle = flat(view.getByTestId('sunday-chapter-grid').props.style);
      expect(chapterGridStyle.flexDirection).toBe('column');
      for (const chId of [1, 2, 3, 4]) {
        const chipStyle = flat(view.getByTestId(`sunday-chapter-${chId}`).props.style);
        expect(chipStyle.width).toBe('100%');
        expect(chipStyle.minHeight).toBeGreaterThanOrEqual(58);
      }

      // [H-01] 상단 장식 사진 제거 → 녹음 CTA 1st-fold 안착
      expect(view.queryByTestId('sunday-editorial-photo')).toBeNull();

      const navStyle = flat(view.getByTestId('sunday-next-week').props.style);
      expect(navStyle.width).toBe('100%');
      expect(navStyle.minHeight).toBeGreaterThanOrEqual(58);

      const recordStyle = flat(view.getByTestId('sunday-start-record').props.style);
      expect(recordStyle.minHeight).toBeGreaterThanOrEqual(64);
      view.unmount();
    },
  );

  test.each([
    [360, 740, 1.5, 1.35],
    [320, 640, 2.0, 1.2],
  ])(
    '[W35B-FONT-05] ConnectScreen(%ix%i @ %sx): 6자리 코드 칸 확대 상한(<=%s) + 붙여넣기 58dp+ + 키패드 64dp 유지',
    async (width, height, fontScale, expectedMaxScale) => {
      mockDims(width, height, fontScale);
      const view = render(<AppRoot api={createFakeApi()} role="parent" />);
      await waitFor(() => expect(view.getByTestId('connect-paste-toggle')).toBeTruthy());

      // 1자리 입력 후 입력 칸 확대 상한 확인
      fireEvent.press(view.getByLabelText('숫자 4'));
      const cellText = view.getByTestId('code-cell-text-0');
      expect(cellText.props.maxFontSizeMultiplier).toBeLessThanOrEqual(expectedMaxScale);
      expect(flat(cellText.props.style).fontSize).toBe(34);

      const pasteToggle = view.getByTestId('connect-paste-toggle');
      expect(flat(pasteToggle.props.style).minHeight).toBeGreaterThanOrEqual(58);

      const keyZero = view.getByLabelText('숫자 0');
      expect(flat(keyZero.props.style).minHeight).toBeGreaterThanOrEqual(64);
      view.unmount();
    },
  );
});

describe('Wave 3.5B — 16쪽 한지 소책자(MagazineSpreadModal) p.1 표지 ~ p.15 일요 구술 ~ p.16 판권 완주', () => {
  test('[W35B-MAG-01] 4대 기념일 p.1 표지 + 4계절 11장 사진/음성 QR + p.15 일요 구술 + p.16 판권 전 8펼침면 완주 및 Android keepAllChildren', () => {
    const preview = buildSundayChapterBookPreview(FOUR_SEASON_SUNDAY_ARCHIVE, {
      selectedWeek: 11,
      familyName: '박영자 어머니 가족',
      issueLabel: '2026년 12월호',
      photos: FOUR_SEASON_FAMILY_LETTERS,
    });
    const seollalCover = buildMilestoneBookletCoverSpec('seollal', {
      familyName: '박영자 어머니 가족',
      year: 2027,
    });
    const fullDoc = applyMilestoneCoverToMagazine(preview.magazineDocument, seollalCover);

    expect(fullDoc.pages).toHaveLength(16);
    expect(fullDoc.photoCount).toBe(11);
    // 11장 사진 음성 QR + p.15 일요 구술 QR = 12개
    expect(fullDoc.qrUrls).toHaveLength(12);

    const origOs = Platform.OS;
    try {
      Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});

      const modal = render(
        <MagazineSpreadModal
          visible
          document={fullDoc}
          initialSpreadIndex={0}
          onClose={jest.fn()}
        />,
      );

      const stripWj = (v: unknown) => String(v).replace(new RegExp(WORD_JOINER, 'g'), '');

      // Page 1 (1 / 16쪽): 선택된 설날 한지 표지 + 하단 쪽번호 (모바일 1쪽 풀 뷰, 2쪽 클리핑 0px)
      expect(stripWj(modal.getByTestId('magazine-spread-indicator').props.children)).toContain(
        '1 / 16',
      );
      expect(modal.getByTestId('magazine-page-1')).toBeTruthy();
      expect(modal.getByTestId('magazine-cover-milestone-title')).toBeTruthy();
      expect(modal.getByTestId('magazine-cover-milestone-dedication')).toBeTruthy();
      expect(modal.getByTestId('magazine-cover-edition-mark')).toBeTruthy();
      expect(modal.getByTestId('magazine-cover-colophon')).toBeTruthy();
      expect(modal.getByTestId('magazine-folio-bottom-1')).toBeTruthy();
      expect(String(modal.getByTestId('magazine-cover-milestone-title').props.children)).toContain(
        WORD_JOINER,
      );

      // Page 2 (2 / 16쪽): 차례 + 함께한 가족
      fireEvent.press(modal.getByTestId('magazine-spread-next'));
      expect(modal.getByTestId('magazine-page-2')).toBeTruthy();
      expect(modal.getByTestId('magazine-folio-bottom-2')).toBeTruthy();

      // Page 3 ~ 14: 4계절 11장 가족 사진 + 음성 QR 전수 확인
      let seenPhotoSlots = 0;
      let seenPhotoQrs = 0;
      for (let pageNum = 3; pageNum <= 14; pageNum += 1) {
        fireEvent.press(modal.getByTestId('magazine-spread-next'));
        expect(modal.getByTestId(`magazine-page-${pageNum}`)).toBeTruthy();
        expect(modal.getByTestId(`magazine-folio-bottom-${pageNum}`)).toBeTruthy();

        const slots = modal.queryAllByTestId(/^magazine-photo-slot-/);
        const qrs = modal.queryAllByTestId(/^magazine-qr-/);
        seenPhotoSlots += slots.length;
        seenPhotoQrs += qrs.length;
      }
      expect(seenPhotoSlots).toBe(11);
      expect(seenPhotoQrs).toBe(11);

      // Page 15: 일요 구술 대표 이야기
      fireEvent.press(modal.getByTestId('magazine-spread-next'));
      expect(stripWj(modal.getByTestId('magazine-spread-indicator').props.children)).toContain(
        '15 / 16',
      );
      expect(modal.getByTestId('magazine-p15-sunday-story')).toBeTruthy();
      expect(modal.getByTestId('magazine-qr-sunday-story')).toBeTruthy();
      expect(modal.getByTestId('magazine-sunday-season-tag')).toBeTruthy();
      expect(modal.getByTestId('magazine-folio-bottom-15')).toBeTruthy();

      // Page 16: 가족 판권 콜로폰
      fireEvent.press(modal.getByTestId('magazine-spread-next'));
      expect(stripWj(modal.getByTestId('magazine-spread-indicator').props.children)).toContain(
        '16 / 16',
      );
      expect(modal.getByTestId('magazine-p16-colophon')).toBeTruthy();
      expect(modal.getByTestId('magazine-p16-colophon-box')).toBeTruthy();
      expect(modal.getByTestId('magazine-folio-bottom-16')).toBeTruthy();
      expect(modal.getByTestId('magazine-spread-next').props.accessibilityState?.disabled).toBe(
        true,
      );

      // 모달 내부 중복 '총 16쪽' 미노출 및 금지어/감탄부호 0건
      expect(modal.queryByText(/총 16쪽/)).toBeNull();
      const allTexts = modal.UNSAFE_root
        .findAll(n => typeof n.type === 'string' && typeof n.props.children === 'string')
        .map(n => String(n.props.children).replace(new RegExp(WORD_JOINER, 'g'), ''))
        .join(' ');
      expect(auditFamilyCalendarCopy(allTexts).hits).toEqual([]);
      modal.unmount();
    } finally {
      Object.defineProperty(Platform, 'OS', {value: origOs, configurable: true});
    }
  });
});

describe('Wave 3.5B — 자녀 홈 한지 인장 확인 & 계절 달력 4계절 비공백 검증', () => {
  test('[W35B-CHILD-01] ChildHome: "엄마 액자에 올리기" -> WarmSealCelebrationBanner(letter_sent) + 1탭 부모님 액자 전환 승격', async () => {
    const sealSpec = computeFamilySealCelebration('letter_sent', false);
    expect(sealSpec.kind).toBe('letter_sent');
    expect(auditFamilyCalendarCopy(`${sealSpec.title} ${sealSpec.subtitle}`).hits).toEqual([]);

    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
    });
    const onSwitchToParent = jest.fn();
    const view = render(<ChildHome syncAdapter={adapter} onSwitchToParent={onSwitchToParent} />);

    // 올리기 전에는 인장 확인 배너 미노출
    expect(view.queryByTestId('child-home-upload-seal-banner')).toBeNull();
    expect(view.queryByTestId('child-home-upload-confirmation')).toBeNull();

    // "엄마 액자에 올리기" 탭
    await act(async () => {
      fireEvent.press(view.getByTestId('child-home-submit-btn'));
    });

    await waitFor(() => expect(view.getByTestId('child-home-upload-seal-banner')).toBeTruthy());
    expect(view.getByTestId('child-home-upload-confirmation')).toBeTruthy();
    expect(view.getByTestId('child-home-sent-notice')).toBeTruthy();
    expect(view.getByTestId('child-home-switch-parent-guide')).toBeTruthy();

    // 1탭 부모님 액자 전환 버튼이 강조 캡슐(wax)로 승격되어 바로 연결된다
    const switchBtn = view.getByTestId('child-home-switch-parent-btn');
    expect(flat(switchBtn.props.style).backgroundColor).toBe(GHDS_COLORS.hanji.accentPrimary);
    expect(flat(switchBtn.props.style).minHeight).toBeGreaterThanOrEqual(58);
    fireEvent.press(switchBtn);
    expect(onSwitchToParent).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  test('[W35B-CAL-01] FamilySeasonalCalendarSection: 4계절(봄/여름/가을/겨울) 탭 전환 시 빈 계절 0개 & 한지 톤 리프트 카드로 사진·일요 구술 수 즉각 표시', () => {
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
    });
    const view = render(
      <FamilySeasonalCalendarSection syncAdapter={adapter} referenceNowMs={DEC_2026_KST_MS} />,
    );

    const expectedBySeason = [
      {id: 'spring', photo: '사진 2장', sunday: '일요 구술 2편'},
      {id: 'summer', photo: '사진 1장', sunday: '일요 구술 1편'},
      {id: 'autumn', photo: '사진 2장', sunday: '일요 구술 1편'},
      {id: 'winter', photo: '사진 6장', sunday: '일요 구술 1편'},
    ] as const;

    for (const expected of expectedBySeason) {
      fireEvent.press(view.getByTestId(`seasonal-calendar-season-${expected.id}`));
      const seasonCard = view.getByTestId('seasonal-calendar-active-season-card');
      expect(flat(seasonCard.props.style).backgroundColor).toBe(GHDS_COLORS.hanji.bgPrimary);
      expect(view.getByTestId('seasonal-calendar-season-photo-count').props.children).toBe(
        expected.photo,
      );
      expect(view.getByTestId('seasonal-calendar-season-sunday-count').props.children).toBe(
        expected.sunday,
      );
      // 선택된 대표 월도 0장 빈 달이 아닌 사진·이야기 수록 달로 즉시 정착
      expect(String(view.getByTestId('seasonal-calendar-curated-count').props.children)).not.toBe(
        '16쪽 중 0쪽 구성됨',
      );
    }
    view.unmount();
  });
});

describe('Wave 3.5B — ParentStack 무상업 방화벽(BFS) 0건 불변식', () => {
  test('[W35B-BFS-01] ParentStack 정적 import 그래프에서 상업·결제·자녀스택 침투 0건', () => {
    const entry = path.join(SRC_ROOT, 'app/ParentStack.tsx');
    const visited = new Set<string>();
    const queue = [entry];
    const violations: string[] = [];

    const FORBIDDEN_MOD =
      /(?:ChildStack|ChildHome|ChildAlbumScreen|ChildPrintStoreScreen|ChildDigitalPassSheet|ChildPgPolicyScreen|MilestoneCoverShowcase|FamilySeasonalCalendarSection|MagazineSpreadModal|PaidSheet|Billing|IAP|Purchase|Subscription)/i;
    const SPEC_RE =
      /(?:^|[;\n])\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|\brequire\(\s*['"]([^'"]+)['"]\s*\)/g;

    const resolveLocal = (fromFile: string, spec: string): string | null => {
      const base = path.resolve(path.dirname(fromFile), spec);
      for (const c of [
        base,
        `${base}.ts`,
        `${base}.tsx`,
        path.join(base, 'index.ts'),
        path.join(base, 'index.tsx'),
      ]) {
        if (fs.existsSync(c) && fs.statSync(c).isFile()) {
          return c;
        }
      }
      return null;
    };

    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (visited.has(cur)) {
        continue;
      }
      visited.add(cur);
      const rel = path.relative(SRC_ROOT, cur);
      if (FORBIDDEN_MOD.test(rel)) {
        violations.push(`module:${rel}`);
      }
      const code = fs
        .readFileSync(cur, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1');
      for (const m of code.matchAll(SPEC_RE)) {
        const spec = m[1] ?? m[2];
        if (!spec) {
          continue;
        }
        if (FORBIDDEN_MOD.test(spec)) {
          violations.push(`${rel}->${spec}`);
        }
        if (spec.startsWith('.')) {
          const target = resolveLocal(cur, spec);
          if (target && !visited.has(target)) {
            queue.push(target);
          }
        }
      }
    }

    expect(visited.size).toBeGreaterThan(10);
    expect(violations).toEqual([]);
  });
});

describe('Wave 3.5B-QA Fail-Before-Fix Regression (H-01, M-01, M-02, L-01, L-02)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('[W35B-QA-H01] 실제 오늘 날짜(2027-01-01 KST) 및 1~2월 겨울 구간에서도 4계절 0-빈계절 & 초기 선택 월 비공백', () => {
    const JAN_2027_KST_MS = Date.UTC(2027, 0, 1, 3, 0, 0);
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
    });
    const view = render(
      <FamilySeasonalCalendarSection syncAdapter={adapter} referenceNowMs={JAN_2027_KST_MS} />,
    );

    // 1) 초기 마운트(2027-01-01): 기본 활성 겨울 계절이 0장이 아니라 6장·1편으로 채워지고 초기 월도 빈 1월이 아닌 12월로 정착
    expect(view.getByTestId('seasonal-calendar-season-photo-count').props.children).toBe(
      '사진 6장',
    );
    expect(view.getByTestId('seasonal-calendar-season-sunday-count').props.children).toBe(
      '일요 구술 1편',
    );
    expect(String(view.getByTestId('seasonal-calendar-curated-count').props.children)).not.toBe(
      '16쪽 중 0쪽 구성됨',
    );

    // 2) 2027-01-01 기준 4계절 전부 전환 시 빈 계절 0개
    const expectedBySeason = [
      {id: 'spring', photo: '사진 2장', sunday: '일요 구술 2편'},
      {id: 'summer', photo: '사진 1장', sunday: '일요 구술 1편'},
      {id: 'autumn', photo: '사진 2장', sunday: '일요 구술 1편'},
      {id: 'winter', photo: '사진 6장', sunday: '일요 구술 1편'},
    ] as const;

    for (const expected of expectedBySeason) {
      fireEvent.press(view.getByTestId(`seasonal-calendar-season-${expected.id}`));
      expect(view.getByTestId('seasonal-calendar-season-photo-count').props.children).toBe(
        expected.photo,
      );
      expect(view.getByTestId('seasonal-calendar-season-sunday-count').props.children).toBe(
        expected.sunday,
      );
      expect(String(view.getByTestId('seasonal-calendar-curated-count').props.children)).not.toBe(
        '16쪽 중 0쪽 구성됨',
      );
    }
    view.unmount();
  });

  test('[W35B-QA-M01] ChildHome: 화면 레벨 useResolvedReduceMotion 선해소로 첫 마운트 역팝 플래시 0건 + 연타 중복 전송 방지 + reduceMotion=true 종이꽃 0개', async () => {
    // 1) 소스 레벨에서 ChildHome이 useResolvedReduceMotion을 선해소해 WarmSealCelebrationBanner에 reduceMotionOverride 전달 확인
    const childHomeSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'features/home/ChildHome.tsx'),
      'utf8',
    );
    expect(childHomeSrc).toMatch(/useResolvedReduceMotion/);
    expect(childHomeSrc).toMatch(
      /testID="child-home-upload-seal-banner"[\s\S]*?reduceMotionOverride=\{/,
    );

    // 2) reduceMotion=true 환경에서 업로드 시 첫 마운트부터 종이꽃 0개 & 인플라이트 연타 중복 전송 차단
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
    });
    let resolvePendingSend: (() => void) | null = null;
    const origSend = adapter.sendFamilyLetter.bind(adapter);
    const sendSpy = jest.spyOn(adapter, 'sendFamilyLetter').mockImplementation(async input => {
      await new Promise<void>(resolve => {
        resolvePendingSend = resolve;
      });
      return origSend(input);
    });

    const view = render(<ChildHome syncAdapter={adapter} onSwitchToParent={jest.fn()} />);
    // 화면 마운트 시 useResolvedReduceMotion 선해소 완료 대기
    await act(async () => {
      await Promise.resolve();
    });

    // 인플라이트 연타 2회 -> sendFamilyLetter는 정확히 1회만 호출되어야 한다
    act(() => {
      fireEvent.press(view.getByTestId('child-home-submit-btn'));
      fireEvent.press(view.getByTestId('child-home-submit-btn'));
    });
    expect(sendSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolvePendingSend?.();
      await Promise.resolve();
    });

    await waitFor(() => expect(view.getByTestId('child-home-upload-seal-banner')).toBeTruthy());
    // reduceMotion=true가 첫 프레임부터 전달되어 종이꽃 0개
    expect(view.queryByTestId('child-home-upload-seal-banner-petal-0')).toBeNull();
    view.unmount();
  });

  test('[W35B-QA-M02] MagazineSpreadModal p.2 참여자·장수가 p.3-13 실사진(11장·막내 지은·손자 민준)과 100% 일치 & ChildAlbumScreen 동일 배선', () => {
    const preview = buildSundayChapterBookPreview(FOUR_SEASON_SUNDAY_ARCHIVE, {
      selectedWeek: 11,
      familyName: '박영자 어머니 가족',
      issueLabel: '2026년 12월호',
      photos: FOUR_SEASON_FAMILY_LETTERS,
    });
    const tocPage = preview.magazineDocument.pages[1];
    expect(tocPage.kind).toBe('toc');
    if (tocPage.kind === 'toc') {
      const names = tocPage.participants.map(p => `${p.roleLabel} ${p.name}`);
      expect(names).toContain('막내 지은');
      expect(names).toContain('손자 민준');
      expect(names).not.toContain('며느리 지은');
      expect(names).not.toContain('손자 서준');
      const totalListedPhotos = tocPage.participants.reduce((sum, p) => {
        const m = p.contributionNote?.match(/사진\s*(\d+)장/);
        return sum + (m ? Number(m[1]) : 0);
      }, 0);
      expect(totalListedPhotos).toBe(11);
    }

    // ChildAlbumScreen & ChildPrintStoreScreen 모두 4계절 11장 실사진을 소책자 모달에 동일 배선
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
    });
    const album = render(<ChildAlbumScreen syncAdapter={adapter} />);
    fireEvent.press(album.getByTestId('child-album-open-p15-preview'));
    // p.15(15/16쪽)에서 13번 이전 -> p.2(2/16쪽) 차례 검증
    for (let i = 0; i < 13; i += 1) {
      fireEvent.press(album.getByTestId('magazine-spread-prev'));
    }
    expect(album.getByText('가족 사진과 목소리 편지 (11장)')).toBeTruthy();
    expect(album.getByText('막내 지은')).toBeTruthy();
    expect(album.getByText('손자 민준')).toBeTruthy();
    expect(album.queryByText('손자 서준')).toBeNull();
    album.unmount();

    const printStore = render(<ChildPrintStoreScreen syncAdapter={adapter} />);
    fireEvent.press(printStore.getByTestId('print-open-spread-preview'));
    // [H-02] p.1(1/16쪽)에서 1번 다음 -> p.2(2/16쪽) 차례 검증
    fireEvent.press(printStore.getByTestId('magazine-spread-next'));
    expect(printStore.getByText('가족 사진과 목소리 편지 (11장)')).toBeTruthy();
    expect(printStore.getByText('막내 지은')).toBeTruthy();
    expect(printStore.queryByText('손자 서준')).toBeNull();
    printStore.unmount();
  });

  test('[W35B-QA-L01] StandByDeskFrameView(1.5x): 하단 3버튼 OLED 무테 bgSecondary 톤 리프트 & 20pt 어르신 텍스트 대칭 승격', () => {
    mockDims(360, 780, 1.5);
    const view = render(
      <StandByDeskFrameView
        entries={FOUR_SEASON_FAMILY_LETTERS}
        initialIndex={0}
        clockLabel="오후 10:18"
        onExitStandBy={jest.fn()}
      />,
    );

    for (const id of ['standby-prev', 'standby-hide-controls', 'standby-next']) {
      const btnStyle = flat(view.getByTestId(id).props.style);
      expect(btnStyle.backgroundColor).toBe(GHDS_COLORS.nightOled.bgSecondary);
    }
    const standBySrc = fs.readFileSync(
      path.join(SRC_ROOT, 'features/frame/StandByDeskFrameView.tsx'),
      'utf8',
    );
    expect(standBySrc).not.toContain('borderColor:');
    const prevLabel = view.getByText('이전 사진');
    expect(flat(prevLabel.props.style).fontSize).toBeGreaterThanOrEqual(20);
    view.unmount();
  });

  test('[W35B-QA-L02] MagazineSpreadModal p.16 promiseCard 톤 리프트(bgSecondary) & scrollTo?. 방어 호출', () => {
    const modalSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'ui/stageA/MagazineSpreadModal.tsx'),
      'utf8',
    );
    expect(modalSrc).toMatch(/scrollRef\.current\?\.scrollTo\?\.\(/);
    const promiseCardBlock = modalSrc.match(/promiseCard:\s*\{[^}]*\}/)?.[0] ?? '';
    expect(promiseCardBlock).toContain('GHDS_COLORS.hanji.bgSecondary');
  });

  test('[W35B-CAP-01] MagazineSpreadModal p.1 하단 쪽번호(folio)가 numberOfLines=1 + NBSP + minWidth로 1줄 단정 유지 (2줄 래핑 0건)', () => {
    const standardDoc = buildSundayChapterBookPreview(FOUR_SEASON_SUNDAY_ARCHIVE, {
      selectedWeek: 11,
      familyName: '박영자 어머니 가족',
      issueLabel: '2026년 12월호',
      photos: FOUR_SEASON_FAMILY_LETTERS,
    }).magazineDocument;
    const seollalDoc = applyMilestoneCoverToMagazine(
      standardDoc,
      buildMilestoneBookletCoverSpec('seollal', {
        familyName: '박영자 어머니 가족',
        year: 2027,
      }),
    );

    for (const doc of [standardDoc, seollalDoc]) {
      const modal = render(
        <MagazineSpreadModal visible document={doc} initialSpreadIndex={0} onClose={jest.fn()} />,
      );
      const folioWrap = modal.getByTestId('magazine-folio-bottom-1');
      expect(flat(folioWrap.props.style).width).toBe('100%');

      const folioText = modal.getByTestId('magazine-folio-bottom-text-1');
      expect(folioText.props.numberOfLines).toBe(1);
      expect(String(folioText.props.children)).toBe('—\u00A01\u00A0—');
      expect(flat(folioText.props.style).minWidth).toBeGreaterThanOrEqual(72);
      expect(flat(folioText.props.style).flexShrink).toBe(0);
      modal.unmount();
    }
  });

  test('[W35B-CAP-02] ParentLivingFrameScreen(1.0x/1.5x): belowFold 잘림 0px · 연결 브리지는 더보기 시트 내부 수납 & 1.0x 54%+ 히어로', () => {
    // 1) 1.5x 대형 폰트(411x914): 본 화면에 잘린 connect-bridge 0건, 더보기 시트에서 1탭 연결 도달
    const dimsSpy = mockDims(411, 914, 1.5);
    const onOpenConnect = jest.fn();
    const view15 = render(
      <ParentLivingFrameScreen
        entries={FOUR_SEASON_FAMILY_LETTERS}
        isLinked={false}
        onOpenConnect={onOpenConnect}
        onOpenStandBy={jest.fn()}
        onOpenSettings={jest.fn()}
      />,
    );
    try {
      const firstFold15 = view15.getByTestId('living-frame-first-fold');
      expect(within(firstFold15).queryByTestId('living-frame-connect-bridge')).toBeNull();
      expect(view15.queryByTestId('living-frame-below-fold')).toBeNull();
      fireEvent.press(view15.getByTestId('living-frame-more-btn'));
      expect(view15.getByTestId('living-frame-connect-bridge')).toBeTruthy();
      fireEvent.press(view15.getByTestId('living-frame-connect-btn'));
      expect(onOpenConnect).toHaveBeenCalledTimes(1);
    } finally {
      view15.unmount();
    }

    // 2) 1.0x 일반 폰트(411x914): 1/11 + 2보조 액션 56dp+ + 히어로 440..476dp + belowFold 0건
    dimsSpy.mockReturnValue({width: 411, height: 914, scale: 2.625, fontScale: 1.0});
    const view10 = render(
      <ParentLivingFrameScreen
        entries={FOUR_SEASON_FAMILY_LETTERS}
        isLinked={false}
        onOpenConnect={jest.fn()}
        onOpenStandBy={jest.fn()}
        onOpenSettings={jest.fn()}
      />,
    );
    try {
      const photo10 = flat(view10.getByTestId('living-frame-photo').props.style);
      expect(photo10.height).toBeGreaterThanOrEqual(440);
      expect(photo10.height).toBeLessThanOrEqual(476);
      expect(String(view10.getByTestId('living-frame-counter').props.children)).toContain('1 / 11');
      for (const id of ['living-frame-heart-btn', 'living-frame-reply-btn']) {
        const btnStyle = flat(view10.getByTestId(id).props.style);
        expect(btnStyle.minHeight).toBeGreaterThanOrEqual(56);
      }
      expect(view10.queryByTestId('living-frame-below-fold')).toBeNull();
    } finally {
      view10.unmount();
    }
  });
});

describe('Wave 3.7B — CP-2 14장 육안 감사 4건 외과 교정 회귀 테스트', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('[W37B-CP2-01] ChildPrintStoreScreen: getSharedFamilySyncAdapter 라이브 사진 수(11/18장·7장 남음) 정합·실시간 갱신 & 상단 구분선', async () => {
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
    });
    const album = render(<ChildAlbumScreen syncAdapter={adapter} />);
    const printStore = render(<ChildPrintStoreScreen syncAdapter={adapter} />);
    try {
      // 앨범('11장 모임')과 인쇄 스토어('11 / 18장 모임' · '사진 7장만 더 모이면') 100% 정합
      expect(String(album.getByTestId('child-album-masthead-meta').props.children)).toContain(
        '11장 모임',
      );
      expect(printStore.getByTestId('print-photo-progress-count').props.children).toBe(
        '11 / 18장 모임',
      );
      expect(printStore.getByTestId('print-photo-progress-note').props.children).toBe(
        '사진 7장만 더 모이면 16쪽 코튼 한지 책자로 엮어 드립니다',
      );
      expect(printStore.getByTestId('print-top-safe-divider')).toBeTruthy();

      // 새 가족 사진 전송 시 12 / 18장 모임 · 사진 6장만 더 모이면으로 즉시 동기화
      await act(async () => {
        await adapter.sendFamilyLetter({
          idempotencyKey: 'w37b-cp2-live-photo-1',
          familyId: 'family-gahwa-1',
          senderName: '큰아들 민수',
          senderRoleLabel: '큰아들',
          caption: '새해 첫날 가족 식탁 사진이에요',
          hasVoice: true,
          voiceDurationSec: 14,
        });
      });
      expect(printStore.getByTestId('print-photo-progress-count').props.children).toBe(
        '12 / 18장 모임',
      );
      expect(printStore.getByTestId('print-photo-progress-note').props.children).toBe(
        '사진 6장만 더 모이면 16쪽 코튼 한지 책자로 엮어 드립니다',
      );
    } finally {
      printStore.unmount();
      album.unmount();
    }
  });

  test('[W37B-CP2-02] MagazineSpreadModal: p.1 표지 부제 외자 고아 "달" 제거(2줄 균형+NBSP) & 헤더 사진/음성 QR 실측 동적 산출', () => {
    const fourSeasonDoc = buildSundayChapterBookPreview(FOUR_SEASON_SUNDAY_ARCHIVE, {
      selectedWeek: 11,
      familyName: '박영자 어머니 가족',
      issueLabel: '2026년 12월호',
      photos: FOUR_SEASON_FAMILY_LETTERS,
    }).magazineDocument;

    const modalFull = render(
      <MagazineSpreadModal
        visible
        document={fourSeasonDoc}
        initialSpreadIndex={0}
        onClose={jest.fn()}
      />,
    );
    try {
      const subtitleText = String(modalFull.getByTestId('magazine-cover-subtitle').props.children);
      expect(subtitleText).toBe('큰 글씨로 천천히 읽고,\n목소리로 다시 듣는 우리 집 한\u00A0달');
      expect(subtitleText).not.toContain('우리 집 한 달');
      expect(String(modalFull.getByTestId('magazine-spread-meta').props.children)).toBe(
        '사진 11장 · 음성 QR 12개',
      );
    } finally {
      modalFull.unmount();
    }

    // 실제 렌더링 페이지 QR 수만 동적 집계(doc.qrUrls가 어긋나도 페이지 실제 QR 개수로 표기)
    const threePhotoDoc = buildMonthlyMagazine({
      familyName: '박영자 어머니 가족',
      issueLabel: '2026년 12월호',
      photos: FOUR_SEASON_FAMILY_LETTERS.slice(0, 3).map((letter, idx) => ({
        ...letter,
        voiceToken: idx < 2 ? `w37b-voice-tok-${idx}` : undefined,
      })),
    });
    const staleQrDoc = {
      ...threePhotoDoc,
      qrUrls: ['https://gahwamansa.com/v/stale-only-one'],
    };
    const modalThree = render(
      <MagazineSpreadModal
        visible
        document={staleQrDoc}
        initialSpreadIndex={0}
        onClose={jest.fn()}
      />,
    );
    try {
      expect(String(modalThree.getByTestId('magazine-spread-meta').props.children)).toBe(
        '사진 3장 · 음성 QR 2개',
      );
    } finally {
      modalThree.unmount();
    }
  });

  test('[W37B-CP2-03] FamilySeasonalCalendarSection: 소책자 쪽수 표기 16쪽 정본 통일 (15쪽 A5 면지 소책자 0건)', () => {
    const adapter = createFamilySyncAdapter({
      modeOverride: 'mock',
      includeFourSeasonSeed: true,
    });
    const JAN_1_2027_KST_MS = Date.UTC(2027, 0, 1, 3, 0, 0);
    const view = render(
      <FamilySeasonalCalendarSection
        syncAdapter={adapter}
        referenceNowMs={JAN_1_2027_KST_MS}
        mode="album"
      />,
    );
    try {
      expect(view.getByTestId('seasonal-calendar-curation-title').props.children).toBe(
        '12월 16쪽 A5 한지 소책자',
      );
      expect(String(view.getByTestId('seasonal-calendar-curated-count').props.children)).toMatch(
        /^16쪽 중 \d+쪽 구성됨$/,
      );
      expect(view.queryByText(/15쪽 A5 면지 소책자/)).toBeNull();
      expect(view.queryByText(/\/ 15쪽 구성됨/)).toBeNull();
    } finally {
      view.unmount();
    }
  });

  test('[W37B-CP2-04] RoleSelect: 하단 문구를 순수 브랜드 문구로 정제 (개발자 방어 문구 0건)', () => {
    resetFirstScreenMotion();
    finishFlight();
    const view = render(<RoleSelect onChoose={jest.fn()} />);
    try {
      expect(view.getByTestId('role-select-trust-line').props.children).toBe(
        '가족의 사진과 목소리만 단정하게 담깁니다.',
      );
      expect(view.queryByText(/광고와 결제 안내 없이/)).toBeNull();
    } finally {
      view.unmount();
    }
  });
});
