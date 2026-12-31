#!/usr/bin/env node
// 약관·방침·삭제 안내 게시본의 {자리표시}를 값 파일로 채워 게시용 폴더(site 형태)를 만든다.
// 사용: node scripts/render-site.mjs --values values.json --out /경로/site-out [--allow-remaining]
// - 값이 없는 자리표시가 하나라도 남으면 종료 코드 1 (게시 조건 P1: `{` 0건). --allow-remaining 이면 미리보기용으로 통과.
// - 원본(docs/team/legal/publish-drafts/*.html)과 site/는 건드리지 않는다. site/drafts·.well-known 템플릿은 복사하지 않는다.
// - 테스터 신청 페이지(site/join/)는 빈칸이 하나도 없을 때만 내보낸다. 빈칸이 남아도 방침·약관 게시는 막지 않는다(건너뜀으로 보고).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DRAFTS = path.join(ROOT, 'docs/team/legal/publish-drafts');
const SITE = path.join(ROOT, 'site');

// 자리표시 안쪽 글자의 앞부분 → 값 파일 키. 위에서부터 먼저 맞는 것을 쓴다.
export const PLACEHOLDER_KEYS = [
  ['시행일', 'effectiveDate'],
  ['상호', 'bizName'],
  ['대표자 성명', 'ceoName'],
  ['사업자등록번호', 'bizRegNo'],
  ['통신판매업신고번호', 'mailOrderRegNo'],
  ['사업장 주소', 'bizAddress'],
  ['문의 메일', 'contactEmail'],
  ['업무용 전화번호', 'contactPhone'],
  ['SES 발송 기록 보관 기간', 'sesRetention'],
  ['출시 빌드 메뉴 이름', 'appMenuName'],
  ['출시 빌드 버튼 이름', 'appDeleteButtonName'],
  ['출시 빌드와 대조해 확정', 'termsFeatureList'],
  ['카카오톡 실제 메뉴 경로 확인', 'kakaoUnlinkPath'],
  ['실제 메뉴 이름 확인', 'googleUnlinkPath'],
  ['호스팅 확정 시 유지·수정', 'hostingProcessorRow'],
  ['이 안내 페이지', 'hostingVisitorLogNote'],
  ['미국 등 — 국외 이전', 'overseasTransferNote'],
  ['Supabase 로그 저장 국가', 'supabaseLogCountry'],
  // 테스터 신청 페이지(site/join/index.html)
  ['신청서 링크', 'joinFormUrl'],
  ['신청서 서비스 이름', 'joinFormService'],
  ['신청서 보관 나라', 'joinFormCountry'],
  ['감사 방식', 'joinThanks'],
];

const PAGES = [
  ['privacy.html', 'index.html'],
  ['terms.html', 'terms.html'],
  ['delete-account.html', 'delete-account.html'],
];

// site/ 아래 페이지 중 빈칸이 다 채워졌을 때만 게시하는 것(미리보기 옵션이면 빈칸째 만든다).
const OPTIONAL_PAGES = ['join/index.html'];

const escapeHtml = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// 주석·<style> 안의 중괄호는 자리표시가 아니므로 건드리지 않는다.
const SKIP = /<!--[\s\S]*?-->|<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g;
const PLACEHOLDER = /\{[^{}]*\}/g;

// PG 정책 페이지(/refund/, /shipping/, /business/)의 사전 고지 대괄호 자리표시 → values 키 매핑
const POLICY_BRACKET_MAP = [
  ['[사업자등록 및 결제대행사 심사 완료 후 확정 기입 예정]', 'effectiveDate'],
  ['[사업자등록 확정 후 기입 예정]', 'bizName'],
  ['[대표자명 기입 예정]', 'ceoName'],
  ['[개업 승인 후 기입 예정]', 'bizRegNo'],
  ['[통신판매업 신고 완료 후 기입 예정]', 'mailOrderRegNo'],
  ['[사업장 소재지 확정 후 기입 예정]', 'bizAddress'],
  ['[대표 전화번호 개통 후 기입 예정]', 'contactPhone'],
];
const BRACKET_PLACEHOLDER_RE = /\[[^\[\]]*기입 예정\]/g;

export function fillPolicyPlaceholders(html, values) {
  let out = html;
  for (const [token, key] of POLICY_BRACKET_MAP) {
    const rawVal = values[key];
    if (typeof rawVal !== 'string' || rawVal.trim() === '') continue;
    const safe = escapeHtml(rawVal.trim());
    const spanWrapped = `<span class="placeholder">${token}</span>`;
    out = out.split(spanWrapped).join(safe).split(token).join(safe);
  }
  if (typeof values.contactEmail === 'string' && values.contactEmail.trim()) {
    const safeEmail = escapeHtml(values.contactEmail.trim());
    out = out.split('support@gahwamansa.com').join(safeEmail);
  }
  const remaining = out.replace(SKIP, '').match(BRACKET_PLACEHOLDER_RE) || [];
  return { html: out, remaining };
}

export function fillPlaceholders(html, values) {
  const used = new Set();
  let out = '';
  let last = 0;
  const fill = (chunk) =>
    chunk.replace(PLACEHOLDER, (m) => {
      const inner = m.slice(1, -1).trim();
      const hit = PLACEHOLDER_KEYS.find(([prefix]) => inner.startsWith(prefix));
      const v = hit ? values[hit[1]] : undefined;
      if (typeof v !== 'string' || v.trim() === '') return m;
      used.add(hit[1]);
      return escapeHtml(v.trim());
    });
  for (const m of html.matchAll(SKIP)) {
    out += fill(html.slice(last, m.index)) + m[0];
    last = m.index + m[0].length;
  }
  out += fill(html.slice(last));
  // 채운 뒤 결과에서 다시 센다: 값 안에 `{…}`가 들어 있어도 "게시 조건 `{` 0건"에 걸리게 한다.
  const remaining = out.replace(SKIP, '').match(PLACEHOLDER) || [];
  return { html: out, remaining, used };
}

const DOMAIN_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/i;
const PACKAGE_NAME_RE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/i;
const SHA256_RE = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/i;
const HTTPS_URL_RE = /^https:\/\/[^\s"'<>{}]+$/;
const INVITE_HOST_RE = /var HOST = '[^']*';/;
const INVITE_PACKAGE_RE = /var PACKAGE = '[^']*';/;

export function validateValues(values) {
  const errs = [];
  for (const [k, v] of Object.entries(values)) {
    if (typeof v !== 'string') errs.push(`${k}: 문자열이어야 해요`);
  }
  if (typeof values.domain === 'string' && values.domain.trim() && !DOMAIN_RE.test(values.domain.trim()))
    errs.push('domain: 스킴·경로·공백 없이 도메인만(예: gahwamansa.com)');
  if (typeof values.packageName === 'string' && values.packageName.trim() && !PACKAGE_NAME_RE.test(values.packageName.trim()))
    errs.push('packageName: Android 패키지명 형식(예: com.bumojasik.app)');
  if (typeof values.playSigningSha256 === 'string' && values.playSigningSha256.trim() && !SHA256_RE.test(values.playSigningSha256.trim()))
    errs.push('playSigningSha256: AA:BB:… 형식 32바이트(콜론 31개)');
  if (typeof values.joinFormUrl === 'string' && values.joinFormUrl.trim() && !HTTPS_URL_RE.test(values.joinFormUrl.trim()))
    errs.push('joinFormUrl: https:// 로 시작하는 주소만(공백·따옴표 없이)');
  return errs;
}

export function applyInviteConfig(html, values) {
  let out = html;
  const domain = typeof values.domain === 'string' ? values.domain.trim() : '';
  const packageName = typeof values.packageName === 'string' ? values.packageName.trim() : '';
  if (domain) {
    if (!INVITE_HOST_RE.test(out)) {
      throw new Error("c/index.html: HOST 치환 대상(var HOST = '...';)을 찾지 못했어요");
    }
    out = out.replace(INVITE_HOST_RE, () => `var HOST = '${domain}';`);
  }
  if (packageName) {
    if (!INVITE_PACKAGE_RE.test(out)) {
      throw new Error("c/index.html: PACKAGE 치환 대상(var PACKAGE = '...';)을 찾지 못했어요");
    }
    out = out.replace(INVITE_PACKAGE_RE, () => `var PACKAGE = '${packageName}';`);
  }
  const remaining = [];
  if (!domain) {
    remaining.push('domain 미입력 (c/index.html HOST 미지정)');
  } else if (out.includes("'example.test'")) {
    remaining.push("var HOST = 'example.test' (domain 미입력)");
  }
  return { html: out, remaining };
}

// 출력 폴더는 지우고 다시 만든다. 저장소·홈·원본 폴더를 지우지 않도록 막고,
// 이미 있는 폴더는 이 스크립트가 만든 것(.nojekyll 표시)일 때만 지운다.
export function assertSafeOutDir(outDir) {
  const out = path.resolve(outDir);
  const home = process.env.HOME ? path.resolve(process.env.HOME) : null;
  const inside = (a, b) => a === b || a.startsWith(b + path.sep);
  if (out === path.parse(out).root || (home && out === home) || inside(ROOT, out)) {
    throw new Error(`--out 이 너무 넓어요(저장소·홈·루트를 지울 수 있어요): ${out}`);
  }
  if (inside(out, SITE) || inside(out, DRAFTS) || inside(out, path.join(ROOT, 'docs'))) {
    throw new Error(`--out 이 원본 폴더 안이에요: ${out}`);
  }
  if (fs.existsSync(out) && fs.readdirSync(out).length > 0 && !fs.existsSync(path.join(out, '.nojekyll'))) {
    throw new Error(`--out 폴더가 비어 있지 않고 이 스크립트가 만든 폴더도 아니에요: ${out}`);
  }
  return out;
}

export function render({ values, outDir: outDirArg, allowRemaining = false }) {
  const errs = validateValues(values);
  if (errs.length) throw new Error(`값 파일 오류:\n  ${errs.join('\n  ')}`);
  const outDir = assertSafeOutDir(outDirArg);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const report = {};
  for (const [src, dest] of PAGES) {
    const raw = fs.readFileSync(path.join(DRAFTS, src), 'utf8');
    const r = fillPlaceholders(raw, values);
    report[dest] = r.remaining;
    fs.writeFileSync(path.join(outDir, dest), r.html);
    if (src === 'privacy.html') {
      // [H-05] Play Console 처리방침 URL (https://<domain>/privacy 및 /privacy.html) 200 OK 보장
      fs.writeFileSync(path.join(outDir, 'privacy.html'), r.html);
      const privacySubdir = path.join(outDir, 'privacy');
      fs.mkdirSync(privacySubdir, { recursive: true });
      const subHtml = r.html
        .replace(/href="style\.css"/g, 'href="../style.css"')
        .replace(/href="(index|terms|delete-account|privacy|refund|shipping|business)\.html"/g, 'href="../$1.html"')
        .replace(/href="(privacy|terms|refund|shipping|business)\/"/g, 'href="../$1/"');
      fs.writeFileSync(path.join(privacySubdir, 'index.html'), subHtml);
    }
    if (src === 'terms.html') {
      // PG 심사 및 클린 URL (/terms/ 및 /terms.html) 200 OK 보장
      const termsSubdir = path.join(outDir, 'terms');
      fs.mkdirSync(termsSubdir, { recursive: true });
      const subHtml = r.html
        .replace(/href="style\.css"/g, 'href="../style.css"')
        .replace(/href="(index|terms|delete-account|privacy|refund|shipping|business)\.html"/g, 'href="../$1.html"')
        .replace(/href="(privacy|terms|refund|shipping|business)\/"/g, 'href="../$1/"');
      fs.writeFileSync(path.join(termsSubdir, 'index.html'), subHtml);
    }
  }
  const skipped = {};
  for (const rel of OPTIONAL_PAGES) {
    const r = fillPlaceholders(fs.readFileSync(path.join(SITE, rel), 'utf8'), values);
    if (r.remaining.length) skipped[rel] = r.remaining;
    if (r.remaining.length && !allowRemaining) continue;
    const outRelDir = path.dirname(path.join(outDir, rel));
    fs.mkdirSync(outRelDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, rel), r.html);
    // Optional 페이지 디렉터리 동반 정적 자산(예: site/join/join-staging.js) 복사, 테스트 파일 제외
    const srcRelDir = path.dirname(path.join(SITE, rel));
    const entryFile = path.basename(rel);
    for (const dirent of fs.readdirSync(srcRelDir, { withFileTypes: true })) {
      if (dirent.name === entryFile || /\.test\.m?js$/.test(dirent.name)) continue;
      fs.cpSync(path.join(srcRelDir, dirent.name), path.join(outRelDir, dirent.name), {
        recursive: true,
        filter: (p) => !/\.test\.m?js$/.test(p),
      });
    }
  }
  fs.copyFileSync(path.join(SITE, 'style.css'), path.join(outDir, 'style.css'));
  if (fs.existsSync(path.join(SITE, 'img'))) {
    fs.cpSync(path.join(SITE, 'img'), path.join(outDir, 'img'), { recursive: true });
  }
  if (fs.existsSync(path.join(SITE, 'js'))) {
    fs.cpSync(path.join(SITE, 'js'), path.join(outDir, 'js'), {
      recursive: true,
      filter: (p) => !/\.test\.m?js$/.test(p),
    });
  }
  fs.cpSync(path.join(SITE, 'c'), path.join(outDir, 'c'), {
    recursive: true,
    filter: (p) => !p.endsWith('.test.js'),
  });
  if (fs.existsSync(path.join(SITE, 'v'))) {
    // [H-05] 인쇄 책자 음성 QR 웹 엽서(site/v/index.html + site/v/voice-card-core.js + site/v/audio/* + site/v/img/*) 배포 포함
    fs.cpSync(path.join(SITE, 'v'), path.join(outDir, 'v'), {
      recursive: true,
      filter: (p) => !/\.test\.m?js$/.test(p),
    });
  }
  // 토스페이먼츠 PG 심사 필수 정책 디렉터리(/refund/, /shipping/, /business/) 및 루트 .html 별칭 복사·실값 일관 치환
  for (const policyDir of ['refund', 'shipping', 'business']) {
    const srcPolicyDir = path.join(SITE, policyDir);
    if (!fs.existsSync(srcPolicyDir)) continue;
    const dstPolicyDir = path.join(outDir, policyDir);
    fs.cpSync(srcPolicyDir, dstPolicyDir, {
      recursive: true,
      filter: (p) => !/\.test\.m?js$/.test(p),
    });
    const policyIndex = path.join(srcPolicyDir, 'index.html');
    if (fs.existsSync(policyIndex)) {
      const rawPolicyHtml = fs.readFileSync(policyIndex, 'utf8');
      const filled = fillPolicyPlaceholders(rawPolicyHtml, values);
      fs.writeFileSync(path.join(dstPolicyDir, 'index.html'), filled.html);
      if (filled.remaining.length > 0) {
        report[`${policyDir}/index.html`] = filled.remaining;
      }
      const rootAliasHtml = filled.html
        .replace(/href="\.\.\/style\.css"/g, 'href="style.css"')
        .replace(/href="\.\.\/(privacy|terms|refund|shipping|business)\/"/g, 'href="$1/"')
        .replace(/href="\.\.\/(index|terms|delete-account|privacy|refund|shipping|business)\.html"/g, 'href="$1.html"');
      fs.writeFileSync(path.join(outDir, `${policyDir}.html`), rootAliasHtml);
    }
  }
  if (fs.existsSync(path.join(SITE, '404.html'))) {
    fs.copyFileSync(path.join(SITE, '404.html'), path.join(outDir, '404.html'));
  }
  const renderedInvitePath = path.join(outDir, 'c/index.html');
  if (fs.existsSync(renderedInvitePath)) {
    const inviteRes = applyInviteConfig(fs.readFileSync(renderedInvitePath, 'utf8'), values);
    fs.writeFileSync(renderedInvitePath, inviteRes.html);
    if (inviteRes.remaining.length > 0) {
      report['c/index.html'] = inviteRes.remaining;
    }
  }
  fs.writeFileSync(path.join(outDir, '.nojekyll'), '');
  if (typeof values.domain === 'string' && values.domain.trim()) {
    fs.writeFileSync(path.join(outDir, 'CNAME'), `${values.domain.trim()}\n`);
  }
  if (typeof values.playSigningSha256 === 'string' && values.playSigningSha256.trim()) {
    const dir = path.join(outDir, '.well-known');
    fs.mkdirSync(dir, { recursive: true });
    const links = [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: (typeof values.packageName === 'string' && values.packageName.trim()) || 'com.bumojasik.app',
          sha256_cert_fingerprints: [values.playSigningSha256.trim()],
        },
      },
    ];
    fs.writeFileSync(path.join(dir, 'assetlinks.json'), JSON.stringify(links, null, 2) + '\n');
  }
  const total = Object.values(report).reduce((n, a) => n + a.length, 0);
  return { report, skipped, total, ok: total === 0 || allowRemaining };
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMainModule()) {
  const args = process.argv.slice(2);
  const get = (k) => {
    const i = args.indexOf(k);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const valuesPath = get('--values');
  const outDir = get('--out');
  if (!valuesPath || !outDir) {
    console.error('사용: node scripts/render-site.mjs --values values.json --out <폴더> [--allow-remaining]');
    process.exit(2);
  }
  const values = JSON.parse(fs.readFileSync(valuesPath, 'utf8'));
  let res;
  try {
    res = render({ values, outDir: path.resolve(outDir), allowRemaining: args.includes('--allow-remaining') });
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
  for (const [page, left] of Object.entries(res.report)) {
    console.log(`${page}: 남은 자리표시 ${left.length}건`);
    left.forEach((m) => console.log(`   ${m.slice(0, 70)}${m.length > 70 ? '…' : ''}`));
  }
  for (const [page, left] of Object.entries(res.skipped)) {
    const how = args.includes('--allow-remaining') ? '미리보기라 빈칸째 만듦' : '게시 안 함';
    console.log(`${page}: 빈칸 ${left.length}건 → ${how} (신청 페이지는 다 채워졌을 때만 올려요)`);
    left.forEach((m) => console.log(`   ${m.slice(0, 70)}${m.length > 70 ? '…' : ''}`));
  }
  if (!res.ok) {
    console.error(`게시 불가: 자리표시 ${res.total}건이 남았어요 (값 파일에 채워 주세요).`);
    process.exit(1);
  }
  console.log(`완료 → ${outDir}${res.total ? ' (미리보기: 자리표시 남음)' : ''}`);
}
