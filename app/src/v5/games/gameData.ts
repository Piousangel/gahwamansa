/**
 * 가화만사성 v5.0 스트레스 0% 두뇌 놀이 3종 시드 데이터.
 * - 상업 가요·트로트 가사 0건: 오직 퍼블릭 도메인 전통 민요(아리랑·도라지타령·강강술래) 및 전통 속담만 허용.
 * - 70~80년대 추억 숨은 물건 찾기 · 손주 신조어 재미 퀴즈 포함.
 * - 하루 소프트 상한: 3게임(DAILY_GAME_SOFT_CAP = 3).
 */
export type BrainJoyGameKind =
  | 'minyo_proverb'
  | 'retro_hidden_object'
  | 'grandkid_slang_quiz';

export interface BrainJoyChoice {
  readonly id: string;
  readonly label: string;
  readonly hotspot?: {readonly xPct: number; readonly yPct: number};
}

export interface BrainJoyGameItem {
  readonly id: string;
  readonly kind: BrainJoyGameKind;
  readonly kindLabel: string;
  readonly copyrightStatus: 'public_domain';
  readonly sourceNote: string;
  readonly prompt: string;
  readonly choices: readonly BrainJoyChoice[];
  readonly correctChoiceId: string;
  readonly warmHint: string;
  readonly praiseText: string;
  readonly praiseAudioUri: string;
}

export const DAILY_GAME_SOFT_CAP = 3;

export const BRAIN_JOY_GAMES: readonly BrainJoyGameItem[] = [
  // 1. 퍼블릭 도메인 전통 민요·속담 빈칸
  {
    id: 'minyo-arirang',
    kind: 'minyo_proverb',
    kindLabel: '전통 민요 빈칸 놀이',
    copyrightStatus: 'public_domain',
    sourceNote: '전통 구전 민요 아리랑 (퍼블릭 도메인)',
    prompt: '아리랑 아리랑 아라리요, 아리랑 (   ) 넘어간다',
    choices: [
      {id: 'gogae', label: '고개로'},
      {id: 'bada', label: '바다로'},
      {id: 'haneul', label: '하늘로'},
    ],
    correctChoiceId: 'gogae',
    warmHint: '거의 다 왔어요. 산등성이 넘던 정겨운 길 이름이 들어가요',
    praiseText: '어머나, 딱 맞히셨어요. 흥겨운 아리랑 가락이 절로 떠오르네요',
    praiseAudioUri: 'v5_praise_minyo_arirang.m4a',
  },
  // 2. 70~80년대 추억 그림 속 숨은 물건 찾기
  {
    id: 'retro-yeontan-tongs',
    kind: 'retro_hidden_object',
    kindLabel: '추억 그림 숨은 물건 찾기',
    copyrightStatus: 'public_domain',
    sourceNote: '자체 기획 70~80년대 겨울 부엌 풍경',
    prompt: '따뜻한 겨울 부엌 그림에서 연탄을 갈던 연탄집게는 어디 숨어 있을까요?',
    choices: [
      {id: 'stove_side', label: '아궁이 옆 벽걸이', hotspot: {xPct: 24, yPct: 62}},
      {id: 'window_sill', label: '창문 위 선반', hotspot: {xPct: 72, yPct: 28}},
      {id: 'table_center', label: '밥상 한가운데', hotspot: {xPct: 50, yPct: 78}},
    ],
    correctChoiceId: 'stove_side',
    warmHint: '살짝 힌트 드릴게요. 연탄 갈 때 손이 바로 닿는 불 옆자리를 살펴보세요',
    praiseText: '눈썰미가 정말 대단하세요. 아궁이 옆 연탄집게를 단번에 찾으셨어요',
    praiseAudioUri: 'v5_praise_retro_yeontan.m4a',
  },
  // 3. 손주 신조어 재미 퀴즈
  {
    id: 'slang-gatsaeng-quiz',
    kind: 'grandkid_slang_quiz',
    kindLabel: '손주 요즘 말 재미 퀴즈',
    copyrightStatus: 'public_domain',
    sourceNote: '가화만사성 일상 신조어 풀이',
    prompt: '손주가 "할머니 오늘도 갓생 사셨네요" 하면 무슨 뜻일까요?',
    choices: [
      {id: 'good_day', label: '부지런하고 멋진 하루를 보냈다'},
      {id: 'hat_shop', label: '새 갓을 사러 시장에 갔다'},
      {id: 'raw_fish', label: '생선회를 맛있게 드셨다'},
    ],
    correctChoiceId: 'good_day',
    warmHint: '하하, 재밌는 상상이네요. 하루를 아주 알차고 멋지게 보낼 때 쓰는 칭찬이에요',
    praiseText: '정답이에요. 이제 손주와 요즘 말로도 척척 통하시겠어요',
    praiseAudioUri: 'v5_praise_slang_gatsaeng.m4a',
  },
  // 4. 퍼블릭 도메인 전통 민요 도라지타령
  {
    id: 'minyo-doraji',
    kind: 'minyo_proverb',
    kindLabel: '전통 민요 빈칸 놀이',
    copyrightStatus: 'public_domain',
    sourceNote: '전통 구전 민요 도라지타령 (퍼블릭 도메인)',
    prompt: '도라지 도라지 백도라지, 심심산천에 (   ) 도라지',
    choices: [
      {id: 'baek', label: '백'},
      {id: 'ggot', label: '꽃'},
      {id: 'dal', label: '달'},
    ],
    correctChoiceId: 'baek',
    warmHint: '하얗고 뽀얀 도라지를 부르는 한 글자예요. 앞 구절에도 힌트가 숨어 있어요',
    praiseText: '멋지게 맞히셨어요. 향긋한 백도라지 나물 냄새가 나는 듯해요',
    praiseAudioUri: 'v5_praise_minyo_doraji.m4a',
  },
  // 5. 퍼블릭 도메인 전통 속담
  {
    id: 'proverb-market-day',
    kind: 'minyo_proverb',
    kindLabel: '정겨운 옛 속담 빈칸',
    copyrightStatus: 'public_domain',
    sourceNote: '전통 한국 속담 (퍼블릭 도메인)',
    prompt: '가는 날이 (   )이다',
    choices: [
      {id: 'jangnal', label: '장날'},
      {id: 'saengil', label: '생일'},
      {id: 'bomnal', label: '봄날'},
    ],
    correctChoiceId: 'jangnal',
    warmHint: '오일마다 시끌벅적하게 장이 서던 그날을 떠올려 보세요',
    praiseText: '역시 지혜가 가득하세요. 정겨운 속담을 척척 맞히셨어요',
    praiseAudioUri: 'v5_praise_proverb_market.m4a',
  },
  // 6. 손주 신조어 소확행
  {
    id: 'slang-sohwakhaeng-quiz',
    kind: 'grandkid_slang_quiz',
    kindLabel: '손주 요즘 말 재미 퀴즈',
    copyrightStatus: 'public_domain',
    sourceNote: '가화만사성 일상 신조어 풀이',
    prompt: '일상 속 작지만 확실한 행복을 줄여서 무엇이라 부를까요?',
    choices: [
      {id: 'sohwakhaeng', label: '소확행'},
      {id: 'soseol', label: '소설책'},
      {id: 'soban', label: '소반상'},
    ],
    correctChoiceId: 'sohwakhaeng',
    warmHint: '작을 소, 확실할 확, 행복 행의 첫 글자를 모아 보면 바로 나온답니다',
    praiseText: '딱 맞히셨어요. 오늘도 따뜻한 소확행이 가득하시길 바라요',
    praiseAudioUri: 'v5_praise_slang_sohwakhaeng.m4a',
  },
] as const;
