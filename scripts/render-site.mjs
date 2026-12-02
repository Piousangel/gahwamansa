#!/usr/bin/env node
// 약관·방침·삭제 안내 게시본의 {자리표시}를 값 파일로 채워 게시용 폴더(site 형태)를 만든다.
// 사용: node scripts/render-site.mjs --values values.json --out /경로/site-out [--allow-remaining]
// - 값이 없는 자리표시가 하나라도 남으면 종료 코드 1 (게시 조건 P1: `{` 0건). --allow-remaining 이면 미리보기용으로 통과.
// - 원본(docs/team/legal/publish-drafts/*.html)과 site/는 건드리지 않는다. site/drafts·.well-known 템플릿은 복사하지 않는다.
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
];

const PAGES = [
  ['privacy.html', 'index.html'],
  ['terms.html', 'terms.html'],
  ['delete-account.html', 'delete-account.html'],
];

const escapeHtml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// 주석·<style> 안의 중괄호는 자리표시가 아니므로 건드리지 않는다.
const SKIP = /<!--[\s\S]*?-->|<style[\s\S]*?<\/style>/g;
const PLACEHOLDER = /\{[^{}]*\}/g;

export function fillPlaceholders(html, values) {
  const used = new Set();
  const remaining = [];
  let out = '';
  let last = 0;
  const fill = (chunk) =>
    chunk.replace(PLACEHOLDER, (m) => {
      const inner = m.slice(1, -1).trim();
      const hit = PLACEHOLDER_KEYS.find(([prefix]) => inner.startsWith(prefix));
      const v = hit ? values[hit[1]] : undefined;
      if (typeof v !== 'string' || v.trim() === '') {
        remaining.push(m);
        return m;
      }
      used.add(hit[1]);
      return escapeHtml(v.trim());
    });
  for (const m of html.matchAll(SKIP)) {
    out += fill(html.slice(last, m.index)) + m[0];
    last = m.index + m[0].length;
  }
  out += fill(html.slice(last));
  return { html: out, remaining, used };
}

export function render({ values, outDir, allowRemaining = false }) {
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  const report = {};
  for (const [src, dest] of PAGES) {
    const raw = fs.readFileSync(path.join(DRAFTS, src), 'utf8');
    const r = fillPlaceholders(raw, values);
    report[dest] = r.remaining;
    fs.writeFileSync(path.join(outDir, dest), r.html);
  }
  fs.copyFileSync(path.join(SITE, 'style.css'), path.join(outDir, 'style.css'));
  fs.cpSync(path.join(SITE, 'c'), path.join(outDir, 'c'), {
    recursive: true,
    filter: (p) => !p.endsWith('.test.js'),
  });
  fs.writeFileSync(path.join(outDir, '.nojekyll'), '');
  if (values.domain) fs.writeFileSync(path.join(outDir, 'CNAME'), `${values.domain.trim()}\n`);
  if (values.playSigningSha256) {
    const dir = path.join(outDir, '.well-known');
    fs.mkdirSync(dir, { recursive: true });
    const links = [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: values.packageName || 'com.bumojasik.app',
          sha256_cert_fingerprints: [values.playSigningSha256.trim()],
        },
      },
    ];
    fs.writeFileSync(path.join(dir, 'assetlinks.json'), JSON.stringify(links, null, 2) + '\n');
  }
  const total = Object.values(report).reduce((n, a) => n + a.length, 0);
  return { report, total, ok: total === 0 || allowRemaining };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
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
  const res = render({ values, outDir: path.resolve(outDir), allowRemaining: args.includes('--allow-remaining') });
  for (const [page, left] of Object.entries(res.report)) {
    console.log(`${page}: 남은 자리표시 ${left.length}건`);
    left.forEach((m) => console.log(`   ${m.slice(0, 70)}${m.length > 70 ? '…' : ''}`));
  }
  if (!res.ok) {
    console.error(`게시 불가: 자리표시 ${res.total}건이 남았어요 (값 파일에 채워 주세요).`);
    process.exit(1);
  }
  console.log(`완료 → ${outDir}${res.total ? ' (미리보기: 자리표시 남음)' : ''}`);
}
