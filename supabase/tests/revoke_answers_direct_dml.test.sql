-- 0072 answers 직접 쓰기 차단 테스트 (pgTAP). 실행: npx supabase test db
-- 보호하는 것(2026-12-20 독립 3P 감사 L-1):
--   (1) answers_insert 정책이 없고 public·anon·authenticated의 answers INSERT·UPDATE·DELETE 권한이 회수돼 있다.
--   (2) 동의한 어르신도 answers에 직접 INSERT(오늘·미래 2099-01-01)·UPDATE·DELETE할 수 없다(42501).
--   (3) save_answer(SECURITY DEFINER) RPC는 정상 동작해 답 저장·갱신이 된다.
--   (4) ③을 넘긴 날(0061 skipped)에는 save_answer('skipped')도, 직접 INSERT('42501')도 모두 막혀 답이 0건으로 유지된다.
begin;
select plan(23);
select set_config('bumo.allow_content_delete', 'on', true); -- 테스트 픽스처: 게시 콘텐츠 삭제 금지(0024)의 명시적 예외
delete from public.answers; delete from public.daily_sessions; delete from public.content_photos; delete from public.content_questions;

-- ---------- 카탈로그·권한(1~7) ----------
select is((select count(*)::int from pg_policies
            where schemaname = 'public' and tablename = 'answers' and policyname = 'answers_insert'),
          0, 'answers_insert 정책이 제거됐다');
select is((select count(*)::int from pg_policies
            where schemaname = 'public' and tablename = 'answers' and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')),
          0, 'answers에 쓰기 정책이 하나도 없다');
select ok(exists (select 1 from pg_policies
                   where schemaname = 'public' and tablename = 'answers' and policyname = 'answers_read' and cmd = 'SELECT'),
          'answers_read(SELECT) 정책은 유지된다');
select ok(not has_table_privilege('authenticated', 'public.answers', 'insert')
      and not has_table_privilege('authenticated', 'public.answers', 'update')
      and not has_table_privilege('authenticated', 'public.answers', 'delete')
      and not has_table_privilege('authenticated', 'public.answers', 'truncate'),
          'authenticated는 answers에 INSERT·UPDATE·DELETE·TRUNCATE 권한이 없다');
select ok(not has_table_privilege('anon', 'public.answers', 'select')
      and not has_table_privilege('anon', 'public.answers', 'insert')
      and not has_table_privilege('anon', 'public.answers', 'update')
      and not has_table_privilege('anon', 'public.answers', 'delete')
      and not has_table_privilege('anon', 'public.answers', 'truncate'),
          'anon은 answers에 어떤 표 권한도 없다');
select ok(not has_table_privilege('public', 'public.answers', 'insert')
      and not has_table_privilege('public', 'public.answers', 'update')
      and not has_table_privilege('public', 'public.answers', 'delete'),
          'PUBLIC에도 answers 쓰기 권한이 없다');
select ok(has_table_privilege('authenticated', 'public.answers', 'select')
      and has_function_privilege('authenticated', 'public.save_answer(uuid, text)', 'execute'),
          'authenticated는 answers SELECT와 save_answer RPC 실행 권한을 유지한다');

-- ---------- 시드 ----------
insert into auth.users (id, aud, role, is_anonymous) values
  ('70720000-0000-0000-0000-0000000000c1', 'authenticated', 'authenticated', false),
  ('70720000-0000-0000-0000-0000000000a1', 'authenticated', 'authenticated', true);
insert into public.families (id, created_by) values
  ('7072f000-0000-0000-0000-000000000001', '70720000-0000-0000-0000-0000000000c1');
insert into public.profiles (id, user_id, family_id, role, consented_at, consent_version) values
  ('7072b000-0000-0000-0000-0000000000c1', '70720000-0000-0000-0000-0000000000c1', '7072f000-0000-0000-0000-000000000001', 'child', null, null),
  ('7072b000-0000-0000-0000-0000000000a1', '70720000-0000-0000-0000-0000000000a1', '7072f000-0000-0000-0000-000000000001', 'parent', now(), 'v6');
insert into public.content_photos (day_index, image_url, caption, keyword, recall_questions) values
  (1, 'https://example.supabase.co/storage/v1/object/public/photos/d1.jpg', '장터', '장터', array['무엇이 보이나요?', '어디 같나요?']);
insert into public.content_questions (id, day_index, option_a, option_b, prompt) values
  ('7072c000-0000-0000-0000-000000000001', 1, '바다', '산', '바다와 산 중 어디가 끌리세요?');

create function pg_temp.act_as(p_uid uuid, p_anon boolean) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'is_anonymous', p_anon)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid, boolean) to public;

-- ---------- 동의한 어르신: 직접 INSERT 차단(오늘·미래 날짜) + save_answer 정상(8~16) ----------
select pg_temp.act_as('70720000-0000-0000-0000-0000000000a1', true);
select throws_ok($$ insert into public.answers (family_id, parent_id, question_id, choice)
  values ('7072f000-0000-0000-0000-000000000001', '7072b000-0000-0000-0000-0000000000a1', '7072c000-0000-0000-0000-000000000001', 'A') $$,
  '42501', null, '동의한 어르신도 answers에 직접 INSERT할 수 없다');
select throws_ok($$ insert into public.answers (family_id, parent_id, question_id, choice, session_date)
  values ('7072f000-0000-0000-0000-000000000001', '7072b000-0000-0000-0000-0000000000a1', '7072c000-0000-0000-0000-000000000001', 'A', date '2099-01-01') $$,
  '42501', null, '미래 session_date(2099-01-01) 직접 INSERT로 31일 파기를 우회할 수 없다');

select lives_ok($$ select public.save_answer('7072c000-0000-0000-0000-000000000001', 'A') $$,
  'save_answer(SECURITY DEFINER) RPC로 첫 답을 저장할 수 있다');
reset role;
select is((select choice::text || ':' || count(*)::text from public.answers
            where parent_id = '7072b000-0000-0000-0000-0000000000a1' and session_date = public.kst_today()
            group by choice),
          'A:1', 'save_answer가 오늘 날짜(kst_today)로 1행을 저장했다');

select pg_temp.act_as('70720000-0000-0000-0000-0000000000a1', true);
select lives_ok($$ select public.save_answer('7072c000-0000-0000-0000-000000000001', 'B') $$,
  'save_answer RPC로 같은 날 답을 갱신할 수 있다');
reset role;
select is((select choice::text || ':' || count(*)::text from public.answers
            where parent_id = '7072b000-0000-0000-0000-0000000000a1' and session_date = public.kst_today()
            group by choice),
          'B:1', 'save_answer 재호출이 기존 1행을 B로 갱신했다');

select pg_temp.act_as('70720000-0000-0000-0000-0000000000a1', true);
select throws_ok($$ update public.answers set choice = 'A' where parent_id = '7072b000-0000-0000-0000-0000000000a1' $$,
  '42501', null, '동의한 어르신도 answers를 직접 UPDATE할 수 없다');
select throws_ok($$ delete from public.answers where parent_id = '7072b000-0000-0000-0000-0000000000a1' $$,
  '42501', null, '동의한 어르신도 answers를 직접 DELETE할 수 없다');
select is((select count(*)::int from public.answers), 1, '동의한 어르신은 본인 답변을 계속 조회할 수 있다(answers_read 유지)'); -- rls:의도 RLS 확인: 본인 답 1행 조회 유지

-- ---------- ③ 넘긴 날(0061) 불변식 우회 차단(17~19) ----------
select public.record_session_step('question', 5, true, 4);
select throws_like($$ select public.save_answer('7072c000-0000-0000-0000-000000000001', 'A') $$,
  '%skipped%', '③을 넘긴 날에는 save_answer가 skipped로 거부한다');
select throws_ok($$ insert into public.answers (family_id, parent_id, question_id, choice)
  values ('7072f000-0000-0000-0000-000000000001', '7072b000-0000-0000-0000-0000000000a1', '7072c000-0000-0000-0000-000000000001', 'A') $$,
  '42501', null, '③을 넘긴 날 직접 INSERT로 넘김 불변식을 우회할 수 없다');
reset role;
select is((select count(*)::int from public.answers where parent_id = '7072b000-0000-0000-0000-0000000000a1'),
          0, '③을 넘긴 날에는 answers에 행이 남지 않는다');

-- ---------- anon 전면 차단(20~23) ----------
set local role anon;
select throws_ok($$ insert into public.answers (family_id, parent_id, question_id, choice)
  values ('7072f000-0000-0000-0000-000000000001', '7072b000-0000-0000-0000-0000000000a1', '7072c000-0000-0000-0000-000000000001', 'A') $$,
  '42501', null, 'anon은 answers에 직접 INSERT할 수 없다');
select throws_ok($$ update public.answers set choice = 'A' $$,
  '42501', null, 'anon은 answers를 직접 UPDATE할 수 없다');
select throws_ok($$ delete from public.answers $$,
  '42501', null, 'anon은 answers를 직접 DELETE할 수 없다');
select throws_ok($$ select public.save_answer('7072c000-0000-0000-0000-000000000001', 'A') $$,
  '42501', null, 'anon은 save_answer RPC도 실행할 수 없다');

select * from finish();
rollback;
