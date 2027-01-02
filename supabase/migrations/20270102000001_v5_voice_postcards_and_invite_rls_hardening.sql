-- 20270102000001 (Phase 5 Session 4): 가화만사성 v5 가족 엽서(voice_postcards) & 6자리 초대코드(family_invites) 무재귀 RLS · TTL/1회성/무작위 대입 방어 보강
-- 원칙:
--   (1) 기존 적용된 마이그레이션(0001~0074, 20261229000001) 및 0073 public.family_letters / public.invite_codes 100% 무변조 보존.
--   (2) 모든 신규 테이블에 ENABLE ROW LEVEL SECURITY 필수 적용 + anon 전면 차단 + 무재귀 가족 격리(auth.uid() + public.my_family_id()).
--   (3) 46개 authenticated 실행 가능 SECURITY DEFINER 허용 목록(admin_followups.test.sql) 100% 보존:
--       트리거 가드는 SECURITY INVOKER(search_path='')로 정의하여 신규 authenticated definer 0건 유지.
--   (4) 6자리 초대코드(family_invites):
--       - 6자리 숫자 제약 (code ~ '^[0-9]{6}$')
--       - TTL 상한 강제 (expires_at > created_at AND expires_at <= created_at + interval '7 days', 기본 24시간)
--       - 1회성 강제 (used_at / used_by_user_id 쌍 제약 + 이미 사용된 코드 재사용/복구 트리거 차단)
--       - 무작위 대입 방어 (failed_attempts 0..5 + locked_until + 서버 전용 family_invite_attempts 감사 로그 테이블 RLS 전면 거부)
--   (5) 가족 목소리 엽서(voice_postcards):
--       - familySyncBridge.ts 60초 목소리 엽서 계약 정합(duration_sec 1..60, idempotency_key 복합 유니크)
--       - allow_ai_training = false DB CHECK 영구 강제
-- 되돌리기: supabase/down/20270102000001_v5_voice_postcards_and_invite_rls_hardening.down.sql

-- ---- 1) public.voice_postcards (v5 60초 가족 추억 목소리 엽서) ----
create table if not exists public.voice_postcards (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  sender_user_id uuid not null references auth.users(id) on delete cascade,
  prompt_id text not null check (char_length(trim(prompt_id)) between 1 and 80),
  prompt_title text not null check (char_length(trim(prompt_title)) between 1 and 120),
  audio_storage_path text not null check (char_length(trim(audio_storage_path)) between 1 and 255),
  duration_sec int not null check (duration_sec between 1 and 60),
  speaker_label text not null default '어르신 목소리' check (char_length(trim(speaker_label)) between 1 and 40),
  idempotency_key text not null check (char_length(trim(idempotency_key)) between 1 and 120),
  allow_ai_training boolean not null default false check (allow_ai_training = false),
  recorded_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint voice_postcards_family_idempotency_uq unique (family_id, idempotency_key)
);

create index if not exists voice_postcards_family_recorded_idx
  on public.voice_postcards (family_id, recorded_at desc);

create index if not exists voice_postcards_sender_idx
  on public.voice_postcards (sender_user_id, created_at desc);

comment on table public.voice_postcards is
  'v5 60초 가족 추억 목소리 엽서. 같은 가족 구성원(public.my_family_id())만 조회/작성 가능하며 AI 학습 미사용(allow_ai_training = false)을 DB CHECK로 영구 강제한다.';

-- ---- 2) public.family_invites (v5 6자리 가족 초대코드 · TTL/1회성/무작위 대입 방어) ----
create table if not exists public.family_invites (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  code char(6) not null check (code ~ '^[0-9]{6}$'),
  created_by_user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '24 hours'),
  used_at timestamptz,
  used_by_user_id uuid references auth.users(id) on delete set null,
  failed_attempts int not null default 0 check (failed_attempts between 0 and 5),
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  constraint family_invites_ttl_bound_chk check (
    expires_at > created_at and expires_at <= created_at + interval '7 days'
  ),
  constraint family_invites_single_use_chk check (
    (used_at is null and used_by_user_id is null)
    or (used_at is not null and used_by_user_id is not null)
  )
);

create unique index if not exists family_invites_active_code_uidx
  on public.family_invites (code)
  where used_at is null;

create index if not exists family_invites_family_expires_idx
  on public.family_invites (family_id, expires_at desc)
  where used_at is null;

comment on table public.family_invites is
  'v5 6자리 가족 초대코드. 기본 TTL 24시간(상한 7일), 1회성 사용(used_at 불변), 5회 실패 잠금(failed_attempts/locked_until)으로 무작위 대입을 방어한다.';

-- ---- 3) public.family_invite_attempts (무작위 대입 방어 감사 로그 · 클라이언트 전면 거부) ----
create table if not exists public.family_invite_attempts (
  id bigserial primary key,
  requester_user_id uuid not null,
  attempted_at timestamptz not null default now(),
  succeeded boolean not null default false
);

create index if not exists family_invite_attempts_user_time_idx
  on public.family_invite_attempts (requester_user_id, attempted_at desc);

create index if not exists family_invite_attempts_fail_window_idx
  on public.family_invite_attempts (attempted_at desc)
  where not succeeded;

comment on table public.family_invite_attempts is
  'v5 6자리 초대코드 무작위 대입 방어 로그. RLS 활성화 + 클라이언트 정책 0건(서비스/서버 경로 전용).';

-- ---- 4) 1회성·TTL·잠금 불변성 가드 트리거 (SECURITY INVOKER · 0 신규 authenticated definer) ----
create or replace function public.guard_family_invite_lifecycle()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    -- 이미 사용된 1회성 초대코드는 재사용·초기화 전면 차단
    if old.used_at is not null then
      raise exception 'family_invite_already_used: 이미 사용된 1회성 초대코드는 다시 사용할 수 없습니다'
        using errcode = '23514';
    end if;

    -- 새로 사용 처리(used_at 설정) 시 만료 및 무작위 대입 잠금 검사
    if new.used_at is not null then
      if old.expires_at < now() then
        raise exception 'family_invite_expired: 만료된 초대코드는 사용할 수 없습니다'
          using errcode = '23514';
      end if;
      if old.failed_attempts >= 5 or (old.locked_until is not null and old.locked_until > now()) then
        raise exception 'family_invite_rate_limited: 초대코드 입력 시도 제한에 걸려 잠시 잠겨 있습니다'
          using errcode = '23514';
      end if;
    end if;

    -- 실패 누적 5회 도달 시 최소 10분 잠금 자동 적용
    if new.failed_attempts >= 5 and (new.locked_until is null or new.locked_until < now()) then
      new.locked_until := now() + interval '10 minutes';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_family_invite_lifecycle on public.family_invites;
create trigger trg_family_invite_lifecycle
  before update on public.family_invites
  for each row
  execute function public.guard_family_invite_lifecycle();

-- ---- 5) 엄격 무재귀 RLS (ENABLE ROW LEVEL SECURITY 누락 0건 · anon 전면 차단 · 가족 격리) ----
alter table public.voice_postcards enable row level security;
alter table public.family_invites enable row level security;
alter table public.family_invite_attempts enable row level security;

revoke all on public.voice_postcards, public.family_invites, public.family_invite_attempts from public, anon, authenticated;
revoke all on sequence public.family_invite_attempts_id_seq from public, anon, authenticated;

-- 최소 권한 부여:
--   voice_postcards: 같은 가족 SELECT/INSERT, 작성자 본인 DELETE (불변성 유지 위해 UPDATE 미부여)
--   family_invites: 자녀 본인 가족 SELECT/INSERT (사용/잠금 UPDATE는 서버/RPC 전용, 클라이언트 직접 UPDATE/DELETE 차단)
--   family_invite_attempts: 클라이언트 권한 0건 (전면 거부)
grant select, insert, delete on public.voice_postcards to authenticated;
grant select, insert on public.family_invites to authenticated;

-- 5-1) voice_postcards RLS (무재귀: auth.uid() + public.my_family_id())
drop policy if exists voice_postcards_select_own_family on public.voice_postcards;
create policy voice_postcards_select_own_family
  on public.voice_postcards for select to authenticated
  using (
    auth.uid() is not null
    and family_id = public.my_family_id()
  );

drop policy if exists voice_postcards_insert_own_family on public.voice_postcards;
create policy voice_postcards_insert_own_family
  on public.voice_postcards for insert to authenticated
  with check (
    auth.uid() is not null
    and family_id = public.my_family_id()
    and sender_user_id = auth.uid()
    and allow_ai_training = false
  );

drop policy if exists voice_postcards_delete_own_sender on public.voice_postcards;
create policy voice_postcards_delete_own_sender
  on public.voice_postcards for delete to authenticated
  using (
    auth.uid() is not null
    and family_id = public.my_family_id()
    and sender_user_id = auth.uid()
  );

-- 5-2) family_invites RLS (자녀 본인 가족 격리 · 타 가족 접근 0% · 어르신 직접 조회/발급 차단)
drop policy if exists family_invites_select_own_family_child on public.family_invites;
create policy family_invites_select_own_family_child
  on public.family_invites for select to authenticated
  using (
    auth.uid() is not null
    and family_id = public.my_family_id()
    and public.my_role() = 'child'
  );

drop policy if exists family_invites_insert_own_family_child on public.family_invites;
create policy family_invites_insert_own_family_child
  on public.family_invites for insert to authenticated
  with check (
    auth.uid() is not null
    and family_id = public.my_family_id()
    and public.my_role() = 'child'
    and created_by_user_id = auth.uid()
    and used_at is null
    and used_by_user_id is null
    and failed_attempts = 0
    and locked_until is null
  );
