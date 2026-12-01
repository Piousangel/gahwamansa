# staging 반영 실행 절차서 · 2026-12-01 (오너 승인 O-8~O-11)

> **실행은 오너만**(DECISIONS 2026-11-17 운영 결정). 리드·팀은 원격에 접속하지 않는다. 이 문서는 오너 맥 터미널·Supabase 대시보드(staging 프로젝트)에서 위에서 아래로 그대로 따라 하는 순서다.
> 비밀값은 **이름만** 적었다. 값은 비밀번호 관리자에서 꺼내 프롬프트·대시보드 입력 칸에만 붙여 넣는다(명령줄·채팅·SQL Editor에 쓰지 않음).
> 각 단계의 ⛔ 줄이 나오면 **거기서 멈추고** 화면을 리드에게 보낸다. 작성: 가화 DV-2.

## 0. 순서표

| 순서 | 단계 | 하는 곳 | 예상 | 되돌리기 | 파괴적 |
|---|---|---|---|---|---|
| 1 | **O-8** 마이그레이션 0057~0069 반영 | 터미널 + SQL Editor | 20분 | down 파일 있음(`supabase/down/0057~0069`). 단 0062 토큰 일회 정리는 못 되살림 | ⚠ 0062: 받기 동의 없는 계정의 푸시 토큰 삭제(발송에 쓰인 적 없는 행) |
| 2 | **O-9** 콘텐츠 재시드 [1]~[6] + ② 보기 적재 | SQL Editor | 30분 | [4] 삭제는 못 되돌림(백업은 기록용) · ② 보기는 게시 뒤 수정 금지 | ⚠ [4] 8·9·13·14일 ③ 행과 그 답 삭제 |
| 3 | ⛔ **테스터 폰 v6 동의 빌드 설치 확인** | 테스터 기기(설정 화면 버전 줄) | 10분 | — | 아님 |
| 4 | **O-9** 테스터 v5 동의·답 초기화 | SQL Editor | 10분 | 못 되돌림(답·② 원문은 남기지 않음 — 개수 기록만, 2027-01-01 파기) | ⚠ v6 미만 동의 어르신의 동의 표시·버전·답 삭제 |
| 5 | **O-10** 푸시 staging 9단계 | 대시보드 + 터미널 + 실기기 2대 | 40분 + 다음 날 09:00 확인 | `PUSH_DRY_RUN=1` 다시 넣으면 바로 멈춤 | 아님(실발송은 테스터 기기만) |
| 6 | 앱 빌드 · **O-11** 4단계 스위치 | 리드 PR 머지 → 빌드 | 리드 일정 | 스위치 기본값을 되돌린 빌드 | 아님 |

순서를 바꾸지 않는다: O-9 [1]은 0061 표(② 보기)를 읽으므로 O-8 뒤, 테스터 초기화는 **v6 빌드 설치 확인 뒤**(v5 빌드면 다시 v5로 동의되어 답만 잃음), O-11 빌드는 0067(`four_steps_supported`)이 있는 서버에서만 4단계로 돈다.

---

## 1. O-8 · 마이그레이션 반영 (0057~0069)

**1-1. 반영 전 확인(SQL Editor, 읽기만)** — 결과를 메모해 둔다(⑤의 사후 값과 비교).
```sql
select (select max(version) from supabase_migrations.schema_migrations) as latest,                    -- 기대 20261116000056
       (select count(*) from public.device_tokens) as tokens_total,
       (select count(*) from public.device_tokens dt                                                  -- 0062 일회 정리로 지워질 수
         where not exists (select 1 from public.profiles p
                            where p.user_id = dt.user_id and p.push_enabled and p.push_consented_at is not null)) as tokens_to_delete,
       (select count(*) from public.profiles where consent_version is not null
           and consent_version not in ('v1','v2','v3','v4','v5','v6')) as consent_version_outside_list, -- 0069 notice와 같은 수, 0이 정상
       (select coalesce(string_agg(consent_version || '×' || n, ', '), '없음') from (
          select coalesce(consent_version, '없음') consent_version, count(*) n from public.profiles
           where role = 'parent' and consented_at is not null group by 1 order by 1) v) as consented_by_version; -- 2-2 테스터 초기화 대상 미리 보기
```
- ⛔ `latest`가 `20261116000056`이 아니면 멈춤(DECISIONS 11-19: staging 0001~0056 일치가 마지막 기록).

**1-2. 반영(오너 맥 터미널)**
```bash
cd ~/Desktop/bumo-jasik && scripts/db-push.sh staging
```
- 반영되는 것은 그 폴더 작업 트리의 `supabase/migrations`다(브랜치를 직접 바꾸지 않는다 — 다르면 아래 목록 검사에서 걸린다).
- DB 비밀번호를 물으면 입력(비밀번호 관리자). dry-run 목록에 **아래 13개만, 이 순서로** 나와야 한다.

| 번호 | 파일 | dry-run 기대 |
|---|---|---|
| 0050 | `20261116000050_parent_preview.sql` | 안 나옴(11-19 반영) |
| 0051 | `20261116000051_dev_reset_today.sql` | 안 나옴(11-19 반영) |
| 0052 | `20261116000052_first_answer_push.sql` | 안 나옴(11-19 반영) |
| 0053 | `20261116000053_events_ac05.sql` | 안 나옴(11-19 반영) |
| 0054 | `20261116000054_account_deleted_event.sql` | 안 나옴(11-19 반영) |
| 0055 | `20261116000055_events_push_kind_first_answer.sql` | 안 나옴(11-19 반영) |
| 0056 | `20261116000056_daily_push_consent.sql` | 안 나옴(11-19 반영) |
| 0057 | `20261116000057_stale_anonymous_purge.sql` | **나옴** |
| 0058 | `20261116000058_delete_events_by_device.sql` | **나옴** |
| 0059 | `20261116000059_rpc_retry_idempotency.sql` | **나옴** |
| 0060 | `20261116000060_cheer_keys_13.sql` | **나옴** |
| 0061 | `20261116000061_five_steps.sql` | **나옴** |
| 0062 | `20261116000062_push_token_consent_gate.sql` | **나옴** ⚠ 토큰 일회 정리 |
| 0063 | `20261116000063_review_cleanup_lock_order.sql` | **나옴** |
| 0064 | `20261116000064_invite_lock_order.sql` | **나옴** |
| 0065 | `20261116000065_content_care_lines.sql` | **나옴** |
| 0066 | `20261116000066_child_home_viewed.sql` | **나옴** |
| 0067 | `20261116000067_four_step_course.sql` | **나옴** |
| 0068 | `20261116000068_consent_gate_month_list.sql` | **나옴** |
| 0069 | `20261116000069_consent_version_allowlist.sql` | **나옴** |

- ⛔ 목록에 0050~0056이 있거나, 0057~0069 중 빠진 번호·0070 이상·0049 이하가 있으면 → 환경 이름 재입력에서 **다른 값을 넣어 멈춘다**(아무것도 반영 안 됨).
- 목록이 맞으면 `staging`, ref를 그대로 입력 → push. ⛔ 중간에 `ERROR`가 나면 그 화면 그대로 리드에게(이미 반영된 번호는 그대로 둔다 — 다시 돌리면 남은 번호부터).
- 0069 반영 때 `NOTICE: 0069 consent_version 목록 밖 값: profiles N행 …`이 보이면 N을 메모(0이 정상).

**1-3. 반영 뒤 확인(SQL Editor, 읽기만)** — 모두 `true`·기대값이어야 한다.
```sql
select (select max(version) from supabase_migrations.schema_migrations) = '20261116000069' as latest_0069,
       (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in
         ('stale_anonymous_users','cheer_key_ok','save_recall','save_pass_on','care_lines_visible','parent_month_scope','consent_versions')) = 7 as new_functions_7,
       (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname in
         ('stale_purge_failures','content_recall_options','recall_picks','pass_on_picks')) = 4 as new_tables_4,
       exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'content_questions' and column_name = 'care_a') as care_cols,
       exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cheers' and column_name = 'request_id') as cheer_request_id,
       pg_get_functiondef('public.get_today_content()'::regprocedure) like '%four_steps_supported%' as four_steps_marker,   -- O-11 전제
       (select count(*) from public.device_tokens dt where not exists (select 1 from public.profiles p
          where p.user_id = dt.user_id and p.push_enabled and p.push_consented_at is not null)) = 0 as token_cleanup_done,
       public.server_flag('dev_reset_enabled') as dev_reset_on,              -- 2-2 가드 전제(staging은 11-19부터 켜짐)
       public.server_flag('pass_on_store_enabled') = false as pass_on_off,   -- L-11 전에는 꺼짐
       public.server_flag('care_lines_enabled') = false as care_off;          -- 켜는 것은 이번 범위 밖
```
- 이어서 `supabase/ops/remote-checks.sql` 전체를 붙여 실행. 이 시점에 false여도 되는 줄: 푸시 문구·응원 문장(O-10 ⑤ 전), 파기 배치 최근 성공·익명 정리 진행(다음 날 00:10 KST 뒤), 활성 콘텐츠(O-9 전). 그 밖 false는 ⛔.
- 기록: `tokens_total`·`tokens_to_delete`(전) / `token_cleanup_done`(후)를 리드 보고 칸에.

---

## 2. O-9 · 콘텐츠 재시드 + ② 보기 + 테스터 초기화 (SQL Editor, postgres)

### 2-1. 재시드 + ② 보기

`supabase/ops/staging-reseed-2026-11-26.sql`을 **절마다 따로** 붙여 실행한다(파일 전체를 한 번에 돌리지 않음).

| 절 | 실행 | 확인하고 다음으로 |
|---|---|---|
| ① [1] 사전 확인 | 파일 [1] select | `answers_on_q` 합(8·9·13·14일 답 수)과 `recall_options` 행이 있는지 메모. **`recall_options`가 0이 아니면 ⛔**(사진 행 삭제는 길 B로 바꿔야 함 — 리드) |
| ② [2] 백업 | 파일 [2] | `answers_on_q` 합이 0이면 건너뜀. 아니면 실행 뒤 `select count(*) from public._backup_answers_20261126;` = 그 합 |
| ③ [3] 첫 답 큐 | 파일 [3] select | 행이 나오면 그 id로 주석의 `update … set sent_at = now()`를 실행, 다시 select해 0행 |
| ④ [4] 길 A 삭제 | 파일 [4] begin~commit **한 번만** | `commit` 성공. 사진 행 줄(주석)은 **풀지 않는 것이 기본** — 풀면 14d 시드가 사진 주소를 `pending://`로 다시 넣으므로 이어서 `node scripts/photos/upload-photos.mjs`(대상 staging)로 주소를 다시 올려야 한다. 풀지 여부는 리드와 정한다 |
| ⑤ 14d 시드 | `supabase/seed_content_14d.sql` 전체 | 오류 없이 끝남. ⛔ `seed: content_questions day N 문구가 DB와 다릅니다` WARNING에서 N이 8·9·13·14(방금 지운 날이 다시 안 들어감). `seed: content_photos day N …` WARNING은 사진 행을 남겼으니 **예상됨** → 날 번호만 리드에게. 그 밖 `content_questions` WARNING도 날 번호만 리드에게 |
| ⑥ [5] 첫마디 | 파일 [5] update | `UPDATE 4`(이미 채워졌으면 0) |
| ⑦ ② 보기 | `supabase/seed_recall_options.sql` 전체 | 마지막 결과 칸 `loaded_days` = 14, `skipped_days` = `15,16,…,30`. `ERROR`(recall seed: …)면 아무것도 안 들어감 → ⛔ |
| ⑧ [6] 사후 확인 | 파일 [6] select | `14 \| 14`. `care_lines_enabled`는 켜지 않는다 |

- 재시드 백업 `_backup_answers_20261126`은 **2026-12-27**까지 지운다(파일 [2] 주석, 실행 날 + 31일 — 날이 다르면 바꿔 적는다).

### 2-2. 테스터 v5 동의·답 초기화 (`supabase/ops/staging-tester-v6-reset-2026-12-01.sql`)

⛔ **먼저 확인: 테스터 어르신 폰마다 설정 화면 버전 줄이 v6 동의 빌드인지**(리드가 알려 준 빌드 번호 이상). 하나라도 아니면 v6 빌드를 먼저 깔고 온다 — v5 빌드면 초기화 뒤 다시 v5로 동의되어 **답만 잃고** 0068 게이트를 못 넘는다. 같은 날 다시 돌리면 그사이 쌓인 답까지 또 지운다.

| 절 | 실행 | 확인하고 다음으로 |
|---|---|---|
| ⑨ [A] 사전 확인 | 파일 [A] | 맨 아래 합계 줄(빈칸·빈칸)의 parents·answers·recall_picks를 메모. parents 0이면 [B] 건너뜀. ⛔ `bad_format`이 0이 아니면 리드(형식 밖 버전은 이력 검사에 걸려 [B]가 통째로 되돌려진다) |
| ⑩ [B] 초기화 | 파일 [B] — `set_config` 줄의 `<staging-ref>`를 `app/env/staging.env`의 ref로 바꿔 **begin~commit을 통째로**(일부만 선택해 돌리지 않는다. 가드와 쓰기가 한 `do` 블록이고 쓰기는 한 문장이 한 줄이며 그 줄에 블록 안 변수(`v_ids`)가 있어, 여러 줄이든 한 줄이든 일부만 돌리면 오류로 끝나고 아무것도 바뀌지 않는다 — 임시 스택 시험(구간·줄 단위)으로 확인. 다만 그러면 초기화도 결과 줄도 없다) | 결과 한 줄 `reset_parents` = [A] parents, `answers_deleted` = [A] answers, `remaining_targets` = 0. `중단: …` 오류면 아무것도 바뀌지 않음 → 문구대로 확인(다른 프로젝트 탭·스위치 꺼짐). `consent_events_version_check` 오류 = 형식 밖 버전 → 리드 |
| ⑪ [C] 사후 확인 | 파일 [C] | `below_v6_consented` 0, `answers_of_reset` 0, `picks_of_reset` 0 |

- ⑩ 뒤 테스터 앱은 다음 실행 때 P2 동의(v6)를 다시 묻는다.
- 답·② **원문은 남기지 않는다**(리드 결정 — 동의 문구 '그만 보여 주면 바로 지워져요'·31일 원칙). 남는 것은 `_backup_tester_v6_20261201`의 어르신 id·옛 버전·지운 개수·실행 시각뿐이고, **2027-01-01**에 파일 [D](주석 풀어 실행)로 지운다.

---

## 3. O-10 · 푸시 staging 9단계

근거: `docs/team/dev-server-notes.md` §18-B 5~11, 일일 푸시 절. 비밀값 **이름**: Vault `project_url`·`push_cron_secret` / Edge secrets `PUSH_CRON_SECRET`·`FCM_SERVICE_ACCOUNT`·`KAKAO_ADMIN_KEY`·`PUSH_DRY_RUN` / 문구 적재 ops용 secret 키(숨김 입력). `<staging-ref>`는 `app/env/staging.env`의 `SUPABASE_PROJECT_REF`.

1. **확장·Vault**(대시보드): Database > Extensions에서 `pg_cron`·`pg_net` 켜짐 확인. Database > Vault에 `project_url`(= `https://<staging-ref>.supabase.co`)·`push_cron_secret`이 있는지 확인, 없으면 **Add new secret**으로만 입력(SQL Editor에 값을 쓰지 않음). 이미 있으면 건너뜀.
2. **Edge secrets**(터미널): `~/tmp/staging.secrets`를 **편집기로** 만들고(echo·heredoc 금지) 줄마다 `PUSH_CRON_SECRET=`(Vault `push_cron_secret`과 같은 값) · `FCM_SERVICE_ACCOUNT=`(JSON 한 줄) · `KAKAO_ADMIN_KEY=`(staging 전용) · `PUSH_DRY_RUN=1`.
   ```bash
   npx supabase secrets set --project-ref <staging-ref> --env-file ~/tmp/staging.secrets && rm ~/tmp/staging.secrets
   npx supabase secrets list --project-ref <staging-ref>   # 이름 4개 보이면 됨(값은 해시로만 나옴)
   ```
3. **함수 배포**:
   ```bash
   npx supabase functions deploy push-daily push-events kakao-unlink --project-ref <staging-ref>
   ```
   대시보드 Edge Functions에서 세 함수의 **Enforce JWT 꺼짐**(config.toml `verify_jwt = false`) 확인.
4. **연기 시험(dry-run)** — 비밀값을 명령줄에 쓰지 않는다:
   ```bash
   read -rs PCS            # push_cron_secret 붙여 넣기(화면에 안 보임)
   printf 'x-cron-secret: %s\n' "$PCS" | curl -s -X POST https://<staging-ref>.supabase.co/functions/v1/push-daily -H @-
   printf 'x-cron-secret: %s\n' "$PCS" | curl -s -X POST https://<staging-ref>.supabase.co/functions/v1/push-events -H @-
   unset PCS
   curl -s -o /dev/null -w '%{http_code}\n' -X POST https://<staging-ref>.supabase.co/functions/v1/push-daily   # 비밀 없이 → 403
   ```
   기대: `"dry_run"` 또는 창 밖이면 `window_closed`, 문구 전이면 `no_copy`도 정상. SQL Editor `select * from push_runs order by id desc limit 3;`. ⛔ 401·500·`not_configured`.
5. **문구 적재**(고르신 높임 반영본 · 응원은 법률 승인 4키만):
   ```bash
   node supabase/ops/load-push-copy.mjs --check-copy   # 오프라인. 기대: push 5종, 응원 4개, 대기 13키
   node supabase/ops/load-push-copy.mjs --dry-run      # 주소(https) → 프롬프트 뜬 뒤 ops 키 붙여 넣기 → 환경 staging. 기대 '0060(cheer_key_ok) 있음'
   node supabase/ops/load-push-copy.mjs --approved     # 같은 입력. 기대 '완료: staging(<staging-ref>.supabase.co)'
   ```
   `--check-copy` 기대 출력(12-01 main): `parent_connected: {호칭} 폰과 연결됐어요 / 고르신 답을 보여 줄지는 {호칭}께서 정해요`, `parent_first_answer: {호칭}께서 답을 고르셨어요 / …`, 응원 `love_you, warm_day, thanks_always, peaceful_day`. ⛔ exit 2(금지어·자리값)·4(대상이 키를 안 받음). `KEY=값 node …`·파이프 입력 금지. "옛 키 사용"이 나오면 `unset SUPABASE_SERVICE_ROLE_KEY` 뒤 다시.
6. **원격 확인**: `supabase/ops/remote-checks.sql` 실행 → 푸시 문구 필수 4종(detail에 `parent_first_answer` 포함 5종)·응원 문장 4개·Vault 2줄·cron 4개 true.
7. **실발송 켜기**: `npx supabase secrets unset PUSH_DRY_RUN --project-ref <staging-ref>`
8. **실수신 확인**(테스터 실기기 2대 — 어르신·자녀, 둘 다 알림 받기 켬): 응원 보내기 → 5분 안 어르신 기기 도착 / 새 번호 연결 → 자녀 연결 알림 / 다음 날 09:00 일일 알림 / 테스트 계정 탈퇴 → 10분 안 카카오 해제(`metrics.sql` ⑧). SQL `select kind, sent, failed, note from push_runs order by id desc limit 5;`
9. **기록·되돌리기 준비**: ⑥을 다시 실행해 결과를 보고 칸에 붙인다. 문제가 나면 바로 `PUSH_DRY_RUN=1`을 다시 set(2와 같은 방법)하면 발송이 멈춘다.

---

## 4. O-11 · 4단계 스위치(앱 빌드)

- **서버: 할 일 없음.** 0067이 `get_today_content`·`preview_content`에 `four_steps_supported: true`를 상수로 넣는다(서버 플래그 표가 아님). 1-3의 `four_steps_marker = true`면 끝. `care_lines_enabled`·`pass_on_store_enabled`는 이 단계와 무관하니 켜지 않는다.
- **앱: 코드 변경 필요 → 리드가 별도 PR**(이 절차서 PR에는 넣지 않음):
  1. `app/src/lib/features.ts` `FEATURE_DEFAULTS`의 `fiveSteps: false` → `true`(출시 빌드 기본 켬. 켜져도 서버가 `five_steps_supported`·`four_steps_supported`를 둘 다 줄 때만 4단계 — `realApi.ts` `serverFive`).
  2. `app/src/dev/DevMenuHost.tsx` `canFive = allowed && fake` — 실서버 모드에서 끄고 켤 수 있게 할지(staging QA용) 리드 결정. 문구 `fiveRealOff`('0067 반영 뒤 열어요')도 함께.
  3. 시험: `__tests__/fiveStepsOff.test.tsx`(기본 꺼짐 고정)·`fiveStepsDevMenuReal.test.tsx`를 새 기본값에 맞춘다.
- 빌드는 **O-8이 끝난 뒤** 배포(0067 없는 서버를 만나도 앱은 3단계로 돌아 안전하지만, staging 확인은 0067 뒤라야 의미가 있다).
- 확인: 테스터 어르신 기기에서 오늘 코스가 4행(① 사진 ② 떠올려 보기 ③ 질문 ④ 낱말), ④ 뒤 도장. SQL `select course_len, completed_at is not null from daily_sessions where session_date = public.kst_today();`에 `4 | t`.

---

## 5. 끝난 뒤 리드에게 보낼 것(이 칸을 채워 슬랙 서버 줄에)

| 항목 | 값 |
|---|---|
| O-8 반영 전 latest / tokens_total / tokens_to_delete | |
| O-8 반영 뒤 1-3 결과 한 줄(모두 true?) · 0069 notice N | |
| remote-checks false 줄(이름만) | |
| O-9 [1] answers_on_q 합 · recall_options · [3] 처리한 큐 수 | |
| O-9 [4] 사진 행 줄을 풀었는지(풀었으면 upload-photos 결과) | |
| O-9 ② 보기 loaded_days / skipped_days · [6] 결과 | |
| O-9 테스터 [A] 합계 줄 · [B] 결과 줄 · [C] 결과 줄 | |
| O-10 ④ dry-run 응답 status · ⑤ `완료` 줄 · ⑧ 수신 확인(응원/연결/일일/카카오) | |
| 멈춘 곳(⛔)과 화면 | |
