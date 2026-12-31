import React from 'react';
import {StyleSheet} from 'react-native';
import {act, fireEvent, render} from '@testing-library/react-native';
import {
  LIFE_STORY_CHAPTERS,
  SUNDAY_LIFE_QUESTIONS_52,
  getQuestionByWeek,
} from '../src/data/sundayLifeQuestions52';
import {
  SUNDAY_STORIES_52,
  SUNDAY_STORY_SEASONS,
  buildSundayChapterBookPreview,
  getSundayStoryMeta,
  resolveNextSundayStoryWeek,
  selectSundayStoryWeek,
  summarizeSundayShelfProgress,
} from '../src/shared/sundayStoryEngine';
import {
  SUNDAY_FORBIDDEN_WORDS_38,
  auditSundayStoryCopy,
} from '../src/shared/sundayStoryPolicy';
import {verifyAndDecodeQrMatrix} from '../src/shared/qrMatrixCore';
import {buildMonthlyMagazine16p} from '../src/shared/podPdfCore';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {SundayInterviewScreen} from '../src/features/interview/SundayInterviewScreen';
import {SundayArchiveScreen} from '../src/features/interview/SundayArchiveScreen';
import {ChildAlbumScreen} from '../src/features/home/ChildAlbumScreen';
import {ChildPrintStoreScreen} from '../src/features/home/ChildPrintStoreScreen';
import {createFamilySyncAdapter} from '../src/features/sync/familySyncAdapter';
import {resetFeaturesForTest, isFeatureOn} from '../src/lib/features';
import * as voiceRecorderMod from '../src/native/voiceRecorder';
import {hybridColors} from '../src/theme/hybridTokens';
import {stageAColors} from '../src/ui/stageA/stageATokens';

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

function flatStyle(style: unknown): Record<string, unknown> {
  if (typeof style === 'function') {
    return (StyleSheet.flatten(style({pressed: false})) ?? {}) as Record<string, unknown>;
  }
  return (StyleSheet.flatten(style as never) ?? {}) as Record<string, unknown>;
}

describe('Wave 6B-2 — 52주 일요일 구술 이야기 & 가족 앨범 첫인상·16쪽 15쪽 책자 연동 TDD', () => {
  beforeEach(() => {
    resetFeaturesForTest();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('[W6-01] 52주 전수 1~52 완비 + 4계절×13주 + 한국 명절·계절 태그 + 16쪽 15쪽 챕터 메타 + 38종 금지어·구독·!·！ 0건', () => {
    expect(SUNDAY_FORBIDDEN_WORDS_38.length).toBeGreaterThanOrEqual(38);
    expect(LIFE_STORY_CHAPTERS).toHaveLength(4);
    expect(SUNDAY_STORY_SEASONS).toHaveLength(4);
    expect(SUNDAY_LIFE_QUESTIONS_52).toHaveLength(52);
    expect(SUNDAY_STORIES_52).toHaveLength(52);

    const seasonCounts = {spring: 0, summer: 0, autumn: 0, winter: 0};
    const allHolidayTags: string[] = [];

    SUNDAY_STORIES_52.forEach((item, idx) => {
      expect(item.week).toBe(idx + 1);
      expect(item.bookletPageNumber).toBe(15);
      expect(item.bookletChapterTitle.length).toBeGreaterThan(0);
      expect(item.seasonLabel.length).toBeGreaterThan(0);
      expect(item.holidayTag.length).toBeGreaterThan(0);
      expect(item.parentQuestion.length).toBeLessThanOrEqual(28);
      expect(item.hint.length).toBeLessThanOrEqual(24);
      seasonCounts[item.seasonId] += 1;
      allHolidayTags.push(item.holidayTag);

      const fields = [
        item.seasonLabel,
        item.holidayTag,
        item.chapterTitle,
        item.bookletChapterTitle,
        item.parentQuestion,
        item.hint,
        item.childNotification,
      ];
      for (const field of fields) {
        const audit = auditSundayStoryCopy(field);
        expect({week: item.week, field, hits: audit.hits}).toEqual({
          week: item.week,
          field,
          hits: [],
        });
      }
    });

    expect(seasonCounts).toEqual({spring: 13, summer: 13, autumn: 13, winter: 13});

    const requiredSeasonHolidayTokens = [
      '설날',
      '입춘',
      '봄소풍',
      '어버이날',
      '여름장마',
      '초복',
      '추석',
      '단풍',
      '김장',
      '동지',
      '연말',
    ];
    const joinedTags = allHolidayTags.join(' ');
    for (const token of requiredSeasonHolidayTokens) {
      expect(joinedTags).toContain(token);
    }

    // 금지어 감지기 자체가 실제로 동작하는지 음성 테스트(Self-check)
    expect(auditSundayStoryCopy('구독하고 치매 예방 두뇌 훈련 매일 하세요!').passed).toBe(false);
    expect(auditSundayStoryCopy('안부 지켜 평생 숙제 못했어！').passed).toBe(false);
  });

  test('[W6-02] 결정론적 주차 선택 selectSundayStoryWeek: NaN/Infinity/-1/1e16/윤년/연말연초/시간대 안전 클램핑', () => {
    // 1) KST (+540) 연말연초 경계: 2026-12-31 15:00 UTC = 2027-01-01 00:00 KST -> week 1
    const kstNewYear = selectSundayStoryWeek(Date.UTC(2026, 11, 31, 15, 0, 0), 540);
    expect(kstNewYear.week).toBe(1);
    expect(kstNewYear.seasonId).toBe('spring');
    expect(kstNewYear.clampedFallback).toBe(false);

    // 같은 시각 UTC(0)에서는 아직 2026-12-31 -> week 52
    const utcYearEnd = selectSundayStoryWeek(Date.UTC(2026, 11, 31, 15, 0, 0), 0);
    expect(utcYearEnd.week).toBe(52);
    expect(utcYearEnd.seasonId).toBe('winter');

    // 2) 윤년(2024년 2월 29일 & 12월 31일 366일차 -> week 52, 53 금지)
    const leapFeb29 = selectSundayStoryWeek(Date.UTC(2024, 1, 29, 3, 0, 0), 540);
    expect(leapFeb29.week).toBeGreaterThanOrEqual(8);
    expect(leapFeb29.week).toBeLessThanOrEqual(10);
    const leapDec31 = selectSundayStoryWeek(Date.UTC(2024, 11, 31, 3, 0, 0), 540);
    expect(leapDec31.week).toBe(52);

    // 3) 적대적/경계 입력(NaN, Infinity, -Infinity, -1, -1e15, 1e16, 비정상 tzOffsetMin)
    const hostileInputs: readonly [number, number | undefined][] = [
      [Number.NaN, 540],
      [Number.POSITIVE_INFINITY, 540],
      [Number.NEGATIVE_INFINITY, 540],
      [-1, 540],
      [-1e15, 540],
      [1e16, 540],
      [-1e16, 540],
      [Date.UTC(2026, 5, 15, 0, 0, 0), Number.NaN],
      [Date.UTC(2026, 5, 15, 0, 0, 0), Number.POSITIVE_INFINITY],
    ];

    for (const [ts, tz] of hostileInputs) {
      const sel = selectSundayStoryWeek(ts, tz);
      expect(Number.isInteger(sel.week)).toBe(true);
      expect(sel.week).toBeGreaterThanOrEqual(1);
      expect(sel.week).toBeLessThanOrEqual(52);
      expect(sel.story.week).toBe(sel.week);
    }

    // getQuestionByWeek / getSundayStoryMeta 비정상 입력 안전성
    expect(getQuestionByWeek(Number.NaN).week).toBe(1);
    expect(getSundayStoryMeta(Number.POSITIVE_INFINITY).week).toBe(1);
    expect(getSundayStoryMeta(-99).week).toBe(1);
    expect(getSundayStoryMeta(999).week).toBe(52);
  });

  test('[W6-03] 무죄책감 건너뛰기 불변량 & 4계절 책장 진행 요약(스트릭·미완료·압박 0건)', () => {
    const skipFrom1 = resolveNextSundayStoryWeek(1, 'skip');
    expect(skipFrom1.week).toBe(2);
    expect(skipFrom1.skippedWeek).toBe(1);
    expect(skipFrom1.penaltyCount).toBe(0);
    expect(skipFrom1.streakLost).toBe(false);
    expect(auditSundayStoryCopy(skipFrom1.message).passed).toBe(true);

    const wrapForward = resolveNextSundayStoryWeek(52, 'next');
    expect(wrapForward.week).toBe(1);
    expect(wrapForward.penaltyCount).toBe(0);

    const wrapBack = resolveNextSundayStoryWeek(1, 'prev');
    expect(wrapBack.week).toBe(52);
    expect(wrapBack.penaltyCount).toBe(0);

    const summary = summarizeSundayShelfProgress([
      {
        week: 1,
        chapterTitle: '1부 · 유년과 고향의 냄새',
        question: '어릴 적 뛰놀던 골목은 어떤 모습이었나요?',
        recordedDate: '12월 22일 일요일',
        durationLabel: '1분 24초',
        voiceDurationSec: 84,
        rawTranscript: '원문',
        editedTranscript: '교정문',
        reviewedByChild: true,
      },
      {
        week: 15,
        chapterTitle: '2부 · 스무 살, 내 청춘과 첫 일터',
        question: '첫 월급을 받아 가장 먼저 산 것은 무엇인가요?',
        recordedDate: '12월 8일 일요일',
        durationLabel: '2분 05초',
        voiceDurationSec: 125,
        rawTranscript: '원문2',
        editedTranscript: '교정문2',
        reviewedByChild: true,
      },
      // 중복 주차는 1편으로 합산
      {
        week: 15,
        chapterTitle: '2부 · 스무 살, 내 청춘과 첫 일터',
        question: '첫 월급을 받아 가장 먼저 산 것은 무엇인가요?',
        recordedDate: '12월 8일 일요일',
        durationLabel: '2분 05초',
        voiceDurationSec: 125,
        rawTranscript: '원문2',
        editedTranscript: '교정문2',
        reviewedByChild: true,
      },
    ]);

    expect(summary.recordedCount).toBe(2);
    expect(summary.totalWeeks).toBe(52);
    expect(summary.seasonsStartedCount).toBe(2);
    expect(summary.bySeason).toEqual({spring: 1, summer: 0, autumn: 0, winter: 1});
    expect(summary.headline).toBe('4계절 중 2편의 이야기가 책장에 모였어요');
    expect(auditSundayStoryCopy(summary.headline).passed).toBe(true);
    expect(auditSundayStoryCopy(summary.subline).passed).toBe(true);

    const emptySummary = summarizeSundayShelfProgress([]);
    expect(emptySummary.recordedCount).toBe(0);
    expect(auditSundayStoryCopy(emptySummary.headline).passed).toBe(true);
    expect(auditSundayStoryCopy(emptySummary.subline).passed).toBe(true);
  });

  test('[W6-04] 16쪽 한지 책자 15쪽 챕터 미리보기 매퍼(buildSundayChapterBookPreview): 음성 QR·단권 안내·구독/매월/양장본 0건', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const archive = adapter.getSnapshot().sundayArchive;

    const preview = buildSundayChapterBookPreview(archive, {selectedWeek: 15});
    expect(preview.pageNumber).toBe(15);
    expect(preview.totalPages).toBe(16);
    expect(preview.week).toBe(15);
    expect(preview.seasonId).toBe('summer');
    expect(preview.holidayTag).toContain('첫 월급');
    expect(preview.voiceQrStatus).toBe('ready');
    expect(preview.magazineDocument.pages).toHaveLength(16);

    const p15 = preview.magazineDocument.pages[14];
    expect(p15.kind).toBe('sunday_story');
    if (p15.kind === 'sunday_story') {
      expect(p15.week).toBe(15);
      expect(p15.question).toBe('첫 월급을 받아 가장 먼저 산 것은 무엇인가요?');
      const qrCheck = verifyAndDecodeQrMatrix(p15.qr.modules);
      expect(qrCheck.valid).toBe(true);
      expect(qrCheck.decodedText).toBe(p15.voiceUrl);
    }

    // 빈 아카이브여도 데모 시드로 안전하게 15쪽 생성
    const emptyPreview = buildSundayChapterBookPreview([]);
    expect(emptyPreview.pageNumber).toBe(15);
    expect(emptyPreview.voiceQrStatus).toBe('demo_seed');
    expect(emptyPreview.magazineDocument.pages).toHaveLength(16);

    // 정책 무결성: 구독/매월/양장본/38종 금지어/! 0건
    const checkTexts = [
      preview.seasonLabel,
      preview.holidayTag,
      preview.bookletChapterTitle,
      preview.question,
      preview.largePrintSummary,
      preview.voiceQrLabel,
      preview.singleCopyOrderNotice,
    ];
    for (const txt of checkTexts) {
      expect(txt).not.toMatch(/구독|매월|양장본/);
      expect(auditSundayStoryCopy(txt).passed).toBe(true);
    }

    // 16쪽 POD 감사도 통과 유지
    const podBundle = buildMonthlyMagazine16p();
    expect(podBundle.copyAudit.passed).toBe(true);
  });

  test('[W6-05] SundayInterviewScreen & SundayArchiveScreen 20pt+/200%/48dp+/gap>=12dp/AAA & voicePhotoLetters=false RECORD_AUDIO 0회', async () => {
    expect(isFeatureOn('voicePhotoLetters')).toBe(false);
    const startRecMock = jest.fn(async (maxDurationMs = 180_000) => ({
      uri: 'file:///blocked.m4a',
      maxDurationMs,
    }));
    jest.spyOn(voiceRecorderMod, 'voiceRecorder').mockReturnValue({
      startRecording: startRecMock,
      stopRecording: jest.fn(async () => ({
        uri: 'file:///blocked.m4a',
        durationMs: 1000,
        sizeBytes: 512,
        mimeType: 'audio/mp4' as const,
      })),
      cancelRecording: jest.fn(async () => {}),
      deleteLocalFile: jest.fn(async () => true),
    });

    const interview = render(<SundayInterviewScreen initialWeek={6} />);

    // 계절·명절 배지(설날) + 질문 카드 20pt+ & 200% 폰트 스케일 허용
    const badgeNode = interview.getByTestId('sunday-season-holiday-badge');
    expect(String(badgeNode.props.children)).toContain('설날');
    expect(flatStyle(badgeNode.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(badgeNode.props.allowFontScaling).not.toBe(false);
    expect(badgeNode.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);

    const questionNode = interview.getByTestId('sunday-question-text');
    expect(flatStyle(questionNode.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(questionNode.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);

    const guiltFreeNode = interview.getByTestId('sunday-guilt-free-note');
    expect(flatStyle(guiltFreeNode.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(guiltFreeNode.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);

    // 터치타겟 >= 48dp (주 CTA >= 56dp)
    const startBtn = interview.getByTestId('sunday-start-record');
    expect(flatStyle(startBtn.props.style).minHeight).toBeGreaterThanOrEqual(56);
    expect(flatStyle(startBtn.props.style).minWidth).toBeGreaterThanOrEqual(48);
    const nextBtn = interview.getByTestId('sunday-next-week');
    expect(flatStyle(nextBtn.props.style).minHeight).toBeGreaterThanOrEqual(48);

    // voicePhotoLetters=false -> RECORD_AUDIO 네이티브 미호출 가드
    await act(async () => {
      fireEvent.press(startBtn);
    });
    expect(startRecMock).not.toHaveBeenCalled();

    // 무죄책감 건너뛰기: week 6 -> week 7
    fireEvent.press(nextBtn);
    expect(interview.getByTestId('sunday-question-text').props.children).toBe(
      getQuestionByWeek(7).parentQuestion,
    );

    // SundayArchiveScreen: 무죄책감 책장 요약 + 계절·명절 배지 + 계절 필터 + 20pt+/200%/48dp+
    const archive = render(<SundayArchiveScreen />);
    const summaryNode = archive.getByTestId('sunday-archive-summary');
    expect(String(summaryNode.props.children)).toContain('4계절 중 3편의 이야기가 책장에 모였어요');
    expect(flatStyle(summaryNode.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(summaryNode.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);

    const itemBadge = archive.getByTestId('sunday-archive-badge-1');
    expect(flatStyle(itemBadge.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(itemBadge.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);

    // 계절 필터 전환 (2부 · 여름 -> week 15만 표시)
    const summerFilter = archive.getByTestId('sunday-archive-filter-2');
    expect(flatStyle(summerFilter.props.style).minHeight).toBeGreaterThanOrEqual(48);
    fireEvent.press(summerFilter);
    expect(archive.getByTestId('sunday-archive-item-15')).toBeTruthy();
    expect(archive.queryByTestId('sunday-archive-item-1')).toBeNull();

    // 스타일 flexWrap + gap >= 12dp 확인
    const interviewSrc = fs.readFileSync(path.join(SRC_ROOT, 'features/interview/SundayInterviewScreen.tsx'), 'utf8');
    const archiveSrc = fs.readFileSync(path.join(SRC_ROOT, 'features/interview/SundayArchiveScreen.tsx'), 'utf8');
    for (const styleName of ['chapterGrid', 'weekNavRow', 'twoColRow']) {
      const m = interviewSrc.match(new RegExp(`${styleName}:\\s*\\{([^}]*)\\}`));
      expect(m).not.toBeNull();
      expect(m![1]).toMatch(/flexWrap:\s*'wrap'/);
      expect(Number(m![1].match(/gap:\s*(\d+)/)?.[1] ?? 0)).toBeGreaterThanOrEqual(12);
    }
    for (const styleName of ['actionRow', 'filterRow']) {
      const m = archiveSrc.match(new RegExp(`${styleName}:\\s*\\{([^}]*)\\}`));
      expect(m).not.toBeNull();
      expect(m![1]).toMatch(/flexWrap:\s*'wrap'/);
      expect(Number(m![1].match(/gap:\s*(\d+)/)?.[1] ?? 0)).toBeGreaterThanOrEqual(12);
    }

    // WCAG AAA >= 7.0:1 (코튼 한지 & 톤 리프트 표면 위 모든 일요 구술 텍스트 색상)
    const aaaPairs: readonly [string, string][] = [
      [stageAColors.inkPrimary, hybridColors.cottonHanji],
      [stageAColors.inkPrimary, hybridColors.pressedPaper],
      [stageAColors.pineInkOnLight, hybridColors.cottonHanji],
      [stageAColors.pineInkOnLight, hybridColors.pressedPaper],
      [stageAColors.inkMuted, hybridColors.cottonHanji],
      [stageAColors.inkMuted, hybridColors.pressedPaper],
    ];
    for (const [fg, bg] of aaaPairs) {
      expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(7.0);
    }
  });

  test('[W6-06] 자녀 가족 앨범 첫인상(ChildAlbumScreen) → 16쪽 한지 책자 15쪽 미리보기 & ChildPrintStoreScreen 15쪽 직행 연동', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const album = render(<ChildAlbumScreen syncAdapter={adapter} />);

    // 첫인상: 이번 달 가족 사진 + 52주 무죄책감 진행 현황 + 1탭 15쪽 미리보기
    expect(album.getByTestId('child-album-sunday-progress-card')).toBeTruthy();
    const headline = album.getByTestId('child-album-sunday-progress-headline');
    expect(String(headline.props.children)).toBe('4계절 중 3편의 이야기가 책장에 모였어요');
    expect(album.queryByText(/연속|미완료|못했|숙제/)).toBeNull();

    // 1탭으로 16쪽 한지 책자 15쪽 펼침면(8/8, 15–16쪽) 즉시 열기
    fireEvent.press(album.getByTestId('child-album-open-p15-preview'));
    expect(album.getByTestId('magazine-spread-modal')).toBeTruthy();
    expect(album.getByTestId('magazine-spread-indicator').props.children).toBe('8 / 8 (15–16쪽)');
    expect(album.getByTestId('magazine-qr-sunday-story')).toBeTruthy();
    expect(album.queryByText(/구독|매월|양장본/)).toBeNull();

    // 닫고 15주차 개별 이야기 15쪽 미리보기 열기
    fireEvent.press(album.getByTestId('magazine-spread-close'));
    fireEvent.press(album.getByTestId('child-album-story-preview-15'));
    expect(album.getByTestId('magazine-spread-indicator').props.children).toBe('8 / 8 (15–16쪽)');
    expect(album.getAllByText('첫 월급을 받아 가장 먼저 산 것은 무엇인가요?').length).toBeGreaterThanOrEqual(1);

    // ChildPrintStoreScreen: 15쪽 일요일 구술 챕터 요약 + 1탭 15쪽 펼침면 직행
    const printStore = render(<ChildPrintStoreScreen syncAdapter={adapter} />);
    expect(printStore.getByTestId('print-sunday-chapter-summary')).toBeTruthy();
    fireEvent.press(printStore.getByTestId('print-open-sunday-p15-preview'));
    expect(printStore.getByTestId('magazine-spread-modal')).toBeTruthy();
    expect(printStore.getByTestId('magazine-spread-indicator').props.children).toBe('8 / 8 (15–16쪽)');
    expect(printStore.queryByText(/구독|매월|양장본/)).toBeNull();
  });

  test('[W6-07] ParentStack BFS 격리 불변량 & Apple 3.1.1/3.1.3(e) 물리 분리', () => {
    const entry = path.join(SRC_ROOT, 'app/ParentStack.tsx');
    const visited = new Set<string>();
    const queue = [entry];
    const violations: string[] = [];

    const FORBIDDEN_MOD =
      /(?:ChildStack|childBackDestination|ChildAlbumScreen|ChildDigitalPassSheet|ChildPrintStoreScreen|PaidSheet|IAP|PortOne|Billing|Purchase)/i;
    const SPEC_RE =
      /(?:^|[;\n])\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|\brequire\(\s*['"]([^'"]+)['"]\s*\)/g;

    const stripComments = (source: string) =>
      source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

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
      if (FORBIDDEN_MOD.test(rel)) {
        violations.push(`module:${rel}`);
      }
      const code = stripComments(fs.readFileSync(current, 'utf8'));
      if (rel !== 'copy/copy.ko.json' && /구독/.test(code)) {
        violations.push(`subscription-string:${rel}`);
      }
      for (const m of code.matchAll(SPEC_RE)) {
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

    // Apple 3.1.1 / 3.1.3(e) 물리 분리 재확인
    const albumSrc = fs.readFileSync(path.join(SRC_ROOT, 'features/home/ChildAlbumScreen.tsx'), 'utf8');
    const printSrc = fs.readFileSync(path.join(SRC_ROOT, 'features/home/ChildPrintStoreScreen.tsx'), 'utf8');
    expect(albumSrc).not.toMatch(/ChildPrintStoreScreen/);
    expect(printSrc).not.toMatch(/ChildAlbumScreen|ChildDigitalPassSheet|구독|매월|양장본/);
  });

  test('[W6-08][H-01] SundayInterviewScreen: initialWeek prop 변경(rerender 52 -> 15) 시 주차·질문·녹음 상태 즉시 동기화', () => {
    const view = render(<SundayInterviewScreen initialWeek={52} initialRecordState="recorded" initialDurationSec={40} />);
    expect(view.getByTestId('sunday-question-text').props.children).toBe(
      getQuestionByWeek(52).parentQuestion,
    );

    view.rerender(<SundayInterviewScreen initialWeek={15} />);
    expect(view.getByTestId('sunday-question-text').props.children).toBe(
      getQuestionByWeek(15).parentQuestion,
    );
    expect(view.getByTestId('sunday-timer').props.children).toBe('0:00 / 3:00');
    expect(view.getByTestId('sunday-start-record')).toBeTruthy();
  });

  test('[W6-09][H-02] SundayInterviewScreen 저장 -> SundayArchiveScreen getSharedFamilySyncAdapter 실구독 즉시 반영', async () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const archiveView = render(<SundayArchiveScreen syncAdapter={adapter} />);
    expect(archiveView.queryByTestId('sunday-archive-item-52')).toBeNull();

    const interviewView = render(
      <SundayInterviewScreen
        initialWeek={52}
        initialRecordState="recorded"
        initialDurationSec={32}
        syncAdapter={adapter}
      />,
    );

    await act(async () => {
      fireEvent.press(interviewView.getByTestId('sunday-save-btn'));
    });

    expect(archiveView.getByTestId('sunday-archive-item-52')).toBeTruthy();
    expect(String(archiveView.getByTestId('sunday-archive-summary').props.children)).toBe(
      '4계절 중 4편의 이야기가 책장에 모였어요',
    );
  });

  test('[W6-10][H-03 & M-03] 손상 입력(null/undefined/week=0/53/NaN/누락 필드) 크래시 0건·demo_seed 정직 폴백·5200자 상한·PII 마스킹 & 매월/프리뷰 금지어 차단', () => {
    // M-03: 매월·프리뷰 차단
    expect(auditSundayStoryCopy('매월 자동 결제').passed).toBe(false);
    expect(auditSundayStoryCopy('책자 프리뷰 화면').passed).toBe(false);

    // H-03: null/undefined/손상 배열 크래시 0건 + demo_seed 정직 폴백
    expect(summarizeSundayShelfProgress(null as never).recordedCount).toBe(0);
    expect(summarizeSundayShelfProgress([null as never, undefined as never]).recordedCount).toBe(0);
    expect(summarizeSundayShelfProgress([{week: 1} as never]).recordedCount).toBe(0);

    const corruptedCases: unknown[] = [
      null,
      undefined,
      [null, undefined],
      [{week: 1}],
      [{week: 0, editedTranscript: 'BAD0', question: 'BAD0Q'}],
      [{week: 53, editedTranscript: 'BAD53', question: 'BAD53Q'}],
      [{week: Number.NaN, editedTranscript: 'BADNaN', question: 'BADNaNQ'}],
      [{week: -5, editedTranscript: 'BADNEG', question: 'BADNEGQ'}],
    ];

    for (const bad of corruptedCases) {
      const p = buildSundayChapterBookPreview(bad as never, {selectedWeek: 0});
      expect(p.voiceQrStatus).toBe('demo_seed');
      expect(p.week).toBeGreaterThanOrEqual(1);
      expect(p.week).toBeLessThanOrEqual(52);
      expect(p.question).not.toMatch(/^BAD/);
      expect(p.magazineDocument.pages).toHaveLength(16);
    }

    // 5,200자 초대형 원고 + 주민번호/전화번호 PII + 감탄부호 정제
    const giantPii = `${'옛날 골목 이야기입니다. '.repeat(350)}주민번호 550101-1234567 전화 010-1234-5678!`;
    const preview = buildSundayChapterBookPreview([
      {
        week: 19,
        chapterTitle: '2부 · 스무 살, 내 청춘과 첫 일터',
        question: '처음 일터에 나갔을 때 가장 긴장된 일은요?',
        recordedDate: '5월 10일 일요일',
        durationLabel: '2분 40초',
        voiceDurationSec: 160,
        rawTranscript: giantPii,
        editedTranscript: giantPii,
        reviewedByChild: true,
      },
    ]);
    expect(preview.voiceQrStatus).toBe('ready');
    const p15 = preview.magazineDocument.pages[14];
    expect(p15.kind).toBe('sunday_story');
    if (p15.kind === 'sunday_story') {
      expect(p15.editedTranscript.length).toBeLessThanOrEqual(280);
      expect(p15.editedTranscript).not.toContain('550101-1234567');
      expect(p15.editedTranscript).not.toContain('010-1234-5678');
      expect(p15.editedTranscript).not.toContain('!');
    }
    expect(preview.largePrintSummary.length).toBeLessThanOrEqual(110);
  });

  test('[W6-11][M-01] 부모 화면 20pt+ / 200% 스케일 / 360dp flexWrap & gap>=12dp 전수 보강', () => {
    const living = render(<ParentLivingFrameScreen />);
    // v3 G3-S2: 일요일 이야기 진입은 비-상업 더보기 시트 안에 단정하게 배치된다.
    fireEvent.press(living.getByTestId('living-frame-more-btn'));
    const badgeNode = living.getByTestId('living-frame-sunday-badge');
    expect(flatStyle(badgeNode.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(badgeNode.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);

    const sundayBtnLabel = living.getByText('일요일 이야기 남기기');
    expect(flatStyle(sundayBtnLabel.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(sundayBtnLabel.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);

    const interviewSrc = fs.readFileSync(path.join(SRC_ROOT, 'features/interview/SundayInterviewScreen.tsx'), 'utf8');
    for (const styleName of ['topBar', 'recorderTopRow', 'chapterGrid', 'weekNavRow', 'twoColRow']) {
      const m = interviewSrc.match(new RegExp(`${styleName}:\\s*\\{([^}]*)\\}`));
      expect(m).not.toBeNull();
      expect(m![1]).toMatch(/flexWrap:\s*'wrap'/);
      expect(Number(m![1].match(/gap:\s*(\d+)/)?.[1] ?? 0)).toBeGreaterThanOrEqual(12);
    }
    const chapterCellMatch = interviewSrc.match(/chapterCell:\s*\{([^}]*)\}/);
    expect(chapterCellMatch).not.toBeNull();
    expect(chapterCellMatch![1]).not.toMatch(/width:\s*'47%'/);
    expect(chapterCellMatch![1]).toMatch(/minWidth:\s*140/);

    const archiveSrc = fs.readFileSync(path.join(SRC_ROOT, 'features/interview/SundayArchiveScreen.tsx'), 'utf8');
    const archiveTopBar = archiveSrc.match(/topBar:\s*\{([^}]*)\}/);
    expect(archiveTopBar).not.toBeNull();
    expect(archiveTopBar![1]).toMatch(/flexWrap:\s*'wrap'/);
    expect(Number(archiveTopBar![1].match(/gap:\s*(\d+)/)?.[1] ?? 0)).toBeGreaterThanOrEqual(12);
  });

  test('[W6-12][M-02] ChildPrintStoreScreen 실시간 기록·사진 수 동기화(3/52편 일치) & ChildStack PrintTab 헤더 콜백 실배선', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const printView = render(<ChildPrintStoreScreen syncAdapter={adapter} />);
    expect(printView.getByText('현재 3/52편 기록됨 (12편부터 미니 책자 제작 가능)')).toBeTruthy();
    expect(printView.getByText('5 / 18장 모임')).toBeTruthy();

    const childStackSrc = fs.readFileSync(path.join(SRC_ROOT, 'app/ChildStack.tsx'), 'utf8');
    const printTabBlock = childStackSrc.match(/function PrintTab\(\)[\s\S]*?^\}/m);
    expect(printTabBlock).not.toBeNull();
    expect(printTabBlock![0]).toContain('onBackToAlbum');
    expect(printTabBlock![0]).toContain('onOpenSettings');
    expect(printTabBlock![0]).toContain('onSelectTab');
  });

  test('[W6-13][L-01 & L-02] POD PDF 15쪽 seasonLabel/holidayTag 동기화 & 한국 달력 계절·명절 정합성(2월 추석 금지)', () => {
    // L-01: podPdfCore collectPageTexts + export-magazine-pod-pdf.mjs(HTML/CoreGraphics) 반영 확인
    const podCoreSrc = fs.readFileSync(path.join(SRC_ROOT, 'shared/podPdfCore.ts'), 'utf8');
    expect(podCoreSrc).toContain('page.seasonLabel');
    expect(podCoreSrc).toContain('page.holidayTag');

    const repoRoot = path.resolve(SRC_ROOT, '../..');
    const exportSrc = fs.readFileSync(path.join(repoRoot, 'scripts/export-magazine-pod-pdf.mjs'), 'utf8');
    expect(exportSrc).toContain('page.seasonLabel');
    expect(exportSrc).toContain('page.holidayTag');
    expect(exportSrc).toContain('page["seasonLabel"]');
    expect(exportSrc).toContain('page["holidayTag"]');

    // L-02: 양력 달력 계절·명절 정합성 (2월 말에 추석/물놀이 금지, 9월 추석, 5월 어버이날, 10월 단풍, 11월 김장, 12월 동지·연말)
    const lateFeb = selectSundayStoryWeek(Date.UTC(2026, 1, 22, 3, 0, 0), 540); // 2월 22일 KST (8주차)
    expect(lateFeb.holidayTag).not.toMatch(/추석|물놀이|여름/);

    const mayParentsDay = selectSundayStoryWeek(Date.UTC(2026, 4, 8, 3, 0, 0), 540); // 5월 8일 KST (19주차)
    expect(mayParentsDay.holidayTag).toContain('어버이날');

    const sepChuseok = selectSundayStoryWeek(Date.UTC(2026, 8, 20, 3, 0, 0), 540); // 9월 20일 KST (38주차)
    expect(sepChuseok.holidayTag).toContain('추석');

    const octAutumn = selectSundayStoryWeek(Date.UTC(2026, 9, 25, 3, 0, 0), 540); // 10월 25일 KST (43주차)
    expect(octAutumn.holidayTag).toContain('단풍');

    const novKimjang = selectSundayStoryWeek(Date.UTC(2026, 10, 15, 3, 0, 0), 540); // 11월 15일 KST (46주차)
    expect(novKimjang.holidayTag).toContain('김장');

    const decDongji = selectSundayStoryWeek(Date.UTC(2026, 11, 21, 3, 0, 0), 540); // 12월 21일 KST (51주차)
    expect(decDongji.holidayTag).toContain('동지');

    const decYearEnd = selectSundayStoryWeek(Date.UTC(2026, 11, 28, 3, 0, 0), 540); // 12월 28일 KST (52주차)
    expect(decYearEnd.holidayTag).toContain('연말');
  });

  test('[W6-14][Obs-1] SundayInterviewScreen 동일 initialWeek 재진입(52 -> 내부 이동 10 -> 52 + 신규 focusNonce) 즉시 복귀 & ParentStack focusNonce 배선', () => {
    // 1) initialWeek=52 진입 후 내부 버튼(1부 클릭 -> 1주차 -> 다음으로 이동)으로 다른 주차로 이동
    const view = render(
      <SundayInterviewScreen initialWeek={52} focusNonce={1} initialRecordState="recorded" initialDurationSec={25} />,
    );
    expect(view.getByTestId('sunday-question-text').props.children).toBe(
      getQuestionByWeek(52).parentQuestion,
    );

    fireEvent.press(view.getByTestId('sunday-chapter-1'));
    expect(view.getByTestId('sunday-question-text').props.children).toBe(
      getQuestionByWeek(1).parentQuestion,
    );

    // 2) SundayArchiveScreen에서 다시 정확히 52주차 "더 남기기"를 눌렀을 때(동일 initialWeek=52, 신규 focusNonce=2)
    view.rerender(<SundayInterviewScreen initialWeek={52} focusNonce={2} />);
    expect(view.getByTestId('sunday-question-text').props.children).toBe(
      getQuestionByWeek(52).parentQuestion,
    );
    expect(view.getByTestId('sunday-timer').props.children).toBe('0:00 / 3:00');
    expect(view.getByTestId('sunday-start-record')).toBeTruthy();

    // 3) ParentStack이 SundayInterview 라우트 파라미터에 focusNonce를 발급·전달하는지 확인
    const parentStackSrc = fs.readFileSync(path.join(SRC_ROOT, 'app/ParentStack.tsx'), 'utf8');
    expect(parentStackSrc).toContain('focusNonce?: number');
    expect(parentStackSrc).toContain('focusNonce={route.params?.focusNonce}');
    expect(parentStackSrc).toMatch(/onOpenWeek=\{week => navigation\.navigate\('SundayInterview',\s*\{week,\s*focusNonce:/);
  });

  test('[W6-15][Obs-2] 양력 경계월(4월·8월·10월·1월) seasonLabel ↔ holidayTag 계절 모순 0건 전수 불변량', () => {
    // 4월 초(14주차): '여름 · 봄꽃' 모순 금지 -> '봄 · 청춘과 일'
    const earlyApr = selectSundayStoryWeek(Date.UTC(2026, 3, 5, 3, 0, 0), 540);
    expect(earlyApr.week).toBe(14);
    expect(earlyApr.seasonLabel).toMatch(/^봄 · /);
    expect(earlyApr.holidayTag).toContain('봄꽃');

    // 8월 중순(33주차): '가을 · 늦여름' 모순 금지 -> '여름 · 우리 가족'
    const midAug = selectSundayStoryWeek(Date.UTC(2026, 7, 16, 3, 0, 0), 540);
    expect(midAug.week).toBe(33);
    expect(midAug.seasonLabel).toMatch(/^여름 · /);
    expect(midAug.holidayTag).toContain('늦여름');

    // 10월 말(43주차): '겨울 · 단풍' 모순 금지 -> '가을 · 남기고 싶은 말'
    const lateOct = selectSundayStoryWeek(Date.UTC(2026, 9, 25, 3, 0, 0), 540);
    expect(lateOct.week).toBe(43);
    expect(lateOct.seasonLabel).toMatch(/^가을 · /);
    expect(lateOct.holidayTag).toContain('단풍');

    // 1월 첫 주(1주차): '봄 · 새해 첫 주' 모순 금지 -> '겨울 · 어린 날'
    const earlyJan = selectSundayStoryWeek(Date.UTC(2026, 0, 4, 3, 0, 0), 540);
    expect(earlyJan.week).toBe(1);
    expect(earlyJan.seasonLabel).toMatch(/^겨울 · /);

    // 52주 전수 교차 검증: holidayTag의 계절 키워드가 seasonLabel의 계절과 단 1건도 충돌하지 않아야 함
    for (const story of SUNDAY_STORIES_52) {
      if (/봄/.test(story.holidayTag)) {
        expect({week: story.week, seasonLabel: story.seasonLabel, holidayTag: story.holidayTag}).toEqual(
          expect.objectContaining({seasonLabel: expect.stringMatching(/^봄 · /)}),
        );
      }
      if (/여름/.test(story.holidayTag)) {
        expect({week: story.week, seasonLabel: story.seasonLabel, holidayTag: story.holidayTag}).toEqual(
          expect.objectContaining({seasonLabel: expect.stringMatching(/^여름 · /)}),
        );
      }
      if (/가을|단풍|추석/.test(story.holidayTag)) {
        expect({week: story.week, seasonLabel: story.seasonLabel, holidayTag: story.holidayTag}).toEqual(
          expect.objectContaining({seasonLabel: expect.stringMatching(/^가을 · /)}),
        );
      }
      if (/겨울|설날|동지|연말/.test(story.holidayTag)) {
        expect({week: story.week, seasonLabel: story.seasonLabel, holidayTag: story.holidayTag}).toEqual(
          expect.objectContaining({seasonLabel: expect.stringMatching(/^겨울 · /)}),
        );
      }
    }
  });
});
