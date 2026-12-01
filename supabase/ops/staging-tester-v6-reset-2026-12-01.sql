-- staging 테스터 v5 동의·답 초기화 2026-12-01(오너 승인 O-9, 절차 docs/team/ops/2026-12-01-staging-rollout.md 2-2).
-- **staging 전용. 오너가 postgres(SQL Editor)에서 절마다 따로** 실행한다. production·공유 로컬·자동 실행 금지.
-- 전제(⛔): 테스터 기기에 v6 동의 빌드가 먼저 깔려 있어야 한다 — v5 빌드면 다시 v5로 동의되어 지운 답만 잃고 목적(0068 게이트 통과)을 못 이룬다.
-- 왜: 0068 게이트(parent_month_scope)는 동의 버전 v6 이상만 '최근 한 달'·'챙겨 드릴 거리'를 연다. staging 테스터는 v5 이하로 동의한 채라
--   v6 화면을 볼 수 없다 → 동의 표시를 지워 앱이 v6 동의(P2)를 다시 묻게 한다. 답은 그 동의(v5)로 받은 것이라 함께 지운다.
-- 범위: 어르신(role parent) + 동의 중(consented_at 있음) + 게이트 미통과(parent_month_scope = false, 즉 v6 미만·목록 밖 버전).
--   심사 가족(is_review)은 뺀다(심사 접근을 깨지 않게). 테스터 표시(is_test) 여부는 [A]에 나눠 보여 주기만 한다(staging은 전원 테스터).
-- 지우는 것: withdraw_consent(0019)와 **같은 범위** — answers 전부 + consented_at null(0061 트리거가 recall_picks·pass_on_picks 삭제).
--   withdraw와 **다른 점 두 가지(추가)**: ① consent_version도 null(withdraw는 남김 — 옛 v5 표시가 남지 않게)
--   ② 미발송 '첫 답' 알림 큐(parent_first_answer)는 처리 표시(지운 답의 알림이 나가지 않게, 재시드 [3]과 같은 이유. withdraw는 건드리지 않음).
--   이력: consent_events에 'withdrawn'(직전 버전) 한 줄씩 — 프로필 상태와 이력이 어긋나지 않게.
-- 남기는 것: daily_sessions(도장·연속 기록), 응원, 이벤트, 콘텐츠 커서, 가족 연결. dev_reset_enabled 스위치는 건드리지 않는다.
-- 기록(리드 결정 #311 M1): **답·② 원문은 백업하지 않는다**('그만 보여 주면 바로 지워져요'·31일 원칙). 표 _backup_tester_v6_20261201 에
--   대상 어르신 id·가족·옛 동의 시각·옛 버전·지운 답/②/⑤ 개수·실행 시각만. 앱·anon·서비스 역할 권한 0, RLS 켬. **2027-01-01에 [D]로 지운다**.
-- 가드(production 차단, 0051 server_flag_seed_local의 'Vault project_url로 원격 판별' 관례를 staging 판별로 넓힘):
--   ① [B] set_config 줄의 자리표시를 app/env/staging.env 의 ref(소문자 20자)로 바꿔야 한다 — 형식이 아니면 멈춤
--   ② Vault project_url이 https://<그 ref>.supabase.co 여야 한다 — 다른 프로젝트(production) 탭에서 돌리면 멈춤, Vault가 없으면(로컬) 멈춤
--   ③ 개발 스위치 dev_reset_enabled가 켜져 있어야 한다 — production은 꺼 둔다(remote-checks가 확인), staging은 11-19부터 켜짐
--   (#311 QA-3 H1) **가드와 모든 쓰기가 do 블록 하나**다 — 선택 영역 실행·오류 뒤 아랫부분만 다시 돌려도 가드를 건너뛰고 쓰는 길이 없다.
--   (재확인 M) 블록 **본문만** 골라 돌려도 못 쓴다: 모든 insert·update·delete가 plpgsql 변수 v_ids를 참조하고 DDL은 execute 문자열이라 블록 밖에서는 실패한다.
--   do 블록 밖은 begin·set_config·결과 select·commit뿐(읽기). 멈추면 아무것도 바뀌지 않는다. 멱등: 다시 돌리면 대상 0명 → 0행.
-- 시험: supabase/ops/tester-reset-check.sh(임시 스택 실제 실행, 부분 실행 포함), supabase/ops/staging-tester-reset.test.mjs(글자 검사)

-- [A] 사전 확인(읽기만). 맨 아래 합계 줄(is_test·consent_version 빈칸)의 parents가 0이면 [B]를 건너뛴다. 합계 줄 숫자 = 지워질 행 수(리드에게 보낼 값).
--     bad_format이 0이 아니면 ⛔ 리드 — 형식 밖 버전은 이력(consent_events) 검사에 걸려 [B]가 통째로 되돌려진다.
select f.is_test, p.consent_version, count(*) as parents,
       sum((select count(*) from public.answers a where a.parent_id = p.id)) as answers,
       sum((select count(*) from public.recall_picks r where r.parent_id = p.id)) as recall_picks,
       sum((select count(*) from public.pass_on_picks o where o.parent_id = p.id)) as pass_on_picks,
       sum((select count(*) from public.notification_queue nq where nq.kind = 'parent_first_answer' and nq.sent_at is null
                                                     and nq.payload ->> 'parent_id' = p.id::text)) as first_answer_queue,
       count(*) filter (where p.consent_version !~ '^v[0-9]{1,3}$') as bad_format
  from public.profiles p join public.families f on f.id = p.family_id
 where p.role = 'parent' and p.consented_at is not null and not f.is_review and not public.parent_month_scope(p.id)
 group by rollup (f.is_test, p.consent_version)
 order by 1 nulls last, 2 nulls last;

-- [B] 초기화(한 트랜잭션, begin~commit 통째로). set_config 줄의 자리표시(꺾쇠 staging-ref)만 staging ref로 바꾼다.
--     결과 표 한 줄 — reset_parents = [A] parents, remaining_targets 0이 정상. '중단: …' 오류면 아무것도 바뀌지 않았다.
begin;
select set_config('bumo.reset_ref', '<staging-ref>', true);
do $$
declare
  v_ref text := current_setting('bumo.reset_ref', true);
  v_url text;
  v_ids uuid[]; -- 대상 어르신. (#311 QA-3 재확인 M) 모든 쓰기가 이 plpgsql 변수를 참조한다 — 본문만 골라 블록 밖에서 돌리면 v_ids가 없어 실패(통째로 되돌림)
begin
  -- 가드 3겹 — 이 블록의 쓰기보다 먼저, 같은 블록 안. 가드 줄을 고치면 supabase/ops/tester-reset-check.sh를 꼭 돌린다(글자 검사는 조건 무력화를 못 잡음, CI에 없음)
  if v_ref is null or v_ref !~ '^[a-z]{20}$' then
    raise exception '중단: [B] set_config 줄의 자리표시를 staging ref(소문자 20자)로 바꾸고 begin~commit을 통째로 실행하세요(지금 %)', coalesce(v_ref, 'null');
  end if;
  v_url := (select rtrim(decrypted_secret, '/') from vault.decrypted_secrets where name = 'project_url'); -- 대입(:=) — 이 줄만 돌려도 블록 밖에서는 구문 오류(select … into는 블록 밖에서 표를 만든다)
  if v_url is null then
    raise exception '중단: Vault project_url이 없어요 — 원격 staging DB가 아닙니다';
  end if;
  if v_url is distinct from 'https://' || v_ref || '.supabase.co' then
    raise exception '중단: 이 DB의 project_url(%)이 입력한 staging ref와 달라요 — SQL Editor의 프로젝트를 확인하세요', v_url;
  end if;
  if not public.server_flag('dev_reset_enabled') then
    raise exception '중단: dev_reset_enabled가 꺼져 있어요 — production이거나 QA 스위치가 꺼진 staging입니다(staging이면 리드에게 알림)';
  end if;

  -- 대상 프로필을 먼저 잠그고(앱의 동의·답 저장과 줄 세움, withdraw_consent와 같은 잠금) 잠근 뒤의 상태로 대상을 정한다(#311 L1).
  perform 1 from public.profiles p join public.families f on f.id = p.family_id
   where p.role = 'parent' and p.consented_at is not null and not f.is_review and not public.parent_month_scope(p.id)
   order by p.id for update of p;
  v_ids := array(select p.id from public.profiles p join public.families f on f.id = p.family_id
                  where p.role = 'parent' and p.consented_at is not null and not f.is_review and not public.parent_month_scope(p.id)
                  order by p.id);

  -- 기록 표(개수만). DDL은 plpgsql execute 문자열로만 — 블록 밖에서는 구문 오류.
  -- (#311 QA-3 2차 재확인 M) 쓰기는 **한 문장 = 한 줄**이고 그 줄에 v_ids가 있다 — 어느 한 줄만 골라 돌려도 v_ids가 없어 실패(조건 없이 전체에 적용되는 줄 없음).
  execute 'create table if not exists public._backup_tester_v6_20261201 (profile_id uuid, family_id uuid, is_test boolean, old_consented_at timestamptz, old_consent_version text, answers_deleted int, recall_deleted int, pass_on_deleted int, reset_at timestamptz)';
  execute 'revoke all on public._backup_tester_v6_20261201 from public, anon, authenticated, service_role';
  execute 'alter table public._backup_tester_v6_20261201 enable row level security';
  insert into public._backup_tester_v6_20261201 select p.id, p.family_id, f.is_test, p.consented_at, p.consent_version, (select count(*) from public.answers a where a.parent_id = p.id), (select count(*) from public.recall_picks r where r.parent_id = p.id), (select count(*) from public.pass_on_picks o where o.parent_id = p.id), now() from public.profiles p join public.families f on f.id = p.family_id where p.id = any (v_ids);

  update public.notification_queue set sent_at = now() where kind = 'parent_first_answer' and sent_at is null and payload ->> 'parent_id' = any (v_ids::text[]);
  delete from public.answers where parent_id = any (v_ids);
  insert into public.consent_events (parent_id, family_id, action, version) select p.id, p.family_id, 'withdrawn', p.consent_version from public.profiles p where p.id = any (v_ids);
  update public.profiles set consented_at = null, consent_version = null where id = any (v_ids); -- 0061 트리거가 recall_picks·pass_on_picks 삭제
end $$;
select (select count(*) from public._backup_tester_v6_20261201 where reset_at = now()) as reset_parents,
       (select coalesce(sum(answers_deleted), 0) from public._backup_tester_v6_20261201 where reset_at = now()) as answers_deleted,
       (select coalesce(sum(recall_deleted), 0) from public._backup_tester_v6_20261201 where reset_at = now()) as recall_deleted,
       (select count(*) from public.profiles p join public.families f on f.id = p.family_id
         where p.role = 'parent' and p.consented_at is not null and not f.is_review and not public.parent_month_scope(p.id)) as remaining_targets;
commit;

-- [C] 사후 확인(읽기만). 기대: v6_or_more = 초기화 전 v6 수 그대로, below_v6_consented 0, answers_of_reset 0, picks_of_reset 0.
select count(*) filter (where p.consented_at is not null and public.parent_month_scope(p.id)) as v6_or_more,
       count(*) filter (where p.consented_at is not null and not public.parent_month_scope(p.id) and not f.is_review) as below_v6_consented,
       (select count(*) from public.answers a where a.parent_id in (select profile_id from public._backup_tester_v6_20261201)
           and a.answered_at < (select min(reset_at) from public._backup_tester_v6_20261201)) as answers_of_reset,
       (select count(*) from public.recall_picks r where r.parent_id in (select profile_id from public._backup_tester_v6_20261201)
           and r.picked_at < (select min(reset_at) from public._backup_tester_v6_20261201)) as picks_of_reset
  from public.profiles p join public.families f on f.id = p.family_id
 where p.role = 'parent';

-- [D] 기록 표 파기 — 2027-01-01에 실행. 리드 대장에 '파기함'을 남긴다.
-- drop table public._backup_tester_v6_20261201;
