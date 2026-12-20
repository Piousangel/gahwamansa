-- 0072 answers 직접 쓰기 차단(2026-12-20 독립 3P staging 감사 2.4절 L-1).
-- 문제: authenticated가 public.answers 표 단위 INSERT 권한과 0002 answers_insert 정책을 갖고 있어,
--       위조된 PostgREST 표 직접 INSERT로 save_answer RPC의 서버 불변식을 우회할 수 있었다:
--       (1) 0061 "③ 넘긴 날(skipped)에는 답 없음"(법률 조건 4) 우회
--       (2) 미래 session_date('2099-01-01' 등) 삽입으로 31일 파기(purge_expired_data) 약속 우회
-- 해결: answers_insert 정책을 지우고 public·anon·authenticated의 answers INSERT·UPDATE·DELETE 권한을 회수한다.
-- 영향: 앱(app/src)은 .from('answers')를 쓰지 않고 save_answer(SECURITY DEFINER) RPC만 사용한다.
--       save_answer·record_session_step·withdraw_consent·dev_reset_today·purge_expired_data·admin_delete_answers는
--       모두 postgres 소유 SECURITY DEFINER 함수라 앱 역할의 표 DML 권한 회수에 영향받지 않는다.
--       answers_read(SELECT, 0012 본인 답만)는 유지한다. TRUNCATE·REFERENCES·TRIGGER는 0036에서 이미 회수됐다.
-- 되돌리기: supabase/down/20261116000072_revoke_answers_direct_dml.down.sql

drop policy if exists answers_insert on public.answers;
revoke insert, update, delete on public.answers from public, anon, authenticated;
