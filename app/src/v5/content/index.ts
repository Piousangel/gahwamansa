/**
 * 가화만사성 v5.0 G-S4 어르신 공감 콘텐츠 · 365절기 일력 · 자녀 안부 50종 · 0.88x 낭독 스크립트 공개 진입점.
 */
export {
  FOLK_MINYO_16,
  MODERN_EMPATHY_WORDS_16,
  NOSTALGIC_OBJECTS_16,
  SENIOR_EMPATHY_DECK_64,
  WARM_PROVERBS_16,
  getDailyEmpathySelection,
  getEmpathyItemById,
  getEmpathyItemsByCategory,
  type DailyEmpathySelection,
  type EmpathyChoiceOption,
  type ExtendedRetroVoicePackKey,
  type FolkMinyoItem,
  type ModernEmpathyWordItem,
  type NostalgicObjectItem,
  type PraiseVoicePackKey,
  type RetroVoicePackKey,
  type SeniorEmpathyCategory,
  type SeniorEmpathyItem,
  type VocabVoicePackKey,
  type WarmProverbItem,
} from './seniorEmpathyDeck60';

export {
  DAILY_HANJI_MESSAGES_31,
  MONTHLY_SEASONAL_GREETINGS_12,
  TWENTY_FOUR_SOLAR_TERMS,
  getCalendarEntryForDate,
  getCurrentSolarTermForDate,
  getDailyHanjiMessage,
  getMonthlyGreeting,
  getSolarTermOnDate,
  type CalendarSeason,
  type DailyHanjiMessage,
  type GreetingVoicePackKey,
  type HanjiCalendarEntry365,
  type MonthlySeasonalGreeting,
  type SolarTermEntry,
} from './seasonalCalendar365';

export {
  CHILD_CHECKIN_QUESTIONS_50,
  getChildQuestionsByTopic,
  getRecommendedChildQuestions,
  type ChildCheckInQuestion,
  type ChildQuestionTopic,
  type QuestionSeasonHint,
  type QuestionTimeHint,
} from './childCheckInQuestions50';

export {
  RETRO_VOICEPACK_ALIAS_MAP,
  TIER1_VOICEPACK_MASTER_RATE,
  TIER2_SENIOR_SLOW_RATE,
  TIER2_SENIOR_TTS_RATE,
  VOICEPACK_TOTAL_CLIPS,
  VOICE_SCRIPT_CLIPS_42,
  buildSeniorVoicePlan,
  clampSeniorSpeechRate,
  estimateSeniorSpeechDurationSec,
  insertSeniorBreathingPauses,
  refineSeniorSpeechScript088,
  replaceLoanwordsForSeniorSpeech,
  resolveVoiceScriptClip,
  type PodBusRetroKey,
  type RefinedSeniorScriptResult,
  type SeniorSpeechTimingEstimate,
  type SeniorVoicePlan,
  type VoiceScriptClipEntry,
} from './voiceScriptTiming088';

export {
  HANJI_WATERCOLOR_ASSETS,
  MARKET_BASKET_COUNT_SPEC,
  getMarketBasketWatercolor,
  getMorningTeacupWatercolor,
  getSeasonalWatercolor,
  getWatercolorAssetById,
  getWatercolorForMonth,
  type HanjiWatercolorAsset,
  type HanjiWatercolorAssetId,
} from './hanjiWatercolorRegistry';
