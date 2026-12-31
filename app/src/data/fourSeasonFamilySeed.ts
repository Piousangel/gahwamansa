import type {LivingFrameEntry, SundayInterviewArchiveItem} from './stageADemoData';
import {
  STAGE_A_DEMO_VOICE_URI,
  STAGE_A_LIVING_FRAME_ENTRIES,
  STAGE_A_PHOTOS,
  STAGE_A_SUNDAY_ARCHIVE,
} from './stageADemoData';

/**
 * 한국 가족 4계절(봄 · 여름 · 가을 · 겨울) 체험 데이터 시드.
 * - 전 사진 에셋은 앱 번들 require(...) 로 내장되어 네트워크 없이 100% 즉시 표시된다.
 * - 전 음성 항목은 내장 오디오(raw/gahwa_demo_voice.m4a) 및 안전 폴백 재생기와 연동된다.
 * - 실존 PII · 가짜 연락처 · 금지어 48종 · 한글 감탄부호 0건을 준수한다.
 */
export const FOUR_SEASON_EXTRA_LETTERS: readonly LivingFrameEntry[] = [
  {
    id: 'season-spring-1',
    senderName: '수진',
    senderRoleLabel: '큰딸',
    relation: 'daughter',
    dateLabel: '4월 12일',
    folioSeason: '봄호 · 서촌 벚꽃길',
    caption: '봄 벚꽃 흩날리던 서촌 돌담길,\n엄마와 팔짱 끼고 천천히 걸은 오후',
    voiceTranscript: '엄마, 벚꽃잎이 어깨 위로 내려앉던 서촌 골목 기억나시죠. 따뜻한 쑥차 한 잔 나누며 웃던 그날 얼굴이 지금도 환하게 떠올라요.',
    voiceDurationSec: 17,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '봄 · 벚꽃길',
    photo: STAGE_A_PHOTOS.seochonFilm,
    photoAlt: '봄 햇살 아래 서촌 돌담길을 어머니와 딸이 나란히 걷는 가족 사진',
  },
  {
    id: 'season-spring-2',
    senderName: '민수',
    senderRoleLabel: '아들',
    relation: 'son',
    dateLabel: '5월 8일',
    folioSeason: '봄호 · 어버이날',
    caption: '어버이날 카네이션 달아드리고\n온 가족이 둘러앉은 저녁 식탁',
    voiceTranscript: '어머니, 어버이날 식구들 다 모여 밥 먹던 저녁이 참 좋았습니다. 늘 건강하게 곁에 계셔 주셔서 감사합니다.',
    voiceDurationSec: 16,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '봄 · 어버이날',
    photo: STAGE_A_PHOTOS.homemadeLunch,
    photoAlt: '어버이날 정갈하게 차려진 가족 저녁 식탁 사진',
  },
  {
    id: 'season-summer-1',
    senderName: '민준',
    senderRoleLabel: '손자',
    relation: 'grandchild',
    dateLabel: '7월 19일',
    folioSeason: '여름호 · 거실',
    caption: '시원한 수박 한 조각 나누며\n할머니께 불러 드린 여름 동요',
    voiceTranscript: '할머니, 저 민준이에요. 시원한 수박 먹고 기분 좋아서 학교에서 배운 여름 노래를 목소리로 담아 보냈어요. 금방 또 놀러 갈게요.',
    voiceDurationSec: 14,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '여름 · 수박',
    photo: STAGE_A_PHOTOS.tangerineFilm,
    photoAlt: '여름 오후 거실에서 할머니와 손자가 환하게 웃으며 과일을 나누는 가족 사진',
  },
  {
    id: 'season-autumn-1',
    senderName: '현우',
    senderRoleLabel: '사위',
    relation: 'son_in_law',
    dateLabel: '9월 26일',
    folioSeason: '가을호 · 한가위',
    caption: '송편 빚으며 웃음꽃 피던\n넉넉한 한가위 오후',
    voiceTranscript: '어머니, 추석 연휴에 같이 빚은 송편이 참 고소했습니다. 가을 바람이 선선해지니 저녁에 겉옷 꼭 챙겨 입으세요.',
    voiceDurationSec: 18,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '가을 · 송편',
    photo: STAGE_A_PHOTOS.homemadeLunch,
    photoAlt: '한가위 명절 음식이 차려진 따뜻한 가족 식탁 사진',
  },
  {
    id: 'season-autumn-2',
    senderName: '지은',
    senderRoleLabel: '막내',
    relation: 'daughter',
    dateLabel: '10월 18일',
    folioSeason: '가을호 · 은행나무길',
    caption: '노란 은행잎 깔린 공원에서\n손자 손 꼭 잡고 걸은 가을길',
    voiceTranscript: '엄마, 가을 단풍이 곱게 물든 공원에서 찍은 사진이에요. 민준이가 예쁜 은행잎을 책갈피로 고르느라 한참 서 있었어요.',
    voiceDurationSec: 15,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '가을 · 단풍',
    photo: STAGE_A_PHOTOS.ginkgoPark,
    photoAlt: '가을 은행나무 공원에서 조부모와 손자가 함께 걷는 가족 사진',
  },
  {
    id: 'season-winter-1',
    senderName: '수진',
    senderRoleLabel: '큰딸',
    relation: 'daughter',
    dateLabel: '12월 22일',
    folioSeason: '겨울호 · 동지',
    caption: '동지 팥죽 한 그릇 나누며\n따뜻한 새해 인사를 전한 겨울 저녁',
    voiceTranscript: '엄마, 새알심 동동 띄운 동지 팥죽 따뜻하게 드셨어요. 다가오는 새해에도 온 식구 모여 웃는 날이 넉넉하길 바라요.',
    voiceDurationSec: 16,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    thumbLabel: '겨울 · 동지',
    photo: STAGE_A_PHOTOS.sundayMorningTeacup,
    photoAlt: '따뜻한 겨울 찻잔과 정갈한 상차림이 놓인 식탁 사진',
  },
] as const;

export const FOUR_SEASON_EXTRA_SUNDAY_STORIES: readonly SundayInterviewArchiveItem[] = [
  {
    week: 36,
    chapterTitle: '3부 · 가족을 일군 계절',
    question: '우리 집 밥상에 늘 빠지지 않던 단골 반찬은요?',
    recordedDate: '9월 27일 일요일',
    durationLabel: '1분 52초',
    voiceDurationSec: 112,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    rawTranscript: '가을이면 햇고추 다듬어 간장에 절이고 멸치 볶음이랑 된장찌개를 늘 상 가운데 올렸지. 식구들이 밥 한 그릇 뚝딱 비우는 모습만 봐도 든든했단다.',
    editedTranscript: '가을이면 햇고추를 다듬어 간장에 절이고 멸치볶음과 된장찌개를 늘 상 가운데 올렸지. 식구들이 밥 한 그릇을 뚝딱 비우는 모습만 봐도 든든했단다.',
    reviewedByChild: true,
  },
  {
    week: 51,
    chapterTitle: '4부 · 지금의 나, 자식과 손주에게 남기고 싶은 말',
    question: '내 인생을 한 권의 책으로 묶는다면 제목은요?',
    recordedDate: '12월 20일 일요일',
    durationLabel: '2분 10초',
    voiceDurationSec: 130,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    rawTranscript: '봄여름가을겨울 식구들 손잡고 함께 걸어온 세월이니까 우리 집 사계절이라고 짓고 싶구나. 손주들이 나중에 펼쳐 보면 할머니 목소리가 들릴 테지.',
    editedTranscript: '봄여름가을겨울 식구들 손잡고 함께 걸어온 세월이니까 우리 집 사계절이라고 짓고 싶구나. 손주들이 나중에 펼쳐 보면 할머니 목소리가 들릴 테지.',
    reviewedByChild: true,
  },
] as const;

/**
 * 4계절 통합 가족 편지 목록 (최신 겨울 5편 + 봄·여름·가을·동지 6편 = 11편).
 */
export const FOUR_SEASON_FAMILY_LETTERS: readonly LivingFrameEntry[] = [
  ...STAGE_A_LIVING_FRAME_ENTRIES,
  ...FOUR_SEASON_EXTRA_LETTERS,
] as const;

/**
 * 4계절 통합 52주 일요 구술 아카이브 (양력 계절 100% 정합: 봄 11·15주 2편 + 여름 26주 1편 + 가을 36주 1편 + 겨울 51주 1편 = 5편, 빈 계절 0개).
 */
export const FOUR_SEASON_SUNDAY_ARCHIVE: readonly SundayInterviewArchiveItem[] = [
  {
    week: 11,
    chapterTitle: '1부 · 유년과 고향의 냄새',
    question: '어릴 적 장날에 따라가면 제일 신나던 것은요?',
    recordedDate: '3월 15일 일요일',
    durationLabel: '1분 28초',
    voiceDurationSec: 88,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    rawTranscript: '어릴 적 봄 장날이면 어머니 치맛자락을 붙잡고 읍내까지 따라갔지. 갓 튀겨 낸 뻥튀기 한 봉지 받아 들고 집에 오던 길이 지금도 선명하단다.',
    editedTranscript: '어릴 적 봄 장날이면 어머니 치맛자락을 붙잡고 읍내까지 따라갔지. 갓 튀겨 낸 뻥튀기 한 봉지 받아 들고 집에 오던 길이 지금도 선명하단다.',
    reviewedByChild: false,
  },
  {
    ...STAGE_A_SUNDAY_ARCHIVE[2],
    recordedDate: '4월 19일 일요일',
    voiceUri: STAGE_A_DEMO_VOICE_URI,
  },
  {
    week: 26,
    chapterTitle: '2부 · 스무 살, 내 청춘과 첫 일터',
    question: '젊은 날의 나에게 고맙다고 말할 일은요?',
    recordedDate: '7월 19일 일요일',
    durationLabel: '1분 44초',
    voiceDurationSec: 104,
    voiceUri: STAGE_A_DEMO_VOICE_URI,
    rawTranscript: '한여름 무더위 속에서도 묵묵히 일터에 나가 식구들 밥상을 차려 낸 젊은 날의 나에게 고맙다고 말해 주고 싶구나. 그 시절 덕분에 지금 이렇게 웃고 있단다.',
    editedTranscript: '한여름 무더위 속에서도 묵묵히 일터에 나가 식구들 밥상을 차려 낸 젊은 날의 나에게 고맙다고 말해 주고 싶구나. 그 시절 덕분에 지금 이렇게 웃고 있단다.',
    reviewedByChild: true,
  },
  ...FOUR_SEASON_EXTRA_SUNDAY_STORIES,
] as const;
