import type {ImageSourcePropType} from 'react-native';
import {
  STAGE_A_FAMILY_RELAY,
  STAGE_A_LIVING_FRAME_ENTRIES,
  STAGE_A_PHOTOS,
  STAGE_A_SUNDAY_ARCHIVE,
} from '../data/stageADemoData';
import {PERMANENT_FAMILY_PROMISES, type FamilyPromiseSpec} from './familyPromises';
import {generateQrMatrix, type QrMatrixResult} from './qrMatrixCore';

export const MAGAZINE_PAGE_COUNT = 16;
export const MAGAZINE_MAX_PHOTOS = 24;
export const MAGAZINE_MAX_PARTICIPANTS = 8;

/**
 * 현재 KST 기준 연월 호수 라벨 동적 생성기 (하드코딩 '2026년 12월호' 제거).
 */
export function formatCurrentKstIssueLabel(nowMs: number = Date.now()): string {
  const safeMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const kst = new Date(safeMs + 9 * 60 * 60 * 1000);
  const year = kst.getUTCFullYear();
  const month = kst.getUTCMonth() + 1;
  return `${year}년 ${month}월호`;
}

export const MAGAZINE_PAPER_SPEC = {
  format: 'A5 (148×210mm)',
  paperStock: '고급 무광 코튼 한지 (준등기 185g 규격)',
  typography: '큰글씨 20pt 명조',
  postalTier: '우체국 준등기',
} as const;

export interface MagazinePhotoInput {
  readonly id: string;
  readonly senderName: string;
  readonly senderRoleLabel: string;
  readonly dateLabel: string;
  readonly caption: string;
  readonly photo: ImageSourcePropType;
  readonly photoAlt: string;
  readonly voiceToken?: string;
  readonly voiceDurationSec?: number;
}

export interface MagazineParticipantInput {
  readonly id: string;
  readonly name: string;
  readonly roleLabel: string;
  readonly contributionNote?: string;
}

export interface MagazineSundayHighlightInput {
  readonly week: number;
  readonly chapterTitle: string;
  readonly seasonLabel?: string;
  readonly holidayTag?: string;
  readonly question: string;
  readonly recordedDate: string;
  readonly durationLabel: string;
  readonly editedTranscript: string;
  readonly voiceToken: string;
}

export type MagazineSeasonId = 'spring' | 'summer' | 'autumn' | 'winter';

export interface MagazineCoverPaletteMeta {
  readonly surface: string;
  readonly innerMat: string;
  readonly titleInk: string;
  readonly bodyInk: string;
  readonly accentInk: string;
  readonly sealBg: string;
  readonly sealInk: string;
  readonly spineAccent: string;
  readonly ornamentStroke: string;
  readonly ornamentAlpha: number;
}

export interface MagazineCoverThemeMeta {
  readonly milestoneId: 'seollal' | 'parents_day' | 'chuseok' | 'birthday';
  readonly badgeLabel: string;
  readonly verticalTitle: string;
  readonly sealStamp?: string;
  readonly title: string;
  readonly subtitle: string;
  readonly dedication: string;
  readonly editorialToneNote: string;
  readonly paperSpecLabel: string;
  readonly palette: MagazineCoverPaletteMeta;
}

export interface MonthlyMagazineInput {
  readonly familyName: string;
  readonly issueLabel: string;
  readonly seasonId?: MagazineSeasonId;
  readonly milestoneCover?: MagazineCoverThemeMeta | null;
  readonly photos: readonly MagazinePhotoInput[];
  readonly sundayHighlight?: MagazineSundayHighlightInput | null;
  readonly participants?: readonly MagazineParticipantInput[];
}

export interface MagazinePhotoSlot {
  readonly id: string;
  readonly senderLine: string;
  readonly dateLabel: string;
  readonly caption: string;
  readonly photo: ImageSourcePropType;
  readonly photoAlt: string;
  readonly voiceDurationLabel?: string;
  readonly voiceUrl?: string;
  readonly qr?: QrMatrixResult;
}

export interface MagazineCoverPage {
  readonly pageNumber: 1;
  readonly kind: 'cover';
  readonly issueLabel: string;
  readonly familyName: string;
  readonly title: string;
  readonly subtitle: string;
  readonly heroPhoto: ImageSourcePropType;
  readonly heroPhotoAlt: string;
  readonly paperSpecLabel: string;
  readonly milestoneCover?: MagazineCoverThemeMeta;
}

export interface MagazineTocPage {
  readonly pageNumber: 2;
  readonly kind: 'toc';
  readonly issueLabel: string;
  readonly heading: string;
  readonly sections: readonly {readonly label: string; readonly pageRange: string}[];
  readonly participants: readonly MagazineParticipantInput[];
}

export interface MagazinePhotoPage {
  readonly pageNumber: number; // 3..14
  readonly kind: 'photo_page';
  readonly spreadIndex: number; // 1..6
  readonly sectionTitle: string;
  readonly slots: readonly MagazinePhotoSlot[];
  readonly quietNote?: string;
}

export interface MagazineSundayStoryPage {
  readonly pageNumber: 15;
  readonly kind: 'sunday_story';
  readonly week: number;
  readonly chapterTitle: string;
  readonly seasonLabel?: string;
  readonly holidayTag?: string;
  readonly question: string;
  readonly recordedDate: string;
  readonly durationLabel: string;
  readonly editedTranscript: string;
  readonly voiceUrl: string;
  readonly qr: QrMatrixResult;
}

export interface MagazineSundayRestPage {
  readonly pageNumber: 15;
  readonly kind: 'sunday_story_rest';
  readonly chapterTitle: string;
  readonly question: string;
  readonly recordedDate: string;
  readonly editedTranscript: string;
  readonly isEditorialRest: true;
}

export interface MagazineBackCoverPage {
  readonly pageNumber: 16;
  readonly kind: 'back_cover';
  readonly familyName: string;
  readonly issueLabel: string;
  readonly lifetimeGuaranteeLine: string;
  readonly promises: readonly FamilyPromiseSpec[];
  readonly colophon: string;
}

export type MagazinePage =
  | MagazineCoverPage
  | MagazineTocPage
  | MagazinePhotoPage
  | MagazineSundayStoryPage
  | MagazineSundayRestPage
  | MagazineBackCoverPage;

export interface MagazineSpread {
  readonly spreadNumber: number; // 1..8
  readonly label: string;
  readonly left: MagazinePage;
  readonly right: MagazinePage;
}

export interface MonthlyMagazineDocument {
  readonly familyName: string;
  readonly issueLabel: string;
  readonly paperSpec: typeof MAGAZINE_PAPER_SPEC;
  readonly photoCount: number;
  readonly qrUrls: readonly string[];
  readonly pages: readonly MagazinePage[];
}

export function buildVoiceQrUrl(token: string): string {
  const clean = token.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'family-voice';
  return `https://gahwamansa.com/v/${clean}`;
}

function formatDurationBadge(sec?: number): string | undefined {
  if (!sec || sec <= 0) {
    return undefined;
  }
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

const PHOTO_SPREAD_TITLES_BY_SEASON: Readonly<Record<MagazineSeasonId, readonly string[]>> = {
  spring: [
    '봄빛 나들이와 웃음',
    '따뜻한 봄날 식탁',
    '거실의 웃음소리',
    '가족의 작은 하루',
    '꽃이 머문 풍경',
    '마음을 전한 순간',
  ],
  summer: [
    '여름 그늘과 웃음',
    '정갈한 여름 식탁',
    '거실의 웃음소리',
    '가족의 작은 하루',
    '초록이 머문 풍경',
    '마음을 전한 순간',
  ],
  autumn: [
    '가을 단풍과 웃음',
    '넉넉한 가을 식탁',
    '거실의 웃음소리',
    '가족의 작은 하루',
    '단풍이 머문 풍경',
    '마음을 전한 순간',
  ],
  winter: [
    '겨울 나들이와 웃음',
    '따뜻한 집밥 식탁',
    '거실의 웃음소리',
    '가족의 작은 하루',
    '계절이 머문 풍경',
    '마음을 전한 순간',
  ],
};

/**
 * 월간 16쪽 종이 소식지 자동 조판 엔진.
 * - 입력 사진(최대 24장)과 이달의 일요 구술 1편을 정확히 16쪽 출판 규격으로 배치한다.
 * - 모든 음성 편지와 일요 구술에 실제 스캔 가능한 ISO/IEC 18004 QR 매트릭스를 생성한다.
 */
export function buildMonthlyMagazine(input: MonthlyMagazineInput): MonthlyMagazineDocument {
  const familyName = input.familyName.trim() || '우리 집';
  const issueLabel = input.issueLabel.trim() || formatCurrentKstIssueLabel();
  const seasonTitles = PHOTO_SPREAD_TITLES_BY_SEASON[input.seasonId ?? 'winter'];
  const boundedPhotos = input.photos.slice(0, MAGAZINE_MAX_PHOTOS);
  const qrUrls: string[] = [];

  const hero = boundedPhotos[0] ?? {
    id: 'fallback-hero',
    senderName: '가족',
    senderRoleLabel: '식구',
    dateLabel: issueLabel,
    caption: '온 가족의 하루를 한 권에 담았습니다',
    photo: STAGE_A_PHOTOS.ginkgoPark,
    photoAlt: '가족이 함께 걷는 공원 사진',
  };

  // p.1 표지 (인쇄소 기술 사양 비노출 · 어르신용 담백한 판권 · 4대 기념일 특별 표지 호환)
  const milestoneCover = input.milestoneCover ?? undefined;
  const coverPage: MagazineCoverPage = {
    pageNumber: 1,
    kind: 'cover',
    issueLabel,
    familyName,
    title: milestoneCover?.title || `${familyName} 월간 소식지`,
    subtitle:
      milestoneCover?.subtitle ||
      '큰 글씨로 천천히 읽고,\n목소리로 다시 듣는 우리 집 한\u00A0달',
    heroPhoto: hero.photo,
    heroPhotoAlt: hero.photoAlt,
    paperSpecLabel:
      milestoneCover?.paperSpecLabel || '큰글씨 사진책 · 음성 QR 수록',
    milestoneCover,
  };

  // p.2 차례 & 가족 참여자(최대 8명 — 빈 배열 명시 전달 시 허위 데모 참여자를 합성하지 않음)
  const rawParticipants: readonly MagazineParticipantInput[] =
    input.participants !== undefined
      ? input.participants
      : STAGE_A_FAMILY_RELAY.map(m => ({
          id: m.id,
          name: m.name,
          roleLabel: m.roleLabel,
          contributionNote: m.statusText,
        }));
  const participants = rawParticipants.slice(0, MAGAZINE_MAX_PARTICIPANTS);

  const sundayHighlight = input.sundayHighlight ?? null;
  const tocPage: MagazineTocPage = {
    pageNumber: 2,
    kind: 'toc',
    issueLabel,
    heading: '이번 달 차례와 함께한 가족',
    sections: [
      {label: '표지 · 우리 집 이달의 사진', pageRange: '1쪽'},
      {label: '차례와 가족 참여자 명단', pageRange: '2쪽'},
      {label: `가족 사진과 목소리 편지 (${boundedPhotos.length}장)`, pageRange: '3~14쪽'},
      {
        label: sundayHighlight
          ? `이달의 일요일 인생 이야기 · ${sundayHighlight.week}주차`
          : '이달의 일요일 인생 이야기 자리 (한지 여백)',
        pageRange: '15쪽',
      },
      {label: '3대 영구 가족 약속', pageRange: '16쪽'},
    ],
    participants,
  };

  // p.3 ~ p.14: 6개 펼침면 = 12쪽 (최대 24장, 쪽당 최대 2장 균형 배분)
  const photoBuckets: MagazinePhotoInput[][] = Array.from({length: 12}, () => []);
  boundedPhotos.forEach((photo, idx) => {
    const pageIdx = idx < 12 ? idx : idx - 12;
    photoBuckets[pageIdx].push(photo);
  });

  const photoPages: MagazinePhotoPage[] = photoBuckets.map((bucket, idx) => {
    const pageNumber = idx + 3;
    const spreadIndex = Math.floor(idx / 2) + 1;
    const sectionTitle = seasonTitles[spreadIndex - 1] ?? '우리 집 기록';
    const slots: MagazinePhotoSlot[] = bucket.map(item => {
      let voiceUrl: string | undefined;
      let qr: QrMatrixResult | undefined;
      if (item.voiceToken) {
        voiceUrl = buildVoiceQrUrl(item.voiceToken);
        qr = generateQrMatrix(voiceUrl);
        qrUrls.push(voiceUrl);
      }
      return {
        id: item.id,
        senderLine: `${item.senderRoleLabel} ${item.senderName}`,
        dateLabel: item.dateLabel,
        caption: item.caption,
        photo: item.photo,
        photoAlt: item.photoAlt,
        voiceDurationLabel: formatDurationBadge(item.voiceDurationSec),
        voiceUrl,
        qr,
      };
    });

    return {
      pageNumber,
      kind: 'photo_page',
      spreadIndex,
      sectionTitle,
      slots,
      quietNote:
        slots.length === 0
          ? '이번 달에 남겨 둔 여백입니다. 다음 호에는 더 많은 가족의 하루가 채워집니다.'
          : undefined,
    };
  });

  // p.15 이달의 일요일 인생 이야기 (기록이 없을 때는 데모 구술을 합성하지 않고 정직한 한지 여백으로 마감)
  let sundayPage: MagazineSundayStoryPage | MagazineSundayRestPage;
  if (sundayHighlight) {
    const sundayVoiceUrl = buildVoiceQrUrl(sundayHighlight.voiceToken);
    const sundayQr = generateQrMatrix(sundayVoiceUrl);
    qrUrls.push(sundayVoiceUrl);

    sundayPage = {
      pageNumber: 15,
      kind: 'sunday_story',
      week: sundayHighlight.week,
      chapterTitle: sundayHighlight.chapterTitle,
      seasonLabel: sundayHighlight.seasonLabel,
      holidayTag: sundayHighlight.holidayTag,
      question: sundayHighlight.question,
      recordedDate: sundayHighlight.recordedDate,
      durationLabel: sundayHighlight.durationLabel,
      editedTranscript: sundayHighlight.editedTranscript,
      voiceUrl: sundayVoiceUrl,
      qr: sundayQr,
    };
  } else {
    sundayPage = {
      pageNumber: 15,
      kind: 'sunday_story_rest',
      chapterTitle: '일요일 인생 이야기 한지 여백',
      question: '이달의 일요일 인생 이야기 자리',
      recordedDate: `${issueLabel} 편집 여백`,
      editedTranscript:
        '부모님이 편한 일요일에 들려주신 이야기가 15쪽에 큰 글씨와 음성 QR로 실려요. 지금은 손글씨 메모를 남겨 둘 수 있는 한지 여백이에요.',
      isEditorialRest: true,
    };
  }

  // p.16 뒤표지 (3대 영구 가족 약속 · "구독"/"평생" 0건)
  const backCoverPage: MagazineBackCoverPage = {
    pageNumber: 16,
    kind: 'back_cover',
    familyName,
    issueLabel,
    lifetimeGuaranteeLine: '목소리 QR 영구 재생 보장 · 멤버십 없이도 영구 보관',
    promises: PERMANENT_FAMILY_PROMISES,
    colophon: `발행 ${issueLabel} · 가화만사성 가족 아카이브 · 무광 코튼지`,
  };

  const pages: readonly MagazinePage[] = [
    coverPage,
    tocPage,
    ...photoPages,
    sundayPage,
    backCoverPage,
  ];

  return {
    familyName,
    issueLabel,
    paperSpec: MAGAZINE_PAPER_SPEC,
    photoCount: boundedPhotos.length,
    qrUrls,
    pages,
  };
}

export interface MagazineTruthSummary {
  readonly photoCount: number;
  readonly photoQrCount: number;
  readonly sundayQrCount: number;
  readonly totalQrCount: number;
}

/**
 * 16쪽 화보집 단일 진실 소스 셀렉터 (G3-08).
 * - p.1·p.2·p.3~14·p.15 실제 렌더 페이지에서 사진 매수와 음성 QR 개수를 단일 계산해 불일치 0건 보장.
 */
export function selectMagazineTruthSummary(doc: MonthlyMagazineDocument): MagazineTruthSummary {
  let photoCount = 0;
  let photoQrCount = 0;
  let sundayQrCount = 0;
  for (const page of doc.pages) {
    if (page.kind === 'photo_page') {
      photoCount += page.slots.length;
      for (const slot of page.slots) {
        if (slot.qr) {
          photoQrCount += 1;
        }
      }
    } else if (page.kind === 'sunday_story' && page.qr) {
      sundayQrCount += 1;
    }
  }
  return {
    photoCount,
    photoQrCount,
    sundayQrCount,
    totalQrCount: photoQrCount + sundayQrCount,
  };
}

export function groupMagazineSpreads(doc: MonthlyMagazineDocument): readonly MagazineSpread[] {
  const spreads: MagazineSpread[] = [];
  for (let i = 0; i < doc.pages.length; i += 2) {
    const left = doc.pages[i];
    const right = doc.pages[i + 1];
    if (left && right) {
      spreads.push({
        spreadNumber: i / 2 + 1,
        label: `${left.pageNumber}–${right.pageNumber}쪽`,
        left,
        right,
      });
    }
  }
  return spreads;
}

/**
 * 기본 12월호 가족 소식지 시드 생성기 (실사 사진 + 일요 구술 하이라이트 연동).
 */
export function createDefaultMonthlyMagazine(overrides?: {
  readonly familyName?: string;
  readonly issueLabel?: string;
  readonly photos?: readonly MagazinePhotoInput[];
  readonly participants?: readonly MagazineParticipantInput[];
  readonly sundayTranscript?: string;
  readonly sundayHighlight?: Partial<MagazineSundayHighlightInput>;
}): MonthlyMagazineDocument {
  const baseEntries = STAGE_A_LIVING_FRAME_ENTRIES;
  const extendedCaptions: readonly {
    id: string;
    senderName: string;
    senderRoleLabel: string;
    dateLabel: string;
    caption: string;
    photo: ImageSourcePropType;
    photoAlt: string;
    voiceToken: string;
    voiceDurationSec: number;
  }[] = [
    {
      id: 'mag-01',
      senderName: baseEntries[0].senderName,
      senderRoleLabel: baseEntries[0].senderRoleLabel,
      dateLabel: '12월 2일 수요일',
      caption: baseEntries[0].caption,
      photo: baseEntries[0].photo,
      photoAlt: baseEntries[0].photoAlt,
      voiceToken: 'ginkgo2612a',
      voiceDurationSec: 18,
    },
    {
      id: 'mag-02',
      senderName: baseEntries[1].senderName,
      senderRoleLabel: baseEntries[1].senderRoleLabel,
      dateLabel: '12월 5일 토요일',
      caption: baseEntries[1].caption,
      photo: baseEntries[1].photo,
      photoAlt: baseEntries[1].photoAlt,
      voiceToken: 'lunch2612b',
      voiceDurationSec: 16,
    },
    {
      id: 'mag-03',
      senderName: baseEntries[2].senderName,
      senderRoleLabel: baseEntries[2].senderRoleLabel,
      dateLabel: '12월 8일 화요일',
      caption: baseEntries[2].caption,
      photo: baseEntries[2].photo,
      photoAlt: baseEntries[2].photoAlt,
      voiceToken: 'tangerine12c',
      voiceDurationSec: 12,
    },
    {
      id: 'mag-04',
      senderName: '민수',
      senderRoleLabel: '아들',
      dateLabel: '12월 10일 목요일',
      caption: '아침 찻잔 옆에 햇살이 곱게 내려앉아 어머니 생각이 났습니다',
      photo: STAGE_A_PHOTOS.sundayMorningTeacup,
      photoAlt: '따뜻한 아침 찻잔이 놓인 식탁 사진',
      voiceToken: 'teacup2612d',
      voiceDurationSec: 21,
    },
    {
      id: 'mag-05',
      senderName: '지은',
      senderRoleLabel: '며느리',
      dateLabel: '12월 13일 일요일',
      caption: '어머니께서 알려 주신 대로 배추국을 끓여 저녁 밥상을 차렸어요',
      photo: STAGE_A_PHOTOS.homemadeLunch,
      photoAlt: '따뜻한 집밥 식탁 사진',
      voiceToken: 'dinner2612e',
      voiceDurationSec: 15,
    },
    {
      id: 'mag-06',
      senderName: '수진',
      senderRoleLabel: '큰딸',
      dateLabel: '12월 15일 화요일',
      caption: '서준이가 할머니 드릴 겨울 귤을 손수 골라 상자에 담았어요',
      photo: STAGE_A_PHOTOS.motherDaughterTangerines,
      photoAlt: '가족이 귤을 나누며 미소 짓는 사진',
      voiceToken: 'winter2612f',
      voiceDurationSec: 19,
    },
    {
      id: 'mag-07',
      senderName: '현우',
      senderRoleLabel: '사위',
      dateLabel: '12월 18일 금요일',
      caption: '주말 겨울 산책길에 따스한 햇살이 내려앉아 사진으로 남겼습니다',
      photo: STAGE_A_PHOTOS.seochonFilm,
      photoAlt: '겨울 햇살 아래 가족이 나란히 걷는 산책길 사진',
      voiceToken: 'walk2612g',
      voiceDurationSec: 14,
    },
    {
      id: 'mag-08',
      senderName: '민수',
      senderRoleLabel: '아들',
      dateLabel: '12월 20일 일요일',
      caption: '어머니 구술 원고를 읽으며 온 식구가 한참 옛날이야기를 나눴어요',
      photo: STAGE_A_PHOTOS.oatmealLinenAutobiography,
      photoAlt: '오트밀 린넨 가족 연감 사진',
      voiceToken: 'book2612h',
      voiceDurationSec: 24,
    },
    {
      id: 'mag-09',
      senderName: '서준',
      senderRoleLabel: '손자',
      dateLabel: '12월 22일 화요일',
      caption: '할머니, 추운 날 감기 조심하시고 설날에 꼭 또 만나요',
      photo: STAGE_A_PHOTOS.motherDaughterTangerines,
      photoAlt: '따뜻한 실내에서 웃는 가족 사진',
      voiceToken: 'seojun2612i',
      voiceDurationSec: 11,
    },
    {
      id: 'mag-10',
      senderName: '지은',
      senderRoleLabel: '며느리',
      dateLabel: '12월 24일 목요일',
      caption: '겨울 아침 따뜻한 보리차 한 잔 마시며 인사 전합니다',
      photo: STAGE_A_PHOTOS.sundayMorningTeacup,
      photoAlt: '겨울 아침 찻잔 사진',
      voiceToken: 'morning2612j',
      voiceDurationSec: 17,
    },
    {
      id: 'mag-11',
      senderName: '수진',
      senderRoleLabel: '큰딸',
      dateLabel: '12월 26일 토요일',
      caption: '겨울 반찬 챙겨 보내 드렸어요. 저녁에 따뜻하게 데워 드세요',
      photo: STAGE_A_PHOTOS.homemadeLunch,
      photoAlt: '정갈한 집밥 반찬 사진',
      voiceToken: 'meal2612k',
      voiceDurationSec: 20,
    },
    {
      id: 'mag-12',
      senderName: '현우',
      senderRoleLabel: '사위',
      dateLabel: '12월 28일 월요일',
      caption: '한 해 동안 건강히 지내 주셔서 감사합니다. 새해 복 많이 받으세요',
      photo: STAGE_A_PHOTOS.sundayMorningTeacup,
      photoAlt: '겨울 아침 따뜻한 찻잔이 놓인 가족 식탁 사진',
      voiceToken: 'yearend2612l',
      voiceDurationSec: 22,
    },
  ];

  const sunday = STAGE_A_SUNDAY_ARCHIVE[0];
  const highlightOverride = overrides?.sundayHighlight;
  const resolvedPhotos =
    overrides?.photos && overrides.photos.length > 0 ? overrides.photos : extendedCaptions;
  return buildMonthlyMagazine({
    familyName: overrides?.familyName ?? '우리 집 가족',
    issueLabel: overrides?.issueLabel ?? formatCurrentKstIssueLabel(),
    photos: resolvedPhotos,
    sundayHighlight: {
      week: highlightOverride?.week ?? sunday.week,
      chapterTitle: highlightOverride?.chapterTitle ?? sunday.chapterTitle,
      seasonLabel: highlightOverride?.seasonLabel ?? '겨울 · 어린 날',
      holidayTag: highlightOverride?.holidayTag ?? '새해 첫 주 · 골목 추억',
      question: highlightOverride?.question ?? sunday.question,
      recordedDate: highlightOverride?.recordedDate ?? sunday.recordedDate,
      durationLabel: highlightOverride?.durationLabel ?? sunday.durationLabel,
      editedTranscript:
        highlightOverride?.editedTranscript ?? overrides?.sundayTranscript ?? sunday.editedTranscript,
      voiceToken: highlightOverride?.voiceToken ?? 'sunday-w01-2612',
    },
    participants:
      overrides?.participants ?? [
        {id: 'p-1', name: '어머니', roleLabel: '부모님', contributionNote: '일요일 구술 1편'},
        {id: 'p-2', name: '아버지', roleLabel: '부모님', contributionNote: '함께 감상'},
        {id: 'p-3', name: '수진', roleLabel: '큰딸', contributionNote: '사진 3장 · 목소리'},
        {id: 'p-4', name: '민수', roleLabel: '아들', contributionNote: '사진 2장 · 목소리'},
        {id: 'p-5', name: '현우', roleLabel: '사위', contributionNote: '사진 3장 · 목소리'},
        {id: 'p-6', name: '지은', roleLabel: '며느리', contributionNote: '사진 2장 · 목소리'},
        {id: 'p-7', name: '서준', roleLabel: '손자', contributionNote: '사진 2장 · 목소리'},
      ],
  });
}
