import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fillPlaceholders, render, PLACEHOLDER_KEYS } from './render-site.mjs';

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

test('실제 게시본 3종의 자리표시는 전부 키에 연결돼 있다', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  const all = Object.fromEntries(PLACEHOLDER_KEYS.map(([, k]) => [k, 'X']));
  const res = render({ values: { ...all, domain: 'example.com' }, outDir: dir });
  assert.equal(res.total, 0, JSON.stringify(res.report));
  assert.ok(fs.existsSync(path.join(dir, 'index.html')));
  assert.ok(fs.existsSync(path.join(dir, '.nojekyll')));
  assert.equal(fs.readFileSync(path.join(dir, 'CNAME'), 'utf8'), 'example.com\n');
  assert.ok(!fs.existsSync(path.join(dir, 'drafts')));
  assert.ok(!fs.existsSync(path.join(dir, 'c/platform.test.js')));
});

test('값이 비면 ok=false (게시 막음), 미리보기 옵션이면 통과', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  assert.equal(render({ values: {}, outDir: dir }).ok, false);
  assert.equal(render({ values: {}, outDir: dir, allowRemaining: true }).ok, true);
});
