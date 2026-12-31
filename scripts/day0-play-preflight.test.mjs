import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_ROOT,
  runPreflight,
  parseArgs,
  formatReport,
  contrastRatio,
} from './day0-play-preflight.mjs';

const CLI_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), 'day0-play-preflight.mjs');

function makeFullLaunchValues(overrides = {}) {
  return {
    domain: 'gahwamansa.com',
    packageName: 'com.bumojasik.app',
    playSigningSha256: Array(32).fill('AB').join(':'),
    effectiveDate: '2026-12-22',
    bizName: '가화만사성스튜디오',
    ceoName: '홍길동',
    bizRegNo: '123-45-67890',
    mailOrderRegNo: '제2026-서울중구-0000호',
    bizAddress: '서울특별시 중구 세종대로 110',
    contactEmail: 'support@gahwamansa.com',
    contactPhone: '070-0000-0000',
    sesRetention: '30일',
    appMenuName: '설정',
    appDeleteButtonName: '내 계정 지우기',
    termsFeatureList: '사진 보기·떠올려 보기·둘 중 고르기·낱말 쓰기',
    kakaoUnlinkPath: '카카오톡 설정 > 카카오계정 > 연결된 서비스 관리',
    googleUnlinkPath: 'Google 계정 > 데이터 및 개인정보 보호 > 서드파티 앱',
    hostingProcessorRow: 'GitHub Pages(GitHub, Inc.)',
    hostingVisitorLogNote: 'GitHub Pages 접속 기록',
    overseasTransferNote: '미국 등',
    supabaseLogCountry: '미국 등',
    joinFormUrl: 'https://docs.google.com/forms/d/e/1FAIpQLSetCkSafzgp_HtjF06vMqw8mZCB59b3EVWRg_ra4R6qnKVLJQ/viewform',
    joinFormService: 'Google 설문지(Google LLC, 개인정보 문의 support.google.com/policies/troubleshooter/2990837)',
    joinFormCountry: '미국 등 Google 데이터센터가 있는 나라',
    joinThanks: '돈이나 선물은 따로 드리지 않아요. 2주 동안 함께해 주시는 것만으로도 큰 도움이 돼요.',
    playTestingUrl: 'https://play.google.com/apps/testing/com.bumojasik.app',
    ...overrides,
  };
}

function withTempFixture(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-preflight-fixture-'));
  const filesToCopy = [
    'docs/team/copy.ko.json',
    'app/src/copy/copy.ko.json',
    'supabase/ops/remote-checks.sql',
    'docs/team/marketing/2026-12-21-external-tester-kit.md',
    'docs/team/legal/publish-drafts/privacy.html',
    'docs/team/legal/publish-drafts/terms.html',
    'docs/team/legal/publish-drafts/delete-account.html',
    'docs/team/legal/publish-drafts/values.example.json',
    'site/style.css',
    'site/c/index.html',
    'site/c/platform.js',
    'site/join/index.html',
    'site/refund/index.html',
    'site/shipping/index.html',
    'site/business/index.html',
  ];
  try {
    for (const rel of filesToCopy) {
      const dst = path.join(dir, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(path.join(DEFAULT_ROOT, rel), dst);
    }
    const migSrc = path.join(DEFAULT_ROOT, 'supabase/migrations');
    const migDst = path.join(dir, 'supabase/migrations');
    fs.mkdirSync(migDst, { recursive: true });
    const migFiles = fs.readdirSync(migSrc).filter((n) => /^\d+_.*\.sql$/.test(n)).sort();
    const latest = migFiles[migFiles.length - 1];
    fs.writeFileSync(path.join(migDst, latest), '-- fixture latest migration\n');
    return fn(dir, latest);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function writeJson(dir, name, obj) {
  const p = path.join(dir, name);
  fs.writeFileSync(p, JSON.stringify(obj, null, 2));
  return p;
}

test('기본 check 모드는 현재 저장소에서 불변식 PASS + 미입력 실값 pending 보고하며 exitCode 0을 반환한다', () => {
  const report = runPreflight({ target: 'check' });
  assert.equal(report.exitCode, 0, JSON.stringify(report.checks.filter((c) => c.status === 'fail'), null, 2));
  assert.equal(report.overall, 'ready_pending_values');
  assert.equal(report.counts.fail, 0);
  assert.ok(report.counts.pending >= 1);
  assert.ok(report.missingLaunchKeys.includes('bizName'));
  assert.ok(report.missingLaunchKeys.includes('contactEmail'));
  assert.ok(report.missingLaunchKeys.includes('playTestingUrl'));
  const text = formatReport(report);
  assert.match(text, /\[PASS\] copy_sync/);
  assert.match(text, /\[PASS\] remote_checks_sync/);
  assert.match(text, /\[PASS\] external_tester_kit/);
  assert.match(text, /\[PASS\] join_source_guardrails/);
  assert.match(text, /\[PASS\] public_web_pages_guardrails/);
  assert.match(text, /\[PENDING\] day0_launch_readiness/);
});

test('launch 모드 + 완전한 실값 JSON으로 실제 저장소 전체(render-site 포함) PASS 및 exitCode 0', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gahwa-launch-val-'));
  try {
    const valPath = writeJson(tmp, 'values.launch.json', makeFullLaunchValues({
      d7SurveyUrl: 'https://docs.google.com/forms/d/e/d7-sample/viewform',
      d14SurveyUrl: 'https://docs.google.com/forms/d/e/d14-sample/viewform',
    }));
    const report = runPreflight({ target: 'launch', valuesFile: valPath });
    assert.equal(report.exitCode, 0, JSON.stringify(report, null, 2));
    assert.equal(report.overall, 'pass');
    assert.equal(report.counts.fail, 0);
    assert.equal(report.counts.pending, 0);
    assert.deepEqual(report.missingLaunchKeys, []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('CLI 실행(--json 포함)이 기본 check 모드에서 exit 0, launch 모드 실값 누락 시 exit 1을 반환한다', () => {
  const out = execFileSync(process.execPath, [CLI_PATH, '--json'], { encoding: 'utf8' });
  const parsed = JSON.parse(out);
  assert.equal(parsed.target, 'check');
  assert.equal(parsed.exitCode, 0);
  assert.equal(parsed.overall, 'ready_pending_values');

  let threw = false;
  try {
    execFileSync(process.execPath, [CLI_PATH, '--target', 'launch', '--json'], { encoding: 'utf8' });
  } catch (e) {
    threw = true;
    assert.equal(e.status, 1);
    const failJson = JSON.parse(e.stdout);
    assert.equal(failJson.overall, 'fail');
    assert.ok(failJson.missingLaunchKeys.includes('bizName'));
  }
  assert.ok(threw, 'launch 모드에서 values.example.json(미입력)은 exit 1이어야 함');
});

test('변이 1: copy.ko.json 사본 드리프트를 즉시 FAIL로 탐지한다', () => {
  withTempFixture((dir) => {
    fs.appendFileSync(path.join(dir, 'app/src/copy/copy.ko.json'), '\n ');
    const report = runPreflight({ rootDir: dir, target: 'check' });
    assert.equal(report.exitCode, 1);
    const c = report.checks.find((x) => x.id === 'copy_sync');
    assert.equal(c.status, 'fail');
  });
});

test('변이 2: remote-checks.sql 마이그레이션 번호 드리프트를 즉시 FAIL로 탐지한다', () => {
  withTempFixture((dir) => {
    fs.writeFileSync(path.join(dir, 'supabase/migrations/99991231000099_future_drift.sql'), '-- drift\n');
    const report = runPreflight({ rootDir: dir, target: 'check' });
    assert.equal(report.exitCode, 1);
    const c = report.checks.find((x) => x.id === 'remote_checks_sync');
    assert.equal(c.status, 'fail');
    assert.match(c.summary, /99991231000099/);
  });
});

test('변이 3: external-tester-kit 9개 블록 중 1개 누락 및 치매·유료 대행 혼입을 탐지한다', () => {
  withTempFixture((dir) => {
    const kitPath = path.join(dir, 'docs/team/marketing/2026-12-21-external-tester-kit.md');
    const orig = fs.readFileSync(kitPath, 'utf8');
    // 블록 1개 제거
    const removed = orig.replace(/<!-- ext:survey-d14:start -->[\s\S]*?<!-- ext:survey-d14:end -->/, '');
    fs.writeFileSync(kitPath, removed);
    let report = runPreflight({ rootDir: dir, target: 'check' });
    assert.equal(report.exitCode, 1);
    assert.equal(report.checks.find((x) => x.id === 'external_tester_kit').status, 'fail');

    // 치매 예방 + 크몽 유료 대행 주입
    const mutated = orig.replace('광고나 점수는 없어요.', '치매 예방에 효과적이고 크몽 유료 대행으로 모집해요.');
    fs.writeFileSync(kitPath, mutated);
    report = runPreflight({ rootDir: dir, target: 'check' });
    assert.equal(report.exitCode, 1);
    const errs = report.checks.find((x) => x.id === 'external_tester_kit').details.errors.join(' | ');
    assert.match(errs, /치매/);
    assert.match(errs, /유료 테스터 대행|크몽/);
  });
});

test('변이 4: site/join 법적 고지 누락(만 19세/30일 파기/거부권) 및 WCAG AAA 대비 미달을 탐지한다', () => {
  withTempFixture((dir) => {
    const joinPath = path.join(dir, 'site/join/index.html');
    const orig = fs.readFileSync(joinPath, 'utf8');

    // 만 19세 이상 고지 삭제
    fs.writeFileSync(joinPath, orig.replace('만 19세 이상만 신청할 수 있어요.', '누구나 신청할 수 있어요.'));
    let report = runPreflight({ rootDir: dir, target: 'check' });
    assert.equal(report.exitCode, 1);
    assert.match(
      report.checks.find((x) => x.id === 'join_source_guardrails').details.errors.join(' | '),
      /만 19세 이상/,
    );

    // 30일 파기 고지 삭제
    fs.writeFileSync(joinPath, orig.replace('30일 안에 지워요.', '추후 지워요.'));
    report = runPreflight({ rootDir: dir, target: 'check' });
    assert.equal(report.exitCode, 1);
    assert.match(
      report.checks.find((x) => x.id === 'join_source_guardrails').details.errors.join(' | '),
      /30일 안에 지워요/,
    );

    // 저대비 --sub 색상 주입 (5.47:1 < 7.0:1)
    fs.writeFileSync(joinPath, orig.replace(/--sub:#[0-9a-fA-F]{6}/, '--sub:#85592F'));
    report = runPreflight({ rootDir: dir, target: 'check' });
    assert.equal(report.exitCode, 1);
    assert.match(
      report.checks.find((x) => x.id === 'join_source_guardrails').details.errors.join(' | '),
      /WCAG AAA/,
    );

    // 검색 허용 대상(/join)에 noindex 회귀 주입 차단
    fs.writeFileSync(joinPath, orig.replace('<meta name="referrer" content="no-referrer">', '<meta name="robots" content="noindex">\n<meta name="referrer" content="no-referrer">'));
    report = runPreflight({ rootDir: dir, target: 'check' });
    assert.equal(report.exitCode, 1);
    assert.match(
      report.checks.find((x) => x.id === 'join_source_guardrails').details.errors.join(' | '),
      /noindex/,
    );
  });
});

test('변이 5: 실값 JSON에 금지어·치매 단정·미치환 {...}·잘못된 Play 테스트 링크·불일치 패키지를 주입하면 FAIL', () => {
  withTempFixture((dir) => {
    const cases = [
      { name: '치매 단정', patch: { joinThanks: '치매 예방에 도움이 되는 테스트입니다.' }, expectRe: /치매/ },
      { name: '유료 대행', patch: { bizName: '크몽 유료 대행 스튜디오' }, expectRe: /유료|크몽/ },
      { name: '미치환 중괄호', patch: { bizName: '{상호}' }, expectRe: /미치환/ },
      { name: '잘못된 Play 링크', patch: { playTestingUrl: 'https://play.google.com/store/apps/details?id=com.bumojasik.app' }, expectRe: /playTestingUrl/ },
      { name: '패키지 불일치', patch: { playTestingUrl: 'https://play.google.com/apps/testing/com.wrong.app' }, expectRe: /패키지/ },
      { name: '잘못된 이메일', patch: { contactEmail: 'not-an-email' }, expectRe: /contactEmail/ },
      { name: 'http 설문 링크', patch: { d7SurveyUrl: 'http://forms.gle/abc' }, expectRe: /d7SurveyUrl/ },
    ];
    for (const tc of cases) {
      const vp = writeJson(dir, `val-${tc.name}.json`, makeFullLaunchValues(tc.patch));
      const report = runPreflight({ rootDir: dir, target: 'launch', valuesFile: vp });
      assert.equal(report.exitCode, 1, `${tc.name} 는 실패해야 함`);
      const errs = report.checks.find((x) => x.id === 'values_validation').details.errors.join(' | ');
      assert.match(errs, tc.expectRe, `${tc.name}: ${errs}`);
    }
  });
});

test('변이 6: launch 모드에서 핵심 실값(bizName/contactEmail/playTestingUrl) 하나만 비어도 FAIL', () => {
  withTempFixture((dir) => {
    for (const missingKey of ['bizName', 'contactEmail', 'playTestingUrl', 'joinFormUrl']) {
      const vals = makeFullLaunchValues();
      vals[missingKey] = '';
      const vp = writeJson(dir, `missing-${missingKey}.json`, vals);
      const report = runPreflight({ rootDir: dir, target: 'launch', valuesFile: vp });
      assert.equal(report.exitCode, 1, `${missingKey} 누락은 launch FAIL이어야 함`);
      assert.ok(report.missingLaunchKeys.includes(missingKey), `missingLaunchKeys에 ${missingKey} 포함`);
    }
  });
});

test('CLI 옵션 파싱(--opt=value 포함) 및 빈값·플래그 삼킴 종료 코드 2 거부 검증', () => {
  const opts = parseArgs([
    '--target', 'launch',
    '--values-file', '/tmp/v.json',
    '--play-testing-url', 'https://play.google.com/apps/testing/com.bumojasik.app',
    '--json',
  ]);
  assert.equal(opts.target, 'launch');
  assert.equal(opts.valuesFile, '/tmp/v.json');
  assert.equal(opts.json, true);

  const inlineOpts = parseArgs([
    '--target=launch',
    '--values-file=/tmp/v.json',
    '--root=/tmp/r',
  ]);
  assert.equal(inlineOpts.target, 'launch');
  assert.equal(inlineOpts.valuesFile, '/tmp/v.json');
  assert.equal(inlineOpts.rootDir, '/tmp/r');

  assert.throws(() => parseArgs(['--unknown']));
  assert.throws(() => runPreflight({ target: '' }));
  assert.throws(() => runPreflight({ valuesFile: '' }));
  assert.throws(() => runPreflight({ rootDir: '' }));
  assert.throws(() => runPreflight({ playTestingUrl: '   ' }));

  const badArgvs = [
    ['--target', ''],
    ['--target='],
    ['--values-file', ''],
    ['--values-file='],
    ['--root', ''],
    ['--values-file', '--json'],
    ['--target', '--json'],
    ['--play-testing-url', '   '],
    ['--d7-survey-url', ''],
    ['--join-page-url'],
  ];
  for (const argv of badArgvs) {
    assert.throws(() => parseArgs(argv), `parseArgs는 거부해야 함: ${JSON.stringify(argv)}`);
    let status = 0;
    try {
      execFileSync(process.execPath, [CLI_PATH, ...argv], { encoding: 'utf8', stdio: 'pipe' });
    } catch (e) {
      status = e.status;
    }
    assert.equal(status, 2, `CLI exit 2 기대: ${JSON.stringify(argv)}, 실제=${status}`);
  }

  assert.ok(contrastRatio('#6B421D', '#F6F3EE') >= 7.0);
  assert.ok(contrastRatio('#85592F', '#F6F3EE') < 7.0);
});

test('회귀 H1: 다중 필드 자리표시 및 긴→짧은 자리표시 연속 호출에서 lastIndex 오염 없이 전부 탐지한다', () => {
  withTempFixture((dir) => {
    const vpMulti = writeJson(dir, 'multi-ph.json', makeFullLaunchValues({
      bizName: '가화만사성 {미정}',
      ceoName: '{대표}',
    }));
    const rMulti = runPreflight({ rootDir: dir, target: 'launch', valuesFile: vpMulti });
    assert.equal(rMulti.exitCode, 1);
    const multiErrs = rMulti.checks.find((x) => x.id === 'values_validation').details.errors.join(' | ');
    assert.match(multiErrs, /bizName:.*미치환/);
    assert.match(multiErrs, /ceoName:.*미치환/);

    const vpLong = writeJson(dir, 'long-ph.json', makeFullLaunchValues({
      bizName: '가화만사성 아주 긴 자리표시자 테스트 {매우긴자리표시자입니다}',
    }));
    const vpShort = writeJson(dir, 'short-ph.json', makeFullLaunchValues({
      bizName: '{상}',
    }));
    const rLong = runPreflight({ rootDir: dir, target: 'launch', valuesFile: vpLong });
    const rShort = runPreflight({ rootDir: dir, target: 'launch', valuesFile: vpShort });
    assert.equal(rLong.exitCode, 1);
    assert.equal(rShort.exitCode, 1);
    assert.match(rShort.checks.find((x) => x.id === 'values_validation').details.errors.join(' | '), /bizName:.*미치환/);
  });
});

test('회귀 M2: 비문자열 JSON 값·미존재 --root에서 크래시 없이 구조화 fail(--json)을 반환한다', () => {
  withTempFixture((dir) => {
    const vpBadTypes = writeJson(dir, 'bad-types.json', makeFullLaunchValues({
      domain: 123,
      joinFormUrl: ['https://forms.gle/abc'],
      contactEmail: { addr: 'a@b.com' },
      bizName: true,
      ceoName: null,
    }));
    const rTypes = runPreflight({ rootDir: dir, target: 'launch', valuesFile: vpBadTypes });
    assert.equal(rTypes.exitCode, 1);
    assert.equal(rTypes.overall, 'fail');
    const errs = rTypes.checks.find((x) => x.id === 'values_validation').details.errors.join(' | ');
    assert.match(errs, /domain: 문자열이어야 해요/);
    assert.match(errs, /joinFormUrl: 문자열이어야 해요/);
    assert.match(errs, /contactEmail: 문자열이어야 해요/);

    // CLI --json 으로 비문자열 값 전달 시 크래시(exit 2)가 아니라 구조화 fail JSON(exit 1)
    let typeExit = 0;
    let typeStdout = '';
    try {
      execFileSync(process.execPath, [CLI_PATH, '--root', dir, '--values-file', vpBadTypes, '--json'], {
        encoding: 'utf8',
        stdio: 'pipe',
      });
    } catch (e) {
      typeExit = e.status;
      typeStdout = e.stdout;
    }
    assert.equal(typeExit, 1);
    assert.equal(JSON.parse(typeStdout).overall, 'fail');
  });

  const nonexistentRoot = path.join(os.tmpdir(), `gahwa-nonexistent-root-${Date.now()}`);
  const rMissing = runPreflight({ rootDir: nonexistentRoot, target: 'check' });
  assert.equal(rMissing.exitCode, 1);
  assert.equal(rMissing.overall, 'fail');
  assert.equal(rMissing.checks.find((x) => x.id === 'site_render_simulation').status, 'fail');

  let rootExit = 0;
  let rootStdout = '';
  try {
    execFileSync(process.execPath, [CLI_PATH, '--root', nonexistentRoot, '--json'], {
      encoding: 'utf8',
      stdio: 'pipe',
    });
  } catch (e) {
    rootExit = e.status;
    rootStdout = e.stdout;
  }
  assert.equal(rootExit, 1);
  const parsedRoot = JSON.parse(rootStdout);
  assert.equal(parsedRoot.overall, 'fail');
});

test('회귀 L2: external-tester-kit의 cafe-dm·solo-mail·d7·d14 고지 및 원문 URL/이메일/전화번호 차단을 검증한다', () => {
  withTempFixture((dir) => {
    const kitPath = path.join(dir, 'docs/team/marketing/2026-12-21-external-tester-kit.md');
    const orig = fs.readFileSync(kitPath, 'utf8');

    const mutations = [
      {
        name: 'ext:cafe-dm 무보상 고지 삭제',
        transform: (s) => s.replace('· 감사 표시: 돈이나 선물은 따로 드리지 않아요. 리뷰나 별점은 부탁드리지 않아요.', '· 감사 표시: 감사합니다.'),
        expectRe: /ext:cafe-dm:.*무보상/,
      },
      {
        name: 'ext:solo-mail 30일 파기 삭제',
        transform: (s) => s.replace('· 신청 정보는 테스트가 끝나고 30일 안에 지워요.', '· 신청 정보는 보관합니다.'),
        expectRe: /ext:solo-mail:.*30일 파기/,
      },
      {
        name: 'ext:survey-d7 리뷰 금지 삭제',
        transform: (s) => s.replace('설문에는 이름이나 개인 사정을 적지 않으셔도 돼요. 리뷰나 별점은 부탁드리지 않아요.', '설문에는 이름이나 개인 사정을 적지 않으셔도 돼요.'),
        expectRe: /ext:survey-d7:.*리뷰·별점/,
      },
      {
        name: 'ext:survey-d14 30일 파기 삭제',
        transform: (s) => s.replace('· 신청서에 적어 주신 Gmail 주소와 폰 종류는 테스트 종료 뒤 30일 안에 모두 지울게요.', '· 신청서에 적어 주신 정보는 추후 처리할게요.'),
        expectRe: /ext:survey-d14:.*30일 파기/,
      },
      {
        name: '원문 블록 스킴 없는 하드코딩 도메인 유출',
        transform: (s) => s.replace('문의: {문의 메일}', '안내: gahwamansa.com/join\n문의: {문의 메일}'),
        expectRe: /하드코딩 도메인/,
      },
      {
        name: '원문 블록 하드코딩 이메일 유출',
        transform: (s) => s.replace('문의: {문의 메일}', '문의: owner@example.com ({문의 메일})'),
        expectRe: /하드코딩 이메일/,
      },
      {
        name: '원문 블록 010 전화번호 유출',
        transform: (s) => s.replace('문의: {문의 메일}', '전화: 010-1234-5678\n문의: {문의 메일}'),
        expectRe: /010/,
      },
    ];

    for (const m of mutations) {
      fs.writeFileSync(kitPath, m.transform(orig));
      const report = runPreflight({ rootDir: dir, target: 'check' });
      assert.equal(report.exitCode, 1, `${m.name} 는 FAIL이어야 함`);
      const errs = report.checks.find((x) => x.id === 'external_tester_kit').details.errors.join(' | ');
      assert.match(errs, m.expectRe, `${m.name}: ${errs}`);
    }
  });
});

test('변이 7: 전체 공개 웹(privacy/terms/delete-account/c/style.css) 금지어·WCAG AAA·200% rem·랜드마크·상호 링크·외부 자원 회귀를 차단한다', () => {
  withTempFixture((dir) => {
    const cases = [
      {
        name: 'style.css 라이트 accent 저대비(#b85000 < 7:1)',
        rel: 'site/style.css',
        transform: (s) => s.replace(/--accent:#[0-9a-fA-F]{6}/, '--accent:#b85000'),
        expectRe: /WCAG AAA/,
      },
      {
        name: 'style.css body 고정 px 회귀(200% 미확대)',
        rel: 'site/style.css',
        transform: (s) => s.replace('font:1.25rem/1.75', 'font:20px/1.75'),
        expectRe: /rem|고정 px/,
      },
      {
        name: 'style.css 외부 폰트 @import 주입',
        rel: 'site/style.css',
        transform: (s) => '@import url("https://fonts.googleapis.com/css2");\n' + s,
        expectRe: /외부 CSS 자원/,
      },
      {
        name: 'delete-account.html 치매 예방 단정 주입',
        rel: 'docs/team/legal/publish-drafts/delete-account.html',
        transform: (s) => s.replace('<h2>5. 궁금한 점</h2>', '<h2>5. 궁금한 점</h2><p>치매 예방에 좋습니다.</p>'),
        expectRe: /치매|예방/,
      },
      {
        name: 'privacy.html 깨진 상대 링크 주입',
        rel: 'docs/team/legal/publish-drafts/privacy.html',
        transform: (s) => s.replace('href="delete-account.html"', 'href="broken-delete.html"'),
        expectRe: /깨진 상대 링크/,
      },
      {
        name: 'terms.html footer를 main 내부로 회귀(랜드마크 위반)',
        rel: 'docs/team/legal/publish-drafts/terms.html',
        transform: (s) => s.replace('</main>\n<footer>', '<footer>').replace('</footer>\n</body>', '</footer>\n</main>\n</body>'),
        expectRe: /footer가 main 바깥/,
      },
      {
        name: 'site/c/index.html 저대비 --sub(#85592F < 7:1) 회귀',
        rel: 'site/c/index.html',
        transform: (s) => s.replace('--sub:#6B421D', '--sub:#85592F'),
        expectRe: /WCAG AAA/,
      },
      {
        name: 'site/c/index.html 스킵 링크 누락 회귀',
        rel: 'site/c/index.html',
        transform: (s) => s.replace('<a class="skip" href="#main-content">본문으로 바로 가기</a>', ''),
        expectRe: /스킵 링크/,
      },
      {
        name: 'site/c/index.html 금지어(치매) 주입',
        rel: 'site/c/index.html',
        transform: (s) => s.replace('가족이 보낸 연결 번호예요', '치매 예방 연결 번호예요'),
        expectRe: /치매/,
      },
      {
        name: 'site/join/index.html CSP 메타 누락',
        rel: 'site/join/index.html',
        transform: (s) => s.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, ''),
        expectRe: /Content-Security-Policy/,
        checkId: 'join_source_guardrails',
      },
      {
        name: 'privacy.html meta description 치매 예방 우회 주입',
        rel: 'docs/team/legal/publish-drafts/privacy.html',
        transform: (s) => s.replace('content="가화만사성 앱의 개인정보처리방침"', 'content="치매 예방에 좋은 가화만사성"'),
        expectRe: /치매|예방/,
      },
      {
        name: 'site/join/index.html meta description 치매 치료 우회 주입',
        rel: 'site/join/index.html',
        transform: (s) => s.replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="치매 치료 효과 체험 모집">'),
        expectRe: /치매|치료/,
        checkId: 'join_source_guardrails',
      },
      {
        name: 'privacy.html <meta> CSP 금지 지시어(frame-ancestors) 주입',
        rel: 'docs/team/legal/publish-drafts/privacy.html',
        transform: (s) => s.replace("form-action 'none'", "form-action 'none'; frame-ancestors 'none'"),
        expectRe: /금지 지시어\(frame-ancestors\)/,
      },
      {
        name: 'site/c/index.html <meta> CSP 금지 지시어(report-uri) 주입',
        rel: 'site/c/index.html',
        transform: (s) => s.replace("form-action 'none'", "form-action 'none'; report-uri /csp"),
        expectRe: /금지 지시어\(report-uri\)/,
      },
      {
        name: 'site/join/index.html <meta> CSP 금지 지시어(sandbox) 주입',
        rel: 'site/join/index.html',
        transform: (s) => s.replace("form-action 'none'", "form-action 'none'; sandbox"),
        expectRe: /금지 지시어\(sandbox\)/,
        checkId: 'join_source_guardrails',
      },
    ];

    for (const tc of cases) {
      const targetPath = path.join(dir, tc.rel);
      const orig = fs.readFileSync(targetPath, 'utf8');
      try {
        fs.writeFileSync(targetPath, tc.transform(orig));
        const report = runPreflight({ rootDir: dir, target: 'check' });
        assert.equal(report.exitCode, 1, `${tc.name} 는 FAIL이어야 함`);
        const cid = tc.checkId || 'public_web_pages_guardrails';
        const errs = report.checks.find((x) => x.id === cid).details.errors.join(' | ');
        assert.match(errs, tc.expectRe, `${tc.name}: ${errs}`);
      } finally {
        fs.writeFileSync(targetPath, orig);
      }
    }
  });
});

test('변이 8: domain 빈값 + --join-page-url 조합 launch 차단, /c var PACKAGE 불일치 및 치환 패턴 미매칭 차단', () => {
  withTempFixture((dir) => {
    // 1) domain 비우고 --join-page-url만 넘겨도 launch 모드에서 /c example.test 잔존·domain 누락을 차단한다
    const vpNoDomain = writeJson(dir, 'no-domain.json', makeFullLaunchValues({ domain: '' }));
    const rNoDomain = runPreflight({
      rootDir: dir,
      target: 'launch',
      valuesFile: vpNoDomain,
      joinPageUrl: 'https://join.example.com/join',
    });
    assert.equal(rNoDomain.exitCode, 1);
    assert.ok(rNoDomain.missingLaunchKeys.includes('domain'));
    const renderErrs = rNoDomain.checks.find((x) => x.id === 'site_render_simulation').details.errors.join(' | ');
    assert.match(renderErrs, /domain\(호스트\) 값이 비어|example\.test/);
    const day0Errs = rNoDomain.checks.find((x) => x.id === 'day0_launch_readiness').details.errors.join(' | ');
    assert.match(day0Errs, /domain/);

    // 2) /c/index.html var PACKAGE 불일치 차단 (values.packageName 미지정 → 기본값 com.bumojasik.app 기대)
    const invitePath = path.join(dir, 'site/c/index.html');
    const origInvite = fs.readFileSync(invitePath, 'utf8');
    try {
      const vpDefaultPkg = writeJson(dir, 'default-pkg.json', makeFullLaunchValues({ packageName: '' }));
      fs.writeFileSync(invitePath, origInvite.replace("var PACKAGE = 'com.bumojasik.app';", "var PACKAGE = 'com.wrong.app';"));
      const rBadPkg = runPreflight({ rootDir: dir, target: 'launch', valuesFile: vpDefaultPkg });
      assert.equal(rBadPkg.exitCode, 1);
      const badPkgErrs = rBadPkg.checks.find((x) => x.id === 'site_render_simulation').details.errors.join(' | ');
      assert.match(badPkgErrs, /PACKAGE가 패키지명\(com\.bumojasik\.app\)과 일치하지 않음/);

      // 3) 치환 대상 패턴(var HOST) 미매칭 시 무음 통과 대신 명시적 오류로 실패
      const vpFull = writeJson(dir, 'full.json', makeFullLaunchValues());
      fs.writeFileSync(invitePath, origInvite.replace(/var HOST = '[^']*';/, "const INVITE_HOST = 'example.test';"));
      const rPattern = runPreflight({ rootDir: dir, target: 'launch', valuesFile: vpFull });
      assert.equal(rPattern.exitCode, 1);
      const patErrs = rPattern.checks.find((x) => x.id === 'site_render_simulation').details.errors.join(' | ');
      assert.match(patErrs, /HOST 치환 대상/);
    } finally {
      fs.writeFileSync(invitePath, origInvite);
    }
  });
});
