/**
 * 가화만사성 v5.0 보이스 계층 AI 고지 계약 및 AAC-LC (.m4a) 범용 오디오 규격.
 * - 실제 자녀 육성(real-child) 최우선: AI 고지 배지 미표시.
 * - Tier 2 실시간 합성(Supertonic 3) 재생 시 항상 한국어 AI 고지 문구를 명시한다.
 */
export type VoicePlaybackKind =
  | 'real-child'
  | 'tier1-studio'
  | 'tier2-supertonic'
  | 'system-fallback';

export const AI_DISCLOSURE_LABEL = 'AI 목소리로 대신 읽어 드려요' as const;

export const AUDIO_CODEC_SPEC = {
  codec: 'AAC-LC',
  extension: '.m4a',
  mimeType: 'audio/mp4',
  bitrateKbps: 64,
} as const;

export interface AiDisclosureContract {
  readonly aiDisclosure: boolean;
  readonly disclosureLabel?: string;
}

export function getAiDisclosureForKind(kind: VoicePlaybackKind): AiDisclosureContract {
  if (kind === 'tier2-supertonic') {
    return {
      aiDisclosure: true,
      disclosureLabel: AI_DISCLOSURE_LABEL,
    };
  }
  return {aiDisclosure: false};
}

/**
 * Android · iOS 범용 코덱 AAC-LC (.m4a) 경로 여부를 확인한다.
 * 쿼리 문자열이 붙은 서명 URL도 안전하게 판별한다.
 */
export function isAacM4aUri(uri: string | null | undefined): boolean {
  if (typeof uri !== 'string') {
    return false;
  }
  const clean = uri.trim().split(/[?#]/)[0] ?? '';
  return clean.toLowerCase().endsWith(AUDIO_CODEC_SPEC.extension);
}
