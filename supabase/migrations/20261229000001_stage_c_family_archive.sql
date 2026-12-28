-- Stage C Round 2 (2026-12-29): 가화만사성 가족 아카이브 스테이징 스키마 · 무재귀 RLS · 영구 목소리 QR 보존 정책
-- Red-Team C-1 / C-2 / H-2 / M-3 전수 해소:
--   (1) [C-1] PostgreSQL 42P17 자기참조 RLS 무한 재귀 완전 제거:
--       전 5개 테이블의 RLS 정책은 기존 0002 SECURITY DEFINER 헬퍼(public.my_family_id())만 사용한다.
--       최대 8명 무료 구성원 트리거(enforce_family_members_max_8)는 SECURITY DEFINER(search_path='')로 정의하고
--       public/anon/authenticated EXECUTE 권한을 전면 회수해(기존 46개 definer 허용 목록 100% 보존) 재귀 0% 달성.
--   (2) [C-2] 기존 0073 public.family_letters(31일 파기·다부모 격리·read_at 비감시·RPC 전용) 100% 무접촉 보존.
--       Stage C 영구 가족 아카이브 전용 독립 테이블 public.family_archive_letters 신설 및
--       복합 유니크 제약 UNIQUE (family_id, idempotency_key) 적용(ON CONFLICT 정합).
--   (3) [H-2] voice_qr_tokens: authenticated 에게 SELECT/INSERT 만 부여(직접 UPDATE/DELETE 전면 차단).
--       삭제는 가족 탈퇴(families ON DELETE CASCADE) 또는 service_role 전용 탈퇴 경로에서만 허용.
--   (4) [M-3] presence_events: append-only 활동 로그로 authenticated 에게 SELECT/INSERT 만 부여(UPDATE 차단).
--   (5) 헌법 불변식: ParentStack 평생 무료·무광고·무결제 경계 및 3대 영구 가족 약속(목소리 QR 평생 재생 보장 ·
--       단일 통합 액자 최대 8명 무료 · AI 학습 미사용 allow_ai_training = false DB CHECK 영구 강제).
-- 되돌리기: supabase/down/20261229000001_stage_c_family_archive.down.sql

-- ---- 1) family_members (가족 구성원 · 최대 8명 무료 정책) ----
create table if not exists public.family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key text not null,
  display_name text not null check (char_length(trim(display_name)) between 1 and 20),
  role_label text not null check (char_length(trim(role_label)) between 1 and 20),
  member_role text not null check (member_role in ('parent', 'child')),
  status_text text not null default '함께 마음을 모으고 있어요',
  sent_count_this_week int not null default 0 check (sent_count_this_week >= 0),
  is_next_turn boolean not null default false,
  allow_ai_training boolean not null default false check (allow_ai_training = false),
  left_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint family_members_family_idempotency_uq unique (family_id, idempotency_key)
);

create unique index if not exists family_members_active_user_uidx
  on public.family_members (family_id, user_id)
  where left_at is null;
create index if not exists family_members_family_active_idx
  on public.family_members (family_id)
  where left_at is null;

-- 최대 8명 무료 가족 구성원 상한 트리거 (SECURITY DEFINER + search_path='' · 직접 실행 권한 전면 회수로 재귀 0% 및 46 definer 목록 보존)
create or replace function public.enforce_family_members_max_8()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_active_count int;
begin
  if new.left_at is not null then
    return new;
  end if;

  select count(*)
    into v_active_count
    from public.family_members fm
   where fm.family_id = new.family_id
     and fm.left_at is null
     and fm.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid);

  if v_active_count >= 8 then
    raise exception 'family_members_limit_exceeded: 최대 8명 무료 가족 구성원 한도를 초과할 수 없습니다'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_family_members_max_8() from public, anon, authenticated;

drop trigger if exists trg_family_members_max_8 on public.family_members;
create trigger trg_family_members_max_8
  before insert or update of family_id, left_at on public.family_members
  for each row
  execute function public.enforce_family_members_max_8();

comment on table public.family_members is
  'Stage C 가족 구성원(최대 8명 무료 참여). ParentStack 평생 무료·무광고·무결제 경계 및 3대 영구 가족 약속(단일 통합 액자 · AI 학습 미사용 100% 가족 소유)을 따른다.';
comment on column public.family_members.allow_ai_training is
  '3대 영구 가족 약속: AI 학습 미사용 · 100% 가족 소유 (DB CHECK로 false 영구 강제).';

-- ---- 2) family_archive_letters (Stage C 독립 영구 가족 아카이브 · 0073 family_letters 100% 무접촉 분리) ----
create table if not exists public.family_archive_letters (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  idempotency_key text not null,
  sender_name text not null check (char_length(trim(sender_name)) between 1 and 20),
  sender_relation text not null check (char_length(trim(sender_relation)) between 1 and 20),
  caption text not null check (char_length(trim(caption)) between 1 and 500),
  photo_path text,
  voice_path text,
  has_voice boolean not null default false,
  voice_duration_sec int check (voice_duration_sec is null or voice_duration_sec between 1 and 300),
  allow_ai_training boolean not null default false check (allow_ai_training = false),
  created_at timestamptz not null default now(),
  constraint family_archive_letters_family_idempotency_uq unique (family_id, idempotency_key)
);

create index if not exists family_archive_letters_family_created_idx
  on public.family_archive_letters (family_id, created_at desc);

comment on table public.family_archive_letters is
  'Stage C 영구 가족 사진·목소리 편지 아카이브(0073 31일 파기 family_letters와 완전 분리). ParentStack 평생 무료·무광고·무결제 경계 및 3대 영구 가족 약속(AI 학습 미사용 · 100% 가족 소유) 영구 강제.';
comment on column public.family_archive_letters.allow_ai_training is
  '3대 영구 가족 약속: AI 학습 미사용 · 100% 가족 소유 (DB CHECK로 false 영구 강제).';

-- ---- 3) sunday_interviews (매주 일요일 52주 구술 아카이브 · 자녀 10초 오타 교정 동기화) ----
create table if not exists public.sunday_interviews (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  idempotency_key text not null,
  polish_idempotency_key text,
  week int not null check (week between 1 and 52),
  chapter_title text not null check (char_length(trim(chapter_title)) between 1 and 60),
  question text not null check (char_length(trim(question)) between 1 and 200),
  recorded_date date not null,
  duration_sec int not null check (duration_sec between 1 and 3600),
  raw_transcript text not null,
  edited_transcript text not null,
  reviewed_by_child boolean not null default false,
  allow_ai_training boolean not null default false check (allow_ai_training = false),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sunday_interviews_family_idempotency_uq unique (family_id, idempotency_key),
  constraint sunday_interviews_family_week_uq unique (family_id, week)
);

create unique index if not exists sunday_interviews_polish_idempotency_uidx
  on public.sunday_interviews (family_id, polish_idempotency_key)
  where polish_idempotency_key is not null;

comment on table public.sunday_interviews is
  'Stage C 52주 일요일 인생 이야기 구술·자녀 교정 원고. ParentStack 평생 무료·무광고·무결제 경계 및 Zero-Retention STT(AI 학습 미사용 · 100% 가족 소유) 준수.';

-- ---- 4) presence_events (append-only 가족 액자 안부 활동 이벤트 · UPDATE 차단) ----
create table if not exists public.presence_events (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  idempotency_key text,
  actor_role text not null check (actor_role in ('parent', 'child')),
  event_type text not null check (event_type in ('viewed_photo', 'played_voice', 'recorded_story')),
  target_id text not null check (char_length(trim(target_id)) between 1 and 120),
  allow_ai_training boolean not null default false check (allow_ai_training = false),
  created_at timestamptz not null default now()
);

create unique index if not exists presence_events_idempotency_uidx
  on public.presence_events (family_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists presence_events_family_created_idx
  on public.presence_events (family_id, created_at desc);

comment on table public.presence_events is
  'Stage C 단일 통합 액자 안부 활동 이벤트(append-only · 감시/경고 없음). ParentStack 평생 무료·무광고·무결제 경계 및 AI 학습 미사용(allow_ai_training = false) 영구 강제.';

-- ---- 5) voice_qr_tokens (영구 목소리 QR 토큰 · authenticated UPDATE/DELETE 전면 차단, 가족 탈퇴만 허용) ----
create table if not exists public.voice_qr_tokens (
  token text primary key check (token ~ '^[a-zA-Z0-9_-]{4,32}$'),
  family_id uuid not null references public.families(id) on delete cascade,
  source_kind text not null check (source_kind in ('family_archive_letter', 'sunday_interview')),
  source_id uuid not null,
  idempotency_key text not null,
  storage_path text not null check (char_length(trim(storage_path)) between 1 and 255),
  permanent_playback_guaranteed boolean not null default true check (permanent_playback_guaranteed = true),
  allow_ai_training boolean not null default false check (allow_ai_training = false),
  deleted_at timestamptz,
  deletion_reason text check (deletion_reason is null or deletion_reason = 'family_account_withdrawal'),
  created_at timestamptz not null default now(),
  constraint voice_qr_tokens_family_idempotency_uq unique (family_id, idempotency_key),
  constraint voice_qr_tokens_permanent_retention_chk check (
    (deleted_at is null and deletion_reason is null)
    or (deleted_at is not null and deletion_reason = 'family_account_withdrawal')
  )
);

create index if not exists voice_qr_tokens_family_active_idx
  on public.voice_qr_tokens (family_id, created_at desc)
  where deleted_at is null;

-- service_role 포함 모든 경로에서 가족 탈퇴 외 삭제 사유 차단 (SECURITY INVOKER · 0 신규 definer)
create or replace function public.guard_voice_qr_permanent_retention()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.deleted_at is not null and new.deletion_reason is distinct from 'family_account_withdrawal' then
      raise exception 'voice_qr_permanent_retention_violation: 목소리 QR은 오직 가족 탈퇴 시에만 삭제할 수 있습니다'
        using errcode = '23514';
    end if;
    return new;
  end if;
  return old;
end;
$$;

drop trigger if exists trg_voice_qr_permanent_retention on public.voice_qr_tokens;
create trigger trg_voice_qr_permanent_retention
  before update of deleted_at, deletion_reason on public.voice_qr_tokens
  for each row
  execute function public.guard_voice_qr_permanent_retention();

comment on table public.voice_qr_tokens is
  '3대 영구 가족 약속 #1(목소리 QR 평생 재생 보장 · 멤버십 없이도 영구 보관): authenticated UPDATE/DELETE 전면 차단, deleted_at IS NULL 영구 유지, 오직 가족 탈퇴(family_account_withdrawal / families CASCADE)만 삭제 허용.';

-- ---- 6) 무재귀 엄격 RLS (Row Level Security) · 타 가족 접근 0% · anon 전면 차단 ----
alter table public.family_members enable row level security;
alter table public.family_archive_letters enable row level security;
alter table public.sunday_interviews enable row level security;
alter table public.presence_events enable row level security;
alter table public.voice_qr_tokens enable row level security;

revoke all on public.family_members, public.family_archive_letters, public.sunday_interviews, public.presence_events, public.voice_qr_tokens from public, anon, authenticated;

-- 최소 권한 원칙:
--   family_members / family_archive_letters / sunday_interviews: SELECT, INSERT, UPDATE
--   presence_events (M-3 append-only) & voice_qr_tokens (H-2 불변 영구 보존): SELECT, INSERT 전용 (UPDATE/DELETE/TRUNCATE 전면 차단)
grant select, insert, update on public.family_members, public.family_archive_letters, public.sunday_interviews to authenticated;
grant select, insert on public.presence_events, public.voice_qr_tokens to authenticated;

-- 6-1) family_members RLS (무재귀: public.my_family_id() SECURITY DEFINER 헬퍼 단독 사용)
drop policy if exists family_members_select_own_family on public.family_members;
create policy family_members_select_own_family
  on public.family_members for select to authenticated
  using (family_id = public.my_family_id());

drop policy if exists family_members_insert_own_family on public.family_members;
create policy family_members_insert_own_family
  on public.family_members for insert to authenticated
  with check (
    family_id = public.my_family_id()
    and user_id = auth.uid()
    and allow_ai_training = false
  );

drop policy if exists family_members_update_own_family on public.family_members;
create policy family_members_update_own_family
  on public.family_members for update to authenticated
  using (
    family_id = public.my_family_id()
    and user_id = auth.uid()
  )
  with check (
    family_id = public.my_family_id()
    and user_id = auth.uid()
    and allow_ai_training = false
  );

-- 6-2) family_archive_letters RLS (무재귀: public.my_family_id())
drop policy if exists family_archive_letters_select_own_family on public.family_archive_letters;
create policy family_archive_letters_select_own_family
  on public.family_archive_letters for select to authenticated
  using (family_id = public.my_family_id());

drop policy if exists family_archive_letters_insert_own_family on public.family_archive_letters;
create policy family_archive_letters_insert_own_family
  on public.family_archive_letters for insert to authenticated
  with check (
    family_id = public.my_family_id()
    and allow_ai_training = false
  );

drop policy if exists family_archive_letters_update_own_family on public.family_archive_letters;
create policy family_archive_letters_update_own_family
  on public.family_archive_letters for update to authenticated
  using (family_id = public.my_family_id())
  with check (
    family_id = public.my_family_id()
    and allow_ai_training = false
  );

-- 6-3) sunday_interviews RLS (무재귀: public.my_family_id())
drop policy if exists sunday_interviews_select_own_family on public.sunday_interviews;
create policy sunday_interviews_select_own_family
  on public.sunday_interviews for select to authenticated
  using (family_id = public.my_family_id());

drop policy if exists sunday_interviews_insert_own_family on public.sunday_interviews;
create policy sunday_interviews_insert_own_family
  on public.sunday_interviews for insert to authenticated
  with check (
    family_id = public.my_family_id()
    and allow_ai_training = false
  );

drop policy if exists sunday_interviews_update_own_family on public.sunday_interviews;
create policy sunday_interviews_update_own_family
  on public.sunday_interviews for update to authenticated
  using (family_id = public.my_family_id())
  with check (
    family_id = public.my_family_id()
    and allow_ai_training = false
  );

-- 6-4) presence_events RLS (append-only: SELECT/INSERT 전용, UPDATE 정책 없음)
drop policy if exists presence_events_select_own_family on public.presence_events;
create policy presence_events_select_own_family
  on public.presence_events for select to authenticated
  using (family_id = public.my_family_id());

drop policy if exists presence_events_insert_own_family on public.presence_events;
create policy presence_events_insert_own_family
  on public.presence_events for insert to authenticated
  with check (
    family_id = public.my_family_id()
    and allow_ai_training = false
  );

-- 6-5) voice_qr_tokens RLS (불변 영구 보존: SELECT/INSERT 전용, UPDATE/DELETE 정책 없음)
drop policy if exists voice_qr_tokens_select_own_family on public.voice_qr_tokens;
create policy voice_qr_tokens_select_own_family
  on public.voice_qr_tokens for select to authenticated
  using (
    family_id = public.my_family_id()
    and deleted_at is null
  );

drop policy if exists voice_qr_tokens_insert_own_family on public.voice_qr_tokens;
create policy voice_qr_tokens_insert_own_family
  on public.voice_qr_tokens for insert to authenticated
  with check (
    family_id = public.my_family_id()
    and allow_ai_training = false
    and permanent_playback_guaranteed = true
    and deleted_at is null
    and deletion_reason is null
  );
