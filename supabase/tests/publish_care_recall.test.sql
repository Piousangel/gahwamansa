-- 0070 테스트 (pgTAP): admin_publish_content가 챙겨 드릴 거리(care_a·care_b)·② 보기(recall_options 3칸)를 사진·③ 질문과 한 번에 게시. 실행: npx supabase test db
-- 보호하는 것(대기열 91, #317 QA-1 L1): 한 날의 사진·질문·문장·보기가 같이 들어간다, 하나라도 잘못되면 아무것도 들어가지 않는다(반쪽 게시 0),
--             잘못된 care(금지어·18자)·② 보기(2개·중복·금지어·③과 겹침)·pending:// 사진은 거부, 같은 묶음 재실행은 멱등(쓰기·감사 없음),
--             다른 값으로 재실행은 day_exists, 앱은 못 부르고 검사 함수도 못 부른다.
begin;
select plan(25);
select set_config('bumo.allow_content_delete', 'on', true);
delete from public.answers; delete from public.content_photos; delete from public.content_questions;
insert into public.content_photos (day_index, image_url, caption, keyword) values (1, 'https://x/1.jpg', 'c1', '나무');
insert into public.content_questions (day_index, option_a, option_b, prompt) values (1, '봄', '가을', 'p1');

create function pg_temp.day(p_day int) returns jsonb language sql as $$
  select jsonb_build_object('day_index', p_day, 'image_url', 'https://ref.supabase.co/storage/v1/object/public/content-photos/v2/day-' || lpad(p_day::text, 2, '0') || '.jpg',
                            'caption', '화롯가 저녁', 'keyword', '화로', 'recall_questions', jsonb_build_array('화롯가에 둘러앉아 보신 적 있으세요?', '둘째'),
                            'prompt', '겨울 간식은요?', 'option_a', '군밤', 'option_b', '군고구마', 'starter_a', '군밤 이야기', 'starter_b', null,
                            'care_a', '군밤 한 봉지 사 가기', 'care_b', ' 군고구마 같이 구워 먹기 ', 'recall_options', jsonb_build_array('아랫목', '함박눈', '문풍지'))
$$;
create function pg_temp.pub(p jsonb) returns jsonb language sql as $$ select public.admin_publish_content(p, '추가', 'ops') $$;
create function pg_temp.counts() returns text language sql as $$
  select (select count(*) from public.content_photos) || '/' || (select count(*) from public.content_questions) || '/'
      || (select count(*) from public.content_recall_options) || '/' || (select count(*) from public.admin_audit where action = 'content_publish') $$;
grant execute on function pg_temp.day(int), pg_temp.pub(jsonb), pg_temp.counts() to service_role;

-- ---- 거부: 하나라도 잘못되면 아무것도 들어가지 않는다 ----
create temp table before_counts as select pg_temp.counts() c;
grant select on before_counts to service_role;
set local role service_role;
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2) - 'care_a')) ->> 'field', 'care_a', 'care_a 없으면 거부');
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2) || '{"care_b": null}')) ->> 'field', 'care_b', 'care_b null이면 거부');
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2) || '{"care_a": "  "}')) ->> 'field', 'care_a', '빈 care 거부');
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2) || '{"care_a": "몸 에 좋은 군밤 사 가기"}')) ->> 'field', 'care_a', '금지어 care(띄어 써서 피하기) 거부');
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2) || jsonb_build_object('care_b', repeat('가', 18)))) ->> 'field', 'care_b', '18자 care 거부');
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2) - 'recall_options')) ->> 'field', 'recall_options', '② 보기 없으면 거부');
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2) || '{"recall_options": ["아랫목", "함박눈"]}')) ->> 'field', 'recall_options', '② 보기 2개 거부');
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2) || '{"recall_options": ["아랫목", "아랫목", "문풍지"]}')) ->> 'field', 'recall_options', '② 보기 중복 거부');
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2) || '{"recall_options": ["아랫목", "고향", "문풍지"]}')) ->> 'field', 'recall_options', '② 보기 금지어 거부');
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2) || '{"recall_options": ["아랫목", "함박 눈", "문풍지"]}')) ->> 'field', 'recall_options', '② 보기 한글 2~4자 한 낱말만');
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2) || '{"recall_options": ["아랫목", "군밤", "문풍지"]}')) ->> 'field', 'recall_overlap', '② 보기가 그날 ③ 보기와 겹치면 거부');
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2) || '{"recall_options": ["아랫목", "화로", "문풍지"]}')) ->> 'field', 'recall_overlap', '② 보기가 사진 낱말과 겹치면 거부');
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2) || '{"image_url": "pending://day-2"}')) ->> 'reason', 'invalid_item', 'pending:// 사진 거부(0044 검사 유지)');
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2), pg_temp.day(3) || '{"care_b": "치매 예방 산책"}')) ->> 'day_index', '3',
          '묶음 중 한 날만 잘못돼도 거부(그 날 번호를 알려 준다)');
reset role;
select is(pg_temp.counts(), (select c from before_counts), '거부된 호출 뒤 사진·질문·② 보기·감사 행 어느 것도 늘지 않았다(반쪽 게시 0)');

-- ---- 같이 들어간다 ----
set local role service_role;
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2), pg_temp.day(3))), '{"ok": true, "days": [2, 3]}'::jsonb, '사진·질문·문장·보기를 한 번에 게시');
reset role;
select is((select array_agg(label order by slot) from public.content_recall_options where day_index = 3), array['아랫목', '함박눈', '문풍지'], '② 보기 3칸이 slot 1·2·3 순서로 들어간다');
select is((select care_a || '|' || care_b from public.content_questions where day_index = 2), '군밤 한 봉지 사 가기|군고구마 같이 구워 먹기', 'care_a·care_b가 들어간다(앞뒤 공백 정리)');
select is((select count(*)::int from public.content_photos p join public.content_questions q using (day_index)
            where day_index in (2, 3) and exists (select 1 from public.content_recall_options o where o.day_index = p.day_index)), 2, '두 날 모두 사진·질문·보기가 함께 있다');

-- ---- 재실행 ----
create temp table after_counts as select pg_temp.counts() c;
grant select on after_counts to service_role;
set local role service_role;
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(2), pg_temp.day(3))), '{"ok": true, "days": [2, 3], "already": true}'::jsonb, '같은 묶음 재실행은 성공(already)');
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(3) || '{"care_b": "군고구마 사 가기"}')) ->> 'reason', 'day_exists', '값이 다른 재실행은 day_exists(게시 뒤 수정 금지)');
select is(pg_temp.pub(jsonb_build_array(pg_temp.day(3), pg_temp.day(4))) - 'ok', '{"reason": "day_exists", "day_index": 3}'::jsonb, '일부만 이미 있는 묶음도 day_exists(있는 날 번호를 알린다)');
reset role;
select is(pg_temp.counts(), (select c from after_counts), '재실행은 아무것도 쓰지 않는다(감사 행도 없음)');

-- ---- 권한 ----
select ok(not (has_function_privilege('authenticated', 'public.recall_label_ok(text)', 'execute') or has_function_privilege('anon', 'public.recall_label_ok(text)', 'execute')
               or has_function_privilege('authenticated', 'public.admin_publish_content(jsonb,text,text)', 'execute')),
          '앱 역할은 게시 함수·② 보기 검사 함수를 못 부른다');
select ok(has_function_privilege('service_role', 'public.recall_label_ok(text)', 'execute'), '서비스 역할은 recall_label_ok를 부른다(publish-content.mjs가 0070 적용 여부 확인에 씀)');

select * from finish();
rollback;
