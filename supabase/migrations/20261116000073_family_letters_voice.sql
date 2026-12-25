-- 0073 B안 Phase B3-1: 가족 사진·음성 편지 & 1탭 어르신 음성 답장 백엔드 기반(오너 승인 start-b3-plus-voice25, 기능 스위치 voicePhotoLetters 기본 꺼짐).
-- 설계 기준: gahwa-plan-b-spec-2026-12-25.md §4.2·§4.3·§5 Phase B3 + 독립 클린 리뷰(H-1·M-1·M-2) 반영.
-- 원칙:
--   (1) 기존 public.cheers(0060) 및 구버전 앱 호환은 100% 무변경. 신규 독립 표 2개(family_letters·parent_voice_replies) + 스토리지 정리 큐 1개.
--   (2) Private Storage 버킷 family-media(public=false, 512KB, audio/mp4·image/jpeg):
--       - SELECT: public.can_read_family_media(name) SECURITY DEFINER 헬퍼로 활성 행(31일 이내) + 다부모 격리 + 어르신 동의(consented_at IS NOT NULL) 강제.
--       - INSERT: 본인 <family_id>/<sender_profile_id>/<uuid>.(m4a|jpg) 경로 강제 + 어르신은 consented_at IS NOT NULL AND .m4a만 허용(미동의·사진 업로드 차단).
--       - UPDATE 전면 금지, DELETE는 본인 경로만 허용.
--   (3) 0072 보안 불변식 승계: family_letters·parent_voice_replies에 RLS 활성화 + public·anon·authenticated의 INSERT·UPDATE·DELETE·TRUNCATE 전면 회수.
--       읽기 RLS는 0012·0014와 같은 원칙(어르신 본인만 직접 SELECT, 자녀는 consented_at 검증된 SECURITY DEFINER RPC로만 조회).
--   (4) 신규 authenticated 실행 가능 SECURITY DEFINER RPC 6개(send_family_letter·get_parent_latest_letter·mark_family_letters_read·save_parent_voice_reply·get_child_voice_replies·can_read_family_media):
--       set search_path = '', auth.uid() 검증, for update 잠금, 일일 3회 한도, request_id 멱등, 경로 prefix(<family_id>/<sender_profile_id>/) 강제,
--       authenticated만 execute 허용(anon 0개).
--   (5) 삭제·스토리지 정리 큐 단일화: family_letters·parent_voice_replies의 AFTER DELETE FOR EACH ROW 트리거(enqueue_family_media_delete)로
--       개별 삭제·CASCADE·withdraw_consent·purge_expired_data·account_delete_core·admin_delete_answers·dev_reset_today 모든 경로를 멱등 적재.
--       정리 워커용 service_role 전용 RPC 2개(family_media_delete_claim·family_media_delete_record) 제공.
--   (6) 푸시 이벤트 2종(family_letter·parent_voice_reply): notification_queue·push_copy·push_log·push_claims·push_channel·push_record·push_events_claim·push_events_kick·event_prop_ok 동기화.
--       원문·PII 미노출(family_letter 자리값 0, parent_voice_reply {호칭}만).
-- 되돌리기: supabase/down/20261116000073_family_letters_voice.down.sql

-- ---- 1) Private Storage 버킷 ----
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('family-media', 'family-media', false, 524288, array['audio/mp4', 'image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = 524288,
      allowed_mime_types = array['audio/mp4', 'image/jpeg'];

-- ---- 2) 신규 독립 테이블 2개 + 스토리지 정리 큐 1개 ----
-- 자녀 → 어르신 사진/음성/문구 가족 편지(기존 public.cheers 무변경)
create table public.family_letters (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  from_child uuid not null references public.profiles(id) on delete cascade,
  to_parent uuid not null references public.profiles(id) on delete cascade,
  message_key text not null check (public.cheer_key_ok(message_key)),
  photo_path text check (photo_path is null or photo_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'),
  voice_path text check (voice_path is null or voice_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.m4a$'),
  voice_duration_ms int check (voice_duration_ms is null or voice_duration_ms between 500 and 15000),
  request_id uuid,
  sent_at timestamptz not null default now(),
  read_at timestamptz,
  check ((voice_path is null) = (voice_duration_ms is null)),
  unique (from_child, request_id)
);
create index family_letters_parent_sent_idx on public.family_letters (to_parent, sent_at desc);

-- 어르신 → 자녀 1탭 음성 답장(최대 15초, consented_at IS NOT NULL 시에만 허용)
create table public.parent_voice_replies (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  from_parent uuid not null references public.profiles(id) on delete cascade,
  session_date date not null,
  voice_path text not null check (voice_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.m4a$'),
  duration_ms int not null check (duration_ms between 500 and 15000),
  request_id uuid,
  sent_at timestamptz not null default now(),
  unique (from_parent, request_id)
);
create index parent_voice_replies_family_sent_idx on public.parent_voice_replies (family_id, sent_at desc);
create index parent_voice_replies_parent_date_idx on public.parent_voice_replies (from_parent, session_date desc);

-- 모든 삭제 경로(개별/CASCADE/파기/동의철회/계정삭제/관리자/개발초기화)의 Storage 객체 정리 큐(클라이언트·service_role 직접 쓰기 전면 거부)
create table public.family_media_delete_queue (
  id bigserial primary key,
  bucket_id text not null default 'family-media' check (bucket_id = 'family-media'),
  object_path text not null check (object_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(m4a|jpg)$'),
  reason text not null default 'row_deleted' check (reason in ('expired', 'consent_withdrawn', 'account_deleted', 'admin_deleted', 'dev_reset', 'row_deleted')),
  attempts int not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  last_error text,
  enqueued_at timestamptz not null default now(),
  deleted_at timestamptz,
  gave_up_at timestamptz
);
create unique index family_media_delete_queue_pending_path_idx
  on public.family_media_delete_queue (bucket_id, object_path)
  where deleted_at is null and gave_up_at is null;
create index family_media_delete_queue_next_idx
  on public.family_media_delete_queue (next_attempt_at, id)
  where deleted_at is null and gave_up_at is null;

-- ---- 3) 0072 보안 불변식 승계: RLS + 표 직접 쓰기 전면 차단 ----
alter table public.family_letters enable row level security;
alter table public.parent_voice_replies enable row level security;
alter table public.family_media_delete_queue enable row level security;

revoke all on public.family_letters, public.parent_voice_replies from public, anon;
revoke insert, update, delete, truncate, references, trigger on public.family_letters, public.parent_voice_replies from public, anon, authenticated;
grant select on public.family_letters, public.parent_voice_replies to authenticated;

-- 0044 K-L2 패턴 승계: 정리 큐는 앱·anon뿐 아니라 service_role도 직접 쓰기 불가(claim/record definer RPC 전용)
revoke all on public.family_media_delete_queue from public, anon, authenticated, service_role;
revoke all on sequence public.family_media_delete_queue_id_seq from public, anon, authenticated, service_role;
grant select on public.family_media_delete_queue to service_role;

-- 읽기 RLS(0012·0014와 동일): 어르신 본인만 직접 SELECT. 자녀는 read_at 비공개(0014) 및 동의 확인(0012)을 위해 RPC로만 조회.
create policy family_letters_read on public.family_letters for select to authenticated
  using (
    family_id = public.my_family_id()
    and public.my_role() = 'parent'
    and to_parent = public.my_profile_id()
  );

create policy parent_voice_replies_read on public.parent_voice_replies for select to authenticated
  using (
    family_id = public.my_family_id()
    and public.my_role() = 'parent'
    and from_parent = public.my_profile_id()
  );

-- ---- 4) Storage RLS 강화(H-1): 활성 행·다부모 격리·동의·31일·역할별 업로드 제한 ----
create function public.can_read_family_media(p_name text) returns boolean
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_family uuid := public.my_family_id();
  v_me uuid := public.my_profile_id();
  v_role text := public.my_role();
begin
  if v_uid is null or v_family is null or v_me is null or p_name is null then
    return false;
  end if;
  if p_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(m4a|jpg)$' then
    return false;
  end if;
  if split_part(p_name, '/', 1) <> v_family::text then
    return false;
  end if;

  if v_role = 'parent' then
    return (
      (public.my_consented() and exists (
        select 1 from public.parent_voice_replies r
         where r.family_id = v_family
           and r.from_parent = v_me
           and r.session_date > public.kst_today() - 31
           and r.voice_path = p_name
      ))
      or exists (
        select 1 from public.family_letters l
         where l.family_id = v_family
           and l.to_parent = v_me
           and l.sent_at >= now() - interval '31 days'
           and (l.photo_path = p_name or l.voice_path = p_name)
      )
    );
  end if;

  if v_role = 'child' then
    return (
      exists (
        select 1 from public.family_letters l
         where l.family_id = v_family
           and l.from_child = v_me
           and l.sent_at >= now() - interval '31 days'
           and (l.photo_path = p_name or l.voice_path = p_name)
      )
      or exists (
        select 1 from public.parent_voice_replies r
          join public.profiles p
            on p.id = r.from_parent
           and p.family_id = r.family_id
           and p.role = 'parent'
           and p.consented_at is not null
         where r.family_id = v_family
           and r.session_date > public.kst_today() - 31
           and r.voice_path = p_name
      )
    );
  end if;

  return false;
end $$;
revoke execute on function public.can_read_family_media(text) from public, anon;
grant execute on function public.can_read_family_media(text) to authenticated;

drop policy if exists family_media_select on storage.objects;
create policy family_media_select on storage.objects for select to authenticated
  using (
    bucket_id = 'family-media'
    and public.can_read_family_media(name)
  );

drop policy if exists family_media_insert on storage.objects;
create policy family_media_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'family-media'
    and public.my_family_id() is not null
    and public.my_profile_id() is not null
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(m4a|jpg)$'
    and split_part(name, '/', 1) = public.my_family_id()::text
    and split_part(name, '/', 2) = public.my_profile_id()::text
    and (
      public.my_role() = 'child'
      or (public.my_role() = 'parent' and public.my_consented() and name ~ '\.m4a$')
    )
  );

-- UPDATE 정책 없음: 업로드된 가족 미디어 객체는 불변(덮어쓰기 차단)

drop policy if exists family_media_delete on storage.objects;
create policy family_media_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'family-media'
    and public.my_family_id() is not null
    and public.my_profile_id() is not null
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(m4a|jpg)$'
    and split_part(name, '/', 1) = public.my_family_id()::text
    and split_part(name, '/', 2) = public.my_profile_id()::text
  );

-- ---- 5) AFTER DELETE 단일화 트리거(M-2) + service_role 큐 소비 RPC 2개 ----
create function public.enqueue_family_media_delete() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_raw text := nullif(current_setting('bumo.media_delete_reason', true), '');
  v_reason text := case
    when v_raw in ('expired', 'consent_withdrawn', 'account_deleted', 'admin_deleted', 'dev_reset', 'row_deleted') then v_raw
    else 'row_deleted'
  end;
begin
  if tg_table_name = 'family_letters' then
    if old.photo_path is not null then
      insert into public.family_media_delete_queue (bucket_id, object_path, reason)
      values ('family-media', old.photo_path, v_reason)
      on conflict (bucket_id, object_path) where deleted_at is null and gave_up_at is null do nothing;
    end if;
    if old.voice_path is not null then
      insert into public.family_media_delete_queue (bucket_id, object_path, reason)
      values ('family-media', old.voice_path, v_reason)
      on conflict (bucket_id, object_path) where deleted_at is null and gave_up_at is null do nothing;
    end if;
  elsif tg_table_name = 'parent_voice_replies' then
    if old.voice_path is not null then
      insert into public.family_media_delete_queue (bucket_id, object_path, reason)
      values ('family-media', old.voice_path, v_reason)
      on conflict (bucket_id, object_path) where deleted_at is null and gave_up_at is null do nothing;
    end if;
  end if;
  return null;
end $$;
revoke execute on function public.enqueue_family_media_delete() from public, anon, authenticated, service_role;

create trigger family_letters_media_delete after delete on public.family_letters
  for each row execute function public.enqueue_family_media_delete();

create trigger parent_voice_replies_media_delete after delete on public.parent_voice_replies
  for each row execute function public.enqueue_family_media_delete();

-- 서비스 역할 전용: 스토리지 정리 큐 선점(0042·0044 kakao_unlink_claim 패턴)
create function public.family_media_delete_claim(p_limit int default 50) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v jsonb;
begin
  with c as (
    select id from public.family_media_delete_queue
     where deleted_at is null and gave_up_at is null and next_attempt_at <= v_now
     order by next_attempt_at, id
     limit least(greatest(coalesce(p_limit, 50), 1), 200)
     for update skip locked),
  u as (
    update public.family_media_delete_queue q
       set attempts = q.attempts + 1,
           next_attempt_at = v_now + least(interval '1 minute' * power(2, q.attempts + 1), interval '24 hours')
      from c where q.id = c.id
    returning q.id, q.bucket_id, q.object_path, q.reason, q.attempts)
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', id,
           'bucket_id', bucket_id,
           'object_path', object_path,
           'reason', reason,
           'attempts', attempts) order by id), '[]'::jsonb)
    into v
    from u;
  return v;
end $$;

-- 서비스 역할 전용: 스토리지 삭제 결과 기록(0042·0044 kakao_unlink_record 패턴)
create function public.family_media_delete_record(p_id bigint, p_ok boolean, p_err text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_gave_up boolean;
begin
  if p_id is null or p_ok is null then
    raise exception 'invalid_args';
  end if;
  if p_ok then
    update public.family_media_delete_queue
       set deleted_at = now(), last_error = null
     where id = p_id and deleted_at is null and gave_up_at is null;
    if not found then
      return jsonb_build_object('ok', false, 'reason', 'not_found');
    end if;
    return jsonb_build_object('ok', true, 'status', 'deleted');
  end if;

  update public.family_media_delete_queue
     set last_error = left(coalesce(nullif(btrim(p_err), ''), 'unknown'), 200),
         gave_up_at = case when attempts >= 10 then now() else null end
   where id = p_id and deleted_at is null and gave_up_at is null
  returning (gave_up_at is not null) into v_gave_up;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  return jsonb_build_object('ok', true, 'status', case when v_gave_up then 'gave_up' else 'retry' end);
end $$;

revoke execute on function
  public.family_media_delete_claim(int),
  public.family_media_delete_record(bigint, boolean, text)
  from public, anon, authenticated;
grant execute on function
  public.family_media_delete_claim(int),
  public.family_media_delete_record(bigint, boolean, text)
  to service_role;

-- ---- 6) 푸시 이벤트 2종 제약·채널·이벤트 화이트리스트 확장 ----
alter table public.notification_queue drop constraint notification_queue_kind_check,
  add constraint notification_queue_kind_check
    check (kind in ('parent_connected', 'parent_first_answer', 'family_letter', 'parent_voice_reply'));

alter table public.push_copy drop constraint push_copy_kind_check,
  add constraint push_copy_kind_check
    check (kind in ('daily', 'cheer_arrived', 'parent_connected', 'parent_reconnected', 'parent_first_answer', 'family_letter', 'parent_voice_reply'));

alter table public.push_log drop constraint push_log_kind_check,
  add constraint push_log_kind_check
    check (kind in ('daily', 'cheer_arrived', 'parent_connected', 'parent_reconnected', 'parent_first_answer', 'family_letter', 'parent_voice_reply'));

alter table public.push_claims drop constraint push_claims_kind_check,
  add constraint push_claims_kind_check
    check (kind in ('daily', 'cheer_arrived', 'parent_connected', 'parent_reconnected', 'parent_first_answer', 'family_letter', 'parent_voice_reply'));

-- PII·원문 미노출: family_letter는 자리값 0개, parent_voice_reply는 {호칭}만 허용
alter table public.push_copy add constraint push_copy_family_letter_vars check (
  kind <> 'family_letter'
  or (title !~ '\{' and body !~ '\{' and body_fallback is null and body_many is null));

alter table public.push_copy add constraint push_copy_voice_reply_vars check (
  kind <> 'parent_voice_reply'
  or (title !~ '\{(?!호칭\})' and body !~ '\{(?!호칭\})' and body_fallback is null and body_many is null));

create or replace function public.push_channel(p_kind text) returns text
language sql immutable set search_path = ''
as $$
  select case p_kind
    when 'daily' then 'daily'
    when 'cheer_arrived' then 'cheer'
    when 'family_letter' then 'cheer'
    else 'family'
  end
$$;
revoke execute on function public.push_channel(text) from public, anon, authenticated;

-- event_prop_ok(0061) + push_kind에 family_letter·parent_voice_reply 추가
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
      when 'push_kind'       then '^(daily|cheer_arrived|parent_connected|parent_reconnected|parent_first_answer|family_letter|parent_voice_reply)$'
      else '^$.' end
  end
$$;
revoke execute on function public.event_prop_ok(text, jsonb) from public, anon, authenticated;

-- ---- 7) 신규 SECURITY DEFINER RPC 5개(send_family_letter·get_parent_latest_letter·mark_family_letters_read·save_parent_voice_reply·get_child_voice_replies) ----
-- 7-1) 자녀 → 어르신 가족 편지 전송(일일 3회 한도, request_id 멱등, 경로 prefix <family_id>/<sender_profile_id>/ 강제, 푸시 큐 연동)
create function public.send_family_letter(
  p_parent uuid,
  p_key text,
  p_photo_path text default null,
  p_voice_path text default null,
  p_duration_ms int default null,
  p_request_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_me uuid := public.my_profile_id();
  v_family uuid := public.my_family_id();
  v_prefix text;
  v_target public.profiles%rowtype;
  v_id uuid;
begin
  if v_uid is null then raise exception 'auth_required'; end if;
  if public.my_role() is distinct from 'child' or v_me is null or v_family is null then
    raise exception 'child_required';
  end if;
  if not public.cheer_key_ok(p_key) then
    return jsonb_build_object('ok', false, 'reason', 'invalid_key');
  end if;
  if (p_voice_path is null) <> (p_duration_ms is null) then
    return jsonb_build_object('ok', false, 'reason', 'invalid_voice_duration');
  end if;
  if p_duration_ms is not null and p_duration_ms not between 500 and 15000 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_voice_duration');
  end if;

  v_prefix := v_family::text || '/' || v_me::text || '/';
  if p_photo_path is not null then
    if p_photo_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
       or left(p_photo_path, length(v_prefix)) <> v_prefix then
      return jsonb_build_object('ok', false, 'reason', 'invalid_media_path');
    end if;
  end if;
  if p_voice_path is not null then
    if p_voice_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.m4a$'
       or left(p_voice_path, length(v_prefix)) <> v_prefix then
      return jsonb_build_object('ok', false, 'reason', 'invalid_media_path');
    end if;
  end if;

  select * into v_target from public.profiles where id = p_parent and family_id = v_family and role = 'parent';
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'invalid_target');
  end if;
  if v_target.user_id is null then
    return jsonb_build_object('ok', false, 'reason', 'disconnected');
  end if;

  perform 1 from public.profiles where id = v_me for update; -- 같은 자녀 동시 전송 직렬화(한도 우회 방지)
  if p_request_id is not null then
    select id into v_id from public.family_letters where from_child = v_me and request_id = p_request_id;
    if found then
      return jsonb_build_object('ok', true, 'letter_id', v_id);
    end if;
  end if;
  if (select count(*) from public.family_letters
       where from_child = v_me and to_parent = p_parent
         and (sent_at at time zone 'Asia/Seoul')::date = public.kst_today()) >= 3 then
    return jsonb_build_object('ok', false, 'reason', 'daily_limit');
  end if;

  insert into public.family_letters (family_id, from_child, to_parent, message_key, photo_path, voice_path, voice_duration_ms, request_id, sent_at)
  values (v_family, v_me, p_parent, p_key, p_photo_path, p_voice_path, p_duration_ms, p_request_id, clock_timestamp())
  returning id into v_id;

  if not exists (select 1 from public.families f where f.id = v_family and f.is_review) then
    insert into public.notification_queue (family_id, kind, payload)
    values (v_family, 'family_letter', jsonb_build_object('letter_id', v_id, 'to_parent', p_parent));
  end if;

  return jsonb_build_object('ok', true, 'letter_id', v_id);
end $$;

-- 7-2) 어르신 본인 최근 31일 최신 편지 1건 + 안 읽은 건수 반환(보낸 자녀 식별자 미노출)
create function public.get_parent_latest_letter() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_me uuid := public.my_profile_id();
  v_cutoff timestamptz := now() - interval '31 days';
  v_unread int;
  v_letter jsonb;
begin
  if v_uid is null then raise exception 'auth_required'; end if;
  if public.my_role() is distinct from 'parent' or v_me is null then
    raise exception 'parent_required';
  end if;

  select count(*)::int into v_unread
    from public.family_letters
   where to_parent = v_me and read_at is null and sent_at >= v_cutoff;

  select jsonb_build_object(
           'id', l.id,
           'message_key', l.message_key,
           'photo_path', l.photo_path,
           'voice_path', l.voice_path,
           'voice_duration_ms', l.voice_duration_ms,
           'sent_at', l.sent_at,
           'read_at', l.read_at)
    into v_letter
    from public.family_letters l
   where l.to_parent = v_me and l.sent_at >= v_cutoff
   order by l.sent_at desc, l.id desc
   limit 1;

  return jsonb_build_object('unread_count', coalesce(v_unread, 0), 'letter', v_letter);
end $$;

-- 7-3) 어르신 본인 가족 편지 읽음 처리(M-1, 0020 mark_cheers_read 패턴 동일)
create function public.mark_family_letters_read(p_ids uuid[] default null) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_me uuid := public.my_profile_id();
  v_family uuid := public.my_family_id();
  v_n int;
begin
  if v_uid is null then raise exception 'auth_required'; end if;
  if public.my_role() is distinct from 'parent' or v_me is null or v_family is null then
    raise exception 'parent_required';
  end if;
  update public.family_letters
     set read_at = now()
   where family_id = v_family
     and to_parent = v_me
     and read_at is null
     and (p_ids is null or id = any (p_ids));
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- 7-4) 어르신 → 자녀 1탭 음성 답장 저장(consented_at IS NOT NULL 필수, 서버 KST session_date 강제, 일일 3회 한도, request_id 멱등)
create function public.save_parent_voice_reply(
  p_voice_path text,
  p_duration_ms int,
  p_request_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_me uuid := public.my_profile_id();
  v_family uuid := public.my_family_id();
  v_today date := public.kst_today();
  v_prefix text;
  v_id uuid;
  v_existing_date date;
begin
  if v_uid is null then raise exception 'auth_required'; end if;
  if public.my_role() is distinct from 'parent' or v_me is null or v_family is null then
    raise exception 'parent_required';
  end if;

  perform 1 from public.profiles where id = v_me for update; -- withdraw_consent·동시 전송과 직렬화
  if not public.my_consented() then
    return jsonb_build_object('ok', false, 'reason', 'consent_required');
  end if;
  if p_duration_ms is null or p_duration_ms not between 500 and 15000 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_voice_duration');
  end if;

  v_prefix := v_family::text || '/' || v_me::text || '/';
  if p_voice_path is null
     or p_voice_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.m4a$'
     or left(p_voice_path, length(v_prefix)) <> v_prefix then
    return jsonb_build_object('ok', false, 'reason', 'invalid_media_path');
  end if;

  if p_request_id is not null then
    select id, session_date into v_id, v_existing_date
      from public.parent_voice_replies
     where from_parent = v_me and request_id = p_request_id;
    if found then
      return jsonb_build_object('ok', true, 'reply_id', v_id, 'session_date', v_existing_date);
    end if;
  end if;

  if (select count(*) from public.parent_voice_replies
       where from_parent = v_me and session_date = v_today) >= 3 then
    return jsonb_build_object('ok', false, 'reason', 'daily_limit');
  end if;

  insert into public.parent_voice_replies (family_id, from_parent, session_date, voice_path, duration_ms, request_id, sent_at)
  values (v_family, v_me, v_today, p_voice_path, p_duration_ms, p_request_id, clock_timestamp())
  returning id into v_id;

  if not exists (select 1 from public.families f where f.id = v_family and f.is_review) then
    insert into public.notification_queue (family_id, kind, payload)
    values (v_family, 'parent_voice_reply', jsonb_build_object('reply_id', v_id, 'parent_id', v_me));
  end if;

  return jsonb_build_object('ok', true, 'reply_id', v_id, 'session_date', v_today);
end $$;

-- 7-5) 자녀가 같은 가족 내 동의한(consented_at IS NOT NULL) 어르신의 최근 1..31일 음성 답장 목록 조회
create function public.get_child_voice_replies(p_days int default 7) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_family uuid := public.my_family_id();
  v_days int := least(31, greatest(1, coalesce(p_days, 7)));
begin
  if v_uid is null then raise exception 'auth_required'; end if;
  if public.my_role() is distinct from 'child' or v_family is null then
    raise exception 'child_required';
  end if;

  return jsonb_build_object(
    'replies', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', x.id,
               'parent_id', x.from_parent,
               'parent_title', x.parent_title,
               'session_date', x.session_date,
               'voice_path', x.voice_path,
               'duration_ms', x.duration_ms,
               'sent_at', x.sent_at)
             order by x.sent_at desc, x.id desc)
        from (
          select r.id, r.from_parent, coalesce(p.parent_title, f.parent_title) as parent_title,
                 r.session_date, r.voice_path, r.duration_ms, r.sent_at
            from public.parent_voice_replies r
            join public.profiles p on p.id = r.from_parent and p.family_id = v_family and p.role = 'parent' and p.consented_at is not null
            join public.families f on f.id = v_family
           where r.family_id = v_family
             and r.session_date > public.kst_today() - v_days
           order by r.sent_at desc, r.id desc
           limit 93
        ) x), '[]'::jsonb));
end $$;

revoke execute on function
  public.send_family_letter(uuid, text, text, text, int, uuid),
  public.get_parent_latest_letter(),
  public.mark_family_letters_read(uuid[]),
  public.save_parent_voice_reply(text, int, uuid),
  public.get_child_voice_replies(int)
  from public, anon;

grant execute on function
  public.send_family_letter(uuid, text, text, text, int, uuid),
  public.get_parent_latest_letter(),
  public.mark_family_letters_read(uuid[]),
  public.save_parent_voice_reply(text, int, uuid),
  public.get_child_voice_replies(int)
  to authenticated;

-- ---- 8) 동의 철회·계정 삭제·31일 파기·관리자 삭제·개발 초기화 동기화(스토리지 큐 적재는 AFTER DELETE 트리거로 단일화) ----
create function public.voice_replies_consent_withdrawn() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform set_config('bumo.media_delete_reason', 'consent_withdrawn', true);
  delete from public.parent_voice_replies where from_parent = new.id;
  perform set_config('bumo.media_delete_reason', '', true);

  update public.notification_queue
     set sent_at = now()
   where sent_at is null
     and kind = 'parent_voice_reply'
     and payload ->> 'parent_id' = new.id::text;
  return null;
end $$;
revoke execute on function public.voice_replies_consent_withdrawn() from public, anon, authenticated, service_role;

create trigger profiles_consent_withdrawn_voice after update of consented_at on public.profiles
  for each row when (old.consented_at is not null and new.consented_at is null)
  execute function public.voice_replies_consent_withdrawn();

-- withdraw_consent(0019) + parent_voice_replies 즉시 삭제(AFTER DELETE 트리거가 스토리지 정리 큐 적재)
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
  perform set_config('bumo.media_delete_reason', 'consent_withdrawn', true);
  delete from public.parent_voice_replies where from_parent = v_me;
  perform set_config('bumo.media_delete_reason', '', true);
  update public.notification_queue
     set sent_at = now()
   where sent_at is null
     and kind = 'parent_voice_reply'
     and payload ->> 'parent_id' = v_me::text;
  update public.profiles set consented_at = null where id = v_me;
  if v_prev_at is not null then
    insert into public.consent_events (parent_id, family_id, action, version)
    values (v_me, public.my_family_id(), 'withdrawn', v_prev_ver);
  end if;
end $$;

-- account_delete_core(0062) + family_letters·parent_voice_replies 삭제(AFTER DELETE 트리거 단일 적재, 잠금 순서 profiles → device_tokens 유지)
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
  perform 1 from public.families where id = v_p.family_id for update; -- 0043 L2: 같은 가족 동시 삭제 직렬화
  select f.is_review into v_review from public.families f where f.id = v_p.family_id;

  perform set_config('bumo.media_delete_reason', 'account_deleted', true);
  if v_p.role = 'child' and not exists (
    select 1 from public.profiles where family_id = v_p.family_id and role = 'child' and id <> v_p.id
  ) then
    select coalesce(array_agg(user_id), '{}') into v_parent_uids
      from public.profiles where family_id = v_p.family_id and role = 'parent' and user_id is not null;
    perform 1 from public.profiles where family_id = v_p.family_id order by user_id, id for update; -- 0062: 토큰보다 프로필 먼저

    delete from public.family_letters where family_id = v_p.family_id;
    delete from public.parent_voice_replies where family_id = v_p.family_id;
    delete from public.device_tokens
     where user_id in (select user_id from public.profiles where family_id = v_p.family_id and user_id is not null);
    delete from public.families where id = v_p.family_id;
    delete from public.events where device_key in (select public.event_device_key(u.id) from auth.users u where u.id = any (v_parent_uids) and u.is_anonymous);
    delete from auth.users where id = any (v_parent_uids) and is_anonymous;
    v_scope := 'family';
  else
    perform 1 from public.profiles where id = v_p.id for update; -- 0062: 토큰보다 프로필 먼저

    delete from public.family_letters where from_child = v_p.id or to_parent = v_p.id;
    delete from public.parent_voice_replies where from_parent = v_p.id;
    update public.notification_queue
       set sent_at = now()
     where sent_at is null
       and ((kind = 'family_letter' and payload ->> 'to_parent' = v_p.id::text)
            or (kind = 'parent_voice_reply' and payload ->> 'parent_id' = v_p.id::text));

    if v_p.user_id is not null then
      delete from public.device_tokens where user_id = v_p.user_id;
    end if;
    delete from public.profiles where id = v_p.id;
    v_scope := v_p.role;
  end if;
  perform set_config('bumo.media_delete_reason', '', true);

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

-- admin_delete_answers(0043) + 대상 어르신 parent_voice_replies 삭제(AFTER DELETE 트리거가 스토리지 정리 큐 적재)
create or replace function public.admin_delete_answers(p_profile uuid, p_reason text, p_operator text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_p public.profiles%rowtype;
  v_answers int;
  v_sessions int;
  v_events int;
  v_voice int;
  v_extra jsonb;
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
  perform set_config('bumo.media_delete_reason', 'admin_deleted', true);
  delete from public.parent_voice_replies where from_parent = p_profile;
  get diagnostics v_voice = row_count;
  perform set_config('bumo.media_delete_reason', '', true);
  update public.notification_queue
     set sent_at = now()
   where sent_at is null
     and kind = 'parent_voice_reply'
     and payload ->> 'parent_id' = p_profile::text;
  v_extra := case when v_voice > 0 then jsonb_build_object('voice_replies', v_voice) else '{}'::jsonb end;
  insert into public.admin_audit (operator, action, target_profile, target_family, reason, detail)
  values (btrim(p_operator), 'delete_answers', p_profile, v_p.family_id, btrim(p_reason),
          jsonb_build_object('answers', v_answers, 'sessions', v_sessions, 'events', v_events) || v_extra);
  return jsonb_build_object('ok', true, 'answers', v_answers, 'sessions', v_sessions, 'events', v_events) || v_extra;
end $$;

-- dev_reset_today(0051) + 본인 오늘 parent_voice_replies 삭제(AFTER DELETE 트리거가 스토리지 정리 큐 적재)
create or replace function public.dev_reset_today() returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_me uuid := public.my_profile_id();
  v_family uuid;
  v_today date := public.kst_today();
  v_sessions int;
  v_answers int;
  v_voice int;
  v_extra jsonb;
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
  perform set_config('bumo.media_delete_reason', 'dev_reset', true);
  delete from public.parent_voice_replies where from_parent = v_me and session_date = v_today;
  get diagnostics v_voice = row_count;
  perform set_config('bumo.media_delete_reason', '', true);
  v_extra := case when v_voice > 0 then jsonb_build_object('voice_replies', v_voice) else '{}'::jsonb end;
  insert into public.admin_audit (operator, action, target_profile, target_family, reason, detail)
  values ('self', 'dev_reset_today', v_me, v_family, 'staging QA 오늘 코스 다시(테스터 가족)',
          jsonb_build_object('session_date', v_today, 'sessions', v_sessions, 'answers', v_answers) || v_extra);
  return jsonb_build_object('ok', true, 'session_date', v_today, 'sessions', v_sessions, 'answers', v_answers) || v_extra;
end $$;

-- purge_expired_data(0057) + family_letters·parent_voice_replies 31일 자동 파기(AFTER DELETE 트리거가 스토리지 정리 큐 적재)
create or replace function public.purge_expired_data(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := (p_now at time zone 'Asia/Seoul')::date;
  n_answers int; n_sessions int; n_cheers int; n_codes int; n_attempts int; n_events int; n_queue int; n_push_log int; n_push_runs int; n_tokens int; n_claims int; n_audit int; n_kakao int;
  n_letters int; n_voice_replies int; n_media_queue int;
  n_stale int;
  n_stale_failed int;
  v_r jsonb;
begin
  if p_now > now() + interval '1 minute' then raise exception 'future_now'; end if; -- 0043 M1
  delete from public.answers where session_date < v_today - 30;
  get diagnostics n_answers = row_count;
  delete from public.daily_sessions where session_date < v_today - 30;
  get diagnostics n_sessions = row_count;
  delete from public.cheers where sent_at < p_now - interval '31 days';
  get diagnostics n_cheers = row_count;

  -- 0073: 31일 지난 가족 편지·음성 답장 파기(AFTER DELETE 트리거가 family_media_delete_queue에 멱등 적재)
  perform set_config('bumo.media_delete_reason', 'expired', true);
  delete from public.family_letters where sent_at < p_now - interval '31 days';
  get diagnostics n_letters = row_count;
  delete from public.parent_voice_replies where session_date < v_today - 30;
  get diagnostics n_voice_replies = row_count;
  perform set_config('bumo.media_delete_reason', '', true);

  delete from public.family_media_delete_queue
   where deleted_at < p_now - interval '30 days'
      or gave_up_at < p_now - interval '30 days';
  get diagnostics n_media_queue = row_count;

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

  return jsonb_build_object(
    'answers', n_answers, 'daily_sessions', n_sessions, 'cheers', n_cheers,
    'family_letters', n_letters, 'parent_voice_replies', n_voice_replies, 'family_media_delete_queue', n_media_queue,
    'invite_codes', n_codes, 'redeem_attempts', n_attempts, 'events', n_events, 'notification_queue', n_queue,
    'push_log', n_push_log, 'push_runs', n_push_runs,
    'device_tokens', n_tokens, 'push_claims', n_claims, 'admin_audit', n_audit, 'kakao_unlink_queue', n_kakao,
    'stale_anonymous', n_stale, 'stale_anonymous_failed', n_stale_failed
  );
end $$;

-- ---- 9) push_record · push_events_claim · push_events_kick 확장(family_letter · parent_voice_reply) ----
create or replace function public.push_record(p_kind text, p_results jsonb, p_excluded int default 0, p_now timestamptz default now(), p_note text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := (p_now at time zone 'Asia/Seoul')::date;
  v_res jsonb := coalesce(p_results, '[]'::jsonb);
  v_sent int; v_failed int; v_invalid int;
  v_note text := p_note;
begin
  if p_kind is null or p_kind not in ('daily', 'cheer_arrived', 'parent_connected', 'parent_reconnected', 'parent_first_answer', 'family_letter', 'parent_voice_reply') then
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
  v_letter public.push_copy%rowtype;
  v_voice public.push_copy%rowtype;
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
  select * into v_letter from public.push_copy where kind = 'family_letter';
  select * into v_voice from public.push_copy where kind = 'parent_voice_reply';

  -- 3일 지난 것은 보내지 않고 처리 표시만
  update public.cheers set notified_at = p_now where notified_at is null and sent_at < p_now - interval '3 days';
  update public.notification_queue set sent_at = p_now where sent_at is null and created_at < p_now - interval '3 days';

  -- N2 응원 도착(문구가 있을 때만 소비)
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

  -- N3 연결·재연결 → 그 가족 자녀(문구 둘 다 있을 때만 소비)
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

  -- N4 첫 답(0052) → 아직 첫 답 알림 기록이 없는 자녀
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

  -- N5 가족 편지(0073) → 받는 어르신(문구가 있을 때만 소비, PII·원문 미노출)
  if v_letter.kind is not null then
    with done as (
      update public.notification_queue set sent_at = p_now
       where sent_at is null and kind = 'family_letter'
      returning family_id, (payload ->> 'letter_id')::uuid as letter_id, (payload ->> 'to_parent')::uuid as to_parent),
    per as (
      select distinct d.to_parent
        from done d
        join public.families f on f.id = d.family_id and not f.is_review
        join public.family_letters fl on fl.id = d.letter_id and fl.family_id = d.family_id and fl.to_parent = d.to_parent)
    select coalesce(jsonb_agg(jsonb_build_object(
             'profile_id', per.to_parent, 'token', dt.token, 'platform', dt.platform,
             'kind', 'family_letter', 'channel', public.push_channel('family_letter'),
             'title', public.push_render(v_letter.title, '{}'::jsonb),
             'body', public.push_render(v_letter.body, '{}'::jsonb))
             order by per.to_parent, dt.token), '[]'::jsonb)
      into v_part
      from per
      join public.profiles p on p.id = per.to_parent and p.role = 'parent'
      join public.device_tokens dt on dt.user_id = p.user_id
     where public.push_reachable(per.to_parent);
    v_targets := v_targets || v_part;
  end if;

  -- N6 어르신 음성 답장(0073) → 같은 가족 자녀(어르신 동의 유지 + 답장 존재 시에만, {호칭}만 채움)
  if v_voice.kind is not null then
    with done as (
      update public.notification_queue set sent_at = p_now
       where sent_at is null and kind = 'parent_voice_reply'
      returning family_id, (payload ->> 'reply_id')::uuid as reply_id, (payload ->> 'parent_id')::uuid as parent_id),
    t as (
      select distinct on (c.id, dt.token)
             c.id as child_id, dt.token, dt.platform,
             coalesce(par.parent_title, f.parent_title) as title
        from done d
        join public.families f on f.id = d.family_id and not f.is_review
        join public.parent_voice_replies r on r.id = d.reply_id and r.family_id = d.family_id and r.from_parent = d.parent_id
        join public.profiles par on par.id = d.parent_id and par.family_id = d.family_id and par.role = 'parent'
                                and par.consented_at is not null
        join public.profiles c on c.family_id = d.family_id and c.role = 'child'
        join public.device_tokens dt on dt.user_id = c.user_id
       where public.push_reachable(c.id)
       order by c.id, dt.token, d.parent_id)
    select coalesce(jsonb_agg(jsonb_build_object(
             'profile_id', t.child_id, 'token', t.token, 'platform', t.platform,
             'kind', 'parent_voice_reply', 'channel', public.push_channel('parent_voice_reply'),
             'title', public.push_render(v_voice.title, jsonb_build_object('호칭', t.title)),
             'body', public.push_render(v_voice.body, jsonb_build_object('호칭', t.title)))
             order by t.child_id, t.token), '[]'::jsonb)
      into v_part
      from t;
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
  v_letter boolean := exists (select 1 from public.push_copy where kind = 'family_letter');
  v_voice boolean := exists (select 1 from public.push_copy where kind = 'parent_voice_reply');
begin
  if not (extract(hour from (p_now at time zone 'Asia/Seoul')) between 8 and 20) then
    return jsonb_build_object('status', 'outside_window');
  end if;
  if not ((v_cheer and exists (select 1 from public.cheers where notified_at is null and sent_at >= p_now - interval '3 days'))
          or exists (select 1 from public.notification_queue q
                      where q.sent_at is null and q.created_at >= p_now - interval '3 days'
                        and ((q.kind = 'parent_connected' and v_conn)
                             or (q.kind = 'parent_first_answer' and v_first)
                             or (q.kind = 'family_letter' and v_letter)
                             or (q.kind = 'parent_voice_reply' and v_voice)))) then
    return jsonb_build_object('status', 'nothing_to_send');
  end if;
  if (select note from public.push_runs
       where kind in ('cheer_arrived', 'parent_connected', 'parent_reconnected', 'parent_first_answer', 'family_letter', 'parent_voice_reply')
         and run_at <= p_now
       order by run_at desc, id desc limit 1) = 'dry_run'
     and exists (select 1 from public.push_runs
                  where kind in ('cheer_arrived', 'parent_connected', 'parent_reconnected', 'parent_first_answer', 'family_letter', 'parent_voice_reply')
                    and note = 'dry_run'
                    and run_at > p_now - interval '1 hour' and run_at <= p_now) then
    return jsonb_build_object('status', 'throttled');
  end if;
  return public.push_kick('push-events');
end $$;
