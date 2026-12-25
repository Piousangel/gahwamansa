// 오너/성우 실제 녹음 25문장 번들 설치 스크립트(B안 Phase B1 · 비용 $0 · AI 목소리 오고지 방지 source: 'human').
// 기존 lines.mjs / synth.mjs 의 문장 정규화·해시(clipName) 규약을 그대로 따른다.
//
// 사용:
//   node scripts/tts/install-human-clips.mjs --dry-run
//   node scripts/tts/install-human-clips.mjs --input content/audio-raw/human [--voice human-owner] [--rate 1.0]
//     입력 폴더에 01.(wav|m4a|mp3) ~ 25.(wav|m4a|mp3) 파일을 넣으면
//     ffmpeg(-ac 1 -ar 24000 -b:a 48k -af loudnorm=I=-16:TP=-1.5:LRA=11)로 정규화해
//     app/src/assets/voice/<hash>.mp3 로 복사하고 app/src/audio/voiceClips.generated.ts 를 생성한다.
import {execFileSync} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, readdirSync, statSync, unlinkSync, writeFileSync} from 'node:fs';
import {extname, join, resolve} from 'node:path';
import {loadCopy, privacyProblems} from './lines.mjs';
import {ASSET_DIR, clipName, GENERATED, generatedSource, OUT} from './synth.mjs';
import {readTextBuilders, splitSentences} from '../../app/src/audio/readText.ts';

export const DEFAULT_HUMAN_VOICE = 'human-owner';
export const SUPPORTED_EXTS = ['.wav', '.m4a', '.mp3', '.flac', '.aac'];

/**
 * 스펙 §6.3 오너/성우 실제 녹음 25문장 대본.
 * copy.ko.json + readTextBuilders 와 연동해 앱의 lookupClip(normalizeSentence(s)) 키와 정확히 일치시킨다.
 */
export function buildHumanScript(copy) {
  const b = readTextBuilders(copy.tts.read);
  const letterHead = splitSentences(b.letter('X'))[0];
  const cheerHead = splitSentences(b.cheer('X'))[0];
  // CourseDone.tsx 의 실제 읽기 문자열(done.title + done.stamped + done.next_photo)과 일치시킨다
  const doneSentences = b.done(copy.done.title, `${copy.done.stamped}.\n${copy.done.next_photo}`);
  return [
    {id: '01', key: 'connect.greeting', text: `${copy.connect.greeting}.`},
    {id: '02', key: 'tts.read.letter_head', text: letterHead},
    {id: '03', key: 'tts.read.home_start', text: '아래 큰 버튼을 누르면 오늘 삼 분 놀이가 시작돼요.'},
    {id: '04', key: 'letter.default_body', text: copy.letter.default_body},
    {id: '05', key: 'letter.unlinked_body', text: copy.letter.unlinked_body},
    {id: '06', key: 'tts.read.cheer_head', text: cheerHead},
    {id: '07', key: 'cheers.love_you', text: copy.cheers.love_you},
    {id: '08', key: 'cheers.warm_day', text: copy.cheers.warm_day},
    {id: '09', key: 'cheers.thanks_always', text: copy.cheers.thanks_always},
    {id: '10', key: 'cheers.peaceful_day', text: copy.cheers.peaceful_day},
    {id: '11', key: 'cheers.call_soon', text: copy.cheers.call_soon},
    {id: '12', key: 'cheers.visit_soon', text: copy.cheers.visit_soon},
    {id: '13', key: 'cheers.eat_together', text: copy.cheers.eat_together},
    {id: '14', key: 'cheers.miss_you', text: copy.cheers.miss_you},
    {id: '15', key: 'cheers.old_story', text: copy.cheers.old_story},
    {id: '16', key: 'tts.read.photo_guide', text: '사진을 천천히 보시고, 다 보시면 아래 버튼을 눌러 주세요.'},
    {id: '17', key: 'recall.question', text: b.recall(copy.recall.question, copy.recall.hint)},
    {id: '18', key: 'question.headline', text: `${copy.question.headline}.`},
    {id: '19', key: 'keyboard.guide', text: `${copy.keyboard.guide}.`},
    {id: '20', key: 'done.title_body', text: doneSentences},
    {id: '21', key: 'done.family_card', text: `${copy.done.family_card}.`},
    {id: '22', key: 'voice_reply.guide', text: '동그란 버튼을 누르고 가족에게 한마디 말씀해 주세요.'},
    {id: '23', key: 'voice_reply.sent', text: '따뜻한 목소리를 가족에게 보냈어요.'},
    {id: '24', key: 'errors.offline', text: `${copy.errors.offline.title}. ${copy.errors.offline.body}.`},
    {id: '25', key: 'connect.success', text: `${copy.connect.success}. 이제 매일 편지를 주고받아요.`},
  ];
}

/** 25문장 대본 → 파일별 설치 계획. 다중 문장 대본은 첫 정규화 키 또는 단일 문장 단위로 매핑 */
export function buildHumanPlan(script, {voice = DEFAULT_HUMAN_VOICE, rate = 1} = {}) {
  const seen = new Set();
  const plan = [];
  for (const item of script) {
    const sentences = splitSentences(item.text);
    const key = sentences.length === 1 ? sentences[0] : sentences.join(' ');
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    plan.push({
      id: item.id,
      key: item.key,
      text: key,
      sentences,
      file: clipName(voice, rate, key),
    });
  }
  return plan;
}

/** 입력 폴더에서 01~25 녹음 파일을 찾는다(누락 목록 함께 반환) */
export function resolveInputFiles(inputDir, plan) {
  const found = [];
  const missing = [];
  for (const item of plan) {
    let hit = null;
    for (const ext of SUPPORTED_EXTS) {
      const candidate = join(inputDir, `${item.id}${ext}`);
      if (existsSync(candidate)) {
        hit = candidate;
        break;
      }
    }
    if (hit) {
      found.push({...item, src: hit});
    } else {
      missing.push(item.id);
    }
  }
  return {found, missing};
}

function hasFfmpeg() {
  try {
    execFileSync('ffmpeg', ['-version'], {stdio: 'ignore'});
    return true;
  } catch {
    return false;
  }
}

function defaultConvert(src, dst, useFfmpeg) {
  if (useFfmpeg) {
    execFileSync('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-i',
      src,
      '-af',
      `loudnorm=I=${OUT.lufs}:TP=-1.5:LRA=11`,
      '-ac',
      '1',
      '-ar',
      '24000',
      '-b:a',
      `${OUT.bitrateKbps}k`,
      dst,
    ]);
    return;
  }
  if (extname(src).toLowerCase() !== '.mp3') {
    throw new Error(`ffmpeg 없이 비-MP3 파일을 변환할 수 없어요: ${src}`);
  }
  copyFileSync(src, dst);
}

/**
 * 실제 녹음 클립을 정규화·설치하고 voiceClips.generated.ts 를 갱신한다(source: 'human').
 * 테스트에서는 assetDir·generatedPath·convert 를 주입해 저장소를 건드리지 않고 검증한다.
 */
export function installHumanClips({
  inputDir,
  copy = loadCopy(),
  voice = DEFAULT_HUMAN_VOICE,
  rate = 1,
  assetDir = ASSET_DIR,
  generatedPath = GENERATED,
  allowPartial = false,
  useFfmpeg = hasFfmpeg(),
  convert = defaultConvert,
}) {
  const script = buildHumanScript(copy);
  const plan = buildHumanPlan(script, {voice, rate});
  const problems = privacyProblems(plan.map((p) => ({text: p.text})));
  if (problems.length > 0) {
    throw new Error(`개인정보/형식 검사 실패:\n${problems.join('\n')}`);
  }
  const {found, missing} = resolveInputFiles(resolve(inputDir), plan);
  if (missing.length > 0 && !allowPartial) {
    throw new Error(`녹음 파일이 빠져 있어요(${missing.length}건): ${missing.join(', ')}`);
  }
  if (found.length === 0) {
    throw new Error(`설치할 녹음 파일이 없어요: ${inputDir}`);
  }

  mkdirSync(assetDir, {recursive: true});
  const keep = new Set(found.map((p) => p.file));
  for (const item of found) {
    convert(item.src, join(assetDir, item.file), useFfmpeg);
  }
  let removed = 0;
  for (const f of readdirSync(assetDir)) {
    if (f.endsWith('.mp3') && !keep.has(f)) {
      unlinkSync(join(assetDir, f));
      removed += 1;
    }
  }
  const entries = found.map((p) => ({text: p.text, file: p.file}));
  const sourceText = generatedSource({voice, source: 'human', speakingRate: rate, count: entries.length}, entries);
  writeFileSync(generatedPath, sourceText);
  const totalBytes = found.reduce((sum, p) => sum + statSync(join(assetDir, p.file)).size, 0);
  return {installed: entries.length, removed, missing, totalBytes, entries};
}

/** CLI 인자 파싱 및 검증(옵션 값 누락·--rate 범위 0.25~2.0 검사) */
export function parseCliArgs(argv) {
  const readOpt = (flag, fallback) => {
    const idx = argv.indexOf(flag);
    if (idx === -1) {
      return fallback;
    }
    const next = argv[idx + 1];
    if (next === undefined || next.startsWith('--') || !next.trim()) {
      throw new Error(`${flag} 옵션 값이 비어 있어요`);
    }
    return next.trim();
  };
  const voice = readOpt('--voice', DEFAULT_HUMAN_VOICE);
  const rateRaw = readOpt('--rate', '1.0');
  const rate = Number(rateRaw);
  if (!Number.isFinite(rate) || rate < 0.25 || rate > 2) {
    throw new Error(`--rate 는 0.25~2.0 사이의 숫자여야 해요(입력: ${rateRaw})`);
  }
  const dry = argv.includes('--dry-run');
  const allowPartial = argv.includes('--allow-partial');
  const inputDir = readOpt('--input', null);
  return {voice, rate, dry, allowPartial, inputDir};
}

function main() {
  let opts;
  try {
    opts = parseCliArgs(process.argv.slice(2));
  } catch (e) {
    console.error(e.message);
    process.exit(2);
  }
  const {voice, rate, dry, allowPartial, inputDir} = opts;

  const script = buildHumanScript(loadCopy());
  const plan = buildHumanPlan(script, {voice, rate});
  const problems = privacyProblems(plan.map((p) => ({text: p.text})));
  if (problems.length > 0) {
    console.error(`개인정보/형식 검사 실패:\n${problems.join('\n')}`);
    process.exit(1);
  }

  if (dry || !inputDir) {
    for (const p of plan) {
      console.log(`${p.id}  ${p.file}  ${p.text}   ← ${p.key}`);
    }
    console.log(`\n오너/성우 보이스 대본 ${plan.length}문장 (voice=${voice}, source=human)`);
    if (!dry) {
      console.error('\n실제 설치는 --input <녹음폴더> 를 지정하세요.');
      process.exit(2);
    }
    return;
  }

  const res = installHumanClips({inputDir, voice, rate, allowPartial});
  console.log(
    `설치 완료: ${res.installed}개 · ${(res.totalBytes / 1024).toFixed(0)}KB (옛 파일 ${res.removed}개 삭제) → voiceClips.generated.ts (source: 'human')`,
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
