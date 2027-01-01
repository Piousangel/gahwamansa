export type LifeStoryChapterId = 1 | 2 | 3 | 4;

export interface LifeStoryChapterMeta {
  readonly id: LifeStoryChapterId;
  readonly seasonLabel: string;
  readonly title: string;
  readonly weekRange: readonly [number, number];
}

export interface SundayLifeQuestion {
  readonly week: number;
  readonly chapterId: LifeStoryChapterId;
  readonly chapter: string;
  readonly parentQuestion: string;
  readonly hint: string;
  readonly childNotification: string;
}

export const LIFE_STORY_CHAPTERS: readonly LifeStoryChapterMeta[] = [
  {id: 1, seasonLabel: '1부 · 어린 날', title: '유년과 고향의 냄새', weekRange: [1, 13]},
  {id: 2, seasonLabel: '2부 · 청춘', title: '스무 살, 내 청춘과 첫 일터', weekRange: [14, 26]},
  {id: 3, seasonLabel: '3부 · 가족', title: '가족을 일군 계절', weekRange: [27, 39]},
  {id: 4, seasonLabel: '4부 · 당부', title: '지금의 나, 자식과 손주에게 남기고 싶은 말', weekRange: [40, 52]},
] as const;

export const SUNDAY_LIFE_QUESTIONS_52: readonly SundayLifeQuestion[] = [
  // 1부 (1~13주) · 유년과 고향의 냄새
  {
    week: 1,
    chapterId: 1,
    chapter: '1부 · 유년과 고향의 냄새',
    parentQuestion: '어릴 적 뛰놀던 골목은 어떤 모습이었나요?',
    hint: '흙길, 담벼락, 동네 구멍가게',
    childNotification: '어린 시절 뛰놀던 골목 이야기를 목소리로 남기셨어요',
  },
  {
    week: 2,
    chapterId: 1,
    chapter: '1부 · 유년과 고향의 냄새',
    parentQuestion: '어머니 부엌에서 늘 나던 냄새는 무엇인가요?',
    hint: '된장국, 누룽지, 아궁이 연기',
    childNotification: '어머니 부엌 냄새에 담긴 기억을 남기셨어요',
  },
  {
    week: 3,
    chapterId: 1,
    chapter: '1부 · 유년과 고향의 냄새',
    parentQuestion: '어릴 적 학교 소풍날 도시락 반찬은 뭐였나요?',
    hint: '삶은 달걀, 김밥, 사이다 한 병',
    childNotification: '어린 시절 소풍날 도시락 이야기를 들려주셨어요',
  },
  {
    week: 4,
    chapterId: 1,
    chapter: '1부 · 유년과 고향의 냄새',
    parentQuestion: '한여름 더위를 식히던 나만의 방법이 있었나요?',
    hint: '우물물 수박, 냇가 발 담그기',
    childNotification: '옛날 여름나기 추억을 목소리로 남기셨어요',
  },
  {
    week: 5,
    chapterId: 1,
    chapter: '1부 · 유년과 고향의 냄새',
    parentQuestion: '겨울밤 연탄불 위에서 제일 맛있던 간식은요?',
    hint: '군고구마, 가래떡, 양은 냄비',
    childNotification: '겨울밤 연탄불 간식 이야기를 남기셨어요',
  },
  {
    week: 6,
    chapterId: 1,
    chapter: '1부 · 유년과 고향의 냄새',
    parentQuestion: '어릴 적 설날 아침에 제일 설레던 순간은요?',
    hint: '설빔 고무신, 세뱃돈, 떡국 한 그릇',
    childNotification: '어린 시절 설날 아침 기억을 목소리로 남기셨어요',
  },
  {
    week: 7,
    chapterId: 1,
    chapter: '1부 · 유년과 고향의 냄새',
    parentQuestion: '동네 아이들과 해 질 녘까지 하던 놀이는요?',
    hint: '고무줄, 딱지치기, 숨바꼭질',
    childNotification: '해 질 녘까지 뛰놀던 골목 놀이 이야기를 남기셨어요',
  },
  {
    week: 8,
    chapterId: 1,
    chapter: '1부 · 유년과 고향의 냄새',
    parentQuestion: '추석 달밤에 온 식구가 모여 하던 일은요?',
    hint: '송편 빚기, 마당 멍석, 햇과일',
    childNotification: '추석 달밤에 식구들과 보낸 이야기를 남기셨어요',
  },
  {
    week: 9,
    chapterId: 1,
    chapter: '1부 · 유년과 고향의 냄새',
    parentQuestion: '어린 시절 제일 좋아하던 선생님이 계셨나요?',
    hint: '풍금 소리, 칭찬 한마디, 칠판 글씨',
    childNotification: '학창 시절 기억에 남는 선생님 이야기를 남기셨어요',
  },
  {
    week: 10,
    chapterId: 1,
    chapter: '1부 · 유년과 고향의 냄새',
    parentQuestion: '집에 처음 라디오나 텔레비전이 들어온 날은요?',
    hint: '동네 사람들이 마루에 모이던 저녁',
    childNotification: '집에 처음 텔레비전이 들어오던 날을 들려주셨어요',
  },
  {
    week: 11,
    chapterId: 1,
    chapter: '1부 · 유년과 고향의 냄새',
    parentQuestion: '어릴 적 장날에 따라가면 제일 신나던 것은요?',
    hint: '뻥튀기, 국밥 한 그릇, 엿장수',
    childNotification: '옛날 시골 장날의 풍경을 목소리로 남기셨어요',
  },
  {
    week: 12,
    chapterId: 1,
    chapter: '1부 · 유년과 고향의 냄새',
    parentQuestion: '형제자매와 다투고 금세 풀리던 기억이 있나요?',
    hint: '이불 쟁탈전, 고구마 나눠 먹기',
    childNotification: '형제자매와 정을 나누던 어린 시절을 남기셨어요',
  },
  {
    week: 13,
    chapterId: 1,
    chapter: '1부 · 유년과 고향의 냄새',
    parentQuestion: '지금도 눈 감으면 떠오르는 고향 풍경은요?',
    hint: '논두렁, 당산나무, 저녁 연기',
    childNotification: '눈 감으면 떠오르는 고향 풍경을 들려주셨어요',
  },

  // 2부 (14~26주) · 스무 살, 내 청춘과 첫 일터
  {
    week: 14,
    chapterId: 2,
    chapter: '2부 · 스무 살, 내 청춘과 첫 일터',
    parentQuestion: '스무 살 무렵 라디오에서 좋아하던 노래는요?',
    hint: '일하다 흥얼거리던 옛날 가요',
    childNotification: '스무 살 청춘에 좋아하던 노래 이야기를 남기셨어요',
  },
  {
    week: 15,
    chapterId: 2,
    chapter: '2부 · 스무 살, 내 청춘과 첫 일터',
    parentQuestion: '첫 월급을 받아 가장 먼저 산 것은 무엇인가요?',
    hint: '부모님 빨간 내복, 새 구두, 과일',
    childNotification: '첫 월급으로 마음을 전했던 날을 들려주셨어요',
  },
  {
    week: 16,
    chapterId: 2,
    chapter: '2부 · 스무 살, 내 청춘과 첫 일터',
    parentQuestion: '처음 고향을 떠나 타지 땅을 밟던 날은요?',
    hint: '완행열차, 보따리 하나, 낯선 역 앞',
    childNotification: '처음 고향을 떠나던 날의 기억을 남기셨어요',
  },
  {
    week: 17,
    chapterId: 2,
    chapter: '2부 · 스무 살, 내 청춘과 첫 일터',
    parentQuestion: '청춘 시절 친구들과 자주 가던 단골집은요?',
    hint: '다방 쌍화차, 분식집, 동네 극장',
    childNotification: '청춘 시절 단골집과 친구 이야기를 들려주셨어요',
  },
  {
    week: 18,
    chapterId: 2,
    chapter: '2부 · 스무 살, 내 청춘과 첫 일터',
    parentQuestion: '극장에서 보고 오래 남았던 옛날 영화는요?',
    hint: '동시상영관, 눈물 훔치던 장면',
    childNotification: '옛날 극장에서 본 영화 기억을 남기셨어요',
  },
  {
    week: 19,
    chapterId: 2,
    chapter: '2부 · 스무 살, 내 청춘과 첫 일터',
    parentQuestion: '처음 일터에 나갔을 때 가장 긴장된 일은요?',
    hint: '첫 출근 옷차림, 선배의 한마디',
    childNotification: '첫 일터의 떨리던 기억을 목소리로 남기셨어요',
  },
  {
    week: 20,
    chapterId: 2,
    chapter: '2부 · 스무 살, 내 청춘과 첫 일터',
    parentQuestion: '젊은 날 떠났던 기차 여행 중 기억에 남는 곳은요?',
    hint: '비둘기호 창밖, 삶은 달걀, 바닷가',
    childNotification: '젊은 날 기차 여행 추억을 목소리로 남기셨어요',
  },
  {
    week: 21,
    chapterId: 2,
    chapter: '2부 · 스무 살, 내 청춘과 첫 일터',
    parentQuestion: '스무 살의 내가 꼭 해 보고 싶던 꿈은요?',
    hint: '가보고 싶던 곳, 배우고 싶던 일',
    childNotification: '스무 살 무렵 품었던 꿈 이야기를 남기셨어요',
  },
  {
    week: 22,
    chapterId: 2,
    chapter: '2부 · 스무 살, 내 청춘과 첫 일터',
    parentQuestion: '젊은 시절 제일 멋 부리고 나갔던 날은요?',
    hint: '맞춤 양복, 나팔바지, 파마머리',
    childNotification: '젊은 날 멋 부리고 나섰던 이야기를 들려주셨어요',
  },
  {
    week: 23,
    chapterId: 2,
    chapter: '2부 · 스무 살, 내 청춘과 첫 일터',
    parentQuestion: '힘든 하루를 버티게 해 준 동료가 있었나요?',
    hint: '국수 한 그릇, 건네주던 따뜻한 말',
    childNotification: '젊은 날 힘이 되어 준 동료 이야기를 남기셨어요',
  },
  {
    week: 24,
    chapterId: 2,
    chapter: '2부 · 스무 살, 내 청춘과 첫 일터',
    parentQuestion: '그 시절 월급날 저녁에 꼭 먹던 음식은요?',
    hint: '자장면, 삼겹살, 통닭 한 마리',
    childNotification: '옛날 월급날 저녁 밥상 기억을 남기셨어요',
  },
  {
    week: 25,
    chapterId: 2,
    chapter: '2부 · 스무 살, 내 청춘과 첫 일터',
    parentQuestion: '어른이 되었다고 처음 실감한 순간은 언제인가요?',
    hint: '집에 보탠 돈, 혼자 결정한 날',
    childNotification: '처음 어른이 된 걸 느꼈던 순간을 남기셨어요',
  },
  {
    week: 26,
    chapterId: 2,
    chapter: '2부 · 스무 살, 내 청춘과 첫 일터',
    parentQuestion: '젊은 날의 나에게 고맙다고 말할 일은요?',
    hint: '포기하지 않은 날, 묵묵히 버틴 시절',
    childNotification: '젊은 날 스스로에게 고마웠던 이야기를 남기셨어요',
  },

  // 3부 (27~39주) · 가족을 일군 계절
  {
    week: 27,
    chapterId: 3,
    chapter: '3부 · 가족을 일군 계절',
    parentQuestion: '배우자를 처음 만났던 날 인상은 어땠나요?',
    hint: '처음 본 옷차림, 목소리, 눈빛',
    childNotification: '배우자를 처음 만났던 날의 기억을 남기셨어요',
  },
  {
    week: 28,
    chapterId: 3,
    chapter: '3부 · 가족을 일군 계절',
    parentQuestion: '결혼식 날 지금도 생생하게 남는 장면은요?',
    hint: '예식장 풍경, 하객 인사, 떨리던 손',
    childNotification: '결혼식 날의 생생한 장면을 목소리로 남기셨어요',
  },
  {
    week: 29,
    chapterId: 3,
    chapter: '3부 · 가족을 일군 계절',
    parentQuestion: '신혼 살림에서 제일 아끼던 물건은 무엇인가요?',
    hint: '자개장, 재봉틀, 작은 밥상, 보온병',
    childNotification: '신혼 살림에서 아끼던 물건 이야기를 남기셨어요',
  },
  {
    week: 30,
    chapterId: 3,
    chapter: '3부 · 가족을 일군 계절',
    parentQuestion: '처음 내 집이나 방을 마련했을 때 기분은요?',
    hint: '이사 떡, 시루떡 냄새, 문패 달던 날',
    childNotification: '처음 보금자리를 마련하던 날을 들려주셨어요',
  },
  {
    week: 31,
    chapterId: 3,
    chapter: '3부 · 가족을 일군 계절',
    parentQuestion: '아이를 처음 품에 안았던 순간이 기억나나요?',
    hint: '작은 손가락, 울음소리, 밤새 본 얼굴',
    childNotification: '아이를 처음 품에 안던 순간을 목소리로 남기셨어요',
  },
  {
    week: 32,
    chapterId: 3,
    chapter: '3부 · 가족을 일군 계절',
    parentQuestion: '아이가 처음 걸음마 떼거나 말 트던 날은요?',
    hint: '엄마 아빠 첫마디, 아장아장 발걸음',
    childNotification: '아이의 첫 걸음마와 첫마디 기억을 남기셨어요',
  },
  {
    week: 33,
    chapterId: 3,
    chapter: '3부 · 가족을 일군 계절',
    parentQuestion: '고단했지만 온 식구가 크게 웃었던 저녁은요?',
    hint: '비 오는 날 김치전, 정전된 밤 촛불',
    childNotification: '고단한 날 식구들과 웃었던 저녁을 들려주셨어요',
  },
  {
    week: 34,
    chapterId: 3,
    chapter: '3부 · 가족을 일군 계절',
    parentQuestion: '아이 키우며 제일 마음 졸였던 날은 언제인가요?',
    hint: '열나던 밤, 병원 업고 뛰던 기억',
    childNotification: '아이 키우며 마음 졸였던 날의 기억을 남기셨어요',
  },
  {
    week: 35,
    chapterId: 3,
    chapter: '3부 · 가족을 일군 계절',
    parentQuestion: '온 가족이 함께 떠난 여행 중 기억나는 곳은요?',
    hint: '바닷가 사진, 고속도로 휴게소',
    childNotification: '온 가족이 함께 갔던 여행 추억을 남기셨어요',
  },
  {
    week: 36,
    chapterId: 3,
    chapter: '3부 · 가족을 일군 계절',
    parentQuestion: '우리 집 밥상에 늘 빠지지 않던 단골 반찬은요?',
    hint: '된장찌개, 멸치볶음, 김장 김치',
    childNotification: '우리 집 밥상 단골 반찬 이야기를 남기셨어요',
  },
  {
    week: 37,
    chapterId: 3,
    chapter: '3부 · 가족을 일군 계절',
    parentQuestion: '아이 입학식이나 졸업식 날 기분은 어땠나요?',
    hint: '운동장 사진, 꽃다발, 자장면 한 그릇',
    childNotification: '아이 입학식과 졸업식 날의 마음을 남기셨어요',
  },
  {
    week: 38,
    chapterId: 3,
    chapter: '3부 · 가족을 일군 계절',
    parentQuestion: '어려운 시기를 가족이 함께 넘겼던 기억은요?',
    hint: '서로 아껴 준 말, 묵묵히 곁 지킨 일',
    childNotification: '가족이 한마음으로 고비를 넘긴 이야기를 남기셨어요',
  },
  {
    week: 39,
    chapterId: 3,
    chapter: '3부 · 가족을 일군 계절',
    parentQuestion: '배우자에게 지금도 고마운 점 한 가지는요?',
    hint: '말없이 챙겨 준 일, 한결같은 곁',
    childNotification: '배우자에게 고마운 마음을 목소리로 남기셨어요',
  },

  // 4부 (40~52주) · 지금의 나, 자식과 손주에게 남기고 싶은 말
  {
    week: 40,
    chapterId: 4,
    chapter: '4부 · 지금의 나, 자식과 손주에게 남기고 싶은 말',
    parentQuestion: '살면서 가장 잘했다고 느끼는 선택은 무엇인가요?',
    hint: '인연, 일터, 놓지 않았던 마음',
    childNotification: '인생에서 가장 잘한 선택 이야기를 남기셨어요',
  },
  {
    week: 41,
    chapterId: 4,
    chapter: '4부 · 지금의 나, 자식과 손주에게 남기고 싶은 말',
    parentQuestion: '요즘 하루 중 마음이 제일 편안한 시간은요?',
    hint: '아침 차 한 잔, 산책길, 저녁 뉴스',
    childNotification: '요즘 하루 중 가장 편안한 시간을 들려주셨어요',
  },
  {
    week: 42,
    chapterId: 4,
    chapter: '4부 · 지금의 나, 자식과 손주에게 남기고 싶은 말',
    parentQuestion: '요즘도 입맛 당기고 생각나는 음식은 무엇인가요?',
    hint: '따뜻한 국밥, 제철 나물, 과일 한 조각',
    childNotification: '요즘 생각나는 음식 이야기를 목소리로 남기셨어요',
  },
  {
    week: 43,
    chapterId: 4,
    chapter: '4부 · 지금의 나, 자식과 손주에게 남기고 싶은 말',
    parentQuestion: '계절이 바뀔 때마다 제일 기다려지는 풍경은요?',
    hint: '봄 벚꽃, 가을 단풍, 첫눈 오는 아침',
    childNotification: '계절마다 기다려지는 풍경 이야기를 남기셨어요',
  },
  {
    week: 44,
    chapterId: 4,
    chapter: '4부 · 지금의 나, 자식과 손주에게 남기고 싶은 말',
    parentQuestion: '오랜 세월 곁에 남아 준 고마운 친구가 있나요?',
    hint: '반가운 전화, 오랜만에 마주 앉은 차',
    childNotification: '오랜 세월 곁에 남아 준 친구 이야기를 남기셨어요',
  },
  {
    week: 45,
    chapterId: 4,
    chapter: '4부 · 지금의 나, 자식과 손주에게 남기고 싶은 말',
    parentQuestion: '자식들에게 미처 다 못 한 고마운 말이 있나요?',
    hint: '잘 자라 준 것, 자주 전화 걸어 준 일',
    childNotification: '자식들에게 전하고 싶던 고마움을 남기셨어요',
  },
  {
    week: 46,
    chapterId: 4,
    chapter: '4부 · 지금의 나, 자식과 손주에게 남기고 싶은 말',
    parentQuestion: '자식들이 바쁠 때 꼭 챙겼으면 하는 것은요?',
    hint: '끼니 거르지 않기, 잠 푹 자기',
    childNotification: '바쁜 자식들에게 전하고 싶은 마음을 남기셨어요',
  },
  {
    week: 47,
    chapterId: 4,
    chapter: '4부 · 지금의 나, 자식과 손주에게 남기고 싶은 말',
    parentQuestion: '손주나 다음 세대에게 들려주고 싶은 한마디는요?',
    hint: '스무 살이 될 때 꺼내 볼 인생 조언',
    childNotification: '손주와 다음 세대에게 남기는 한마디를 들려주셨어요',
  },
  {
    week: 48,
    chapterId: 4,
    chapter: '4부 · 지금의 나, 자식과 손주에게 남기고 싶은 말',
    parentQuestion: '우리 집안에서 오래 이어졌으면 하는 가풍은요?',
    hint: '명절 인사, 식구끼리 다정한 말투',
    childNotification: '우리 집안에 오래 남길 바람을 목소리로 남기셨어요',
  },
  {
    week: 49,
    chapterId: 4,
    chapter: '4부 · 지금의 나, 자식과 손주에게 남기고 싶은 말',
    parentQuestion: '가족과 올해 꼭 한 번 함께 해 보고 싶은 일은요?',
    hint: '함께 사진 찍기, 가까운 나들이, 식사',
    childNotification: '올해 가족과 함께 하고 싶은 일을 남기셨어요',
  },
  {
    week: 50,
    chapterId: 4,
    chapter: '4부 · 지금의 나, 자식과 손주에게 남기고 싶은 말',
    parentQuestion: '지나온 세월을 한 문장으로 돌아본다면 어떨까요?',
    hint: '애썼던 날들, 고마웠던 사람들',
    childNotification: '지나온 세월을 돌아보는 한 문장을 남기셨어요',
  },
  {
    week: 51,
    chapterId: 4,
    chapter: '4부 · 지금의 나, 자식과 손주에게 남기고 싶은 말',
    parentQuestion: '내 인생을 한 권의 책으로 묶는다면 제목은요?',
    hint: '나의 계절, 우리 집 이야기, 봄날',
    childNotification: '내 인생 책의 제목을 목소리로 들려주셨어요',
  },
  {
    week: 52,
    chapterId: 4,
    chapter: '4부 · 지금의 나, 자식과 손주에게 남기고 싶은 말',
    parentQuestion: '한 해를 채운 오늘의 나에게 건네는 인사는요?',
    hint: '여기까지 잘 걸어와 준 나에게 한마디',
    childNotification: '오늘의 자신에게 건네는 따뜻한 인사를 남기셨어요',
  },
] as const;

export function getQuestionByWeek(week: number): SundayLifeQuestion {
  if (!Number.isFinite(week)) {
    return SUNDAY_LIFE_QUESTIONS_52[0];
  }
  const clamped = Math.max(1, Math.min(SUNDAY_LIFE_QUESTIONS_52.length, Math.trunc(week)));
  return SUNDAY_LIFE_QUESTIONS_52[clamped - 1];
}

export function getQuestionsByChapter(chapterId: LifeStoryChapterId): readonly SundayLifeQuestion[] {
  return SUNDAY_LIFE_QUESTIONS_52.filter(q => q.chapterId === chapterId);
}
