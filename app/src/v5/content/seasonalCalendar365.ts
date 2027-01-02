/**
 * 가화만사성 v5.0 365일 한지 일력 · 24절기(입춘~대한) · 12개월 계절 인사.
 * - 31일 기본 한지 일력 문구 + 24절기 + 12개월 계절 인사를 조합해 365일(윤년 366일 포함) 결정론적 조회를 제공한다.
 * - 모든 문구는 어르신 마음을 따뜻하게 어루만지는 1~2줄 쉬운 우리말로 작성한다.
 * - 어르신 결제·영어 기술용어·오답 질책 0건.
 */

export type CalendarSeason = 'spring' | 'summer' | 'autumn' | 'winter';

export type GreetingVoicePackKey =
  | 'greet_01'
  | 'greet_02'
  | 'greet_03'
  | 'greet_04'
  | 'greet_05'
  | 'greet_06';

export interface DailyHanjiMessage {
  readonly dayOfMonth: number;
  readonly themeLabel: string;
  readonly message: string;
}

export interface SolarTermEntry {
  readonly id: string;
  readonly order: number;
  readonly name: string;
  readonly month: number;
  readonly typicalDay: number;
  readonly season: CalendarSeason;
  readonly shortMeaning: string;
  readonly hanjiBlessing: string;
  readonly seasonalTip: string;
}

export interface MonthlySeasonalGreeting {
  readonly month: number;
  readonly monthTitle: string;
  readonly season: CalendarSeason;
  readonly seasonLabel: string;
  readonly greeting: string;
  readonly morningVoicePackKey: 'greet_01' | 'greet_02' | 'greet_03' | 'greet_04';
}

export interface HanjiCalendarEntry365 {
  readonly dateKey: string;
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly dayOfYear: number;
  readonly weekdayLabel: string;
  readonly season: CalendarSeason;
  readonly seasonLabel: string;
  readonly monthGreeting: MonthlySeasonalGreeting;
  readonly dailyMessage: DailyHanjiMessage;
  /** 오늘이 24절기 당일이면 해당 절기 정보, 아니면 null */
  readonly solarTerm: SolarTermEntry | null;
  /** 오늘 날짜가 속한 현재 절기(365일 항상 제공) */
  readonly currentSolarTerm: SolarTermEntry;
  /** 한지 일력 중앙에 크게 보여 줄 1~2줄 따뜻한 대표 문구 */
  readonly primaryHanjiCopy: string;
  /** 시간대·계절에 맞춘 보이스팩 인사 키 (greet_01..06) */
  readonly greetingVoicePackKey: GreetingVoicePackKey;
  /** 0.88x 어르신 맞춤 낭독 문장 */
  readonly spokenScript: string;
}

const WEEKDAYS_KO = [
  '일요일',
  '월요일',
  '화요일',
  '수요일',
  '목요일',
  '금요일',
  '토요일',
] as const;

export const DAILY_HANJI_MESSAGES_31: readonly DailyHanjiMessage[] = [
  {
    dayOfMonth: 1,
    themeLabel: '새로운 첫날',
    message: '달력의 첫 장처럼 오늘 하루도 맑고 환한 복이 가득 들어오길 바라요.',
  },
  {
    dayOfMonth: 2,
    themeLabel: '따뜻한 물 한 잔',
    message: '아침에 미지근한 물 한 잔 천천히 드시면 속이 한결 편안해져요.',
  },
  {
    dayOfMonth: 3,
    themeLabel: '미소의 힘',
    message: '거울 보며 살며시 한 번 웃어 보세요. 그 미소가 온 집안의 복이에요.',
  },
  {
    dayOfMonth: 4,
    themeLabel: '어깨 기지개',
    message: '두 팔을 하늘로 천천히 쭉 펴며 기지개 한 번 켜고 상쾌하게 시작해요.',
  },
  {
    dayOfMonth: 5,
    themeLabel: '햇살 산책',
    message: '따스한 햇살이 드는 창가에서 깊게 숨을 들이마셔 보세요. 기분이 환해져요.',
  },
  {
    dayOfMonth: 6,
    themeLabel: '고마운 하루',
    message: '오늘도 건강하게 눈을 뜨고 새 아침을 맞이한 것만으로도 참 감사한 날이에요.',
  },
  {
    dayOfMonth: 7,
    themeLabel: '정겨운 안부',
    message: '문득 생각나는 가족에게 짧은 목소리 한마디 전해 보시면 마음까지 따뜻해져요.',
  },
  {
    dayOfMonth: 8,
    themeLabel: '든든한 한 끼',
    message: '따뜻한 국에 정갈한 반찬으로 오늘 식사도 꼭꼭 씹어 맛있게 챙겨 드세요.',
  },
  {
    dayOfMonth: 9,
    themeLabel: '여유로운 걸음',
    message: '서두르지 않아도 괜찮아요. 천천히 내 보폭에 맞춰 걷는 하루가 제일 좋아요.',
  },
  {
    dayOfMonth: 10,
    themeLabel: '포근한 쉼표',
    message: '조금 피곤하실 때는 잠깐 눈을 감고 편안하게 쉬어 가셔도 충분해요.',
  },
  {
    dayOfMonth: 11,
    themeLabel: '구수한 차 한 잔',
    message: '보리차나 둥굴레차 한 잔 우려내어 향기를 맡으며 여유를 즐겨 보세요.',
  },
  {
    dayOfMonth: 12,
    themeLabel: '다정한 추억',
    message: '옛날 좋았던 기억 하나를 떠올려 보세요. 입가에 절로 미소가 번진답니다.',
  },
  {
    dayOfMonth: 13,
    themeLabel: '손끝 체조',
    message: '양손을 잼잼 하듯 열 번만 쥐었다 펴셔도 손끝까지 혈액이 잘 돌아요.',
  },
  {
    dayOfMonth: 14,
    themeLabel: '맑은 바람',
    message: '잠깐 창문을 열어 새 공기를 맞이해 보세요. 방 안 기운이 상쾌해져요.',
  },
  {
    dayOfMonth: 15,
    themeLabel: '보름의 넉넉함',
    message: '둥근 보름달처럼 오늘 하루도 마음 넉넉하고 평안하게 보내시길 바라요.',
  },
  {
    dayOfMonth: 16,
    themeLabel: '나에게 칭찬',
    message: '지금까지 애써 살아오신 어르신 스스로에게 참 잘했다고 토닥여 주세요.',
  },
  {
    dayOfMonth: 17,
    themeLabel: '흥겨운 가락',
    message: '좋아하는 옛 노래 한 소절 가볍게 흥얼거리면 하루가 훨씬 즐거워져요.',
  },
  {
    dayOfMonth: 18,
    themeLabel: '발걸음 건강',
    message: '집 안이나 가까운 길을 열 분만 천천히 걸으셔도 다리가 한결 가벼워져요.',
  },
  {
    dayOfMonth: 19,
    themeLabel: '화목한 마음',
    message: '가족이 서로를 생각하는 마음은 멀리 떨어져 있어도 늘 가까이 닿아 있어요.',
  },
  {
    dayOfMonth: 20,
    themeLabel: '소소한 기쁨',
    message: '창밖 새소리나 고운 꽃 한 송이에서도 작은 행복을 만나는 하루예요.',
  },
  {
    dayOfMonth: 21,
    themeLabel: '따뜻한 체온',
    message: '일교차가 클 때는 얇은 겉옷을 꼭 챙겨 입으시고 목을 따뜻하게 감싸 주세요.',
  },
  {
    dayOfMonth: 22,
    themeLabel: '편안한 호흡',
    message: '코로 천천히 숨을 들이쉬고 입으로 길게 내쉬면 마음이 잔잔히 가라앉아요.',
  },
  {
    dayOfMonth: 23,
    themeLabel: '반가운 소식',
    message: '오늘은 왠지 모르게 반갑고 기분 좋은 소식이 찾아올 것 같은 날이에요.',
  },
  {
    dayOfMonth: 24,
    themeLabel: '정갈한 하루',
    message: '식탁 위를 가볍게 정돈하고 차 한 잔 놓아 두면 마음까지 단정해져요.',
  },
  {
    dayOfMonth: 25,
    themeLabel: '든든한 다리 힘',
    message: '의자를 잡고 발뒤꿈치를 천천히 들었다 내리면 다리 힘이 튼튼해져요.',
  },
  {
    dayOfMonth: 26,
    themeLabel: '고운 말 한마디',
    message: '고맙다, 잘 지내니 하는 다정한 말 한마디가 오늘을 가장 빛나게 해요.',
  },
  {
    dayOfMonth: 27,
    themeLabel: '저녁의 평안',
    message: '해 질 녘 노을처럼 오늘 하루도 따뜻하고 고요하게 물들어가길 바라요.',
  },
  {
    dayOfMonth: 28,
    themeLabel: '감사의 기록',
    message: '오늘 고마웠던 일 한 가지만 떠올려도 밤잠이 훨씬 포근해진답니다.',
  },
  {
    dayOfMonth: 29,
    themeLabel: '넉넉한 웃음',
    message: '한 번 크게 웃으면 온몸이 풀리고 마음속 근심도 스르르 녹아내려요.',
  },
  {
    dayOfMonth: 30,
    themeLabel: '한 달의 보람',
    message: '이번 달도 건강하게 잘 지내 오신 어르신이 온 가족의 가장 큰 자랑이에요.',
  },
  {
    dayOfMonth: 31,
    themeLabel: '아름다운 마무리',
    message: '한 달의 마지막 날도 편안히 마무리하시고, 내일은 더 기쁜 날이 열릴 거예요.',
  },
] as const;

export const TWENTY_FOUR_SOLAR_TERMS: readonly SolarTermEntry[] = [
  {
    id: 'term-01-ipchun',
    order: 1,
    name: '입춘',
    month: 2,
    typicalDay: 4,
    season: 'spring',
    shortMeaning: '봄의 문턱에 들어서는 날',
    hanjiBlessing: '입춘대길, 대문 너머로 따뜻한 봄기운과 큰 복이 깃드는 날이에요.',
    seasonalTip: '향긋한 봄나물로 입맛을 살짝 깨워 보세요.',
  },
  {
    id: 'term-02-usu',
    order: 2,
    name: '우수',
    month: 2,
    typicalDay: 19,
    season: 'spring',
    shortMeaning: '눈이 녹아 봄비가 되는 날',
    hanjiBlessing: '얼었던 강물도 스르르 풀리는 우수예요. 마음에도 포근한 봄볕이 스며들어요.',
    seasonalTip: '꽃샘추위가 있으니 따뜻한 겉옷을 곁에 두세요.',
  },
  {
    id: 'term-03-gyeongchip',
    order: 3,
    name: '경칩',
    month: 3,
    typicalDay: 6,
    season: 'spring',
    shortMeaning: '겨울잠 자던 개구리가 깨어나는 날',
    hanjiBlessing: '개구리도 기지개를 켜는 경칩이에요. 오늘 가벼운 산책으로 봄을 맞아 보세요.',
    seasonalTip: '달래나 냉이 넣은 된장국이 몸을 따뜻하게 해 줘요.',
  },
  {
    id: 'term-04-chunbun',
    order: 4,
    name: '춘분',
    month: 3,
    typicalDay: 21,
    season: 'spring',
    shortMeaning: '낮과 밤의 길이가 같아지는 날',
    hanjiBlessing: '낮과 밤이 나란히 균형을 이루는 춘분이에요. 어르신 마음도 고르게 평안하시길 바라요.',
    seasonalTip: '봄볕을 십 분쯤 쬐시면 밤잠이 한결 깊어져요.',
  },
  {
    id: 'term-05-cheongmyeong',
    order: 5,
    name: '청명',
    month: 4,
    typicalDay: 5,
    season: 'spring',
    shortMeaning: '하늘이 차차 맑고 밝아지는 날',
    hanjiBlessing: '하늘빛이 맑고 고운 청명이에요. 꽃길처럼 화사한 하루 보내세요.',
    seasonalTip: '바람이 불 수 있으니 목에 얇은 손수건을 두르시면 좋아요.',
  },
  {
    id: 'term-06-gogu',
    order: 6,
    name: '곡우',
    month: 4,
    typicalDay: 20,
    season: 'spring',
    shortMeaning: '곡식을 적시는 고마운 봄비가 내리는 날',
    hanjiBlessing: '새싹을 키우는 단비 같은 곡우예요. 집안에도 기분 좋은 소식이 자라나길 바라요.',
    seasonalTip: '따뜻한 햇차 한 잔으로 나른한 오후를 깨워 보세요.',
  },
  {
    id: 'term-07-ipha',
    order: 7,
    name: '입하',
    month: 5,
    typicalDay: 6,
    season: 'summer',
    shortMeaning: '초여름 푸르름이 시작되는 날',
    hanjiBlessing: '신록이 짙어지는 입하예요. 푸른 나뭇잎처럼 활기차고 건강한 하루 되세요.',
    seasonalTip: '낮에는 포근해지니 물 한 컵을 자주 챙겨 드세요.',
  },
  {
    id: 'term-08-soman',
    order: 8,
    name: '소만',
    month: 5,
    typicalDay: 21,
    season: 'summer',
    shortMeaning: '햇살이 가득 차고 만물이 자라는 날',
    hanjiBlessing: '따스한 햇살이 가득 차오르는 소만이에요. 웃음과 건강도 넉넉히 채워지길 바라요.',
    seasonalTip: '제철 상추와 오이 반찬이 입맛을 돋워 준답니다.',
  },
  {
    id: 'term-09-mangjong',
    order: 9,
    name: '망종',
    month: 6,
    typicalDay: 6,
    season: 'summer',
    shortMeaning: '보리를 베고 모를 심는 분주한 초여름',
    hanjiBlessing: '햇보리 향기가 퍼지는 망종이에요. 구수한 밥 한 그릇으로 든든히 하루를 여세요.',
    seasonalTip: '햇매실 차 한 잔이 속을 편안하게 달래 주어요.',
  },
  {
    id: 'term-10-haji',
    order: 10,
    name: '하지',
    month: 6,
    typicalDay: 21,
    season: 'summer',
    shortMeaning: '일 년 중 낮이 가장 긴 날',
    hanjiBlessing: '햇볕이 가장 오래 머무는 하지예요. 환한 낮 시간만큼 기쁨도 길게 이어지길 바라요.',
    seasonalTip: '포슬포슬한 햇감자 한 알이 딱 맛있는 절기예요.',
  },
  {
    id: 'term-11-soseo',
    order: 11,
    name: '소서',
    month: 7,
    typicalDay: 7,
    season: 'summer',
    shortMeaning: '본격적인 여름 더위가 시작되는 날',
    hanjiBlessing: '더위가 고개를 내미는 소서예요. 한낮에는 그늘에서 시원하게 쉬어 가세요.',
    seasonalTip: '시원한 보리차와 제철 과일로 수분을 넉넉히 채우세요.',
  },
  {
    id: 'term-12-daeseo',
    order: 12,
    name: '대서',
    month: 7,
    typicalDay: 23,
    season: 'summer',
    shortMeaning: '한여름 더위가 절정에 이르는 날',
    hanjiBlessing: '무더위가 한창인 대서예요. 무리하지 마시고 시원한 바람 쐬며 건강 챙기세요.',
    seasonalTip: '따뜻한 삼계탕이나 콩국수로 기운을 든든히 보태세요.',
  },
  {
    id: 'term-13-ipchu',
    order: 13,
    name: '입추',
    month: 8,
    typicalDay: 8,
    season: 'autumn',
    shortMeaning: '가을이 문 앞에 살짝 다가서는 날',
    hanjiBlessing: '이름만 들어도 반가운 입추예요. 아침저녁 바람 끝에 선선한 가을이 숨어 있어요.',
    seasonalTip: '낮 더위는 남아 있으니 시원한 물을 꾸준히 챙겨 드세요.',
  },
  {
    id: 'term-14-cheoseo',
    order: 14,
    name: '처서',
    month: 8,
    typicalDay: 23,
    season: 'autumn',
    shortMeaning: '더위가 물러나고 선선해지는 날',
    hanjiBlessing: '더위가 한풀 꺾이는 처서예요. 창문 너머 선선한 바람에 숨통이 트이는 날이에요.',
    seasonalTip: '아침 공기가 선선해지니 얇은 이불을 배에 덮고 주무세요.',
  },
  {
    id: 'term-15-baengno',
    order: 15,
    name: '백로',
    month: 9,
    typicalDay: 8,
    season: 'autumn',
    shortMeaning: '풀잎마다 맑은 흰 이슬이 맺히는 날',
    hanjiBlessing: '풀잎에 맑은 이슬이 맺히는 백로예요. 곱고 청명한 하루 보내시길 바라요.',
    seasonalTip: '달콤한 햇포도와 배가 기운을 돋워 주는 때예요.',
  },
  {
    id: 'term-16-chubun',
    order: 16,
    name: '추분',
    month: 9,
    typicalDay: 23,
    season: 'autumn',
    shortMeaning: '가을이 깊어지며 낮과 밤이 같아지는 날',
    hanjiBlessing: '높은 하늘이 눈부신 추분이에요. 들녘의 결실처럼 마음도 넉넉해지는 하루예요.',
    seasonalTip: '선선한 저녁 산책에 가벼운 겉옷을 꼭 챙겨 주세요.',
  },
  {
    id: 'term-17-hallo',
    order: 17,
    name: '한로',
    month: 10,
    typicalDay: 8,
    season: 'autumn',
    shortMeaning: '찬 이슬이 맺히고 단풍이 물드는 날',
    hanjiBlessing: '국화 향기가 은은한 한로예요. 곱게 물든 단풍처럼 아름다운 하루 되세요.',
    seasonalTip: '따뜻한 국화차나 대추차 한 잔이 참 잘 어울려요.',
  },
  {
    id: 'term-18-sanggang',
    order: 18,
    name: '상강',
    month: 10,
    typicalDay: 23,
    season: 'autumn',
    shortMeaning: '첫서리가 내리며 늦가을이 깊어지는 날',
    hanjiBlessing: '아침 서리가 반짝이는 상강이에요. 따뜻한 차 한 잔으로 손끝부터 녹여 보세요.',
    seasonalTip: '감기 들지 않게 목과 발을 포근하게 감싸 주세요.',
  },
  {
    id: 'term-19-ipdong',
    order: 19,
    name: '입동',
    month: 11,
    typicalDay: 7,
    season: 'winter',
    shortMeaning: '겨울의 문턱에 들어서는 날',
    hanjiBlessing: '겨울을 맞이하는 입동이에요. 포근한 옷차림으로 올겨울도 건강히 시작해 보아요.',
    seasonalTip: '따끈한 무국과 김장 채소가 속을 든든히 데워 줘요.',
  },
  {
    id: 'term-20-soseol',
    order: 20,
    name: '소설',
    month: 11,
    typicalDay: 22,
    season: 'winter',
    shortMeaning: '첫눈이 내리기 시작하는 날',
    hanjiBlessing: '첫눈 소식이 설레는 소설이에요. 방 안 온기처럼 마음도 포근하시길 바라요.',
    seasonalTip: '따뜻한 생강차 한 잔이 찬바람을 막아 준답니다.',
  },
  {
    id: 'term-21-daeseol',
    order: 21,
    name: '대설',
    month: 12,
    typicalDay: 7,
    season: 'winter',
    shortMeaning: '눈이 넉넉히 내리며 겨울이 깊어지는 날',
    hanjiBlessing: '하얀 눈이 세상을 포근히 감싸는 대설이에요. 길 미끄럽지 않게 조심히 걸으세요.',
    seasonalTip: '실내에서 가볍게 팔다리를 풀어 주면 몸이 훈훈해져요.',
  },
  {
    id: 'term-22-dongji',
    order: 22,
    name: '동지',
    month: 12,
    typicalDay: 22,
    season: 'winter',
    shortMeaning: '밤이 가장 길고 새 해가 다시 길어지는 날',
    hanjiBlessing: '따끈한 팥죽 한 그릇 나누는 동지예요. 나쁜 기운은 물러가고 복만 가득하시길 바라요.',
    seasonalTip: '새알심 동동 띄운 팥죽으로 마음까지 훈훈하게 채워 보세요.',
  },
  {
    id: 'term-23-sohan',
    order: 23,
    name: '소한',
    month: 1,
    typicalDay: 6,
    season: 'winter',
    shortMeaning: '한겨울 추위가 매서워지는 날',
    hanjiBlessing: '바람이 매서운 소한이에요. 오늘은 따뜻한 방 안에서 편안히 쉬셔도 좋아요.',
    seasonalTip: '미지근한 물과 따뜻한 국물로 체온을 지켜 주세요.',
  },
  {
    id: 'term-24-daehan',
    order: 24,
    name: '대한',
    month: 1,
    typicalDay: 20,
    season: 'winter',
    shortMeaning: '겨울의 마지막 큰 추위를 지나 봄을 기다리는 날',
    hanjiBlessing: '겨울의 끝자락 대한이에요. 이 추위만 넘기면 곧 반가운 입춘과 봄이 찾아와요.',
    seasonalTip: '따뜻한 유자차 한 잔으로 기분 좋은 온기를 나눠 보세요.',
  },
] as const;

export const MONTHLY_SEASONAL_GREETINGS_12: readonly MonthlySeasonalGreeting[] = [
  {
    month: 1,
    monthTitle: '1월 · 새해 한겨울',
    season: 'winter',
    seasonLabel: '겨울 한지 일력',
    greeting: '새해 복 많이 받으세요. 올 한 해도 건강하고 웃음 가득한 날만 이어지길 바라요.',
    morningVoicePackKey: 'greet_04',
  },
  {
    month: 2,
    monthTitle: '2월 · 봄을 기다리는 달',
    season: 'winter',
    seasonLabel: '겨울 한지 일력',
    greeting: '찬바람 끝자락에 봄 향기가 묻어나는 2월이에요. 따뜻하게 챙겨 입으시고 평안하세요.',
    morningVoicePackKey: 'greet_04',
  },
  {
    month: 3,
    monthTitle: '3월 · 꽃망울 여는 달',
    season: 'spring',
    seasonLabel: '봄날 한지 일력',
    greeting: '새싹과 꽃망울이 기지개를 켜는 3월이에요. 봄바람처럼 포근한 하루 보내세요.',
    morningVoicePackKey: 'greet_01',
  },
  {
    month: 4,
    monthTitle: '4월 · 꽃비 내리는 달',
    season: 'spring',
    seasonLabel: '봄날 한지 일력',
    greeting: '화사한 봄꽃이 반갑게 인사하는 4월이에요. 꽃처럼 환한 미소가 피어나는 하루 되세요.',
    morningVoicePackKey: 'greet_01',
  },
  {
    month: 5,
    monthTitle: '5월 · 가정의 달 푸른 봄',
    season: 'spring',
    seasonLabel: '봄날 한지 일력',
    greeting: '가족의 사랑이 더욱 빛나는 5월이에요. 어르신 계신 것만으로도 온 집안이 든든해요.',
    morningVoicePackKey: 'greet_01',
  },
  {
    month: 6,
    monthTitle: '6월 · 초여름 신록의 달',
    season: 'summer',
    seasonLabel: '여름 한지 일력',
    greeting: '초록 잎이 눈부시게 자라는 6월이에요. 시원한 물 한 잔과 함께 상쾌하게 시작해 보아요.',
    morningVoicePackKey: 'greet_02',
  },
  {
    month: 7,
    monthTitle: '7월 · 한여름 푸른 달',
    season: 'summer',
    seasonLabel: '여름 한지 일력',
    greeting: '매미 소리가 정겨운 7월이에요. 한낮 더위는 피하시고 시원하고 평안하게 보내세요.',
    morningVoicePackKey: 'greet_02',
  },
  {
    month: 8,
    monthTitle: '8월 · 늦여름 결실의 달',
    season: 'summer',
    seasonLabel: '여름 한지 일력',
    greeting: '햇살이 열매를 탐스럽게 익혀 가는 8월이에요. 든든한 식사로 기운을 꼭 챙기세요.',
    morningVoicePackKey: 'greet_02',
  },
  {
    month: 9,
    monthTitle: '9월 · 맑은 초가을의 달',
    season: 'autumn',
    seasonLabel: '가을 한지 일력',
    greeting: '하늘이 높고 바람이 선선해진 9월이에요. 맑은 가을 하늘처럼 평안한 하루 보내세요.',
    morningVoicePackKey: 'greet_03',
  },
  {
    month: 10,
    monthTitle: '10월 · 고운 단풍의 달',
    season: 'autumn',
    seasonLabel: '가을 한지 일력',
    greeting: '온 산하가 고운 빛깔로 물드는 10월이에요. 마음도 단풍처럼 따뜻하게 물드시길 바라요.',
    morningVoicePackKey: 'greet_03',
  },
  {
    month: 11,
    monthTitle: '11월 · 늦가을 온기의 달',
    season: 'autumn',
    seasonLabel: '가을 한지 일력',
    greeting: '따뜻한 차 한 잔이 더욱 반가워지는 11월이에요. 일교차 조심하시고 포근히 지내세요.',
    morningVoicePackKey: 'greet_03',
  },
  {
    month: 12,
    monthTitle: '12월 · 감사와 온기의 달',
    season: 'winter',
    seasonLabel: '겨울 한지 일력',
    greeting: '올 한 해도 참 수고 많으셨어요. 따뜻한 불빛 아래 가족과 포근한 12월 보내세요.',
    morningVoicePackKey: 'greet_04',
  },
] as const;

function toMonthDayOrdinal(month: number, day: number): number {
  return month * 100 + day;
}

const SOLAR_TERMS_BY_CALENDAR_ORDER: readonly SolarTermEntry[] = [
  ...TWENTY_FOUR_SOLAR_TERMS,
].sort(
  (a, b) => toMonthDayOrdinal(a.month, a.typicalDay) - toMonthDayOrdinal(b.month, b.typicalDay),
);

export function getSolarTermOnDate(month: number, day: number): SolarTermEntry | null {
  return (
    SOLAR_TERMS_BY_CALENDAR_ORDER.find(
      term => term.month === month && term.typicalDay === day,
    ) ?? null
  );
}

/**
 * 1월 1일~12월 31일 어느 날짜를 넣어도 현재 진행 중인 24절기를 결정론적으로 반환한다.
 * (1월 1~5일은 직전 절기인 동지, 1월 6일부터 소한으로 자연스럽게 이어진다.)
 */
export function getCurrentSolarTermForDate(month: number, day: number): SolarTermEntry {
  const target = toMonthDayOrdinal(month, day);
  let active = SOLAR_TERMS_BY_CALENDAR_ORDER[SOLAR_TERMS_BY_CALENDAR_ORDER.length - 1];
  for (const term of SOLAR_TERMS_BY_CALENDAR_ORDER) {
    if (toMonthDayOrdinal(term.month, term.typicalDay) <= target) {
      active = term;
    } else {
      break;
    }
  }
  return active;
}

export function getMonthlyGreeting(month: number): MonthlySeasonalGreeting {
  const safeMonth = Math.max(1, Math.min(12, Math.trunc(month)));
  return MONTHLY_SEASONAL_GREETINGS_12[safeMonth - 1];
}

export function getDailyHanjiMessage(dayOfMonth: number): DailyHanjiMessage {
  const safeDay = Math.max(1, Math.min(31, Math.trunc(dayOfMonth)));
  return DAILY_HANJI_MESSAGES_31[safeDay - 1];
}

function getGreetingVoicePackKeyForDate(
  date: Date,
  monthGreeting: MonthlySeasonalGreeting,
): GreetingVoicePackKey {
  const hour = date.getHours();
  if (hour >= 18) {
    return 'greet_06';
  }
  if (hour >= 12) {
    return 'greet_05';
  }
  return monthGreeting.morningVoicePackKey;
}

/**
 * 365일(윤년 366일 포함) 결정론적 한지 일력 조회 함수.
 * - 절기 당일: 해당 24절기 덕담 + 제철 건강 한마디를 대표 문구로 노출.
 * - 일반 날짜: 월별 계절 인사 + 31일 기본 한지 일력 문구를 자연스럽게 조합.
 */
export function getCalendarEntryForDate(date: Date = new Date()): HanjiCalendarEntry365 {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const startOfYear = new Date(year, 0, 1);
  const midnight = new Date(year, month - 1, day);
  const dayOfYear = Math.floor((midnight.getTime() - startOfYear.getTime()) / 86_400_000) + 1;
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const weekdayLabel = WEEKDAYS_KO[midnight.getDay()] ?? '오늘';

  const monthGreeting = getMonthlyGreeting(month);
  const dailyMessage = getDailyHanjiMessage(day);
  const solarTerm = getSolarTermOnDate(month, day);
  const currentSolarTerm = solarTerm ?? getCurrentSolarTermForDate(month, day);
  const greetingVoicePackKey = getGreetingVoicePackKeyForDate(date, monthGreeting);

  const primaryHanjiCopy = solarTerm
    ? `${solarTerm.hanjiBlessing} ${solarTerm.seasonalTip}`
    : day === 1
      ? `${monthGreeting.greeting}`
      : `${dailyMessage.message}`;

  const spokenScript = solarTerm
    ? `${month}월 ${day}일 ${weekdayLabel}, 오늘은 ${solarTerm.name}이에요. ${solarTerm.hanjiBlessing}`
    : `${month}월 ${day}일 ${weekdayLabel}이에요. ${primaryHanjiCopy}`;

  return {
    dateKey,
    year,
    month,
    day,
    dayOfYear,
    weekdayLabel,
    season: monthGreeting.season,
    seasonLabel: monthGreeting.seasonLabel,
    monthGreeting,
    dailyMessage,
    solarTerm,
    currentSolarTerm,
    primaryHanjiCopy,
    greetingVoicePackKey,
    spokenScript,
  };
}
