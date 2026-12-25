-- 0074 B안 Phase B3-3(GAP-S1): family_media_delete_queue 스토리지 정리 pg_cron 등록.
-- 흐름: cron 'family-media-cleanup' 15분마다(대기 중인 삭제 항목이 있을 때만) → family_media_cleanup_kick()
--       → 공용 push_kick('family-media-cleanup') → Edge Function family-media-cleanup(x-cron-secret 인증)
--       → family_media_delete_claim(50) → Storage REST DELETE → family_media_delete_record(id, ok, err).
-- 보안 불변식:
--   - pg_net·Vault 비밀값 접근은 기존 공용 push_kick(text) 1곳으로만 유지(0047 D6: push_kick은 public/anon/authenticated/service_role 모두 직접 실행 불가).
--   - family_media_cleanup_kick(timestamptz)은 SECURITY DEFINER + set search_path = '' + service_role 전용(authenticated definer 허용 목록 46개 무변경).
-- 되돌리기: supabase/down/20261116000074_family_media_cleanup_cron.down.sql

-- 내부 호출(0038·0042 push_kick)에 family-media-cleanup 추가(0047 D6 권한 회수 유지)
create or replace function public.push_kick(p_function text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_url text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
  v_secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret');
  v_req bigint;
begin
  if p_function not in ('push-daily', 'push-events', 'kakao-unlink', 'family-media-cleanup') then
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

-- 대기 중인 삭제 항목이 있을 때만 family-media-cleanup Edge Function을 깨운다(0042 kakao_unlink_kick 패턴 동일)
create function public.family_media_cleanup_kick(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.family_media_delete_queue
     where deleted_at is null and gave_up_at is null and next_attempt_at <= p_now
  ) then
    return jsonb_build_object('status', 'nothing_to_send');
  end if;
  return public.push_kick('family-media-cleanup');
end $$;

revoke execute on function public.family_media_cleanup_kick(timestamptz) from public, anon, authenticated;
grant execute on function public.family_media_cleanup_kick(timestamptz) to service_role;

select cron.schedule('family-media-cleanup', '*/15 * * * *', 'select public.family_media_cleanup_kick()');
