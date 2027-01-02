declare const __dirname: string;
const fs: {
  readFileSync(p: string, e: 'utf8'): string;
  readdirSync(p: string): string[];
} = require('fs');
const path: {
  join(...p: string[]): string;
  resolve(...p: string[]): string;
} = require('path');

import {
  CHILD_CHECKIN_QUESTIONS_50,
  DAILY_HANJI_MESSAGES_31,
  FOLK_MINYO_16,
  MODERN_EMPATHY_WORDS_16,
  MONTHLY_SEASONAL_GREETINGS_12,
  NOSTALGIC_OBJECTS_16,
  RETRO_VOICEPACK_ALIAS_MAP,
  SENIOR_EMPATHY_DECK_64,
  TIER2_SENIOR_TTS_RATE,
  TWENTY_FOUR_SOLAR_TERMS,
  VOICEPACK_TOTAL_CLIPS,
  VOICE_SCRIPT_CLIPS_42,
  WARM_PROVERBS_16,
  buildSeniorVoicePlan,
  estimateSeniorSpeechDurationSec,
  getCalendarEntryForDate,
  getChildQuestionsByTopic,
  getDailyEmpathySelection,
  getEmpathyItemById,
  getEmpathyItemsByCategory,
  getRecommendedChildQuestions,
  refineSeniorSpeechScript088,
  resolveVoiceScriptClip,
  type ChildQuestionTopic,
} from '../v5/content';
import {VOICEPACK_V1_CLIPS} from '../v5/voice/voicePackRegistry';

const CONTENT_DIR = path.resolve(__dirname, '../v5/content');

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const FORBIDDEN_PAYMENT_AND_DIAGNOSIS_TERMS = [
  '₩2,900',
  '₩24,900',
  '결제',
  '구독',
  '업그레이드',
  '치매 점수',
  '치매',
  '유료',
  '가격',
  '진단',
  '잠금 해제',
  'Sign in with Apple',
  'StoreKit',
  'RevenueCat',
  'Paywall',
] as const;

const FORBIDDEN_TECH_JARGON_RE =
  /\b(API|SDK|UI|UX|URL|HTTP|HTTPS|JSON|SQL|CPU|GPU|OTA|CDN|TTS|SSL|JWT|OAuth|Cache|Token|Server|Client|Buffer|Error|Exception|Timeout|Login|Logout|Click|Swipe|Scroll|Debug|Update|Download|Upload|Cloud)\b/i;

const FORBIDDEN_SCOLDING_TERMS = [
  '오답',
  '틀렸',
  '틀림',
  '실패',
  '잘못',
  '감점',
  '불합격',
  '경고',
  '빨간 X',
  '땡!',
] as const;

describe('v5 G-S4 Pod: 어르신 공감 64종 · 365절기 일력 · 자녀 안부 50종 · 0.88x 스크립트', () => {
  test('어르신 공감 덱은 64종(>=60종) · 고유 ID · 4개 카테고리 각 16종 · 보이스팩 키 매핑을 충족한다', () => {
    expect(SENIOR_EMPATHY_DECK_64.length).toBeGreaterThanOrEqual(60);
    expect(SENIOR_EMPATHY_DECK_64).toHaveLength(64);
    expect(MODERN_EMPATHY_WORDS_16).toHaveLength(16);
    expect(WARM_PROVERBS_16).toHaveLength(16);
    expect(FOLK_MINYO_16).toHaveLength(16);
    expect(NOSTALGIC_OBJECTS_16).toHaveLength(16);

    const uniqueIds = new Set(SENIOR_EMPATHY_DECK_64.map(item => item.id));
    expect(uniqueIds.size).toBe(64);

    for (const item of SENIOR_EMPATHY_DECK_64) {
      expect(getEmpathyItemById(item.id)).toBe(item);
    }

    expect(getEmpathyItemsByCategory('modern_empathy')).toHaveLength(16);
    expect(getEmpathyItemsByCategory('warm_proverb')).toHaveLength(16);
    expect(getEmpathyItemsByCategory('folk_minyo')).toHaveLength(16);
    expect(getEmpathyItemsByCategory('nostalgic_object')).toHaveLength(16);

    // 1. 요즘 세대 공감 단어 16종: 3단계(낭독·쉬운 풀이·손주/자녀 질문) + vocab_01..24 키 매핑
    for (const item of MODERN_EMPATHY_WORDS_16) {
      expect(item.step1ReadingScript.trim().length).toBeGreaterThan(5);
      expect(item.step2EasyMeaning.trim().length).toBeGreaterThan(5);
      expect(item.step3FamilyQuestion.trim().endsWith('?')).toBe(true);
      expect(item.voicePackKey).toMatch(/^vocab_(0[1-9]|1[0-9]|2[0-4])$/);
      expect(resolveVoiceScriptClip(item.voicePackKey)).toBeDefined();
    }

    // 2. 따뜻한 우리 속담 16종: 빈칸 + 빨간 X 0% 따뜻한 힌트 + praise_01..06
    for (const item of WARM_PROVERBS_16) {
      expect(item.copyrightStatus).toBe('public_domain');
      expect(item.noRedXGuard).toBe(true);
      expect(item.blankPrompt).toContain('(   )');
      expect(item.choices).toHaveLength(3);
      expect(item.choices.some(c => c.id === item.correctChoiceId)).toBe(true);
      expect(item.warmHint.trim().length).toBeGreaterThan(5);
      expect(item.voicePackKey).toMatch(/^praise_0[1-6]$/);
      expect(resolveVoiceScriptClip(item.voicePackKey)).toBeDefined();
    }

    // 3. 정겨운 민요·옛노래 16종: 퍼블릭 도메인 + 가사 잇기 + 추억 한마디
    for (const item of FOLK_MINYO_16) {
      expect(item.copyrightStatus).toBe('public_domain');
      expect(item.noRedXGuard).toBe(true);
      expect(item.lyricPrompt).toContain('(   )');
      expect(item.choices).toHaveLength(3);
      expect(item.choices.some(c => c.id === item.correctChoiceId)).toBe(true);
      expect(item.memoryOneLiner.trim().length).toBeGreaterThan(5);
      expect(item.voicePackKey).toMatch(/^praise_0[1-6]$/);
    }

    // 4. 그 시절 옛날 물건 16종: 핵심 추억 물건 + retro_01..06 전량 매핑
    const retroNames = NOSTALGIC_OBJECTS_16.map(item => item.objectName);
    expect(retroNames).toEqual(
      expect.arrayContaining(['호롱불', '연탄집게', '양은도시락', '미싱 발재봉틀']),
    );
    const mappedRetroKeys = new Set<string>();
    for (const item of NOSTALGIC_OBJECTS_16) {
      if (item.voicePackKey && item.voicePackKey.startsWith('retro_')) {
        mappedRetroKeys.add(item.voicePackKey);
      }
    }
    expect(Array.from(mappedRetroKeys).sort()).toEqual([
      'retro_01',
      'retro_02',
      'retro_03',
      'retro_04',
      'retro_05',
      'retro_06',
    ]);
    for (const key of mappedRetroKeys) {
      expect(resolveVoiceScriptClip(key)?.appAudioUri).toMatch(/^v5_word_retro_.*\.m4a$/);
    }

    // 일일 4종 결정론적 선택 확인
    const d1 = getDailyEmpathySelection(new Date(2027, 0, 15));
    const d2 = getDailyEmpathySelection(new Date(2027, 0, 15));
    expect(d1).toEqual(d2);
    expect(d1.modernWord.category).toBe('modern_empathy');
    expect(d1.proverb.category).toBe('warm_proverb');
    expect(d1.folkMinyo.category).toBe('folk_minyo');
    expect(d1.nostalgicObject.category).toBe('nostalgic_object');
  });

  test('365일(윤년 366일 포함) 한지 일력 · 24절기(입춘~대한) · 12개월 계절 인사가 모든 날짜를 결정론적으로 커버한다', () => {
    expect(DAILY_HANJI_MESSAGES_31).toHaveLength(31);
    expect(TWENTY_FOUR_SOLAR_TERMS).toHaveLength(24);
    expect(MONTHLY_SEASONAL_GREETINGS_12).toHaveLength(12);
    expect(TWENTY_FOUR_SOLAR_TERMS[0].name).toBe('입춘');
    expect(TWENTY_FOUR_SOLAR_TERMS[23].name).toBe('대한');

    // 평년 365일 전수 검증 (2027년)
    const seenDateKeys2027 = new Set<string>();
    const matchedTerms2027 = new Set<string>();
    for (let offset = 0; offset < 365; offset++) {
      const dt = new Date(2027, 0, 1 + offset, 8, 30);
      const entry = getCalendarEntryForDate(dt);
      const again = getCalendarEntryForDate(new Date(2027, 0, 1 + offset, 8, 30));
      expect(entry).toEqual(again);
      expect(entry.dayOfYear).toBe(offset + 1);
      expect(entry.primaryHanjiCopy.trim().length).toBeGreaterThan(8);
      expect(entry.currentSolarTerm).toBeDefined();
      expect(entry.greetingVoicePackKey).toMatch(/^greet_0[1-4]$/);
      seenDateKeys2027.add(entry.dateKey);
      if (entry.solarTerm) {
        matchedTerms2027.add(entry.solarTerm.name);
      }
    }
    expect(seenDateKeys2027.size).toBe(365);
    expect(matchedTerms2027.size).toBe(24);

    // 윤년 366일 (2028년 2월 29일 포함) 전수 검증
    const leapDay = getCalendarEntryForDate(new Date(2028, 1, 29, 14, 0));
    expect(leapDay.dateKey).toBe('2028-02-29');
    expect(leapDay.dayOfYear).toBe(60);
    expect(leapDay.greetingVoicePackKey).toBe('greet_05');
    const yearEndLeap = getCalendarEntryForDate(new Date(2028, 11, 31, 20, 0));
    expect(yearEndLeap.dayOfYear).toBe(366);
    expect(yearEndLeap.greetingVoicePackKey).toBe('greet_06');
  });

  test('자녀용 안부 질문 50종이 6개 주제를 모두 포괄하고 시간대·계절별 추천을 제공한다', () => {
    expect(CHILD_CHECKIN_QUESTIONS_50).toHaveLength(50);
    const uniqueIds = new Set(CHILD_CHECKIN_QUESTIONS_50.map(q => q.id));
    expect(uniqueIds.size).toBe(50);

    const topics: readonly ChildQuestionTopic[] = [
      'morning',
      'meal',
      'health',
      'memory',
      'season',
      'grandkid',
    ];
    for (const topic of topics) {
      expect(getChildQuestionsByTopic(topic).length).toBeGreaterThanOrEqual(8);
    }

    for (const q of CHILD_CHECKIN_QUESTIONS_50) {
      expect(q.shortButtonLabel.trim().length).toBeGreaterThan(4);
      expect(q.textMessage.trim().length).toBeGreaterThan(10);
      expect(q.voicePromptScript.trim().length).toBeGreaterThan(10);
    }

    const recommended = getRecommendedChildQuestions(new Date(2027, 0, 2, 8, 0), 5);
    expect(recommended).toHaveLength(5);
    expect(new Set(recommended.map(q => q.id)).size).toBe(5);
  });

  test('42클립 Fun-CosyVoice3 매핑 및 Tier-2 0.88x 어르신 낭독 스크립트 정교화(외래어 변환·호흡 쉼표·예상 시간)를 검증한다', () => {
    expect(VOICE_SCRIPT_CLIPS_42).toHaveLength(VOICEPACK_TOTAL_CLIPS);
    expect(VOICE_SCRIPT_CLIPS_42).toHaveLength(VOICEPACK_V1_CLIPS.length);

    for (const clip of VOICEPACK_V1_CLIPS) {
      const mapped = resolveVoiceScriptClip(clip.clipId);
      expect(mapped).toBeDefined();
      expect(mapped?.appAudioUri).toBe(clip.appAudioUri);
      expect(mapped?.durationSec).toBe(clip.durationSec);
    }

    // Pod-Bus 42키 계약(vocab_01..24, greet_01..06, praise_01..06, retro_01..06) 전수 해석 검증
    for (let i = 1; i <= 24; i++) {
      const key = `vocab_${String(i).padStart(2, '0')}`;
      expect(resolveVoiceScriptClip(key)).toBeDefined();
    }
    for (let i = 1; i <= 6; i++) {
      const idx = String(i).padStart(2, '0');
      expect(resolveVoiceScriptClip(`greet_${idx}`)).toBeDefined();
      expect(resolveVoiceScriptClip(`praise_${idx}`)).toBeDefined();
      expect(resolveVoiceScriptClip(`retro_${idx}`)).toBeDefined();
    }
    expect(Object.keys(RETRO_VOICEPACK_ALIAS_MAP)).toHaveLength(6);

    // Tier-2 0.88x 외래어·약어 발음 치환 + 호흡 쉼표 삽입 + 예상 재생 시간 계산
    const refined = refineSeniorSpeechScript088(
      '어머니 KTX 타시고 오시면서 Wi-Fi 연결해서 QR코드와 TMI 이야기를 100% 즐겨 보세요',
    );
    expect(refined.refinedText).toContain('케이티엑스');
    expect(refined.refinedText).toContain('와이파이');
    expect(refined.refinedText).toContain('큐알 코드');
    expect(refined.refinedText).toContain('티엠아이');
    expect(refined.refinedText).toContain('100 퍼센트');
    expect(refined.refinedText).not.toMatch(/\b(KTX|Wi-Fi|QR|TMI)\b/);
    expect(refined.refinedText).toContain(',');
    expect(refined.insertedPauseCount).toBeGreaterThanOrEqual(1);
    expect(refined.timing.rate).toBe(TIER2_SENIOR_TTS_RATE);
    expect(refined.timing.iosRate).toBe(0.44);
    expect(refined.timing.androidRate).toBe(0.88);
    expect(refined.timing.estimatedSec).toBeGreaterThan(4);

    // 느린 속도(0.85x)가 0.88x보다 재생 시간이 더 길어야 한다
    const est088 = estimateSeniorSpeechDurationSec(refined.refinedText, 0.88);
    const est085 = estimateSeniorSpeechDurationSec(refined.refinedText, 0.85);
    expect(est085.estimatedSec).toBeGreaterThan(est088.estimatedSec);

    // Tier-1 우선 vs Tier-2 0.88x 폴백 플랜 분기 검증
    const tier1 = buildSeniorVoicePlan({
      clipKey: 'retro_01',
      rawText: '호롱불 이야기예요',
    });
    expect(tier1.tier).toBe('tier1-studio');
    expect(tier1.bundledAssetUri).toBe('v5_word_retro_horongbul.m4a');

    const tier2 = buildSeniorVoicePlan({
      clipKey: null,
      rawText: '미싱 발재봉틀로 아이들 옷을 지어 주던 정겨운 기억이에요',
    });
    expect(tier2.tier).toBe('tier2-tts-088');
    expect(tier2.bundledAssetUri).toBeUndefined();
    expect(tier2.rate).toBe(0.88);
    expect(tier2.iosRate).toBe(0.44);
  });

  test('콘텐츠 모듈 전체 소스 및 모든 어르신 노출 문구에서 결제·영어 기술용어·오답 질책이 0건이다', () => {
    // 1. content/ 디렉토리 전체 소스(주석 제외)에서 ParentStack 금지 리터럴 0건 검증
    const files = fs.readdirSync(CONTENT_DIR).filter(f => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThanOrEqual(5);

    const sourceViolations: string[] = [];
    for (const file of files) {
      const code = stripComments(fs.readFileSync(path.join(CONTENT_DIR, file), 'utf8'));
      for (const word of FORBIDDEN_PAYMENT_AND_DIAGNOSIS_TERMS) {
        if (code.includes(word)) {
          sourceViolations.push(`${file}:${word}`);
        }
      }
    }
    expect(sourceViolations).toEqual([]);

    // 2. 어르신·가족 노출 텍스트 전수 검사 (64종 공감 + 31일 + 24절기 + 12개월 + 50종 자녀 질문 + 42클립 대본)
    const userFacingTexts: string[] = [
      ...MODERN_EMPATHY_WORDS_16.flatMap(i => [
        i.word,
        i.pronunciation,
        i.step1ReadingScript,
        i.step2EasyMeaning,
        i.everydayExample,
        i.step3FamilyQuestion,
      ]),
      ...WARM_PROVERBS_16.flatMap(i => [
        i.fullProverb,
        i.blankPrompt,
        ...i.choices.map(c => c.label),
        i.warmHint,
        i.praiseText,
        i.lifeWisdomNote,
      ]),
      ...FOLK_MINYO_16.flatMap(i => [
        i.songTitle,
        i.regionLabel,
        i.lyricPrompt,
        ...i.choices.map(c => c.label),
        i.warmHint,
        i.praiseText,
        i.memoryOneLiner,
      ]),
      ...NOSTALGIC_OBJECTS_16.flatMap(i => [
        i.objectName,
        i.eraLabel,
        i.warmDescription,
        i.sensoryCue,
        i.readingScript,
        i.familyMemoryQuestion,
      ]),
      ...DAILY_HANJI_MESSAGES_31.flatMap(d => [d.themeLabel, d.message]),
      ...TWENTY_FOUR_SOLAR_TERMS.flatMap(t => [
        t.name,
        t.shortMeaning,
        t.hanjiBlessing,
        t.seasonalTip,
      ]),
      ...MONTHLY_SEASONAL_GREETINGS_12.flatMap(m => [m.monthTitle, m.seasonLabel, m.greeting]),
      ...CHILD_CHECKIN_QUESTIONS_50.flatMap(q => [
        q.topicLabel,
        q.shortButtonLabel,
        q.textMessage,
        q.voicePromptScript,
      ]),
      ...VOICE_SCRIPT_CLIPS_42.flatMap(c => [c.rawScript, c.refinedFallbackScript088]),
    ];

    const copyViolations: string[] = [];
    for (const text of userFacingTexts) {
      for (const word of FORBIDDEN_PAYMENT_AND_DIAGNOSIS_TERMS) {
        if (text.includes(word)) {
          copyViolations.push(`pay:${word}:${text}`);
        }
      }
      const techMatch = text.match(FORBIDDEN_TECH_JARGON_RE);
      if (techMatch) {
        copyViolations.push(`tech:${techMatch[0]}:${text}`);
      }
      for (const bad of FORBIDDEN_SCOLDING_TERMS) {
        if (text.includes(bad)) {
          copyViolations.push(`scold:${bad}:${text}`);
        }
      }
    }

    expect(copyViolations).toEqual([]);
  });
});
