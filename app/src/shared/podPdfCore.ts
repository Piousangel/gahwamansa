import {
  buildMonthlyMagazine,
  createDefaultMonthlyMagazine,
  MAGAZINE_PAGE_COUNT,
  type MagazinePage,
  type MonthlyMagazineDocument,
  type MonthlyMagazineInput,
} from './magazineLayoutCore';
import {verifyAndDecodeQrMatrix} from './qrMatrixCore';

export const MM_TO_PT = 72 / 25.4;

export function mmToPt(mm: number): number {
  return Number((mm * MM_TO_PT).toFixed(2));
}

export interface PodCmykSwatch {
  readonly name: string;
  readonly hex: string;
  readonly cmyk: readonly [number, number, number, number];
  readonly usage: string;
}

export interface PodCropMarkSpec {
  readonly bleedMm: number;
  readonly markLengthMm: number;
  readonly markOffsetMm: number;
  readonly strokeWidthPt: number;
  readonly registrationHex: string;
}

export interface PodPdfPrintSpec {
  readonly formatName: string;
  readonly pageCount: 16;
  readonly trimWidthMm: number;
  readonly trimHeightMm: number;
  readonly bleedMm: number;
  readonly pageWidthMm: number;
  readonly pageHeightMm: number;
  readonly trimWidthPt: number;
  readonly trimHeightPt: number;
  readonly pageWidthPt: number;
  readonly pageHeightPt: number;
  readonly mediaBoxTolerancePt: number;
  readonly safeMarginMm: number;
  readonly innerGutterMm: number;
  readonly outerMarginMm: number;
  readonly topBottomMarginMm: number;
  readonly contentWidthMm: number;
  readonly contentHeightMm: number;
  readonly safeInsetFromSheetMm: number;
  readonly targetDpi: 300;
  readonly colorSpaceGuide: 'CMYK-safe (ISO Coated v2 / Japan Color 2001 Coated)';
  readonly richBlackProhibitedForTextAndQr: true;
  readonly bodyFontPt: 20;
  readonly qrMinSizeMm: number;
  readonly qrQuietZoneModules: 4;
  readonly paperStock: string;
  readonly cropMarks: PodCropMarkSpec;
  readonly palette: readonly PodCmykSwatch[];
}

export const POD_A5_BLEED_SPEC: PodPdfPrintSpec = {
  formatName: 'A5 + 3mm Bleed (POD Press-Ready)',
  pageCount: 16,
  trimWidthMm: 148,
  trimHeightMm: 210,
  bleedMm: 3,
  pageWidthMm: 154,
  pageHeightMm: 216,
  trimWidthPt: mmToPt(148), // 419.53 pt
  trimHeightPt: mmToPt(210), // 595.28 pt
  pageWidthPt: mmToPt(154), // 436.54 pt
  pageHeightPt: mmToPt(216), // 612.28 pt
  mediaBoxTolerancePt: 0.5,
  safeMarginMm: 12,
  innerGutterMm: 16,
  outerMarginMm: 12,
  topBottomMarginMm: 12.5,
  contentWidthMm: 120, // 148 - 16(inner gutter) - 12(outer margin)
  contentHeightMm: 185, // 210 - 12.5(top) - 12.5(bottom)
  safeInsetFromSheetMm: 15, // 3mm bleed + 12mm outer safe margin
  targetDpi: 300,
  colorSpaceGuide: 'CMYK-safe (ISO Coated v2 / Japan Color 2001 Coated)',
  richBlackProhibitedForTextAndQr: true,
  bodyFontPt: 20,
  qrMinSizeMm: 24,
  qrQuietZoneModules: 4,
  paperStock: '185g 이하 무광 코튼지 (우체국 준등기 규격)',
  cropMarks: {
    bleedMm: 3,
    markLengthMm: 2.2,
    markOffsetMm: 0.4,
    strokeWidthPt: 0.35,
    registrationHex: '#111111',
  },
  palette: [
    {
      name: 'hanjiPaper',
      hex: '#FAF7F2',
      cmyk: [2, 3, 6, 0],
      usage: '페이지 바탕색 (눈부심 없는 따뜻한 한지 톤)',
    },
    {
      name: 'inkPrimary',
      hex: '#2B1E14',
      cmyk: [0, 0, 0, 92],
      usage: '큰글씨 20pt 본문·제목 (단일 먹판 기반 선명 인쇄)',
    },
    {
      name: 'sageForest',
      hex: '#1F4A32',
      cmyk: [72, 24, 62, 48],
      usage: '호수·발신자·장 제목 포인트',
    },
    {
      name: 'warmBronze',
      hex: '#7C4716',
      cmyk: [18, 48, 76, 18],
      usage: '안전선·섹션 구분 포인트',
    },
    {
      name: 'hanjiHairline',
      hex: '#E5DDD0',
      cmyk: [8, 10, 16, 2],
      usage: '1px 한지 구분선·사진 액자 테두리',
    },
    {
      name: 'qrPureBlack',
      hex: '#000000',
      cmyk: [0, 0, 0, 100],
      usage: 'QR 모듈 단일 먹판 K100 (판 어긋남 방지)',
    },
  ],
};

export const POD_FORBIDDEN_COPY_RE = /구독|치매|감시|효도|테스트|수고했어요|응원해요|안부|평생|양장본/;
export const POD_KOREAN_EXCLAMATION_RE = /[가-힣][^.!?\n]*!/;

export interface PodMagazineBundle {
  readonly spec: PodPdfPrintSpec;
  readonly document: MonthlyMagazineDocument;
  readonly qrVerification: readonly {
    readonly pageNumber: number;
    readonly url: string;
    readonly decoded: string | null;
    readonly valid: boolean;
    readonly quietZone: number;
  }[];
  readonly copyAudit: {
    readonly subscriptionHits: number;
    readonly forbiddenWordHits: readonly string[];
    readonly koreanExclamationHits: readonly string[];
    readonly passed: boolean;
  };
}

function collectPageTexts(page: MagazinePage): string[] {
  switch (page.kind) {
    case 'cover':
      return [
        page.issueLabel,
        page.familyName,
        page.title,
        page.subtitle,
        page.paperSpecLabel,
        page.milestoneCover?.badgeLabel ?? '',
        page.milestoneCover?.verticalTitle ?? '',
        page.milestoneCover?.dedication ?? '',
        page.milestoneCover?.editorialToneNote ?? '',
      ];
    case 'toc':
      return [
        page.issueLabel,
        page.heading,
        ...page.sections.flatMap(s => [s.label, s.pageRange]),
        ...page.participants.flatMap(p => [p.name, p.roleLabel, p.contributionNote ?? '']),
      ];
    case 'photo_page':
      return [
        page.sectionTitle,
        page.quietNote ?? '',
        ...page.slots.flatMap(s => [s.senderLine, s.dateLabel, s.caption, s.voiceDurationLabel ?? '']),
      ];
    case 'sunday_story':
      return [
        page.chapterTitle,
        page.seasonLabel ?? '',
        page.holidayTag ?? '',
        page.question,
        page.recordedDate,
        page.durationLabel,
        page.editedTranscript,
      ];
    case 'sunday_story_rest':
      return [page.chapterTitle, page.question, page.recordedDate, page.editedTranscript];
    case 'back_cover':
      return [
        page.familyName,
        page.issueLabel,
        page.lifetimeGuaranteeLine,
        page.colophon,
        ...page.promises.flatMap(p => [p.shortBadge, p.title, p.body]),
      ];
  }
}

/**
 * 16쪽 POD 인쇄용 소식지 모델 생성기 (buildMonthlyMagazine16p).
 * - magazineLayoutCore 의 16쪽 자동 조판 엔진과 직연동된다.
 * - 모든 QR 코드의 ISO/IEC 18004 독립 복호화 및 quietZone >= 4 를 검증한다.
 * - Apple 3.1.3(e) "구독" 0건 및 금지어/감탄부호 0건을 검증한다.
 */
export function buildMonthlyMagazine16p(input?: MonthlyMagazineInput): PodMagazineBundle {
  const doc = input ? buildMonthlyMagazine(input) : createDefaultMonthlyMagazine();
  if (doc.pages.length !== MAGAZINE_PAGE_COUNT) {
    throw new Error(`POD 소식지는 정확히 ${MAGAZINE_PAGE_COUNT}쪽이어야 합니다 (현재 ${doc.pages.length}쪽)`);
  }

  const qrVerification: {
    pageNumber: number;
    url: string;
    decoded: string | null;
    valid: boolean;
    quietZone: number;
  }[] = [];

  const allTexts: string[] = [];
  for (const page of doc.pages) {
    allTexts.push(...collectPageTexts(page));
    if (page.kind === 'photo_page') {
      for (const slot of page.slots) {
        if (slot.qr && slot.voiceUrl) {
          const check = verifyAndDecodeQrMatrix(slot.qr.modules);
          qrVerification.push({
            pageNumber: page.pageNumber,
            url: slot.voiceUrl,
            decoded: check.decodedText,
            valid:
              check.valid &&
              check.decodedText === slot.voiceUrl &&
              slot.qr.quietZone >= POD_A5_BLEED_SPEC.qrQuietZoneModules,
            quietZone: slot.qr.quietZone,
          });
        }
      }
    } else if (page.kind === 'sunday_story') {
      const check = verifyAndDecodeQrMatrix(page.qr.modules);
      qrVerification.push({
        pageNumber: page.pageNumber,
        url: page.voiceUrl,
        decoded: check.decodedText,
        valid:
          check.valid &&
          check.decodedText === page.voiceUrl &&
          page.qr.quietZone >= POD_A5_BLEED_SPEC.qrQuietZoneModules,
        quietZone: page.qr.quietZone,
      });
    }
  }

  const joined = allTexts.join('\n');
  const subscriptionHits = (joined.match(/구독/g) ?? []).length;
  const forbiddenWordHits = Array.from(new Set(joined.match(new RegExp(POD_FORBIDDEN_COPY_RE.source, 'g')) ?? []));
  const koreanExclamationHits = joined.match(new RegExp(POD_KOREAN_EXCLAMATION_RE.source, 'g')) ?? [];

  return {
    spec: POD_A5_BLEED_SPEC,
    document: doc,
    qrVerification,
    copyAudit: {
      subscriptionHits,
      forbiddenWordHits,
      koreanExclamationHits,
      passed: subscriptionHits === 0 && forbiddenWordHits.length === 0 && koreanExclamationHits.length === 0,
    },
  };
}

export function isMediaBoxWithinPodSpec(widthPt: number, heightPt: number): boolean {
  const dw = Math.abs(widthPt - POD_A5_BLEED_SPEC.pageWidthPt);
  const dh = Math.abs(heightPt - POD_A5_BLEED_SPEC.pageHeightPt);
  return dw <= POD_A5_BLEED_SPEC.mediaBoxTolerancePt && dh <= POD_A5_BLEED_SPEC.mediaBoxTolerancePt;
}

export interface PageSafeBoxMm {
  readonly pageNumber: number;
  readonly isOddRecto: boolean;
  readonly leftFromTrimMm: number;
  readonly rightFromTrimMm: number;
  readonly topFromTrimMm: number;
  readonly bottomFromTrimMm: number;
  readonly innerGutterMm: number;
  readonly outerMarginMm: number;
  readonly leftFromSheetMm: number;
  readonly topFromSheetMm: number;
  readonly widthMm: number;
  readonly heightMm: number;
}

/**
 * 16쪽 A5 좌철(왼쪽 제본) 펼침면 대칭 안전 영역 계산.
 * - 홀수 쪽(우면/Recto, p.1,3,5,...,15): 좌측 제본 안쪽 여백 16mm, 우측 바깥 여백 12mm.
 * - 짝수 쪽(좌면/Verso, p.2,4,6,...,16): 우측 제본 안쪽 여백 16mm, 좌측 바깥 여백 12mm.
 * - 상하 여백 각 12.5mm (>= 12mm 엄격 보장, 콘텐츠 폭 120mm × 높이 185mm).
 */
export function getPageSafeBoxMm(pageNumber: number): PageSafeBoxMm {
  const isOddRecto = pageNumber % 2 === 1;
  const inner = POD_A5_BLEED_SPEC.innerGutterMm;
  const outer = POD_A5_BLEED_SPEC.outerMarginMm;
  const topBottom = POD_A5_BLEED_SPEC.topBottomMarginMm;
  const bleed = POD_A5_BLEED_SPEC.bleedMm;
  const leftFromTrimMm = isOddRecto ? inner : outer;
  const rightFromTrimMm = isOddRecto ? outer : inner;
  return {
    pageNumber,
    isOddRecto,
    leftFromTrimMm,
    rightFromTrimMm,
    topFromTrimMm: topBottom,
    bottomFromTrimMm: topBottom,
    innerGutterMm: inner,
    outerMarginMm: outer,
    leftFromSheetMm: bleed + leftFromTrimMm,
    topFromSheetMm: bleed + topBottom,
    widthMm: POD_A5_BLEED_SPEC.trimWidthMm - leftFromTrimMm - rightFromTrimMm,
    heightMm: POD_A5_BLEED_SPEC.trimHeightMm - topBottom * 2,
  };
}
