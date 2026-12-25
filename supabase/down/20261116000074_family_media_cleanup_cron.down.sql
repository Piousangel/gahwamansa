-- 0074 되돌리기(수동). 원칙은 앞으로 고치기(dev-server-notes §18) — 이 파일은 비상용이다. 파일 전체를 한 번에 실행한다(begin … commit, 한 트랜잭션).
begin;

select cron.unschedule('family-media-cleanup')
 where exists (select 1 from cron.job where jobname = 'family-media-cleanup');

drop function if exists public.family_media_cleanup_kick(timestamptz);

-- push_kick(text)을 0042·0047 정의로 복원(0047 D6 권한 회수 유지)
create or replace function public.push_kick(p_function text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret');
  v_req bigint;
begin
  if p_function not in ('push-daily', 'push-events', 'kakao-unlink') then
    raise exception 'invalid_function';
  end if;
  if v_url is null or v_secret is null then
    return jsonb_build_object('status', 'not_configured');
  end if;
  select net.http_post(
           url := rtrim(v_url, '/') || '/functions/v1/' || p_function,
           headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
           body := '{}'::jsonb,
           timeout_milliseconds := 60000)
    into v_req;
  return jsonb_build_object('status', 'requested', 'request_id', v_req);
end $$;
revoke execute on function public.push_kick(text) from public, anon, authenticated, service_role;

commit;
