// 외부 안드로이드 테스터 모집·온보딩·14일 운영 실행 패키지 자동 검증(12-21).
// 보호하는 것:
//   1) docs/team/marketing/2026-12-21-external-tester-kit.md 의 모든 발송/게시 문안(ext:* 블록)이 존재하고 비어 있지 않다.
//   2) 대괄호 버튼 이름 [이름]이 모두 실제 앱 문구(app/src/copy/copy.ko.json) 또는 Play 화면 말 목록 중 하나다.
//   3) 마케팅 가드레일 금지어(guardrails.md §1)·앱 공통 금지어(copyBan BANNED_EVERYWHERE)·미검증 시간 약속(20번 12-13 결정)이 없다.
//   4) 공개/외부 모집 문안에 필수 법률·정책 고지(만 19세 이상·30일 파기·돈/선물 없음·리뷰/별점 금지·국외 이전·거부권·이중 동의)가 빠지지 않는다.
//   5) 개인정보·연락처·비밀값·금지 채널이 문안에 섞이지 않고, 기존 2026-12-16-tester-family-kit.md 마커(kit:*·card)와 겹치지 않는다.
import {copy} from '../src/copy/copy';

declare const __dirname: string;
const fs: {readFileSync(f: string, e: 'utf8'): string} = require('fs');
const path: {join(...p: string[]): string} = require('path');

const ROOT = path.join(__dirname, '..', '..');
const KIT_PATH = 'docs/team/marketing/2026-12-21-external-tester-kit.md';
const KIT = fs.readFileSync(path.join(ROOT, KIT_PATH), 'utf8');

function values(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') {
    out.push(v);
  } else if (Array.isArray(v)) {
    v.forEach(x => values(x, out));
  } else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      if (!k.startsWith('_')) {
        values(x, out);
      }
    }
  }
  return out;
}

const APP_STRINGS = new Set(values(copy));
// Google Play 화면 말(우리 빌드 밖) 및 2026-12-21 이전 역사적 테스터 키트 문안 아카이브 라벨
const PLAY_LABELS = ['테스터 되기', '설치', '코스 보기', '떠올려 보기', '둘 중 고르기', '낱말 쓰기'];

const BLOCK_NAMES = [
  'ext:cafe-dm',
  'ext:community-post',
  'ext:exchange-post',
  'ext:exchange-reply',
  'ext:cross-team-optin',
  'ext:solo-mail',
  'ext:checkin-d3',
  'ext:survey-d7',
  'ext:survey-d14',
] as const;

type BlockName = (typeof BLOCK_NAMES)[number];

function extractBlock(md: string, name: BlockName): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<!-- ${escaped}:start -->\\s*\`\`\`\\n([\\s\\S]*?)\\n\`\`\`\\s*<!-- ${escaped}:end -->`, 'g');
  const matches = [...md.matchAll(re)];
  if (matches.length !== 1) {
    throw new Error(`블록 ${name} 개수가 1이 아님: ${matches.length}`);
  }
  return matches[0][1].trim();
}

const BLOCKS = Object.fromEntries(BLOCK_NAMES.map(name => [name, extractBlock(KIT, name)])) as Record<BlockName, string>;
const BLOCK_ENTRIES = BLOCK_NAMES.map(name => [name, BLOCKS[name]] as const);
const labels = (text: string) => [...text.matchAll(/\[([^\]\n]+)\]/g)].map(m => m[1]);

test('외부 테스터 키트의 모든 문안 블록(9종)이 존재하고 기존 가족 쌍 키트 마커와 겹치지 않는다', () => {
  for (const [, text] of BLOCK_ENTRIES) {
    expect(text.length).toBeGreaterThan(80);
  }
  expect(KIT).not.toMatch(/<!-- (?:kit:ask|kit:mail|card):start -->/);
});

test('대괄호 버튼 이름은 모두 앱 문구 또는 Play 화면 말 중 하나다', () => {
  const allowed = (l: string) => APP_STRINGS.has(l) || PLAY_LABELS.includes(l);
  const bad = BLOCK_ENTRIES.flatMap(([n, t]) => labels(t).filter(l => !allowed(l)).map(l => `${n}: [${l}]`));
  expect(bad).toEqual([]);
  // 빈 목록 헛통과 방지: 온보딩 메일·교환 모집글에 실제 앱 버튼 대조가 충분히 들어 있어야 한다
  expect(labels(BLOCKS['ext:solo-mail']).length).toBeGreaterThanOrEqual(15);
  expect(labels(BLOCKS['ext:exchange-post']).length).toBeGreaterThanOrEqual(8);
  // 미연결 부모님 설정(!linked, ParentSettings.tsx)에는 [모두 지우기] 행이 렌더링되지 않으므로 solo-mail 에서 안내하면 안 된다
  expect(labels(BLOCKS['ext:solo-mail'])).not.toContain('모두 지우기');
  expect(BLOCKS['ext:solo-mail']).not.toContain('[모두 지우기]');
});

test('모든 문안 블록에 가드레일 금지어·앱 공통 금지어·판단어·미검증 시간 약속이 없고 AI 표기가 단일 기준과 맞는다', () => {
  // guardrails.md §1(=site/join/page.test.js · handoutButtons.test.ts 와 같은 목록)
  const bannedWords = [
    '효도', '불효', '후회하기 전에', '안부', '안심', '실시간', '지켜', '했는지 확인', '소식 없음', '연속',
    '치매', '두뇌', '뇌 건강', '인지 기능', '기억력', '노인', '깜빡', '잘하셨어요', '숙제', '귀여워',
    '무조건', '평생', '1위', '효과 보장', '돌봄', '실버', '케어',
  ];
  // copyBan.test.ts BANNED_EVERYWHERE + storeCopyJudge.test.ts 판단어 + 20번 12-13 결정(하루 몇 분 시간 약속 금지)
  const bannedPatterns = [
    /아직/,
    /못 ?했/,
    /미완료/,
    /\d+일째/,
    /틀렸/,
    /치매|치료|예방/,
    /취향|좋아하시|알아서|마음 ?가는/,
    /하루\s*\d/,
    /하루\s*몇\s*분/,
  ];
  const hits = BLOCK_ENTRIES.flatMap(([n, t]) => [
    ...bannedWords.filter(w => t.includes(w)).map(w => `${n}: 금지어 '${w}'`),
    ...bannedPatterns.filter(re => re.test(t)).map(re => `${n}: 패턴 ${re}`),
  ]);
  expect(hits).toEqual([]);
  // guardrails.md §3: AI 표기는 앱 안·밖 모두 'AI가 만든 그림' 하나로 통일한다
  const badAi = BLOCK_ENTRIES.filter(([, t]) => /AI/.test(t.split('AI가 만든 그림').join(''))).map(([n]) => n);
  expect(badAi).toEqual([]);
  expect(BLOCKS['ext:cafe-dm']).toContain('AI가 만든 그림');
  expect(BLOCKS['ext:community-post']).toContain('AI가 만든 그림');
});

test('외부 모집 문안(커뮤니티·교환·타팀 이중 동의)은 필수 법률·정책 고지를 모두 담는다', () => {
  const recruitment: BlockName[] = ['ext:community-post', 'ext:exchange-post', 'ext:cross-team-optin'];
  for (const name of recruitment) {
    const t = BLOCKS[name];
    expect(t).toMatch(/만 19세 이상/);
    expect(t).toMatch(/광고나 홍보에 쓰지 않아요/);
    expect(t).toMatch(/30일 안에 지워요/);
    expect(t).toMatch(/돈이나 선물은 따로 드리지 않아요/);
    expect(t).toMatch(/리뷰나 별점은 부탁드리지 않아요/);
    expect(t).toMatch(/Google 설문지/);
    expect(t).toMatch(/신청서를 내면 답이 인터넷으로 미국 등 Google 데이터센터가 있는 나라의 서버에 옮겨져, 지우는 때까지 보관돼요/);
    expect(t).toMatch(/초대해 드릴 수 없어요/);
    expect(t).toContain('{모집 페이지 링크}');
  }
  // 카페 운영진 쪽지에도 비상업·성인·무보상·파기·국외 보관/미동의 안내가 있어야 한다
  const dm = BLOCKS['ext:cafe-dm'];
  expect(dm).toMatch(/만 19세 이상/);
  expect(dm).toMatch(/30일 안에 지워요/);
  expect(dm).toMatch(/돈이나 선물은 따로 드리지 않아요/);
  expect(dm).toMatch(/리뷰나 별점은 부탁드리지 않아요/);
  expect(dm).toMatch(/미국 등 Google 서버 보관/);
  expect(dm).toMatch(/미동의 시 미신청 가능/);
  // 타팀 공동 묶음·몽망이 후속은 명단 무단 이관 금지 및 별도 이중 동의를 명시해야 한다
  const cross = BLOCKS['ext:cross-team-optin'];
  expect(cross).toMatch(/명단을 옮겨 쓰는 것은 아니며/);
  expect(cross).toMatch(/직접 동의/);
});

test('발송·게시 문안별 필수 자리표시와 사후 안내 고지가 빠져 있지 않다', () => {
  const requiredPlaceholders: Record<BlockName, string[]> = {
    'ext:cafe-dm': ['{카페 이름}', '{모집 페이지 링크}', '{문의 메일}'],
    'ext:community-post': ['{모집 페이지 링크}', '{문의 메일}'],
    'ext:exchange-post': ['{모집 페이지 링크}', '{문의 메일}'],
    'ext:exchange-reply': ['{상대 앱 이름}', '{테스트 참여 링크}'],
    'ext:cross-team-optin': ['{모집 페이지 링크}', '{문의 메일}'],
    'ext:solo-mail': ['{테스트 참여 링크}', '{문의 메일}'],
    'ext:checkin-d3': ['{테스트 참여 링크}', '{문의 메일}'],
    'ext:survey-d7': ['{수정 요약}', '{중간 설문 링크}', '{문의 메일}'],
    'ext:survey-d14': ['{종료 설문 링크}', '{문의 메일}'],
  };
  const missing = BLOCK_NAMES.flatMap(name =>
    requiredPlaceholders[name].filter(p => !BLOCKS[name].includes(p)).map(p => `${name}: 누락 ${p}`),
  );
  expect(missing).toEqual([]);
  // 온보딩·중간·종료 메일도 리뷰/별점 요청 금지 및 파기 안내를 유지해야 한다
  expect(BLOCKS['ext:solo-mail']).toMatch(/리뷰나 별점은 부탁드리지 않아요/);
  expect(BLOCKS['ext:solo-mail']).toMatch(/30일 안에 지워요/);
  expect(BLOCKS['ext:survey-d7']).toMatch(/리뷰나 별점은 부탁드리지 않아요/);
  expect(BLOCKS['ext:survey-d14']).toMatch(/리뷰나 별점은 부탁드리지 않아요/);
  expect(BLOCKS['ext:survey-d14']).toMatch(/30일 안에/);
});

test('문안 블록에 개인정보·하드코딩 주소·금지 채널이 들어 있지 않다', () => {
  // 허용되는 유일한 고정 URL 은 Google 공식 개인정보 문의처뿐(15번 §3-1, 스킴 포함/미포함 모두 허용)
  const ALLOWED_URL_RE = /(?:https?:\/\/)?support\.google\.com\/policies\/troubleshooter\/2990837/gi;
  const forbidden = [
    /010[-\s]?\d{3,4}[-\s]?\d{4}/,
    /[\w.+-]+@[\w-]+\.[\w.-]+/, // 실제 메일 주소 금지({문의 메일} 자리표시 사용)
    /https?:\/\//i, // 스킴 있는 하드코딩 주소 금지({모집 페이지 링크}·{테스트 참여 링크} 등 자리표시 사용)
    /\b(?:[a-z0-9-]+\.)+(?:com|kr|net|org|gle|ly|me|io|app|co|gg)\b/i, // 스킴 없는 도메인·단축 URL 우회 차단
    /docs\.google\.com\/forms/i,
    /클리앙|유료\s*대행|크몽/,
  ];
  const findForbidden = (t: string) => {
    const cleaned = t.replace(ALLOWED_URL_RE, '');
    return forbidden.filter(re => re.test(cleaned));
  };
  const hits = BLOCK_ENTRIES.flatMap(([n, t]) => findForbidden(t).map(re => `${n}: ${re}`));
  expect(hits).toEqual([]);
  // 헛통과 방지: 스킴 없는 하드코딩 주소는 차단되고, 허용된 Google 문의처(스킴 유무)는 통과한다
  expect(findForbidden('문의 support.google.com/policies/troubleshooter/2990837')).toEqual([]);
  expect(findForbidden('문의 https://support.google.com/policies/troubleshooter/2990837')).toEqual([]);
  for (const leaked of ['gahwamansa.com/join', 'forms.gle/abc123', 'play.google.com/store', 'open.kakao.com/o/test']) {
    expect(findForbidden(`신청: ${leaked}`).length).toBeGreaterThan(0);
  }
});

test('B안 Phase B4-A 가치 정합화: 외부 모집·온보딩 문안에 가족 편지·큰 글씨·카톡 초대 링크·결제 유도 없음이 과장 없이 반영되어 있다', () => {
  expect(BLOCKS['ext:cafe-dm']).toMatch(/가족의 따뜻한 편지/);
  expect(BLOCKS['ext:cafe-dm']).toMatch(/큰 글씨/);
  expect(BLOCKS['ext:cafe-dm']).toMatch(/결제 유도/);
  expect(BLOCKS['ext:community-post']).toMatch(/가족의 따뜻한 편지/);
  expect(BLOCKS['ext:community-post']).toMatch(/카톡 초대 링크/);
  expect(BLOCKS['ext:community-post']).toMatch(/주간 우리 집 앨범 카드/);
  expect(BLOCKS['ext:exchange-post']).toContain('[크게 듣기]');
  expect(BLOCKS['ext:solo-mail']).toContain('[크게 듣기]');
});
