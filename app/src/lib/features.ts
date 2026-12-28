// Stage A 기능 게이트 (FAMILY-ARCHIVE-BIBLE.md §2.2 정본 — 구형 fiveSteps 완전 제거).
export type FeatureName =
  | 'livingFrame'
  | 'sundayInterview'
  | 'hearingMode'
  | 'dreamFrame'
  | 'annualBook'
  | 'familyLetterHome'
  | 'voicePhotoLetters';

type Flags = Record<FeatureName, boolean>;

export const FEATURE_DEFAULTS: Readonly<Flags> = Object.freeze({
  livingFrame: true,
  sundayInterview: true,
  hearingMode: true,
  dreamFrame: true,
  annualBook: true,
  familyLetterHome: true,
  voicePhotoLetters: false,
});

let flags: Flags = {...FEATURE_DEFAULTS};
const listeners = new Set<() => void>();

export function isFeatureOn(name: FeatureName): boolean {
  return flags[name];
}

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

export function resetFeaturesForTest() {
  flags = {...FEATURE_DEFAULTS};
  listeners.forEach(l => l());
}

export const DEV_VOICE_PHOTO_LETTERS_KEY = 'dev_feature_voice_photo_letters';
