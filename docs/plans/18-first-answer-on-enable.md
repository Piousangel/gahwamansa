# 18. 알림을 켠 순간 첫 답 알림 보충 (팀 결정 D8, 마이그레이션 0071)

- 의존: 0070(#319) 병합 뒤에 합친다(번호 순서). 0071은 0070 내용에 의존하지 않는다. 0062(`register_push_token`) 위에 쌓인다.
- 상태: 서버 변경만. 앱·Edge Function 변경 없음.

## 문제
자녀가 알림을 켜기 전에 어르신이 첫 답을 하면 `push_events_claim` N4(0052)가 `first_answer_notices`에 `skipped/not_reachable` 또는 `no_token`을 자녀당 평생 1회로 남긴다. 재시도가 없고 큐는 3일이 지나면 안 보내므로, 자녀는 첫 답 알림을 영영 못 받는다(three-day-scenario §9).

## 설계
- `register_push_token`이 `{ok:true, stored:true}`를 돌려주기 직전에 보충한다. 반환 계약은 그대로다.
- 조건(모두 만족할 때만): 호출자가 자녀, 심사 가족 아님, 그 자녀 기록이 `skipped/not_reachable` 또는 `no_token`이고 **기록이 최근 3일 안**(`first_answer_notices.created_at`), 자녀 연결(`profiles.created_at`) 뒤 최근 3일 안에 같은 가족의 동의 중인 어르신 답이 있음.
- 동작: 그 기록 행을 지우고 `notification_queue`에 `parent_first_answer`(payload `{parent_id}`만)를 넣는다. 같은 어르신(근거가 된 동의 중인 어르신)의 미처리 큐가 이미 있으면 기록 행만 지우고 큐는 넣지 않는다(claim이 처리). 철회한 다른 어르신 id의 큐는 가드가 아니다. 앱을 켤 때마다 불리므로 맨 앞에서 이 자녀의 소진 행 존재로 먼저 거르고 answers는 그때만 조회한다. 이후는 기존 claim이 `reach`·토큰을 다시 판단한다.
- 건드리지 않는 것: `sent`·`failed`·`claimed`·`reason='backfill'` 행. 새 함수·새 표·새 로그 없음, 답 글자·시각을 어디에도 넣지 않는다.
- 동시성: 함수 맨 앞의 `profiles` 행 잠금(`for update`)이 같은 자녀의 두 기기 동시 등록을 줄 세운다. 먼저 온 호출이 행을 지우고 큐를 넣으면 뒤 호출은 지울 행이 없어 no-op. 같은 가족 형제 둘이 동시에 켜면(다른 프로필 행이라 안 막힘) 큐가 2줄 들어갈 수 있으나, claim의 `distinct on`·`on conflict do nothing`으로 발송은 자녀당 1회라 무해하다(2줄 방지 잠금은 두지 않기로 함). 잠금 순서 profiles → device_tokens 유지. 시험은 순차 등가로 확인(병렬은 단일 트랜잭션 pgTAP로 재현 불가).
- 권한: `create or replace` 뒤 `revoke ... from public, anon` / `grant ... to authenticated`를 다시 건다(0032와 같음). 적용 전·후·down 후 `has_function_privilege` 동일: anon f, authenticated t, service_role t(Supabase 기본 grant).

## 위험
- 정책: 3일 창은 기록 행 시각 기준이라, 소진 뒤 3일이 지난 자녀는 보충하지 않는다. 반대로 소진 기록이 3일 안이면 그 자녀가 며칠 뒤 켜도(기록 후 3일 안, 답 3일 안) 한 번 알림을 받는다. 소진 후 3일이 지난 자녀가 최근 3일 안 새 답(다음 새 답은 0052의 평생 1회 때문에 알림 없음)이 있어도 보충하지 않는 것은 의도다.
- 3일 안 어르신의 "고치기"(같은 날 답 바꾸기)도 `answered_at`을 갱신하므로 보충 근거가 될 수 있다. 첫 답이 이미 지나간 기록이 있는 자녀에 한정되므로 영향은 알림 1건이다.
- 알림 켜기 직후 08~20시 창 밖이면 큐가 창이 열릴 때까지 기다리며, 3일이 지나면 폐기된다(기존 동작).
- 자녀가 껐다 켜기를 반복해도 켠 시점에 기록 행이 `skipped/no_token`일 때만 동작하므로, claim 이후(`claimed/sent/failed`)에는 재발송이 없다.
- `register_push_token`은 앱 시작마다 불리므로 추가 비용은 프로필 1행 조회와 최근 답 1건 조회다.

## 롤백
`supabase/down/20261116000071_first_answer_on_enable.down.sql`: 0062 정의 복원 + ACL 명시. 이미 넣은 큐 행·지운 기록 행은 정상 흐름과 같은 모양이라 되돌리지 않는다.

## 운영 DB 반영 순서
RELEASE.md §8.0 ①: 운영 DB는 앱 업로드·공개보다 먼저, 0061·0067·0068·0069·0070(#319 병합 뒤)·0071을 사용자가 적은 시간에 `scripts/db-push.sh production`으로. 0071은 #319 병합 뒤 같은 push에 넣는다. 반영 뒤 `register_push_token` 정의에 보충 블록이 있고 ACL이 위와 같은지 확인한다. 앱 배포와 독립(앱 변경 없음).

## 시험
`supabase/tests/first_answer_on_enable.test.sql`(pgTAP 30건): 켜기 전 답 → 켜기 → 큐 1건·payload, 재등록 중복 없음, sent·failed·backfill 불변, 3일 지난 답·오래된 기록·경계(2일 23시간 59분/3일 1분)·연결 전 답·심사 가족·철회 어르신 제외, 철회 어르신 큐 있어도 보충·같은 어르신 큐면 행만 삭제, 형제 기록 불변·형제 독립과 이어지는 claim 대상, ACL. 회귀: `first_answer_push.test.sql` 25건.
