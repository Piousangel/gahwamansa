-- 0071 테스트 (pgTAP): 알림을 켠 순간 첫 답 알림 보충(팀 결정 D8, three-day-scenario §9). 실행: npx supabase test db
-- 보호하는 것: 켜기 전 답 → 이후 켜기(토큰 저장) → 큐 1건·기록 행 삭제·이어서 claim이 발송 대상으로 만듦, 두 번(두 기기) 켜도 중복 없음,
--             이미 sent/failed/claimed/backfill인 자녀는 건드리지 않음, 3일 지난 답·자녀 연결 전 답 제외, 심사 가족·철회한 어르신 제외,
--             형제 자녀 독립(기록은 각자, 미처리 큐는 가족당 1줄), 반환 계약·ACL 불변, 큐 payload에 답 글자 없음.
-- 동시성은 단일 트랜잭션 pgTAP로 재현할 수 없다(근거는 마이그레이션 머리 주석 한 곳): '두 번째 등록 무변화' 시험(순차 등가)으로 확인한다.
begin;
select plan(30);
select set_config('bumo.allow_content_delete', 'on', true); -- 테스트 픽스처: 게시 콘텐츠 삭제 금지(0024)의 명시적 예외
delete from public.answers; delete from public.content_photos; delete from public.content_questions;
delete from public.notification_queue; delete from public.cheers; delete from public.push_copy; delete from public.push_runs; delete from public.first_answer_notices;

-- 사용자: 자녀 c1~c9(c9는 backfill), 어르신 a1 a3 a5 a6 a7 a8
insert into auth.users (id, aud, role, is_anonymous)
select ('71710000-0000-0000-0000-0000000000' || k)::uuid, 'authenticated', 'authenticated', k like 'a%'
  from unnest(array['c1','c2','c3','c4','c5','c6','c7','c8','c9','ca','cb','cc','cd','a9','aa','ab','ac','ad','a1','a3','a5','a6','a7','a8']) k;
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

-- 추가 가족 f9~fc: f9 = 철회한 어르신 a9(미처리 큐 보유) + 동의 중인 어르신 aa, f10 = 같은 어르신 ab의 큐가 이미 있음,
--   f11 = 기록 3일 경계 안쪽(2일 23시간 59분), f12 = 기록 3일 경계 바깥쪽(3일 1분)
insert into public.families (id, created_by, parent_title, is_review) values
  ('71710000-0000-0000-0000-0000000000f9', '71710000-0000-0000-0000-0000000000ca', '부모님', false),
  ('71710000-0000-0000-0000-0000000000fa', '71710000-0000-0000-0000-0000000000cb', '부모님', false),
  ('71710000-0000-0000-0000-0000000000fb', '71710000-0000-0000-0000-0000000000cc', '부모님', false),
  ('71710000-0000-0000-0000-0000000000fc', '71710000-0000-0000-0000-0000000000cd', '부모님', false);
insert into public.profiles (id, user_id, family_id, role, push_enabled, push_consented_at, created_at) values
  ('71710000-0000-0000-0000-00000000c00a', '71710000-0000-0000-0000-0000000000ca', '71710000-0000-0000-0000-0000000000f9', 'child', true, now(), now() - interval '5 days'),
  ('71710000-0000-0000-0000-00000000c00b', '71710000-0000-0000-0000-0000000000cb', '71710000-0000-0000-0000-0000000000fa', 'child', true, now(), now() - interval '5 days'),
  ('71710000-0000-0000-0000-00000000c00c', '71710000-0000-0000-0000-0000000000cc', '71710000-0000-0000-0000-0000000000fb', 'child', true, now(), now() - interval '5 days'),
  ('71710000-0000-0000-0000-00000000c00d', '71710000-0000-0000-0000-0000000000cd', '71710000-0000-0000-0000-0000000000fc', 'child', true, now(), now() - interval '5 days');
insert into public.profiles (id, user_id, family_id, role, consented_at, parent_title, push_enabled, push_consented_at, created_at) values
  ('71710000-0000-0000-0000-00000000a009', '71710000-0000-0000-0000-0000000000a9', '71710000-0000-0000-0000-0000000000f9', 'parent', null, '아빠', true, now(), now() - interval '6 days'), -- 철회
  ('71710000-0000-0000-0000-00000000a00a', '71710000-0000-0000-0000-0000000000aa', '71710000-0000-0000-0000-0000000000f9', 'parent', now(), '엄마', true, now(), now() - interval '6 days'),
  ('71710000-0000-0000-0000-00000000a00b', '71710000-0000-0000-0000-0000000000ab', '71710000-0000-0000-0000-0000000000fa', 'parent', now(), '엄마', true, now(), now() - interval '6 days'),
  ('71710000-0000-0000-0000-00000000a00c', '71710000-0000-0000-0000-0000000000ac', '71710000-0000-0000-0000-0000000000fb', 'parent', now(), '엄마', true, now(), now() - interval '6 days'),
  ('71710000-0000-0000-0000-00000000a00d', '71710000-0000-0000-0000-0000000000ad', '71710000-0000-0000-0000-0000000000fc', 'parent', now(), '엄마', true, now(), now() - interval '6 days');
insert into public.answers (family_id, parent_id, question_id, choice, session_date, answered_at) values
  ('71710000-0000-0000-0000-0000000000f9', '71710000-0000-0000-0000-00000000a00a', '71710000-0000-0000-0000-00000000d0d1', 'A', public.kst_today() - 1, now() - interval '1 day'),
  ('71710000-0000-0000-0000-0000000000fa', '71710000-0000-0000-0000-00000000a00b', '71710000-0000-0000-0000-00000000d0d1', 'A', public.kst_today() - 1, now() - interval '1 day'),
  ('71710000-0000-0000-0000-0000000000fb', '71710000-0000-0000-0000-00000000a00c', '71710000-0000-0000-0000-00000000d0d1', 'A', public.kst_today() - 3, now() - interval '2 days 23 hours 59 minutes'),
  ('71710000-0000-0000-0000-0000000000fc', '71710000-0000-0000-0000-00000000a00d', '71710000-0000-0000-0000-00000000d0d1', 'A', public.kst_today() - 1, now() - interval '1 day');
insert into public.first_answer_notices (child_id, family_id, status, reason, created_at) values
  ('71710000-0000-0000-0000-00000000c00a', '71710000-0000-0000-0000-0000000000f9', 'no_token', null, now()),
  ('71710000-0000-0000-0000-00000000c00b', '71710000-0000-0000-0000-0000000000fa', 'no_token', null, now()),
  ('71710000-0000-0000-0000-00000000c00c', '71710000-0000-0000-0000-0000000000fb', 'no_token', null, now() - interval '2 days 23 hours 59 minutes'),
  ('71710000-0000-0000-0000-00000000c00d', '71710000-0000-0000-0000-0000000000fc', 'no_token', null, now() - interval '3 days 1 minute');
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
select is(pg_temp.q('f1'), 0, '저장되지 않았으면 큐 없음');
select is(pg_temp.st('c001'), 'skipped:not_reachable', '그 자녀 기록은 그대로');

-- 2) 알림을 켜고 등록 → 큐 1건
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c1');
select public.set_push_enabled(true);
select is(pg_temp.reg('c1'), '{"ok":true,"stored":true}'::jsonb, '반환 계약 불변: {ok:true, stored:true}');
reset role;
select is(pg_temp.q('f1'), 1, '켜기 전 첫 답이 있던 자녀가 켜면 첫 답 큐 1건');
select is(pg_temp.st('c001'), '-', '소진 기록 행은 지워진다(claim이 다시 판단)');
select is((select payload from public.notification_queue where kind = 'parent_first_answer' and family_id = '71710000-0000-0000-0000-0000000000f1'),
          jsonb_build_object('parent_id', '71710000-0000-0000-0000-00000000a001'), '큐 payload는 어르신 id뿐(답 글자·시각 없음)');

select is(pg_temp.st('c004'), 'no_token', '형제 c4 기록은 c1이 켜도 그대로(자녀 단위 삭제, 가족 단위 아님)');

-- 3) 두 번째 기기·같은 토큰 재등록: 변화 없음(동시 등록의 순차 등가)
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c1');
select pg_temp.reg('c1', 2); select pg_temp.reg('c1', 3);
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
select is(pg_temp.st('c004') || ' ' || pg_temp.st('c003'), 'no_token no_token', '어르신(parent)이 등록해도 자녀 기록 행은 불변');

-- 7) 형제 독립: c4가 뒤에 켜면 자기 기록만 지우고, 미처리 큐는 가족당 1줄 그대로
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c4'); select pg_temp.reg('c4');
reset role;
select is(pg_temp.st('c004'), '-', '형제 c4도 자기 기록만 지워진다');
select is(pg_temp.q('f1'), 1, '미처리 큐 가드: 순차일 때 같은 어르신 큐는 가족당 1줄');
select is(pg_temp.first_targets(), '["71710000-0000-0000-0000-00000000c001","71710000-0000-0000-0000-00000000c004"]'::jsonb,
          '이어서 기존 claim이 켠 두 자녀만 발송 대상으로 만든다(sent·failed 형제는 제외)');
select is(pg_temp.st('c001') || ' ' || pg_temp.st('c004') || ' ' || pg_temp.st('c002'), 'claimed claimed sent', '기록: 대상은 claimed, 이미 sent는 그대로');
-- 8) 소비 뒤 다시 켜도(claimed) 아무 일 없음
select pg_temp.act_as('71710000-0000-0000-0000-0000000000c1'); select pg_temp.reg('c1', 4);
reset role;
select is(pg_temp.q('f1') + (select count(*)::int from public.first_answer_notices where status = 'claimed' and child_id = '71710000-0000-0000-0000-00000000c001'), 1,
          'claimed 이후 재등록: 새 큐 없음, 기록 그대로');

insert into public.notification_queue (family_id, kind, payload) values
  ('71710000-0000-0000-0000-0000000000f9', 'parent_first_answer', jsonb_build_object('parent_id', '71710000-0000-0000-0000-00000000a009')), -- 철회한 다른 어르신
  ('71710000-0000-0000-0000-0000000000fa', 'parent_first_answer', jsonb_build_object('parent_id', '71710000-0000-0000-0000-00000000a00b')); -- 같은 어르신
-- 9) 철회한 다른 어르신의 미처리 큐가 있어도 동의 중인 어르신 aa의 답으로 보충이 새로 들어간다
select pg_temp.act_as('71710000-0000-0000-0000-0000000000ca'); select pg_temp.reg('ca');
reset role;
select is((select jsonb_agg(payload ->> 'parent_id' order by payload ->> 'parent_id') from public.notification_queue
            where family_id = '71710000-0000-0000-0000-0000000000f9' and kind = 'parent_first_answer' and sent_at is null),
          '["71710000-0000-0000-0000-00000000a009","71710000-0000-0000-0000-00000000a00a"]'::jsonb, '다른(철회) 어르신 큐는 가드가 아니다: 동의 중인 어르신 큐가 추가된다');
select is(pg_temp.st('c00a'), '-', '그 자녀 기록 행은 지워진다');
-- 10) 같은 어르신의 미처리 큐가 이미 있으면 기록 행만 지우고 큐는 늘리지 않는다
select pg_temp.act_as('71710000-0000-0000-0000-0000000000cb'); select pg_temp.reg('cb');
reset role;
select is(pg_temp.q('fa'), 1, '같은 어르신 큐가 있으면 삽입 생략(큐 1줄 유지)');
select is(pg_temp.st('c00b'), '-', '기록 행은 지워져 claim이 처리');
-- 11) 3일 경계: 기록 2일 23시간 59분(안쪽)은 되살림, 3일 1분(바깥쪽)은 소진 그대로
select pg_temp.act_as('71710000-0000-0000-0000-0000000000cc'); select pg_temp.reg('cc');
select pg_temp.act_as('71710000-0000-0000-0000-0000000000cd'); select pg_temp.reg('cd');
reset role;
select is(pg_temp.st('c00c') || ' ' || pg_temp.q('fb')::text, '- 1', '경계 안쪽(기록·답 모두 3일 직전): 되살려 큐 1건');
select is(pg_temp.st('c00d') || ' ' || pg_temp.q('fc')::text, 'no_token 0', '오래전(3일 1분)에 소진된 자녀는 재발송 없음');

select * from finish();
rollback;
