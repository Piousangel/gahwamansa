-- 0070 게시 함수가 '챙겨 드릴 거리'(0065 care_a·care_b)와 ② 보기(0061 content_recall_options 3칸)를 같이 받는다(대기열 91, #317 QA-1 L1).
-- 문제: admin_publish_content(0040 → 0043 → 0044)는 원격에서 콘텐츠를 게시하는 유일한 길인데 사진·③ 질문·첫마디만 넣었다.
--       사진이 생긴 뒤 31~63일을 게시하면 챙겨 드릴 거리·② 보기 없이 나가고, 뒤에 채우려면 care는 UPDATE(허용 예외), ② 보기는
--       postgres로 SQL Editor 적재(seed_recall_options.sql 꼴)를 따로 해야 했다 — 그 사이에 그날을 연 어르신은 ② 없이 코스를 돈다.
-- (1) 같은 함수·같은 인자(p_days jsonb, p_reason, p_operator)로 날마다 care_a·care_b(문자열)·recall_options(문자열 3개, 순서 = slot 1·2·3)를
--     **필수로** 받는다. 사진·질문·문장·보기는 한 함수 호출 = 한 트랜잭션 안에서 들어간다(반쪽 게시 없음). 인자 모양이 같아 권한(service_role만,
--     0043 grant)·호출 쪽(publish-content.mjs, 이름으로 보냄)은 그대로. 별도 함수로 나누지 않은 까닭은 PR 본문 '결정'.
-- (2) 검사(하나라도 어기면 아무것도 넣지 않고 {ok:false, reason:'invalid_item', day_index, field}):
--       care_a·care_b: 문자열, btrim 뒤 care_line_ok(0065 — 1~17자·금지어, 공백 지운 값) 통과. 표의 CHECK(0065)는 그대로 두 번째 방어.
--       recall_options: 문자열 정확히 3개, 서로 다름, recall_label_ok(아래 — 한글 2~4자 + 적재 SQL과 같은 금지어),
--                       그날 ③ 두 보기(띄어 쓴 낱말 단위)·사진 낱말·사진 이름과 겹치지 않음(seed_recall_options.sql 사전 확인과 같은 규칙).
--     기존 검사(https·내 프로젝트 호스트 사진 주소 = pending:// 거부, 글자 수, 끝에만·빈칸 없이, 감사 행)는 0044 그대로.
-- (3) 다시 실행(재시도) 멱등: 묶음의 **모든 날이 이미 있고 모든 값이 같으면** {ok:true, days, already:true} — 아무것도 쓰지 않고 감사 행도 없다.
--     하나라도 다르거나 일부만 있으면 지금처럼 day_exists(게시 뒤 수정 금지 0024·0061 트리거와 같은 뜻).
-- (4) recall_label_ok: ② 보기 낱말 검사 한 곳. 금지어 정규식은 supabase/seed_recall_options.sql 사전 확인과 글자까지 같다
--     (supabase/ops/publish-batch.test.mjs가 대조). 표 CHECK로는 걸지 않는다 — 원격에 이미 적재된 1~30일 행 재검증 위험을 지지 않으려고(PR 결정).
-- 되돌리기: supabase/down/20261116000070_publish_care_recall.down.sql

create function public.recall_label_ok(p_label text) returns boolean
language sql immutable set search_path = ''
as $$ select p_label is not null and p_label ~ '^[가-힣]{2,4}$'
             and replace(p_label, '조약', '')
                 !~ '기억|모르|안나|건강|병원|아프|치매|약|교회|성당|부처|제사|차례|장례|국화|무덤|산소|피난|전쟁|결혼|환갑|고향|술|막걸리|소주|엄마|아빠|어머니|아버지|할머니|할아버지|남편|아내|형편|연속|최고|잘하' $$;
-- 검사 함수는 앱 역할이 부를 일이 없다(0065 care_line_ok와 같은 꼴, service_role은 남김)
revoke execute on function public.recall_label_ok(text) from public, anon, authenticated;

-- admin_publish_content(0044) + care_a·care_b·recall_options(필수) + 재실행 멱등
create or replace function public.admin_publish_content(p_days jsonb, p_reason text, p_operator text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_max int;
  v_days int[];
  v_bad int;
  v_existing int;
  v_field text;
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
    if jsonb_typeof(r) <> 'object'
       or coalesce(r ->> 'day_index', '') !~ '^[0-9]{1,6}$'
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
    -- 0070: 챙겨 드릴 거리·② 보기
    v_field := case
      when jsonb_typeof(r -> 'care_a') is distinct from 'string' or not public.care_line_ok(btrim(r ->> 'care_a')) then 'care_a'
      when jsonb_typeof(r -> 'care_b') is distinct from 'string' or not public.care_line_ok(btrim(r ->> 'care_b')) then 'care_b'
      when jsonb_typeof(r -> 'recall_options') is distinct from 'array' or jsonb_array_length(r -> 'recall_options') <> 3
           or exists (select 1 from jsonb_array_elements(r -> 'recall_options') o
                       where jsonb_typeof(o) <> 'string' or not public.recall_label_ok(o #>> '{}'))
           or (select count(distinct o) from jsonb_array_elements_text(r -> 'recall_options') o) <> 3 then 'recall_options'
      when exists (select 1 from jsonb_array_elements_text(r -> 'recall_options') o
                     cross join regexp_split_to_table(btrim(r ->> 'option_a') || ' ' || btrim(r ->> 'option_b'), '\s+') w
                    where w <> '' and (strpos(o, w) > 0 or strpos(w, o) > 0))
           or exists (select 1 from jsonb_array_elements_text(r -> 'recall_options') o
                       where strpos(o, btrim(r ->> 'keyword')) > 0 or strpos(btrim(r ->> 'caption'), o) > 0) then 'recall_overlap'
    end;
    if v_field is not null then
      return jsonb_build_object('ok', false, 'reason', 'invalid_item', 'day_index', r ->> 'day_index', 'field', v_field);
    end if;
  end loop;

  select array_agg((x ->> 'day_index')::int order by (x ->> 'day_index')::int) into v_days from jsonb_array_elements(p_days) x;
  select count(*) into v_existing from jsonb_array_elements(p_days) x
   where exists (select 1 from public.content_photos where day_index = (x ->> 'day_index')::int)
      or exists (select 1 from public.content_questions where day_index = (x ->> 'day_index')::int);
  if v_existing > 0 then
    -- 0070 재실행 멱등: 모든 날이 이미 있고 값이 모두 같으면 성공(쓰지 않음). 아니면 첫 어긋난 날로 day_exists.
    select (x ->> 'day_index')::int into v_bad from jsonb_array_elements(p_days) x
     where (exists (select 1 from public.content_photos where day_index = (x ->> 'day_index')::int)
            or exists (select 1 from public.content_questions where day_index = (x ->> 'day_index')::int))
       and not exists (
       select 1 from public.content_photos p join public.content_questions q on q.day_index = p.day_index
        where p.day_index = (x ->> 'day_index')::int
          and p.image_url = x ->> 'image_url' and p.caption = btrim(x ->> 'caption') and p.keyword = btrim(x ->> 'keyword')
          and p.recall_questions = coalesce(array(select btrim(t.q) from jsonb_array_elements_text(coalesce(x -> 'recall_questions', '[]'::jsonb)) with ordinality t(q, n) order by t.n), '{}')
          and q.option_a = btrim(x ->> 'option_a') and q.option_b = btrim(x ->> 'option_b')
          and q.prompt is not distinct from nullif(btrim(x ->> 'prompt'), '')
          and q.starter_a is not distinct from nullif(btrim(x ->> 'starter_a'), '')
          and q.starter_b is not distinct from nullif(btrim(x ->> 'starter_b'), '')
          and q.care_a is not distinct from btrim(x ->> 'care_a') and q.care_b is not distinct from btrim(x ->> 'care_b')
          and array(select o.label from public.content_recall_options o where o.day_index = p.day_index order by o.slot)
              = array(select t.o from jsonb_array_elements_text(x -> 'recall_options') with ordinality t(o, n) order by t.n))
     order by (x ->> 'day_index')::int
     limit 1;
    if v_bad is null and v_existing = jsonb_array_length(p_days) then
      return jsonb_build_object('ok', true, 'days', to_jsonb(v_days), 'already', true);
    end if;
    if v_bad is null then -- 있는 날은 모두 같고 없는 날이 섞임 → 있는 날 중 첫 번째를 알린다
      select (x ->> 'day_index')::int into v_bad from jsonb_array_elements(p_days) x
       where exists (select 1 from public.content_photos where day_index = (x ->> 'day_index')::int)
          or exists (select 1 from public.content_questions where day_index = (x ->> 'day_index')::int)
       order by 1 limit 1;
    end if;
    return jsonb_build_object('ok', false, 'reason', 'day_exists', 'day_index', v_bad);
  end if;

  select greatest(coalesce((select max(day_index) from public.content_photos), 0), coalesce((select max(day_index) from public.content_questions), 0)) into v_max;
  if v_days <> array(select generate_series(v_max + 1, v_max + cardinality(v_days))) then
    return jsonb_build_object('ok', false, 'reason', 'not_append', 'day_index', v_days[1], 'expected_from', v_max + 1);
  end if;

  insert into public.content_photos (day_index, image_url, caption, keyword, recall_questions)
  select (x ->> 'day_index')::int, x ->> 'image_url', btrim(x ->> 'caption'), btrim(x ->> 'keyword'),
         coalesce(array(select btrim(t.q) from jsonb_array_elements_text(coalesce(x -> 'recall_questions', '[]'::jsonb)) with ordinality t(q, n) order by t.n), '{}')
    from jsonb_array_elements(p_days) x;
  insert into public.content_questions (day_index, option_a, option_b, prompt, starter_a, starter_b, care_a, care_b)
  select (x ->> 'day_index')::int, btrim(x ->> 'option_a'), btrim(x ->> 'option_b'), nullif(btrim(x ->> 'prompt'), ''),
         nullif(btrim(x ->> 'starter_a'), ''), nullif(btrim(x ->> 'starter_b'), ''), btrim(x ->> 'care_a'), btrim(x ->> 'care_b')
    from jsonb_array_elements(p_days) x;
  insert into public.content_recall_options (day_index, slot, label)
  select (x ->> 'day_index')::int, t.n::smallint, t.o
    from jsonb_array_elements(p_days) x cross join jsonb_array_elements_text(x -> 'recall_options') with ordinality t(o, n);

  insert into public.admin_audit (operator, action, reason, detail)
  values (btrim(p_operator), 'content_publish', btrim(p_reason), jsonb_build_object('days', to_jsonb(v_days)));
  return jsonb_build_object('ok', true, 'days', to_jsonb(v_days));
end $$;
-- 권한은 create or replace가 유지한다(0043: service_role만). 아래는 명시(재확인).
revoke execute on function public.admin_publish_content(jsonb, text, text) from public, anon, authenticated;
grant execute on function public.admin_publish_content(jsonb, text, text) to service_role;
