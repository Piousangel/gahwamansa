import type {ImageSourcePropType} from 'react-native';
import {HYBRID_ASSETS, type LivingFrameEntry} from '../data/stageADemoData';
import type {FamilySyncSnapshot} from '../lib/familySyncCore';
import {summarizeSundayShelfProgress} from './sundayStoryEngine';

export const PRINT_TARGET_ISSUE_PHOTOS = 18;
export const BOOKLET_TOTAL_PAGES = 16;

export interface FamilyTruthSummary {
  readonly photoCount: number;
  readonly voiceLetterCount: number;
  readonly sundayStoryCount: number;
  readonly totalRecords: number;
  readonly targetIssuePhotos: number;
  readonly clampedPrintPhotos: number;
  readonly remainingPrintPhotos: number;
  readonly curatedBookletPages: number;
  readonly bookletPagesLabel: string;
  readonly albumMastheadLabel: string;
  readonly printProgressLabel: string;
  readonly printProgressNote: string;
}

export interface LivingFrameLayoutBudgetInput {
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly fontScale: number;
  readonly insetTop: number;
  readonly insetBottom: number;
  readonly heartSent: boolean;
  readonly playing: boolean;
}

export interface LivingFrameLayoutBudget {
  readonly isCompactPhone: boolean;
  readonly isLargeFont: boolean;
  readonly isStackedActions: boolean;
  readonly isExtraLargeFont: boolean;
  readonly safeTopPad: number;
  readonly bottomSafeGuardH: number;
  readonly usableViewportHeight: number;
  readonly headerHeight: number;
  readonly heroHeight: number;
  readonly captionBlockHeight: number;
  readonly audioBarHeight: number;
  readonly actionsHeight: number;
  readonly firstFoldBottomPad: number;
  readonly estimatedFirstFoldHeight: number;
  readonly gestureCollisionPx: number;
}

/**
 * 16쪽 한지 소식지 단일 진실 쪽수 산식 (가족 앨범 ↔ 종이 소식지 100% 일치).
 * - 1쪽 표지 + 2쪽 차례 + 3~14쪽(최대 12쪽 사진) + 15쪽 일요 구술 = 최대 15쪽(16쪽은 뒤표지 판권).
 */
export function computeBookletCuratedPages(
  photoCount: number,
  sundayStoryCount: number,
): number {
  const safePhotos = Math.max(0, Math.floor(photoCount));
  const safeStories = Math.max(0, Math.floor(sundayStoryCount));
  if (safePhotos === 0 && safeStories === 0) {
    return 0;
  }
  const cover = safePhotos > 0 ? 1 : 0;
  const toc = 1;
  const photoPages = Math.min(12, safePhotos);
  const sundayPage = safeStories > 0 ? 1 : 0;
  return Math.min(15, cover + toc + photoPages + sundayPage);
}

/**
 * G-E01: 어르신 거실 액자 1.0x / 1.5x / 2.0x + 360dp 첫 화면 수직 예산 단일 계산기.
 * - 2.0x 큰 글씨에서도 사진 + 제목 + 0.85x 파형 + 마음/답장 2버튼이 첫 화면(scroll 0) 안에 100% 노출되고
 *   제스처 바와 0px 충돌하도록 컴팩트 헤더·사진 높이를 자동 조율한다.
 */
export function computeLivingFrameLayoutBudget(
  input: LivingFrameLayoutBudgetInput,
): LivingFrameLayoutBudget {
  const winW = input.viewportWidth > 0 ? input.viewportWidth : 390;
  const winH = input.viewportHeight > 0 ? input.viewportHeight : 844;
  const scale = Number.isFinite(input.fontScale) && input.fontScale > 0 ? input.fontScale : 1.0;
  const isCompactPhone = winW < 520;
  const isLargeFont = scale >= 1.35 && isCompactPhone;
  const isStackedActions = scale >= 1.45 && isCompactPhone;
  const isExtraLargeFont = scale >= 1.8 && isCompactPhone;

  const bottomSafeGuardH = Math.max(input.insetBottom, 16);
  const usableViewportHeight = Math.max(320, winH - bottomSafeGuardH);

  if (isExtraLargeFont) {
    // 실제 스타일 토큰과 1:1 공식 동기화 (C-1 + Round 3 P2-1):
    // - safeTopPad = max(8, insetTop + 4)
    // - headerHeight = 46 (b2FolioCompact 24*1.2=28.8 + elderTopPillCompact 44, 1줄 고정)
    // - captionBlockHeight = ceil(24*1.3*2) + 48(V4PhotoMetaNavRow 단줄 44+4) = 111dp (<= 112dp)
    // - audioBarHeight = paddingV(12) + border(2) + playRow(44) + gap(6) + secondRow(44) = 108dp (재생 시 +54dp 자막)
    // - actionsHeight = 56*2 + gap(8) = 120dp (elderLinenCompact minH 56, padV 6, maxScale 1.4)
    // - gaps = firstFold(8*2) + editorialDock(6) + actionsBlock(8) = 30dp
    const safeTopPad = Math.max(8, input.insetTop + 4);
    const headerHeight = 46;
    const captionBlockHeight = Math.ceil(24 * 1.3 * 2) + 48; // 111dp
    const audioBarHeight = input.playing ? 108 + 54 : 108;
    const heartBannerH = input.heartSent ? 46 : 0;
    const actionsHeight = 56 * 2 + 8; // 120dp
    const firstFoldBottomPad = 10;
    const gaps = 8 * 2 + 6 + 8; // 30dp
    const fixedChrome =
      safeTopPad +
      headerHeight +
      captionBlockHeight +
      audioBarHeight +
      heartBannerH +
      actionsHeight +
      firstFoldBottomPad +
      gaps;
    const availableForHero = usableViewportHeight - fixedChrome;
    // 360x740(insets 24/24, usable 716): fixedChrome=453 -> heroHeight=min(300, 263)=263 (충돌 0px)
    // 360x780(insets 0/0, usable 764): fixedChrome=433 -> heroHeight=min(300, 331)=300 (충돌 0px, >=300)
    const resolvedHero = Math.max(200, Math.min(300, availableForHero));
    const estimatedFirstFoldHeight = fixedChrome + resolvedHero;
    return {
      isCompactPhone,
      isLargeFont,
      isStackedActions,
      isExtraLargeFont,
      safeTopPad,
      bottomSafeGuardH,
      usableViewportHeight,
      headerHeight,
      heroHeight: resolvedHero,
      captionBlockHeight,
      audioBarHeight,
      actionsHeight,
      firstFoldBottomPad,
      estimatedFirstFoldHeight,
      gestureCollisionPx: Math.max(0, estimatedFirstFoldHeight - usableViewportHeight),
    };
  }

  if (isLargeFont) {
    const safeTopPad = Math.max(10, input.insetTop + 4);
    const headerHeight = 48;
    const captionBlockHeight = 88;
    const audioBarHeight = input.playing ? 120 : 88;
    const heartBannerH = input.heartSent ? 48 : 0;
    const actionsHeight = isStackedActions ? 124 : 58;
    const firstFoldBottomPad = 14;
    const gaps = 28;
    const fixedChrome =
      safeTopPad +
      headerHeight +
      captionBlockHeight +
      audioBarHeight +
      heartBannerH +
      actionsHeight +
      firstFoldBottomPad +
      gaps;
    const available = usableViewportHeight - fixedChrome;
    const rawTarget = input.heartSent
      ? Math.max(264, Math.min(304, Math.round(available)))
      : Math.max(284, Math.min(344, Math.round(available)));
    const heroHeight = Math.max(260, Math.min(rawTarget, Math.max(300, available)));
    const estimatedFirstFoldHeight = fixedChrome + heroHeight;
    return {
      isCompactPhone,
      isLargeFont,
      isStackedActions,
      isExtraLargeFont,
      safeTopPad,
      bottomSafeGuardH,
      usableViewportHeight,
      headerHeight,
      heroHeight,
      captionBlockHeight,
      audioBarHeight,
      actionsHeight,
      firstFoldBottomPad,
      estimatedFirstFoldHeight,
      gestureCollisionPx: Math.max(0, estimatedFirstFoldHeight - usableViewportHeight),
    };
  }

  // 1.0x 기본 스케일
  const safeTopPad = Math.max(12, input.insetTop + 4);
  const firstFoldBottomPad = 24;
  const reservedVerticalDp = input.heartSent ? 396 : 328;
  const availableHeroH = usableViewportHeight - safeTopPad - firstFoldBottomPad - reservedVerticalDp;
  const baseHeroHeight = input.heartSent
    ? Math.max(360, Math.min(416, Math.round(availableHeroH)))
    : Math.max(440, Math.min(476, Math.round(availableHeroH)));
  const clampedBaseHero =
    winH < 800 && !input.heartSent
      ? Math.max(340, Math.min(baseHeroHeight, Math.round(usableViewportHeight - 340)))
      : baseHeroHeight;
  const heroHeight = input.playing
    ? Math.max(240, clampedBaseHero - 76)
    : clampedBaseHero;
  const headerHeight = 48;
  const captionBlockHeight = 76;
  const audioBarHeight = input.playing ? 114 : 74;
  const heartBannerH = input.heartSent ? 56 : 0;
  const actionsHeight = 56;
  const gaps = 36;
  const estimatedFirstFoldHeight =
    safeTopPad +
    headerHeight +
    heroHeight +
    captionBlockHeight +
    audioBarHeight +
    heartBannerH +
    actionsHeight +
    firstFoldBottomPad +
    gaps;

  return {
    isCompactPhone,
    isLargeFont,
    isStackedActions,
    isExtraLargeFont,
    safeTopPad,
    bottomSafeGuardH,
    usableViewportHeight,
    headerHeight,
    heroHeight,
    captionBlockHeight,
    audioBarHeight,
    actionsHeight,
    firstFoldBottomPad,
    estimatedFirstFoldHeight,
    gestureCollisionPx: Math.max(0, estimatedFirstFoldHeight - usableViewportHeight),
  };
}

export interface BookMockupPair {
  readonly leftPhoto: ImageSourcePropType;
  readonly leftPhotoAlt: string;
  readonly leftCaption: string;
  readonly rightPhoto: ImageSourcePropType;
  readonly rightPhotoAlt: string;
  readonly rightCaption: string;
  readonly rightMeta: string;
}

/**
 * 가화만사성 v4.2 가족 단일 진실 소스(Single Source of Truth) 셀렉터.
 * - 어르신 거실 액자 · 야간 OLED · 16쪽 한지 화보집 · 종이 소식지 · 가족 앨범/계절 달력 5곳의
 *   사진 수 · 일요 구술 수 · 총 기록 수 · 18장 진행도를 단 하나의 진실 계산으로 동기화한다.
 * - 100% 비-상업 순수 모듈(ParentStack/ChildStack 공용 안전).
 */
export function selectFamilyTruthSummary(
  snapshot: Pick<FamilySyncSnapshot, 'letters' | 'sundayArchive'>,
  overrides?: {
    readonly collectedPhotoCount?: number;
    readonly recordedStoryCount?: number;
  },
): FamilyTruthSummary {
  const shelf = summarizeSundayShelfProgress(snapshot.sundayArchive);
  const photoCount = Math.max(0, overrides?.collectedPhotoCount ?? snapshot.letters.length);
  const voiceLetterCount = snapshot.letters.filter(item => item.voiceDurationSec > 0).length;
  const sundayStoryCount = Math.max(0, overrides?.recordedStoryCount ?? shelf.recordedCount);
  const totalRecords = photoCount + sundayStoryCount;
  const clampedPrintPhotos = Math.max(0, Math.min(PRINT_TARGET_ISSUE_PHOTOS, photoCount));
  const remainingPrintPhotos = Math.max(0, PRINT_TARGET_ISSUE_PHOTOS - clampedPrintPhotos);
  const curatedBookletPages = computeBookletCuratedPages(photoCount, sundayStoryCount);

  return {
    photoCount,
    voiceLetterCount,
    sundayStoryCount,
    totalRecords,
    targetIssuePhotos: PRINT_TARGET_ISSUE_PHOTOS,
    clampedPrintPhotos,
    remainingPrintPhotos,
    curatedBookletPages,
    bookletPagesLabel: `${BOOKLET_TOTAL_PAGES}쪽 중 ${curatedBookletPages}쪽 구성됨`,
    albumMastheadLabel: `사진 ${photoCount}장 모임 · 일요 구술 ${sundayStoryCount}편 · 총 ${totalRecords}기록`,
    printProgressLabel: `${clampedPrintPhotos} / ${PRINT_TARGET_ISSUE_PHOTOS}장 모임`,
    printProgressNote:
      remainingPrintPhotos > 0
        ? `사진 ${remainingPrintPhotos}장만 더 모이면 16쪽 코튼 한지 책자로 엮어 드립니다`
        : '16쪽 코튼 한지 책자로 바로 엮을 수 있는 사진이 모두 모였습니다',
  };
}

/**
 * 종이 소식지 실물 책자 목업(V4FamilyBookMockup) 좌·우 2장 단일 진실 셀렉터.
 * - 첫 화면 스톡 책자 정물(photoPhotobookStill)을 제외하고 최신 실제 가족 사진 2장을 선택한다.
 * - 사진이 1장뿐이고 그 사진이 photoTangerineFilm인 단건 엣지(Info-2)에서도 우측이 photoSeochonFilm으로
 *   자동 분기되어 좌·우 사진 중복 0건을 보장한다.
 */
export function selectBookMockupPair(letters: readonly LivingFrameEntry[]): BookMockupPair {
  const familyLetters = letters.filter(item => item.photo !== HYBRID_ASSETS.photoPhotobookStill);
  const leftEntry = familyLetters[0];
  const rightEntry = familyLetters.find(item => item.photo !== leftEntry?.photo);

  const leftPhoto = leftEntry?.photo ?? HYBRID_ASSETS.photoSeochonFilm;
  const useSeochonFallbackRight = leftPhoto === HYBRID_ASSETS.photoTangerineFilm;
  const fallbackRightPhoto = useSeochonFallbackRight
    ? HYBRID_ASSETS.photoSeochonFilm
    : HYBRID_ASSETS.photoTangerineFilm;

  return {
    leftPhoto,
    leftPhotoAlt:
      leftEntry?.photoAlt ?? '서촌 한옥 돌담길을 어머니와 딸이 나란히 걷는 가족 사진',
    leftCaption: leftEntry
      ? `${leftEntry.thumbLabel} · ${leftEntry.senderRoleLabel} ${leftEntry.senderName}`
      : '서촌 · 막내 지은',
    rightPhoto: rightEntry?.photo ?? fallbackRightPhoto,
    rightPhotoAlt:
      rightEntry?.photoAlt ??
      (useSeochonFallbackRight
        ? '서촌 한옥 돌담길을 어머니와 딸이 나란히 걷는 가족 사진'
        : '겨울 햇살 아래 할머니와 손자가 귤을 나누며 웃는 가족 사진'),
    rightCaption: rightEntry
      ? rightEntry.caption.trim()
      : useSeochonFallbackRight
        ? '서촌 돌담길 걸으며\n어머니와 웃던 오후'
        : '겨울 귤 까먹으며\n할머니와 웃던 오후',
    rightMeta: rightEntry
      ? `${rightEntry.senderRoleLabel} ${rightEntry.senderName} · 음성 QR 수록`
      : useSeochonFallbackRight
        ? '막내 지은 · 음성 QR 수록'
        : '큰딸 수진 · 음성 QR 수록',
  };
}
