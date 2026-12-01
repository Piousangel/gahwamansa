// 새 콘텐츠 날 게시(로드맵 SV-08): 검수표 게이트 → 사진 업로드(덮어쓰기 금지) → admin_publish_content RPC(0070, 끝에만·한 트랜잭션·감사 행).
// 검수 전 사진은 공개 버킷에 올리지 않는다(게이트를 통과해야 업로드). 고칠 땐 이 스크립트로 새 날을 추가하고 옛 날은 admin_retire_content.
// 입력(둘 중 하나):
//   (가) 묶음 JSON(배열) — [{day_index, photo:"day-31.jpg"(content/photos/ 아래), caption, keyword, recall_questions[], prompt, option_a, option_b,
//        starter_a?, starter_b?, care_a, care_b, recall_options:[② 보기 3개, slot 1·2·3 순서]}]
//   (나) --from-seed <시드.sql>[,<시드.sql>…] --days 31-37 — 시드 SQL의 seed_photos·seed_questions·seed_recall 표에서 그날 값을 뽑는다(seed-batch.mjs).
//        31~63일: supabase/seed_content_60d.sql(,supabase/seed_content_60d_winter_swap.sql). 15~30일: supabase/seed_content_30d.sql,supabase/seed_recall_options.sql.
//        사진 파일은 content/photos/day-NN.jpg로 정해진다. 글자는 시드(=라이터 원본 대조 시험을 통과한 값) 그대로라 손으로 옮기지 않는다.
//   0070부터 care_a·care_b·recall_options(3개)는 **필수** — 사진·③ 질문과 한 트랜잭션으로 들어간다(빠지면 게이트·서버 둘 다 거부, 반쪽 게시 없음).
//   검수표 content/review.md (형식은 content-gate.mjs 머리말)
// 대상 주소·서버 키: supabase/ops/ops-auth.mjs(키 숨김 입력 또는 ops용 secret 키 환경변수, 출력하지 않음)
// 사용: node scripts/photos/publish-content.mjs (<묶음.json> | --from-seed <시드.sql,…> --days <31-37>) --operator <처리자> [--reason "11월 3주차 추가"] [--check]
//       --check: 게이트만 검사(업로드·게시 안 함). 어느 쪽이든 키로 요청하기 전에 대상 호스트를 보여 주고 환경 이름을 다시 입력받아 app/env/<환경>.env의 ref와 대조(production은 호스트 재입력).
//       검수표는 파일·sha256 칸으로 검수한 사진과 묶인다(content-gate.mjs 머리말).
// 다시 실행(대기열 91): 업로드는 했는데 게시가 거부됐으면(예: 금지어) 고친 뒤 그대로 다시 실행한다 — 이미 올라간 사진이 로컬 파일과
//       sha256이 같으면 그 사진을 그대로 쓰고, 다르면 멈춘다(덮어쓰지 않음). 묶음의 날이 모두 이미 있으면(응답 유실 뒤 재시도) 업로드 없이
//       서버에 확인만 보낸다 — 같은 값이면 already, 다르면 day_exists. 업로드 전에 서버가 0070 이상인지(recall_label_ok 존재) 확인한다.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkBatch, parseReview, PHOTO_NAME} from './content-gate.mjs';
import {batchFromSeed, parseDays} from './seed-batch.mjs';
import {confirmTarget} from '../../supabase/ops/target-check.mjs';
import {opsTarget} from '../../supabase/ops/ops-auth.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const opt = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const VALUE_FLAGS = ['--operator', '--reason', '--from-seed', '--days'];
const batchPath = argv.find((a, i) => !a.startsWith('--') && !VALUE_FLAGS.includes(argv[i - 1]));
const operator = opt('--operator');
const reason = opt('--reason') ?? '콘텐츠 추가';
const checkOnly = argv.includes('--check');
const fromSeed = opt('--from-seed');
const daysSpec = opt('--days');
if (!!batchPath === !!fromSeed || (fromSeed && !daysSpec) || (!checkOnly && !operator)) {
  console.error('사용: node scripts/photos/publish-content.mjs (<묶음.json> | --from-seed <시드.sql,…> --days <31-37>) --operator <처리자> [--reason ...] [--check]');
  process.exit(2);
}
// 입력은 키로 요청하기 전에 읽는다(형식 오류면 대상 확인까지 가지 않음)
let entries;
try {
  entries = fromSeed
    ? batchFromSeed(fromSeed.split(',').map((p) => readFileSync(resolve(p), 'utf8')).join('\n'), parseDays(daysSpec))
    : JSON.parse(readFileSync(resolve(batchPath), 'utf8'));
} catch (e) {
  console.error(`입력을 읽지 못했어요: ${e.message}`);
  process.exit(2);
}

const {url, headers: auth} = await opsTarget();
// 대상 확인(C-M1·xhigh M3): 키로 요청하기 **전에**, 입력한 환경의 app/env/<환경>.env ref와 실제 호스트가 같아야 진행(production은 호스트 재입력).
// --check도 현재 콘텐츠 끝 번호를 서버에서 읽으므로 같은 확인을 거친다.
await confirmTarget(root, url, checkOnly ? '콘텐츠 게이트 검사(조회만)' : '콘텐츠 게시');

const review = parseReview(readFileSync(join(root, 'content/review.md'), 'utf8'));
// 서버와 같은 기준: 사진·질문 두 표의 최대 day_index(C-L7)
let existingMax = 0;
for (const table of ['content_photos', 'content_questions']) {
  const res = await fetch(`${url}/rest/v1/${table}?select=day_index&order=day_index.desc&limit=1`, {headers: auth});
  if (!res.ok) {
    console.error(`현재 콘텐츠 조회 실패 HTTP ${res.status}`);
    process.exit(1);
  }
  existingMax = Math.max(existingMax, (await res.json())[0]?.day_index ?? 0);
}
// 이름 검사를 통과한 파일만 읽어 sha256을 계산(경로 이탈 방지, C-M2)
const hashes = {};
for (const e of entries) {
  if (PHOTO_NAME.test(String(e.photo ?? ''))) {
    try {
      hashes[e.photo] = createHash('sha256').update(readFileSync(join(root, 'content/photos', e.photo))).digest('hex');
    } catch {
      hashes[e.photo] = '';
    }
  }
}
// 재시도(응답 유실 등): 묶음의 모든 날이 이미 있으면 업로드·끝에 잇기 검사 없이 서버에 그대로 보낸다 — 서버가 같은 값이면 already, 아니면 day_exists.
const retry = entries.length > 0 && entries.every((e) => Number(e.day_index) <= existingMax);
const gateFrom = retry ? Math.min(...entries.map((e) => Number(e.day_index))) - 1 : existingMax;
const problems = checkBatch(entries, review, gateFrom, hashes);
if (problems.length) {
  console.error('게시할 수 없어요(사진은 올리지 않았어요):\n- ' + problems.join('\n- '));
  process.exit(2);
}
console.log(`게이트 통과: day ${entries.map((e) => e.day_index).join(', ')} (지금 끝 ${existingMax})${retry ? ' — 이미 있는 날만이라 확인(재시도)으로 보냅니다' : ''}`);
// 서버가 0070 이상인지(0044는 care·② 보기 키를 조용히 무시하고 ok를 돌려준다 → 반쪽 게시). 0070이 만든 recall_label_ok가 있어야 진행.
{
  const probe = await fetch(`${url}/rest/v1/rpc/recall_label_ok`, {method: 'POST', headers: {...auth, 'Content-Type': 'application/json'}, body: JSON.stringify({p_label: '아랫목'})});
  if (!probe.ok || (await probe.json().catch(() => null)) !== true) {
    console.error(`서버에 0070(게시 함수의 챙겨 드릴 거리·② 보기)이 없어요(HTTP ${probe.status}) — 마이그레이션을 먼저 적용하세요. 아무것도 올리지 않았어요`);
    process.exit(1);
  }
}
if (checkOnly) process.exit(0);


const days = [];
for (const e of entries) {
  const file = `v2/day-${String(e.day_index).padStart(2, '0')}.jpg`; // CDN 캐시 회피 경로(DECISIONS 11-18, C-L6)
  const {photo, ...rest} = e;
  days.push({...rest, image_url: `${url}/storage/v1/object/public/content-photos/${file}`});
  if (retry) continue; // 재시도는 올리지 않는다(사진 주소만 같은 규칙으로 만들어 서버가 대조)
  const local = readFileSync(join(root, 'content/photos', e.photo));
  const up = await fetch(`${url}/storage/v1/object/content-photos/${file}`, {
    method: 'POST',
    headers: {...auth, 'Content-Type': 'image/jpeg', 'x-upsert': 'false', 'cache-control': 'max-age=3600'},
    body: local,
  });
  if (!up.ok) {
    const text = await up.text().catch(() => '');
    // 같은 이름이 이미 있으면(지난 실행에서 올리고 게시가 거부된 경우) 내용이 같을 때만 그대로 쓴다 — 덮어쓰지 않는다
    if (up.status === 409 || /Duplicate|already exists/i.test(text)) {
      const got = await fetch(`${url}/storage/v1/object/content-photos/${file}`, {headers: auth});
      const same = got.ok && createHash('sha256').update(Buffer.from(await got.arrayBuffer())).digest('hex') === hashes[e.photo];
      if (!same) {
        console.error(`${file}: 같은 이름 사진이 이미 있는데 검수한 파일과 달라요(HTTP ${got.status}) — 덮어쓰지 않습니다. 저장소 대시보드에서 확인하세요`);
        process.exit(1);
      }
      console.log(`${file}: 이미 올라가 있고 검수한 파일과 같아요 — 그대로 씁니다`);
    } else {
      console.error(`${file} 업로드 실패 HTTP ${up.status}`);
      process.exit(1);
    }
  }
}
const res = await fetch(`${url}/rest/v1/rpc/admin_publish_content`, { // 인자: 묶음·사유·처리자(0043 순서, 이름으로 보냄)
  method: 'POST',
  headers: {...auth, 'Content-Type': 'application/json'},
  body: JSON.stringify({p_days: days, p_operator: operator, p_reason: reason}),
});
const body = await res.json().catch(() => null);
if (res.ok && body?.ok === false) {
  console.error('게시 거부:', JSON.stringify(body).slice(0, 200),
    '— 아무 날도 게시되지 않았어요(한 트랜잭션). field가 있으면 그 칸(care_a·care_b·recall_options·recall_overlap)을 고쳐 다시 실행하세요(올린 사진은 내용이 같으면 그대로 씁니다)');
  process.exit(1);
}
if (!res.ok || body?.ok !== true) {
  console.error(`게시 결과를 알 수 없어요(HTTP ${res.status}):`, JSON.stringify(body)?.slice(0, 200),
    '— 커밋됐을 수도 있어요. 같은 명령으로 다시 실행하면 이미 들어간 경우 already로 확인됩니다');
  process.exit(1);
}
console.log(body.already
  ? `이미 같은 값으로 게시돼 있어요: day ${body.days.join(', ')} (쓴 것 없음)`
  : `게시 완료: day ${body.days.join(', ')} — 사진·③ 질문·챙겨 드릴 거리·② 보기 함께 (감사 기록 남김)`);
