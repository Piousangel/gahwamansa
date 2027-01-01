import type {ImageSourcePropType} from 'react-native';
import {HYBRID_ASSETS, type LivingFrameEntry} from '../data/stageADemoData';
import type {FamilySyncSnapshot} from '../lib/familySyncCore';
import {summarizeSundayShelfProgress} from './sundayStoryEngine';

export const PRINT_TARGET_ISSUE_PHOTOS = 18;

export interface FamilyTruthSummary {
  readonly photoCount: number;
  readonly voiceLetterCount: number;
  readonly sundayStoryCount: number;
  readonly totalRecords: number;
  readonly targetIssuePhotos: number;
  readonly clampedPrintPhotos: number;
  readonly remainingPrintPhotos: number;
  readonly albumMastheadLabel: string;
  readonly printProgressLabel: string;
  readonly printProgressNote: string;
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

  return {
    photoCount,
    voiceLetterCount,
    sundayStoryCount,
    totalRecords,
    targetIssuePhotos: PRINT_TARGET_ISSUE_PHOTOS,
    clampedPrintPhotos,
    remainingPrintPhotos,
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
      ? rightEntry.caption.replace(/\n/g, ' ')
      : useSeochonFallbackRight
        ? '서촌 돌담길 걸으며 어머니와 웃던 오후'
        : '겨울 귤 까먹으며 할머니와 웃던 오후',
    rightMeta: rightEntry
      ? `${rightEntry.senderRoleLabel} ${rightEntry.senderName} · 음성 QR 수록`
      : useSeochonFallbackRight
        ? '막내 지은 · 음성 QR 수록'
        : '큰딸 수진 · 음성 QR 수록',
  };
}
