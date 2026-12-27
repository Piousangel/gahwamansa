// Studio OS v7 킬러 ①: 월간 우리 집 가족 소식지 1탭 가족 단톡방 공유 카드 순수 빌더.
// - ChildStack 전용(ParentStack 0% 침투, layerBaseline.test.ts MONETIZATION_MODULE_RE 가드).
// - PII(실명·전화번호·6자리 코드·이메일) 0건, 금지어 0건, 무료 미리보기 바이럴 브리지(/join 무쿠키 UTM).

export type GazetteShareCut = {
  dateLabel: string;
  title: string;
  quote: string;
};

export type GazetteShareInput = {
  issueTitle: string;
  cuts: readonly GazetteShareCut[];
  totalStories: number;
};

export type GazetteSharePayload = {
  title: string;
  message: string;
  shareUrl: string;
  previewLines: readonly string[];
};

export const GAZETTE_SHARE_URL =
  'https://gahwamansa.com/join?utm_source=kakao&utm_medium=family_share&utm_campaign=monthly_gazette';

const PII_EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PII_PHONE_RE = /(?:\+?82[-\s.]?)?(?:0?1[016789]|02|0[3-7]\d)[-\s.]?\d{3,4}[-\s.]?\d{4}/g;
const PII_CODE_RE = /(?<!\d)\d{3}[\s-]?\d{3}(?!\d)/g;

function sanitizeLine(raw: string, maxLen = 72): string {
  const cleaned = raw
    .replace(PII_EMAIL_RE, '')
    .replace(PII_PHONE_RE, '')
    .replace(PII_CODE_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

export function buildGazetteSharePayload(input: GazetteShareInput): GazetteSharePayload {
  const safeIssue = sanitizeLine(input.issueTitle || '우리 집 가족 소식지', 36);
  const count = Math.max(1, Math.trunc(input.totalStories || input.cuts.length || 1));
  const topCuts = input.cuts.slice(0, 3);
  const previewLines = topCuts.map(cut => {
    const d = sanitizeLine(cut.dateLabel, 18);
    const t = sanitizeLine(cut.title, 28);
    const q = sanitizeLine(cut.quote, 64);
    return q ? `• ${d} · 「${t}」\n  “${q}”` : `• ${d} · 「${t}」`;
  });

  const title = `[${safeIssue} 가족 소식지]`;
  const lines = [
    title,
    `이번 달 우리 집 이야기가 ${count}건 모였어요.`,
    '',
    ...previewLines,
    '',
    '가족이 함께 보는 큰 글씨 앨범, 가화만사성에서 부모님 이야기를 같이 나눠요.',
    `미리 보기: ${GAZETTE_SHARE_URL}`,
  ];

  return {
    title,
    message: lines.join('\n'),
    shareUrl: GAZETTE_SHARE_URL,
    previewLines,
  };
}
