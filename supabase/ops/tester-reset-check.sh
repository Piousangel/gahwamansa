#!/usr/bin/env bash
# staging 테스터 v5 동의·답 초기화 SQL(supabase/ops/staging-tester-v6-reset-2026-12-01.sql) 실제 실행 시험.
# 임시 스택(마이그레이션 끝까지 = 0069)에 가짜 어르신(v4·v5·v6·목록 밖 v999·철회·심사 가족 v5)을 넣고 [A]→[B]→[C]를 파일 그대로 돌린다.
#   가드: ① ref 자리표시 그대로 ② Vault project_url 없음(로컬) ③ project_url이 다른 프로젝트(production 흉내)
#         ④ production에서 production ref를 잘못 넣음(스위치 꺼짐) ⑤ staging인데 dev_reset_enabled 꺼짐
#         → 모두 ERROR, 아무것도 바뀌지 않음(동의·답·백업 표 그대로).
#   부분 실행(#311 QA-3 H1·재확인 M): production 흉내에서 do 블록(가드)을 뺀 나머지만·do 블록만 선택 실행·**do 본문만(여섯 시작 줄) psql -1**
#   → 모두 아무것도 안 바뀜(본문은 v_ids·execute 때문에 블록 밖에서 ERROR). **블록 안 각 줄 단독 실행(그대로·세미콜론)**도 쓰기 0·새 표 0(2차 재확인 M).
#   가드·쓰기 줄을 고치는 PR에서는 이 스크립트를 꼭 돌린다(글자 검사 staging-tester-reset.test.mjs는 조건 무력화를 못 잡고, 이 스크립트는 CI에 없음).
#   본 실행: v4·v5·v999만 초기화(동의 null·버전 null·답 0·② 고른 것 0·첫 답 큐 처리 표시·이력 withdrawn·개수 기록), v6·철회·심사 가족은 그대로.
#   멱등: 한 번 더 돌리면 대상 0명, 백업 수 그대로.
#   사용: supabase/ops/tester-reset-check.sh   (PORT_BASE=561 로 대역 지정 가능 — temp-stack-lib.sh, KEEP=1 이면 끝나도 스택을 남김 — 직접 지울 것)
# 전제: Docker. 공유 로컬 DB(54322)·staging·원격에는 쓰지 않는다(임시 스택 전용). CI 에는 넣지 않음(약 1~2분).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
. "$ROOT/supabase/ops/temp-stack-lib.sh"
SQL_FILE="$ROOT/supabase/ops/staging-tester-v6-reset-2026-12-01.sql"
WORK="$(mktemp -d)"
PROJECT="bumo-testerreset-$$"
C="supabase_db_$PROJECT"
STG=sssssssssssssssssssa # 가짜 staging ref(소문자 20자)
PRD=pppppppppppppppppppa # 가짜 production ref

cleanup() {
  if [ -n "${KEEP:-}" ]; then
    echo "== KEEP: 스택을 남김(컨테이너 $C). 끝나면: npx supabase stop --workdir $WORK --no-backup && rm -rf $WORK"
    return
  fi
  npx --yes supabase stop --workdir "$WORK" --no-backup >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

# 절 나누기: '-- [X]'로 시작하는 줄부터 다음 '-- [' 줄 전까지
section() { awk -v s="-- [$1]" 'index($0, s) == 1 {on = 1} on && index($0, "-- [") == 1 && index($0, s) != 1 {exit} on' "$SQL_FILE"; }
for s in A B C D; do section "$s" | grep -q . || { echo "FAIL: 절 [$s]를 찾지 못함"; exit 1; }; done

mkdir -p "$WORK/supabase"
cp -R "$ROOT/supabase/migrations" "$ROOT/supabase/templates" "$WORK/supabase/"
cp "$ROOT"/supabase/*.sql "$WORK/supabase/" 2>/dev/null || true

echo "== 임시 스택 시작($PROJECT)"
temp_stack_start "$ROOT" "$WORK" "$PROJECT" 556 \
  || { echo "== 시작 실패"; tail -5 "$WORK/start.log" 2>/dev/null | grep -v -i -E "eyJ|sb_(secret|publishable)_|secret|key"; exit 1; }
echo "== 포트 대역 ${TEMP_STACK_BASE}xx"
npx --yes supabase db reset --workdir "$WORK" >"$WORK/reset.log" 2>&1 || { echo "== db reset 실패"; tail -15 "$WORK/reset.log"; exit 1; }
echo "== 최신 마이그레이션 $(docker exec -i "$C" psql -U postgres -X -At -c 'select max(version) from supabase_migrations.schema_migrations')"

P() { docker exec -i "$C" psql -U postgres -X -q -At -F ' | ' -v ON_ERROR_STOP=1 "$@"; }
FAILS=0
check() { # 이름, 기대, 실제
  if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1 — 기대 [$2] 실제 [$3]"; FAILS=$((FAILS + 1)); fi
}

P <<'SQL'
-- 가족 f1 = 테스터(is_test), f2 = 심사 가족(is_review)
insert into auth.users (id, aud, role, is_anonymous) values
  ('7a000000-0000-0000-0000-0000000000c1', 'authenticated', 'authenticated', false),
  ('7a000000-0000-0000-0000-0000000000c2', 'authenticated', 'authenticated', false),
  ('7a000000-0000-0000-0000-0000000000a4', 'authenticated', 'authenticated', true),
  ('7a000000-0000-0000-0000-0000000000a5', 'authenticated', 'authenticated', true),
  ('7a000000-0000-0000-0000-0000000000a6', 'authenticated', 'authenticated', true),
  ('7a000000-0000-0000-0000-0000000000a9', 'authenticated', 'authenticated', true),
  ('7a000000-0000-0000-0000-0000000000e1', 'authenticated', 'authenticated', true),
  ('7a000000-0000-0000-0000-0000000000b5', 'authenticated', 'authenticated', true);
insert into public.families (id, created_by, parent_title, is_test) values
  ('7a000000-0000-0000-0000-0000000000f1', '7a000000-0000-0000-0000-0000000000c1', '엄마', true);
insert into public.families (id, created_by, parent_title, is_review) values
  ('7a000000-0000-0000-0000-0000000000f2', '7a000000-0000-0000-0000-0000000000c2', '아빠', true);
insert into public.profiles (id, user_id, family_id, role, consented_at, consent_version) values
  ('7a000000-0000-0000-0000-00000000c001', '7a000000-0000-0000-0000-0000000000c1', '7a000000-0000-0000-0000-0000000000f1', 'child', null, null),
  ('7a000000-0000-0000-0000-00000000a004', '7a000000-0000-0000-0000-0000000000a4', '7a000000-0000-0000-0000-0000000000f1', 'parent', now(), 'v4'),
  ('7a000000-0000-0000-0000-00000000a005', '7a000000-0000-0000-0000-0000000000a5', '7a000000-0000-0000-0000-0000000000f1', 'parent', now(), 'v5'),
  ('7a000000-0000-0000-0000-00000000a006', '7a000000-0000-0000-0000-0000000000a6', '7a000000-0000-0000-0000-0000000000f1', 'parent', now(), 'v6'),
  ('7a000000-0000-0000-0000-00000000a999', '7a000000-0000-0000-0000-0000000000a9', '7a000000-0000-0000-0000-0000000000f1', 'parent', now(), 'v999'),
  ('7a000000-0000-0000-0000-00000000a00e', '7a000000-0000-0000-0000-0000000000e1', '7a000000-0000-0000-0000-0000000000f1', 'parent', null, 'v5'), -- 철회(버전만 남음)
  ('7a000000-0000-0000-0000-00000000c002', '7a000000-0000-0000-0000-0000000000c2', '7a000000-0000-0000-0000-0000000000f2', 'child', null, null);
SQL
P <<'SQL'
-- 심사 가족 어르신(v5) — 초기화 대상에서 빠져야 한다
insert into public.profiles (id, user_id, family_id, role, consented_at, consent_version) values
  ('7a000000-0000-0000-0000-00000000b005', '7a000000-0000-0000-0000-0000000000b5', '7a000000-0000-0000-0000-0000000000f2', 'parent', now(), 'v5');
select set_config('bumo.allow_content_delete', 'on', false);
insert into public.content_questions (id, day_index, option_a, option_b, prompt) values
  ('7a000000-0000-0000-0000-0000000000d1', 9701, '단감', '홍시', '어느 맛이 더 좋으세요?'),
  ('7a000000-0000-0000-0000-0000000000d2', 9702, '바다', '산', '어디로 가고 싶으세요?');
-- 어르신마다 답 2개(오늘·어제) + 오늘 세션·② 고른 것
insert into public.answers (family_id, parent_id, question_id, choice, session_date)
select p.family_id, p.id, q.id, 'A', public.kst_today() - (q.day_index - 9701)
  from public.profiles p cross join public.content_questions q
 where p.role = 'parent' and q.day_index in (9701, 9702);
insert into public.daily_sessions (family_id, parent_id, session_date)
select family_id, id, public.kst_today() from public.profiles where role = 'parent';
insert into public.recall_picks (parent_id, family_id, session_date, day_index, slot)
select id, family_id, public.kst_today(), 1, 1 from public.profiles where role = 'parent'; -- 시드의 1일 보기(FK)
insert into public.notification_queue (family_id, kind, payload)
select family_id, 'parent_first_answer', jsonb_build_object('parent_id', id) from public.profiles where role = 'parent';
SQL
echo "== 픽스처: 어르신 $(P -c "select count(*) from profiles where role = 'parent'")명, 답 $(P -c 'select count(*) from answers')개, ② $(P -c 'select count(*) from recall_picks')개"

STATE="select (select string_agg(consent_version || ':' || (consented_at is not null)::text, ',' order by id) from public.profiles where role = 'parent')
              || ' / ' || (select count(*) from public.answers) || ' / ' || (select count(*) from public.recall_picks)
              || ' / ' || (select count(*) from public.notification_queue where sent_at is null)
              || ' / ' || (select count(*) from public.consent_events)
              || ' / ' || (select count(*) from pg_class where relname like '\_backup\_tester\_v6\_%')"
BEFORE=$(P -c "$STATE")
echo "== 처음 상태: $BEFORE"

echo "== [A] 사전 확인"
section A | P
check "[A] 대상 합계(v4·v5·v999 = 3명, 답 6·② 3·첫 답 큐 3·형식 밖 0)" "3 | 6 | 3 | 0 | 3 | 0" "$(section A | P | grep -E '^ \|  \| ' | sed -E 's/^ \|  \| //')"

run_b() { # $1 = 넣을 ref(빈 값이면 자리표시 그대로)
  if [ -n "$1" ]; then section B | sed "s/<staging-ref>/$1/"; else section B; fi | P 2>&1 || true
}
# 부분 실행(#311 QA-3 H1): SQL Editor 선택 실행·오류 뒤 아랫부분 재실행 흉내
b_without_do() { section B | awk '/^do \$\$/{skip = 1} !skip {print} /^end \$\$;/{skip = 0}' | sed "s/<staging-ref>/$1/"; }
b_only_do() { section B | awk '/^do \$\$/{on = 1} on {print} /^end \$\$;/{on = 0}'; }
# (재확인 M) do 블록 본문 중 '시작 줄'부터 end $$; 앞까지 — SQL Editor에서 본문만 드래그해 한 요청(한 트랜잭션)으로 돌린 흉내
b_body_from() { section B | awk -v s="$1" 'index($0, s) == 1 {on = 1} /^end \$\$;/ {on = 0} on {print}'; }
partial() { # 이름, 기대 오류 정규식(- = 오류 없어도 됨), SQL(표준 입력). psql -1 = 표준 입력 전체를 한 트랜잭션으로
  local out
  out=$(P -1 2>&1 || true)
  if [ "$2" = "-" ] || printf '%s' "$out" | grep -qE "$2"; then echo "PASS 부분 실행 $1"; else echo "FAIL 부분 실행 $1 — 출력: $(printf '%s' "$out" | tail -3)"; FAILS=$((FAILS + 1)); fi
  check "부분 실행 $1 뒤 아무것도 안 바뀜" "$BEFORE" "$(P -c "$STATE")"
}
guard() { # 이름, 기대 오류 정규식, ref
  local out
  out=$(run_b "$3")
  if printf '%s' "$out" | grep -qE "$2"; then echo "PASS 가드 $1"; else echo "FAIL 가드 $1 — 출력: $(printf '%s' "$out" | tail -3)"; FAILS=$((FAILS + 1)); fi
  check "가드 $1 뒤 아무것도 안 바뀜" "$BEFORE" "$(P -c "$STATE")"
}

echo "== 가드"
P -c "insert into public.server_flags (name, enabled) values ('dev_reset_enabled', true) on conflict (name) do update set enabled = true"
guard "① ref 자리표시 그대로" "staging ref\(소문자 20자\)로 바꾸고" ""
guard "② Vault project_url 없음(로컬)" "Vault project_url이 없어요" "$STG"
P -c "select vault.create_secret('https://$PRD.supabase.co', 'project_url')" >/dev/null
guard "③ production DB에서 staging ref 입력" "입력한 staging ref와 달라요" "$STG"
P -c "update public.server_flags set enabled = false where name = 'dev_reset_enabled'" # production은 꺼 둔다
guard "④ production DB에서 production ref를 잘못 입력(스위치 꺼짐)" "dev_reset_enabled가 꺼져" "$PRD"
echo "== 부분 실행(production 흉내: Vault = 다른 ref, 스위치 꺼짐)"
b_without_do "$PRD" | partial "do 블록(가드)만 빼고 나머지 전부, production ref" -
b_without_do "$STG" | partial "do 블록(가드)만 빼고 나머지 전부, staging ref" -
b_only_do | partial "do 블록만 선택 실행(set_config 없음)" "staging ref\(소문자 20자\)로 바꾸고"
{ echo "select set_config('bumo.reset_ref', '$PRD', false);"; b_only_do; } | partial "set_config + do 블록, production ref" "dev_reset_enabled가 꺼져"
# (2차 재확인 M) 블록 안 각 줄을 한 줄씩 단독 실행 — 그대로·세미콜론 붙여서 두 번씩. 어느 줄도 쓰기를 만들면 안 된다(표 생성 포함)
TABLES="select count(*) from pg_class where relnamespace = 'public'::regnamespace"
T_BEFORE=$(P -c "$TABLES")
n=0; bad=0
while IFS= read -r line <&3; do # fd 3 — 안쪽 docker exec -i 가 표준 입력을 먹지 않게
  [[ "$line" =~ ^[[:space:]]*$ ]] && continue
  [[ "$line" =~ ^[[:space:]]*-- ]] && continue
  for v in "$line" "${line%;};"; do
    printf '%s\n' "$v" | P -1 >/dev/null 2>&1 || true
    n=$((n + 1))
    if [ "$(P -c "$STATE")" != "$BEFORE" ] || [ "$(P -c "$TABLES")" != "$T_BEFORE" ]; then
      echo "FAIL 한 줄 단독 실행으로 상태가 바뀜: $v"; bad=$((bad + 1)); FAILS=$((FAILS + 1)); break 2
    fi
  done
done 3< <(b_only_do | sed '1d;$d')
if [ "$bad" -eq 0 ]; then
  if [ "$n" -ge 60 ]; then echo "PASS 블록 안 한 줄씩 단독 실행 ${n}회(그대로·세미콜론) — 쓰기 0, 새 표 0"; else echo "FAIL 한 줄 실행 횟수가 너무 적음(${n}) — 줄 읽기 확인"; FAILS=$((FAILS + 1)); fi
fi
for start in "  -- 대상 프로필" "  v_ids := array(" "  -- 기록 표(개수만)" "  execute 'alter table" "  insert into public._backup_tester_v6_20261201" "  delete from public.answers"; do
  b_body_from "$start" | grep -q . || { echo "FAIL 본문 시작 줄 못 찾음: $start"; FAILS=$((FAILS + 1)); continue; }
  b_body_from "$start" | partial "do 본문만 psql -1('$start'부터 end 앞까지)" "ERROR"
done
P -c "select vault.update_secret((select id from vault.secrets where name = 'project_url'), 'https://$STG.supabase.co')" >/dev/null
check "Vault project_url = 가짜 staging" "https://$STG.supabase.co" "$(P -c "select decrypted_secret from vault.decrypted_secrets where name = 'project_url'")"
guard "⑤ staging인데 dev_reset_enabled 꺼짐" "dev_reset_enabled가 꺼져" "$STG"
P -c "update public.server_flags set enabled = true where name = 'dev_reset_enabled'"

echo "== [B] 본 실행"
OUT=$(run_b "$STG")
echo "$OUT" | tail -1
check "[B] 결과 줄(초기화 3명·지운 답 6·② 3·남은 대상 0)" "3 | 6 | 3 | 0" "$(echo "$OUT" | tail -1)"
check "어르신 상태(v4·v5·v999 → null, v6·철회·심사 v5 그대로)" \
  "null:false,null:false,v6:true,v5:false,null:false,v5:true" \
  "$(P -c "select string_agg(coalesce(consent_version, 'null') || ':' || (consented_at is not null)::text, ',' order by id) from profiles where role = 'parent'")"
check "남은 답(v6 2 + 철회 2 + 심사 2)" "6" "$(P -c 'select count(*) from answers')"
check "초기화 대상 답 0" "0" "$(P -c "select count(*) from answers where parent_id in ('7a000000-0000-0000-0000-00000000a004','7a000000-0000-0000-0000-00000000a005','7a000000-0000-0000-0000-00000000a999')")"
check "② 고른 것(트리거) — 대상 0, 나머지 3" "3" "$(P -c 'select count(*) from recall_picks')"
check "첫 답 큐 — 대상 3개 처리 표시, 3개 미발송" "3" "$(P -c "select count(*) from notification_queue where sent_at is null")"
check "이력 withdrawn(직전 버전) 3줄" "v4,v5,v999" "$(P -c "select string_agg(version, ',' order by version) from consent_events where action = 'withdrawn'")"
check "도장(세션) 그대로 6" "6" "$(P -c 'select count(*) from daily_sessions')"
check "기록 표 권한: 앱·anon·서비스 역할 0" "f" "$(P -c "select bool_or(has_table_privilege(r, 'public._backup_tester_v6_20261201', 'select')) from unnest(array['anon','authenticated','service_role']) r")"
check "기록 표는 개수·옛 버전·시각만(답·② 원문 열 없음, #311 M1)" \
  "profile_id,family_id,is_test,old_consented_at,old_consent_version,answers_deleted,recall_deleted,pass_on_deleted,reset_at" \
  "$(P -c "select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_name = '_backup_tester_v6_20261201'")"
check "기록 표 내용(v4·v5·v999, 답 2·② 1씩)" "v4:2:1,v5:2:1,v999:2:1" \
  "$(P -c "select string_agg(old_consent_version || ':' || answers_deleted || ':' || recall_deleted, ',' order by old_consent_version) from _backup_tester_v6_20261201")"
check "원문 백업 표 없음" "1" "$(P -c "select count(*) from pg_class where relname like '\_backup\_tester\_v6\_%' and relkind = 'r'")"
check "기록 표 RLS 켬" "t" "$(P -c "select bool_and(relrowsecurity) from pg_class where relname like '\_backup\_tester\_v6\_%'")"

echo "== [C] 사후 확인"
check "[C] (v6 이상 1·v6 미만 동의 0·대상 답 0·대상 ② 0)" "1 | 0 | 0 | 0" "$(section C | P)"

echo "== 멱등: [B] 한 번 더"
AFTER=$(P -c "$STATE")
OUT2=$(run_b "$STG")
check "[B] 두 번째 결과 줄(대상 0)" "0 | 0 | 0 | 0" "$(echo "$OUT2" | tail -1)"
check "두 번째 실행 뒤 상태 그대로" "$AFTER" "$(P -c "$STATE")"

echo "== [D] 기록 표 파기(주석 풀어 실행)"
section D | sed 's/^-- drop/drop/' | P
check "기록 표 0개" "0" "$(P -c "select count(*) from pg_class where relname like '\_backup\_tester\_v6\_%'")"

if [ "$FAILS" -eq 0 ]; then echo "Result: PASS"; else echo "Result: FAIL ($FAILS)"; exit 1; fi
