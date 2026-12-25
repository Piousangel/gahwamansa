-- 0073 가족 사진·음성 편지 및 어르신 음성 답장 테스트 (pgTAP). 실행: npx supabase test db
-- 보호하는 것:
--   (1) family-media 비공개 버킷(512KB, audio/mp4·image/jpeg) + family_letters·parent_voice_replies 직접 DML 전면 차단(0072 승계).
--   (2) send_family_letter: 역할·가족 소속·경로 prefix·길이/쌍·일일 3회 한도·request_id 멱등·푸시 큐 적재.
--   (3) get_parent_latest_letter: 최근 31일 최신 1건 + 안 읽은 건수(자녀 호출 차단).
--   (4) save_parent_voice_reply: consented_at IS NOT NULL 필수, 서버 KST session_date, 일일 3회 한도, request_id 멱등, 푸시 큐 적재.
--   (5) get_child_voice_replies: 동의한 어르신만 + 1..31일 창 + 타 가족 격리.
--   (6) withdraw_consent·purge_expired_data·delete_my_account 시 즉시 삭제 + family_media_delete_queue 스토리지 큐 적재.
begin;
select plan(27);

-- ---------- 카탈로그·권한(1~6) ----------
select ok(exists (select 1 from storage.buckets
                   where id = 'family-media' and not public and file_size_limit = 524288
                     and allowed_mime_types @> array['audio/mp4', 'image/jpeg']),
          'family-media 비공개 버킷이 512KB·m4a/jpg 제한으로 존재한다');
select ok(not exists (select 1 from unnest(array['public', 'anon', 'authenticated']) r(role),
                                    unnest(array['public.family_letters', 'public.parent_voice_replies']) tbl(name),
                                    unnest(array['insert', 'update', 'delete', 'truncate']) pr(priv)
                       where has_table_privilege(r.role, tbl.name, pr.priv)),
          'public·anon·authenticated는 family_letters·parent_voice_replies 직접 쓰기 권한이 없다');
select is((select count(*)::int from pg_policies
            where schemaname = 'public' and tablename in ('family_letters', 'parent_voice_replies')
              and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')),
          0, 'family_letters·parent_voice_replies에 쓰기 RLS 정책이 없다');
select ok(not exists (select 1 from pg_policies
                       where schemaname = 'storage' and tablename = 'objects'
                         and policyname like 'family_media_%' and cmd in ('UPDATE', 'ALL')),
          'family-media Storage RLS에 UPDATE 정책이 없다');
select ok(has_function_privilege('authenticated', 'public.send_family_letter(uuid,text,text,text,int,uuid)', 'execute')
      and has_function_privilege('authenticated', 'public.get_parent_latest_letter()', 'execute')
      and has_function_privilege('authenticated', 'public.save_parent_voice_reply(text,int,uuid)', 'execute')
      and has_function_privilege('authenticated', 'public.get_child_voice_replies(int)', 'execute'),
          'authenticated는 0073 신규 RPC 4개를 실행할 수 있다');
select ok(not has_function_privilege('anon', 'public.send_family_letter(uuid,text,text,text,int,uuid)', 'execute')
      and not has_function_privilege('anon', 'public.get_parent_latest_letter()', 'execute')
      and not has_function_privilege('anon', 'public.save_parent_voice_reply(text,int,uuid)', 'execute')
      and not has_function_privilege('anon', 'public.get_child_voice_replies(int)', 'execute'),
          'anon은 0073 신규 RPC 4개를 실행할 수 없다');

-- ---------- 시드 ----------
insert into auth.users (id, aud, role, is_anonymous) values
  ('70730000-0000-0000-0000-0000000000c1', 'authenticated', 'authenticated', false),
  ('70730000-0000-0000-0000-0000000000a1', 'authenticated', 'authenticated', true),
  ('70730000-0000-0000-0000-0000000000a2', 'authenticated', 'authenticated', true),
  ('70730000-0000-0000-0000-0000000000c2', 'authenticated', 'authenticated', false);
insert into public.families (id, created_by, parent_title) values
  ('7073f000-0000-0000-0000-000000000001', '70730000-0000-0000-0000-0000000000c1', '엄마'),
  ('7073f000-0000-0000-0000-000000000002', '70730000-0000-0000-0000-0000000000c2', '부모님');
insert into public.profiles (id, user_id, family_id, role, consented_at, consent_version) values
  ('7073b000-0000-0000-0000-0000000000c1', '70730000-0000-0000-0000-0000000000c1', '7073f000-0000-0000-0000-000000000001', 'child', null, null),
  ('7073b000-0000-0000-0000-0000000000a1', '70730000-0000-0000-0000-0000000000a1', '7073f000-0000-0000-0000-000000000001', 'parent', now(), 'v6'),
  ('7073b000-0000-0000-0000-0000000000a2', '70730000-0000-0000-0000-0000000000a2', '7073f000-0000-0000-0000-000000000001', 'parent', null, null),
  ('7073b000-0000-0000-0000-0000000000c2', '70730000-0000-0000-0000-0000000000c2', '7073f000-0000-0000-0000-000000000002', 'child', null, null);

create function pg_temp.act_as(p_uid uuid, p_anon boolean) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'is_anonymous', p_anon)::text, true);
  execute 'set local role authenticated';
end $$;
grant execute on function pg_temp.act_as(uuid, boolean) to public;

-- ---------- 직접 INSERT 차단 + send_family_letter 검증(7~14) ----------
select pg_temp.act_as('70730000-0000-0000-0000-0000000000c1', false);
select throws_ok($$ insert into public.family_letters (family_id, from_child, to_parent, message_key)
  values ('7073f000-0000-0000-0000-000000000001', '7073b000-0000-0000-0000-0000000000c1', '7073b000-0000-0000-0000-0000000000a1', 'love_you') $$,
  '42501', null, '자녀는 family_letters에 직접 INSERT할 수 없다');
select is(public.send_family_letter('7073b000-0000-0000-0000-0000000000a1', 'love_you',
            '7073f000-0000-0000-0000-000000000002/7073b000-0000-0000-0000-0000000000c1/11111111-1111-4111-8111-111111111111.jpg',
            null, null, null) ->> 'reason',
          'invalid_media_path', '다른 가족 prefix 사진 경로는 거부한다');
select is(public.send_family_letter('7073b000-0000-0000-0000-0000000000a1', 'love_you',
            null,
            '7073f000-0000-0000-0000-000000000001/7073b000-0000-0000-0000-0000000000c1/11111111-1111-4111-8111-111111111111.m4a',
            20000, null) ->> 'reason',
          'invalid_voice_duration', '15000ms 초과 음성은 거부한다');
select is((public.send_family_letter('7073b000-0000-0000-0000-0000000000a1', 'love_you',
            '7073f000-0000-0000-0000-000000000001/7073b000-0000-0000-0000-0000000000c1/11111111-1111-4111-8111-111111111111.jpg',
            '7073f000-0000-0000-0000-000000000001/7073b000-0000-0000-0000-0000000000c1/22222222-2222-4222-8222-222222222222.m4a',
            5000, '33333333-3333-4333-8333-333333333331') ->> 'ok')::boolean,
          true, '정상 가족 편지 1건 전송 성공');
-- 같은 request_id 재시도는 멱등
select is((public.send_family_letter('7073b000-0000-0000-0000-0000000000a1', 'love_you',
            null, null, null, '33333333-3333-4333-8333-333333333331') ->> 'ok')::boolean,
          true, '같은 request_id 재시도는 중복 없이 성공');
select ok((public.send_family_letter('7073b000-0000-0000-0000-0000000000a1', 'warm_day', null, null, null, '33333333-3333-4333-8333-333333333332') ->> 'ok')::boolean
      and (public.send_family_letter('7073b000-0000-0000-0000-0000000000a1', 'thanks_always', null, null, null, '33333333-3333-4333-8333-333333333333') ->> 'ok')::boolean,
          '일일 3회까지 가족 편지 전송 허용');
select is(public.send_family_letter('7073b000-0000-0000-0000-0000000000a1', 'peaceful_day', null, null, null, '33333333-3333-4333-8333-333333333334') ->> 'reason',
          'daily_limit', '4번째 가족 편지는 daily_limit로 차단');
reset role;
select is((select count(*)::int from public.notification_queue where family_id = '7073f000-0000-0000-0000-000000000001' and kind = 'family_letter'),
          3, '전송된 편지 3건이 family_letter 푸시 큐에 적재됐다');

-- ---------- get_parent_latest_letter & save_parent_voice_reply(15~22) ----------
select pg_temp.act_as('70730000-0000-0000-0000-0000000000a1', true);
select is((public.get_parent_latest_letter() ->> 'unread_count')::int, 3, '어르신은 안 읽은 편지 3건을 조회한다');
select is(public.get_parent_latest_letter() -> 'letter' ->> 'message_key', 'thanks_always', '최신 편지 1건을 반환한다');
select throws_ok($$ insert into public.parent_voice_replies (family_id, from_parent, session_date, voice_path, duration_ms)
  values ('7073f000-0000-0000-0000-000000000001', '7073b000-0000-0000-0000-0000000000a1', date '2099-01-01',
          '7073f000-0000-0000-0000-000000000001/7073b000-0000-0000-0000-0000000000a1/44444444-4444-4444-8444-444444444441.m4a', 3000) $$,
  '42501', null, '어르신도 parent_voice_replies에 직접 INSERT할 수 없다');
select is((public.save_parent_voice_reply(
            '7073f000-0000-0000-0000-000000000001/7073b000-0000-0000-0000-0000000000a1/44444444-4444-4444-8444-444444444441.m4a',
            4500, '55555555-5555-4555-8555-555555555551') ->> 'ok')::boolean,
          true, '동의한 어르신은 음성 답장을 저장할 수 있다');
select is((public.save_parent_voice_reply(
            '7073f000-0000-0000-0000-000000000001/7073b000-0000-0000-0000-0000000000a1/44444444-4444-4444-8444-444444444441.m4a',
            4500, '55555555-5555-4555-8555-555555555551') ->> 'session_date'),
          public.kst_today()::text, '같은 request_id 재시도는 서버 KST session_date로 멱등 응답');

-- 미동의 어르신 차단
select pg_temp.act_as('70730000-0000-0000-0000-0000000000a2', true);
select is(public.save_parent_voice_reply(
            '7073f000-0000-0000-0000-000000000001/7073b000-0000-0000-0000-0000000000a2/44444444-4444-4444-8444-444444444442.m4a',
            3000, null) ->> 'reason',
          'consent_required', '미동의 어르신은 음성 답장을 저장할 수 없다');

-- 자녀 조회 및 타 가족 격리
select pg_temp.act_as('70730000-0000-0000-0000-0000000000c1', false);
select is(jsonb_array_length(public.get_child_voice_replies(7) -> 'replies'), 1, '자녀는 같은 가족 동의 어르신의 음성 답장 1건을 조회한다');
select pg_temp.act_as('70730000-0000-0000-0000-0000000000c2', false);
select is(jsonb_array_length(public.get_child_voice_replies(7) -> 'replies'), 0, '다른 가족 자녀는 음성 답장을 볼 수 없다');

-- ---------- 동의 철회 & 31일 파기 & 스토리지 정리 큐 동기화(23~27) ----------
select pg_temp.act_as('70730000-0000-0000-0000-0000000000a1', true);
select lives_ok($$ select public.withdraw_consent() $$, '동의 철회 실행');
reset role;
select is((select count(*)::int from public.parent_voice_replies where from_parent = '7073b000-0000-0000-0000-0000000000a1'),
          0, '동의 철회 시 어르신 음성 답장이 즉시 삭제된다');
select is((select count(*)::int from public.family_media_delete_queue where reason = 'consent_withdrawn'),
          1, '동의 철회 시 스토리지 정리 큐에 경로가 적재된다');

-- 31일 초과 편지 파기
update public.family_letters set sent_at = now() - interval '32 days'
 where family_id = '7073f000-0000-0000-0000-000000000001'
   and request_id = '33333333-3333-4333-8333-333333333331';
select ok((public.purge_expired_data() ->> 'family_letters')::int >= 1, '31일 지난 가족 편지가 purge_expired_data에서 파기된다');
select is((select count(*)::int from public.family_media_delete_queue where reason = 'expired'),
          2, '파기된 편지의 사진·음성 경로 2건이 스토리지 정리 큐에 적재된다');

select * from finish();
rollback;
