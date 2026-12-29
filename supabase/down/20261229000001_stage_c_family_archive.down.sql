-- 되돌리기: 20261229000001_stage_c_family_archive.sql
drop policy if exists voice_qr_tokens_insert_own_family on public.voice_qr_tokens;
drop policy if exists voice_qr_tokens_select_own_family on public.voice_qr_tokens;
drop policy if exists presence_events_insert_own_family on public.presence_events;
drop policy if exists presence_events_select_own_family on public.presence_events;
drop policy if exists sunday_interviews_update_own_family on public.sunday_interviews;
drop policy if exists sunday_interviews_insert_own_family on public.sunday_interviews;
drop policy if exists sunday_interviews_select_own_family on public.sunday_interviews;
drop policy if exists family_archive_letters_update_own_family on public.family_archive_letters;
drop policy if exists family_archive_letters_insert_own_family on public.family_archive_letters;
drop policy if exists family_archive_letters_select_own_family on public.family_archive_letters;
drop policy if exists family_members_update_own_family on public.family_members;
drop policy if exists family_members_insert_own_family on public.family_members;
drop policy if exists family_members_select_own_family on public.family_members;

drop trigger if exists trg_voice_qr_permanent_retention on public.voice_qr_tokens;
drop function if exists public.guard_voice_qr_permanent_retention();
drop table if exists public.voice_qr_tokens;

drop table if exists public.presence_events;
drop table if exists public.sunday_interviews;
drop table if exists public.family_archive_letters;

drop trigger if exists trg_family_members_max_8 on public.family_members;
drop function if exists public.enforce_family_members_max_8();
drop table if exists public.family_members;
