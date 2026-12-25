// 기능 스위치(앱 설정 한 곳). React 를 모른다(lib 규칙) — 화면은 features.ts 의 useFeature 가 아니라 course/fiveSteps 를 거친다.
// - fiveSteps: 오늘 코스 4단계(이름은 옛 '5단계' 그대로 — 기획 v2.1 Q7 로 ⑤를 뺐다). **기본 켬**(오너 승인 O-11, 출시 빌드도 켬).
//   켜져 있어도 서버가 지원해야(get_today_content.five_steps_supported 0061·four_steps_supported 0067 둘 다) 4단계로 돈다 — 표지가 없으면 3단계 폴백(#290).
//   이 폴백이 안전장치다: staging 에 0067 이 반영되기 전 빌드도 3단계로 그대로 돈다(__tests__/fiveStepsOff.test.tsx 가 기본 켬 + 표지 없음/있음 둘 다 고정).
// - 끄는 길: staging·개발 빌드의 개발자 메뉴(DevMenuHost — production 번들에는 들어가지 않는다, 3단계 폴백 시험용). 메뉴가 기기에 남긴 값을 앱 시작 때 다시 읽는다.
export type FeatureName = 'fiveSteps' | 'familyLetterHome' | 'weeklyAlbumCard' | 'voicePhotoLetters';
type Flags = Record<FeatureName, boolean>;

export const FEATURE_DEFAULTS: Readonly<Flags> = Object.freeze({
  fiveSteps: true,
  familyLetterHome: true,
  weeklyAlbumCard: true,
  voicePhotoLetters: false, // B안 Phase B3: 1탭 음성 답장·사진/음성 편지 — Staging·오너 게이트(G3) 전 기본 꺼짐
});

let flags: Flags = {...FEATURE_DEFAULTS};
const listeners = new Set<() => void>();

export function isFeatureOn(name: FeatureName): boolean {
  return flags[name];
}

/** 개발자 메뉴·테스트만 부른다. 바뀌면 구독자(화면)에게 알린다 */
export function setFeature(name: FeatureName, on: boolean) {
  if (flags[name] === on) {
    return;
  }
  flags = {...flags, [name]: on};
  listeners.forEach(l => l());
}

export function subscribeFeatures(l: () => void): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** 테스트용: 모든 스위치를 기본값(FEATURE_DEFAULTS — fiveSteps 켬)으로 */
export function resetFeaturesForTest() {
  flags = {...FEATURE_DEFAULTS};
  listeners.forEach(l => l());
}

/**
 * 개발자 메뉴가 기기에 남기는 키(staging·개발 빌드만 쓰고 읽는다).
 * 이름을 바꿨다(#312 리뷰 L1): 옛 키(LEGACY_DEV_FEATURE_KEY)는 기본 끔 시절 메뉴가 끌 때도 'off'를 남겼다. 기본 켬(O-11) 뒤 그 값을
 * '명시적 끔'으로 읽으면 예전에 fake 모드에서 켰다 끈 staging 기기가 실서버에서도 조용히 3단계로 굳는다. 옛 키는 읽지 않는다 — 새 키에는
 * 기본 켬 뒤 메뉴를 직접 누른 값만 있다.
 */
export const DEV_FEATURE_KEY = 'dev_feature_four_steps';
/** 읽지 않는 옛 키(기록용 — 시험이 '무시'를 고정한다) */
export const LEGACY_DEV_FEATURE_KEY = 'dev_feature_five_steps';
/** B3 Staging QA용 개발자 메뉴 키(staging·local 개발 빌드만 읽고 쓴다. production 번들에는 DevMenuHost 구현이 없다) */
export const DEV_VOICE_PHOTO_LETTERS_KEY = 'dev_feature_voice_photo_letters';
