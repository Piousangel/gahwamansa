-- 0072 되돌리기(수동). 원칙은 앞으로 고치기(dev-server-notes §18) — 이 파일은 비상용이다. 파일 전체를 한 번에 실행한다(begin … commit, 한 트랜잭션).
-- 주의: anon은 0002에서 전 표 권한이 회수됐으므로 authenticated에만 되돌린다(0035.down.sql과 같은 방식).
-- 되돌린 뒤: authenticated의 answers 직접 INSERT(answers_insert, 0002)가 다시 열리므로 0061 넘김 불변식·31일 파기 우회가 다시 가능해진다.

begin;

grant insert, update, delete on public.answers to authenticated;

drop policy if exists answers_insert on public.answers;
create policy answers_insert on public.answers for insert to authenticated
  with check (
    public.my_role() = 'parent'
    and public.my_consented()
    and parent_id = public.my_profile_id()
    and family_id = public.my_family_id()
  );

commit;
