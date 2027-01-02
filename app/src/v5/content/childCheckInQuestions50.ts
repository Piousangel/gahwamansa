/**
 * 가화만사성 v5.0 자녀용 1탭 안부 질문 50종.
 * - 아침(9) · 식사(9) · 건강(8) · 옛추억(8) · 계절(8) · 손주(8) = 총 50종.
 * - 자녀가 1탭으로 부모님께 음성 또는 문자 안부를 보낼 때 부담 없이 즉시 선택할 수 있다.
 * - 어르신께 전달되는 모든 문구에서 결제·영어 기술용어·오답 질책 0건.
 */

export type ChildQuestionTopic =
  | 'morning'
  | 'meal'
  | 'health'
  | 'memory'
  | 'season'
  | 'grandkid';

export type QuestionTimeHint = 'morning' | 'afternoon' | 'evening' | 'any';
export type QuestionSeasonHint = 'spring' | 'summer' | 'autumn' | 'winter' | 'all';

export interface ChildCheckInQuestion {
  readonly id: string;
  readonly topic: ChildQuestionTopic;
  readonly topicLabel: string;
  readonly shortButtonLabel: string;
  readonly textMessage: string;
  readonly voicePromptScript: string;
  readonly timeOfDayHint: QuestionTimeHint;
  readonly seasonHint: QuestionSeasonHint;
}

export const CHILD_CHECKIN_QUESTIONS_50: readonly ChildCheckInQuestion[] = [
  // 1. 아침 인사 (9종)
  {
    id: 'child-q-01',
    topic: 'morning',
    topicLabel: '아침 인사',
    shortButtonLabel: '밤새 잘 주무셨어요?',
    textMessage: '어머니, 밤새 푹 잘 주무셨어요? 오늘도 편안하고 좋은 하루 보내세요.',
    voicePromptScript: '어머니, 밤새 푹 주무셨어요? 오늘 하루도 무리하지 마시고 편안하게 보내세요.',
    timeOfDayHint: 'morning',
    seasonHint: 'all',
  },
  {
    id: 'child-q-02',
    topic: 'morning',
    topicLabel: '아침 인사',
    shortButtonLabel: '오늘 아침 기분은 어떠세요?',
    textMessage: '좋은 아침이에요! 오늘 아침 일어나셨을 때 몸이 가뿐하셨나요?',
    voicePromptScript: '좋은 아침이에요. 오늘 일어나셨을 때 기분도 좋고 몸도 가뿐하셨나요?',
    timeOfDayHint: 'morning',
    seasonHint: 'all',
  },
  {
    id: 'child-q-03',
    topic: 'morning',
    topicLabel: '아침 인사',
    shortButtonLabel: '창밖 햇살이 참 좋네요',
    textMessage: '오늘 아침 햇살이 참 곱네요. 따뜻한 물 한 잔 드시며 천천히 하루 열어 보세요.',
    voicePromptScript: '오늘 아침 햇살이 참 곱네요. 따뜻한 물 한 잔 천천히 드시고 하루 시작하세요.',
    timeOfDayHint: 'morning',
    seasonHint: 'all',
  },
  {
    id: 'child-q-04',
    topic: 'morning',
    topicLabel: '아침 인사',
    shortButtonLabel: '오늘 일정이 있으세요?',
    textMessage: '어머니, 오늘은 집에 계세요 아니면 잠깐 바깥 나들이 가실 계획이세요?',
    voicePromptScript: '어머니, 오늘은 댁에서 편히 쉬세요, 아니면 잠깐 바깥에 나가실 일이 있으세요?',
    timeOfDayHint: 'morning',
    seasonHint: 'all',
  },
  {
    id: 'child-q-05',
    topic: 'morning',
    topicLabel: '아침 인사',
    shortButtonLabel: '일력 넘기신 거 봤어요',
    textMessage: '오늘도 일력 반갑게 넘겨 주셨네요! 덕분에 제 아침도 든든하게 시작해요.',
    voicePromptScript: '오늘도 일력 반갑게 넘겨 주셔서 고마워요. 덕분에 저도 마음 놓고 하루를 시작해요.',
    timeOfDayHint: 'morning',
    seasonHint: 'all',
  },
  {
    id: 'child-q-06',
    topic: 'morning',
    topicLabel: '아침 인사',
    shortButtonLabel: '출근길에 문득 생각났어요',
    textMessage: '아침에 나서다 문득 어머니 생각이 나서 인사 남겨요. 오늘도 웃는 일 많으시길요.',
    voicePromptScript: '아침에 집을 나서다가 문득 어머니 생각이 났어요. 오늘도 웃는 일 가득하시길 바라요.',
    timeOfDayHint: 'morning',
    seasonHint: 'all',
  },
  {
    id: 'child-q-07',
    topic: 'morning',
    topicLabel: '아침 인사',
    shortButtonLabel: '오늘 좋은 꿈 꾸셨어요?',
    textMessage: '어젯밤에는 기분 좋은 꿈 꾸셨나요? 재미있는 꿈 꾸셨으면 저한테도 들려주세요.',
    voicePromptScript: '어젯밤에 기분 좋은 꿈 꾸셨나요? 기억나는 꿈이 있으시면 저한테도 들려주세요.',
    timeOfDayHint: 'morning',
    seasonHint: 'all',
  },
  {
    id: 'child-q-08',
    topic: 'morning',
    topicLabel: '아침 인사',
    shortButtonLabel: '주말 아침 여유롭게 보내세요',
    textMessage: '포근한 주말 아침이에요. 서두르지 마시고 천천히 쉬면서 맛있는 차 한 잔 드세요.',
    voicePromptScript: '포근한 주말 아침이에요. 오늘은 아무 걱정 마시고 천천히 쉬면서 차 한 잔 드세요.',
    timeOfDayHint: 'morning',
    seasonHint: 'all',
  },
  {
    id: 'child-q-09',
    topic: 'morning',
    topicLabel: '아침 인사',
    shortButtonLabel: '오늘도 건강히 잘 계세요',
    textMessage: '멀리 있어도 매일 아침 어머니 건강을 기도해요. 오늘도 평안한 하루 보내세요.',
    voicePromptScript: '멀리 있어도 매일 아침 어머니 건강을 생각해요. 오늘도 평안하고 행복한 하루 되세요.',
    timeOfDayHint: 'morning',
    seasonHint: 'all',
  },

  // 2. 식사·간식 (9종)
  {
    id: 'child-q-10',
    topic: 'meal',
    topicLabel: '식사 안부',
    shortButtonLabel: '아침 식사 맛있게 하셨어요?',
    textMessage: '어머니, 오늘 아침 식사는 무엇으로 드셨어요? 거르지 마시고 꼭 챙겨 드세요.',
    voicePromptScript: '어머니, 오늘 아침은 무엇으로 드셨어요? 입맛 없으셔도 조금씩 꼭 챙겨 드세요.',
    timeOfDayHint: 'morning',
    seasonHint: 'all',
  },
  {
    id: 'child-q-11',
    topic: 'meal',
    topicLabel: '식사 안부',
    shortButtonLabel: '점심 메뉴 뭐 드셨어요?',
    textMessage: '점심시간이네요! 오늘은 어떤 반찬이랑 맛있게 식사하셨는지 궁금해요.',
    voicePromptScript: '어머니, 점심 맛있게 드셨어요? 오늘 어떤 반찬이랑 드셨는지 들려주세요.',
    timeOfDayHint: 'afternoon',
    seasonHint: 'all',
  },
  {
    id: 'child-q-12',
    topic: 'meal',
    topicLabel: '식사 안부',
    shortButtonLabel: '저녁은 따뜻하게 드셨나요?',
    textMessage: '저녁은 따뜻한 국이랑 편안하게 드셨어요? 소화 잘되게 천천히 쉬세요.',
    voicePromptScript: '어머니, 저녁은 따뜻한 국이랑 맛있게 드셨어요? 식사하시고 편안하게 쉬세요.',
    timeOfDayHint: 'evening',
    seasonHint: 'all',
  },
  {
    id: 'child-q-13',
    topic: 'meal',
    topicLabel: '식사 안부',
    shortButtonLabel: '요즘 제일 드시고 싶은 음식은요?',
    textMessage: '어머니, 요즘 문득 생각나거나 꼭 드시고 싶은 음식이 있으세요? 다음에 사 들고 갈게요.',
    voicePromptScript: '어머니, 요즘 입맛 당기거나 드시고 싶은 음식이 있으세요? 말씀하시면 제가 준비해 갈게요.',
    timeOfDayHint: 'any',
    seasonHint: 'all',
  },
  {
    id: 'child-q-14',
    topic: 'meal',
    topicLabel: '식사 안부',
    shortButtonLabel: '오후 간식 드셨어요?',
    textMessage: '출출한 오후 시간이에요. 과일이나 따끈한 차 한 잔 곁들여 드시면 좋겠어요.',
    voicePromptScript: '출출한 오후네요. 달콤한 과일이나 따뜻한 차 한 잔 드시면서 잠깐 쉬세요.',
    timeOfDayHint: 'afternoon',
    seasonHint: 'all',
  },
  {
    id: 'child-q-15',
    topic: 'meal',
    topicLabel: '식사 안부',
    shortButtonLabel: '어머니 된장국이 생각나요',
    textMessage: '오늘 밥 먹다 보니 어머니가 끓여 주시던 구수한 된장국이 문득 그리워졌어요.',
    voicePromptScript: '오늘 식사하다가 어머니표 구수한 된장국이 생각났어요. 조만간 같이 식사해요.',
    timeOfDayHint: 'afternoon',
    seasonHint: 'all',
  },
  {
    id: 'child-q-16',
    topic: 'meal',
    topicLabel: '식사 안부',
    shortButtonLabel: '냉장고 반찬은 넉넉하세요?',
    textMessage: '어머니, 댁에 반찬이랑 과일은 아직 넉넉하세요? 떨어져 가는 거 있으면 편히 말씀해 주세요.',
    voicePromptScript: '어머니, 집에 반찬이랑 과일은 넉넉하세요? 필요한 거 있으시면 언제든 말씀해 주세요.',
    timeOfDayHint: 'any',
    seasonHint: 'all',
  },
  {
    id: 'child-q-17',
    topic: 'meal',
    topicLabel: '식사 안부',
    shortButtonLabel: '물 자주 챙겨 드시고 계시죠?',
    textMessage: '목마르기 전에 미지근한 물 한 모금씩 자주 드세요. 제가 옆에서 챙겨 드리는 마음이에요.',
    voicePromptScript: '어머니, 목마르기 전에 미지근한 물 한 모금씩 자주 드세요. 건강에 제일 좋대요.',
    timeOfDayHint: 'any',
    seasonHint: 'all',
  },
  {
    id: 'child-q-18',
    topic: 'meal',
    topicLabel: '식사 안부',
    shortButtonLabel: '다음에 같이 외식해요',
    textMessage: '이번 주말에 모시러 갈게요! 어머니 좋아하시는 따뜻한 음식 같이 먹으러 가요.',
    voicePromptScript: '어머니, 조만간 모시러 갈게요. 어머니 좋아하시는 맛있는 음식 같이 먹으러 가요.',
    timeOfDayHint: 'evening',
    seasonHint: 'all',
  },

  // 3. 건강·컨디션 (8종)
  {
    id: 'child-q-19',
    topic: 'health',
    topicLabel: '건강 챙김',
    shortButtonLabel: '오늘 무릎이랑 허리는 괜찮으세요?',
    textMessage: '어머니, 오늘 무릎이나 허리 뻐근한 데는 없으세요? 무리한 집안일은 천천히 하세요.',
    voicePromptScript: '어머니, 오늘 무릎이나 허리 불편한 데는 없으세요? 힘드신 일은 꼭 쉬엄쉬엄 하세요.',
    timeOfDayHint: 'any',
    seasonHint: 'all',
  },
  {
    id: 'child-q-20',
    topic: 'health',
    topicLabel: '건강 챙김',
    shortButtonLabel: '아침 약 잘 챙겨 드셨어요?',
    textMessage: '식사 뒤에 드시는 약 잊지 않고 잘 챙겨 드셨죠? 오늘도 건강하게 잘 지내세요.',
    voicePromptScript: '어머니, 식사하시고 챙겨 드시는 약은 잘 드셨나요? 오늘도 건강 잘 챙기세요.',
    timeOfDayHint: 'morning',
    seasonHint: 'all',
  },
  {
    id: 'child-q-21',
    topic: 'health',
    topicLabel: '건강 챙김',
    shortButtonLabel: '잠깐 산책 다녀오셨어요?',
    textMessage: '오늘 동네 한 바퀴 천천히 걷고 오셨어요? 길 미끄럽지 않은지 살피며 천천히 걸으세요.',
    voicePromptScript: '어머니, 오늘 가볍게 산책 다녀오셨어요? 늘 발밑 살피시면서 천천히 걸으세요.',
    timeOfDayHint: 'afternoon',
    seasonHint: 'all',
  },
  {
    id: 'child-q-22',
    topic: 'health',
    topicLabel: '건강 챙김',
    shortButtonLabel: '피곤하시면 낮잠 살짝 주무세요',
    textMessage: '오후에 조금 나른하시면 눈 붙이고 잠깐 쉬세요. 푹 쉬시는 게 제일 좋은 보약이에요.',
    voicePromptScript: '어머니, 오후에 조금 피곤하시면 잠깐 누워서 쉬세요. 잘 쉬시는 게 최고예요.',
    timeOfDayHint: 'afternoon',
    seasonHint: 'all',
  },
  {
    id: 'child-q-23',
    topic: 'health',
    topicLabel: '건강 챙김',
    shortButtonLabel: '어깨랑 목 가볍게 풀어 보세요',
    textMessage: '지금 어깨를 천천히 돌리며 기지개 한 번 켜 보세요. 몸이 한결 개운해지실 거예요.',
    voicePromptScript: '어머니, 지금 어깨를 천천히 돌리며 기지개 한 번 펴 보세요. 훨씬 개운해지실 거예요.',
    timeOfDayHint: 'afternoon',
    seasonHint: 'all',
  },
  {
    id: 'child-q-24',
    topic: 'health',
    topicLabel: '건강 챙김',
    shortButtonLabel: '감기 기운은 없으신가요?',
    textMessage: '요즘 환절기라 감기 조심하셔야 해요. 목 따뜻하게 감싸시고 춥지 않게 지내세요.',
    voicePromptScript: '어머니, 요즘 날씨 변화가 커서 걱정이에요. 감기 기운 없으시죠? 따뜻하게 지내세요.',
    timeOfDayHint: 'any',
    seasonHint: 'all',
  },
  {
    id: 'child-q-25',
    topic: 'health',
    topicLabel: '건강 챙김',
    shortButtonLabel: '병원 다녀오실 날 미리 알려 주세요',
    textMessage: '다음에 병원 가실 날짜 있으시면 미리 말씀해 주세요. 제가 시간 맞춰 같이 모시고 갈게요.',
    voicePromptScript: '어머니, 병원 다녀오실 날 있으시면 꼭 미리 알려 주세요. 제가 함께 모시고 갈게요.',
    timeOfDayHint: 'any',
    seasonHint: 'all',
  },
  {
    id: 'child-q-26',
    topic: 'health',
    topicLabel: '건강 챙김',
    shortButtonLabel: '오늘 밤도 포근히 주무세요',
    textMessage: '하루 수고 많으셨어요. 따뜻한 물에 손발 씻으시고 오늘 밤도 꿀잠 주무세요.',
    voicePromptScript: '어머니, 오늘 하루도 참 수고 많으셨어요. 오늘 밤도 아무 걱정 없이 포근히 주무세요.',
    timeOfDayHint: 'evening',
    seasonHint: 'all',
  },

  // 4. 옛 추억 (8종)
  {
    id: 'child-q-27',
    topic: 'memory',
    topicLabel: '옛 추억',
    shortButtonLabel: '어릴 적 제일 좋아한 간식은요?',
    textMessage: '어머니, 어릴 적에 가장 좋아하셨던 간식이나 주전부리가 무엇이었는지 들려주세요.',
    voicePromptScript: '어머니, 어릴 적에 가장 좋아하셨던 간식은 무엇이었어요? 목소리로 들려주세요.',
    timeOfDayHint: 'any',
    seasonHint: 'all',
  },
  {
    id: 'child-q-28',
    topic: 'memory',
    topicLabel: '옛 추억',
    shortButtonLabel: '학창 시절 소풍 기억나세요?',
    textMessage: '어머니 학창 시절에 소풍 가셨던 곳이나 제일 기억에 남는 친구 이야기 들려주세요.',
    voicePromptScript: '어머니, 옛날 소풍 가셨을 때 가장 기억에 남는 순간이 있으세요? 궁금해요.',
    timeOfDayHint: 'afternoon',
    seasonHint: 'spring',
  },
  {
    id: 'child-q-29',
    topic: 'memory',
    topicLabel: '옛 추억',
    shortButtonLabel: '제 어릴 적 이야기 들려주세요',
    textMessage: '제가 아주 어렸을 때 가장 귀엽거나 장난꾸러기였던 일화 하나만 들려주세요.',
    voicePromptScript: '어머니, 제가 어렸을 때 제일 기억에 남는 귀여운 일화 하나만 들려주세요.',
    timeOfDayHint: 'evening',
    seasonHint: 'all',
  },
  {
    id: 'child-q-30',
    topic: 'memory',
    topicLabel: '옛 추억',
    shortButtonLabel: '가장 좋아하셨던 옛 노래는요?',
    textMessage: '어머니께서 젊으셨을 때 자주 흥얼거리시던 노래가 무엇인지 알려 주세요.',
    voicePromptScript: '어머니, 젊으셨을 때 가장 좋아하시던 옛 노래는 무엇이었어요? 같이 듣고 싶어요.',
    timeOfDayHint: 'any',
    seasonHint: 'all',
  },
  {
    id: 'child-q-31',
    topic: 'memory',
    topicLabel: '옛 추억',
    shortButtonLabel: '고향 동네 풍경이 궁금해요',
    textMessage: '어머니 자라신 고향 집 마당이나 골목길 풍경은 어땠는지 이야기해 주세요.',
    voicePromptScript: '어머니께서 어릴 적 자라신 고향 동네 풍경은 어땠나요? 목소리로 남겨 주세요.',
    timeOfDayHint: 'any',
    seasonHint: 'all',
  },
  {
    id: 'child-q-32',
    topic: 'memory',
    topicLabel: '옛 추억',
    shortButtonLabel: '가장 행복했던 여행지는 어디예요?',
    textMessage: '지금까지 다녀오신 곳 중에 또 한 번 가 보고 싶은 여행지가 있으신가요?',
    voicePromptScript: '어머니, 지금까지 다녀오신 곳 중에 제일 좋았던 여행지는 어디였나요?',
    timeOfDayHint: 'afternoon',
    seasonHint: 'all',
  },
  {
    id: 'child-q-33',
    topic: 'memory',
    topicLabel: '옛 추억',
    shortButtonLabel: '명절날 제일 기억나는 풍경은요?',
    textMessage: '옛날 명절에 온 가족이 둘러앉아 음식 만들던 이야기 들려주세요. 듣고 싶어요.',
    voicePromptScript: '어머니, 옛날 명절에 온 식구가 모여 음식 만들던 추억이 있으시면 들려주세요.',
    timeOfDayHint: 'evening',
    seasonHint: 'autumn',
  },
  {
    id: 'child-q-34',
    topic: 'memory',
    topicLabel: '옛 추억',
    shortButtonLabel: '어머니 손맛 비결 알려 주세요',
    textMessage: '어머니가 해 주시던 나물이나 김치는 왜 그렇게 맛있었을까요? 비결을 알려 주세요.',
    voicePromptScript: '어머니, 어머니가 무쳐 주시던 나물이 왜 그렇게 맛있었는지 비결 좀 알려 주세요.',
    timeOfDayHint: 'any',
    seasonHint: 'all',
  },

  // 5. 계절·날씨 (8종)
  {
    id: 'child-q-35',
    topic: 'season',
    topicLabel: '계절 이야기',
    shortButtonLabel: '오늘 날씨 참 포근하네요',
    textMessage: '오늘 바깥 날씨가 참 포근하고 좋아요. 창문 살짝 열고 햇볕 쬐어 보세요.',
    voicePromptScript: '어머니, 오늘 날씨가 참 포근하네요. 창가에서 따스한 햇살 쬐며 기분 전환해 보세요.',
    timeOfDayHint: 'afternoon',
    seasonHint: 'spring',
  },
  {
    id: 'child-q-36',
    topic: 'season',
    topicLabel: '계절 이야기',
    shortButtonLabel: '비 오는 날 빗소리 좋네요',
    textMessage: '밖에 비가 내리네요. 오늘은 나가지 마시고 따뜻한 방에서 빗소리 들으며 편히 쉬세요.',
    voicePromptScript: '어머니, 밖에 비가 오네요. 길 미끄러우니까 오늘은 댁에서 따뜻하게 쉬세요.',
    timeOfDayHint: 'any',
    seasonHint: 'all',
  },
  {
    id: 'child-q-37',
    topic: 'season',
    topicLabel: '계절 이야기',
    shortButtonLabel: '봄꽃 구경 다녀오셨어요?',
    textMessage: '동네에 봄꽃이 예쁘게 피었더라고요. 조만간 같이 꽃길 천천히 걸으러 가요.',
    voicePromptScript: '어머니, 길가에 봄꽃이 참 예쁘게 피었어요. 곧 같이 꽃구경 가요.',
    timeOfDayHint: 'afternoon',
    seasonHint: 'spring',
  },
  {
    id: 'child-q-38',
    topic: 'season',
    topicLabel: '계절 이야기',
    shortButtonLabel: '한낮 더위 조심하세요',
    textMessage: '오늘은 여름 햇볕이 제법 뜨겁네요. 시원한 물 자주 드시고 한낮에는 댁에서 쉬세요.',
    voicePromptScript: '어머니, 오늘 날이 많이 덥네요. 선풍기 틀어 두시고 시원한 물 자주 드세요.',
    timeOfDayHint: 'afternoon',
    seasonHint: 'summer',
  },
  {
    id: 'child-q-39',
    topic: 'season',
    topicLabel: '계절 이야기',
    shortButtonLabel: '가을 하늘이 참 높고 맑아요',
    textMessage: '가을 하늘이 어찌나 맑은지 어머니 생각이 절로 났어요. 선선한 바람에 겉옷 꼭 챙기세요.',
    voicePromptScript: '어머니, 오늘 가을 하늘이 참 맑아요. 아침저녁으로 쌀쌀하니 겉옷 꼭 챙겨 입으세요.',
    timeOfDayHint: 'morning',
    seasonHint: 'autumn',
  },
  {
    id: 'child-q-40',
    topic: 'season',
    topicLabel: '계절 이야기',
    shortButtonLabel: '단풍 구경 같이 가요',
    textMessage: '나무들이 곱게 단풍 들었더라고요. 이번 주말에 천천히 단풍 구경 다녀올까요?',
    voicePromptScript: '어머니, 산과 거리에 단풍이 곱게 물들었어요. 시간 맞춰 같이 구경 다녀와요.',
    timeOfDayHint: 'afternoon',
    seasonHint: 'autumn',
  },
  {
    id: 'child-q-41',
    topic: 'season',
    topicLabel: '계절 이야기',
    shortButtonLabel: '날이 많이 추워졌어요',
    textMessage: '오늘 겨울바람이 꽤 차네요. 방 안 따뜻하게 해 두시고 목도리랑 장갑 꼭 챙기세요.',
    voicePromptScript: '어머니, 오늘 날이 많이 춥네요. 외출하실 때는 목도리랑 따뜻한 겉옷 꼭 챙기세요.',
    timeOfDayHint: 'morning',
    seasonHint: 'winter',
  },
  {
    id: 'child-q-42',
    topic: 'season',
    topicLabel: '계절 이야기',
    shortButtonLabel: '눈길 미끄러우니 조심하세요',
    textMessage: '눈이 내려서 길이 미끄러울 수 있어요. 오늘은 급한 일 아니면 집에서 따뜻하게 계세요.',
    voicePromptScript: '어머니, 눈 와서 길이 많이 미끄러워요. 오늘은 댁에서 따뜻한 차 드시며 편히 쉬세요.',
    timeOfDayHint: 'morning',
    seasonHint: 'winter',
  },

  // 6. 손주·가족 이야기 (8종)
  {
    id: 'child-q-43',
    topic: 'grandkid',
    topicLabel: '손주 소식',
    shortButtonLabel: '손주가 할머니 보고 싶대요',
    textMessage: '아이가 방금 할머니 보고 싶다고 안부 전해 달래요! 조만간 다 같이 찾아뵐게요.',
    voicePromptScript: '어머니, 손주가 할머니 많이 보고 싶대요. 곧 손주 손잡고 다 같이 찾아뵐게요.',
    timeOfDayHint: 'any',
    seasonHint: 'all',
  },
  {
    id: 'child-q-44',
    topic: 'grandkid',
    topicLabel: '손주 소식',
    shortButtonLabel: '손주 요즘 말 같이 배워요',
    textMessage: '오늘 손주랑 이야기하다가 재미있는 요즘 말을 들었어요. 다음에 만나면 같이 웃어요.',
    voicePromptScript: '어머니, 오늘 손주가 재미있는 요즘 말을 써서 웃었어요. 다음에 만나면 같이 이야기 나눠요.',
    timeOfDayHint: 'afternoon',
    seasonHint: 'all',
  },
  {
    id: 'child-q-45',
    topic: 'grandkid',
    topicLabel: '손주 소식',
    shortButtonLabel: '손주에게 덕담 한마디 남겨 주세요',
    textMessage: '아이가 할머니 목소리를 참 좋아해요. 짧게라도 응원 한마디 남겨 주시면 정말 좋아할 거예요.',
    voicePromptScript: '어머니, 손주가 할머니 목소리를 참 좋아해요. 따뜻한 덕담 한마디 남겨 주실래요?',
    timeOfDayHint: 'any',
    seasonHint: 'all',
  },
  {
    id: 'child-q-46',
    topic: 'grandkid',
    topicLabel: '손주 소식',
    shortButtonLabel: '가족 사진 보며 웃었어요',
    textMessage: '예전에 온 가족이 다 같이 찍은 사진 보다가 환하게 웃었어요. 또 예쁜 사진 찍어요.',
    voicePromptScript: '어머니, 온 가족이 함께 찍은 사진 보며 한참 웃었어요. 다음에 만나면 또 예쁘게 찍어요.',
    timeOfDayHint: 'evening',
    seasonHint: 'all',
  },
  {
    id: 'child-q-47',
    topic: 'grandkid',
    topicLabel: '손주 소식',
    shortButtonLabel: '손주 키가 부쩍 컸어요',
    textMessage: '며칠 못 보신 사이에 아이 키가 또 부쩍 컸어요. 할머니 보시면 깜짝 놀라실 거예요.',
    voicePromptScript: '어머니, 손주가 하루가 다르게 쑥쑥 자라고 있어요. 만나시면 정말 반가워하실 거예요.',
    timeOfDayHint: 'any',
    seasonHint: 'all',
  },
  {
    id: 'child-q-48',
    topic: 'grandkid',
    topicLabel: '손주 소식',
    shortButtonLabel: '주말에 다 같이 얼굴 뵈어요',
    textMessage: '이번 주말에는 온 가족이 시간 맞춰 찾아뵐게요. 아무것도 준비하지 마시고 편히 계세요.',
    voicePromptScript: '어머니, 이번 주말에 다 같이 찾아뵐게요. 음식 준비는 저희가 해 갈 테니 편히 쉬고 계세요.',
    timeOfDayHint: 'evening',
    seasonHint: 'all',
  },
  {
    id: 'child-q-49',
    topic: 'grandkid',
    topicLabel: '손주 소식',
    shortButtonLabel: '늘 고맙고 사랑해요',
    textMessage: '평소에는 쑥스러워서 자주 못 하지만, 늘 건강히 곁에 계셔 주셔서 정말 고맙고 사랑해요.',
    voicePromptScript: '어머니, 늘 건강하게 곁에 계셔 주셔서 진심으로 고맙고 사랑해요.',
    timeOfDayHint: 'evening',
    seasonHint: 'all',
  },
  {
    id: 'child-q-50',
    topic: 'grandkid',
    topicLabel: '손주 소식',
    shortButtonLabel: '목소리 듣고 싶어 인사 남겨요',
    textMessage: '문득 어머니 다정한 목소리가 듣고 싶어 인사 남겨요. 편하실 때 짧은 답장 들려주세요.',
    voicePromptScript: '어머니, 오늘따라 어머니 다정한 목소리가 듣고 싶어요. 편하실 때 목소리 들려주세요.',
    timeOfDayHint: 'any',
    seasonHint: 'all',
  },
] as const;

export function getChildQuestionsByTopic(
  topic: ChildQuestionTopic,
): readonly ChildCheckInQuestion[] {
  return CHILD_CHECKIN_QUESTIONS_50.filter(q => q.topic === topic);
}

function getSeasonFromMonth(month: number): Exclude<QuestionSeasonHint, 'all'> {
  if (month >= 3 && month <= 5) {
    return 'spring';
  }
  if (month >= 6 && month <= 8) {
    return 'summer';
  }
  if (month >= 9 && month <= 11) {
    return 'autumn';
  }
  return 'winter';
}

function getTimeHintFromHour(hour: number): Exclude<QuestionTimeHint, 'any'> {
  if (hour >= 18) {
    return 'evening';
  }
  if (hour >= 12) {
    return 'afternoon';
  }
  return 'morning';
}

/**
 * 현재 시간대와 계절에 맞춰 자녀가 1탭으로 고르기 좋은 안부 질문을 결정론적으로 우선 추천한다.
 */
export function getRecommendedChildQuestions(
  date: Date = new Date(),
  limit: number = 6,
): readonly ChildCheckInQuestion[] {
  const safeLimit = Math.max(1, Math.min(CHILD_CHECKIN_QUESTIONS_50.length, Math.trunc(limit)));
  const season = getSeasonFromMonth(date.getMonth() + 1);
  const timeSlot = getTimeHintFromHour(date.getHours());
  const daySeed = date.getFullYear() * 366 + date.getMonth() * 31 + date.getDate();

  const scored = CHILD_CHECKIN_QUESTIONS_50.map((item, idx) => {
    let score = 0;
    if (item.timeOfDayHint === timeSlot) {
      score += 4;
    } else if (item.timeOfDayHint === 'any') {
      score += 2;
    }
    if (item.seasonHint === season) {
      score += 4;
    } else if (item.seasonHint === 'all') {
      score += 1;
    }
    const tieBreaker = (idx + daySeed) % CHILD_CHECKIN_QUESTIONS_50.length;
    return {item, score, tieBreaker};
  });

  scored.sort((a, b) => b.score - a.score || a.tieBreaker - b.tieBreaker);
  return scored.slice(0, safeLimit).map(entry => entry.item);
}
