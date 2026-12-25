// 자동 생성 파일: scripts/tts/synth.mjs 또는 scripts/tts/install-human-clips.mjs 가 덮어쓴다. 손으로 고치지 않는다.
// 미리 생성 음성(실제 녹음 또는 Google Cloud TTS) 문장 → 번들 자산. 키는 readText.normalizeSentence 로 맞춘 문장 그대로.
// 비어 있으면(보이스를 아직 고르지 않음) 모든 읽기가 기기 TTS 로 간다.
export type VoiceClipSource = 'human' | 'ai' | null;
export const VOICE_CLIPS_META: {voice: string | null; source: VoiceClipSource; speakingRate: number; count: number} = {
  voice: null,
  source: null,
  speakingRate: 1,
  count: 0,
};

export const VOICE_CLIPS: Record<string, number> = {};
