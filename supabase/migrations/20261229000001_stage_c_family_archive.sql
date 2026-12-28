-- Stage C (2026-12-29): 가화만사성 가족 아카이브 스테이징 스키마 · RLS · 영구 목소리 QR 보존 정책
-- 설계 정본: docs/bible/FAMILY-ARCHIVE-BIBLE.md · Stage B familySyncCore.ts (4대 테이블 + voice_qr_tokens)
-- 원칙:
--   (1) ParentStack 평생 무료 · 무광고 · 무결제 경계 불변식 유지(부모님 측 유료/결제/광고 컬럼·테이블 0개).
--   (2) 3대 영구 가족 약속 DB 레벨 영구 강제:
--       - 약속 1: 목소리 QR 평생 재생 보장 · 멤버십 없이도 영구 보관 (voice_qr_tokens.deleted_at IS NULL 기본 유지, 오직 family_account_withdrawal 만 허용).
--       - 약속 2: 단일 통합 액자 · 최대 8명 무료 가족 구성원 정책 (family_members 활성 8명 상한 트리거).
--       - 약속 3: AI 학습 미사용 · 100% 가족 소유 (전 테이블 allow_ai_training boolean NOT NULL DEFAULT false CHECK (allow_ai_training = false)).
--   (3) 엄격한 RLS: 모든 테이블 ROW LEVEL SECURITY 활성화, anon 전면 차단, family_members 소속 본인 가족만 SELECT/INSERT/UPDATE 허용(타 가족 접근 0%).
--   (4) 기존 0001~0074 마이그레이션 및 0073 보안 불변식과 100% 호환(신규 authenticated SECURITY DEFINER 함수 0개).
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
  updated_at timestamptz not null default now()
);

create unique index if not exists family_members_idempotency_uidx
  on public.family_members (family_id, idempotency_key);
create unique index if not exists family_members_active_user_uidx
  on public.family_members (family_id, user_id)
  where left_at is null;
create index if not exists family_members_family_active_idx
  on public.family_members (family_id)
  where left_at is null;

-- 최대 8명 무료 가족 구성원 상한 트리거 (SECURITY INVOKER · 0 신규 definer)
create or replace function public.enforce_family_members_max_8()
returns trigger
language plpgsql
security invoker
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

drop trigger if exists trg_family_members_max_8 on public.family_members;
create trigger trg_family_members_max_8
  before insert or update of family_id, left_at on public.family_members
  for each row
  execute function public.enforce_family_members_max_8();

comment on table public.family_members is
  'Stage C 가족 구성원(최대 8명 무료 참여). ParentStack 평생 무료·무광고·무결제 경계 및 3대 영구 가족 약속(단일 통합 액자 · AI 학습 미사용 100% 가족 소유)을 따른다.';
comment on column public.family_members.allow_ai_training is
  '3대 영구 가족 약속: AI 학습 미사용 · 100% 가족 소유 (DB CHECK로 false 영구 강제).';

-- ---- 2) family_letters (0073 확장: 멱등성 키 · Stage C 아카이브 메타 · AI 학습 영구 금지) ----
alter table public.family_letters
  add column if not exists idempotency_key text,
  add column if not exists sender_name text,
  add column if not exists sender_role text,
  add column if not exists caption text,
  add column if not exists has_voice boolean not null default false,
  add column if not exists voice_duration_sec int check (voice_duration_sec is null or voice_duration_sec between 1 and 300),
  add column if not exists allow_ai_training boolean not null default false check (allow_ai_training = false);

create unique index if not exists family_letters_idempotency_uidx
  on public.family_letters (family_id, idempotency_key)
  where idempotency_key is not null;

comment on table public.family_letters is
  'Stage C 가족 사진·목소리 편지 아카이브. ParentStack 평생 무료·무광고·무결제 경계 준수 및 AI 학습 미사용(allow_ai_training = false) 영구 강제.';
comment on column public.family_letters.allow_ai_training is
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
  updated_at timestamptz not null default now()
);

create unique index if not exists sunday_interviews_idempotency_uidx
  on public.sunday_interviews (family_id, idempotency_key);
create unique index if not exists sunday_interviews_family_week_uidx
  on public.sunday_interviews (family_id, week);
create unique index if not exists sunday_interviews_polish_idempotency_uidx
  on public.sunday_interviews (family_id, polish_idempotency_key)
  where polish_idempotency_key is not null;

comment on table public.sunday_interviews is
  'Stage C 52주 일요일 인생 이야기 구술·자녀 교정 원고. ParentStack 평생 무료·무광고·무결제 경계 및 Zero-Retention STT(AI 학습 미사용 · 100% 가족 소유) 준수.';

-- ---- 4) presence_events (가족 액자 안부 확인·목소리 재생·구술 기록 이벤트) ----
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
  'Stage C 단일 통합 액자 안부 활동 이벤트(감시/경고 없음). ParentStack 평생 무료·무광고·무결제 경계 및 AI 학습 미사용(allow_ai_training = false) 영구 강제.';

-- ---- 5) voice_qr_tokens (영구 목소리 QR 토큰 · 멤버십 해지 시에도 삭제 불가, 오직 가족 탈퇴 삭제만 허용) ----
create table if not exists public.voice_qr_tokens (
  token text primary key check (token ~ '^[a-zA-Z0-9_-]{4,32}$'),
  family_id uuid not null references public.families(id) on delete cascade,
  source_kind text not null check (source_kind in ('family_letter', 'sunday_interview')),
  source_id uuid not null,
  idempotency_key text not null,
  storage_path text not null check (char_length(trim(storage_path)) between 1 and 255),
  permanent_playback_guaranteed boolean not null default true check (permanent_playback_guaranteed = true),
  allow_ai_training boolean not null default false check (allow_ai_training = false),
  deleted_at timestamptz,
  deletion_reason text check (deletion_reason is null or deletion_reason = 'family_account_withdrawal'),
  created_at timestamptz not null default now(),
  constraint voice_qr_tokens_permanent_retention_chk check (
    (deleted_at is null and deletion_reason is null)
    or (deleted_at is not null and deletion_reason = 'family_account_withdrawal')
  )
);

create unique index if not exists voice_qr_tokens_idempotency_uidx
  on public.voice_qr_tokens (family_id, idempotency_key);
create index if not exists voice_qr_tokens_family_active_idx
  on public.voice_qr_tokens (family_id, created_at desc)
  where deleted_at is null;

-- 멤버십 해지 등으로 voice_qr_tokens 삭제/비활성화 시도 차단 (오직 가족 탈퇴 삭제만 허용)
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
  '3대 영구 가족 약속 #1(목소리 QR 평생 재생 보장 · 멤버십 없이도 영구 보관): deleted_at IS NULL 유지가 기본이며 멤버십 해지 시에도 삭제되지 않고 오직 가족 탈퇴(family_account_withdrawal)로만 삭제 가능하다.';

-- ---- 6) 엄격한 RLS (Row Level Security) · 타 가족 접근 0% · anon 전면 차단 ----
alter table public.family_members enable row level security;
alter table public.family_letters enable row level security;
alter table public.sunday_interviews enable row level security;
alter table public.presence_events enable row level security;
alter table public.voice_qr_tokens enable row level security;

revoke all on public.family_members, public.sunday_interviews, public.presence_events, public.voice_qr_tokens from public, anon;
revoke truncate on public.family_members, public.family_letters, public.sunday_interviews, public.presence_events, public.voice_qr_tokens from public, anon, authenticated;

grant select, insert, update on public.family_members, public.sunday_interviews, public.presence_events, public.voice_qr_tokens to authenticated;

-- family_members RLS: 본인 가족 소속(최대 8명 무료 정책)만 SELECT/INSERT/UPDATE 가능
drop policy if exists family_members_select_own_family on public.family_members;
create policy family_members_select_own_family
  on public.family_members for select to authenticated
  using (
    family_id = public.my_family_id()
    or exists (
      select 1 from public.family_members fm
       where fm.family_id = family_members.family_id
         and fm.user_id = auth.uid()
         and fm.left_at is null
    )
  );

drop policy if exists family_members_insert_own_family on public.family_members;
create policy family_members_insert_own_family
  on public.family_members for insert to authenticated
  with check (
    family_id = public.my_family_id()
    and user_id = auth.uid()
    and allow_ai_training = false
    and (
      select count(*) from public.family_members fm
       where fm.family_id = family_members.family_id
         and fm.left_at is null
    ) < 8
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

-- family_letters RLS (Stage C 가족 구성원 소속 조회 정책 · 0073 직접 쓰기 차단 불변식 유지)
drop policy if exists family_letters_stage_c_member_select on public.family_letters;
create policy family_letters_stage_c_member_select
  on public.family_letters for select to authenticated
  using (
    exists (
      select 1 from public.family_members fm
       where fm.family_id = family_letters.family_id
         and fm.user_id = auth.uid()
         and fm.left_at is null
    )
  );

-- sunday_interviews RLS: 본인 가족 구성원(family_members 소속)만 SELECT/INSERT/UPDATE 가능
drop policy if exists sunday_interviews_select_own_family on public.sunday_interviews;
create policy sunday_interviews_select_own_family
  on public.sunday_interviews for select to authenticated
  using (
    exists (
      select 1 from public.family_members fm
       where fm.family_id = sunday_interviews.family_id
         and fm.user_id = auth.uid()
         and fm.left_at is null
    )
  );

drop policy if exists sunday_interviews_insert_own_family on public.sunday_interviews;
create policy sunday_interviews_insert_own_family
  on public.sunday_interviews for insert to authenticated
  with check (
    allow_ai_training = false
    and exists (
      select 1 from public.family_members fm
       where fm.family_id = sunday_interviews.family_id
         and fm.user_id = auth.uid()
         and fm.left_at is null
    )
  );

drop policy if exists sunday_interviews_update_own_family on public.sunday_interviews;
create policy sunday_interviews_update_own_family
  on public.sunday_interviews for update to authenticated
  using (
    exists (
      select 1 from public.family_members fm
       where fm.family_id = sunday_interviews.family_id
         and fm.user_id = auth.uid()
         and fm.left_at is null
    )
  )
  with check (
    allow_ai_training = false
    and exists (
      select 1 from public.family_members fm
       where fm.family_id = sunday_interviews.family_id
         and fm.user_id = auth.uid()
         and fm.left_at is null
    )
  );

-- presence_events RLS: 본인 가족 구성원만 SELECT/INSERT/UPDATE 가능
drop policy if exists presence_events_select_own_family on public.presence_events;
create policy presence_events_select_own_family
  on public.presence_events for select to authenticated
  using (
    exists (
      select 1 from public.family_members fm
       where fm.family_id = presence_events.family_id
         and fm.user_id = auth.uid()
         and fm.left_at is null
    )
  );

drop policy if exists presence_events_insert_own_family on public.presence_events;
create policy presence_events_insert_own_family
  on public.presence_events for insert to authenticated
  with check (
    allow_ai_training = false
    and exists (
      select 1 from public.family_members fm
       where fm.family_id = presence_events.family_id
         and fm.user_id = auth.uid()
         and fm.left_at is null
    )
  );

drop policy if exists presence_events_update_own_family on public.presence_events;
create policy presence_events_update_own_family
  on public.presence_events for update to authenticated
  using (
    exists (
      select 1 from public.family_members fm
       where fm.family_id = presence_events.family_id
         and fm.user_id = auth.uid()
         and fm.left_at is null
    )
  )
  with check (
    allow_ai_training = false
    and exists (
      select 1 from public.family_members fm
       where fm.family_id = presence_events.family_id
         and fm.user_id = auth.uid()
         and fm.left_at is null
    )
  );

-- voice_qr_tokens RLS: 본인 가족 구성원만 SELECT/INSERT/UPDATE 가능(삭제는 가족 탈퇴만 허용, deleted_at IS NULL 영구 보존)
drop policy if exists voice_qr_tokens_select_own_family on public.voice_qr_tokens;
create policy voice_qr_tokens_select_own_family
  on public.voice_qr_tokens for select to authenticated
  using (
    deleted_at is null
    and exists (
      select 1 from public.family_members fm
       where fm.family_id = voice_qr_tokens.family_id
         and fm.user_id = auth.uid()
         and fm.left_at is null
    )
  );

drop policy if exists voice_qr_tokens_insert_own_family on public.voice_qr_tokens;
create policy voice_qr_tokens_insert_own_family
  on public.voice_qr_tokens for insert to authenticated
  with check (
    allow_ai_training = false
    and permanent_playback_guaranteed = true
    and deleted_at is null
    and deletion_reason is null
    and exists (
      select 1 from public.family_members fm
       where fm.family_id = voice_qr_tokens.family_id
         and fm.user_id = auth.uid()
         and fm.left_at is null
    )
  );

drop policy if exists voice_qr_tokens_update_own_family on public.voice_qr_tokens;
create policy voice_qr_tokens_update_own_family
  on public.voice_qr_tokens for update to authenticated
  using (
    exists (
      select 1 from public.family_members fm
       where fm.family_id = voice_qr_tokens.family_id
         and fm.user_id = auth.uid()
         and fm.left_at is null
    )
  )
  with check (
    allow_ai_training = false
    and permanent_playback_guaranteed = true
    and (
      (deleted_at is null and deletion_reason is null)
      or (deleted_at is not null and deletion_reason = 'family_account_withdrawal')
    )
    and exists (
      select 1 from public.family_members fm
       where fm.family_id = voice_qr_tokens.family_id
         and fm.user_id = auth.uid()
         and fm.left_at is null
    )
  );
