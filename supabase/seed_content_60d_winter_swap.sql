-- 겨울 칸 대체 31R·32R·44R(초안 3.1, 리드 결정 12-02 '2월 넷째 주 교체'). seed_content_60d.sql 다음에 실행한다.
-- 원본: docs/team/content/2026-12-02-days-31-60-draft.md 3.1 표. 글자는 supabase/ops/content-60d-seed.test.mjs가 대조한다.
-- **번호는 61·62·63**: 커서(0024 content_next_day)는 '커서보다 큰 가장 작은 활성 day_index'로만 간다. day_index는 유일(0001)·수정 금지(0024)라
--   대체 칸을 31·32·44 자리에 끼울 수 없고 끝에만 붙는다(대기열 88, 임시 스택 확인 — PR 본문). 그때 끝 번호가 60이 아니면 번호를 다시 매긴다.
-- **원격에서 실행하지 않는다**(pending:// — seed_content_60d.sql 머리말과 같다). 교체는 사진 뒤 admin_publish_content(61~63) +
--   admin_retire_content(31·32·44)로 한다. 이 파일은 은퇴시키지 않는다(되돌릴 수 없음).
-- **라이터 확인(12-02)**: ① 둘째 질문 3줄(61은 #317 WR-1 코멘트로 고침).
-- 번호를 다시 매길 때(L3): 이 파일의 day_index·'pending://day-N'과 supabase/ops/content-60d-seed.test.mjs의 SWAP_DAY를 함께 바꾼다
--   (안 바꾸면 이미 있는 번호는 on conflict do nothing + WARNING으로 조용히 건너뛴다).
begin;
do $$ begin
  -- 원격 차단(#317 QA-1 M1, 0051 server_flag_seed_local 관례): Vault에 project_url이 있으면 staging·production. 전체 롤백.
  if exists (select 1 from vault.secrets where name = 'project_url') then
    raise exception 'seed_content_60d_winter_swap: 원격 DB에서 실행 금지 — 사진 뒤 scripts/photos/publish-content.mjs(admin_publish_content)로 게시';
  end if;
end $$;

create temp table seed_photos (day_index int, image_url text, caption text, keyword text, recall_questions text[]) on commit drop;
-- recall_questions = [① 첫 질문(초안 (가) 표), ① 둘째 질문(DV-2가 채움, 라이터 확인(12-02) — #317 WR-1 코멘트로 16줄 고침)]. 화면에는 첫 질문만 보인다(#249).
insert into seed_photos values
  (61, 'pending://day-61', '찐 감자 소쿠리', '소쿠리', array['찐 감자를 소쿠리에 담아 보신 적 있으세요?', '찐 감자는 어디서 드시고 싶으세요?']),  -- 31R(대체) · 계절=무관 · ①둘째 라이터 확인(12-02)
  (62, 'pending://day-62', '저수지 둑', '저수지', array['저수지 둑에 앉아 쉬어 보신 적 있으세요?', '둑에 앉으면 무엇을 바라보고 싶으세요?']),  -- 32R(대체) · 계절=무관 · ①둘째 라이터 확인(12-02)
  (63, 'pending://day-63', '처마 밑 등잔', '등잔', array['등잔불 아래 앉아 보신 적 있으세요?', '등잔불 아래선 무엇을 하고 싶으세요?'])   -- 44R(대체) · 계절=무관 · ①둘째 라이터 확인(12-02)
;

create temp table seed_questions (day_index int, option_a text, option_b text, prompt text, starter_a text, starter_b text, care_a text, care_b text) on commit drop;
-- care_a·care_b = '챙겨 드릴 거리'(0065 care_line_ok). 갈래·결은 주석에만(DB에 넣지 않음, 설계서 5절).
insert into seed_questions values
  (61, '찐 감자', '감자전', '감자는 어느 쪽으로 드시고 싶으세요?', '찐 감자는 무엇을 곁들이면 맛있는지 여쭤봐요', '감자전에 무엇을 넣으면 맛있는지 여쭤봐요', '찐 감자 한 소쿠리 챙겨 가기', '감자전 같이 부쳐 먹기'),  -- 31R(대체) · 먹을거리(담백 / 구수)
  (62, '강변 공원', '숲속 공원', '바람 쐬러 가신다면요?', '강변에서 쉬어 가고 싶은 곳이 있는지 여쭤봐요', '숲속에서 해 보고 싶은 일이 있는지 여쭤봐요', '강변 공원 같이 쉬다 오기', '숲속 공원 그늘에서 쉬기'),  -- 32R(대체) · 나들이(물가 / 산들)
  (63, '아침 밥상', '저녁 밥상', '같이 드시기 좋으신 때는요?', '아침에 드시고 싶은 음식이 무엇인지 여쭤봐요', '저녁에 같이 가고 싶은 밥집이 있는지 여쭤봐요', '아침 식사 같이 나가 먹기', '저녁 식사 같이 나가 먹기')   -- 44R(대체) · 때(아침 / 저녁)
;

create temp table seed_recall (day_index int, slot smallint, label text) on commit drop;
insert into seed_recall values
  (61, 1, '강판'), (61, 2, '껍질'), (61, 3, '간식'),  -- 31R(대체) 찐 감자 소쿠리
  (62, 1, '물오리'), (62, 2, '물결'), (62, 3, '수문'),  -- 32R(대체) 저수지 둑
  (63, 1, '심지'), (63, 2, '불빛'), (63, 3, '밤바람')   -- 44R(대체) 처마 밑 등잔
;

insert into public.content_photos (day_index, image_url, caption, keyword, recall_questions)
select * from seed_photos on conflict (day_index) do nothing;
insert into public.content_questions (day_index, option_a, option_b, prompt, starter_a, starter_b, care_a, care_b)
select * from seed_questions on conflict (day_index) do nothing;
-- ② 보기: 사진 행이 있는 날만(FK). 이미 있으면 건너뜀(게시 뒤 수정 금지 트리거).
insert into public.content_recall_options (day_index, slot, label)
select s.* from seed_recall s where exists (select 1 from public.content_photos p where p.day_index = s.day_index)
on conflict do nothing;

-- 변경 감지(30d와 같은 방식): 이미 있던 날의 문구가 이 파일과 다르면 알린다(적용 안 됨)
do $$
declare r record;
begin
  for r in select s.day_index from seed_photos s join public.content_photos c using (day_index)
            where (s.caption, s.keyword, s.recall_questions) is distinct from (c.caption, c.keyword, c.recall_questions) loop
    raise warning 'seed: content_photos day % 문구가 DB와 다릅니다(적용 안 됨). 새 day_index + retired_at으로 고치세요', r.day_index;
  end loop;
  for r in select s.day_index from seed_questions s join public.content_questions c using (day_index)
            where (s.option_a, s.option_b, s.prompt, s.care_a, s.care_b) is distinct from (c.option_a, c.option_b, c.prompt, c.care_a, c.care_b) loop
    raise warning 'seed: content_questions day % 문구가 DB와 다릅니다(적용 안 됨). 새 day_index + retired_at으로 고치세요', r.day_index;
  end loop;
  for r in select distinct s.day_index from seed_recall s join public.content_recall_options o using (day_index, slot) where o.label <> s.label loop
    raise warning 'seed: content_recall_options day % 보기가 DB와 다릅니다(적용 안 됨)', r.day_index;
  end loop;
end $$;

commit;
