// 실행: node --no-warnings --test scripts/tts/tts.test.mjs   (네트워크 없음)
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildLines, loadContent, loadCopy, parseSeedRows, privacyProblems, allLines} from './lines.mjs';
import {clipName, estimate, fullVoice, generatedSource, sampleTexts} from './synth.mjs';
import {buildHumanPlan, buildHumanScript, DEFAULT_HUMAN_VOICE, installHumanClips, parseCliArgs, resolveInputFiles} from './install-human-clips.mjs';
import {normalizeSentence, readTextBuilders, splitSentences} from '../../app/src/audio/readText.ts';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('시드 해석: 숫자·문자열(\'\' 이스케이프)·array, 주석 건너뜀', () => {
  const sql = `insert into seed_photos values
  (1, 'x', '캡션', '나무', array['그때 ''우리'' 집?', '어디?']),  -- 주석 (괄호) 'x'
  (2, 'y', 'c', '종', array['a?', 'b?'])
;
insert into other values (9, 'z');`;
  assert.deepEqual(parseSeedRows(sql, 'seed_photos'), [
    [1, 'x', '캡션', '나무', ["그때 '우리' 집?", '어디?']],
    [2, 'y', 'c', '종', ['a?', 'b?']],
  ]);
});

test('실제 시드: 30일 모두 사진 질문 2개·낱말·질문·선택지가 있다', () => {
  const c = loadContent();
  assert.equal(c.length, 30);
  for (const d of c) {
    assert.equal(d.recall_questions.length, 2, `day ${d.day}`);
    assert.ok(d.keyword && d.prompt && d.option_a && d.option_b, `day ${d.day}`);
  }
});

test('문장 목록: 앱과 같은 함수로 나눈 문장이고, 중복 없고, 응원 머리말·4개가 들어 있다', () => {
  const copy = loadCopy();
  const lines = buildLines(copy, loadContent());
  const texts = lines.map((l) => l.text);
  assert.equal(new Set(texts).size, texts.length);
  for (const t of texts) assert.deepEqual(splitSentences(t), [t]); // 다시 나눠도 그대로 = 앱이 같은 키로 찾는다
  assert.ok(texts.includes('가족이 보낸 응원이에요.'));
  for (const v of Object.values(copy.cheers)) assert.ok(texts.includes(v), v);
  assert.ok(texts.includes('한 글자씩, 학, 교, 종.'));
});

test('개인정보 검사: 실제 목록은 통과, 번호·메일·자리표시는 걸린다', () => {
  assert.deepEqual(privacyProblems(allLines()), []);
  assert.equal(privacyProblems([{text: '010-1234-5678로 연락'}, {text: 'a@b.c'}, {text: '{호칭} 안녕'}]).length, 3);
});

test('파일 이름: 보이스·속도·문장이 같으면 같고, 하나라도 다르면 다르다', () => {
  const a = clipName('ko-KR-Chirp3-HD-Kore', 1, '늘 고마워요');
  assert.match(a, /^[0-9a-f]{16}\.mp3$/);
  assert.equal(a, clipName('ko-KR-Chirp3-HD-Kore', 1, '늘 고마워요'));
  assert.notEqual(a, clipName('ko-KR-Chirp3-HD-Leda', 1, '늘 고마워요'));
  assert.notEqual(a, clipName('ko-KR-Chirp3-HD-Kore', 0.9, '늘 고마워요'));
  assert.equal(fullVoice('Kore'), 'ko-KR-Chirp3-HD-Kore');
  assert.equal(fullVoice('ko-KR-Chirp3-HD-Aoede'), 'ko-KR-Chirp3-HD-Aoede');
});

test('비용·크기 추정: 문자당 $0.00003, 초당 6KB', () => {
  const e = estimate(1000);
  assert.equal(e.costIfOverFree.toFixed(2), '0.03');
  assert.ok(e.bytes > 900_000 / 1000 && e.bytes < 1_000_000);
});

test('생성 TS: 따옴표·특수문자를 안전하게 이스케이프하고, 비면 빈 표(source 포함)', () => {
  const src = generatedSource({voice: 'v', source: 'ai', speakingRate: 1, count: 1}, [{text: "그때 '우리'", file: 'ab.mp3'}]);
  assert.match(src, /'그때 \\'우리\\'': require\('\.\.\/assets\/voice\/ab\.mp3'\),/);
  assert.match(src, /VOICE_CLIPS_META: .* = \{voice: 'v', source: 'ai', speakingRate: 1, count: 1\};/);
  assert.match(generatedSource({voice: null, source: null, speakingRate: 1, count: 0}, []), /VOICE_CLIPS: Record<string, number> = \{\};/);
  // L-1: voice 이름에 작은따옴표·역슬래시·쉼표·콜론이 들어가도 안전하게 직렬화된다
  const tricky = generatedSource({voice: "owner's\\voice,a:b", source: 'human', speakingRate: 1, count: 0}, []);
  assert.match(tricky, /voice: 'owner\\'s\\\\voice,a:b', source: 'human'/);
});

test('오너 녹음 25문장 대본: 25건 모두 생성, 개인정보 위반 0, 17·20·24·25번 다중 문장 키가 앱 실제 읽기와 일치', () => {
  const copy = loadCopy();
  const script = buildHumanScript(copy);
  assert.equal(script.length, 25);
  const plan = buildHumanPlan(script);
  assert.equal(plan.length, 25);
  assert.deepEqual(privacyProblems(plan.map((p) => ({text: p.text}))), []);
  for (const p of plan) {
    assert.equal(p.file, clipName(DEFAULT_HUMAN_VOICE, 1, p.text));
    assert.match(p.file, /^[0-9a-f]{16}\.mp3$/);
  }
  // M-1: 실제 앱 읽기 문자열(audioCore clipPlan 의 normalizeSentence(splitSentences(t).join(' ')))과 1:1 일치 검증
  const b = readTextBuilders(copy.tts.read);
  const byId = new Map(plan.map((p) => [p.id, p.text]));
  const wholeKey = (text) => normalizeSentence(splitSentences(text).join(' '));
  assert.equal(byId.get('17'), wholeKey(b.recall(copy.recall.question, copy.recall.hint)));
  assert.equal(byId.get('20'), wholeKey(b.done(copy.done.title, `${copy.done.stamped}.\n${copy.done.next_photo}`)));
  assert.equal(byId.get('21'), wholeKey(`${copy.done.family_card}.`));
  // [M-1] CourseDone 연결+동의(sharing) 읽기 문자열이 20번(완료 3문장) + 21번(가족 앨범 1문장)으로 빈틈없이 분할된다
  const sharingSentences = splitSentences(
    b.done(copy.done.title, `${copy.done.stamped}.\n${copy.done.next_photo}\n${copy.done.family_card}`),
  );
  assert.equal(sharingSentences.length, 4);
  assert.equal(normalizeSentence(sharingSentences.slice(0, 3).join(' ')), byId.get('20'));
  assert.equal(sharingSentences[3], byId.get('21'));
  assert.equal(byId.get('24'), wholeKey(`${copy.errors.offline.title}.\n${copy.errors.offline.body}.`));
  assert.equal(byId.get('25'), wholeKey(`${copy.connect.success}. 이제 매일 편지를 주고받아요.`));
});

test('L-1 parseCliArgs: --rate 범위·숫자 검증 및 옵션 값 누락 차단', () => {
  assert.deepEqual(parseCliArgs(['--dry-run']), {
    voice: DEFAULT_HUMAN_VOICE,
    rate: 1,
    dry: true,
    allowPartial: false,
    inputDir: null,
  });
  assert.equal(parseCliArgs(['--voice', 'grandchild', '--rate', '0.9', '--input', './wav']).rate, 0.9);
  assert.throws(() => parseCliArgs(['--rate', 'abc']), /0\.25~2\.0/);
  assert.throws(() => parseCliArgs(['--rate', '0.1']), /0\.25~2\.0/);
  assert.throws(() => parseCliArgs(['--rate', '2.5']), /0\.25~2\.0/);
  assert.throws(() => parseCliArgs(['--rate']), /옵션 값이 비어 있어요/);
  assert.throws(() => parseCliArgs(['--voice', '--dry-run']), /옵션 값이 비어 있어요/);
  assert.throws(() => parseCliArgs(['--input']), /옵션 값이 비어 있어요/);
});

test('install-human-clips: 녹음 파일 설치·누락 검출·옛 파일 정리·source=human 생성 파일 검증', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'gahwa-human-clips-'));
  try {
    const inDir = join(tmp, 'in');
    const assetDir = join(tmp, 'assets');
    const generatedPath = join(tmp, 'voiceClips.generated.ts');
    mkdirSync(inDir, {recursive: true});
    mkdirSync(assetDir, {recursive: true});
    const copy = loadCopy();
    const plan = buildHumanPlan(buildHumanScript(copy));

    // 2건만 있을 때 allowPartial=false 면 누락 오류
    writeFileSync(join(inDir, '01.mp3'), Buffer.from('mp3-01'));
    writeFileSync(join(inDir, '02.mp3'), Buffer.from('mp3-02'));
    const resolved = resolveInputFiles(inDir, plan);
    assert.equal(resolved.found.length, 2);
    assert.equal(resolved.missing.length, 23);
    assert.throws(() => installHumanClips({inputDir: inDir, copy, assetDir, generatedPath, useFfmpeg: false}), /녹음 파일이 빠져 있어요/);

    // 옛 파일이 남아 있을 때 allowPartial=true 로 설치하면 새 파일 설치 + 옛 파일 삭제 + source: 'human'
    writeFileSync(join(assetDir, 'stale000000000000.mp3'), Buffer.from('old'));
    const res = installHumanClips({inputDir: inDir, copy, assetDir, generatedPath, allowPartial: true, useFfmpeg: false});
    assert.equal(res.installed, 2);
    assert.equal(res.removed, 1);
    assert.equal(res.missing.length, 23);
    const ts = readFileSync(generatedPath, 'utf8');
    assert.match(ts, /source: 'human'/);
    assert.match(ts, new RegExp(plan[0].file.replace('.', '\\.')));
    assert.match(ts, new RegExp(plan[1].file.replace('.', '\\.')));
  } finally {
    rmSync(tmp, {recursive: true, force: true});
  }
});

test('샘플 글 3개: 사진·고르기·낱말(학교종)', () => {
  const t = sampleTexts(loadCopy(), loadContent());
  assert.equal(t.length, 3);
  assert.match(t[2], /학교종/);
});
