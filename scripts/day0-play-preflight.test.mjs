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
    'site/join/index.html',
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
    fs.writeFileSync(path.join(dir, 'supabase/migrations/20261116000099_future_drift.sql'), '-- drift\n');
    const report = runPreflight({ rootDir: dir, target: 'check' });
    assert.equal(report.exitCode, 1);
    const c = report.checks.find((x) => x.id === 'remote_checks_sync');
    assert.equal(c.status, 'fail');
    assert.match(c.summary, /20261116000099/);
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
    fs.writeFileSync(joinPath, orig.replace('--sub:#6B421D', '--sub:#85592F'));
    report = runPreflight({ rootDir: dir, target: 'check' });
    assert.equal(report.exitCode, 1);
    assert.match(
      report.checks.find((x) => x.id === 'join_source_guardrails').details.errors.join(' | '),
      /WCAG AAA/,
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

test('CLI 옵션 파싱 및 contrastRatio 유틸 단위 검증', () => {
  const opts = parseArgs([
    '--target', 'launch',
    '--values-file', '/tmp/v.json',
    '--play-testing-url', 'https://play.google.com/apps/testing/com.bumojasik.app',
    '--json',
  ]);
  assert.equal(opts.target, 'launch');
  assert.equal(opts.valuesFile, '/tmp/v.json');
  assert.equal(opts.json, true);
  assert.throws(() => parseArgs(['--unknown']));
  assert.ok(contrastRatio('#6B421D', '#F6F3EE') >= 7.0);
  assert.ok(contrastRatio('#85592F', '#F6F3EE') < 7.0);
});
