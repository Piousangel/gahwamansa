// 미리 생성 음성 찾기(DECISIONS 11-19 "미리 생성 음성 빌드 1에 넣음" + B안 Phase B1 실제 녹음 분리). React·네이티브를 모른다.
// 문장(readText.splitSentences 결과) → 번들 자산 번호. 없으면 null → audioCore 가 기기 TTS 로 읽는다.
// 자산 목록은 scripts/tts/synth.mjs(source: 'ai') 또는 scripts/tts/install-human-clips.mjs(source: 'human')가 voiceClips.generated.ts 로 만든다.
import {normalizeSentence} from './readText';
import {VOICE_CLIPS, VOICE_CLIPS_META, type VoiceClipSource} from './voiceClips.generated';

let table: Record<string, number | string> = VOICE_CLIPS;
let source: VoiceClipSource = VOICE_CLIPS_META.source;

export function lookupClip(sentence: string): number | string | null {
  return table[normalizeSentence(sentence)] ?? null;
}

/** 미리 생성 음성이 하나라도 있는가(실제 녹음 + AI 합성 모두 포함) */
export function hasVoiceClips(): boolean {
  return Object.keys(table).length > 0;
}

/** 현재 번들된 미리 생성 음성의 출처('human' | 'ai' | null) */
export function voiceClipSource(): VoiceClipSource {
  return hasVoiceClips() ? source : null;
}

/** AI가 합성한 미리 생성 음성이 있는가(실제 오너/성우 녹음 source='human' 일 때는 AI 목소리 오고지 방지) */
export function hasAiVoiceClips(): boolean {
  return hasVoiceClips() && source === 'ai';
}

/** 테스트용: 문장 → 자산 표와 출처를 바꾼다(null 이면 생성 파일로 되돌림, 출처 생략 시 기존 AI 테스트 호환을 위해 'ai') */
export function setVoiceClipsForTest(next: Record<string, number | string> | null, nextSource?: VoiceClipSource) {
  if (next === null) {
    table = VOICE_CLIPS;
    source = VOICE_CLIPS_META.source;
    return;
  }
  table = next;
  source = nextSource !== undefined ? nextSource : Object.keys(next).length > 0 ? 'ai' : null;
}
