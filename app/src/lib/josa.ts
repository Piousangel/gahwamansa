// 한국어 받침 조사 자동 처리 (FAMILY-ARCHIVE-BIBLE.md §3.2 정본 + 기존 objectParticle/fillObject 호환).
const HANGUL_START = 0xac00;
const HANGUL_END = 0xd7a3;

/** 마지막 글자에 받침이 있나. 한글 완성형으로 끝나지 않으면 null */
export function hasBatchim(word: string): boolean | null {
  const trimmed = word.normalize('NFC').trim();
  if (trimmed.length === 0) {
    return null;
  }
  const code = trimmed.charCodeAt(trimmed.length - 1);
  if (code < HANGUL_START || code > HANGUL_END) {
    return null;
  }
  return (code - HANGUL_START) % 28 > 0;
}

/** 기존 API 호환 별칭 */
export const hasFinalConsonant = hasBatchim;

/** 친근한 이름 접미: 받침 있으면 '이' 부착 (수진 -> 수진이, 민수 -> 민수) */
export function withFriendlyName(name: string): string {
  const trimmed = name.normalize('NFC').trim();
  const batchim = hasBatchim(trimmed);
  if (batchim === true) {
    return `${trimmed}이`;
  }
  return trimmed;
}

/** 대상 표시: 수진 -> 수진이에게, 민수 -> 민수에게, 큰사위 -> 큰사위에게 */
export function toRecipientLabel(name: string, useFriendlySuffix: boolean): string {
  const base = useFriendlySuffix ? withFriendlyName(name) : name.normalize('NFC').trim();
  return `${base}에게`;
}

/** 주격 조사: 수진 -> 수진이가, 민수 -> 민수가, 엄마 -> 엄마가 */
export function withSubjectParticle(name: string, useFriendlySuffix: boolean): string {
  const base = useFriendlySuffix ? withFriendlyName(name) : name.normalize('NFC').trim();
  const batchim = hasBatchim(base);
  if (batchim === null) {
    return base;
  }
  return `${base}${batchim ? '이' : '가'}`;
}

/** 목적격 조사 '을'·'를'. 판정할 수 없으면 null */
export function objectParticle(word: string): '을' | '를' | null {
  const f = hasBatchim(word);
  return f === null ? null : f ? '을' : '를';
}

/**
 * 문장 틀의 {값}{을를} 자리를 채운다.
 * 예: fillObject('사진 보고 {떠올린 것}{을를} 떠올리셨어요', '떠올린 것', '누룽지')
 */
export function fillObject(template: string, slot: string, value: string): string | null {
  const p = objectParticle(value);
  if (p === null) {
    return null;
  }
  return template.split(`{${slot}}{을를}`).join(`${value.normalize('NFC').trim()}${p}`);
}
