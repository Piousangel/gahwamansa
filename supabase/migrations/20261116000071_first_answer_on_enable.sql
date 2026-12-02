-- 0071 알림을 켠 순간 첫 답 알림 보충(팀 결정 D8, three-day-scenario §9).
-- 의존: 0070(#319) 병합 뒤에 합친다(번호 순서). 이 파일은 0070의 내용에 의존하지 않는다. 0062의 register_push_token 위에 쌓인다.
-- 문제: 자녀가 알림을 켜기 전에 어르신이 첫 답을 하면 push_events_claim N4(0052)가 first_answer_notices를 skipped/not_reachable 또는
--   no_token으로 평생 1회 기록해 버려, 자녀는 첫 답 알림을 영영 못 받는다.
-- 변경: register_push_token이 {ok:true, stored:true}를 돌려주기 직전에, 호출자가 자녀·심사 가족 아님이고 자기 기록 행이
--   skipped/not_reachable 또는 no_token이며 자녀 연결 뒤 최근 3일 안에 같은 가족의 동의 중인 어르신 답이 있으면
--   그 기록 행을 지우고 notification_queue에 parent_first_answer 한 줄(payload {parent_id}만)을 넣는다. 이후는 기존 claim이 처리.
--   sent·failed·claimed·reason='backfill' 행은 그대로. 반환 계약({ok:true, stored:…})·앱·Edge Function 변경 없음.
-- 동시성(여기 한 곳): 맨 앞의 profiles 행 잠금(for update)이 같은 자녀의 동시 등록을 줄 세운다. 먼저 온 호출이 기록 행을 지우고 큐를 넣으면
--   뒤 호출은 지울 행이 없어 아무것도 안 한다. 같은 가족 형제 둘이 동시에 켜면(서로 다른 프로필 행이라 안 막힘) 큐가 2줄 들어갈 수 있으나,
--   claim의 distinct on(자녀당 1건)과 first_answer_notices on conflict do nothing 때문에 발송은 자녀당 1회라 무해하다(동시 2줄 방지 잠금은 두지 않음).
-- 3일 창: 기록 행도 '최근 3일 안에 남긴 것'(created_at)일 때만 되살린다. 오래전에 소진된 자녀가 나중에 켠다고 옛 일로 알림을 받지 않게 한다.
-- 큐 가드: 같은 어르신(근거가 된 동의 중인 어르신)의 미처리 큐가 있을 때만 삽입을 생략한다(철회한 다른 어르신의 큐 때문에 보충이 사라지지 않게).
-- 개인정보: 큐 payload·로그에 답 글자·시각 없음. 새 로그 없음.
-- 권한: create or replace지만 아래에 명시적으로 다시 건다(0032와 같음: public·anon 불가, authenticated 가능). 새 함수 없음.
-- 되돌리기: supabase/down/20261116000071_first_answer_on_enable.down.sql

create or replace function public.register_push_token(p_token text, p_platform text default 'android') returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_child public.profiles%rowtype;
  v_parent uuid;
  v_has_q boolean;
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
  -- 0071: 알림을 켜기 전에 어르신이 먼저 답해 첫 답 알림이 'not_reachable'·'no_token'으로 소진됐다면, 켠 지금 한 번 되살린다.
  --   (동시성은 파일 머리 주석 한 곳에 설명) 앱을 켤 때마다 불리므로 맨 앞에서 이 자녀의 최근 3일 안 소진 행이 있는지로 먼저 거른다.
  if exists (select 1 from public.first_answer_notices n join public.profiles c on c.id = n.child_id
              where c.user_id = v_uid and c.role = 'child'
                and (n.status = 'no_token' or (n.status = 'skipped' and n.reason = 'not_reachable'))
                and n.created_at >= now() - interval '3 days') then
    select * into v_child from public.profiles where user_id = v_uid and role = 'child';
    if not exists (select 1 from public.families f where f.id = v_child.family_id and f.is_review) then
      select a.parent_id into v_parent
        from public.answers a
        join public.profiles par on par.id = a.parent_id and par.family_id = a.family_id and par.role = 'parent' and par.consented_at is not null
       where a.family_id = v_child.family_id
         and a.answered_at >= greatest(v_child.created_at, now() - interval '3 days')
       order by a.answered_at desc
       limit 1;
      if v_parent is not null then
        -- 같은 어르신(지금 근거가 된 동의 중인 어르신)의 미처리 큐가 이미 있으면 기록 행만 지운다(claim이 처리). 다른 어르신 id의 큐는 가드가 아니다.
        v_has_q := exists (select 1 from public.notification_queue q
                            where q.family_id = v_child.family_id and q.kind = 'parent_first_answer' and q.sent_at is null
                              and q.payload ->> 'parent_id' = v_parent::text);
        delete from public.first_answer_notices n
         where n.child_id = v_child.id
           and (n.status = 'no_token' or (n.status = 'skipped' and n.reason = 'not_reachable'))
           and n.created_at >= now() - interval '3 days';
        if found and not v_has_q then
          insert into public.notification_queue (family_id, kind, payload)
          values (v_child.family_id, 'parent_first_answer', jsonb_build_object('parent_id', v_parent)); -- 답 글자·시각 없음(0052와 같음)
        end if;
      end if;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'stored', true);
end $$;

revoke execute on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;
