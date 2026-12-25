-- 원격(staging·production) 반영 전·후 확인 SQL(읽기 전용, 로드맵 W3 SV-09 원격 몫). Studio SQL Editor에서 통째로 붙여 실행.
-- 결과는 표 하나(check, ok, detail). ok=false 줄만 보면 된다. 비밀값은 이름·존재 여부만 보고 값은 읽지 않는다(복호화 뷰 사용 안 함 —
-- `npx supabase db query --remote --read-only`의 읽기 전용 역할로도 전부 나온다).
-- 주의: 읽기 전용 역할이 RLS를 우회하지 못하면 콘텐츠·푸시 문구·응원 문장·재고 줄은 0으로 보인다(앱 RLS 때문 — 값이 없는 것이 아님).
--       그 줄이 false면 Studio SQL Editor(postgres)에서 다시 본다. cron 줄은 이 역할에서 보이지 않으면 판정 보류(빈칸)로 나온다.
-- 반영 순서·명령: docs/team/dev-server-notes.md §18.
with checks(check_name, ok, detail) as (
  -- 1. 마이그레이션 적용 범위
  select '마이그레이션 최신 번호', max(version) >= '20261116000074', max(version)
    from supabase_migrations.schema_migrations
  union all
  -- 2. 확장
  select '확장 pg_cron', exists (select 1 from pg_extension where extname = 'pg_cron'), null
  union all
  select '확장 pg_net(extensions 스키마)', exists (select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace
                                                   where e.extname = 'pg_net' and n.nspname = 'extensions'), null
  union all
  -- 3. Vault 비밀값(이름만)
  select 'Vault project_url', exists (select 1 from vault.secrets where name = 'project_url'),
         '없으면 cron이 함수를 안 부르고 사진 주소 호스트 검사가 생략됨'
  union all
  select 'Vault push_cron_secret', exists (select 1 from vault.secrets where name = 'push_cron_secret'), '함수 secrets PUSH_CRON_SECRET과 같은 값'
  union all
  -- 4. cron 잡 5개
  -- cron.job은 RLS로 "자기 잡"만 보인다 → 읽기 전용 역할이면 0줄(판정 보류, 대시보드 Integrations > Cron에서 확인)
  select 'cron 잡(purge·push-daily·push-events·kakao-unlink·family-media-cleanup)',
         case when (select count(*) from cron.job) = 0 then null
              else (select count(*) from cron.job where jobname in ('purge-expired-data', 'push-daily', 'push-events', 'kakao-unlink', 'family-media-cleanup')) = 5 end,
         coalesce((select string_agg(jobname || ' ' || schedule, ', ' order by jobname) from cron.job), '이 역할로는 보이지 않음 — 대시보드에서 확인')
  union all
  select '파기 배치 최근 성공(하루 이내)',
         exists (select 1 from cron.job_run_details d join cron.job j on j.jobid = d.jobid
                  where j.jobname = 'purge-expired-data' and d.status = 'succeeded' and d.start_time > now() - interval '26 hours'),
         '반영 첫날은 false일 수 있음(00:10 KST 이후 다시 확인)'
  union all
  -- 5. 권한: anon 실행 가능 definer 0개, 앱 실행 가능 definer 수
  select 'anon 실행 가능 definer 0개',
         (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')) = 0, null
  union all
  select '앱 실행 가능 definer 46개(허용 목록과 같은 수, 0073 기준 — family_letters·parent_voice_replies·can_read_family_media·mark_family_letters_read)',
         (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute')) = 46,
         (select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute'))
  union all
  select '앱 역할 TRUNCATE 0개(public 전 표)',
         (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege('authenticated', c.oid, 'truncate')) = 0, null
  union all
  select 'answers 직접 쓰기 불가(앱·anon, 0072)',
         not exists (select 1 from unnest(array['authenticated', 'anon']) r(role),
                                   unnest(array['insert', 'update', 'delete', 'truncate']) pr(priv)
                      where has_table_privilege(r.role, 'public.answers', pr.priv))
           and not exists (select 1 from pg_policies
                            where schemaname = 'public' and tablename = 'answers' and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')),
         'false면 save_answer(넘김 거부·31일 파기) 불변식을 표 직접 쓰기로 우회할 수 있음'
  union all
  select 'family_letters·parent_voice_replies 직접 쓰기 불가(앱·anon, 0073)',
         not exists (select 1 from unnest(array['authenticated', 'anon']) r(role),
                                   unnest(array['public.family_letters', 'public.parent_voice_replies']) tbl(name),
                                   unnest(array['insert', 'update', 'delete', 'truncate']) pr(priv)
                      where has_table_privilege(r.role, tbl.name, pr.priv))
           and not exists (select 1 from pg_policies
                            where schemaname = 'public' and tablename in ('family_letters', 'parent_voice_replies')
                              and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')),
         'false면 0073 편지·음성 답장의 일일 한도·동의·31일 파기 불변식을 표 직접 쓰기로 우회할 수 있음'
  union all
  select 'family-media 비공개 버킷(512KB·m4a/jpg, 0073)',
         exists (select 1 from storage.buckets
                  where id = 'family-media' and not public and file_size_limit = 524288
                    and allowed_mime_types @> array['audio/mp4', 'image/jpeg']
                    and array_length(allowed_mime_types, 1) = 2),
         'false면 가족 사진·음성 버킷이 공개되거나 용량·MIME 제한이 풀림'
  union all
  select 'family_media_delete_queue 정리 RPC는 service_role 전용·직접 쓰기 불가(0073)',
         has_function_privilege('service_role', 'public.family_media_delete_claim(int)', 'execute')
           and has_function_privilege('service_role', 'public.family_media_delete_record(bigint,boolean,text)', 'execute')
           and not has_function_privilege('authenticated', 'public.family_media_delete_claim(int)', 'execute')
           and not has_function_privilege('authenticated', 'public.family_media_delete_record(bigint,boolean,text)', 'execute')
           and not has_function_privilege('anon', 'public.family_media_delete_claim(int)', 'execute')
           and not has_function_privilege('anon', 'public.family_media_delete_record(bigint,boolean,text)', 'execute')
           and not exists (select 1 from unnest(array['authenticated', 'anon', 'service_role']) r(role),
                                     unnest(array['insert', 'update', 'delete', 'truncate']) pr(priv)
                            where has_table_privilege(r.role, 'public.family_media_delete_queue', pr.priv)),
         'false면 스토리지 정리 큐를 앱이 호출하거나 서비스 역할이 감사/RPC 없이 직접 수정할 수 있음'
  union all
  select 'family_media_cleanup_kick은 service_role 전용·push_kick 직접 실행 불가(0074)',
         has_function_privilege('service_role', 'public.family_media_cleanup_kick(timestamptz)', 'execute')
           and not has_function_privilege('authenticated', 'public.family_media_cleanup_kick(timestamptz)', 'execute')
           and not has_function_privilege('anon', 'public.family_media_cleanup_kick(timestamptz)', 'execute')
           and not has_function_privilege('authenticated', 'public.push_kick(text)', 'execute')
           and not has_function_privilege('anon', 'public.push_kick(text)', 'execute')
           and not has_function_privilege('service_role', 'public.push_kick(text)', 'execute'),
         'false면 스토리지 정리 cron kick 권한이 앱에 열리거나 공용 push_kick이 직접 실행 가능함'
  union all
  select 'content_questions care 열 직접 읽기 불가(앱·anon, 0065)',
         not exists (select 1 from unnest(array['authenticated', 'anon']) r(role),
                                   unnest(array['care_a', 'care_b']) col(name)
                      where has_column_privilege(r.role, 'public.content_questions', col.name, 'select')),
         'false면 care_lines_visible(스위치·v6 게이트)을 표 직접 읽기로 우회할 수 있음'
  union all
  select '감사 표: 서비스 역할 수정·삭제 불가',
         not (has_table_privilege('service_role', 'public.admin_audit', 'update') or has_table_privilege('service_role', 'public.admin_audit', 'delete')), null
  union all
  -- 6. 계정 삭제가 인증 계정까지 지울 수 있는지(0017·0026·0039 함수 소유자)
  select '삭제 함수 소유자의 auth.users 삭제 권한',
         (select bool_and(has_table_privilege(pg_get_userbyid(p.proowner), 'auth.users', 'delete')) from pg_proc p
           where p.oid in ('public.delete_my_account()'::regprocedure, 'public.account_delete_core(uuid)'::regprocedure,
                           'public.discard_anonymous_session()'::regprocedure)), null
  union all
  -- 7. 발송 문구(법률 리뷰 뒤 load-push-copy로 적재). 없으면 알림은 보내지 않는다(의도)
  -- 필수 4종만 센다. 0052 첫 답(parent_first_answer)은 선택 종류라 적재되면 5행이 정상(detail 에 보임)
  select '푸시 문구 필수 4종 적재',
         (select count(*) from public.push_copy where kind in ('daily', 'cheer_arrived', 'parent_connected', 'parent_reconnected')) = 4,
         (select coalesce(string_agg(kind, ', ' order by kind), '없음 — 발송 안 함') from public.push_copy)
  union all
  select '응원 문장 4개 적재', (select count(*) from public.cheer_texts) = 4, null
  union all
  -- 8. 콘텐츠
  select '활성 콘텐츠 7일 이상', (select active_days from public.content_runway) >= 7,
         (select active_days || '일, 남은 새 날 ' || remaining_new_days from public.content_runway)
  union all
  -- 복호화 뷰(vault.decrypted_secrets)는 읽지 않는다(읽기 전용 역할로도 실행되게). 호스트가 하나뿐인지·https인지·프로젝트 주소와 같은지는 detail로 눈으로 확인
  select '사진 주소: 모두 https·자리표시 없음·호스트 1개',
         not exists (select 1 from public.content_photos where retired_at is null and (image_url like 'pending://%' or image_url not like 'https://%'))
           and (select count(distinct substring(image_url from '^https?://([^/]+)/')) from public.content_photos where retired_at is null) <= 1,
         (select string_agg(distinct substring(image_url from '^https?://([^/]+)/'), ', ') from public.content_photos where retired_at is null)
           || ' ← <ref>.supabase.co 인지 확인'
  union all
  -- 9. 운영 상태
  -- 0057 연결 전·옛 익명 계정 정리. 읽기 전용 역할로도 돌도록 함수(stale_anonymous_users 등, 실행 권한 회수됨)를 부르지 않고 표만 읽는다(리뷰 #157-2 M1).
  -- 대상 식은 anon_last_activity()·stale_anon_days()(90)와 같아야 한다 — 바꿀 때 함께.
  -- (L4) 정리는 GoTrue 내부 열에 기대므로, 열이 바뀌면 단계 전체가 실패(-1, warning만)해 조용히 멈춘다 → 열이 있는지와 권한을 본다.
  select '익명 계정 정리 준비(0057): auth 열·권한',
         has_table_privilege('postgres', 'auth.sessions', 'select') and has_table_privilege('postgres', 'auth.refresh_tokens', 'select')
           and has_table_privilege('postgres', 'auth.users', 'delete')
           and (select count(*) from information_schema.columns
                 where (table_schema, table_name, column_name) in (('auth', 'users', 'is_anonymous'), ('auth', 'users', 'last_sign_in_at'), ('auth', 'users', 'updated_at'),
                                                                   ('auth', 'sessions', 'user_id'), ('auth', 'sessions', 'updated_at'), ('auth', 'sessions', 'refreshed_at'),
                                                                   ('auth', 'refresh_tokens', 'user_id'), ('auth', 'refresh_tokens', 'updated_at'))) = 8,
         '정리 대상(90일 넘은 프로필 없는 익명) ' || (select count(*) from auth.users u
             where u.is_anonymous
               and not exists (select 1 from public.profiles p where p.user_id = u.id)
               and greatest(u.created_at, u.last_sign_in_at, u.updated_at,
                            (select max(greatest(s.created_at, s.updated_at, s.refreshed_at::timestamp at time zone 'UTC')) from auth.sessions s where s.user_id = u.id),
                            (select max(greatest(r.created_at, r.updated_at)) from auth.refresh_tokens r where r.user_id = u.id::text))
                   < now() - interval '90 days')::text
           || '명, 정리 실패 기록 ' || (select count(*) from public.stale_purge_failures)::text || '명(0이 아니면 §14-4). false면 Supabase Auth 업그레이드로 열이 바뀐 것 — 서버 줄에 알림'
  union all
  -- (L4) 대상이 있는데 최근 2일 정리 기록(account_purged)이 없으면 정리가 멈춘 것(단계 전체 실패 -1은 로그 warning뿐이라 여기서 잡는다)
  select '익명 계정 정리 진행(0057): 대상이 있으면 최근 2일 안에 정리 기록',
         (select count(*) from auth.users u
             where u.is_anonymous
               and not exists (select 1 from public.profiles p where p.user_id = u.id)
               and greatest(u.created_at, u.last_sign_in_at, u.updated_at,
                            (select max(greatest(s.created_at, s.updated_at, s.refreshed_at::timestamp at time zone 'UTC')) from auth.sessions s where s.user_id = u.id),
                            (select max(greatest(r.created_at, r.updated_at)) from auth.refresh_tokens r where r.user_id = u.id::text))
                   < now() - interval '90 days') = 0
           or exists (select 1 from public.events where name = 'account_purged' and ts > now() - interval '2 days'),
         '반영 첫날은 false일 수 있음(00:10 KST 배치 뒤 다시). 계속 false면 Postgres 로그 purge_stale_anonymous_failed 확인'
  union all
  select '카카오 해제 포기 0건', (select count(*) from public.kakao_unlink_queue where gave_up_at is not null) = 0, null
  union all
  -- 첫 답 알림(0052): 선점(claimed) 뒤 Edge 결과 기록(push_record)이 1시간 넘게 없으면 실제 도달 여부를 모른다(평생 1회라 다시 안 감).
  -- first_answer_notices는 RLS(정책 없음) → RLS를 우회하지 못하는 역할이면 판정 보류(null), 0051 스위치 줄과 같은 방식
  select '첫 답 알림 결과 미기록(claimed 1시간 넘음) 0건(0052)',
         case when (select rolbypassrls or rolsuper from pg_roles where rolname = current_user)
              then not exists (select 1 from public.first_answer_notices where status = 'claimed' and created_at < now() - interval '1 hour') end,
         case when not (select rolbypassrls or rolsuper from pg_roles where rolname = current_user)
              then '이 역할(' || current_user || ')은 RLS를 우회하지 못해 판정 불가 — SQL Editor(postgres)에서 다시 실행'
              else (select count(*)::text from public.first_answer_notices where status = 'claimed' and created_at < now() - interval '1 hour')
                   || '건 — 있으면 push_runs(parent_first_answer)·Edge push-events 로그 확인(dev-server-notes §14-2)' end
  union all
  select '심사 가족 번호 꺼짐(심사 기간이 아니면)', not exists (select 1 from public.invite_codes where reusable and disabled_at is null),
         '심사 제출 중에는 false가 정상'
  union all
  -- 10. 키 관리(보안 회의 E4, 0047)
  select 'profiles.display_name 제거(0047)', not exists (select 1 from information_schema.columns
                                                         where table_schema = 'public' and table_name = 'profiles' and column_name = 'display_name'), null
  union all
  select '앱·anon은 vault 스키마 못 씀', not has_schema_privilege('authenticated', 'vault', 'usage') and not has_schema_privilege('anon', 'vault', 'usage'), null
  union all
  select 'pg_net을 쓰는 public 함수는 kick 두 개뿐',
         not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                      where n.nspname = 'public' and p.prokind = 'f' and p.proname not in ('push_kick', 'push_daily_kick') and pg_get_functiondef(p.oid) like '%net.http_%'), null
  union all
  select '참고: 앱 역할의 pg_net 권한(플랫폼 기본값, 감시만)',
         null,
         'http_post 실행 ' || has_function_privilege('authenticated', 'net.http_post(text,jsonb,jsonb,jsonb,integer)', 'execute')::text
           || ' / 요청 큐 insert ' || has_table_privilege('authenticated', 'net.http_request_queue', 'insert')::text
           || ' — net 스키마는 앱 API에 노출되지 않음(Settings > API > Exposed schemas에 net이 없어야 함)'
  union all
  select '참고: pg_graphql(앱 API 두 번째 경로)', null,
         case when exists (select 1 from pg_extension where extname = 'pg_graphql')
              then '설치됨 — anon 사용 ' || has_schema_privilege('anon', 'graphql_public', 'usage')::text
                   || '. 표 권한·RLS가 REST와 같게 적용되지만, 쓰지 않으면 대시보드 Extensions에서 끄는 것을 검토'
              else '설치 안 됨' end
  union all
  select '약관·방침 게시 버전 있음(0048)',
         exists (select 1 from public.terms_versions where kind = 'terms') and exists (select 1 from public.terms_versions where kind = 'privacy'),
         '없으면 앱의 약관 동의가 unknown_version으로 거부됨 — admin_publish_terms_version으로 게시'
  union all
  select 'public 뷰 쓰기 권한 없음(서비스 역할·앱·anon, 0049 M1)',
         not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace,
                            unnest(array['service_role', 'authenticated', 'anon']) r(role), unnest(array['insert', 'update', 'delete', 'truncate']) pr(priv)
                      where n.nspname = 'public' and c.relkind in ('v', 'm') and has_table_privilege(r.role, c.oid, pr.priv)),
         'false면 kakao_unlink_gave_up 등으로 감사 없이 큐를 고치거나 지울 수 있음'
  union all
  -- server_flags는 RLS(정책 없음)라 RLS를 우회하지 못하는 역할로는 행이 안 보여 '꺼짐'으로 잘못(위험한 쪽으로) 나온다 → 그런 역할이면 판정 보류(null)(PR #37 L2)
  select '개발 스위치 꺼짐(dev_reset_enabled, 0051) — production은 반드시 true',
         case when (select rolbypassrls or rolsuper from pg_roles where rolname = current_user)
              then not coalesce((select enabled from public.server_flags where name = 'dev_reset_enabled'), false) end,
         case when not (select rolbypassrls or rolsuper from pg_roles where rolname = current_user)
              then '이 역할(' || current_user || ')은 RLS를 우회하지 못해 판정 불가 — SQL Editor(postgres)에서 다시 실행'
              when coalesce((select enabled from public.server_flags where name = 'dev_reset_enabled'), false)
              then '켜짐 — staging QA 중이면 정상(false 허용), production이면 바로 끄기: update server_flags set enabled = false where name = ''dev_reset_enabled'''
              else '꺼짐' end
  union all
  -- ⑤ 건넨 말 저장 스위치(0061): 법률 L-11 회신 전에는 꺼져 있어야 한다. 켜는 것은 L-11 결과 + 리드 결정 뒤(DECISIONS 11-25).
  select '⑤ 건넨 말 저장 스위치 꺼짐(pass_on_store_enabled, 0061) — L-11 회신·리드 결정 전에는 true',
         case when (select rolbypassrls or rolsuper from pg_roles where rolname = current_user)
              then not coalesce((select enabled from public.server_flags where name = 'pass_on_store_enabled'), false) end,
         case when not (select rolbypassrls or rolsuper from pg_roles where rolname = current_user)
              then '이 역할(' || current_user || ')은 RLS를 우회하지 못해 판정 불가 — SQL Editor(postgres)에서 다시 실행'
              when coalesce((select enabled from public.server_flags where name = 'pass_on_store_enabled'), false)
              then '켜짐 — L-11 승인·리드 결정이 있으면 정상(false 허용). 없으면 끄기: update server_flags set enabled = false where name = ''pass_on_store_enabled'''
              else '꺼짐' end
  union all
  -- 챙겨 드릴 거리 스위치(0065·0068): 출시 기본 꺼짐(행 없음 = 꺼짐). 켤 때는 오너 승인·콘텐츠 시드 확인 뒤.
  select '챙겨 드릴 거리 스위치 꺼짐(care_lines_enabled, 0065) — 출시 기본 true',
         case when (select rolbypassrls or rolsuper from pg_roles where rolname = current_user)
              then not coalesce((select enabled from public.server_flags where name = 'care_lines_enabled'), false) end,
         case when not (select rolbypassrls or rolsuper from pg_roles where rolname = current_user)
              then '이 역할(' || current_user || ')은 RLS를 우회하지 못해 판정 불가 — SQL Editor(postgres)에서 다시 실행'
              when coalesce((select enabled from public.server_flags where name = 'care_lines_enabled'), false)
              then '켜짐 — 의도적 활성화가 있으면 정상(false 허용). 아니면 끄기: update server_flags set enabled = false where name = ''care_lines_enabled'''
              else '꺼짐' end
  union all
  select '프로필 없는 계정 삭제 경로(0049 P20)',
         has_function_privilege('service_role', 'public.admin_delete_user(uuid,text,text)', 'execute')
           and not has_function_privilege('authenticated', 'public.admin_delete_user(uuid,text,text)', 'execute'), null
  union all
  select '자녀 화면 내부 함수 실행 권한 없음(앱·anon·서비스 역할, 0050)',
         not exists (select 1 from unnest(array['public.family_child_summary(uuid,uuid)', 'public.family_child_history(uuid,uuid)']) f(fn),
                            unnest(array['authenticated', 'anon', 'service_role']) r(role)
                      where has_function_privilege(r.role, f.fn, 'execute')),
         'false면 가족 id를 넘겨 다른 가족의 답을 읽을 수 있음(대시보드 grant 확인)'
  union all
  select '동의 게이트·목록 내부 함수 실행 권한 없음(앱·anon·서비스 역할, 0065·0068·0069)',
         not exists (select 1 from unnest(array['public.care_lines_visible(uuid)', 'public.parent_month_scope(uuid)', 'public.consent_versions()']) f(fn),
                            unnest(array['authenticated', 'anon', 'service_role']) r(role)
                      where has_function_privilege(r.role, f.fn, 'execute')),
         'false면 내부 전용 게이트 함수를 직접 호출할 수 있음(대시보드 grant 확인)'
  union all
  select '인증 감사 로그 최근 30일 쌓임(auth.audit_log_entries)',
         (select count(*) from auth.audit_log_entries where created_at > now() - interval '30 days') > 0,
         (select count(*)::text from auth.audit_log_entries where created_at > now() - interval '30 days') || '건(보관 기간은 빌드 2 F3)'
)
select check_name as "check", ok, detail from checks order by ok nulls last, check_name;
