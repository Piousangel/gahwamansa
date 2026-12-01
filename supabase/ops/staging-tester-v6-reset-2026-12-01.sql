-- staging 테스터 v5 동의·답 초기화 2026-12-01(오너 승인 O-9, 절차 docs/team/ops/2026-12-01-staging-rollout.md O-9 ⑦).
-- **staging 전용. 오너가 postgres(SQL Editor)에서 절마다 따로** 실행한다. production·공유 로컬·자동 실행 금지.
-- 왜: 0068 게이트(parent_month_scope)는 동의 버전 v6 이상만 '최근 한 달'·'챙겨 드릴 거리'를 연다. staging 테스터는 v5 이하로 동의한 채라
--   v6 화면을 볼 수 없다 → 동의 표시를 지워 앱이 v6 동의(P2)를 다시 묻게 한다. 답은 그 동의(v5)로 받은 것이라 함께 지운다.
-- 범위: 어르신(role parent) + 동의 중(consented_at 있음) + 게이트 미통과(parent_month_scope = false, 즉 v6 미만·목록 밖 버전).
--   심사 가족(is_review)은 뺀다(심사 접근을 깨지 않게). 테스터 표시(is_test) 여부는 [A]에 나눠 보여 주기만 한다(staging은 전원 테스터).
-- 지우는 것(withdraw_consent 0019와 같은 결과): answers 전부, profiles.consented_at·consent_version → null
--   (0061 트리거가 recall_picks·pass_on_picks도 지운다), 미발송 '첫 답' 알림 큐(parent_first_answer)는 처리 표시(지운 답의 알림이 나가지 않게, 재시드 [3]과 같은 이유).
--   이력: consent_events에 'withdrawn'(직전 버전) 한 줄씩 — 프로필 상태와 이력이 어긋나지 않게(운영자 초기화임은 백업 표·이 파일·PR이 증빙).
-- 남기는 것: daily_sessions(도장·연속 기록), 응원, 이벤트, 콘텐츠 커서, 가족 연결. dev_reset_enabled 스위치는 건드리지 않는다.
-- 백업: _backup_tester_v6_20261201_{profiles,answers,recall,pass_on} — 보관용 기록(복원 SQL 없음). 앱·anon·서비스 역할 권한 0, RLS 켬.
--   답 31일 보관 원칙대로 **2027-01-01(실행 날 + 31일)까지 [D]로 지운다**(실행 날이 다르면 그날 + 31일).
-- 가드(production 차단, 0051 server_flag_seed_local의 'Vault project_url로 원격 판별' 관례를 staging 판별로 넓힘):
--   ① [B] set_config 줄의 <staging-ref>를 app/env/staging.env 의 ref(소문자 20자)로 바꿔야 한다 — 형식이 아니면 멈춤
--   ② Vault project_url이 https://<그 ref>.supabase.co 여야 한다 — 다른 프로젝트(production) 탭에서 돌리면 멈춤, Vault가 없으면(로컬) 멈춤
--   ③ 개발 스위치 dev_reset_enabled가 켜져 있어야 한다 — production은 늘 꺼짐(remote-checks가 강제), staging은 11-19부터 켜짐
--   멈추면 [B] 전체가 되돌려진다(한 트랜잭션). 멱등: 다시 돌리면 대상 0명 → 백업·삭제 0행.
-- 시험: 임시 스택(0069까지)에서 가짜 v5·v6 어르신으로 실행 — 결과는 PR 본문. 글자 검사: supabase/ops/staging-tester-reset.test.mjs

-- [A] 사전 확인(읽기만). 맨 아래 합계 줄(is_test·consent_version 빈칸)의 parents가 0이면 [B]를 건너뛴다. 합계 줄 숫자 = 지워질 행 수(리드에게 보낼 값).
select f.is_test, p.consent_version, count(*) as parents,
       sum((select count(*) from public.answers a where a.parent_id = p.id)) as answers,
       sum((select count(*) from public.recall_picks r where r.parent_id = p.id)) as recall_picks,
       sum((select count(*) from public.pass_on_picks o where o.parent_id = p.id)) as pass_on_picks,
       sum((select count(*) from public.notification_queue nq where nq.kind = 'parent_first_answer' and nq.sent_at is null
                                                     and nq.payload ->> 'parent_id' = p.id::text)) as first_answer_queue
  from public.profiles p join public.families f on f.id = p.family_id
 where p.role = 'parent' and p.consented_at is not null and not f.is_review and not public.parent_month_scope(p.id)
 group by rollup (f.is_test, p.consent_version)
 order by 1 nulls last, 2 nulls last;

-- [B] 초기화(한 트랜잭션). set_config 줄의 자리표시(꺾쇠 staging-ref)만 staging ref로 바꾼다. 결과 표 한 줄 — remaining_targets 0이 정상.
begin;
select set_config('bumo.reset_ref', '<staging-ref>', true);
do $$
declare
  v_ref text := current_setting('bumo.reset_ref', true);
  v_url text;
begin
  if v_ref is null or v_ref !~ '^[a-z]{20}$' then
    raise exception '중단: [B] set_config 줄의 <staging-ref>를 staging ref(소문자 20자)로 바꾸세요(지금 %)', coalesce(v_ref, 'null');
  end if;
  select rtrim(decrypted_secret, '/') into v_url from vault.decrypted_secrets where name = 'project_url';
  if v_url is null then
    raise exception '중단: Vault project_url이 없어요 — 원격 staging DB가 아닙니다';
  end if;
  if v_url is distinct from 'https://' || v_ref || '.supabase.co' then
    raise exception '중단: 이 DB의 project_url(%)이 입력한 staging ref와 달라요 — SQL Editor의 프로젝트를 확인하세요', v_url;
  end if;
  if not public.server_flag('dev_reset_enabled') then
    raise exception '중단: dev_reset_enabled가 꺼져 있어요 — production이거나 QA 스위치가 꺼진 staging입니다(staging이면 리드에게 알림)';
  end if;
end $$;

create temp table _reset_targets on commit drop as
select p.id, p.family_id, f.is_test, p.consented_at, p.consent_version
  from public.profiles p join public.families f on f.id = p.family_id
 where p.role = 'parent' and p.consented_at is not null and not f.is_review and not public.parent_month_scope(p.id);
-- 대상 프로필을 잠근다(앱의 동의·답 저장과 줄 세움, withdraw_consent와 같은 잠금). 다시 잠근 뒤 동의 상태가 바뀐 행은 아래 조건에서 빠진다.
select 1 from public.profiles where id in (select id from _reset_targets) order by id for update;

create table if not exists public._backup_tester_v6_20261201_profiles
  (profile_id uuid, family_id uuid, is_test boolean, consented_at timestamptz, consent_version text, backed_up_at timestamptz);
create table if not exists public._backup_tester_v6_20261201_answers (like public.answers);
create table if not exists public._backup_tester_v6_20261201_recall (like public.recall_picks);
create table if not exists public._backup_tester_v6_20261201_pass_on (like public.pass_on_picks);
revoke all on public._backup_tester_v6_20261201_profiles, public._backup_tester_v6_20261201_answers,
              public._backup_tester_v6_20261201_recall, public._backup_tester_v6_20261201_pass_on
  from public, anon, authenticated, service_role;
alter table public._backup_tester_v6_20261201_profiles enable row level security;
alter table public._backup_tester_v6_20261201_answers enable row level security;
alter table public._backup_tester_v6_20261201_recall enable row level security;
alter table public._backup_tester_v6_20261201_pass_on enable row level security;

insert into public._backup_tester_v6_20261201_profiles select id, family_id, is_test, consented_at, consent_version, now() from _reset_targets;
insert into public._backup_tester_v6_20261201_answers select a.* from public.answers a where a.parent_id in (select id from _reset_targets);
insert into public._backup_tester_v6_20261201_recall select r.* from public.recall_picks r where r.parent_id in (select id from _reset_targets);
insert into public._backup_tester_v6_20261201_pass_on select o.* from public.pass_on_picks o where o.parent_id in (select id from _reset_targets);

update public.notification_queue set sent_at = now()
 where kind = 'parent_first_answer' and sent_at is null and payload ->> 'parent_id' in (select id::text from _reset_targets);
delete from public.answers where parent_id in (select id from _reset_targets);
insert into public.consent_events (parent_id, family_id, action, version)
select id, family_id, 'withdrawn', consent_version from _reset_targets;
update public.profiles p set consented_at = null, consent_version = null   -- 0061 트리거가 recall_picks·pass_on_picks 삭제
  from _reset_targets t where p.id = t.id;

select (select count(*) from _reset_targets) as reset_parents,
       (select count(*) from public._backup_tester_v6_20261201_answers) as backup_answers_total,
       (select count(*) from public._backup_tester_v6_20261201_recall) as backup_recall_total,
       (select count(*) from public.profiles p join public.families f on f.id = p.family_id
         where p.role = 'parent' and p.consented_at is not null and not f.is_review and not public.parent_month_scope(p.id)) as remaining_targets;
commit;

-- [C] 사후 확인(읽기만). 기대: v6_or_more = 초기화 전 v6 수 그대로, below_v6_consented 0, answers_of_reset 0, picks_of_reset 0.
select count(*) filter (where p.consented_at is not null and public.parent_month_scope(p.id)) as v6_or_more,
       count(*) filter (where p.consented_at is not null and not public.parent_month_scope(p.id) and not f.is_review) as below_v6_consented,
       (select count(*) from public.answers a where a.parent_id in (select profile_id from public._backup_tester_v6_20261201_profiles)
           and a.answered_at < (select min(backed_up_at) from public._backup_tester_v6_20261201_profiles)) as answers_of_reset,
       (select count(*) from public.recall_picks r where r.parent_id in (select profile_id from public._backup_tester_v6_20261201_profiles)
           and r.picked_at < (select min(backed_up_at) from public._backup_tester_v6_20261201_profiles)) as picks_of_reset
  from public.profiles p join public.families f on f.id = p.family_id
 where p.role = 'parent';

-- [D] 백업 파기 — 2027-01-01(실행 날 + 31일)에 실행. 리드 대장에 '파기함'을 남긴다.
-- drop table public._backup_tester_v6_20261201_profiles, public._backup_tester_v6_20261201_answers,
--            public._backup_tester_v6_20261201_recall, public._backup_tester_v6_20261201_pass_on;
