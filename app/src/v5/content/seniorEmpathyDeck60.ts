/**
 * 가화만사성 v5.0 어르신 공감 콘텐츠 덱 64종 (카테고리 4종 × 각 16종).
 * - 요즘 세대 공감 단어 16종: 3단계(낭독 · 쉬운 풀이 · 손주/자녀 추억 질문) + vocab_01..24 보이스팩 매핑.
 * - 따뜻한 우리 속담 16종: 빈칸 맞추기 + 빨간 X 0% 따뜻한 힌트 + praise_01..06 칭찬 보이스 매핑.
 * - 정겨운 민요·옛노래 16종: 퍼블릭 도메인 전통 구전 민요·전래 동요 한정(상업 가요·트로트 0건) + 가사 잇기 + 추억 한마디.
 * - 그 시절 옛날 물건 16종: 연탄집게·호롱불·양은도시락·미싱 등 + retro_01..06 보이스팩 매핑.
 * - 어르신 결제·영어 기술용어·오답 질책 0건.
 */

export type SeniorEmpathyCategory =
  | 'modern_empathy'
  | 'warm_proverb'
  | 'folk_minyo'
  | 'nostalgic_object';

export type VocabVoicePackKey =
  | 'vocab_01'
  | 'vocab_02'
  | 'vocab_03'
  | 'vocab_04'
  | 'vocab_05'
  | 'vocab_06'
  | 'vocab_07'
  | 'vocab_08'
  | 'vocab_09'
  | 'vocab_10'
  | 'vocab_11'
  | 'vocab_12'
  | 'vocab_13'
  | 'vocab_14'
  | 'vocab_15'
  | 'vocab_16'
  | 'vocab_17'
  | 'vocab_18'
  | 'vocab_19'
  | 'vocab_20'
  | 'vocab_21'
  | 'vocab_22'
  | 'vocab_23'
  | 'vocab_24';

export type PraiseVoicePackKey =
  | 'praise_01'
  | 'praise_02'
  | 'praise_03'
  | 'praise_04'
  | 'praise_05'
  | 'praise_06';

export type RetroVoicePackKey =
  | 'retro_01'
  | 'retro_02'
  | 'retro_03'
  | 'retro_04'
  | 'retro_05'
  | 'retro_06';

export type ExtendedRetroVoicePackKey =
  | RetroVoicePackKey
  | 'vocab_27'
  | 'vocab_28'
  | 'vocab_29'
  | 'vocab_30';

export interface EmpathyChoiceOption {
  readonly id: string;
  readonly label: string;
}

export interface ModernEmpathyWordItem {
  readonly id: string;
  readonly category: 'modern_empathy';
  readonly categoryLabel: '요즘 세대 공감 단어';
  readonly word: string;
  readonly pronunciation: string;
  /** 1단계: 천천히 소리 내어 읽어 보는 낭독 문구 */
  readonly step1ReadingScript: string;
  /** 2단계: 어르신이 단번에 이해하는 쉬운 풀이 */
  readonly step2EasyMeaning: string;
  readonly everydayExample: string;
  /** 3단계: 손주·자녀와 정을 나누는 추억·공감 질문 */
  readonly step3FamilyQuestion: string;
  readonly voicePackKey: VocabVoicePackKey;
}

export interface WarmProverbItem {
  readonly id: string;
  readonly category: 'warm_proverb';
  readonly categoryLabel: '따뜻한 우리 속담';
  readonly copyrightStatus: 'public_domain';
  readonly fullProverb: string;
  readonly blankPrompt: string;
  readonly blankAnswer: string;
  readonly choices: readonly [EmpathyChoiceOption, EmpathyChoiceOption, EmpathyChoiceOption];
  readonly correctChoiceId: string;
  readonly noRedXGuard: true;
  readonly warmHint: string;
  readonly praiseText: string;
  readonly lifeWisdomNote: string;
  readonly voicePackKey: PraiseVoicePackKey;
}

export interface FolkMinyoItem {
  readonly id: string;
  readonly category: 'folk_minyo';
  readonly categoryLabel: '정겨운 민요·옛노래';
  readonly copyrightStatus: 'public_domain';
  readonly songTitle: string;
  readonly regionLabel: string;
  readonly lyricPrompt: string;
  readonly nextLyricAnswer: string;
  readonly choices: readonly [EmpathyChoiceOption, EmpathyChoiceOption, EmpathyChoiceOption];
  readonly correctChoiceId: string;
  readonly noRedXGuard: true;
  readonly warmHint: string;
  readonly praiseText: string;
  readonly memoryOneLiner: string;
  readonly voicePackKey: PraiseVoicePackKey;
}

export interface NostalgicObjectItem {
  readonly id: string;
  readonly category: 'nostalgic_object';
  readonly categoryLabel: '그 시절 옛날 물건';
  readonly objectName: string;
  readonly eraLabel: string;
  readonly warmDescription: string;
  readonly sensoryCue: string;
  readonly readingScript: string;
  readonly familyMemoryQuestion: string;
  readonly voicePackKey: ExtendedRetroVoicePackKey | null;
}

export type SeniorEmpathyItem =
  | ModernEmpathyWordItem
  | WarmProverbItem
  | FolkMinyoItem
  | NostalgicObjectItem;

export const MODERN_EMPATHY_WORDS_16: readonly ModernEmpathyWordItem[] = [
  {
    id: 'empathy-modern-01',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '갓생',
    pronunciation: '갓-쌩',
    step1ReadingScript: '갓생. 부지런하고 보람차게 보내는 아주 멋진 하루를 말해요.',
    step2EasyMeaning: '하루를 부지런하고 알차게 살아 내는 멋진 일상을 칭찬하는 말이에요.',
    everydayExample: '아침에 산책하고 따뜻한 물까지 드셨으니 오늘도 갓생 사셨네요.',
    step3FamilyQuestion: '어머니께서 가장 뿌듯하고 알차게 보내셨던 하루는 어떤 날이었나요?',
    voicePackKey: 'vocab_01',
  },
  {
    id: 'empathy-modern-02',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '소확행',
    pronunciation: '소-화-캥',
    step1ReadingScript: '소확행. 일상 속에서 작지만 확실하게 느끼는 기쁨을 뜻해요.',
    step2EasyMeaning: '거창하지 않아도 하루 중에 작고 분명하게 찾아오는 고마운 행복이에요.',
    everydayExample: '아침에 구수한 보리차 한 잔 마시는 시간이 제 소확행이에요.',
    step3FamilyQuestion: '요즘 하루 중에 가장 마음이 포근해지는 작은 즐거움은 무엇인가요?',
    voicePackKey: 'vocab_02',
  },
  {
    id: 'empathy-modern-03',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '억까',
    pronunciation: '억-까',
    step1ReadingScript: '억까. 이유 없이 억지로 트집 잡거나 탓하는 일을 줄여 말해요.',
    step2EasyMeaning: '별 까닭도 없이 억지로 나무라거나 일이 자꾸 얄궂게 꼬일 때 웃으며 쓰는 말이에요.',
    everydayExample: '빨래를 널자마자 소나기가 쏟아지니 날씨가 억까하네요.',
    step3FamilyQuestion: '예전에 나들이 날 갑자기 비가 오거나 뜻밖의 일이 생겼던 기억이 있으신가요?',
    voicePackKey: 'vocab_03',
  },
  {
    id: 'empathy-modern-04',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '알잘딱깔센',
    pronunciation: '알-잘-딱-깔-쎈',
    step1ReadingScript: '알잘딱깔센. 알아서 잘, 딱 깔끔하고 재치 있게 해낸다는 뜻이에요.',
    step2EasyMeaning: '누가 시키지 않아도 눈치껏 깔끔하고 야무지게 챙겨 줄 때 칭찬하는 말이에요.',
    everydayExample: '우리 손주가 식탁에 수저를 알잘딱깔센하게 놓아 주었어요.',
    step3FamilyQuestion: '자녀나 손주가 시키지 않았는데도 기특하게 도와주었던 일이 떠오르세요?',
    voicePackKey: 'vocab_04',
  },
  {
    id: 'empathy-modern-05',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '티엠아이',
    pronunciation: '티-엠-아이',
    step1ReadingScript: '티엠아이. 굳이 묻지 않은 것까지 아주 세세하게 들려주는 이야기예요.',
    step2EasyMeaning: '사소한 이야기까지 정겹게 술술 들려주는 요즘 줄임말을 우리말로 쉽게 읽은 표현이에요.',
    everydayExample: '오늘 점심에 된장국을 두 그릇 드신 이야기는 정겨운 티엠아이네요.',
    step3FamilyQuestion: '오늘 하루 있었던 일 중에 가족에게 들려주고 싶은 소소한 이야기가 있으신가요?',
    voicePackKey: 'vocab_05',
  },
  {
    id: 'empathy-modern-06',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '꾸안꾸',
    pronunciation: '꾸-안-꾸',
    step1ReadingScript: '꾸안꾸. 꾸민 듯 안 꾸민 듯 자연스럽게 단정한 차림이에요.',
    step2EasyMeaning: '과하게 꾸미지 않았는데도 자연스럽고 멋스럽게 어울리는 옷차림을 말해요.',
    everydayExample: '어머니께서 고운 목도리를 두르신 모습이 딱 꾸안꾸 멋쟁이세요.',
    step3FamilyQuestion: '젊으셨을 때 가장 아끼며 자주 입으셨던 외출복이 기억나세요?',
    voicePackKey: 'vocab_06',
  },
  {
    id: 'empathy-modern-07',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '오운완',
    pronunciation: '오-운-완',
    step1ReadingScript: '오운완. 오늘 운동 완료를 줄여서 반갑게 알리는 말이에요.',
    step2EasyMeaning: '오늘 계획한 걷기나 체조를 기분 좋게 마쳤다고 자랑할 때 쓰는 말이에요.',
    everydayExample: '동네 공원을 천천히 두 바퀴 걸었으니 오늘도 오운완이에요.',
    step3FamilyQuestion: '요즘 몸을 풀기 위해 즐겨 하시는 산책길이나 체조가 있으신가요?',
    voicePackKey: 'vocab_07',
  },
  {
    id: 'empathy-modern-08',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '점메추',
    pronunciation: '점-메-추',
    step1ReadingScript: '점메추. 오늘 점심 메뉴를 추천해 달라는 귀여운 줄임말이에요.',
    step2EasyMeaning: '오늘 점심에 무엇을 먹으면 좋을지 다정하게 물어볼 때 쓰는 말이에요.',
    everydayExample: '우리 손주에게 오늘 점메추 하나 골라 달라고 물어볼까요.',
    step3FamilyQuestion: '손주나 자녀가 집에 놀러 오면 꼭 해 주고 싶은 점심 반찬은 무엇인가요?',
    voicePackKey: 'vocab_08',
  },
  {
    id: 'empathy-modern-09',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '완내스',
    pronunciation: '완-내-쓰',
    step1ReadingScript: '완내스. 완전 내 취향이라는 뜻으로 마음에 쏙 들 때 써요.',
    step2EasyMeaning: '음식이나 노래가 내 마음에 꼭 맞고 반가울 때 쓰는 칭찬 표현이에요.',
    everydayExample: '따뜻하고 달콤한 단호박죽이 오늘 딱 완내스예요.',
    step3FamilyQuestion: '입맛이 없을 때도 한 숟갈 먹으면 기분이 확 좋아지는 음식은 무엇인가요?',
    voicePackKey: 'vocab_09',
  },
  {
    id: 'empathy-modern-10',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '별다줄',
    pronunciation: '별-다-줄',
    step1ReadingScript: '별다줄. 별걸 다 줄여 말한다는 뜻으로 웃으며 쓰는 말이에요.',
    step2EasyMeaning: '젊은 세대가 긴 말을 재치 있게 줄여 부를 때 재미있어하며 쓰는 표현이에요.',
    everydayExample: '요즘 아이들 말은 정말 별다줄이라 알고 나면 웃음이 나요.',
    step3FamilyQuestion: '손주와 이야기하다가 새로 들었던 말 중에 가장 재미있었던 표현이 있나요?',
    voicePackKey: 'vocab_10',
  },
  {
    id: 'empathy-modern-11',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '키오스크',
    pronunciation: '키-오-스-크',
    step1ReadingScript: '키오스크. 식당이나 찻집에서 화면을 눌러 주문하는 무인 기계예요.',
    step2EasyMeaning: '그림과 글자를 보며 손가락으로 천천히 눌러 음식을 주문하는 안내 화면이에요.',
    everydayExample: '서두르지 않고 그림을 보고 누르면 키오스크 주문도 금세 익숙해져요.',
    step3FamilyQuestion: '자녀나 손주와 함께 바깥에서 맛있게 차나 식사를 했던 곳이 기억나세요?',
    voicePackKey: 'vocab_11',
  },
  {
    id: 'empathy-modern-12',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '와이파이',
    pronunciation: '와-이-파-이',
    step1ReadingScript: '와이파이. 집 안에서 부담 없이 편하게 쓰는 무선 인터넷이에요.',
    step2EasyMeaning: '집에 들어오면 휴대폰이 저절로 연결되어 가족 사진과 영상을 편히 보게 해 주는 길이에요.',
    everydayExample: '집에 와이파이가 켜져 있으니 손주 동영상을 마음껏 보실 수 있어요.',
    step3FamilyQuestion: '휴대폰으로 받아 보신 가족 사진 중에 가장 자주 꺼내 보시는 사진은 무엇인가요?',
    voicePackKey: 'vocab_12',
  },
  {
    id: 'empathy-modern-13',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '혈당 스파이크',
    pronunciation: '혈-땅 스-파-이-크',
    step1ReadingScript: '혈당 스파이크. 식사 뒤에 혈당이 갑자기 올랐다가 내려가는 현상이에요.',
    step2EasyMeaning: '밥이나 단 음식을 급하게 먹으면 몸이 나른해지는데, 나물을 먼저 먹으면 한결 편안해져요.',
    everydayExample: '식사 전에 시금치나물과 채소를 먼저 드시면 속이 아주 편안해요.',
    step3FamilyQuestion: '어머니께서 자주 무쳐 드시던 제일 좋아하시는 나물 반찬은 무엇인가요?',
    voicePackKey: 'vocab_13',
  },
  {
    id: 'empathy-modern-14',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '큐알 무늬표',
    pronunciation: '큐-알 무-늬-표',
    step1ReadingScript: '큐알 무늬표. 사진기로 비추면 바로 연결되는 네모난 흑백 무늬예요.',
    step2EasyMeaning: '복잡한 글자를 일일이 누르지 않아도 사진기만 대면 안내가 열리는 편리한 그림표예요.',
    everydayExample: '가족이 보내 준 큐알 무늬표를 비추면 손쉽게 바로 열려요.',
    step3FamilyQuestion: '요즘 생활이 참 편리해졌다고 느끼셨던 순간이 있으신가요?',
    voicePackKey: 'vocab_14',
  },
  {
    id: 'empathy-modern-15',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '블루투스',
    pronunciation: '블-루-투-스',
    step1ReadingScript: '블루투스. 선 없이 휴대폰과 소리통을 이어 주는 가까운 무선 연결이에요.',
    step2EasyMeaning: '꼬이는 줄 없이 휴대폰에서 나오는 정겨운 노래를 큰 소리통으로 들려주는 기능이에요.',
    everydayExample: '블루투스 소리통으로 옛날 노래를 틀어 두니 방 안이 환해졌어요.',
    step3FamilyQuestion: '집 안에서 라디오나 노래를 틀어 두고 쉬실 때 가장 생각나는 가락이 있으신가요?',
    voicePackKey: 'vocab_15',
  },
  {
    id: 'empathy-modern-16',
    category: 'modern_empathy',
    categoryLabel: '요즘 세대 공감 단어',
    word: '저속노화',
    pronunciation: '저-송-노-화',
    step1ReadingScript: '저속노화. 규칙적인 식사와 걷기로 몸을 천천히 건강하게 가꾸는 생활이에요.',
    step2EasyMeaning: '잡곡밥과 나물 반찬을 꼭꼭 씹어 먹고 매일 조금씩 걸으며 활력을 지키는 습관이에요.',
    everydayExample: '콩밥에 구수한 된장국을 챙겨 드시는 게 최고의 저속노화 밥상이에요.',
    step3FamilyQuestion: '가족들에게 꼭 알려 주고 싶은 어머니만의 건강 챙김 비결이 있으신가요?',
    voicePackKey: 'vocab_17',
  },
] as const;

export const WARM_PROVERBS_16: readonly WarmProverbItem[] = [
  {
    id: 'empathy-proverb-01',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '가는 날이 장날이다',
    blankPrompt: '가는 날이 (   )이다',
    blankAnswer: '장날',
    choices: [
      {id: 'jangnal', label: '장날'},
      {id: 'bomnal', label: '봄날'},
      {id: 'saengil', label: '생일'},
    ],
    correctChoiceId: 'jangnal',
    noRedXGuard: true,
    warmHint: '닷새마다 시끌벅적하게 장이 열리던 정겨운 그날을 떠올려 보세요.',
    praiseText: '역시 지혜가 가득하세요. 정겨운 속담을 단번에 맞히셨어요.',
    lifeWisdomNote: '뜻하지 않게 딱 알맞은 때를 만나거나 반가운 일이 겹칠 때 정겹게 쓰는 말이에요.',
    voicePackKey: 'praise_05',
  },
  {
    id: 'empathy-proverb-02',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '가는 말이 고와야 오는 말이 곱다',
    blankPrompt: '가는 말이 고와야 (   ) 말이 곱다',
    blankAnswer: '오는',
    choices: [
      {id: 'oneun', label: '오는'},
      {id: 'neoneun', label: '노는'},
      {id: 'jineun', label: '지는'},
    ],
    correctChoiceId: 'oneun',
    noRedXGuard: true,
    warmHint: '내가 따뜻한 말을 건네면 상대방에게서 다시 돌아오는 말을 생각해 보세요.',
    praiseText: '참 따뜻하게 맞히셨어요. 다정한 말 한마디가 집안을 환하게 밝혀요.',
    lifeWisdomNote: '먼저 부드럽고 고운 말을 건네면 가족 사이에도 웃음이 배로 돌아와요.',
    voicePackKey: 'praise_01',
  },
  {
    id: 'empathy-proverb-03',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '시작이 반이다',
    blankPrompt: '시작이 (   )이다',
    blankAnswer: '반',
    choices: [
      {id: 'ban', label: '반'},
      {id: 'kkut', label: '끝'},
      {id: 'byeol', label: '별'},
    ],
    correctChoiceId: 'ban',
    noRedXGuard: true,
    warmHint: '첫걸음을 떼기만 해도 이미 절반은 해낸 것과 같다는 따뜻한 격려예요.',
    praiseText: '정확하게 맞히셨어요. 오늘 하루도 기분 좋게 시작하셨네요.',
    lifeWisdomNote: '무슨 일이든 마음을 먹고 첫 발을 떼면 어느새 절반을 넘긴 셈이에요.',
    voicePackKey: 'praise_03',
  },
  {
    id: 'empathy-proverb-04',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '티끌 모아 태산',
    blankPrompt: '티끌 모아 (   )',
    blankAnswer: '태산',
    choices: [
      {id: 'taesan', label: '태산'},
      {id: 'hosu', label: '호수'},
      {id: 'gureum', label: '구름'},
    ],
    correctChoiceId: 'taesan',
    noRedXGuard: true,
    warmHint: '아주 작은 먼지도 차곡차곡 모이면 크고 높은 산이 된다는 뜻이에요.',
    praiseText: '딱 맞히셨어요. 매일 쌓이는 작은 정성이 큰 보람이 된답니다.',
    lifeWisdomNote: '조금씩 아끼고 부지런히 모은 정성이 결국 크고 든든한 결실로 이어져요.',
    voicePackKey: 'praise_06',
  },
  {
    id: 'empathy-proverb-05',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '백지장도 맞들면 낫다',
    blankPrompt: '백지장도 (   ) 낫다',
    blankAnswer: '맞들면',
    choices: [
      {id: 'matdeulmyeon', label: '맞들면'},
      {id: 'jeobeumyeon', label: '접으면'},
      {id: 'dallyeomyeon', label: '달리면'},
    ],
    correctChoiceId: 'matdeulmyeon',
    noRedXGuard: true,
    warmHint: '가벼운 종이 한 장이라도 두 사람이 마주 잡고 함께 들면 더 수월해요.',
    praiseText: '멋지게 맞히셨어요. 역시 함께 나누면 무엇이든 가벼워져요.',
    lifeWisdomNote: '쉬운 일이라도 가족과 이웃이 손을 보태면 마음까지 훨씬 든든해져요.',
    voicePackKey: 'praise_02',
  },
  {
    id: 'empathy-proverb-06',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '금강산도 식후경',
    blankPrompt: '금강산도 (   )',
    blankAnswer: '식후경',
    choices: [
      {id: 'sikhugyeong', label: '식후경'},
      {id: 'chuseok', label: '추석날'},
      {id: 'bomsopung', label: '봄소풍'},
    ],
    correctChoiceId: 'sikhugyeong',
    noRedXGuard: true,
    warmHint: '아무리 멋진 경치도 든든하게 밥을 먹고 난 뒤에 구경해야 즐겁지요.',
    praiseText: '어머나, 척척 맞히셨어요. 오늘 식사도 꼭 맛있게 챙겨 드세요.',
    lifeWisdomNote: '건강하고 즐거운 하루의 첫 번째 비결은 언제나 따뜻한 밥 한 끼예요.',
    voicePackKey: 'praise_04',
  },
  {
    id: 'empathy-proverb-07',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '세 살 버릇 여든까지 간다',
    blankPrompt: '세 살 버릇 (   )까지 간다',
    blankAnswer: '여든',
    choices: [
      {id: 'yeodeun', label: '여든'},
      {id: 'yeoldu', label: '열두'},
      {id: 'seumul', label: '스물'},
    ],
    correctChoiceId: 'yeodeun',
    noRedXGuard: true,
    warmHint: '어릴 적 몸에 밴 좋은 습관은 평생 팔십 세가 넘도록 이어진다는 뜻이에요.',
    praiseText: '정말 잘 맞히셨어요. 좋은 습관은 평생의 든든한 보물이랍니다.',
    lifeWisdomNote: '매일 아침 물 한 잔 마시고 웃는 습관이 오래오래 건강을 지켜 주어요.',
    voicePackKey: 'praise_05',
  },
  {
    id: 'empathy-proverb-08',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '등잔 밑이 어둡다',
    blankPrompt: '등잔 밑이 (   )',
    blankAnswer: '어둡다',
    choices: [
      {id: 'eodupda', label: '어둡다'},
      {id: 'ttatteuthada', label: '따뜻하다'},
      {id: 'goyohada', label: '고요하다'},
    ],
    correctChoiceId: 'eodupda',
    noRedXGuard: true,
    warmHint: '불을 밝히는 등잔의 바로 아래쪽은 오히려 그림자가 져서 잘 안 보인답니다.',
    praiseText: '눈썰미가 대단하세요. 가까운 데서 찾던 안경 이야기가 절로 생각나네요.',
    lifeWisdomNote: '멀리서 찾던 소중한 것도 가만히 돌아보면 바로 곁에 있는 경우가 많아요.',
    voicePackKey: 'praise_02',
  },
  {
    id: 'empathy-proverb-09',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '웃는 얼굴에 침 못 뱉는다',
    blankPrompt: '웃는 얼굴에 (   ) 못 뱉는다',
    blankAnswer: '침',
    choices: [
      {id: 'chim', label: '침'},
      {id: 'han', label: '한숨'},
      {id: 'gichim', label: '기침'},
    ],
    correctChoiceId: 'chim',
    noRedXGuard: true,
    warmHint: '환하게 미소 짓는 사람에게는 누구도 야박하게 대할 수 없다는 말이에요.',
    praiseText: '환하게 맞히셨어요. 어머니의 미소가 온 가족의 가장 큰 복이에요.',
    lifeWisdomNote: '부드러운 웃음 한 번이면 묵은 서운함도 눈 녹듯 스르르 풀린답니다.',
    voicePackKey: 'praise_06',
  },
  {
    id: 'empathy-proverb-10',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '천 리 길도 한 걸음부터',
    blankPrompt: '천 리 길도 한 (   )부터',
    blankAnswer: '걸음',
    choices: [
      {id: 'georeum', label: '걸음'},
      {id: 'baram', label: '바람'},
      {id: 'norae', label: '노래'},
    ],
    correctChoiceId: 'georeum',
    noRedXGuard: true,
    warmHint: '아무리 먼 길도 첫 발을 천천히 내딛는 데서 시작된다는 뜻이에요.',
    praiseText: '차분하게 딱 맞히셨어요. 서두르지 않고 한 걸음씩 가면 충분해요.',
    lifeWisdomNote: '조급해하지 않고 오늘 할 수 있는 작은 한 걸음을 내딛는 것이 가장 아름다워요.',
    voicePackKey: 'praise_03',
  },
  {
    id: 'empathy-proverb-11',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '콩 심은 데 콩 나고 팥 심은 데 팥 난다',
    blankPrompt: '콩 심은 데 콩 나고 팥 심은 데 (   ) 난다',
    blankAnswer: '팥',
    choices: [
      {id: 'pat', label: '팥'},
      {id: 'ssal', label: '쌀'},
      {id: 'bori', label: '보리'},
    ],
    correctChoiceId: 'pat',
    noRedXGuard: true,
    warmHint: '앞 구절처럼 정성껏 심은 씨앗이 그대로 열매를 맺는다는 자연의 이치예요.',
    praiseText: '정답이에요. 정성껏 가꾼 사랑은 언제나 고운 열매로 돌아온답니다.',
    lifeWisdomNote: '평생 가족을 위해 심어 오신 사랑과 정성이 오늘의 따뜻한 행복이 되었어요.',
    voicePackKey: 'praise_01',
  },
  {
    id: 'empathy-proverb-12',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '구슬이 서 말이라도 꿰어야 보배',
    blankPrompt: '구슬이 서 말이라도 (   ) 보배',
    blankAnswer: '꿰어야',
    choices: [
      {id: 'kkweeoya', label: '꿰어야'},
      {id: 'dakkaeya', label: '닦아야'},
      {id: 'gamsaya', label: '감싸야'},
    ],
    correctChoiceId: 'kkweeoya',
    noRedXGuard: true,
    warmHint: '예쁜 구슬을 실에 하나씩 이어 목걸이로 만들어야 빛이 난다는 뜻이에요.',
    praiseText: '정말 멋지게 맞히셨어요. 소중한 추억도 나눌수록 반짝이는 보배예요.',
    lifeWisdomNote: '마음속에 담아 둔 고마움도 가족에게 한마디로 전할 때 가장 빛이 나요.',
    voicePackKey: 'praise_04',
  },
  {
    id: 'empathy-proverb-13',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '비 온 뒤에 땅이 굳어진다',
    blankPrompt: '비 온 뒤에 (   )이 굳어진다',
    blankAnswer: '땅',
    choices: [
      {id: 'ttang', label: '땅'},
      {id: 'mul', label: '물'},
      {id: 'san', label: '산'},
    ],
    correctChoiceId: 'ttang',
    noRedXGuard: true,
    warmHint: '비가 한 차례 내리고 나면 우리가 딛고 서 있는 흙바닥이 더욱 단단해져요.',
    praiseText: '참 든든하게 맞히셨어요. 지나온 세월만큼 마음도 단단해지셨지요.',
    lifeWisdomNote: '어려운 고비를 함께 넘기고 나면 가족의 정이 한층 더 깊고 단단해져요.',
    voicePackKey: 'praise_05',
  },
  {
    id: 'empathy-proverb-14',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '호랑이도 제 말 하면 온다',
    blankPrompt: '호랑이도 제 말 하면 (   )',
    blankAnswer: '온다',
    choices: [
      {id: 'onda', label: '온다'},
      {id: 'janda', label: '잔다'},
      {id: 'utneunda', label: '웃는다'},
    ],
    correctChoiceId: 'onda',
    noRedXGuard: true,
    warmHint: '누군가 이야기를 막 꺼냈을 때 마침 반갑게 나타날 때 쓰는 정겨운 말이에요.',
    praiseText: '하하, 딱 맞히셨어요. 반가운 가족 이야기도 하면 금세 연락이 오곤 하지요.',
    lifeWisdomNote: '보고 싶은 사람 이야기를 나누다 보면 신기하게도 반가운 소식이 찾아와요.',
    voicePackKey: 'praise_02',
  },
  {
    id: 'empathy-proverb-15',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '돌다리도 두들겨 보고 건너라',
    blankPrompt: '돌다리도 (   ) 보고 건너라',
    blankAnswer: '두들겨',
    choices: [
      {id: 'dudeulgyeo', label: '두들겨'},
      {id: 'barabogo', label: '바라보'},
      {id: 'noraehae', label: '노래해'},
    ],
    correctChoiceId: 'dudeulgyeo',
    noRedXGuard: true,
    warmHint: '튼튼해 보이는 돌다리도 지팡이로 톡톡 확인하고 건너라는 세심한 지혜예요.',
    praiseText: '지혜롭게 맞히셨어요. 천천히 살펴 가며 걷는 여유가 제일 안전하지요.',
    lifeWisdomNote: '익숙한 길이라도 한 번 더 살펴보고 천천히 발걸음을 옮기면 늘 평안해요.',
    voicePackKey: 'praise_03',
  },
  {
    id: 'empathy-proverb-16',
    category: 'warm_proverb',
    categoryLabel: '따뜻한 우리 속담',
    copyrightStatus: 'public_domain',
    fullProverb: '집안이 화목하면 모든 일이 잘된다',
    blankPrompt: '집안이 (   )하면 모든 일이 잘된다',
    blankAnswer: '화목',
    choices: [
      {id: 'hwamok', label: '화목'},
      {id: 'bappeu', label: '바쁘'},
      {id: 'goyoha', label: '고요'},
    ],
    correctChoiceId: 'hwamok',
    noRedXGuard: true,
    warmHint: '가화만사성의 뜻 그대로, 가족이 서로 아끼고 사이좋게 지내는 모습을 떠올려 보세요.',
    praiseText: '정말 아름답게 맞히셨어요. 가화만사성, 오늘도 온 집안에 평안이 가득하길 바라요.',
    lifeWisdomNote: '가족이 서로 안부를 묻고 다정히 웃는 하루가 세상에서 가장 큰 복이에요.',
    voicePackKey: 'praise_06',
  },
] as const;

export const FOLK_MINYO_16: readonly FolkMinyoItem[] = [
  {
    id: 'empathy-minyo-01',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '아리랑',
    regionLabel: '전통 경기 민요',
    lyricPrompt: '아리랑 아리랑 아라리요, 아리랑 (   ) 넘어간다',
    nextLyricAnswer: '고개로',
    choices: [
      {id: 'gogae', label: '고개로'},
      {id: 'bada', label: '바다로'},
      {id: 'haneul', label: '하늘로'},
    ],
    correctChoiceId: 'gogae',
    noRedXGuard: true,
    warmHint: '거의 다 왔어요. 산등성이 넘던 정겨운 길 이름이 들어간답니다.',
    praiseText: '어머나, 딱 맞히셨어요. 흥겨운 아리랑 가락이 절로 흥얼거려지네요.',
    memoryOneLiner: '명절이나 잔칫날 온 식구가 손뼉 치며 함께 부르던 우리 마음의 노래예요.',
    voicePackKey: 'praise_01',
  },
  {
    id: 'empathy-minyo-02',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '도라지타령',
    regionLabel: '전통 경기 민요',
    lyricPrompt: '도라지 도라지 백도라지, 심심산천에 (   ) 도라지',
    nextLyricAnswer: '백',
    choices: [
      {id: 'baek', label: '백'},
      {id: 'ggot', label: '꽃'},
      {id: 'dal', label: '달'},
    ],
    correctChoiceId: 'baek',
    noRedXGuard: true,
    warmHint: '하얗고 뽀얀 도라지를 부르는 한 글자예요. 앞 구절에도 힌트가 숨어 있어요.',
    praiseText: '멋지게 맞히셨어요. 향긋한 백도라지 나물 냄새가 솔솔 나는 듯해요.',
    memoryOneLiner: '봄날 바구니 옆에 끼고 산나물 캐던 정겨운 풍경이 눈앞에 그려져요.',
    voicePackKey: 'praise_04',
  },
  {
    id: 'empathy-minyo-03',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '강강술래',
    regionLabel: '전통 전라 민요',
    lyricPrompt: '달 떠온다 달 떠온다, 동해 동천에 (   ) 떠온다',
    nextLyricAnswer: '달',
    choices: [
      {id: 'dal', label: '달'},
      {id: 'bae', label: '배'},
      {id: 'sae', label: '새'},
    ],
    correctChoiceId: 'dal',
    noRedXGuard: true,
    warmHint: '한가위 밤하늘을 환하게 비추며 둥글게 떠오르는 그것을 떠올려 보세요.',
    praiseText: '참 환하게 맞히셨어요. 보름달 아래 손잡고 돌던 한가위가 떠오르네요.',
    memoryOneLiner: '보름달이 환한 추석 밤이면 마당에서 손을 맞잡고 빙글빙글 돌며 웃었지요.',
    voicePackKey: 'praise_01',
  },
  {
    id: 'empathy-minyo-04',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '밀양 아리랑',
    regionLabel: '전통 경남 민요',
    lyricPrompt: '날 좀 보소 날 좀 보소 날 좀 보소, 동지섣달 꽃 본 듯이 (   ) 보소',
    nextLyricAnswer: '날 좀',
    choices: [
      {id: 'naljom', label: '날 좀'},
      {id: 'sanjeom', label: '산 좀'},
      {id: 'daljom', label: '달 좀'},
    ],
    correctChoiceId: 'naljom',
    noRedXGuard: true,
    warmHint: '앞 구절에서 경쾌하게 세 번이나 외치던 바로 그 두 글자가 다시 나와요.',
    praiseText: '흥겹게 딱 맞히셨어요. 밀양 아리랑 장단에 어깨가 절로 들썩이네요.',
    memoryOneLiner: '겨울 추위 속에서도 반가운 꽃을 보듯 환하게 반겨 주던 이웃의 정이 담겨 있어요.',
    voicePackKey: 'praise_04',
  },
  {
    id: 'empathy-minyo-05',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '진도 아리랑',
    regionLabel: '전통 전남 민요',
    lyricPrompt: '아리아리랑 쓰리쓰리랑 아라리가 났네, 아리랑 응응응 (   ) 났네',
    nextLyricAnswer: '아라리가',
    choices: [
      {id: 'arariga', label: '아라리가'},
      {id: 'bomsae', label: '봄바람이'},
      {id: 'kkotbi', label: '꽃비가'},
    ],
    correctChoiceId: 'arariga',
    noRedXGuard: true,
    warmHint: '앞 구절 끝부분에서 흥겹게 부르던 네 글자를 한 번 더 이어 부르면 된답니다.',
    praiseText: '구성지게 잘 맞히셨어요. 진도 아리랑의 구수한 가락이 귀에 맴도네요.',
    memoryOneLiner: '장구 장단에 맞춰 흥을 돋우면 고단함도 싹 가시던 정겨운 남도 가락이에요.',
    voicePackKey: 'praise_01',
  },
  {
    id: 'empathy-minyo-06',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '정선 아리랑',
    regionLabel: '전통 강원 민요',
    lyricPrompt: '눈이 올라나 비가 올라나 억수장마 질라나, 만수산 검은 구름이 막 (   )',
    nextLyricAnswer: '모여든다',
    choices: [
      {id: 'moyeodeunda', label: '모여든다'},
      {id: 'jameuljanda', label: '잠을 잔다'},
      {id: 'heutteojinda', label: '흩어진다'},
    ],
    correctChoiceId: 'moyeodeunda',
    noRedXGuard: true,
    warmHint: '비나 눈이 오기 전에 하늘 위로 구름이 뭉게뭉게 한데 모이는 모습을 떠올려 보세요.',
    praiseText: '정말 멋지게 맞히셨어요. 깊은 산골의 정취가 느껴지는 가락이에요.',
    memoryOneLiner: '비 오는 날 처마 밑에서 구수한 부침개 부치며 듣던 옛날 가락이 생각나요.',
    voicePackKey: 'praise_04',
  },
  {
    id: 'empathy-minyo-07',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '쾌지나 칭칭나네',
    regionLabel: '전통 경상 민요',
    lyricPrompt: '하늘에는 별도 총총, 쾌지나 칭칭 (   )',
    nextLyricAnswer: '나네',
    choices: [
      {id: 'nane', label: '나네'},
      {id: 'gane', label: '가네'},
      {id: 'one', label: '오네'},
    ],
    correctChoiceId: 'nane',
    noRedXGuard: true,
    warmHint: '노래 제목 끝부분을 신나게 이어 부르면 바로 나오는 두 글자예요.',
    praiseText: '신나게 맞히셨어요. 다 함께 목청껏 후렴을 받던 잔칫날이 떠오르네요.',
    memoryOneLiner: '마을 잔치가 열리면 남녀노소 누구나 한목소리로 받으며 흥을 나누던 노래예요.',
    voicePackKey: 'praise_06',
  },
  {
    id: 'empathy-minyo-08',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '옹헤야',
    regionLabel: '전통 경상 민요',
    lyricPrompt: '어절씨구 잘도 논다, 옹헤야 보리타작 (   )',
    nextLyricAnswer: '옹헤야',
    choices: [
      {id: 'ongheya', label: '옹헤야'},
      {id: 'johaeya', label: '좋아야'},
      {id: 'gajaya', label: '가자야'},
    ],
    correctChoiceId: 'ongheya',
    noRedXGuard: true,
    warmHint: '도리깨질하며 힘차게 주고받던 이 노래의 제목이 그대로 들어가요.',
    praiseText: '기운차게 맞히셨어요. 힘을 모아 일하던 들녘의 흥겨움이 전해지네요.',
    memoryOneLiner: '여름 초입 햇보리를 털며 땀 흘린 뒤 마시던 시원한 미숫가루 맛이 떠올라요.',
    voicePackKey: 'praise_05',
  },
  {
    id: 'empathy-minyo-09',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '늴리리야',
    regionLabel: '전통 경기 민요',
    lyricPrompt: '늴리리야 늴리리야 니나노, 난실로 내가 (   )',
    nextLyricAnswer: '돌아간다',
    choices: [
      {id: 'doraganda', label: '돌아간다'},
      {id: 'naraganda', label: '날아간다'},
      {id: 'georeoganda', label: '걸어간다'},
    ],
    correctChoiceId: 'doraganda',
    noRedXGuard: true,
    warmHint: '흥겹게 춤추며 빙그르르 다시 제자리로 돌아오는 모습을 떠올려 보세요.',
    praiseText: '경쾌하게 잘 맞히셨어요. 듣기만 해도 마음이 가벼워지는 가락이에요.',
    memoryOneLiner: '명절날 마당에서 흥이 오르면 절로 어깨춤을 추며 부르던 정겨운 노래예요.',
    voicePackKey: 'praise_01',
  },
  {
    id: 'empathy-minyo-10',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '풍년가',
    regionLabel: '전통 경기 민요',
    lyricPrompt: '풍년이 왔네 풍년이 왔네, 금수강산에 (   ) 왔네',
    nextLyricAnswer: '풍년이',
    choices: [
      {id: 'pungnyeoni', label: '풍년이'},
      {id: 'gaeurbi', label: '가을비'},
      {id: 'nuni', label: '첫눈이'},
    ],
    correctChoiceId: 'pungnyeoni',
    noRedXGuard: true,
    warmHint: '황금 들녘에 곡식이 가득 영근 기쁜 소식을 노래 앞부분처럼 다시 불러 보세요.',
    praiseText: '넉넉하고 기분 좋게 맞히셨어요. 올 한 해도 복이 가득 들어오시길 바라요.',
    memoryOneLiner: '누렇게 익은 벼 이삭을 바라보며 온 마을이 감사와 기쁨을 나누던 노래예요.',
    voicePackKey: 'praise_05',
  },
  {
    id: 'empathy-minyo-11',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '군밤타령',
    regionLabel: '전통 경기 민요',
    lyricPrompt: '바람이 분다 바람이 불어, 연평 바다에 어얼싸 (   ) 분다',
    nextLyricAnswer: '돈 바람',
    choices: [
      {id: 'donbaram', label: '돈 바람'},
      {id: 'nunbaram', label: '눈 바람'},
      {id: 'sanbaram', label: '산 바람'},
    ],
    correctChoiceId: 'donbaram',
    noRedXGuard: true,
    warmHint: '만선이 되어 넉넉하고 복이 들어오는 신나는 바람을 떠올려 보세요.',
    praiseText: '얼싸 좋네요, 딱 맞히셨어요. 겨울밤 모락모락 김 나는 군밤이 생각나요.',
    memoryOneLiner: '찬바람 부는 겨울 저녁에 따끈한 군밤 봉지를 품에 안고 걷던 시절이 그리워져요.',
    voicePackKey: 'praise_06',
  },
  {
    id: 'empathy-minyo-12',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '뱃노래',
    regionLabel: '전통 경기 민요',
    lyricPrompt: '어기야 디여차 어야디야, 어기여차 (   ) 가잔다',
    nextLyricAnswer: '뱃놀이',
    choices: [
      {id: 'baetnori', label: '뱃놀이'},
      {id: 'sannori', label: '산놀이'},
      {id: 'dalnori', label: '달놀이'},
    ],
    correctChoiceId: 'baetnori',
    noRedXGuard: true,
    warmHint: '노를 저으며 시원한 강물 위로 배를 띄워 나가는 놀이를 떠올려 보세요.',
    praiseText: '시원하게 맞히셨어요. 강바람 맞으며 흥얼거리던 가락이 절로 살아나네요.',
    memoryOneLiner: '여럿이 노를 맞춰 젓듯 마음을 합해 부르면 힘이 솟던 시원한 우리 민요예요.',
    voicePackKey: 'praise_04',
  },
  {
    id: 'empathy-minyo-13',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '몽금포타령',
    regionLabel: '전통 황해 민요',
    lyricPrompt: '장산곶 마루에 북소리 나더니, 오늘도 님 만나러 (   ) 가잔다',
    nextLyricAnswer: '뱃놀이',
    choices: [
      {id: 'baetnori', label: '뱃놀이'},
      {id: 'janggu', label: '장구치러'},
      {id: 'nureun', label: '꽃구경'},
    ],
    correctChoiceId: 'baetnori',
    noRedXGuard: true,
    warmHint: '바닷가 포구에서 돛을 올리고 물결 따라 신나게 떠나는 놀이예요.',
    praiseText: '참 잘 맞히셨어요. 탁 트인 바닷바람처럼 마음까지 시원해지네요.',
    memoryOneLiner: '어릴 적 라디오에서 흘러나오면 온 식구가 따라 부르던 정겨운 바닷가 타령이에요.',
    voicePackKey: 'praise_01',
  },
  {
    id: 'empathy-minyo-14',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '태평가',
    regionLabel: '전통 경기 민요',
    lyricPrompt: '짜증을 내어서 무엇하나, 성화를 받치어 (   )',
    nextLyricAnswer: '무엇하나',
    choices: [
      {id: 'mueothana', label: '무엇하나'},
      {id: 'eodigana', label: '어디가나'},
      {id: 'nugubona', label: '누구보나'},
    ],
    correctChoiceId: 'mueothana',
    noRedXGuard: true,
    warmHint: '앞 구절 끝의 네 글자와 똑같이 이어지며 속 시원하게 털어 내는 가사예요.',
    praiseText: '속 시원하게 맞히셨어요. 근심은 훌훌 털고 편안히 웃는 하루 되세요.',
    memoryOneLiner: '답답한 일이 있어도 이 한 소절 부르고 나면 마음이 한결 너그러워졌지요.',
    voicePackKey: 'praise_06',
  },
  {
    id: 'empathy-minyo-15',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '새야 새야 파랑새야',
    regionLabel: '전통 전래 민요',
    lyricPrompt: '새야 새야 파랑새야, 녹두밭에 (   ) 마라',
    nextLyricAnswer: '앉지',
    choices: [
      {id: 'anjji', label: '앉지'},
      {id: 'nalji', label: '날지'},
      {id: 'ulji', label: '울지'},
    ],
    correctChoiceId: 'anjji',
    noRedXGuard: true,
    warmHint: '파랑새가 녹두꽃 위에 내려앉으면 꽃이 떨어질까 걱정하는 다정한 구절이에요.',
    praiseText: '기억력이 정말 대단하세요. 어릴 적 부르던 옛 노래가 고스란히 살아 있네요.',
    memoryOneLiner: '할머니 무릎에 누워 자장가처럼 듣던 아련하고 고운 옛날 전래 노래예요.',
    voicePackKey: 'praise_04',
  },
  {
    id: 'empathy-minyo-16',
    category: 'folk_minyo',
    categoryLabel: '정겨운 민요·옛노래',
    copyrightStatus: 'public_domain',
    songTitle: '달아 달아 밝은 달아',
    regionLabel: '전통 전래 동요',
    lyricPrompt: '달아 달아 밝은 달아, 이태백이 놀던 (   )',
    nextLyricAnswer: '달아',
    choices: [
      {id: 'dara', label: '달아'},
      {id: 'byeora', label: '별아'},
      {id: 'gureuma', label: '구름아'},
    ],
    correctChoiceId: 'dara',
    noRedXGuard: true,
    warmHint: '밤하늘에 둥실 뜬 환한 보름달을 다정하게 다시 한 번 불러 보세요.',
    praiseText: '고운 추억처럼 딱 맞히셨어요. 오늘 밤에도 환한 달빛처럼 평안하시길 바라요.',
    memoryOneLiner: '마당 평상에 누워 밤하늘을 바라보며 손가락으로 달을 가리키던 밤이 생각나요.',
    voicePackKey: 'praise_06',
  },
] as const;

export const NOSTALGIC_OBJECTS_16: readonly NostalgicObjectItem[] = [
  {
    id: 'empathy-retro-01',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '호롱불',
    eraLabel: '1950~70년대',
    warmDescription: '전기가 귀하던 시절, 작은 병 심지에 기름을 적셔 방 안을 은은하게 밝히던 등불이에요.',
    sensoryCue: '은은한 불빛 아래 흔들리던 그림자와 따뜻한 밤공기가 떠올라요.',
    readingScript: '호롱불. 밤이면 호롱불 아래 온 가족이 둘러앉아 도란도란 이야기를 나누었지요.',
    familyMemoryQuestion: '어릴 적 호롱불 아래서 밤을 까먹거나 책을 읽던 밤이 기억나세요?',
    voicePackKey: 'retro_01',
  },
  {
    id: 'empathy-retro-02',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '연탄집게',
    eraLabel: '1960~80년대',
    warmDescription: '겨울마다 아궁이나 난로에 구멍 뚫린 연탄을 꺼지지 않게 갈아 넣던 든든한 쇠집게예요.',
    sensoryCue: '구멍을 딱 맞춰 올려놓을 때 피어오르던 온기와 빨간 불씨가 생생해요.',
    readingScript: '연탄집게. 겨울 새벽이면 연탄집게로 불씨 안 꺼지게 구멍을 맞춰 갈았지요.',
    familyMemoryQuestion: '추운 겨울밤 연탄을 갈아 넣으며 가족의 아랫목을 지키던 기억이 있으신가요?',
    voicePackKey: 'retro_02',
  },
  {
    id: 'empathy-retro-03',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '양은도시락',
    eraLabel: '1960~80년대',
    warmDescription: '겨울 교실 난로 위에 층층이 올려 따뜻하게 데워 먹던 노란빛 도시락 통이에요.',
    sensoryCue: '점심 종이 울리고 뚜껑을 열면 퍼지던 김치볶음과 달걀프라이 냄새가 정겨워요.',
    readingScript: '양은도시락. 교실 난로 위에서 따뜻하게 데워진 도시락을 친구와 나누어 먹었지요.',
    familyMemoryQuestion: '학창 시절이나 자녀 도시락을 쌀 때 가장 인기 있던 반찬은 무엇이었나요?',
    voicePackKey: 'retro_03',
  },
  {
    id: 'empathy-retro-04',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '뻥튀기 기계',
    eraLabel: '1960~90년대',
    warmDescription: '장날 골목 어귀에서 쌀과 옥수수를 넣고 빙글빙글 돌리다 뻥 하고 튀겨 주던 간식 기계예요.',
    sensoryCue: '뻥이요 외침에 두 귀를 막고 기다리다 맡던 구수한 강냉이 냄새가 가득해요.',
    readingScript: '뻥튀기. 뻥이요 소리가 울리면 고소한 냄새에 온 동네 아이들이 달려갔지요.',
    familyMemoryQuestion: '장날 뻥튀기 한 봉지를 사 들고 집으로 걸어오시던 기억이 나시나요?',
    voicePackKey: 'retro_04',
  },
  {
    id: 'empathy-retro-05',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '흰 고무신',
    eraLabel: '1950~70년대',
    warmDescription: '명절이나 소풍날 비눗물로 새하얗게 씻어 햇볕에 말려 신던 정겨운 옛날 신발이에요.',
    sensoryCue: '소풍 전날 밤 머리맡에 가지런히 놓아 두던 설레는 마음이 전해져요.',
    readingScript: '흰 고무신. 소풍 전날 밤이면 흙 묻을까 봐 신주단지처럼 곱게 모셔 두었지요.',
    familyMemoryQuestion: '새 고무신을 처음 신고 나가셨던 명절이나 소풍날이 떠오르세요?',
    voicePackKey: 'retro_05',
  },
  {
    id: 'empathy-retro-06',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '장독대',
    eraLabel: '1950~80년대',
    warmDescription: '볕 잘 드는 마당 한쪽에 된장, 고추장, 간장 항아리를 정갈하게 모아 둔 자리예요.',
    sensoryCue: '해가 쨍쨍한 아침마다 행주로 반질반질 닦아 놓은 항아리 윤기가 눈부셔요.',
    readingScript: '장독대. 볕 좋은 날이면 장독대 뚜껑을 열어 햇볕과 바람을 쬐어 주었지요.',
    familyMemoryQuestion: '집집마다 달랐던 어릴 적 장맛이나 장 담그던 날 풍경이 기억나세요?',
    voicePackKey: 'retro_06',
  },
  {
    id: 'empathy-retro-07',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '아궁이',
    eraLabel: '1950~70년대',
    warmDescription: '가마솥에 구수한 밥을 짓고 온돌방을 뜨끈하게 데우기 위해 불을 지피던 부엌 자리예요.',
    sensoryCue: '타닥타닥 장작 타는 소리와 불씨에 구워 먹던 군고구마 향기가 포근해요.',
    readingScript: '아궁이. 겨울밤 아궁이 불씨에 구워 먹던 군고구마 맛이 아직도 생생하지요.',
    familyMemoryQuestion: '아궁이 불을 쬐며 군밤이나 고구마를 구워 드셨던 겨울밤이 떠오르세요?',
    voicePackKey: 'vocab_27',
  },
  {
    id: 'empathy-retro-08',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '전축',
    eraLabel: '1960~80년대',
    warmDescription: '까맣고 동그란 음반 위에 바늘을 살포시 올려 노래를 듣던 정겨운 옛날 축음기예요.',
    sensoryCue: '바늘이 닿을 때 들리던 사각사각 소리와 따스한 옛 노래 가락이 마음을 울려요.',
    readingScript: '전축. 일요일 오후 전축에서 흘러나오던 노래에 온 집안이 흥겨웠지요.',
    familyMemoryQuestion: '전축이나 라디오에서 흘러나올 때마다 따라 부르시던 애창곡이 있으신가요?',
    voicePackKey: 'vocab_28',
  },
  {
    id: 'empathy-retro-09',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '달고나 국자',
    eraLabel: '1960~90년대',
    warmDescription: '연탄불 위 작은 국자에 설탕과 소다를 녹여 별 모양을 찍어 먹던 골목 간식 도구예요.',
    sensoryCue: '달콤하게 설탕 녹는 냄새와 별 테두리를 조심조심 떼어 내던 손끝이 생생해요.',
    readingScript: '뽑기 달고나. 바늘로 별 모양을 부러지지 않게 떼어 내면 하나 더 받곤 했지요.',
    familyMemoryQuestion: '학교 앞이나 골목길에서 가장 좋아하셨던 옛날 군것질은 무엇이었나요?',
    voicePackKey: 'vocab_29',
  },
  {
    id: 'empathy-retro-10',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '공기돌',
    eraLabel: '1960~90년대',
    warmDescription: '다섯 개의 동글동글한 돌이나 알을 마루에 펼쳐 놓고 손등으로 받아 놀던 옛놀이예요.',
    sensoryCue: '마루 위에서 달그락달그락 울리던 돌 소리와 친구들의 웃음소리가 들리는 듯해요.',
    readingScript: '공기놀이. 마루에 둘러앉아 꺾기까지 성공하면 동네에서 제일 신났지요.',
    familyMemoryQuestion: '해 질 녘까지 골목이나 마루에서 가장 자신 있게 하시던 놀이는 무엇이었나요?',
    voicePackKey: 'vocab_30',
  },
  {
    id: 'empathy-retro-11',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '미싱 발재봉틀',
    eraLabel: '1960~80년대',
    warmDescription: '발판을 박자 맞춰 밟으면 드르륵 바늘이 움직이며 식구들 옷을 지어 주던 정겨운 재봉틀이에요.',
    sensoryCue: '드르륵드르륵 리듬감 있는 소리와 새 천 냄새가 어머니의 손길을 떠올리게 해요.',
    readingScript: '미싱 발재봉틀. 발판을 리듬에 맞춰 밟으며 아이들 교복과 이불보를 곱게 박았지요.',
    familyMemoryQuestion: '집에 있던 미싱으로 옷을 수선하거나 고운 이불을 지으시던 기억이 있으신가요?',
    voicePackKey: null,
  },
  {
    id: 'empathy-retro-12',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '다듬이돌과 방망이',
    eraLabel: '1950~70년대',
    warmDescription: '풀 먹인 빨래를 곱게 펴기 위해 두 사람이 마주 앉아 장단을 맞춰 두드리던 반질반질한 돌이에요.',
    sensoryCue: '또닥또닥 가을밤에 울려 퍼지던 맑은 다듬이 소리가 자장가처럼 포근해요.',
    readingScript: '다듬이돌과 방망이. 선선한 가을밤이면 또닥또닥 정겨운 다듬이 소리가 골목에 울렸지요.',
    familyMemoryQuestion: '가을밤 다듬이 소리를 들으며 잠들거나 직접 방망이를 두드려 보신 기억이 나시나요?',
    voicePackKey: null,
  },
  {
    id: 'empathy-retro-13',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '돌절구와 절굿공이',
    eraLabel: '1950~80년대',
    warmDescription: '마늘과 고춧가루, 인절미 떡을 정성껏 찧던 묵직하고 든든한 부엌 살림이에요.',
    sensoryCue: '쿵덕쿵덕 찧을 때마다 퍼지던 알싸한 마늘 향과 고소한 깨 냄새가 생생해요.',
    readingScript: '돌절구와 절굿공이. 명절이나 김장철이면 마당에서 쿵덕쿵덕 양념을 찧었지요.',
    familyMemoryQuestion: '김장날이나 명절에 온 가족이 모여 양념을 준비하던 풍경이 떠오르세요?',
    voicePackKey: null,
  },
  {
    id: 'empathy-retro-14',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '석유 곤로',
    eraLabel: '1960~80년대',
    warmDescription: '파란 심지 불꽃을 돌려 조절하며 찌개와 주전자 물을 끓이던 정겨운 옛날 부엌 화로예요.',
    sensoryCue: '성냥을 그어 불을 붙일 때 나던 냄새와 보글보글 찌개 끓는 소리가 그리워요.',
    readingScript: '석유 곤로. 심지를 알맞게 올려 보글보글 된장찌개를 끓이면 온 집안에 구수한 냄새가 퍼졌지요.',
    familyMemoryQuestion: '석유 곤로나 연탄불 위에 올려 끓여 드시던 제일 그리운 찌개는 무엇인가요?',
    voicePackKey: null,
  },
  {
    id: 'empathy-retro-15',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '놋그릇 밥상',
    eraLabel: '1950~80년대',
    warmDescription: '겨울에도 밥과 국이 쉽게 식지 않도록 온기를 오래 품어 주던 은은한 황금빛 그릇이에요.',
    sensoryCue: '기와 가루나 수세미로 반짝반짝 닦아 놓으면 거울처럼 환하게 빛나던 모습이 떠올라요.',
    readingScript: '놋그릇 밥상. 정성껏 닦아 놓은 놋그릇에 따뜻한 밥을 담아 올리면 명절 기분이 났지요.',
    familyMemoryQuestion: '명절 상차림에서 가장 정성 들여 닦고 챙기시던 그릇이나 음식이 기억나세요?',
    voicePackKey: null,
  },
  {
    id: 'empathy-retro-16',
    category: 'nostalgic_object',
    categoryLabel: '그 시절 옛날 물건',
    objectName: '나무 빨래판',
    eraLabel: '1950~80년대',
    warmDescription: '물결 모양 홈이 파인 튼튼한 나무판 위에서 비누 거품을 내어 빨래를 문지르던 살림 도구예요.',
    sensoryCue: '시원한 물소리와 함께 빨랫줄에 하얗게 널린 이불의 햇볕 냄새가 상쾌해요.',
    readingScript: '나무 빨래판. 햇볕 좋은 날 빨래판에 쓱쓱 문질러 넌 빨래에서 고소한 햇살 냄새가 났지요.',
    familyMemoryQuestion: '맑은 날 마당 빨랫줄에 빨래를 가득 널고 나면 어떤 기분이 드셨나요?',
    voicePackKey: null,
  },
] as const;

export const SENIOR_EMPATHY_DECK_64: readonly SeniorEmpathyItem[] = [
  ...MODERN_EMPATHY_WORDS_16,
  ...WARM_PROVERBS_16,
  ...FOLK_MINYO_16,
  ...NOSTALGIC_OBJECTS_16,
] as const;

const EMPATHY_BY_ID: ReadonlyMap<string, SeniorEmpathyItem> = new Map(
  SENIOR_EMPATHY_DECK_64.map(item => [item.id, item]),
);

export function getEmpathyItemById(id: string | null | undefined): SeniorEmpathyItem | undefined {
  if (typeof id !== 'string') {
    return undefined;
  }
  return EMPATHY_BY_ID.get(id.trim());
}

export function getEmpathyItemsByCategory<C extends SeniorEmpathyCategory>(
  category: C,
): readonly Extract<SeniorEmpathyItem, {readonly category: C}>[] {
  return SENIOR_EMPATHY_DECK_64.filter(
    (item): item is Extract<SeniorEmpathyItem, {readonly category: C}> =>
      item.category === category,
  );
}

export interface DailyEmpathySelection {
  readonly dateKey: string;
  readonly modernWord: ModernEmpathyWordItem;
  readonly proverb: WarmProverbItem;
  readonly folkMinyo: FolkMinyoItem;
  readonly nostalgicObject: NostalgicObjectItem;
}

/**
 * 날짜 기준으로 매일 4개 카테고리에서 1종씩 결정론적으로 골라 어르신께 편안한 오늘의 4장 구성을 제공한다.
 */
export function getDailyEmpathySelection(date: Date = new Date()): DailyEmpathySelection {
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();
  const startOfYear = new Date(year, 0, 1);
  const current = new Date(year, month, day);
  const dayOfYear = Math.floor((current.getTime() - startOfYear.getTime()) / 86_400_000);
  const safeIdx = ((dayOfYear % 16) + 16) % 16;
  const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    dateKey,
    modernWord: MODERN_EMPATHY_WORDS_16[safeIdx],
    proverb: WARM_PROVERBS_16[safeIdx],
    folkMinyo: FOLK_MINYO_16[safeIdx],
    nostalgicObject: NOSTALGIC_OBJECTS_16[safeIdx],
  };
}
