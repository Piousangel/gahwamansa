import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyInviteConfig, fillPlaceholders, render, PLACEHOLDER_KEYS, validateValues, assertSafeOutDir } from './render-site.mjs';

test('값이 있으면 채우고 HTML 특수문자는 이스케이프한다', () => {
  const r = fillPlaceholders('<p>{상호 — Play 개발자 이름과 같게}</p>', { bizName: 'A&B <주>' });
  assert.equal(r.html, '<p>A&amp;B &lt;주&gt;</p>');
  assert.deepEqual(r.remaining, []);
});

test('값이 없으면 자리표시를 남기고 보고한다', () => {
  const r = fillPlaceholders('<p>{문의 메일}</p>', {});
  assert.deepEqual(r.remaining, ['{문의 메일}']);
  assert.match(r.html, /\{문의 메일\}/);
});

test('주석과 style 안의 중괄호는 건드리지 않는다', () => {
  const html = '<!-- {…} 0건 --><style>p{margin:0}</style><b>{시행일}</b>';
  const r = fillPlaceholders(html, { effectiveDate: '2026-12-10' });
  assert.equal(r.html, '<!-- {…} 0건 --><style>p{margin:0}</style><b>2026-12-10</b>');
});

const FORM = 'https://forms.example.com/abc?x=1&y=2';
const allValues = () => ({
  ...Object.fromEntries(PLACEHOLDER_KEYS.map(([, k]) => [k, 'X'])),
  joinFormUrl: FORM,
  domain: 'example.com',
});
const JOIN_KEYS = ['joinFormUrl', 'joinFormService', 'joinFormCountry', 'joinThanks'];

test('실제 게시본 3종과 신청 페이지의 자리표시는 전부 키에 연결돼 있다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  const res = render({ values: allValues(), outDir: dir });
  assert.equal(res.total, 0, JSON.stringify(res.report));
  assert.deepEqual(res.skipped, {});
  assert.ok(fs.existsSync(path.join(dir, 'index.html')));
  assert.ok(fs.existsSync(path.join(dir, '.nojekyll')));
  assert.equal(fs.readFileSync(path.join(dir, 'CNAME'), 'utf8'), 'example.com\n');
  assert.ok(!fs.existsSync(path.join(dir, 'drafts')));
  assert.ok(!fs.existsSync(path.join(dir, 'c/platform.test.js')));
  const invite = fs.readFileSync(path.join(dir, 'c/index.html'), 'utf8');
  assert.ok(invite.includes("var HOST = 'example.com';"), '도메인 값이 렌더된 /c HOST 에 반영됨');
  assert.ok(!invite.includes("'example.test'"), '렌더된 /c 에 example.test 가 남지 않음');
  const join = fs.readFileSync(path.join(dir, 'join/index.html'), 'utf8');
  assert.equal(join.replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>/g, '').match(/\{[^{}]*\}/g), null);
  assert.ok(join.includes('행복가게'), '확정 상호(행복가게) 반영');
  assert.ok(join.includes('mailto:hello@gahwamansa.com'), '확정 문의 메일(hello@gahwamansa.com) 반영');
  assert.ok(!/<meta\s+name="robots"\s+content="[^"]*noindex/i.test(join), '검색 허용(noindex 제거)');
  assert.ok(
    join.includes('href="https://forms.example.com/abc?x=1&amp;y=2"') ||
      join.includes('href="https://docs.google.com/forms/d/e/1FAIpQLSetCkSafzgp_HtjF06vMqw8mZCB59b3EVWRg_ra4R6qnKVLJQ/viewform"'),
    '신청서 링크가 유효한 https href 로 들어감',
  );
  assert.ok(!fs.existsSync(path.join(dir, 'join/page.test.js')));
  assert.ok(!fs.existsSync(path.join(dir, 'join/join-staging.test.mjs')));
  assert.ok(fs.existsSync(path.join(dir, 'join/join-staging.js')), 'site/join/join-staging.js 가 복사됨');
  assert.ok(fs.existsSync(path.join(dir, 'img/og-join.png')), 'site/img/og-join.png 가 복사됨');
  assert.ok(fs.existsSync(path.join(dir, 'img/parent-preview.png')), 'site/img/parent-preview.png 가 복사됨');
  assert.ok(fs.existsSync(path.join(dir, 'js/recruit-utm.js')), 'site/js/recruit-utm.js 가 복사됨');
  assert.ok(!fs.existsSync(path.join(dir, 'js/recruit-utm.test.mjs')), '테스트 파일은 복사되지 않음');
  assert.ok(fs.existsSync(path.join(dir, 'js/join-preview.js')), 'site/js/join-preview.js 가 복사됨');
  assert.ok(!fs.existsSync(path.join(dir, 'js/join-preview.test.mjs')), 'join-preview 테스트 파일은 복사되지 않음');
});

test('신청 페이지는 빈칸이 하나라도 남으면 미치환으로 탐지하고, 확정된 원본 /join 은 빈칸 없이 게시된다', () => {
  // 1) join 전용 자리표시 4종 + 문의 메일·상호 치환·미치환 검증
  const joinTpl = '<a href="{신청서 링크}">신청</a><p>{신청서 서비스 이름} / {신청서 보관 나라} / {감사 방식} / {문의 메일} / {상호}</p>';
  for (const k of [...JOIN_KEYS, 'contactEmail', 'bizName']) {
    const values = allValues();
    delete values[k];
    const r = fillPlaceholders(joinTpl, values);
    assert.ok(r.remaining.length === 1, `${k} 가 비면 자리표시 1건이 남아야 함`);
  }
  const full = fillPlaceholders(joinTpl, allValues());
  assert.deepEqual(full.remaining, []);
  assert.ok(full.html.includes('href="https://forms.example.com/abc?x=1&amp;y=2"'));

  // 2) 실제 site/join/index.html 은 확정값(행복가게·hello@gahwamansa.com) 반영으로 빈칸 0건이라 values 일부가 비어도 게시됨
  for (const k of ['contactEmail', 'bizName']) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
    try {
      const values = allValues();
      delete values[k];
      const res = render({ values, outDir: dir });
      assert.equal(res.skipped['join/index.html'], undefined, '확정된 /join 은 건너뛰지 않음');
      assert.ok(fs.existsSync(path.join(dir, 'join/index.html')), '확정된 /join/index.html 이 생성됨');
      assert.ok(res.total > 0, `${k} 가 비면 법률 문서의 남은 자리표시는 계속 보고됨`);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test('미리보기 옵션이면 빈칸이 남은 법률 페이지와 확정된 신청 페이지를 모두 만든다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  try {
    const res = render({ values: {}, outDir: dir, allowRemaining: true });
    assert.equal(res.ok, true);
    assert.ok(fs.existsSync(path.join(dir, 'join/index.html')));
    assert.equal(res.skipped['join/index.html'], undefined);
    assert.ok(res.total > 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('신청서 링크는 https 주소만 받는다', () => {
  assert.ok(validateValues({ joinFormUrl: 'javascript:alert(1)' }).length > 0);
  assert.ok(validateValues({ joinFormUrl: 'http://forms.example.com/a' }).length > 0);
  assert.ok(validateValues({ joinFormUrl: 'https://a b' }).length > 0);
  assert.ok(validateValues({ joinFormUrl: 'https://forms.gle/abc123' }).length === 0);
});

test('값이 비면 ok=false (게시 막음), 미리보기 옵션이면 통과', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  assert.equal(render({ values: {}, outDir: dir }).ok, false);
  assert.equal(render({ values: {}, outDir: dir, allowRemaining: true }).ok, true);
});

test('값 안의 따옴표는 이스케이프하고, 값에 {…}가 있으면 남은 자리표시로 센다', () => {
  assert.equal(fillPlaceholders('<a title="{상호}">x</a>', { bizName: 'a"b' }).html, '<a title="a&quot;b">x</a>');
  const r = fillPlaceholders('<p>{상호}</p>', { bizName: '{대표자 성명}' });
  assert.equal(r.remaining.length, 1);
});

test('script 안의 중괄호는 자리표시로 세지 않는다', () => {
  const r = fillPlaceholders('<script>if(a){b()}</script><p>{상호}</p>', { bizName: 'X' });
  assert.deepEqual(r.remaining, []);
});

test('도메인·패키지명·지문·형식이 틀린 값 파일은 막고 비문자열에서도 크래시하지 않는다', () => {
  assert.ok(validateValues({ domain: 'https://a.com' }).length > 0);
  assert.ok(validateValues({ domain: 'gahwamansa.com' }).length === 0);
  assert.ok(validateValues({ packageName: 'bad package;alert(1)' }).length > 0);
  assert.ok(validateValues({ packageName: 'com.bumojasik.app' }).length === 0);
  assert.ok(validateValues({ playSigningSha256: 'abc' }).length > 0);
  assert.ok(validateValues({ bizName: 123 }).length > 0);
  assert.ok(validateValues({ playSigningSha256: Array(32).fill('AB').join(':') }).length === 0);
  // 비문자열 입력 시 TypeError 크래시 없이 문자열 타입 오류 반환
  assert.ok(validateValues({ domain: 123 }).some((e) => e.includes('domain: 문자열이어야 해요')));
  assert.ok(validateValues({ packageName: 123 }).some((e) => e.includes('packageName: 문자열이어야 해요')));
  assert.ok(validateValues({ playSigningSha256: ['AB'] }).some((e) => e.includes('playSigningSha256: 문자열이어야 해요')));
  assert.ok(validateValues({ joinFormUrl: { href: 'https://a.com' } }).some((e) => e.includes('joinFormUrl: 문자열이어야 해요')));
});

test('공백 포함 커스텀 packageName 은 assetlinks.json 과 /c/index.html 양쪽에 트림되어 반영된다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-pkg-'));
  try {
    const sha = Array(32).fill('CD').join(':');
    const res = render({
      values: {
        ...allValues(),
        domain: '  gahwamansa.com  ',
        packageName: '  com.example.gahwa  ',
        playSigningSha256: `  ${sha}  `,
      },
      outDir: dir,
    });
    assert.equal(res.ok, true);
    const assetlinks = JSON.parse(fs.readFileSync(path.join(dir, '.well-known/assetlinks.json'), 'utf8'));
    assert.equal(assetlinks[0].target.package_name, 'com.example.gahwa');
    assert.equal(assetlinks[0].target.sha256_cert_fingerprints[0], sha);
    const invite = fs.readFileSync(path.join(dir, 'c/index.html'), 'utf8');
    assert.ok(invite.includes("var HOST = 'gahwamansa.com';"));
    assert.ok(invite.includes("var PACKAGE = 'com.example.gahwa';"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('domain 미입력 시 !allowRemaining 은 /c example.test 잔존으로 실패하고, 패턴 미매칭은 명시적 오류를 던진다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-nodomain-'));
  try {
    const values = allValues();
    delete values.domain;
    const res = render({ values, outDir: dir });
    assert.equal(res.ok, false);
    assert.ok(res.report['c/index.html']?.length > 0);
    const preview = render({ values, outDir: dir, allowRemaining: true });
    assert.equal(preview.ok, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }

  assert.throws(
    () => applyInviteConfig("<script>var PACKAGE = 'com.bumojasik.app';</script>", { domain: 'gahwamansa.com' }),
    /HOST 치환 대상/,
  );
  assert.throws(
    () => applyInviteConfig("<script>var HOST = 'example.test';</script>", { packageName: 'com.example.custom' }),
    /PACKAGE 치환 대상/,
  );
});

test('--out 이 저장소·홈·원본 폴더면 거부하고, 모르는 비어 있지 않은 폴더도 거부한다', () => {
  assert.throws(() => assertSafeOutDir('.'));
  assert.throws(() => assertSafeOutDir(process.env.HOME));
  assert.throws(() => assertSafeOutDir(path.resolve('site')));
  assert.throws(() => assertSafeOutDir(path.resolve('docs/team')));
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'keep-'));
  fs.writeFileSync(path.join(d, 'x.txt'), 'x');
  assert.throws(() => assertSafeOutDir(d));
});

test('[H-05] site/v/(음성 QR 엽서·이미지·오디오·코어) 복사, 테스트 파일 제외, /privacy/index.html 및 404.html 생성', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-h05-'));
  try {
    const res = render({ values: allValues(), outDir: dir });
    assert.equal(res.ok, true);
    assert.ok(fs.existsSync(path.join(dir, 'v/index.html')), 'v/index.html 이 복사되어야 함');
    assert.ok(fs.existsSync(path.join(dir, 'v/voice-card-core.js')), 'v/voice-card-core.js 가 복사되어야 함');
    assert.ok(fs.existsSync(path.join(dir, 'v/voice-card-ui.js')), 'v/voice-card-ui.js 가 복사되어야 함');
    assert.ok(fs.existsSync(path.join(dir, 'v/audio/demo-voice-greeting.m4a')), 'v/audio/demo-voice-greeting.m4a 가 복사되어야 함');
    assert.ok(fs.existsSync(path.join(dir, 'v/img/photo-seochon-film.jpg')), 'v/img/photo-seochon-film.jpg 에셋이 복사되어야 함');
    assert.ok(fs.existsSync(path.join(dir, 'v/img/ginkgo-park.jpg')), 'v/img 에셋이 복사되어야 함');
    assert.ok(!fs.existsSync(path.join(dir, 'v/no-external.test.js')), 'v 테스트 파일은 제외되어야 함');
    assert.ok(!fs.existsSync(path.join(dir, 'v/voice-card.test.mjs')), 'v .test.mjs 파일은 제외되어야 함');
    assert.ok(fs.existsSync(path.join(dir, '404.html')), '정적 호스팅 /v/<token> 폴백용 404.html 이 복사되어야 함');
    assert.ok(fs.existsSync(path.join(dir, 'privacy.html')), 'privacy.html 이 생성되어야 함');
    assert.ok(fs.existsSync(path.join(dir, 'privacy/index.html')), 'privacy/index.html 이 생성되어야 함');
    const privDirHtml = fs.readFileSync(path.join(dir, 'privacy/index.html'), 'utf8');
    assert.ok(privDirHtml.includes('href="../style.css"'), 'privacy/index.html 은 ../style.css 를 참조해야 함');
    assert.ok(privDirHtml.includes('href="../terms.html"'), 'privacy/index.html 은 ../terms.html 을 참조해야 함');
    assert.ok(privDirHtml.includes('href="../delete-account.html"'), 'privacy/index.html 은 ../delete-account.html 을 참조해야 함');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('[H-05] 심링크 경로로 render-site.mjs CLI 실행 시 무음 종료 없이 정상 렌더링된다', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'site-symlink-'));
  const valPath = path.join(tmpRoot, 'values.json');
  const outDir = path.join(tmpRoot, 'out');
  const linkScript = path.join(tmpRoot, 'render-site-link.mjs');
  try {
    fs.writeFileSync(valPath, JSON.stringify(allValues()), 'utf8');
    fs.symlinkSync(path.resolve('scripts/render-site.mjs'), linkScript);
    execFileSync(process.execPath, [linkScript, '--values', valPath, '--out', outDir], { encoding: 'utf8' });
    assert.ok(fs.existsSync(path.join(outDir, 'index.html')), '심링크 CLI 실행 후 index.html 이 생성되어야 함');
    assert.ok(fs.existsSync(path.join(outDir, 'v/index.html')), '심링크 CLI 실행 후 v/index.html 이 생성되어야 함');
    assert.ok(fs.existsSync(path.join(outDir, 'privacy/index.html')), '심링크 CLI 실행 후 privacy/index.html 이 생성되어야 함');
    assert.ok(fs.existsSync(path.join(outDir, 'terms/index.html')), '심링크 CLI 실행 후 terms/index.html 이 생성되어야 함');
    assert.ok(fs.existsSync(path.join(outDir, 'refund/index.html')), '심링크 CLI 실행 후 refund/index.html 이 생성되어야 함');
    assert.ok(fs.existsSync(path.join(outDir, 'refund.html')), '심링크 CLI 실행 후 refund.html 별칭이 생성되어야 함');
    assert.ok(fs.existsSync(path.join(outDir, 'shipping/index.html')), '심링크 CLI 실행 후 shipping/index.html 이 생성되어야 함');
    assert.ok(fs.existsSync(path.join(outDir, 'shipping.html')), '심링크 CLI 실행 후 shipping.html 별칭이 생성되어야 함');
    assert.ok(fs.existsSync(path.join(outDir, 'business/index.html')), '심링크 CLI 실행 후 business/index.html 이 생성되어야 함');
    assert.ok(fs.existsSync(path.join(outDir, 'business.html')), '심링크 CLI 실행 후 business.html 별칭이 생성되어야 함');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
