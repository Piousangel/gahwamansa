/**
 * 가화만사성 v5.0 60~90년대 추억 회상 질문 12종 (계절 태그 · AAC-LC .m4a 스튜디오 오디오 포함).
 */
export type SeasonTag = 'spring' | 'summer' | 'autumn' | 'winter' | 'all';

export interface ReminiscencePrompt {
  readonly id: string;
  readonly eraLabel: string;
  readonly seasonTag: SeasonTag;
  readonly title: string;
  readonly question: string;
  readonly studioAudioUri: string;
}

export const REMINISCENCE_PROMPTS: readonly ReminiscencePrompt[] = [
  {
    id: 'rem-01-first-paycheck',
    eraLabel: '1970~80년대',
    seasonTag: 'all',
    title: '첫 월급 봉투의 기억',
    question: '처음으로 월급을 타셨을 때 제일 먼저 사신 물건이나 선물이 기억나세요?',
    studioAudioUri: 'v5_rem_01_first_paycheck.m4a',
  },
  {
    id: 'rem-02-winter-snack',
    eraLabel: '1960~80년대',
    seasonTag: 'winter',
    title: '겨울방학 따끈한 간식',
    question: '어릴 적 추운 겨울방학에 호호 불어 드시던 제일 좋아한 간식은 무엇이었나요?',
    studioAudioUri: 'v5_rem_02_winter_snack.m4a',
  },
  {
    id: 'rem-03-spring-picnic',
    eraLabel: '1960~70년대',
    seasonTag: 'spring',
    title: '봄 소풍 김밥과 사이다',
    question: '학창 시절 봄 소풍 전날 밤에 설레서 잠 못 이루던 기억이 있으신가요?',
    studioAudioUri: 'v5_rem_03_spring_picnic.m4a',
  },
  {
    id: 'rem-04-summer-flatbed',
    eraLabel: '1970~80년대',
    seasonTag: 'summer',
    title: '여름밤 평상과 모기향',
    question: '한여름 밤 마당 평상에 앉아 수박을 나눠 먹던 시절 누가 제일 먼저 떠오르세요?',
    studioAudioUri: 'v5_rem_04_summer_flatbed.m4a',
  },
  {
    id: 'rem-05-autumn-harvest',
    eraLabel: '1960~80년대',
    seasonTag: 'autumn',
    title: '가을 추석과 송편',
    question: '명절마다 온 식구가 둘러앉아 송편을 빚던 날의 풍경이 어땠는지 들려주세요',
    studioAudioUri: 'v5_rem_05_autumn_harvest.m4a',
  },
  {
    id: 'rem-06-market-day',
    eraLabel: '1960~70년대',
    seasonTag: 'all',
    title: '왁자지껄 5일장 나들이',
    question: '어릴 적 어른 손잡고 따라갔던 장날에 제일 신기했던 구경거리는 무엇이었나요?',
    studioAudioUri: 'v5_rem_06_market_day.m4a',
  },
  {
    id: 'rem-07-lunchbox-stove',
    eraLabel: '1970~80년대',
    seasonTag: 'winter',
    title: '교실 난로 위 양은 도시락',
    question: '겨울 교실 난로 위에 도시락을 올려 데워 먹던 때 좋아하던 반찬이 무엇이었나요?',
    studioAudioUri: 'v5_rem_07_lunchbox_stove.m4a',
  },
  {
    id: 'rem-08-radio-drama',
    eraLabel: '1970~80년대',
    seasonTag: 'all',
    title: '라디오와 흑백 텔레비전',
    question: '온 동네 사람들이 한집에 모여 보던 텔레비전 방송이나 즐겨 듣던 라디오가 있으신가요?',
    studioAudioUri: 'v5_rem_08_radio_drama.m4a',
  },
  {
    id: 'rem-09-neighborhood-play',
    eraLabel: '1960~70년대',
    seasonTag: 'spring',
    title: '해 질 녘 골목길 놀이',
    question: '엄마가 밥 먹으라고 부를 때까지 골목에서 하던 놀이 중 제일 잘하시던 건 무엇이었나요?',
    studioAudioUri: 'v5_rem_09_neighborhood_play.m4a',
  },
  {
    id: 'rem-10-wedding-day',
    eraLabel: '1970~90년대',
    seasonTag: 'all',
    title: '소중했던 결혼식 날',
    question: '결혼식 날이나 신혼 초에 지금 생각해도 미소가 지어지는 일화가 있으신가요?',
    studioAudioUri: 'v5_rem_10_wedding_day.m4a',
  },
  {
    id: 'rem-11-first-child',
    eraLabel: '1980~90년대',
    seasonTag: 'all',
    title: '아이를 처음 품에 안던 날',
    question: '자녀가 처음 걸음마를 떼거나 엄마 아빠를 불렀던 순간을 들려주실 수 있나요?',
    studioAudioUri: 'v5_rem_11_first_child.m4a',
  },
  {
    id: 'rem-12-favorite-dish',
    eraLabel: '1960~90년대',
    seasonTag: 'autumn',
    title: '마음을 녹여 주던 집밥',
    question: '지금도 가끔 문득 생각나는 어릴 적 어머니의 손맛 음식은 무엇인가요?',
    studioAudioUri: 'v5_rem_12_favorite_dish.m4a',
  },
] as const;

export function getPromptForDate(date: Date = new Date()): ReminiscencePrompt {
  const dayOfYear = Math.floor(
    (date.getTime() - new Date(date.getFullYear(), 0, 0).getTime()) / 86_400_000,
  );
  const idx = Math.abs(dayOfYear) % REMINISCENCE_PROMPTS.length;
  return REMINISCENCE_PROMPTS[idx] ?? REMINISCENCE_PROMPTS[0];
}
