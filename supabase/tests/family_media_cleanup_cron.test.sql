-- 0074 가족 미디어 스토리지 정리 cron 테스트 (pgTAP). 실행: npx supabase test db
-- 보호하는 것:
--   (1) pg_cron 잡 'family-media-cleanup' ('*/15 * * * *')이 public.family_media_cleanup_kick()을 호출하도록 등록돼 있다.
--   (2) family_media_cleanup_kick(timestamptz)은 service_role 전용(anon·authenticated 차단), push_kick(text)은 전 역할 직접 실행 불가(0047 D6 유지).
--   (3) family_media_delete_queue가 비어 있거나 처리 완료/포기/미래 재시도 행만 있으면 nothing_to_send, 대기 행이 있으면 push_kick('family-media-cleanup') 호출.
begin;
select plan(10);

select is((select schedule from cron.job where jobname = 'family-media-cleanup'), '*/15 * * * *',
          'family-media-cleanup cron은 15분마다 실행된다');
select is((select command from cron.job where jobname = 'family-media-cleanup'), 'select public.family_media_cleanup_kick()',
          'family-media-cleanup cron은 family_media_cleanup_kick()을 부른다');

select ok(has_function_privilege('service_role', 'public.family_media_cleanup_kick(timestamptz)', 'execute')
      and not has_function_privilege('authenticated', 'public.family_media_cleanup_kick(timestamptz)', 'execute')
      and not has_function_privilege('anon', 'public.family_media_cleanup_kick(timestamptz)', 'execute'),
          'family_media_cleanup_kick은 service_role만 실행할 수 있다');

select ok(not has_function_privilege('anon', 'public.push_kick(text)', 'execute')
      and not has_function_privilege('authenticated', 'public.push_kick(text)', 'execute')
      and not has_function_privilege('service_role', 'public.push_kick(text)', 'execute'),
          '공용 push_kick(text)은 0074 이후에도 전 역할 직접 실행 불가(0047 D6 유지)');

delete from public.family_media_delete_queue;
select is(public.family_media_cleanup_kick() ->> 'status', 'nothing_to_send',
          '대기 항목이 없으면 Edge Function을 부르지 않는다');

insert into public.family_media_delete_queue (bucket_id, object_path, reason, next_attempt_at, deleted_at, gave_up_at) values
  ('family-media', '70740000-0000-4000-8000-000000000001/70740000-0000-4000-8000-000000000002/70740000-0000-4000-8000-000000000011.m4a', 'expired', now() + interval '1 hour', null, null),
  ('family-media', '70740000-0000-4000-8000-000000000001/70740000-0000-4000-8000-000000000002/70740000-0000-4000-8000-000000000012.jpg', 'expired', now() - interval '1 minute', now(), null),
  ('family-media', '70740000-0000-4000-8000-000000000001/70740000-0000-4000-8000-000000000002/70740000-0000-4000-8000-000000000013.m4a', 'expired', now() - interval '1 minute', null, now());

select is(public.family_media_cleanup_kick() ->> 'status', 'nothing_to_send',
          '미래 재시도·삭제 완료·포기 행만 있으면 호출하지 않는다');

insert into public.family_media_delete_queue (bucket_id, object_path, reason, next_attempt_at)
values ('family-media', '70740000-0000-4000-8000-000000000001/70740000-0000-4000-8000-000000000002/70740000-0000-4000-8000-000000000014.m4a', 'consent_withdrawn', now() - interval '1 second');

set local role service_role;
select is(public.family_media_cleanup_kick() ->> 'status', 'not_configured',
          '처리 대상 행이 있으면 service_role이 family_media_cleanup_kick으로 push_kick을 호출한다(로컬 Vault 미설정)');
reset role;

set local role authenticated;
select throws_ok($$ select public.family_media_cleanup_kick() $$, '42501', null,
                 'authenticated는 family_media_cleanup_kick을 실행할 수 없다');
reset role;

set local role anon;
select throws_ok($$ select public.family_media_cleanup_kick() $$, '42501', null,
                 'anon은 family_media_cleanup_kick을 실행할 수 없다');
reset role;

select throws_like($$ select public.push_kick('unknown-fn') $$, '%invalid_function%',
                   'push_kick은 허용 목록 밖 함수 이름을 거부한다');

select * from finish();
rollback;
