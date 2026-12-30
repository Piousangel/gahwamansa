/**
 * 52주 일요일 구술 이야기 & 16쪽 코튼 한지 책자 전수 카피 정책 검사기.
 * - ParentStack 번들에 금지어 리터럴을 유입하지 않도록 정책 감사 전용 모듈로 분리한다.
 */
export const SUNDAY_FORBIDDEN_WORDS_38: readonly string[] = [
  // 의료 · 인지 훈련 · 노인 낙인 (11)
  '치매',
  '예방',
  '치료',
  '진단',
  '호전',
  '두뇌',
  '뇌 건강',
  '인지 기능',
  '기억력',
  '노인',
  '깜빡',
  // 원격 관찰 · 돌봄/실버 프레임 (7)
  '감시',
  '이상 감지',
  '돌봄',
  '실버',
  '케어',
  '실시간',
  '지켜',
  // 자녀 죄책감 · 스트릭 · 숙제 압박 (14)
  '효도',
  '불효',
  '후회하기 전에',
  '안부',
  '안심',
  '했는지 확인',
  '소식 없음',
  '연속',
  '숙제',
  '매일',
  '못했',
  '미완료',
  '아직',
  '틀렸',
  // 유아화 · 과장 표현 (6)
  '잘하셨어요',
  '귀여워',
  '무조건',
  '평생',
  '1위',
  '효과 보장',
] as const;

export const SUNDAY_EXTRA_FORBIDDEN_TERMS: readonly string[] = [
  '구독',
  '매월',
  '프리뷰',
  '양장본',
  '테스트',
  '수고했어요',
  '응원해요',
] as const;

export interface SundayCopyAuditResult {
  readonly passed: boolean;
  readonly hits: readonly string[];
}

export function auditSundayStoryCopy(text: string): SundayCopyAuditResult {
  const hits: string[] = [];
  for (const word of SUNDAY_FORBIDDEN_WORDS_38) {
    if (text.includes(word)) {
      hits.push(word);
    }
  }
  for (const term of SUNDAY_EXTRA_FORBIDDEN_TERMS) {
    if (text.includes(term)) {
      hits.push(term);
    }
  }
  if (text.includes('!')) {
    hits.push('!');
  }
  if (text.includes('！')) {
    hits.push('！');
  }
  return {
    passed: hits.length === 0,
    hits,
  };
}
