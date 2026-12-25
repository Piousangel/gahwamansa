-- 0073 되돌리기(수동). 원칙은 앞으로 고치기(dev-server-notes §18) — 이 파일은 비상용이다. 파일 전체를 한 번에 실행한다(begin … commit, 한 트랜잭션).
-- 주의: family_letters·parent_voice_replies·family_media_delete_queue 표와 해당 종류의 푸시 큐/문구/기록 행을 정리한 뒤 0072 직전 함수 정의로 되돌린다.
-- family-media 버킷은 저장된 객체가 없을 때만 삭제한다(객체가 남아 있으면 Storage API로 먼저 정리).

begin;

-- 1) Storage RLS 정책 및 헬퍼 제거
drop policy if exists family_media_select on storage.objects;
drop policy if exists family_media_insert on storage.objects;
drop policy if exists family_media_delete on storage.objects;
drop function if exists public.can_read_family_media(text);

-- 2) 신규 RPC 및 트리거 제거
drop function if exists public.send_family_letter(uuid, text, text, text, int, uuid);
drop function if exists public.get_parent_latest_letter();
drop function if exists public.mark_family_letters_read(uuid[]);
drop function if exists public.save_parent_voice_reply(text, int, uuid);
drop function if exists public.get_child_voice_replies(int);
drop function if exists public.family_media_delete_claim(int);
drop function if exists public.family_media_delete_record(bigint, boolean, text);

drop trigger if exists family_letters_media_delete on public.family_letters;
drop trigger if exists parent_voice_replies_media_delete on public.parent_voice_replies;
drop function if exists public.enqueue_family_media_delete();

drop trigger if exists profiles_consent_withdrawn_voice on public.profiles;
drop function if exists public.voice_replies_consent_withdrawn();

-- 3) withdraw_consent(0019)·account_delete_core(0062)·admin_delete_answers(0043)·dev_reset_today(0051)·purge_expired_data(0057) 복원
create or replace function public.withdraw_consent() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := public.my_profile_id();
  v_prev_at timestamptz;
  v_prev_ver text;
begin
  if public.my_role() is distinct from 'parent' then raise exception 'parent_required'; end if;
  select consented_at, consent_version into v_prev_at, v_prev_ver from public.profiles where id = v_me for update;
  delete from public.answers where parent_id = v_me;
  update public.profiles set consented_at = null where id = v_me;
  if v_prev_at is not null then
    insert into public.consent_events (parent_id, family_id, action, version)
    values (v_me, public.my_family_id(), 'withdrawn', v_prev_ver);
  end if;
end $$;

create or replace function public.account_delete_core(p_profile uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_p public.profiles%rowtype;
  v_scope text;
  v_parent_uids uuid[];
  v_review boolean;
begin
  select * into v_p from public.profiles where id = p_profile;
  if not found then return null; end if;
  perform 1 from public.families where id = v_p.family_id for update;
  select f.is_review into v_review from public.families f where f.id = v_p.family_id;

  if v_p.role = 'child' and not exists (
    select 1 from public.profiles where family_id = v_p.family_id and role = 'child' and id <> v_p.id
  ) then
    select coalesce(array_agg(user_id), '{}') into v_parent_uids
      from public.profiles where family_id = v_p.family_id and role = 'parent' and user_id is not null;
    perform 1 from public.profiles where family_id = v_p.family_id order by user_id, id for update;
    delete from public.device_tokens
     where user_id in (select user_id from public.profiles where family_id = v_p.family_id and user_id is not null);
    delete from public.families where id = v_p.family_id;
    delete from public.events where device_key in (select public.event_device_key(u.id) from auth.users u where u.id = any (v_parent_uids) and u.is_anonymous);
    delete from auth.users where id = any (v_parent_uids) and is_anonymous;
    v_scope := 'family';
  else
    perform 1 from public.profiles where id = v_p.id for update;
    if v_p.user_id is not null then
      delete from public.device_tokens where user_id = v_p.user_id;
    end if;
    delete from public.profiles where id = v_p.id;
    v_scope := v_p.role;
  end if;

  if v_p.user_id is not null then
    insert into public.kakao_unlink_queue (kakao_user_id)
    select provider_id from auth.identities where user_id = v_p.user_id and provider = 'kakao';
    delete from public.events where device_key = public.event_device_key(v_p.user_id);
    delete from auth.users where id = v_p.user_id;
  end if;

  if not coalesce(v_review, false) then
    begin
      insert into public.events (ts, family_id, profile_id, device_key, actor_role, name, props)
      values (date_trunc('hour', now()), null, null, null, v_p.role, 'account_deleted', jsonb_build_object('scope', v_scope, 'role', v_p.role));
    exception when others then
      raise warning 'account_deleted_event_failed: %', sqlstate;
    end;
  end if;
  return jsonb_build_object('scope', v_scope);
end $$;

create or replace function public.admin_delete_answers(p_profile uuid, p_reason text, p_operator text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_p public.profiles%rowtype;
  v_answers int;
  v_sessions int;
  v_events int;
begin
  perform public.admin_check_args(p_reason, p_operator);
  select * into v_p from public.profiles where id = p_profile;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if v_p.role <> 'parent' then return jsonb_build_object('ok', false, 'reason', 'not_parent'); end if;
  perform 1 from public.profiles where id = p_profile for update;
  delete from public.answers where parent_id = p_profile;
  get diagnostics v_answers = row_count;
  delete from public.daily_sessions where parent_id = p_profile;
  get diagnostics v_sessions = row_count;
  delete from public.events where profile_id = p_profile and name in ('course_step_completed', 'course_completed', 'photo_zoom_opened');
  get diagnostics v_events = row_count;
  insert into public.admin_audit (operator, action, target_profile, target_family, reason, detail)
  values (btrim(p_operator), 'delete_answers', p_profile, v_p.family_id, btrim(p_reason),
          jsonb_build_object('answers', v_answers, 'sessions', v_sessions, 'events', v_events));
  return jsonb_build_object('ok', true, 'answers', v_answers, 'sessions', v_sessions, 'events', v_events);
end $$;

create or replace function public.dev_reset_today() returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_me uuid := public.my_profile_id();
  v_family uuid;
  v_today date := public.kst_today();
  v_sessions int;
  v_answers int;
begin
  if v_me is null or public.my_role() is distinct from 'parent' then raise exception 'parent_required'; end if;
  if not public.server_flag('dev_reset_enabled') then return jsonb_build_object('ok', false, 'reason', 'disabled'); end if;
  select p.family_id into v_family from public.profiles p join public.families f on f.id = p.family_id where p.id = v_me and f.is_test;
  if v_family is null then return jsonb_build_object('ok', false, 'reason', 'not_test_family'); end if;
  perform 1 from public.profiles where id = v_me for update;
  delete from public.answers where parent_id = v_me and session_date = v_today;
  get diagnostics v_answers = row_count;
  delete from public.daily_sessions where parent_id = v_me and session_date = v_today;
  get diagnostics v_sessions = row_count;
  insert into public.admin_audit (operator, action, target_profile, target_family, reason, detail)
  values ('self', 'dev_reset_today', v_me, v_family, 'staging QA 오늘 코스 다시(테스터 가족)',
          jsonb_build_object('session_date', v_today, 'sessions', v_sessions, 'answers', v_answers));
  return jsonb_build_object('ok', true, 'session_date', v_today, 'sessions', v_sessions, 'answers', v_answers);
end $$;

create or replace function public.purge_expired_data(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := (p_now at time zone 'Asia/Seoul')::date;
  n_answers int; n_sessions int; n_cheers int; n_codes int; n_attempts int; n_events int; n_queue int; n_push_log int; n_push_runs int; n_tokens int; n_claims int; n_audit int; n_kakao int;
  n_stale int;
  n_stale_failed int;
  v_r jsonb;
begin
  if p_now > now() + interval '1 minute' then raise exception 'future_now'; end if;
  delete from public.answers where session_date < v_today - 30;
  get diagnostics n_answers = row_count;
  delete from public.daily_sessions where session_date < v_today - 30;
  get diagnostics n_sessions = row_count;
  delete from public.cheers where sent_at < p_now - interval '31 days';
  get diagnostics n_cheers = row_count;
  delete from public.invite_codes
   where used_at < p_now - interval '30 days'
      or (used_at is null and expires_at < p_now - interval '30 days');
  get diagnostics n_codes = row_count;
  delete from public.redeem_attempts where at < p_now - interval '30 days';
  get diagnostics n_attempts = row_count;
  delete from public.events where ts < p_now - interval '14 months';
  get diagnostics n_events = row_count;
  delete from public.notification_queue where created_at < p_now - interval '30 days';
  get diagnostics n_queue = row_count;
  delete from public.push_log where created_at < p_now - interval '31 days';
  get diagnostics n_push_log = row_count;
  delete from public.push_runs where run_at < p_now - interval '13 months';
  get diagnostics n_push_runs = row_count;
  delete from public.device_tokens where updated_at < p_now - interval '270 days';
  get diagnostics n_tokens = row_count;
  delete from public.push_claims where claimed_at < p_now - interval '31 days';
  get diagnostics n_claims = row_count;
  perform set_config('bumo.allow_audit_purge', 'on', true);
  delete from public.admin_audit where at < p_now - interval '1 year';
  get diagnostics n_audit = row_count;
  perform set_config('bumo.allow_audit_purge', 'off', true);
  delete from public.kakao_unlink_queue where gave_up_at < p_now - interval '30 days' or enqueued_at < p_now - interval '30 days';
  get diagnostics n_kakao = row_count;
  begin
    v_r := public.purge_stale_anonymous(p_now);
    n_stale := (v_r ->> 'purged')::int;
    n_stale_failed := (v_r ->> 'failed')::int;
  exception when others then
    raise warning 'purge_stale_anonymous_failed: %', sqlstate;
    n_stale := -1;
    n_stale_failed := null;
  end;
  return jsonb_build_object('answers', n_answers, 'daily_sessions', n_sessions, 'cheers', n_cheers,
                            'invite_codes', n_codes, 'redeem_attempts', n_attempts, 'events', n_events, 'notification_queue', n_queue,
                            'push_log', n_push_log, 'push_runs', n_push_runs,
                            'device_tokens', n_tokens, 'push_claims', n_claims, 'admin_audit', n_audit, 'kakao_unlink_queue', n_kakao,
                            'stale_anonymous', n_stale, 'stale_anonymous_failed', n_stale_failed);
end $$;

-- 4) 푸시 함수·제약·event_prop_ok를 0052·0061 정의로 복원
create or replace function public.push_channel(p_kind text) returns text
language sql immutable set search_path = ''
as $$ select case p_kind when 'daily' then 'daily' when 'cheer_arrived' then 'cheer' else 'family' end $$;
revoke execute on function public.push_channel(text) from public, anon, authenticated;

create or replace function public.event_prop_ok(p_key text, p_val jsonb) returns boolean
language sql immutable set search_path = ''
as $$
  select case
    when p_key in ('ttl_hours', 'attempt_no', 'day_index', 'duration_sec', 'days_since_connect') then
      jsonb_typeof(p_val) = 'number' and (p_val #>> '{}') ~ '^[0-9]{1,7}$'
    when p_key in ('tts_used', 'is_first') then jsonb_typeof(p_val) = 'boolean'
    when jsonb_typeof(p_val) <> 'string' then false
    when p_key = 'message_key' then public.cheer_key_ok(p_val #>> '{}')
    else (p_val #>> '{}') ~ case p_key
      when 'role_guess'      then '^(parent|child)$'
      when 'login_method'    then '^(kakao|google|email)$'
      when 'purpose'         then '^(parent_code|reconnect|sibling)$'
      when 'reason'          then '^(expired|used|locked|invalid|rate_limited|busy|already_linked|not_parent_device)$'
      when 'step'            then '^(photo|recall|question|hangul|pass_on|stop_here)$'
      when 'channel'         then '^(kakao|sms|copy|share_sheet|other)$'
      when 'result'          then '^(granted|denied|matched|kept|skipped|finished)$'
      when 'consent_version' then '^v[0-9]{1,3}$'
      when 'app_version'     then '^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}(-[0-9]{1,6})?$'
      when 'install_source'  then '^[a-z][a-z0-9]{0,15}$'
      when 'source'          then '^(app_link|referrer|manual)$'
      when 'plan'            then '^(monthly|yearly|gift)$'
      when 'push_kind'       then '^(daily|cheer_arrived|parent_connected|parent_reconnected|parent_first_answer)$'
      else '^$.' end
  end
$$;
revoke execute on function public.event_prop_ok(text, jsonb) from public, anon, authenticated;

create or replace function public.push_record(p_kind text, p_results jsonb, p_excluded int default 0, p_now timestamptz default now(), p_note text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := (p_now at time zone 'Asia/Seoul')::date;
  v_res jsonb := coalesce(p_results, '[]'::jsonb);
  v_sent int; v_failed int; v_invalid int;
  v_note text := p_note;
begin
  if p_kind is null or p_kind not in ('daily', 'cheer_arrived', 'parent_connected', 'parent_reconnected', 'parent_first_answer') then
    raise exception 'invalid_kind';
  end if;
  if jsonb_typeof(v_res) <> 'array'
     or exists (select 1 from jsonb_array_elements(v_res) r where coalesce(r ->> 'status', '') not in ('sent', 'failed', 'invalid_token')) then
    raise exception 'invalid_status';
  end if;
  select count(*) filter (where r ->> 'status' = 'sent'), count(*) filter (where r ->> 'status' = 'failed'),
         count(*) filter (where r ->> 'status' = 'invalid_token')
    into v_sent, v_failed, v_invalid
    from jsonb_array_elements(v_res) r;

  insert into public.push_log (kind, sent_on, profile_id, status)
  select p_kind, v_today, (r ->> 'profile_id')::uuid, r ->> 'status'
    from jsonb_array_elements(v_res) r
   where exists (select 1 from public.profiles p where p.id = (r ->> 'profile_id')::uuid);

  if v_invalid >= 5 and v_invalid * 2 > jsonb_array_length(v_res) then
    v_note := coalesce(v_note || ',', '') || 'invalid_ratio_hold';
  else
    delete from public.device_tokens dt
     using jsonb_array_elements(v_res) r
     where r ->> 'status' = 'invalid_token' and dt.token = r ->> 'token';
  end if;

  if p_kind = 'parent_first_answer' then
    update public.first_answer_notices n
       set status = case when exists (select 1 from jsonb_array_elements(v_res) r
                                       where (r ->> 'profile_id')::uuid = n.child_id and r ->> 'status' = 'sent') then 'sent' else 'failed' end,
           updated_at = p_now
     where n.status = 'claimed'
       and n.child_id in (select (r ->> 'profile_id')::uuid from jsonb_array_elements(v_res) r);
  end if;

  update public.push_claims c
     set status = case when exists (select 1 from jsonb_array_elements(v_res) r
                                     where (r ->> 'profile_id')::uuid = c.profile_id and r ->> 'status' = 'sent') then 'sent' else 'failed' end
   where c.kind = p_kind and c.sent_on = v_today and c.status = 'pending'
     and c.profile_id in (select (r ->> 'profile_id')::uuid from jsonb_array_elements(v_res) r);

  insert into public.push_runs (kind, run_at, targets, sent, failed, invalid, excluded, note)
  values (p_kind, p_now, jsonb_array_length(v_res), v_sent, v_failed, v_invalid, coalesce(p_excluded, 0), left(v_note, 40));
  return jsonb_build_object('sent', v_sent, 'failed', v_failed, 'invalid', v_invalid, 'note', v_note);
end $$;

create or replace function public.push_events_claim(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_open boolean := extract(hour from (p_now at time zone 'Asia/Seoul')) between 8 and 20;
  v_cheer public.push_copy%rowtype;
  v_conn public.push_copy%rowtype;
  v_reconn public.push_copy%rowtype;
  v_first public.push_copy%rowtype;
  v_targets jsonb := '[]'::jsonb;
  v_part jsonb;
begin
  if not v_open then
    return jsonb_build_object('window_open', false, 'targets', '[]'::jsonb);
  end if;
  select * into v_cheer from public.push_copy where kind = 'cheer_arrived';
  select * into v_conn from public.push_copy where kind = 'parent_connected';
  select * into v_reconn from public.push_copy where kind = 'parent_reconnected';
  select * into v_first from public.push_copy where kind = 'parent_first_answer';

  update public.cheers set notified_at = p_now where notified_at is null and sent_at < p_now - interval '3 days';
  update public.notification_queue set sent_at = p_now where sent_at is null and created_at < p_now - interval '3 days';

  if v_cheer.kind is not null then
    with done as (
      update public.cheers set notified_at = p_now
       where notified_at is null
      returning to_parent, message_key, sent_at),
    per as (
      select to_parent, count(*)::int as n, (array_agg(message_key order by sent_at desc))[1] as last_key from done group by to_parent)
    select coalesce(jsonb_agg(jsonb_build_object(
             'profile_id', per.to_parent, 'token', dt.token, 'platform', dt.platform, 'kind', 'cheer_arrived', 'channel', public.push_channel('cheer_arrived'),
             'title', public.push_render(v_cheer.title, '{}'::jsonb),
             'body', case when per.n = 1 and ct.text is not null then public.push_render(v_cheer.body, jsonb_build_object('응원', ct.text))
                          else public.push_render(v_cheer.body_many, jsonb_build_object('n', per.n), null) end)
             order by per.to_parent, dt.token), '[]'::jsonb)
      into v_part
      from per
      join public.profiles p on p.id = per.to_parent and p.role = 'parent'
      join public.device_tokens dt on dt.user_id = p.user_id
      left join public.cheer_texts ct on ct.message_key = per.last_key
     where public.push_reachable(per.to_parent);
    v_targets := v_targets || v_part;
  end if;

  if v_conn.kind is not null and v_reconn.kind is not null then
    with done as (
      update public.notification_queue set sent_at = p_now
       where sent_at is null and kind = 'parent_connected'
      returning family_id, (payload ->> 'parent_id')::uuid as parent_id, coalesce((payload ->> 'reconnect')::boolean, false) as reconnect),
    t as (
      select d.reconnect, c.id as child_id, dt.token, dt.platform,
             coalesce(par.parent_title, f.parent_title) as title
        from done d
        join public.families f on f.id = d.family_id and not f.is_review
        join public.profiles par on par.id = d.parent_id and par.family_id = d.family_id
        join public.profiles c on c.family_id = d.family_id and c.role = 'child'
        join public.device_tokens dt on dt.user_id = c.user_id
       where public.push_reachable(c.id))
    select coalesce(jsonb_agg(jsonb_build_object(
             'profile_id', t.child_id, 'token', t.token, 'platform', t.platform,
             'kind', case when t.reconnect then 'parent_reconnected' else 'parent_connected' end,
             'channel', public.push_channel('parent_connected'),
             'title', public.push_render(case when t.reconnect then v_reconn.title else v_conn.title end, jsonb_build_object('호칭', t.title)),
             'body', public.push_render(case when t.reconnect then v_reconn.body else v_conn.body end, jsonb_build_object('호칭', t.title)))
             order by t.child_id, t.token), '[]'::jsonb)
      into v_part
      from t;
    v_targets := v_targets || v_part;
  end if;

  if v_first.kind is not null then
    with done as (
      update public.notification_queue set sent_at = p_now
       where sent_at is null and kind = 'parent_first_answer'
      returning family_id, (payload ->> 'parent_id')::uuid as parent_id),
    cand as (
      select distinct on (c.id) c.id as child_id, c.user_id, d.family_id,
             coalesce(par.parent_title, f.parent_title) as title, public.push_reachable(c.id) as reach,
             exists (select 1 from public.device_tokens t where t.user_id = c.user_id) as has_token
        from done d
        join public.families f on f.id = d.family_id and not f.is_review
        join public.profiles par on par.id = d.parent_id and par.family_id = d.family_id and par.role = 'parent'
                                and par.consented_at is not null
        join public.profiles c on c.family_id = d.family_id and c.role = 'child'
       where not exists (select 1 from public.first_answer_notices n where n.child_id = c.id)
       order by c.id, d.parent_id),
    ins as (
      insert into public.first_answer_notices (child_id, family_id, status, reason)
      select child_id, family_id,
             case when not reach then 'skipped' when not has_token then 'no_token' else 'claimed' end,
             case when not reach then 'not_reachable' end
        from cand
      on conflict (child_id) do nothing
      returning child_id, status)
    select coalesce(jsonb_agg(jsonb_build_object(
             'profile_id', cand.child_id, 'token', dt.token, 'platform', dt.platform,
             'kind', 'parent_first_answer', 'channel', public.push_channel('parent_first_answer'),
             'title', public.push_render(v_first.title, jsonb_build_object('호칭', cand.title)),
             'body', public.push_render(v_first.body, jsonb_build_object('호칭', cand.title)))
             order by cand.child_id, dt.token), '[]'::jsonb)
      into v_part
      from ins
      join cand on cand.child_id = ins.child_id
      join public.device_tokens dt on dt.user_id = cand.user_id
     where ins.status = 'claimed';
    v_targets := v_targets || v_part;
  end if;

  return jsonb_build_object('window_open', true, 'targets', v_targets);
end $$;

create or replace function public.push_events_kick(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_cheer boolean := exists (select 1 from public.push_copy where kind = 'cheer_arrived');
  v_conn boolean := exists (select 1 from public.push_copy where kind = 'parent_connected')
                    and exists (select 1 from public.push_copy where kind = 'parent_reconnected');
  v_first boolean := exists (select 1 from public.push_copy where kind = 'parent_first_answer');
begin
  if not (extract(hour from (p_now at time zone 'Asia/Seoul')) between 8 and 20) then
    return jsonb_build_object('status', 'outside_window');
  end if;
  if not ((v_cheer and exists (select 1 from public.cheers where notified_at is null and sent_at >= p_now - interval '3 days'))
          or exists (select 1 from public.notification_queue q
                      where q.sent_at is null and q.created_at >= p_now - interval '3 days'
                        and ((q.kind = 'parent_connected' and v_conn) or (q.kind = 'parent_first_answer' and v_first)))) then
    return jsonb_build_object('status', 'nothing_to_send');
  end if;
  if (select note from public.push_runs
       where kind in ('cheer_arrived', 'parent_connected', 'parent_reconnected', 'parent_first_answer') and run_at <= p_now
       order by run_at desc, id desc limit 1) = 'dry_run'
     and exists (select 1 from public.push_runs
                  where kind in ('cheer_arrived', 'parent_connected', 'parent_reconnected', 'parent_first_answer') and note = 'dry_run'
                    and run_at > p_now - interval '1 hour' and run_at <= p_now) then
    return jsonb_build_object('status', 'throttled');
  end if;
  return public.push_kick('push-events');
end $$;

delete from public.notification_queue where kind in ('family_letter', 'parent_voice_reply');
delete from public.push_copy where kind in ('family_letter', 'parent_voice_reply');
delete from public.push_log where kind in ('family_letter', 'parent_voice_reply');
delete from public.push_claims where kind in ('family_letter', 'parent_voice_reply');

alter table public.push_copy drop constraint if exists push_copy_family_letter_vars;
alter table public.push_copy drop constraint if exists push_copy_voice_reply_vars;

alter table public.notification_queue drop constraint notification_queue_kind_check,
  add constraint notification_queue_kind_check check (kind in ('parent_connected', 'parent_first_answer'));
alter table public.push_copy drop constraint push_copy_kind_check,
  add constraint push_copy_kind_check check (kind in ('daily', 'cheer_arrived', 'parent_connected', 'parent_reconnected', 'parent_first_answer'));
alter table public.push_log drop constraint push_log_kind_check,
  add constraint push_log_kind_check check (kind in ('daily', 'cheer_arrived', 'parent_connected', 'parent_reconnected', 'parent_first_answer'));
alter table public.push_claims drop constraint push_claims_kind_check,
  add constraint push_claims_kind_check check (kind in ('daily', 'cheer_arrived', 'parent_connected', 'parent_reconnected', 'parent_first_answer'));

-- 5) 신규 테이블 3개 제거 및 빈 버킷 정리
drop table if exists public.family_media_delete_queue;
drop table if exists public.parent_voice_replies;
drop table if exists public.family_letters;

delete from storage.buckets
 where id = 'family-media'
   and not exists (select 1 from storage.objects where bucket_id = 'family-media');

commit;
