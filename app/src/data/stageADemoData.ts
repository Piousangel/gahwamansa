import type {ImageSourcePropType} from 'react-native';
import type {SenderRelation} from '../shared/relationQuickReplies';

export interface LivingFrameEntry {
  readonly id: string;
  readonly senderName: string;
  readonly senderRoleLabel: string;
  readonly relation: SenderRelation;
  readonly dateLabel: string;
  readonly folioSeason?: string;
  readonly caption: string;
  readonly voiceTranscript: string;
  readonly voiceDurationSec: number;
  readonly voiceUri?: string;
  readonly thumbLabel: string;
  readonly photo: ImageSourcePropType;
  readonly photoAlt: string;
}

export interface FamilyRelayMember {
  readonly id: string;
  readonly name: string;
  readonly roleLabel: string;
  readonly statusText: string;
  readonly sentCountThisWeek: number;
  readonly isNextTurn?: boolean;
}

export interface QuickMissionItem {
  readonly id: 'one_year_ago' | 'sky_now' | 'lunch_table' | 'weekend_walk' | 'warm_tea';
  readonly title: string;
  readonly subtitle: string;
  readonly defaultMemo: string;
  readonly photoIndex: number;
}

export interface SundayInterviewArchiveItem {
  readonly week: number;
  readonly chapterTitle: string;
  readonly question: string;
  readonly recordedDate: string;
  readonly durationLabel: string;
  readonly voiceDurationSec: number;
  readonly voiceUri?: string;
  readonly rawTranscript: string;
  readonly editedTranscript: string;
  readonly reviewedByChild: boolean;
}

export const HYBRID_ASSETS = {
  emblemKinfolkPlum: require('../assets/hybrid/emblem-kinfolk-plum.png') as ImageSourcePropType,
  spotBotanicalAlpha: require('../assets/hybrid/spot-botanical-alpha.png') as ImageSourcePropType,
  photoSeochonFilm: require('../assets/hybrid/photo-seochon-film.jpg') as ImageSourcePropType,
  photoTangerineFilm: require('../assets/hybrid/photo-tangerine-film.jpg') as ImageSourcePropType,
  photoPhotobookStill: require('../assets/hybrid/photo-photobook-still.jpg') as ImageSourcePropType,
} as const;

export const STAGE_A_PHOTOS = {
  seochonFilm: HYBRID_ASSETS.photoSeochonFilm,
  tangerineFilm: HYBRID_ASSETS.photoTangerineFilm,
  photobookStill: HYBRID_ASSETS.photoPhotobookStill,
  ginkgoPark: require('../assets/stage-a/ginkgo-park.jpg') as ImageSourcePropType,
  homemadeLunch: require('../assets/stage-a/homemade-lunch.jpg') as ImageSourcePropType,
  motherDaughterTangerines: HYBRID_ASSETS.photoTangerineFilm,
  sundayMorningTeacup: require('../assets/stage-a/sunday-morning-teacup.jpg') as ImageSourcePropType,
  oatmealLinenAutobiography: HYBRID_ASSETS.photoPhotobookStill,
  monthlyPaperMagazineSpread: HYBRID_ASSETS.photoPhotobookStill,
} as const;

export const STAGE_A_DEMO_VOICE_URI = 'android.resource://com.bumojasik.app/raw/gahwa_demo_voice';

export const STAGE_A_LIVING_FRAME_ENTRIES: readonly LivingFrameEntry[] = [
  {
    id: 'frame-1',
    senderName: '지은',
    senderRoleLabel: '막내',
    relation: 'daughter',
    dateLabel: '12월 26일',
    folioSeason: '겨울호 · 서촌',
    caption: '서촌 돌담길,\n어머니와 나란히 걸은 오후',
    voiceTranscript: '엄마, 서촌 돌담길 걸으며 찍은 사진이에요. 그날 햇살이 참 포근해서 오래 기억에 남아요.',
    voiceDurationSec: 18,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '서촌 · 오후',
    photo: HYBRID_ASSETS.photoSeochonFilm,
    photoAlt: '서촌 한옥 돌담길을 어머니와 딸이 팔짱을 끼고 나란히 걷는 35mm 필름 사진',
  },
  {
    id: 'frame-2',
    senderName: '수진',
    senderRoleLabel: '큰딸',
    relation: 'daughter',
    dateLabel: '12월 29일 화요일',
    folioSeason: '겨울호 · 거실',
    caption: '겨울 귤 까먹으며\n할머니와 웃던 오후',
    voiceTranscript: '엄마, 민준이랑 귤 까먹던\n오후가 참 따뜻했어요',
    voiceDurationSec: 18,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '오늘 · 귤',
    photo: HYBRID_ASSETS.photoTangerineFilm,
    photoAlt: '겨울 햇살 아래 할머니와 손자가 귤을 까며 웃는 35mm 필름 사진',
  },
  {
    id: 'frame-3',
    senderName: '현우',
    senderRoleLabel: '사위',
    relation: 'son_in_law',
    dateLabel: '12월 24일',
    folioSeason: '겨울호 · 집밥',
    caption: '어머니께서 담아 주신 김치로\n된장찌개 끓여 점심 먹었습니다',
    voiceTranscript: '어머니, 보내 주신 배추김치가 딱 알맞게 익어서 오늘 점심에 맛있게 먹었습니다. 환절기 감기 조심하세요.',
    voiceDurationSec: 16,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '어제 · 점심',
    photo: STAGE_A_PHOTOS.homemadeLunch,
    photoAlt: '된장찌개와 반찬이 정갈하게 차려진 집밥 점심 식탁 사진',
  },
  {
    id: 'frame-4',
    senderName: '민준',
    senderRoleLabel: '손자',
    relation: 'grandchild',
    dateLabel: '12월 21일',
    folioSeason: '겨울호 · 찻상',
    caption: '따뜻한 겨울 찻잔 옆에서\n할아버지와 이야기를 나눴어요',
    voiceTranscript: '할머니, 저 민준이에요. 추운 겨울 아침에 따뜻한 보리차 마시면서 할머니 생각했어요.',
    voiceDurationSec: 12,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '겨울 · 찻잔',
    photo: STAGE_A_PHOTOS.sundayMorningTeacup,
    photoAlt: '겨울 아침 따뜻한 찻잔이 정갈하게 놓인 가족 식탁 사진',
  },
  {
    id: 'frame-5',
    senderName: '민수',
    senderRoleLabel: '아들',
    relation: 'son',
    dateLabel: '12월 18일',
    folioSeason: '겨울호 · 사진책',
    caption: '올해 가족 사진을 묶어\n겨울 사진책으로 엮었어요',
    voiceTranscript: '어머니, 올 한 해 가족들이 보낸 사진으로 겨울 사진책을 만들었어요. 곧 우편으로 보내드릴게요.',
    voiceDurationSec: 15,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '겨울 · 책자',
    photo: HYBRID_ASSETS.photoPhotobookStill,
    photoAlt: '자연광 아래 펼쳐진 린넨 양장 가족 사진책과 찻잔 정물',
  },
] as const;

export const STAGE_A_FAMILY_RELAY: readonly FamilyRelayMember[] = [
  {id: 'm-1', name: '수진', roleLabel: '큰딸', statusText: '오늘 차례', sentCountThisWeek: 1, isNextTurn: true},
  {id: 'm-2', name: '민수', roleLabel: '아들', statusText: '겨울 사진책 올림', sentCountThisWeek: 2},
  {id: 'm-3', name: '현우', roleLabel: '사위', statusText: '집밥 사진 올림', sentCountThisWeek: 1},
  {id: 'm-4', name: '지은', roleLabel: '막내', statusText: '서촌 사진 올림', sentCountThisWeek: 1},
] as const;

export const STAGE_A_QUICK_MISSIONS: readonly QuickMissionItem[] = [
  {
    id: 'one_year_ago',
    title: '1년 전 오늘',
    subtitle: '작년 이맘때 사진 한 장 보내기',
    defaultMemo: '서촌 돌담길 걸으며 찍은 사진이 떠올라 올려요',
    photoIndex: 0,
  },
  {
    id: 'sky_now',
    title: '지금 하늘',
    subtitle: '창밖 날씨와 짧은 인사 건네기',
    defaultMemo: '오늘 아침 햇살이 참 좋아서 엄마 생각났어요',
    photoIndex: 1,
  },
  {
    id: 'lunch_table',
    title: '오늘 밥상',
    subtitle: '점심 한 끼 사진으로 따뜻한 마음 전하기',
    defaultMemo: '엄마가 주신 김치로 점심 맛있게 먹었어요',
    photoIndex: 2,
  },
  {
    id: 'weekend_walk',
    title: '주말 산책',
    subtitle: '가족과 걸은 길 한 장 남기기',
    defaultMemo: '주말에 공원 산책하다가 어머니 생각이 났어요',
    photoIndex: 0,
  },
  {
    id: 'warm_tea',
    title: '따뜻한 차',
    subtitle: '오후의 잠깐 쉬는 시간 나누기',
    defaultMemo: '따뜻한 차 한 잔 마시며 엄마 생각하고 있어요',
    photoIndex: 1,
  },
] as const;

export const STAGE_A_SUNDAY_ARCHIVE: readonly SundayInterviewArchiveItem[] = [
  {
    week: 1,
    chapterTitle: '1부 · 유년과 고향의 냄새',
    question: '어릴 적 뛰놀던 골목은 어떤 모습이었나요?',
    recordedDate: '12월 22일 일요일',
    durationLabel: '1분 24초',
    voiceDurationSec: 84,
    rawTranscript: '우리 어릴 적엔 흙길 골목 끝 구멍 가계 앞에 해 질 녘까지 모여서 고무줄 놀이 했지. 영천장 날이면 어머니가 사 오신 엿을 나눠 먹던 기억이 지금도 선명하단다.',
    editedTranscript: '우리 어릴 적엔 흙길 골목 끝 구멍가게 앞에 해 질 녘까지 모여서 고무줄을 했지. 영천 장날이면 어머니가 사 오신 엿을 나눠 먹던 기억이 지금도 선명하단다.',
    reviewedByChild: false,
  },
  {
    week: 2,
    chapterTitle: '1부 · 유년과 고향의 냄새',
    question: '어머니 부엌에서 늘 나던 냄새는 무엇인가요?',
    recordedDate: '12월 15일 일요일',
    durationLabel: '1분 48초',
    voiceDurationSec: 108,
    rawTranscript: '새벽마다 가마 솥에 누릉지 끓는 냄새랑 보리차 구수한 냄새가 마루까지 퍼졌어.',
    editedTranscript: '새벽마다 가마솥에 누룽지 끓는 냄새랑 보리차 구수한 냄새가 마루까지 퍼졌어.',
    reviewedByChild: true,
  },
  {
    week: 15,
    chapterTitle: '2부 · 스무 살, 내 청춘과 첫 일터',
    question: '첫 월급을 받아 가장 먼저 산 것은 무엇인가요?',
    recordedDate: '12월 8일 일요일',
    durationLabel: '2분 05초',
    voiceDurationSec: 125,
    rawTranscript: '봉투체 들고 시장에 들러서 아버지 빨간 내복 한 벌이랑 사과 한 봉지를 샀단다.',
    editedTranscript: '봉투째 들고 시장에 들러서 아버지 빨간 내복 한 벌이랑 사과 한 봉지를 샀단다.',
    reviewedByChild: true,
  },
] as const;
