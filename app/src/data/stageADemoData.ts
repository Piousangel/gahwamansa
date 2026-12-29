import type {ImageSourcePropType} from 'react-native';
import type {SenderRelation} from '../shared/relationQuickReplies';

export interface LivingFrameEntry {
  readonly id: string;
  readonly senderName: string;
  readonly senderRoleLabel: string;
  readonly relation: SenderRelation;
  readonly relativeTimeLabel?: string;
  readonly dateLabel: string;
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
  readonly id: 'one_year_ago' | 'sky_now' | 'voice_10s' | 'lunch_table';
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

export const STAGE_A_PHOTOS = {
  ginkgoPark: require('../assets/stage-a/ginkgo-park.jpg') as ImageSourcePropType,
  homemadeLunch: require('../assets/stage-a/homemade-lunch.jpg') as ImageSourcePropType,
  motherDaughterTangerines: require('../assets/stage-a/mother-daughter-tangerines.jpg') as ImageSourcePropType,
  sundayMorningTeacup: require('../assets/stage-a/sunday-morning-teacup.jpg') as ImageSourcePropType,
  oatmealLinenAutobiography: require('../assets/stage-a/oatmeal-linen-autobiography.jpg') as ImageSourcePropType,
  monthlyPaperMagazineSpread: require('../assets/stage-a/monthly-paper-magazine-spread.jpg') as ImageSourcePropType,
} as const;

export const STAGE_A_DEMO_VOICE_URI = 'android.resource://com.bumojasik.app/raw/gahwa_demo_voice';

export const STAGE_A_LIVING_FRAME_ENTRIES: readonly LivingFrameEntry[] = [
  {
    id: 'frame-1',
    senderName: '수진',
    senderRoleLabel: '큰딸',
    relation: 'daughter',
    relativeTimeLabel: '오늘 오전',
    dateLabel: '12월 28일 월요일 · 오전 9시',
    caption: '은행나무 공원에서 할아버지와 서준이가 낙엽을 주웠어요',
    voiceTranscript: '엄마, 주말에 공원 다녀왔어요. 서준이가 노란 은행잎을 주워서 할머니 드린다고 주머니에 넣었어요.',
    voiceDurationSec: 18,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '오늘 · 공원',
    photo: STAGE_A_PHOTOS.ginkgoPark,
    photoAlt: '가을 은행나무 공원에서 조부모와 손자가 함께 걷는 가족 사진',
  },
  {
    id: 'frame-2',
    senderName: '현우',
    senderRoleLabel: '사위',
    relation: 'son_in_law',
    relativeTimeLabel: '어제 점심',
    dateLabel: '12월 27일 일요일 · 낮 12시',
    caption: '어머니께서 담아 주신 김치로 된장찌개 끓여 점심 먹었습니다',
    voiceTranscript: '어머니, 보내 주신 배추김치가 딱 알맞게 익어서 오늘 점심에 맛있게 먹었습니다. 환절기 감기 조심하세요.',
    voiceDurationSec: 16,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '어제 · 점심',
    photo: STAGE_A_PHOTOS.homemadeLunch,
    photoAlt: '된장찌개와 반찬이 정갈하게 차려진 집밥 점심 식탁 사진',
  },
  {
    id: 'frame-3',
    senderName: '서준',
    senderRoleLabel: '손자',
    relation: 'grandchild',
    relativeTimeLabel: '이틀 전',
    dateLabel: '12월 26일 토요일 · 오후 4시',
    caption: '엄마랑 겨울 귤 까먹으면서 할머니 생각했어요',
    voiceTranscript: '할머니, 저 서준이에요. 겨울 귤이 아주 달아요. 다음 주에 놀러 가서 같이 까먹어요.',
    voiceDurationSec: 12,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '토요일 · 귤',
    photo: STAGE_A_PHOTOS.motherDaughterTangerines,
    photoAlt: '따뜻한 실내에서 가족이 귤을 나누며 미소 짓는 사진',
  },
  {
    id: 'frame-4',
    senderName: '민수',
    senderRoleLabel: '아들',
    relation: 'son',
    relativeTimeLabel: '4일 전',
    dateLabel: '12월 24일 목요일 · 오전 8시',
    caption: '아침 찻잔 옆에 햇살이 곱게 내려앉아 어머니 생각이 났습니다',
    voiceTranscript: '어머니, 아침에 따뜻한 보리차 한 잔 마시다가 햇살이 예뻐서 사진 찍어 보내요. 오늘도 편안한 하루 보내세요.',
    voiceDurationSec: 21,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '목요일 · 찻잔',
    photo: STAGE_A_PHOTOS.sundayMorningTeacup,
    photoAlt: '따뜻한 겨울 아침 햇살과 찻잔이 놓인 식탁 사진',
  },
  {
    id: 'frame-5',
    senderName: '지은',
    senderRoleLabel: '며느리',
    relation: 'daughter_in_law',
    relativeTimeLabel: '지난주',
    dateLabel: '12월 22일 화요일 · 오후 6시',
    caption: '어머니 일요일 이야기를 온 식구가 함께 읽으며 오래 웃었어요',
    voiceTranscript: '어머니, 어릴 적 골목 이야기 목소리를 아이랑 같이 들었어요. 이번 주 일요일 이야기도 기다리고 있을게요.',
    voiceDurationSec: 19,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '지난주 · 연감',
    photo: STAGE_A_PHOTOS.oatmealLinenAutobiography,
    photoAlt: '오트밀 린넨 양장으로 묶인 가족 이야기 책 사진',
  },
] as const;

export const STAGE_A_FAMILY_RELAY: readonly FamilyRelayMember[] = [
  {id: 'm-1', name: '수진', roleLabel: '큰딸', statusText: '오늘 차례', sentCountThisWeek: 1, isNextTurn: true},
  {id: 'm-2', name: '민수', roleLabel: '아들', statusText: '이번 주 2장', sentCountThisWeek: 2},
  {id: 'm-3', name: '현우', roleLabel: '사위', statusText: '이번 주 1장', sentCountThisWeek: 1},
  {id: 'm-4', name: '지은', roleLabel: '며느리', statusText: '함께 보는 중', sentCountThisWeek: 0},
] as const;

export const STAGE_A_QUICK_MISSIONS: readonly QuickMissionItem[] = [
  {
    id: 'one_year_ago',
    title: '1년 전 오늘',
    subtitle: '작년 이맘때 사진 한 장 보내기',
    defaultMemo: '작년 가을 은행나무길 사진이 떠올라 올려요',
    photoIndex: 0,
  },
  {
    id: 'sky_now',
    title: '지금 하늘',
    subtitle: '창밖 날씨와 짧은 안부 건네기',
    defaultMemo: '오늘 아침 햇살이 참 좋아서 엄마 생각났어요',
    photoIndex: 2,
  },
  {
    id: 'voice_10s',
    title: '10초 목소리',
    subtitle: '사진 없이 목소리만 편하게 전하기',
    defaultMemo: '엄마, 저녁은 따뜻하게 챙겨 드셨어요',
    photoIndex: 0,
  },
  {
    id: 'lunch_table',
    title: '오늘 밥상',
    subtitle: '점심 한 끼 사진으로 안심 전하기',
    defaultMemo: '엄마가 주신 김치로 점심 맛있게 먹었어요',
    photoIndex: 1,
  },
] as const;

export const STAGE_A_SUNDAY_ARCHIVE: readonly SundayInterviewArchiveItem[] = [
  {
    week: 1,
    chapterTitle: '1부 · 유년과 고향의 냄새',
    question: '어릴 적 뛰놀던 골목은 어떤 모습이었나요?',
    recordedDate: '12월 27일 일요일',
    durationLabel: '1분 24초',
    voiceDurationSec: 84,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    rawTranscript: '우리 어릴 적엔 흙길 골목 끝 구멍 가계 앞에 해 질 녘까지 모여서 고무줄 놀이 했지. 영천장 날이면 어머니가 사 오신 엿을 나눠 먹던 기억이 아직도 선명하단다.',
    editedTranscript: '우리 어릴 적엔 흙길 골목 끝 구멍가게 앞에 해 질 녘까지 모여서 고무줄을 했지. 영천 장날이면 어머니가 사 오신 엿을 나눠 먹던 기억이 아직도 선명하단다.',
    reviewedByChild: false,
  },
  {
    week: 2,
    chapterTitle: '1부 · 유년과 고향의 냄새',
    question: '어머니 부엌에서 늘 나던 냄새는 무엇인가요?',
    recordedDate: '12월 20일 일요일',
    durationLabel: '1분 48초',
    voiceDurationSec: 108,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    rawTranscript: '새벽마다 가마 솥에 누릉지 끓는 냄새랑 보리차 구수한 냄새가 마루까지 퍼졌어.',
    editedTranscript: '새벽마다 가마솥에 누룽지 끓는 냄새랑 보리차 구수한 냄새가 마루까지 퍼졌어.',
    reviewedByChild: true,
  },
  {
    week: 15,
    chapterTitle: '2부 · 스무 살, 내 청춘과 첫 일터',
    question: '첫 월급을 받아 가장 먼저 산 것은 무엇인가요?',
    recordedDate: '12월 13일 일요일',
    durationLabel: '2분 05초',
    voiceDurationSec: 125,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    rawTranscript: '봉투체 들고 시장에 들러서 아버지 빨간 내복 한 벌이랑 사과 한 봉지를 샀단다.',
    editedTranscript: '봉투째 들고 시장에 들러서 아버지 빨간 내복 한 벌이랑 사과 한 봉지를 샀단다.',
    reviewedByChild: true,
  },
] as const;
