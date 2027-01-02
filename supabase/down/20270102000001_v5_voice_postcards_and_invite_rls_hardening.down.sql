-- 되돌리기: 20270102000001_v5_voice_postcards_and_invite_rls_hardening.sql
drop trigger if exists trg_family_invite_lifecycle on public.family_invites;
drop function if exists public.guard_family_invite_lifecycle();
drop table if exists public.family_invite_attempts;
drop table if exists public.family_invites;
drop table if exists public.voice_postcards;
