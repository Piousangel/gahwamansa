-- 기획 v2.1 H3 '21시 이후 알림 처리 확인' 보강 시험 (pgTAP). push_window_boundary(분 단위 창·다음 날 08:00 발송)에 이어
-- 밤사이(21:00~07:59 KST) 상태가 바뀐 경우와 초 단위 경계·cron 시각을 지금 동작 그대로 고정한다. 동작은 바꾸지 않는다(0038·0041·0052·0062).
-- 실행: npx supabase test db (임시 스택 supabase/ops/replay-check.sh)
-- 보호하는 것:
--   ① 초 단위 경계: 20:59:59 열림, 21:00:00·07:59:59 닫힘(선점·kick 모두). 5분 cron(*/5)과 일일 cron(00:00 UTC = 09:00 KST) 시각.
--   ② 밤사이 응원 여러 개 → 다음 날 08:00 어르신께 한 번("응원이 n개"), 몰려 나가도 사람마다 종류당 1건.
--   ③ 밤사이 철회·로그아웃·알림 끔·계정 삭제: 보내지 않는다. 처리 표시·기록은 아래와 같다.
--      답 공유 철회(withdraw_consent) → 첫 답 큐만 처리, 자녀 기록 없음(다시 동의하고 새로 답하면 그때 첫 답)
--      자녀 로그아웃(unregister_push_token) → 첫 답 'no_token'(평생 1회가 지나감) / 어르신 알림 끔(set_push_enabled false) → 응원 처리 표시만
--      자녀 계정 삭제(마지막 자녀 → 가족 전체) → 응원·큐가 함께 지워져 아무것도 안 나감 / 어르신 계정 삭제 → 첫 답 큐 처리, 자녀 기록 없음
begin;
select plan(20);
select set_config('bumo.allow_content_delete', 'on', true); -- 테스트 픽스처: 게시 콘텐츠 삭제 금지(0024)의 명시적 예외
delete from public.notification_queue; delete from public.cheers; delete from public.push_copy; delete from public.cheer_texts;
delete from public.push_runs; delete from public.first_answer_notices;

-- 가족 6개: c = 자녀(일반 계정), a = 어르신(익명 계정). 모두 알림 켬·받기 동의·토큰 있음으로 시작
insert into auth.users (id, aud, role, is_anonymous)
select ('7b220000-0000-0000-0000-0000000000' || r || n)::uuid, 'authenticated', 'authenticated', r = 'a'
  from unnest(array['c', 'a']) r, generate_series(1, 6) n;
insert into public.families (id, created_by, parent_title)
select ('7b22f000-0000-0000-0000-00000000000' || n)::uuid, ('7b220000-0000-0000-0000-0000000000c' || n)::uuid, '부모님'
  from generate_series(1, 6) n;
insert into public.profiles (id, user_id, family_id, role, consented_at, parent_title, push_enabled, push_consented_at)
select ('7b22b000-0000-0000-0000-0000000000' || r || n)::uuid, ('7b220000-0000-0000-0000-0000000000' || r || n)::uuid,
       ('7b22f000-0000-0000-0000-00000000000' || n)::uuid, case r when 'c' then 'child' else 'parent' end,
       case r when 'a' then now() - interval '5 days' end, case r when 'a' then '엄마' end, true, now() - interval '5 days'
  from unnest(array['c', 'a']) r, generate_series(1, 6) n;
insert into public.device_tokens (user_id, token)
select ('7b220000-0000-0000-0000-0000000000' || r || n)::uuid, 'h3n_' || r || n || '_0000000000000001'
  from unnest(array['c', 'a']) r, generate_series(1, 6) n;
insert into public.push_copy (kind, title, body, body_fallback, body_many) values
  ('cheer_arrived', '가족이 보낸 응원이 왔어요', '{응원}', null, '응원이 {n}개 왔어요'),
  ('parent_connected', '{호칭} 폰과 연결됐어요', '고르신 답을 보여 줄지는 {호칭}께서 정해요', null, null),
  ('parent_reconnected', '{호칭} 폰과 다시 연결됐어요', '새 폰으로 이어졌어요. 지난 답은 그대로 있어요', null, null),
  ('parent_first_answer', '{호칭}께서 답을 고르셨어요', '앨범에서 보고 이야기해 볼까요?', null, null);
insert into public.cheer_texts (message_key, text) values ('love_you', '사랑해요, 오늘도 좋은 하루예요');

create function pg_temp.kst(p_day date, p_hms text) returns timestamptz language sql as $$
  select (p_day::text || ' ' || p_hms)::timestamp at time zone 'Asia/Seoul'
$$;
create function pg_temp.yesterday() returns date language sql as $$ select public.kst_today() - 1 $$;
create function pg_temp.today() returns date language sql as $$ select public.kst_today() $$;
create function pg_temp.pid(r text, n int) returns uuid language sql as $$ select ('7b22b000-0000-0000-0000-0000000000' || r || n)::uuid $$;
create function pg_temp.uid(r text, n int) returns uuid language sql as $$ select ('7b220000-0000-0000-0000-0000000000' || r || n)::uuid $$;
create function pg_temp.fam(n int) returns uuid language sql as $$ select ('7b22f000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.act_as(p_uid uuid, p_anon boolean) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'is_anonymous', p_anon)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid, boolean) to public;
create function pg_temp.mine(p jsonb) returns jsonb language sql as $$
  select coalesce(jsonb_agg(jsonb_build_object('to', t ->> 'profile_id', 'kind', t ->> 'kind', 'body', t ->> 'body') order by t ->> 'profile_id', t ->> 'kind'), '[]'::jsonb)
    from jsonb_array_elements(p -> 'targets') t where t ->> 'profile_id' like '7b22b000%'
$$;

-- ① cron 시각: 응원·첫 답은 5분마다(마지막 창 안 실행 20:55), 일일은 하루 한 번 00:00 UTC = 09:00 KST
select is((select schedule from cron.job where jobname = 'push-events'), '*/5 * * * *', 'push-events cron은 5분마다(20:55가 그날 마지막 창 안 실행)');
select is((select schedule from cron.job where jobname = 'push-daily'), '0 0 * * *', 'push-daily cron은 00:00 UTC = 09:00 KST 한 번(아침 08:00 응원과 1시간 떨어짐)');

-- 어제 밤(KST) 상황
-- 가족1: 딸이 21:10·22:00·23:30 응원 3개
insert into public.cheers (family_id, from_child, to_parent, message_key, sent_at)
select pg_temp.fam(1), pg_temp.pid('c', 1), pg_temp.pid('a', 1), 'love_you', pg_temp.kst(pg_temp.yesterday(), t)
  from unnest(array['21:10', '22:00', '23:30']) t;
-- 가족2·3·6: 어르신 첫 답 21:40(큐), 가족4·5: 딸 응원 21:30
insert into public.notification_queue (family_id, kind, payload, created_at)
select pg_temp.fam(n), 'parent_first_answer', jsonb_build_object('parent_id', pg_temp.pid('a', n)), pg_temp.kst(pg_temp.yesterday(), '21:40')
  from unnest(array[2, 3, 6]) n;
insert into public.cheers (family_id, from_child, to_parent, message_key, sent_at)
select pg_temp.fam(n), pg_temp.pid('c', n), pg_temp.pid('a', n), 'love_you', pg_temp.kst(pg_temp.yesterday(), '21:30')
  from unnest(array[4, 5]) n;

-- ① 초 단위 경계(창 밖은 선점하지 않으니 할 일이 그대로 남는다)
select is(public.push_events_claim(pg_temp.kst(pg_temp.yesterday(), '21:00:00')) ->> 'window_open', 'false', '21:00:00(KST)은 창 밖');
select is(public.push_events_claim(pg_temp.kst(pg_temp.today(), '07:59:59')) ->> 'window_open', 'false', '07:59:59(KST)는 창 밖');
select is(public.push_events_kick(pg_temp.kst(pg_temp.yesterday(), '21:00:00')) ->> 'status', 'outside_window', '21:00:00 kick은 함수를 부르지 않는다');
select is(public.push_events_kick(pg_temp.kst(pg_temp.yesterday(), '20:59:59')) ->> 'status', 'not_configured',
  '20:59:59 kick은 아직 창 안(설정 없는 시험 DB라 not_configured)');
select is((select count(*)::int from public.cheers where family_id::text like '7b22f000%' and notified_at is null), 5, '밤 응원 5개는 아침까지 그대로 기다린다');

-- ③ 밤사이 바뀐 것(23:00 무렵)
select pg_temp.act_as(pg_temp.uid('a', 2), true);
select public.withdraw_consent();                                           -- 가족2 어르신: 답 공유 철회
reset role;
select pg_temp.act_as(pg_temp.uid('c', 3), false);
select public.unregister_push_token('h3n_c3_0000000000000001');             -- 가족3 딸: 로그아웃
reset role;
select pg_temp.act_as(pg_temp.uid('a', 4), true);
select public.set_push_enabled(false);                                      -- 가족4 어르신: 알림 끔
reset role;
select public.account_delete_core(pg_temp.pid('c', 5));                      -- 가족5 딸(마지막 자녀): 계정 삭제 → 가족 전체
select public.account_delete_core(pg_temp.pid('a', 6));                      -- 가족6 어르신: 계정 삭제(자녀는 남음)
select is((select count(*)::int from public.families where id = pg_temp.fam(5)), 0, '가족5는 마지막 자녀 삭제로 가족째 지워졌다(응원도 함께)');

-- 다음 날 08:00 첫 실행
create temp table claimed as select public.push_events_claim(pg_temp.kst(pg_temp.today(), '08:00')) j;
select is((select j ->> 'window_open' from claimed), 'true', '08:00(KST) 첫 실행은 창 안');
select is(pg_temp.mine((select j from claimed)),
  jsonb_build_array(jsonb_build_object('to', pg_temp.pid('a', 1), 'kind', 'cheer_arrived', 'body', '응원이 3개 왔어요')),
  '08:00에 나가는 것은 가족1 어르신 응원 한 건뿐 — 밤 응원 3개는 "3개"로 묶이고, 철회·로그아웃·끔·삭제된 쪽은 안 나간다');
select is((select count(*)::int from jsonb_array_elements((select j from claimed) -> 'targets') t
            where t ->> 'profile_id' = pg_temp.pid('a', 1)::text), 1, '몰려 나가도 한 사람에게 응원 알림은 토큰당 한 건');

-- 가족2: 철회 → 큐만 처리, 자녀 기록 없음
select is((select sent_at from public.notification_queue where family_id = pg_temp.fam(2)), pg_temp.kst(pg_temp.today(), '08:00'),
  '가족2 첫 답 큐는 08:00에 처리 표시');
select is((select count(*)::int from public.first_answer_notices where child_id = pg_temp.pid('c', 2)), 0,
  '가족2 딸은 기록 없음 — 어르신이 다시 동의하고 새로 답하면 그때 첫 답 알림');
-- 가족3: 로그아웃 → no_token(평생 1회가 지나감)
select is((select status from public.first_answer_notices where child_id = pg_temp.pid('c', 3)), 'no_token',
  '가족3 딸은 밤에 로그아웃 → 아침에 no_token으로 기록(다시 로그인해도 첫 답 알림은 안 옴)');
-- 가족4: 알림 끔 → 응원 처리 표시만
select isnt((select notified_at from public.cheers where family_id = pg_temp.fam(4)), null, '가족4 응원은 보내지 않고 처리 표시(앱 P8에는 그대로 보임)');
select is((select count(*)::int from public.device_tokens where user_id = pg_temp.uid('a', 4)), 0, '가족4 어르신 토큰은 알림 끔 때 지워졌다(0062)');
-- 가족6: 어르신 삭제 → 큐 처리, 자녀 기록 없음
select is((select sent_at from public.notification_queue where family_id = pg_temp.fam(6)), pg_temp.kst(pg_temp.today(), '08:00'),
  '가족6 첫 답 큐는 처리 표시(어르신이 없으니 보내지 않음)');
select is((select count(*)::int from public.first_answer_notices where child_id = pg_temp.pid('c', 6)), 0, '가족6 딸은 기록 없음');

-- 남은 할 일 없음 → 08:05 kick은 쉬고, 20:59:59 선점은 창 안
select is(public.push_events_kick(pg_temp.kst(pg_temp.today(), '08:05')) ->> 'status', 'nothing_to_send', '08:05에는 밤 할 일이 남지 않아 cron이 함수를 부르지 않는다');
select is(public.push_events_claim(pg_temp.kst(pg_temp.today(), '20:59:59')) ->> 'window_open', 'true', '20:59:59(KST)는 창 안');

select * from finish();
rollback;
