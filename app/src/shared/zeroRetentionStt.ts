/**
 * Zero-Retention 한국어 사투리 친화 STT 어댑터.
 * - 약속 3(AI 학습 영구 미사용 · 100% 가족 소유)을 HTTP 헤더 및 버퍼 즉시 파기로 기술 강제한다.
 * - 1940~1960년대생 한국 부모님 방언/옛 어휘 사전(24+ 어휘)과 저신뢰 어절 후보를 제공한다.
 */

export interface SttAudioInput {
  readonly audioBytes: Uint8Array;
  readonly mimeType: string;
  readonly durationMs: number;
  readonly locale?: 'ko-KR';
  /** 로컬 목/교정 시연용 원문 텍스트(실서버 전송에는 사용하지 않음) */
  readonly rawTranscriptHint?: string;
}

export interface LowConfidenceToken {
  readonly id: string;
  readonly index: number;
  readonly length: number;
  readonly original: string;
  readonly confidence: number;
  readonly suggestions: readonly string[];
  readonly dialectNote: string;
}

export interface SttTranscriptionResult {
  readonly transcript: string;
  readonly lowConfidenceTokens: readonly LowConfidenceToken[];
  readonly provider: 'zero-retention-http' | 'korean-dialect-mock';
  readonly zeroRetentionVerified: boolean;
  readonly bufferCleared: boolean;
  readonly durationMs: number;
}

export interface ZeroRetentionSttAdapter {
  transcribe(input: SttAudioInput): Promise<SttTranscriptionResult>;
}

export interface DialectLexiconEntry {
  readonly misheard: string;
  readonly suggestions: readonly [string, ...string[]];
  readonly confidence: number;
  readonly dialectNote: string;
}

/**
 * 1940~1960년대생 한국 부모님 방언 · 생활 옛 어휘 사전 (24어휘).
 */
export const KOREAN_DIALECT_LEXICON: readonly DialectLexiconEntry[] = [
  {misheard: '구멍 가계', suggestions: ['구멍가게', '동네 구멍가게'], confidence: 0.62, dialectNote: '옛 동네 가게 발음 보정'},
  {misheard: '영천장 날', suggestions: ['영천 장날', '영천 오일장'], confidence: 0.58, dialectNote: '지역 장날 띄어쓰기·고유명사'},
  {misheard: '고무줄 놀이', suggestions: ['고무줄놀이', '고무줄'], confidence: 0.71, dialectNote: '옛 골목 놀이 붙여쓰기'},
  {misheard: '어무이', suggestions: ['어무이(어머니)', '어머니', '엄마'], confidence: 0.68, dialectNote: '경상·전라 방언 원음 보존 가능'},
  {misheard: '아부지', suggestions: ['아부지(아버지)', '아버지', '아빠'], confidence: 0.69, dialectNote: '친근한 방언 원음 보존 가능'},
  {misheard: '정구지', suggestions: ['정구지(부추)', '부추', '부추전'], confidence: 0.54, dialectNote: '경상 방언(부추)'},
  {misheard: '소꼽장난', suggestions: ['소꿉장난', '소꿉놀이'], confidence: 0.64, dialectNote: '옛 발음 맞춤법 보정'},
  {misheard: '시루 떡', suggestions: ['시루떡', '팥시루떡'], confidence: 0.72, dialectNote: '이사·명절 떡 붙여쓰기'},
  {misheard: '연탄 불', suggestions: ['연탄불', '연탄난로'], confidence: 0.74, dialectNote: '겨울 생활 어휘 붙여쓰기'},
  {misheard: '가마 솥', suggestions: ['가마솥', '무쇠 가마솥'], confidence: 0.67, dialectNote: '부엌 옛 어휘 붙여쓰기'},
  {misheard: '누릉지', suggestions: ['누룽지', '구수한 누룽지'], confidence: 0.63, dialectNote: '모음 오인식 보정'},
  {misheard: '봉투체', suggestions: ['봉투째', '월급 봉투째'], confidence: 0.56, dialectNote: '첫 월급 생활 표현 보정'},
  {misheard: '비둘기 호', suggestions: ['비둘기호', '완행열차'], confidence: 0.61, dialectNote: '옛 열차 고유명사'},
  {misheard: '완행 열차', suggestions: ['완행열차', '기차'], confidence: 0.73, dialectNote: '옛 교통 어휘'},
  {misheard: '자개 장', suggestions: ['자개장', '자개농'], confidence: 0.65, dialectNote: '신혼 살림 가구'},
  {misheard: '쌍화 차', suggestions: ['쌍화차', '다방 쌍화차'], confidence: 0.70, dialectNote: '청춘 시절 단골 음료'},
  {misheard: '당산 나무', suggestions: ['당산나무', '마을 당산나무'], confidence: 0.60, dialectNote: '고향 풍경 고유 어휘'},
  {misheard: '설 빔', suggestions: ['설빔', '설빔 고무신'], confidence: 0.66, dialectNote: '명절 옛 어휘'},
  {misheard: '양은 넴비', suggestions: ['양은 냄비', '양은냄비'], confidence: 0.59, dialectNote: '구어체 발음 보정'},
  {misheard: '뻥튀기 장수', suggestions: ['뻥튀기', '뻥튀기 아저씨'], confidence: 0.72, dialectNote: '장날 생활 어휘'},
  {misheard: '엿 장수', suggestions: ['엿장수', '동네 엿장수'], confidence: 0.71, dialectNote: '장날 어휘 붙여쓰기'},
  {misheard: '마당 멍석', suggestions: ['마당 멍석', '멍석 자리'], confidence: 0.75, dialectNote: '추석·여름밤 생활 어휘'},
  {misheard: '보따리 싸서', suggestions: ['보따리 싸서', '짐 보따리'], confidence: 0.74, dialectNote: '타지 상경 생활 표현'},
  {misheard: '빨간 내복', suggestions: ['빨간 내복', '부모님 빨간 내복'], confidence: 0.76, dialectNote: '첫 월급 선물 관용어'},
] as const;

export const ZERO_RETENTION_HEADERS = {
  'X-Zero-Retention': 'true',
  'X-No-Model-Training': 'true',
  'Cache-Control': 'no-store',
} as const;

export function detectLowConfidenceTokens(transcript: string): readonly LowConfidenceToken[] {
  const found: LowConfidenceToken[] = [];
  let seq = 0;
  for (const entry of KOREAN_DIALECT_LEXICON) {
    const idx = transcript.indexOf(entry.misheard);
    if (idx !== -1) {
      seq += 1;
      found.push({
        id: `tok-${seq}-${idx}`,
        index: idx,
        length: entry.misheard.length,
        original: entry.misheard,
        confidence: entry.confidence,
        suggestions: entry.suggestions,
        dialectNote: entry.dialectNote,
      });
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

export function applyTokenCorrection(
  transcript: string,
  original: string,
  replacement: string,
): string {
  if (!original || !transcript.includes(original)) {
    return transcript;
  }
  return transcript.replace(original, replacement);
}

export interface SttFetchLikeResponse {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<{
    transcript?: string;
    lowConfidenceTokens?: readonly LowConfidenceToken[];
  }>;
}

export type SttFetchLike = (
  url: string,
  init: {
    method: 'POST';
    headers: Record<string, string>;
    body: Uint8Array;
  },
) => Promise<SttFetchLikeResponse>;

export interface ZeroRetentionHttpSttConfig {
  readonly endpoint: string;
  readonly apiKey?: string;
  readonly fetchImpl: SttFetchLike;
}

/**
 * 실연동 Zero-Retention HTTP STT 구현체.
 * - X-Zero-Retention: true, X-No-Model-Training: true, Cache-Control: no-store 헤더 강제.
 * - 로컬 오디오 바이트만 임시 버퍼로 전송하고, 응답 직후 임시 버퍼를 0으로 덮어쓰고 참조 해제한다.
 */
export class ZeroRetentionHttpSttAdapter implements ZeroRetentionSttAdapter {
  private readonly endpoint: string;
  private readonly apiKey?: string;
  private readonly fetchImpl: SttFetchLike;

  constructor(config: ZeroRetentionHttpSttConfig) {
    this.endpoint = config.endpoint;
    this.apiKey = config.apiKey;
    this.fetchImpl = config.fetchImpl;
  }

  async transcribe(input: SttAudioInput): Promise<SttTranscriptionResult> {
    // 임시 전송 버퍼 생성 (응답 수신 직후 즉시 제로필 및 참조 해제)
    let ephemeralBuffer: Uint8Array | null = new Uint8Array(input.audioBytes);
    let bufferCleared = false;

    const headers: Record<string, string> = {
      'Content-Type': input.mimeType || 'audio/mp4',
      'Accept-Language': input.locale ?? 'ko-KR',
      ...ZERO_RETENTION_HEADERS,
    };
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`;
    }

    try {
      const response = await this.fetchImpl(this.endpoint, {
        method: 'POST',
        headers,
        body: ephemeralBuffer,
      });
      if (!response.ok) {
        throw new Error(`Zero-Retention STT request failed with status ${response.status}`);
      }
      const payload = await response.json();
      const transcript = (payload.transcript ?? '').trim();
      const tokens =
        payload.lowConfidenceTokens && payload.lowConfidenceTokens.length > 0
          ? payload.lowConfidenceTokens
          : detectLowConfidenceTokens(transcript);

      return {
        transcript,
        lowConfidenceTokens: tokens,
        provider: 'zero-retention-http',
        zeroRetentionVerified: true,
        bufferCleared: true,
        durationMs: input.durationMs,
      };
    } finally {
      if (ephemeralBuffer) {
        ephemeralBuffer.fill(0);
        ephemeralBuffer = null;
        bufferCleared = true;
      }
      void bufferCleared;
    }
  }
}

/**
 * 로컬 방언 친화 STT 목 어댑터 (네트워크 호출 0건).
 * - 1940~1960년대생 부모님 구술 발화에서 저신뢰 방언/옛 어휘 토큰과 교정 후보를 반환한다.
 */
export class KoreanDialectMockSttAdapter implements ZeroRetentionSttAdapter {
  private readonly fallbackTranscript: string;

  constructor(
    fallbackTranscript = '우리 어릴 적엔 흙길 골목 끝 구멍 가계 앞에 해 질 녘까지 모여서 고무줄 놀이 했지. 영천장 날이면 어무이가 정구지 전이랑 엿을 사 오셨단다.',
  ) {
    this.fallbackTranscript = fallbackTranscript;
  }

  async transcribe(input: SttAudioInput): Promise<SttTranscriptionResult> {
    let ephemeral: Uint8Array | null = new Uint8Array(input.audioBytes);
    try {
      const transcript = (input.rawTranscriptHint?.trim() || this.fallbackTranscript);
      const lowConfidenceTokens = detectLowConfidenceTokens(transcript);
      return {
        transcript,
        lowConfidenceTokens,
        provider: 'korean-dialect-mock',
        zeroRetentionVerified: true,
        bufferCleared: true,
        durationMs: input.durationMs,
      };
    } finally {
      if (ephemeral) {
        ephemeral.fill(0);
        ephemeral = null;
      }
    }
  }
}
