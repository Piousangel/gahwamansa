-- 0070 되돌리기(수동). 원칙은 앞으로 고치기(dev-server-notes §18) — 이 파일은 비상용이다.
-- admin_publish_content를 0044 정의로 되돌리고 recall_label_ok를 지운다. 이미 게시된 care_a·care_b·② 보기 행은 그대로 둔다(게시 뒤 수정 금지).
-- 되돌린 뒤 publish-content.mjs는 care·② 보기를 보내도 무시된다(0044는 모르는 키를 읽지 않음) — 반쪽 게시가 다시 가능해지므로 스크립트도 함께 되돌린다.
-- admin_publish_content(0043) + https·호스트 확인(R-L1)
create or replace function public.admin_publish_content(p_days jsonb, p_reason text, p_operator text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_max int;
  v_days int[];
  v_bad int;
  r jsonb;
  -- R-L1: Vault project_url이 있으면 그 호스트의 사진 주소만(로컬처럼 없으면 https 형식만 검사)
  v_host text := substring((select decrypted_secret from vault.decrypted_secrets where name = 'project_url') from '^https?://([^/]+)');
begin
  perform public.admin_check_args(p_reason, p_operator);
  if p_days is null or jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) = 0 then
    return jsonb_build_object('ok', false, 'reason', 'invalid_item');
  end if;
  perform pg_advisory_xact_lock(hashtext('content_publish'));

  for r in select * from jsonb_array_elements(p_days) loop
    if coalesce(r ->> 'day_index', '') !~ '^[0-9]{1,6}$'
       or coalesce(r ->> 'image_url', '') !~ '^https://[A-Za-z0-9.:-]+/storage/v1/object/public/content-photos/[A-Za-z0-9/_.-]+\.jpe?g$'
       or (v_host is not null and substring(r ->> 'image_url' from '^https://([^/]+)/') is distinct from v_host)
       or coalesce(char_length(btrim(r ->> 'caption')), 0) not between 1 and 60
       or coalesce(char_length(btrim(r ->> 'keyword')), 0) not between 1 and 20
       or coalesce(char_length(btrim(r ->> 'option_a')), 0) not between 1 and 30
       or coalesce(char_length(btrim(r ->> 'option_b')), 0) not between 1 and 30
       or coalesce(char_length(r ->> 'prompt'), 0) > 80
       or coalesce(char_length(r ->> 'starter_a'), 0) > 60 or coalesce(char_length(r ->> 'starter_b'), 0) > 60
       or (r ? 'recall_questions' and (jsonb_typeof(r -> 'recall_questions') <> 'array' or jsonb_array_length(r -> 'recall_questions') > 5
           or exists (select 1 from jsonb_array_elements_text(r -> 'recall_questions') q where char_length(btrim(q)) not between 1 and 80))) then
      return jsonb_build_object('ok', false, 'reason', 'invalid_item', 'day_index', r ->> 'day_index');
    end if;
  end loop;

  select array_agg((x ->> 'day_index')::int order by (x ->> 'day_index')::int) into v_days from jsonb_array_elements(p_days) x;
  select (x ->> 'day_index')::int into v_bad from jsonb_array_elements(p_days) x
   where exists (select 1 from public.content_photos where day_index = (x ->> 'day_index')::int)
      or exists (select 1 from public.content_questions where day_index = (x ->> 'day_index')::int)
   limit 1;
  if v_bad is not null then return jsonb_build_object('ok', false, 'reason', 'day_exists', 'day_index', v_bad); end if;

  select greatest(coalesce((select max(day_index) from public.content_photos), 0), coalesce((select max(day_index) from public.content_questions), 0)) into v_max;
  if v_days <> array(select generate_series(v_max + 1, v_max + cardinality(v_days))) then
    return jsonb_build_object('ok', false, 'reason', 'not_append', 'day_index', v_days[1], 'expected_from', v_max + 1);
  end if;

  insert into public.content_photos (day_index, image_url, caption, keyword, recall_questions)
  select (x ->> 'day_index')::int, x ->> 'image_url', btrim(x ->> 'caption'), btrim(x ->> 'keyword'),
         coalesce(array(select btrim(q) from jsonb_array_elements_text(coalesce(x -> 'recall_questions', '[]'::jsonb)) q), '{}')
    from jsonb_array_elements(p_days) x;
  insert into public.content_questions (day_index, option_a, option_b, prompt, starter_a, starter_b)
  select (x ->> 'day_index')::int, btrim(x ->> 'option_a'), btrim(x ->> 'option_b'), nullif(btrim(x ->> 'prompt'), ''),
         nullif(btrim(x ->> 'starter_a'), ''), nullif(btrim(x ->> 'starter_b'), '')
    from jsonb_array_elements(p_days) x;

  insert into public.admin_audit (operator, action, reason, detail)
  values (btrim(p_operator), 'content_publish', btrim(p_reason), jsonb_build_object('days', to_jsonb(v_days)));
  return jsonb_build_object('ok', true, 'days', to_jsonb(v_days));
end $$;
revoke execute on function public.admin_publish_content(jsonb, text, text) from public, anon, authenticated;
grant execute on function public.admin_publish_content(jsonb, text, text) to service_role;
drop function if exists public.recall_label_ok(text);
