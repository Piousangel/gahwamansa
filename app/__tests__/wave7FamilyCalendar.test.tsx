import React from 'react';
import {StyleSheet} from 'react-native';
import {act, fireEvent, render} from '@testing-library/react-native';
import {
  CALENDAR_SEASONS,
  MAX_CALENDAR_CAPTION_CHARS,
  MAX_CALENDAR_SUMMARY_CHARS,
  auditFamilyCalendarCopy,
  buildCuratedMagazineDocument,
  buildFamilySeasonalCalendar,
  buildMonthlyBookletCuration,
  resolveSafeCalendarMonth,
  sanitizeCalendarText,
  type CalendarSeasonId,
} from '../src/shared/familySeasonalCalendar';
import {FamilySeasonalCalendarSection} from '../src/features/home/FamilySeasonalCalendarSection';
import {ChildAlbumScreen} from '../src/features/home/ChildAlbumScreen';
import {ChildPrintStoreScreen} from '../src/features/home/ChildPrintStoreScreen';
import {createFamilySyncAdapter} from '../src/features/sync/familySyncAdapter';
import {STAGE_A_LIVING_FRAME_ENTRIES, STAGE_A_PHOTOS, STAGE_A_SUNDAY_ARCHIVE} from '../src/data/stageADemoData';
import {isFeatureOn, resetFeaturesForTest} from '../src/lib/features';
import {verifyAndDecodeQrMatrix} from '../src/shared/qrMatrixCore';
import {SUNDAY_FORBIDDEN_WORDS_38} from '../src/shared/sundayStoryPolicy';
import {GHDS_COLORS} from '../src/design-system';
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

function flatStyle(style: unknown): Record<string, unknown> {
  if (typeof style === 'function') {
    return (StyleSheet.flatten(style({pressed: false})) ?? {}) as Record<string, unknown>;
  }
  return (StyleSheet.flatten(style as never) ?? {}) as Record<string, unknown>;
}

const DEC_2026_KST_MS = Date.UTC(2026, 11, 30, 3, 0, 0);

describe('Wave 7B-2 — 우리 집 계절 달력 & 월간 15쪽 소책자 자동 큐레이션 뷰 TDD', () => {
  beforeEach(() => {
    resetFeaturesForTest();
  });

  test('[W7-01] 4계절(봄3~5·여름6~8·가을9~11·겨울12~2) & 12개월 통합 집계 + 0건 계절·달 무죄책감/금지어 0건', () => {
    expect(CALENDAR_SEASONS.map(s => ({id: s.id, months: s.months}))).toEqual([
      {id: 'spring', months: [3, 4, 5]},
      {id: 'summer', months: [6, 7, 8]},
      {id: 'autumn', months: [9, 10, 11]},
      {id: 'winter', months: [12, 1, 2]},
    ]);

    const calendar = buildFamilySeasonalCalendar({
      photos: [
        ...STAGE_A_LIVING_FRAME_ENTRIES,
        {
          id: 'spring-pic-1',
          senderName: '수진',
          senderRoleLabel: '큰딸',
          dateLabel: '4월 12일 일요일',
          caption: '벚꽃 아래에서 가족 모두 환하게 웃은 오후',
          photo: STAGE_A_PHOTOS.ginkgoPark,
          photoAlt: '봄꽃 산책 가족 사진',
          voiceDurationSec: 14,
        },
      ],
      voiceLetters: [
        {
          id: 'voice-sep-1',
          senderName: '민수',
          senderRoleLabel: '아들',
          dateLabel: '9월 18일 금요일',
          transcript: '가을 햇살이 좋아서 어머니 생각에 짧은 목소리 남깁니다',
          durationSec: 19,
        },
      ],
      sundayStories: STAGE_A_SUNDAY_ARCHIVE,
      referenceNowMs: DEC_2026_KST_MS,
      familyName: '박영자 어머니 가족',
    });

    expect(calendar.seasons).toHaveLength(4);
    expect(Object.keys(calendar.monthsByNumber)).toHaveLength(12);
    expect(calendar.referenceMonth).toBe(12);
    expect(calendar.referenceSeasonId).toBe('winter');

    // 겨울(12월): 5장 사진(모두 음성 포함) + 3편 일요일 구술
    const dec = calendar.monthsByNumber[12];
    expect(dec.seasonId).toBe('winter');
    expect(dec.photoCount).toBe(5);
    expect(dec.voiceCount).toBe(5);
    expect(dec.sundayStoryCount).toBe(3);
    expect(dec.totalMoments).toBe(8);

    // 봄(4월): 1장 사진 + 1편 음성
    const apr = calendar.monthsByNumber[4];
    expect(apr.seasonId).toBe('spring');
    expect(apr.photoCount).toBe(1);
    expect(apr.voiceCount).toBe(1);
    expect(apr.sundayStoryCount).toBe(0);

    // 가을(9월): 1편 단독 음성 편지
    const sep = calendar.monthsByNumber[9];
    expect(sep.seasonId).toBe('autumn');
    expect(sep.photoCount).toBe(0);
    expect(sep.voiceCount).toBe(1);

    // 여름(6~8월): 0건이어도 죄책감/압박/금지어 0건
    const summer = calendar.seasons.find(s => s.id === 'summer');
    expect(summer).toBeDefined();
    expect(summer!.totalMoments).toBe(0);
    expect(summer!.warmSummary).not.toMatch(/비어|놓쳤|빨리|채우|미완료|못했|아직/);

    // 전 계절·전 12개월 모든 출력 문구 금지어·PII 0건 전수 감사
    const allTexts: string[] = [calendar.localDemoNotice];
    for (const season of calendar.seasons) {
      allTexts.push(season.label, season.periodLabel, season.subtitle, season.warmSummary);
      for (const m of season.months) {
        allTexts.push(m.monthLabel, m.seasonLabel, m.solarTermLabel, m.warmSummary);
        if (m.highlightCaption) {
          allTexts.push(m.highlightCaption);
        }
      }
    }
    for (const txt of allTexts) {
      const audit = auditFamilyCalendarCopy(txt);
      expect({txt, hits: audit.hits}).toEqual({txt, hits: []});
    }
  });

  test('[W7-02] 월간 15쪽 A5 면지 소책자 자동 큐레이션: 15쪽 슬롯·3단계 준비 상태(gathering/ready_with_rest/rich_edition)·계절 묶기·16쪽 문서 연동', () => {
    // 1) 빈 달 -> gathering ("천천히 모으는 중"), 전 15쪽 editorial_rest
    const emptyCalendar = buildFamilySeasonalCalendar({
      photos: [],
      voiceLetters: [],
      sundayStories: [],
      referenceNowMs: DEC_2026_KST_MS,
    });
    const gathering = buildMonthlyBookletCuration(emptyCalendar, {month: 7});
    expect(gathering.slots).toHaveLength(15);
    expect(gathering.totalBookletPages).toBe(16);
    expect(gathering.curatedCount).toBe(0);
    expect(gathering.editorialRestCount).toBe(15);
    expect(gathering.readinessStage).toBe('gathering');
    expect(gathering.readinessLabel).toBe('천천히 모으는 중');
    expect(gathering.slots.every(s => s.status === 'editorial_rest')).toBe(true);

    // 2) 기본 데모 12월(5장 사진 + 3편 구술) -> ready_with_rest ("여백과 함께 한 권 엮을 수 있어요")
    const demoCalendar = buildFamilySeasonalCalendar({
      photos: STAGE_A_LIVING_FRAME_ENTRIES,
      sundayStories: STAGE_A_SUNDAY_ARCHIVE,
      referenceNowMs: DEC_2026_KST_MS,
    });
    const readyWithRest = buildMonthlyBookletCuration(demoCalendar, {month: 12});
    expect(readyWithRest.slots).toHaveLength(15);
    expect(readyWithRest.slots[0].pageNumber).toBe(1);
    expect(readyWithRest.slots[0].role).toBe('cover');
    expect(readyWithRest.slots[0].status).toBe('curated');
    expect(readyWithRest.slots[1].pageNumber).toBe(2);
    expect(readyWithRest.slots[1].status).toBe('curated');
    expect(readyWithRest.slots[14].pageNumber).toBe(15);
    expect(readyWithRest.slots[14].role).toBe('sunday_story');
    expect(readyWithRest.slots[14].status).toBe('curated');
    expect(readyWithRest.curatedCount + readyWithRest.editorialRestCount).toBe(15);
    expect(readyWithRest.curatedCount).toBe(8); // p.1 cover + p.2 opening + p.3..7 photos(5) + p.15 sunday(1)
    expect(readyWithRest.readinessStage).toBe('ready_with_rest');
    expect(readyWithRest.readinessLabel).toBe('여백과 함께 한 권 엮을 수 있어요');

    // 3) 10장 사진 + 1편 구술 -> rich_edition ("풍성한 한 권이 완성됐어요")
    const richPhotos = Array.from({length: 10}, (_, idx) => ({
      id: `rich-${idx + 1}`,
      senderName: idx % 2 === 0 ? '수진' : '민수',
      senderRoleLabel: idx % 2 === 0 ? '큰딸' : '아들',
      dateLabel: `10월 ${idx + 1}일`,
      caption: `가을 단풍길 산책 기록 ${idx + 1}번째 장면`,
      photo: STAGE_A_PHOTOS.ginkgoPark,
      photoAlt: '가을 공원 가족 사진',
      voiceDurationSec: 15,
    }));
    const richCalendar = buildFamilySeasonalCalendar({
      photos: richPhotos,
      sundayStories: [
        {
          ...STAGE_A_SUNDAY_ARCHIVE[0],
          week: 43,
          recordedDate: '10월 25일 일요일',
        },
      ],
      referenceNowMs: DEC_2026_KST_MS,
    });
    const richEdition = buildMonthlyBookletCuration(richCalendar, {month: 10});
    expect(richEdition.curatedCount).toBeGreaterThanOrEqual(10);
    expect(richEdition.readinessStage).toBe('rich_edition');
    expect(richEdition.readinessLabel).toBe('풍성한 한 권이 완성됐어요');

    // 4) 계절 전체 묶기(scope: 'season')
    const seasonCuration = buildMonthlyBookletCuration(richCalendar, {
      scope: 'season',
      seasonId: 'autumn',
    });
    expect(seasonCuration.scope).toBe('season');
    expect(seasonCuration.seasonId).toBe('autumn');
    expect(seasonCuration.curatedCount).toBeGreaterThanOrEqual(10);

    // 5) 큐레이션 결과 -> 실제 16쪽 MagazineDocument 변환 및 QR 검증
    const magDoc = buildCuratedMagazineDocument(readyWithRest);
    expect(magDoc.pages).toHaveLength(16);
    expect(magDoc.qrUrls.length).toBeGreaterThanOrEqual(1);
    const p15 = magDoc.pages[14];
    expect(p15.kind).toBe('sunday_story');
    if (p15.kind === 'sunday_story') {
      const qrDecoded = verifyAndDecodeQrMatrix(p15.qr.modules);
      expect(qrDecoded.valid).toBe(true);
      expect(qrDecoded.decodedText).toBe(p15.voiceUrl);
    }

    // 모든 큐레이션 카피 정책 감사 0건
    const curationTexts: string[] = [
      gathering.title,
      gathering.readinessLabel,
      gathering.readinessDescription,
      gathering.singleCopyOrderNotice,
      gathering.backCoverNote,
      readyWithRest.title,
      readyWithRest.readinessLabel,
      readyWithRest.readinessDescription,
      richEdition.title,
      richEdition.readinessLabel,
      richEdition.readinessDescription,
      ...readyWithRest.slots.flatMap(s => [s.slotLabel, s.title, s.excerpt]),
      ...gathering.slots.flatMap(s => [s.slotLabel, s.title, s.excerpt]),
    ];
    for (const txt of curationTexts) {
      const audit = auditFamilyCalendarCopy(txt);
      expect({txt, hits: audit.hits}).toEqual({txt, hits: []});
    }
  });

  test('[W7-03] 적대적 입력(null/undefined/Invalid Date/1e16/음수/월0·13/5200자/제어·BiDi/PII/금지어) 크래시 0건·정규화·절단·차단', () => {
    expect(SUNDAY_FORBIDDEN_WORDS_38.length).toBeGreaterThanOrEqual(38);

    // 금지어 및 PII 감지기 자가 검증(음성 테스트)
    expect(auditFamilyCalendarCopy('구독하고 매월 양장본 프리뷰를 받으세요!').passed).toBe(false);
    expect(auditFamilyCalendarCopy('주민번호 550101-1234567').passed).toBe(false);
    expect(auditFamilyCalendarCopy('전화 010-1234-5678').passed).toBe(false);
    expect(auditFamilyCalendarCopy('계좌 110-123-456789').passed).toBe(false);
    expect(auditFamilyCalendarCopy('아직 못했어 미완료 연속 숙제').passed).toBe(false);

    // 날짜/월 경계값 안전 정규화
    expect(resolveSafeCalendarMonth({month: 0}, 12)).toEqual({month: 12, normalizedFallback: true});
    expect(resolveSafeCalendarMonth({month: 13}, 12)).toEqual({month: 12, normalizedFallback: true});
    expect(resolveSafeCalendarMonth({createdAt: 'Invalid Date'}, 5)).toEqual({month: 5, normalizedFallback: true});
    expect(resolveSafeCalendarMonth({createdAt: 1e16}, 5)).toEqual({month: 5, normalizedFallback: true});
    expect(resolveSafeCalendarMonth({createdAt: -1000}, 5)).toEqual({month: 5, normalizedFallback: true});
    expect(resolveSafeCalendarMonth({createdAt: '2026-02-30'}, 5)).toEqual({month: 5, normalizedFallback: true});
    expect(resolveSafeCalendarMonth({createdAt: '2026-05-08T03:00:00Z'}, 12)).toEqual({
      month: 5,
      normalizedFallback: false,
    });

    // 5,200자 + 제어문자 + BiDi(\u202E, \u2066) + PII(주민번호·전화·계좌) + 금지어 주입
    const hostileCaption =
      `\u202E\u2066\x00\x07구독 매월 양장본 프리뷰 치매 예방 아직! ` +
      `주민번호 550101-1234567 휴대폰 010-9876-5432 유선 02-345-6789 계좌 110-123-456789 ` +
      `${'가족과 따뜻한 겨울 산책을 다녀왔습니다. '.repeat(260)}`;
    expect(hostileCaption.length).toBeGreaterThan(5000);

    const sanitized = sanitizeCalendarText(hostileCaption, '가족 기록', MAX_CALENDAR_CAPTION_CHARS);
    expect(sanitized.length).toBeLessThanOrEqual(MAX_CALENDAR_CAPTION_CHARS);
    const hasControlOrBidi = Array.from(sanitized).some(ch => {
      const code = ch.charCodeAt(0);
      return (
        code <= 0x1f ||
        (code >= 0x7f && code <= 0x9f) ||
        code === 0x200e ||
        code === 0x200f ||
        (code >= 0x202a && code <= 0x202e) ||
        (code >= 0x2066 && code <= 0x2069)
      );
    });
    expect(hasControlOrBidi).toBe(false);
    expect(sanitized).not.toContain('550101-1234567');
    expect(sanitized).not.toContain('010-9876-5432');
    expect(sanitized).not.toContain('02-345-6789');
    expect(sanitized).not.toContain('110-123-456789');
    expect(auditFamilyCalendarCopy(sanitized).passed).toBe(true);

    // null / undefined / 깨진 배열 입력 시 크래시 0건
    expect(() => buildFamilySeasonalCalendar(null as never)).not.toThrow();
    expect(() => buildFamilySeasonalCalendar(undefined as never)).not.toThrow();

    const hostileCalendar = buildFamilySeasonalCalendar({
      photos: [
        null as never,
        undefined as never,
        {
          id: 'bad-1',
          senderName: '수진\u202E',
          senderRoleLabel: '큰딸',
          dateLabel: 'Invalid Date',
          createdAt: 1e16,
          month: 13,
          caption: hostileCaption,
          photo: STAGE_A_PHOTOS.ginkgoPark,
          photoAlt: '산책 사진',
          voiceDurationSec: Number.NaN,
        },
        {
          id: 'bad-2',
          senderName: '민수',
          senderRoleLabel: '아들',
          dateLabel: '0월 99일',
          createdAt: -500,
          month: 0,
          caption: '계좌 302-1234-5678-91 로 보냈어!',
          photo: STAGE_A_PHOTOS.homemadeLunch,
          photoAlt: '집밥 사진',
          voiceDurationSec: -10,
        },
      ],
      voiceLetters: [
        null as never,
        {
          id: 'bad-voice',
          senderName: '지은',
          senderRoleLabel: '막내',
          dateLabel: 'Invalid Date',
          transcript: hostileCaption,
          durationSec: Number.POSITIVE_INFINITY,
        },
      ],
      sundayStories: [
        null as never,
        {week: 0, editedTranscript: 'BAD'} as never,
        {week: 53, editedTranscript: 'BAD'} as never,
        {
          week: 12,
          chapterTitle: '1부 · 봄',
          question: '형제자매와 기억나는 일은요?',
          recordedDate: 'Invalid Date',
          durationLabel: '1분 10초',
          voiceDurationSec: 70,
          rawTranscript: hostileCaption,
          editedTranscript: hostileCaption,
          reviewedByChild: true,
        },
      ],
      referenceNowMs: Number.NaN,
      tzOffsetMin: Number.POSITIVE_INFINITY,
    });

    expect(hostileCalendar.seasons).toHaveLength(4);
    expect(hostileCalendar.referenceMonth).toBeGreaterThanOrEqual(1);
    expect(hostileCalendar.referenceMonth).toBeLessThanOrEqual(12);

    // 경계 월 0 / 13 / NaN / Infinity 큐레이션 안전 클램핑
    for (const badMonth of [0, 13, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const curated = buildMonthlyBookletCuration(hostileCalendar, {month: badMonth});
      expect(curated.month).toBeGreaterThanOrEqual(1);
      expect(curated.month).toBeLessThanOrEqual(12);
      expect(curated.clampedMonthFallback).toBe(true);
      expect(curated.slots).toHaveLength(15);
      for (const slot of curated.slots) {
        expect(slot.excerpt.length).toBeLessThanOrEqual(MAX_CALENDAR_SUMMARY_CHARS);
        expect(auditFamilyCalendarCopy(`${slot.title} ${slot.excerpt}`).passed).toBe(true);
      }
    }
  });

  test('[W7-04] voicePhotoLetters=false 로컬 데모 범위 정직 안내 (허위 클라우드/실시간 과장 0건)', () => {
    expect(isFeatureOn('voicePhotoLetters')).toBe(false);
    const calendar = buildFamilySeasonalCalendar({
      photos: STAGE_A_LIVING_FRAME_ENTRIES,
      sundayStories: STAGE_A_SUNDAY_ARCHIVE,
      referenceNowMs: DEC_2026_KST_MS,
    });
    expect(calendar.localDemoNotice).not.toMatch(/실시간|클라우드 자동 업로드 완료|서버 백업 완료|구독|매월/);
    expect(auditFamilyCalendarCopy(calendar.localDemoNotice).passed).toBe(true);
  });

  test('[W7-05] FamilySeasonalCalendarSection UI: 4계절 탭·월 선택·15쪽 큐레이션 보드·액션 버튼·48dp+·360dp flexWrap·WCAG AAA', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const onOpenPrintStore = jest.fn();

    const view = render(
      <FamilySeasonalCalendarSection
        syncAdapter={adapter}
        referenceNowMs={DEC_2026_KST_MS}
        onOpenPrintStore={onOpenPrintStore}
      />,
    );

    expect(view.getByTestId('family-seasonal-calendar-section')).toBeTruthy();

    // 기본 겨울(12월): 5장 사진 + 3편 구술 -> ready_with_rest
    expect(view.getByTestId('seasonal-calendar-readiness-label').props.children).toBe(
      '여백과 함께 한 권 엮을 수 있어요',
    );
    expect(view.getByTestId('seasonal-calendar-slot-1')).toBeTruthy();
    expect(view.getByTestId('seasonal-calendar-slot-15')).toBeTruthy();

    // 4계절 탭 터치타겟 >= 48dp + 봄 탭 전환 + 4월 선택
    const seasonIds: readonly CalendarSeasonId[] = ['spring', 'summer', 'autumn', 'winter'];
    for (const sid of seasonIds) {
      const tab = view.getByTestId(`seasonal-calendar-season-${sid}`);
      expect(flatStyle(tab.props.style).minHeight).toBeGreaterThanOrEqual(48);
      expect(flatStyle(tab.props.style).minWidth).toBeGreaterThanOrEqual(48);
    }

    fireEvent.press(view.getByTestId('seasonal-calendar-season-spring'));
    expect(view.getByTestId('seasonal-calendar-month-3')).toBeTruthy();
    expect(view.getByTestId('seasonal-calendar-month-4')).toBeTruthy();
    expect(view.getByTestId('seasonal-calendar-month-5')).toBeTruthy();

    fireEvent.press(view.getByTestId('seasonal-calendar-month-4'));
    expect(view.getByTestId('seasonal-calendar-readiness-label').props.children).toBe('천천히 모으는 중');
    expect(view.queryByText(/비어|놓쳤|빨리|미완료|못했|아직|구독|매월|양장본|프리뷰/)).toBeNull();

    // 겨울(12월) 복귀 후 단일 조각형 액션 버튼 호출
    fireEvent.press(view.getByTestId('seasonal-calendar-season-winter'));
    fireEvent.press(view.getByTestId('seasonal-calendar-month-12'));
    const ctaBtn = view.getByTestId('seasonal-calendar-open-print-btn');
    expect(flatStyle(ctaBtn.props.style).minHeight).toBeGreaterThanOrEqual(56);
    fireEvent.press(ctaBtn);
    expect(onOpenPrintStore).toHaveBeenCalledTimes(1);

    // 스타일 flexWrap + gap >= 12dp + 1px 보더 0건 + WCAG AAA 명암비 검증
    const compSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'features/home/FamilySeasonalCalendarSection.tsx'),
      'utf8',
    );
    expect(compSrc).not.toMatch(/borderWidth:\s*1\b/);
    expect(compSrc).not.toMatch(/HybridToneSurface[^>]*tone="hanji"/);
    for (const rowStyle of ['seasonTabsRow', 'monthTabsRow', 'slotGrid']) {
      const m = compSrc.match(new RegExp(`${rowStyle}:\\s*\\{([^}]*)\\}`));
      expect(m).not.toBeNull();
      expect(m![1]).toMatch(/flexWrap:\s*'wrap'/);
      expect(Number(m![1].match(/gap:\s*(\d+)/)?.[1] ?? 0)).toBeGreaterThanOrEqual(12);
    }

    const aaaPairs: readonly [string, string][] = [
      [hybridColors.espresso, hybridColors.cottonHanji],
      [hybridColors.espresso, hybridColors.pressedPaper],
      [hybridColors.espressoMeta, hybridColors.cottonHanji],
      [hybridColors.espressoMetaSoft, hybridColors.pressedPaper],
      [hybridColors.waxInk, hybridColors.cottonHanji],
      [hybridColors.waxInk, hybridColors.pressedPaper],
      [hybridColors.warmCream, hybridColors.waxCta],
    ];
    for (const [fg, bg] of aaaPairs) {
      expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(7.0);
    }
  });

  test('[W7-06] getSharedFamilySyncAdapter 구독 즉시 반영: 새 일요일 구술·가족 사진 추가 시 계절 달력·15쪽 큐레이션 즉시 갱신', async () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const view = render(
      <FamilySeasonalCalendarSection
        syncAdapter={adapter}
        referenceNowMs={DEC_2026_KST_MS}
      />,
    );

    // 초기 12월: 사진 5장 · 일요 구술 3편 -> 큐레이션 16쪽 중 8쪽 구성됨
    expect(view.getByTestId('seasonal-calendar-curated-count').props.children).toBe('16쪽 중 8쪽 구성됨');

    // 자녀가 새 사진·음성 편지 전송 (dateLabel='방금 전' -> 12월 반영)
    await act(async () => {
      await adapter.sendFamilyLetter({
        idempotencyKey: 'w7-live-letter-1',
        familyId: 'family-gahwa-1',
        senderName: '수진',
        senderRoleLabel: '큰딸',
        caption: '겨울 산책길에 따뜻한 유자차 한 잔 마셨어요',
        hasVoice: true,
        voiceDurationSec: 16,
      });
    });
    expect(view.getByTestId('seasonal-calendar-curated-count').props.children).toBe('16쪽 중 9쪽 구성됨');

    // 부모가 봄(4월) 일요일 구술 이야기 저장 -> 봄 4월에 즉시 반영
    await act(async () => {
      await adapter.saveSundayInterview({
        idempotencyKey: 'w7-live-sunday-16',
        familyId: 'family-gahwa-1',
        week: 16,
        chapterTitle: '2부 · 스무 살, 내 청춘과 첫 일터',
        question: '타지에서 처음 혼자 지내던 날이 기억나시나요?',
        recordedDate: '4월 19일 일요일',
        durationSec: 92,
        rawTranscript: '봄비 내리던 저녁에 작은 방에서 라디오를 들으며 고향 생각을 했단다.',
      });
    });

    fireEvent.press(view.getByTestId('seasonal-calendar-season-spring'));
    fireEvent.press(view.getByTestId('seasonal-calendar-month-4'));
    expect(view.getByTestId('seasonal-calendar-season-sunday-count').props.children).toBe('일요 구술 1편');
    expect(view.getByTestId('seasonal-calendar-slot-15-status').props.children).toBe('수록됨');
  });

  test('[W7-07] 실앱 배선(ChildAlbumScreen·ChildPrintStoreScreen·ChildStack) & ParentStack BFS 방화벽(0건 도달) & Apple 3.1.1/3.1.3(e) 물리 분리', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const onSelectTab = jest.fn();

    // 1) ChildAlbumScreen 계절 달력 세그먼트 실배선 + 인쇄 탭 콜백 연결
    const album = render(
      <ChildAlbumScreen initialSegment="calendar" syncAdapter={adapter} onSelectTab={onSelectTab} />,
    );
    expect(album.getByTestId('family-seasonal-calendar-section')).toBeTruthy();
    fireEvent.press(album.getByTestId('seasonal-calendar-open-print-btn'));
    expect(onSelectTab).toHaveBeenCalledWith('print');

    // 2) ChildPrintStoreScreen(P1-6): Tab 2 단일 소유 → 1줄 링크('계절별 기록 보기 ›')로 앨범 탭 이동
    const onSelectPrintTab = jest.fn();
    const printStore = render(
      <ChildPrintStoreScreen syncAdapter={adapter} onSelectTab={onSelectPrintTab} />,
    );
    expect(printStore.queryByTestId('family-seasonal-calendar-section')).toBeNull();
    fireEvent.press(printStore.getByTestId('print-open-seasonal-calendar-link'));
    expect(onSelectPrintTab).toHaveBeenCalledWith('album');

    // 3) ChildStack AlbumTab -> onSelectTab 실배선 확인
    const childStackSrc = fs.readFileSync(path.join(SRC_ROOT, 'app/ChildStack.tsx'), 'utf8');
    const albumTabBlock = childStackSrc.match(/function AlbumTab\(\)[\s\S]*?^\}/m);
    expect(albumTabBlock).not.toBeNull();
    expect(albumTabBlock![0]).toContain('onSelectTab');

    // 4) ParentStack BFS 전이 그래프에서 신규 계절 달력·큐레이션 파일 0건 도달 확인
    const entry = path.join(SRC_ROOT, 'app/ParentStack.tsx');
    const visited = new Set<string>();
    const queue = [entry];
    const violations: string[] = [];

    const FORBIDDEN_WAVE7 =
      /(?:familySeasonalCalendar|FamilySeasonalCalendarSection|ChildStack|ChildAlbumScreen|ChildPrintStoreScreen|ChildDigitalPassSheet|PaidSheet|IAP|PortOne|Billing|Purchase)/i;
    const SPEC_RE =
      /(?:^|[;\n])\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|\brequire\(\s*['"]([^'"]+)['"]\s*\)/g;
    const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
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
      if (FORBIDDEN_WAVE7.test(rel)) {
        violations.push(`module:${rel}`);
      }
      const code = stripComments(fs.readFileSync(current, 'utf8'));
      for (const m of code.matchAll(SPEC_RE)) {
        const spec = m[1] ?? m[2];
        if (!spec) {
          continue;
        }
        if (FORBIDDEN_WAVE7.test(spec)) {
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

    // 5) Apple 3.1.1 / 3.1.3(e) 물리 분리 + 신규 파일 금지어/감탄부호 0건
    const albumSrc = fs.readFileSync(path.join(SRC_ROOT, 'features/home/ChildAlbumScreen.tsx'), 'utf8');
    const printSrc = fs.readFileSync(path.join(SRC_ROOT, 'features/home/ChildPrintStoreScreen.tsx'), 'utf8');
    const engineSrc = fs.readFileSync(path.join(SRC_ROOT, 'shared/familySeasonalCalendar.ts'), 'utf8');
    const sectionSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'features/home/FamilySeasonalCalendarSection.tsx'),
      'utf8',
    );
    expect(albumSrc).not.toMatch(/ChildPrintStoreScreen/);
    expect(printSrc).not.toMatch(/ChildAlbumScreen|ChildDigitalPassSheet|구독|매월|양장본|프리뷰/);
    for (const [label, src] of [
      ['engine', engineSrc],
      ['section', sectionSrc],
    ] as const) {
      expect({label, hasExcl: /[가-힣][^'"`\n<>]*!/.test(src)}).toEqual({label, hasExcl: false});
      expect({label, hasBanned: /구독|매월|양장본|프리뷰|치매|감시|효도/.test(src)}).toEqual({
        label,
        hasBanned: false,
      });
    }
  });

  test('[W7-08][H-1] ChildAlbumScreen -> ChildStack -> ChildPrintStoreScreen 선택 계절·월·범위 컨텍스트 끝까지 전달 및 동기화', () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const capturedSelections: unknown[] = [];

    // 1) 앨범 탭 계절 달력에서 봄 -> 4월 선택 후 CTA 클릭 시 {scope: 'month', seasonId: 'spring', month: 4} 전달
    const album = render(
      <ChildAlbumScreen
        initialSegment="calendar"
        syncAdapter={adapter}
        onOpenPrintWithSelection={sel => capturedSelections.push(sel)}
      />,
    );
    fireEvent.press(album.getByTestId('seasonal-calendar-season-spring'));
    fireEvent.press(album.getByTestId('seasonal-calendar-month-4'));
    fireEvent.press(album.getByTestId('seasonal-calendar-open-print-btn'));
    expect(capturedSelections).toHaveLength(1);
    expect(capturedSelections[0]).toMatchObject({
      scope: 'month',
      seasonId: 'spring',
      month: 4,
    });

    // 2) 전달된 선택 컨텍스트를 ChildPrintStoreScreen이 수신해 4월 마스트헤드 및 1줄 계절 링크에 반영
    const printStore = render(
      <ChildPrintStoreScreen
        syncAdapter={adapter}
        initialCalendarSelection={capturedSelections[0] as never}
      />,
    );
    expect(String(printStore.getByTestId('print-active-issue-label').props.children)).toContain('4월호');
    expect(printStore.getByTestId('print-open-seasonal-calendar-link')).toBeTruthy();

    // 3) ChildStack AlbumTab -> PrintTab params.selection 실배선 확인
    const childStackSrc = fs.readFileSync(path.join(SRC_ROOT, 'app/ChildStack.tsx'), 'utf8');
    expect(childStackSrc).toContain('onOpenPrintWithSelection');
    expect(childStackSrc).toContain('initialCalendarSelection');
  });

  test('[W7-09][H-2] PII·외부 URL 전수 차단(+82 국제전화·무하이픈/외국인 주민번호·공백/연속 계좌·카드·이메일·Bare URL)', () => {
    const hostileSamples: readonly {readonly label: string; readonly raw: string; readonly forbiddenSubstr: string}[] = [
      {label: 'RRN foreign 5-8', raw: '외국인번호 900101-5234567 입니다', forbiddenSubstr: '900101-5234567'},
      {label: 'RRN no hyphen', raw: '주민번호 9001011234567 입니다', forbiddenSubstr: '9001011234567'},
      {label: 'RRN attached prefix', raw: 'id900101-1234567 확인', forbiddenSubstr: '900101-1234567'},
      {label: 'Intl +82 hyphen', raw: '국제전화 +82-10-1234-5678 연락', forbiddenSubstr: '1234-5678'},
      {label: 'Intl +82 space', raw: '국제전화 +82 10 1234 5678 연락', forbiddenSubstr: '1234 5678'},
      {label: 'Intl +82 compact', raw: '국제전화 +821012345678 연락', forbiddenSubstr: '+821012345678'},
      {label: 'Bank space', raw: '계좌 110 123 456789 입금', forbiddenSubstr: '110 123 456789'},
      {label: 'Bank compact 12d', raw: '계좌 110123456789 입금', forbiddenSubstr: '110123456789'},
      {label: 'Card 16d', raw: '카드 1234-5678-9012-3456 결제', forbiddenSubstr: '1234-5678-9012-3456'},
      {label: 'HTTPS URL', raw: '링크 https://evil.example.com/phish?u=1 확인', forbiddenSubstr: 'evil.example.com'},
      {label: 'HTTP URL', raw: '링크 http://bit.ly/abc123 확인', forbiddenSubstr: 'bit.ly/abc123'},
      {label: 'www URL', raw: '주소 www.example.com/secret 확인', forbiddenSubstr: 'www.example.com'},
      {label: 'Bare domain/path', raw: '여기 evil.com/path 눌러봐', forbiddenSubstr: 'evil.com/path'},
      {label: 'Email', raw: '메일 mom@example.com 보내줘', forbiddenSubstr: 'mom@example.com'},
    ];

    for (const sample of hostileSamples) {
      // 감사기가 원문의 누출을 반드시 잡아야 함
      const rawAudit = auditFamilyCalendarCopy(sample.raw);
      expect({label: sample.label, rawPassed: rawAudit.passed}).toEqual({
        label: sample.label,
        rawPassed: false,
      });

      // 정제 후에는 누출 문자열이 제거되고 감사 통과
      const cleaned = sanitizeCalendarText(sample.raw, '가족 기록', 180);
      expect(cleaned).not.toContain(sample.forbiddenSubstr);
      const cleanAudit = auditFamilyCalendarCopy(cleaned);
      expect({label: sample.label, cleaned, hits: cleanAudit.hits}).toEqual({
        label: sample.label,
        cleaned,
        hits: [],
      });
    }
  });

  test('[W7-10][H-3] buildCuratedMagazineDocument: 단독 voiceLetters 보존·빈 달 허위 데모 합성 0건·계절별 펼침면 제목·15장 배치 정합', () => {
    // 1) 단독 음성 편지 2편(9월, 사진 0장) -> 16쪽 문서에 2편 모두 QR과 함께 보존
    const voiceOnlyCal = buildFamilySeasonalCalendar({
      photos: [],
      voiceLetters: [
        {
          id: 'vl-sep-1',
          senderName: '민수',
          senderRoleLabel: '아들',
          dateLabel: '9월 10일',
          transcript: '가을 바람이 시원해졌어요 어머니',
          durationSec: 18,
        },
        {
          id: 'vl-sep-2',
          senderName: '수진',
          senderRoleLabel: '큰딸',
          dateLabel: '9월 21일',
          transcript: '추석에 맛있는 송편 챙겨 갈게요',
          durationSec: 22,
        },
      ],
      sundayStories: [],
      referenceNowMs: DEC_2026_KST_MS,
    });
    const sepCur = buildMonthlyBookletCuration(voiceOnlyCal, {month: 9});
    const sepDoc = buildCuratedMagazineDocument(sepCur);
    const sepSlotsCount = sepDoc.pages
      .filter(p => p.kind === 'photo_page')
      .reduce((acc, p) => acc + (p.kind === 'photo_page' ? p.slots.length : 0), 0);
    expect(sepSlotsCount).toBe(2);
    expect(sepDoc.qrUrls).toHaveLength(2);

    // 2) 빈 달(4월 0건) -> 데모 참여자 4명 합성 0건, 1주차 데모 구술 합성 0건, 봄 펼침면 제목('겨울 나들이' 금지)
    const emptyAprCur = buildMonthlyBookletCuration(voiceOnlyCal, {month: 4});
    const emptyAprDoc = buildCuratedMagazineDocument(emptyAprCur);
    const tocPage = emptyAprDoc.pages[1];
    expect(tocPage.kind).toBe('toc');
    if (tocPage.kind === 'toc') {
      expect(tocPage.participants).toHaveLength(0);
    }
    const p3 = emptyAprDoc.pages[2];
    expect(p3.kind).toBe('photo_page');
    if (p3.kind === 'photo_page') {
      expect(p3.sectionTitle).not.toContain('겨울');
    }
    const p15 = emptyAprDoc.pages[14];
    expect(p15.kind).toBe('sunday_story_rest');
    if (p15.kind === 'sunday_story_rest') {
      expect(p15.question).not.toContain('골목');
      expect(p15.isEditorialRest).toBe(true);
    }
    expect(emptyAprDoc.qrUrls).toHaveLength(0);

    // 3) 5월 사진 15장 -> 큐레이션 슬롯과 16쪽 문서 사진 배치 수량 정합 (3쪽에 2장 배치 일관성)
    const fifteenPhotos = Array.from({length: 15}, (_, i) => ({
      id: `may-p-${i + 1}`,
      senderName: '수진',
      senderRoleLabel: '큰딸',
      dateLabel: `5월 ${i + 1}일`,
      caption: `오월의 봄날 기록 ${i + 1}`,
      photo: STAGE_A_PHOTOS.ginkgoPark,
      photoAlt: '봄날 가족 사진',
      voiceDurationSec: 12,
    }));
    const mayCal = buildFamilySeasonalCalendar({
      photos: fifteenPhotos,
      sundayStories: [],
      referenceNowMs: DEC_2026_KST_MS,
    });
    const mayCur = buildMonthlyBookletCuration(mayCal, {month: 5});
    const mayDoc = buildCuratedMagazineDocument(mayCur);
    expect(mayCur.slots[2].itemCount).toBe(2);
    const mayDocP3 = mayDoc.pages[2];
    expect(mayDocP3.kind).toBe('photo_page');
    if (mayDocP3.kind === 'photo_page') {
      expect(mayDocP3.slots).toHaveLength(2);
      expect(mayDocP3.sectionTitle).not.toContain('겨울');
    }
  });

  test('[W7-11][M-1] 이모지 서로게이트 쌍 절단 0건(lone surrogate 금지 + maxChars 상한 준수)', () => {
    const hasLoneSurrogate = (s: string): boolean => {
      for (let i = 0; i < s.length; i += 1) {
        const code = s.charCodeAt(i);
        if (code >= 0xd800 && code <= 0xdbff) {
          const next = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
          if (next < 0xdc00 || next > 0xdfff) {
            return true;
          }
          i += 1;
        } else if (code >= 0xdc00 && code <= 0xdfff) {
          return true;
        }
      }
      return false;
    };

    const cases = [
      `${'가'.repeat(178)}🌸봄꽃 나들이`,
      '🌸'.repeat(100),
      `${'가족'.repeat(89)}👨‍👩‍👧‍👦 따뜻한 하루`,
      `손상 입력 \uD83C 단독 서로게이트 테스트`,
    ];

    for (const input of cases) {
      const out = sanitizeCalendarText(input, '가족 기록', MAX_CALENDAR_CAPTION_CHARS);
      expect(out.length).toBeLessThanOrEqual(MAX_CALENDAR_CAPTION_CHARS);
      expect(hasLoneSurrogate(out)).toBe(false);
    }
  });

  test('[W7-12][M-2] issueLabel 동적 연도 산출(2026 하드코딩 제거) & 다연도 겨울(12·1·2월) 연도 경계 분리', () => {
    const feb2028Ms = Date.UTC(2028, 1, 29, 3, 0, 0);
    const multiYearCal = buildFamilySeasonalCalendar({
      photos: [
        {
          id: 'w-2025-12',
          senderName: '수진',
          senderRoleLabel: '큰딸',
          createdAt: '2025-12-25T03:00:00Z',
          dateLabel: '2025년 12월 25일',
          caption: '2025년 겨울 기록',
          photo: STAGE_A_PHOTOS.ginkgoPark,
          photoAlt: '사진',
        },
        {
          id: 'w-2026-01',
          senderName: '민수',
          senderRoleLabel: '아들',
          createdAt: '2026-01-05T03:00:00Z',
          dateLabel: '2026년 1월 5일',
          caption: '2026년 1월 새해 기록',
          photo: STAGE_A_PHOTOS.ginkgoPark,
          photoAlt: '사진',
        },
        {
          id: 'w-2026-12',
          senderName: '수진',
          senderRoleLabel: '큰딸',
          createdAt: '2026-12-25T03:00:00Z',
          dateLabel: '2026년 12월 25일',
          caption: '2026년 12월 겨울 기록',
          photo: STAGE_A_PHOTOS.ginkgoPark,
          photoAlt: '사진',
        },
        {
          id: 'w-2027-01',
          senderName: '민수',
          senderRoleLabel: '아들',
          createdAt: '2027-01-05T03:00:00Z',
          dateLabel: '2027년 1월 5일',
          caption: '2027년 1월 새해 기록',
          photo: STAGE_A_PHOTOS.ginkgoPark,
          photoAlt: '사진',
        },
        {
          id: 'w-2028-02',
          senderName: '지은',
          senderRoleLabel: '막내',
          createdAt: '2028-02-29T03:00:00Z',
          dateLabel: '2028년 2월 29일',
          caption: '2028년 윤년 2월 기록',
          photo: STAGE_A_PHOTOS.ginkgoPark,
          photoAlt: '사진',
        },
      ],
      sundayStories: [],
      referenceNowMs: feb2028Ms,
    });

    // 1) 2028-02-29 기준 2월호 issueLabel은 '2028년 2월호' ('2026년' 하드코딩 금지)
    const feb2028Cur = buildMonthlyBookletCuration(multiYearCal, {month: 2});
    expect(feb2028Cur.issueLabel).toBe('2028년 2월호');
    expect(feb2028Cur.sourcePhotos.map(p => p.id)).toEqual(['w-2028-02']);

    // 2) 2026–2027 겨울호에는 2026년 12월 + 2027년 1월만 포함 (2025-12, 2026-01, 2028-02 혼입 금지)
    const winter2026Cur = buildMonthlyBookletCuration(multiYearCal, {
      scope: 'season',
      seasonId: 'winter',
      year: 2026,
    });
    expect(winter2026Cur.issueLabel).toBe('2026–2027년 겨울호');
    expect(winter2026Cur.sourcePhotos.map(p => p.id).sort()).toEqual(['w-2026-12', 'w-2027-01']);

    // 3) 2025–2026 겨울호에는 2025년 12월 + 2026년 1월만 포함
    const winter2025Cur = buildMonthlyBookletCuration(multiYearCal, {
      scope: 'season',
      seasonId: 'winter',
      year: 2025,
    });
    expect(winter2025Cur.issueLabel).toBe('2025–2026년 겨울호');
    expect(winter2025Cur.sourcePhotos.map(p => p.id).sort()).toEqual(['w-2025-12', 'w-2026-01']);
  });

  test('[W7-13][M-3 & L-1] 360dp 20pt CTA 캡슐 flexShrink 줄바꿈 방어 & restDot 비텍스트 명암비 >= 3.0:1', () => {
    // M-3: HybridCapsule capsuleText flexShrink: 1 + 간결한 CTA 라벨 확인
    const hybridPrimSrc = fs.readFileSync(path.join(SRC_ROOT, 'ui/hybrid/HybridPrimitives.tsx'), 'utf8');
    const capsuleTextBlock = hybridPrimSrc.match(/capsuleText:\s*\{([^}]*)\}/);
    expect(capsuleTextBlock).not.toBeNull();
    expect(capsuleTextBlock![1]).toMatch(/flexShrink:\s*1/);

    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const view = render(
      <FamilySeasonalCalendarSection syncAdapter={adapter} referenceNowMs={DEC_2026_KST_MS} />,
    );
    const ctaBtn = view.getByTestId('seasonal-calendar-open-print-btn');
    const ctaLabel = String(ctaBtn.props.accessibilityLabel ?? '');
    expect(ctaLabel.length).toBeLessThanOrEqual(15);

    // L-1: restDot 색상이 GHDS bgPrimary(#F5EFE6) 위에서 WCAG SC 1.4.11 (>= 3.0:1) 충족
    const sectionSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'features/home/FamilySeasonalCalendarSection.tsx'),
      'utf8',
    );
    const restDotBlock = sectionSrc.match(/restDot:\s*\{([^}]*)\}/);
    expect(restDotBlock).not.toBeNull();
    expect(restDotBlock![1]).not.toMatch(/inkTrack/);
    const tokenMatch = restDotBlock![1].match(/GHDS_COLORS\.hanji\.(\w+)/);
    expect(tokenMatch).not.toBeNull();
    const restHex = GHDS_COLORS.hanji[tokenMatch![1] as keyof typeof GHDS_COLORS.hanji];
    expect(contrastRatio(restHex, GHDS_COLORS.hanji.bgPrimary)).toBeGreaterThanOrEqual(3.0);
  });

  test('[W7-14][M-2-R2] 1~2월 실앱 "겨울 전체" 큐레이션(2025-12 + 2026-01/02) 보존 및 상단 메트릭↔하단 큐레이션 100% 일치', async () => {
    const jan2026Ms = Date.UTC(2026, 0, 15, 3, 0, 0); // 2026년 1월 15일 KST
    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});

    // 2025년 12월 + 2026년 1월 + 2026년 2월 기록이 공존하는 겨울 데이터 준비
    const multiWinterPhotos = [
      {
        id: 'mw-2025-12',
        senderName: '수진',
        senderRoleLabel: '큰딸',
        createdAt: '2025-12-25T03:00:00Z',
        dateLabel: '2025년 12월 25일',
        caption: '2025년 성탄절 가족 모임 사진',
        photo: STAGE_A_PHOTOS.ginkgoPark,
        photoAlt: '겨울 모임 사진',
        voiceDurationSec: 18,
      },
      {
        id: 'mw-2026-01',
        senderName: '민수',
        senderRoleLabel: '아들',
        createdAt: '2026-01-05T03:00:00Z',
        dateLabel: '2026년 1월 5일',
        caption: '2026년 새해 떡국 식탁',
        photo: STAGE_A_PHOTOS.homemadeLunch,
        photoAlt: '새해 식탁 사진',
        voiceDurationSec: 15,
      },
      {
        id: 'mw-2026-02',
        senderName: '지은',
        senderRoleLabel: '막내',
        createdAt: '2026-02-10T03:00:00Z',
        dateLabel: '2026년 2월 10일',
        caption: '2026년 입춘 가족 산책',
        photo: STAGE_A_PHOTOS.ginkgoPark,
        photoAlt: '입춘 산책 사진',
        voiceDurationSec: 12,
      },
      {
        id: 'mw-2026-12',
        senderName: '현우',
        senderRoleLabel: '사위',
        createdAt: '2026-12-25T03:00:00Z',
        dateLabel: '2026년 12월 25일',
        caption: '다음 해 2026년 12월 기록',
        photo: STAGE_A_PHOTOS.ginkgoPark,
        photoAlt: '다음 해 겨울 사진',
        voiceDurationSec: 14,
      },
    ];

    // 1) 엔진: 2026-01-15 기준 active winter season과 겨울 전체 큐레이션이 2025-12 + 2026-01 + 2026-02 3건으로 100% 일치
    const janCal = buildFamilySeasonalCalendar({
      photos: multiWinterPhotos,
      sundayStories: [],
      referenceNowMs: jan2026Ms,
    });
    const winterSeason = janCal.seasons.find(s => s.id === 'winter')!;
    const winterCur = buildMonthlyBookletCuration(janCal, {scope: 'season', seasonId: 'winter'});
    expect(winterCur.issueLabel).toBe('2025–2026년 겨울호');
    expect(winterCur.sourcePhotos.map(p => p.id).sort()).toEqual([
      'mw-2025-12',
      'mw-2026-01',
      'mw-2026-02',
    ]);
    expect(winterSeason.photoCount).toBe(winterCur.sourcePhotos.length);

    // 2) UI: 2026-01-15 기준 FamilySeasonalCalendarSection에서 "겨울 전체" 클릭 시 2025-12 + 2026-01 기록이 증발하지 않고 상단 메트릭과 하단 큐레이션이 일치
    const customAdapter = {
      ...adapter,
      getSnapshot: () => ({
        ...adapter.getSnapshot(),
        letters: multiWinterPhotos.map(p => ({
          id: p.id,
          senderName: p.senderName,
          senderRoleLabel: p.senderRoleLabel,
          relation: 'daughter' as const,
          dateLabel: p.dateLabel,
          caption: p.caption,
          voiceTranscript: p.caption,
          voiceDurationSec: p.voiceDurationSec,
          thumbLabel: '겨울',
          photo: p.photo,
          photoAlt: p.photoAlt,
        })),
        sundayArchive: [],
      }),
      subscribe: () => () => {},
    };

    const captured: unknown[] = [];
    const view = render(
      <FamilySeasonalCalendarSection
        syncAdapter={customAdapter}
        referenceNowMs={jan2026Ms}
        onOpenPrintStore={sel => captured.push(sel)}
      />,
    );

    fireEvent.press(view.getByTestId('seasonal-calendar-scope-season'));
    expect(view.getByTestId('seasonal-calendar-season-photo-count').props.children).toBe('사진 3장');
    expect(view.getByTestId('seasonal-calendar-season-voice-count').props.children).toBe('목소리 3편');
    expect(view.getByTestId('seasonal-calendar-curated-count').props.children).toBe('16쪽 중 5쪽 구성됨');

    fireEvent.press(view.getByTestId('seasonal-calendar-open-print-btn'));
    expect(captured[0]).toMatchObject({
      scope: 'season',
      seasonId: 'winter',
      year: 2025,
    });

    // 3) 12월 기준(2026-12-30)에서도 activeSeason 메트릭과 겨울 전체 큐레이션이 2026-12 기준(1장)으로 100% 일치
    const decView = render(
      <FamilySeasonalCalendarSection
        syncAdapter={customAdapter}
        referenceNowMs={DEC_2026_KST_MS}
      />,
    );
    fireEvent.press(decView.getByTestId('seasonal-calendar-scope-season'));
    expect(decView.getByTestId('seasonal-calendar-season-photo-count').props.children).toBe('사진 1장');
    expect(decView.getByTestId('seasonal-calendar-curated-count').props.children).toBe('16쪽 중 3쪽 구성됨');
  });

  test('[W7-15][L-2] 콜론·한글 직결 bare domain PII/외부 링크 차단(링크:evil.com/path · 문의:foo.kr/a · 주소:example.com/x)', () => {
    const colonSamples: readonly {readonly raw: string; readonly forbidden: string}[] = [
      {raw: '링크:evil.com/path 확인해 주세요', forbidden: 'evil.com/path'},
      {raw: '문의:foo.kr/a 여기로', forbidden: 'foo.kr/a'},
      {raw: '주소:example.com/x 참고', forbidden: 'example.com/x'},
      {raw: '참고사이트:bit.ly/abc123', forbidden: 'bit.ly/abc123'},
    ];

    for (const s of colonSamples) {
      expect({raw: s.raw, passed: auditFamilyCalendarCopy(s.raw).passed}).toEqual({
        raw: s.raw,
        passed: false,
      });
      const cleaned = sanitizeCalendarText(s.raw, '가족 기록', MAX_CALENDAR_CAPTION_CHARS);
      expect(cleaned).not.toContain(s.forbidden);
      expect(auditFamilyCalendarCopy(cleaned).passed).toBe(true);
    }

    // 정상 한국어·날짜·가격 오탐 0건 재확인
    const benign = '2026년 1월 15일 가족 사진책 1권 ₩11,900 · 0.85x 또렷 듣기';
    expect(auditFamilyCalendarCopy(benign).passed).toBe(true);
    expect(sanitizeCalendarText(benign, '가족 기록', 180)).toBe(benign);
  });
});
