-- 0071 테스트 (pgTAP): 알림을 켠 순간 첫 답 알림 보충(팀 결정 D8, three-day-scenario §9). 실행: npx supabase test db
-- 보호하는 것: 켜기 전 답 → 이후 켜기(토큰 저장) → 큐 1건·기록 행 삭제·이어서 claim이 발송 대상으로 만듦, 두 번(두 기기) 켜도 중복 없음,
--             이미 sent/failed/claimed/backfill인 자녀는 건드리지 않음, 3일 지난 답·자녀 연결 전 답 제외, 심사 가족·철회한 어르신 제외,
--             형제 자녀 독립(기록은 각자, 미처리 큐는 가족당 1줄), 반환 계약·ACL 불변, 큐 payload에 답 글자 없음.
-- 동시성은 단일 트랜잭션 pgTAP로 재현할 수 없다: register_push_token 맨 앞의 profiles 행 잠금(for update)이 같은 자녀의 동시 등록을 줄 세우고,
--   뒤 호출은 앞 호출이 지운 기록 행을 못 찾아 no-op이라는 근거를 "두 번째 등록 무변화" 시험(순차 등가)으로 확인한다.
begin;
select plan(22);
select set_config('bumo.allow_content_delete', 'on', true); -- 테스트 픽스처: 게시 콘텐츠 삭제 금지(0024)의 명시적 예외
delete from public.answers; delete from public.content_photos; delete from public.content_questions;
delete from public.notification_queue; delete from public.cheers; delete from public.push_copy; delete from public.push_runs; delete from public.first_answer_notices;

-- 사용자: 자녀 c1~c9(c9는 backfill), 어르신 a1 a3 a5 a6 a7 a8
insert into auth.users (id, aud, role, is_anonymous)
select ('71710000-0000-0000-0000-0000000000' || k)::uuid, 'authenticated', 'authenticated', k like 'a%'
  from unnest(array['c1','c2','c3','c4','c5','c6','c7','c8','c9','a1','a3','a5','a6','a7','a8']) k;
insert into public.families (id, created_by, parent_title, is_review) values
  ('71710000-0000-0000-0000-0000000000f1', '71710000-0000-0000-0000-0000000000c1', '부모님', false), -- 주 시나리오(형제 c1 c2 c4 c8)
  ('71710000-0000-0000-0000-0000000000f2', '71710000-0000-0000-0000-0000000000c3', '부모님', false), -- 답이 4일 전
  ('71710000-0000-0000-0000-0000000000f5', '71710000-0000-0000-0000-0000000000c5', '부모님', false), -- 답이 자녀 연결 전
  ('71710000-0000-0000-0000-0000000000f6', '71710000-0000-0000-0000-0000000000c6', '부모님', true),  -- 심사 가족
  ('71710000-0000-0000-0000-0000000000f7', '71710000-0000-0000-0000-0000000000c7', '부모님', false), -- 철회한 어르신
  ('71710000-0000-0000-0000-0000000000f8', '71710000-0000-0000-0000-0000000000c9', '부모님', false); -- backfill
-- 자녀 프로필(연결 5일 전).
insert into public.profiles (id, user_id, family_id, role, push_enabled, push_consented_at, created_at) values
  ('71710000-0000-0000-0000-00000000c001', '71710000-0000-0000-0000-0000000000c1', '71710000-0000-0000-0000-0000000000f1', 'child', false, null, now() - interval '5 days'), -- 알림 꺼 있음
  ('71710000-0000-0000-0000-00000000c002', '71710000-0000-0000-0000-0000000000c2', '71710000-0000-0000-0000-0000000000f1', 'child', true, now(), now() - interval '5 days'), -- 이미 sent
  ('71710000-0000-0000-0000-00000000c004', '71710000-0000-0000-0000-0000000000c4', '71710000-0000-0000-0000-0000000000f1', 'child', true, now(), now() - interval '5 days'), -- no_token 형제
  ('71710000-0000-0000-0000-00000000c008', '71710000-0000-0000-0000-0000000000c8', '71710000-0000-0000-0000-0000000000f1', 'child', true, now(), now() - interval '5 days'), -- failed
  ('71710000-0000-0000-0000-00000000c003', '71710000-0000-0000-0000-0000000000c3', '71710000-0000-0000-0000-0000000000f2', 'child', true, now(), now() - interval '10 days'),
  ('71710000-0000-0000-0000-00000000c005', '71710000-0000-0000-0000-0000000000c5', '71710000-0000-0000-0000-0000000000f5', 'child', true, now(), now()),
  ('71710000-0000-0000-0000-00000000c006', '71710000-0000-0000-0000-0000000000c6', '71710000-0000-0000-0000-0000000000f6', 'child', true, now(), now() - interval '5 days'),
  ('71710000-0000-0000-0000-00000000c007', '71710000-0000-0000-0000-0000000000c7', '71710000-0000-0000-0000-0000000000f7', 'child', true, now(), now() - interval '5 days'),
  ('71710000-0000-0000-0000-00000000c009', '71710000-0000-0000-0000-0000000000c9', '71710000-0000-0000-0000-0000000000f8', 'child', true, now(), now() - interval '5 days');
insert into public.profiles (id, user_id, family_id, role, consented_at, parent_title, push_enabled, push_consented_at, created_at) values
  ('71710000-0000-0000-0000-00000000a001', '71710000-0000-0000-0000-0000000000a1', '71710000-0000-0000-0000-0000000000f1', 'parent', now(), '엄마', true, now(), now() - interval '6 days'),
  ('71710000-0000-0000-0000-00000000a003', '71710000-0000-0000-0000-0000000000a3', '71710000-0000-0000-0000-0000000000f2', 'parent', now(), '엄마', true, now(), now() - interval '10 days'),
  ('71710000-0000-0000-0000-00000000a005', '71710000-0000-0000-0000-0000000000a5', '71710000-0000-0000-0000-0000000000f5', 'parent', now(), '엄마', true, now(), now() - interval '6 days'),
  ('71710000-0000-0000-0000-00000000a006', '71710000-0000-0000-0000-0000000000a6', '71710000-0000-0000-0000-0000000000f6', 'parent', now(), '엄마', true, now(), now() - interval '6 days'),
  ('71710000-0000-0000-0000-00000000a007', '71710000-0000-0000-0000-0000000000a7', '71710000-0000-0000-0000-0000000000f7', 'parent', null, '엄마', true, now(), now() - interval '6 days'), -- 동의 철회
  ('71710000-0000-0000-0000-00000000a008', '71710000-0000-0000-0000-0000000000a8', '71710000-0000-0000-0000-0000000000f8', 'parent', now(), '엄마', true, now(), now() - interval '6 days');
insert into public.content_questions (id, day_index, option_a, option_b, prompt) values
  ('71710000-0000-0000-0000-00000000d0d1', 1, '가을', '봄', 'q1');
-- 답: 1일 전(f1, f6, f7, f8, f5는 2일 전이지만 자녀 연결 = 지금), 4일 전(f2)
insert into public.answers (family_id, parent_id, question_id, choice, session_date, answered_at) values
  ('71710000-0000-0000-0000-0000000000f1', '71710000-0000-0000-0000-00000000a001', '71710000-0000-0000-0000-00000000d0d1', 'A', public.kst_today() - 1, now() - interval '1 day'),
  ('71710000-0000-0000-0000-0000000000f2', '71710000-0000-0000-0000-00000000a003', '71710000-0000-0000-0000-00000000d0d1', 'A', public.kst_today() - 4, now() - interval '4 days'),
  ('71710000-0000-0000-0000-0000000000f5', '71710000-0000-0000-0000-00000000a005', '71710000-0000-0000-0000-00000000d0d1', 'A', public.kst_today() - 2, now() - interval '2 days'),
  ('71710000-0000-0000-0000-0000000000f6', '71710000-0000-0000-0000-00000000a006', '71710000-0000-0000-0000-00000000d0d1', 'A', public.kst_today() - 1, now() - interval '1 day'),
  ('71710000-0000-0000-0000-0000000000f7', '71710000-0000-0000-0000-00000000a007', '71710000-0000-0000-0000-00000000d0d1', 'A', public.kst_today() - 1, now() - interval '1 day'),
  ('71710000-0000-0000-0000-0000000000f8', '71710000-0000-0000-0000-00000000a008', '71710000-0000-0000-0000-00000000d0d1', 'A', public.kst_today() - 1, now() - interval '1 day');
-- 첫 답 기록: 0052 claim이 남겼을 모양
insert into public.first_answer_notices (child_id, family_id, status, reason) values
  ('71710000-0000-0000-0000-00000000c001', '71710000-0000-0000-0000-0000000000f1', 'skipped', 'not_reachable'),
  ('71710000-0000-0000-0000-00000000c002', '71710000-0000-0000-0000-0000000000f1', 'sent', null),
  ('71710000-0000-0000-0000-00000000c004', '71710000-0000-0000-0000-0000000000f1', 'no_token', null),
  ('71710000-0000-0000-0000-00000000c008', '71710000-0000-0000-0000-0000000000f1', 'failed', null),
  ('71710000-0000-0000-0000-00000000c003', '71710000-0000-0000-0000-0000000000f2', 'no_token', null),
  ('71710000-0000-0000-0000-00000000c005', '71710000-0000-0000-0000-0000000000f5', 'no_token', null),
  ('71710000-0000-0000-0000-00000000c006', '71710000-0000-0000-0000-0000000000f6', 'skipped', 'not_reachable'),
  ('71710000-0000-0000-0000-00000000c007', '71710000-0000-0000-0000-0000000000f7', 'no_token', null),
  ('71710000-0000-0000-0000-00000000c009', '71710000-0000-0000-0000-0000000000f8', 'skipped', 'backfill');
insert into public.push_copy (kind, title, body) values ('parent_first_answer', '{호칭}께서 첫 답을 고르셨어요', '앨범에서 보고 이야기해 볼까요?');

create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'is_anonymous', false)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid) to public;
create function pg_temp.reg(p_k text, p_n int default 1) returns jsonb language sql as $$
  select public.register_push_token('fa71_' || p_k || '_0000000000000' || p_n, 'android')
$$;
grant execute on function pg_temp.reg(text, int) to public;
create function pg_temp.q(p_family text) returns int language sql as $$
  select count(*)::int from public.notification_queue where kind = 'parent_first_answer' and sent_at is null
                                                           and family_id = ('71710000-0000-0000-0000-0000000000' || p_family)::uuid
$$;
create function pg_temp.st(p_child text) returns text language sql as $$
  select coalesce((select status || coalesce(':' || reason, '') from public.first_answer_notices where child_id = ('71710000-0000-0000-0000-00000000' || p_child)::uuid), '-')
$$;
create function pg_temp.first_targets() returns jsonb language sql as $$
  select coalesce(jsonb_agg(distinct t ->> 'profile_id'), '[]'::jsonb)
    from jsonb_array_elements(public.push_events_claim(((public.kst_today()::timestamp + time '10:00') at time zone 'Asia/Seoul')) -> 'targets') t
   where t ->> 'kind' = 'parent_first_answer'
$$;

-- ACL(새 함수 없음 = 내부 보조 함수 없음, register_push_token 그대로)
select ok(not has_function_privilege('anon', 'public.register_push_token(text, text)', 'execute')
      and has_function_privilege('authenticated', 'public.register_push_token(text, text)', 'execute'),
   'register_push_token 권한: anon 불가·authenticated 가능(0032와 같음; service_role은 Supabase 기본 grant 그대로라 단언하지 않음)');

-- 1) 알림이 꺼진 채 등록: 저장 안 됨 → 보충 없음
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c1');
select is(pg_temp.reg('c1'), '{"ok":true,"stored":false}'::jsonb, '받기 동의 전 등록은 stored:false(0062 그대로)');
reset role;
select is(pg_temp.q('f1') + (select count(*)::int from public.notification_queue), 0, '저장되지 않았으면 큐 없음');
select is(pg_temp.st('c001'), 'skipped:not_reachable', '그 자녀 기록은 그대로');

-- 2) 알림을 켜고 등록 → 큐 1건
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c1');
select public.set_push_enabled(true);
select is(pg_temp.reg('c1'), '{"ok":true,"stored":true}'::jsonb, '반환 계약 불변: {ok:true, stored:true}');
reset role;
select is(pg_temp.q('f1'), 1, '켜기 전 첫 답이 있던 자녀가 켜면 첫 답 큐 1건');
select is(pg_temp.st('c001'), '-', '소진 기록 행은 지워진다(claim이 다시 판단)');
select is((select payload from public.notification_queue where kind = 'parent_first_answer'),
          jsonb_build_object('parent_id', '71710000-0000-0000-0000-00000000a001'), '큐 payload는 어르신 id뿐(답 글자·시각 없음)');

-- 3) 두 번째 기기·같은 토큰 재등록: 변화 없음(동시 등록의 순차 등가)
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c1');
select pg_temp.reg('c1', 2); select pg_temp.reg('c1', 1);
reset role;
select is(pg_temp.q('f1'), 1, '두 번째 기기·재등록에도 큐는 1건(중복 없음)');

-- 4) 이미 sent·failed 자녀는 재발송 없음, backfill 행은 그대로
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c2'); select pg_temp.reg('c2');
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c8'); select pg_temp.reg('c8');
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c9'); select pg_temp.reg('c9');
reset role;
select is(pg_temp.st('c002') || ' ' || pg_temp.st('c008') || ' ' || pg_temp.st('c009'), 'sent failed skipped:backfill', 'sent·failed·backfill 행은 건드리지 않는다');
select is(pg_temp.q('f1') + pg_temp.q('f8'), 1, '그 등록들로 큐가 늘지 않는다');

-- 5) 제외: 4일 전 답, 자녀 연결 전 답, 심사 가족, 철회한 어르신
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c3'); select pg_temp.reg('c3');
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c5'); select pg_temp.reg('c5');
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c6'); select pg_temp.reg('c6');
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c7'); select pg_temp.reg('c7');
reset role;
select is(pg_temp.st('c003'), 'no_token', '3일 지난 답: 기록 그대로');
select is(pg_temp.st('c005'), 'no_token', '자녀 연결 전 답: 기록 그대로');
select is(pg_temp.st('c006'), 'skipped:not_reachable', '심사 가족: 기록 그대로');
select is(pg_temp.st('c007'), 'no_token', '동의 철회한 어르신의 답: 기록 그대로');
select is(pg_temp.q('f2') + pg_temp.q('f5') + pg_temp.q('f6') + pg_temp.q('f7'), 0, '제외 사례에는 큐가 없다');

-- 6) 어르신이 등록해도 보충 없음
select pg_temp.act_as('71710000-0000-0000-0000-0000000000a1'); select pg_temp.reg('a1');
reset role;
select is(pg_temp.q('f1'), 1, '어르신 등록은 큐에 영향 없음');

-- 7) 형제 독립: c4가 뒤에 켜면 자기 기록만 지우고, 미처리 큐는 가족당 1줄 그대로
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c4'); select pg_temp.reg('c4');
reset role;
select is(pg_temp.st('c004'), '-', '형제 c4도 자기 기록만 지워진다');
select is(pg_temp.q('f1'), 1, '미처리 큐 가드: 가족당 1줄');
select is(pg_temp.first_targets(), '["71710000-0000-0000-0000-00000000c001","71710000-0000-0000-0000-00000000c004"]'::jsonb,
          '이어서 기존 claim이 켠 두 자녀만 발송 대상으로 만든다(sent·failed 형제는 제외)');
select is(pg_temp.st('c001') || ' ' || pg_temp.st('c004') || ' ' || pg_temp.st('c002'), 'claimed claimed sent', '기록: 대상은 claimed, 이미 sent는 그대로');
-- 8) 소비 뒤 다시 켜도(claimed) 아무 일 없음
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c1'); select pg_temp.reg('c1', 3);
reset role;
select is(pg_temp.q('f1') + (select count(*)::int from public.first_answer_notices where status = 'claimed' and child_id = '71710000-0000-0000-0000-00000000c001'), 1,
          'claimed 이후 재등록: 새 큐 없음, 기록 그대로');

select * from finish();
rollback;
