// load-push-copy.mjs 의 순수 로직(시험용, #244 QA-1 M2·QA-3 M1).
// - 응원 키 정본은 app/src/api/contract/cheers.ts CHEER_KEYS. .ts 를 import 하지 않고 글자로 읽는다(Node 22.11 에서도 돈다, QA L2/L4).
// - 적재하는 응원 문장은 법률 승인 키(cheer-legal-approved.mjs)만.
// - 쓰기 전에 대상 DB가 그 키를 받는지 확인한다(0060 cheer_key_ok, 없으면 0038 의 4키 check). 받지 않으면 아무것도 쓰지 않는다.
// - 적재 순서는 cheer_texts → push_copy. cheer_texts 가 실패하면 push_copy 를 쓰지 않는다
//   (cheer_texts 만 들어간 상태는 무해: push_copy cheer_arrived 문구가 없으면 응원 알림 자체를 보내지 않는다, 0052).
//   다시 적재할 때(push_copy 가 이미 있음): cheer_texts 만 바뀌고 push_copy 에서 멈추면, 기존 틀(push_copy)에 새로 승인된 응원 문장만 바뀌어 들어간 상태다.
//   두 표 모두 법률 승인본이라 발송은 정상이고, 같은 명령을 다시 돌리면 push_copy 도 맞춰진다(upsert, 같은 값이면 그대로).
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

/** 0038 check 가 받던 키(0060 없는 DB 가 받는 전부) */
export const PRE_0060_CHEER_KEYS = ['love_you', 'warm_day', 'thanks_always', 'peaceful_day'];

/** TS/JS 원문에서 주석(// …, /* … *\/)을 지운다. 문자열('…' "…" `…`) 속 주석 기호는 그대로 둔다(대기열 15). */
export function stripComments(src) {
  let out = '';
  for (let i = 0; i < src.length; ) {
    const c = src[i];
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== c) j += src[j] === '\\' ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
    } else if (src.startsWith('//', i)) {
      const end = src.indexOf('\n', i);
      i = end === -1 ? src.length : end; // 줄바꿈은 남긴다
    } else if (src.startsWith('/*', i)) {
      const end = src.indexOf('*/', i + 2);
      i = end === -1 ? src.length : end + 2;
      out += ' ';
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

/** cheers.ts 원문에서 CHEER_KEYS 배열을 읽는다. 주석 속 선언 글자는 건너뛴다. 모양이 바뀌어 못 읽으면 예외(조용히 빈 목록 금지). */
export function parseCheerKeys(tsSource) {
  const m = /export\s+const\s+CHEER_KEYS\s*=\s*\[([\s\S]*?)\]\s*as\s+const\s*;/.exec(stripComments(tsSource));
  if (!m) throw new Error('cheers.ts 에서 `export const CHEER_KEYS = [...] as const;` 를 찾지 못했어요');
  const body = m[1];
  const keys = [...body.matchAll(/'([^']*)'|"([^"]*)"/g)].map((x) => x[1] ?? x[2]);
  if (keys.length === 0 || keys.some((k) => !/^[a-z_]{1,32}$/.test(k))) throw new Error(`cheers.ts CHEER_KEYS 를 읽지 못했어요: ${JSON.stringify(keys)}`);
  return keys;
}

export function readContractCheerKeys(root) {
  return parseCheerKeys(readFileSync(join(root, 'app/src/api/contract/cheers.ts'), 'utf8'));
}

/** 응원 적재 계획: 문장 검사는 계약 키 전부(copy 건강 상태), 적재는 승인 키만. */
export function planCheers(copyCheers, contractKeys, approvedKeys) {
  const problems = [];
  for (const k of approvedKeys) if (!contractKeys.includes(k)) problems.push(`법률 승인 키 ${k}: 계약(CHEER_KEYS)에 없음`);
  for (const k of contractKeys) {
    const t = copyCheers?.[k];
    if (!t || t.length > 60) problems.push(`cheers.${k}: 없거나 60자 초과`);
  }
  // copy 에만 있고 계약에 없는 키는 서버 check(cheer_key_ok)가 거부한다
  for (const k of Object.keys(copyCheers ?? {})) if (!contractKeys.includes(k)) problems.push(`cheers.${k}: 계약(CHEER_KEYS)에 없는 키`);
  const cheers = approvedKeys.filter((k) => contractKeys.includes(k)).map((k) => ({message_key: k, text: copyCheers?.[k]}));
  const pending = contractKeys.filter((k) => !approvedKeys.includes(k));
  return {cheers, pending, problems};
}

/**
 * 대상 DB가 적재할 키를 받는지 확인(읽기만). rpc(name, body) → {status, body}.
 * 0060 이 있으면 cheer_key_ok 로 키마다 확인, 없으면(404) 0038 의 4키만 받는다고 본다.
 * 반환: {has0060, problems}
 */
export async function checkTargetAccepts(rpc, keys) {
  const problems = [];
  if (keys.length === 0) return {has0060: null, problems};
  const first = await rpc('cheer_key_ok', {p_key: keys[0]});
  if (first.status === 404) {
    const bad = keys.filter((k) => !PRE_0060_CHEER_KEYS.includes(k));
    if (bad.length) problems.push(`대상 DB에 0060(cheer_key_ok)이 없어 이 키를 받지 않아요: ${bad.join(', ')} — 0060 반영 뒤 다시`);
    return {has0060: false, problems};
  }
  if (first.status !== 200) {
    problems.push(`대상 DB 확인 실패(cheer_key_ok HTTP ${first.status}) — 키 권한·주소를 확인하세요`);
    return {has0060: null, problems};
  }
  const results = [[keys[0], first.body]];
  for (const k of keys.slice(1)) {
    const r = await rpc('cheer_key_ok', {p_key: k});
    if (r.status !== 200) {
      problems.push(`대상 DB 확인 실패(cheer_key_ok ${k} HTTP ${r.status})`);
      return {has0060: true, problems};
    }
    results.push([k, r.body]);
  }
  for (const [k, ok] of results) if (ok !== true) problems.push(`대상 DB의 cheer_key_ok 가 ${k} 를 받지 않아요`);
  return {has0060: true, problems};
}

/** push.* 문구 적재 계획 + 자리값·길이 검사(0052 parent_first_answer · 0073 family_letter · parent_voice_reply optional 포함). */
export function planPushCopyRows(p = {}) {
  const candidates = [
    {kind: 'daily', title: p.daily?.title, body: p.daily?.body, body_fallback: p.daily?.body_fallback ?? null, body_many: null},
    {kind: 'cheer_arrived', title: p.cheer?.title, body: p.cheer?.body, body_fallback: null, body_many: p.cheer?.body_many ?? null},
    {kind: 'parent_connected', title: p.connected?.title, body: p.connected?.body, body_fallback: null, body_many: null},
    {kind: 'parent_reconnected', title: p.reconnected?.title, body: p.reconnected?.body, body_fallback: null, body_many: null},
    // 0052 첫 답(자녀, 평생 1회). 자리값은 {호칭}만 — 답 내용·시각을 넣지 않는다(U11 예외 조건). 원본은 라이터 push.first_answer.
    {kind: 'parent_first_answer', title: p.first_answer?.title, body: p.first_answer?.body, body_fallback: null, body_many: null, optional: true},
    // 0073 B3-1 가족 편지(어르신, 채널 cheer). 자리값 0개 — 원문·PII 미노출. 원본은 라이터 push.family_letter.
    {kind: 'family_letter', title: p.family_letter?.title, body: p.family_letter?.body, body_fallback: null, body_many: null, optional: true},
    // 0073 B3-1 어르신 음성 답장(자녀, 채널 family). 자리값은 {호칭}만 — 원문·시각 금지. 원본은 라이터 push.parent_voice_reply.
    {kind: 'parent_voice_reply', title: p.parent_voice_reply?.title, body: p.parent_voice_reply?.body, body_fallback: null, body_many: null, optional: true},
  ];
  const skippedOptional = [];
  const rows = [];
  for (const c of candidates) {
    if (c.optional && !c.title && !c.body) {
      skippedOptional.push(c.kind);
      continue;
    }
    const {optional: _optional, ...row} = c;
    rows.push(row);
  }
  const problems = [];
  for (const r of rows) {
    if (r.kind === 'parent_first_answer' || r.kind === 'parent_voice_reply') {
      for (const f of [r.title, r.body]) {
        if (/\{(?!호칭\})[^}]*\}/.test(f ?? '')) problems.push(`push.${r.kind}: {호칭} 외 자리값 금지: ${f}`);
      }
    }
    if (r.kind === 'family_letter') {
      for (const f of [r.title, r.body]) {
        if (/\{[^}]*\}/.test(f ?? '')) problems.push(`push.family_letter: 자리값 금지(PII·원문 미노출): ${f}`);
      }
    }
    if (!r.title || !r.body) problems.push(`push.${r.kind}: 제목·본문 없음`);
    if ((r.title ?? '').length > 30) problems.push(`push.${r.kind}: 제목 30자 초과`);
    for (const f of ['body', 'body_fallback', 'body_many']) {
      if ((r[f] ?? '').length > 60) problems.push(`push.${r.kind}.${f}: 60자 초과`);
    }
  }
  return {rows, skippedOptional, problems};
}

/** cheer_texts → push_copy 순서로 쓴다. upsert 가 던지면 그다음은 쓰지 않는다. 쓴 표 이름 목록을 돌려준다. */
export async function applyPlan(upsert, {rows, cheers}) {
  const done = [];
  if (cheers.length) {
    await upsert('cheer_texts', cheers, 'message_key');
    done.push('cheer_texts');
  }
  await upsert('push_copy', rows, 'kind');
  done.push('push_copy');
  return done;
}
