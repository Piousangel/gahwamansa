-- 0071 되돌리기(수동). register_push_token을 0062 정의로 복원한다(첫 답 보충 블록 제거). 원칙은 앞으로 고치기(dev-server-notes §18).
-- 이미 큐에 넣어 둔 parent_first_answer 행·지운 first_answer_notices 행은 되돌리지 않는다(정상 흐름의 행과 같아 무해).
-- 권한은 0032와 같게 다시 명시한다.

create or replace function public.register_push_token(p_token text, p_platform text default 'android') returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'auth_required'; end if;
  if p_token is null or char_length(p_token) not between 20 and 4096 or p_token !~ '^[A-Za-z0-9_:-]+$' then
    return jsonb_build_object('ok', false, 'reason', 'invalid_token');
  end if;
  if p_platform is null or p_platform not in ('android', 'ios') then
    return jsonb_build_object('ok', false, 'reason', 'invalid_platform');
  end if;
  -- 내 프로필 행을 먼저 잠근다(#264 리뷰 M1): set_push_enabled의 update와 줄을 세운다. 잠그지 않으면
  --   R1 등록이 커밋 전일 때 철회가 끝나면 철회의 delete가 새 행을 못 보고, R2 철회가 커밋 전일 때 등록이 '켬'을 읽어 저장 → 철회한 계정에 행이 남는다.
  --   잠금 순서는 철회·삭제와 같다(profiles → device_tokens, QA-1 2차 M1 리드 결정). 아래에서 지울 수 있는 같은 토큰의 이전 계정 프로필도
  --   함께 user_id 순서로 잠근다. 연결 전(프로필 없음)이면 잠글 행이 없다.
  perform 1 from public.profiles
   where user_id = v_uid or user_id in (select dt.user_id from public.device_tokens dt where dt.token = p_token)
   order by user_id, id for update;
  -- 이 기기(토큰)의 이전 계정 행은 연결·동의 여부와 상관없이 먼저 지운다(0036 M2, 리뷰 L4: 해제 못 한 이전 계정 알림 차단)
  delete from public.device_tokens where token = p_token and user_id <> v_uid;
  if public.my_profile_id() is null then
    return jsonb_build_object('ok', false, 'reason', 'no_profile');
  end if;
  -- 0062: 받기 동의 전이면 저장하지 않는다(발송 조건 push_reachable과 같은 기준). 남아 있던 같은 토큰 행도 지운다
  if not exists (select 1 from public.profiles
                  where user_id = v_uid and push_enabled and push_consented_at is not null) then
    delete from public.device_tokens where token = p_token;
    return jsonb_build_object('ok', true, 'stored', false);
  end if;
  insert into public.device_tokens (user_id, token, platform, updated_at)
  values (v_uid, p_token, p_platform, now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = excluded.updated_at;
  perform pg_advisory_xact_lock(hashtext('push_tokens:' || v_uid::text));
  delete from public.device_tokens
   where user_id = v_uid
     and token not in (select token from public.device_tokens where user_id = v_uid order by updated_at desc, token limit 5);
  return jsonb_build_object('ok', true, 'stored', true);
end $$;

revoke execute on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;
