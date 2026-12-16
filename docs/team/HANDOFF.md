# 가화만사성 인계 문서

> 기준: **2026-12-16 밤 초안** (origin/main `0a38ec15` 뒤). **12-19 18:00 전에 최종본으로 갱신**합니다. 다음 세션(Codex 포함)은 이 문서 한 장으로 이어서 일할 수 있게 씁니다.
> 오너 계획(참고): 12-19까지 Claude Code, 그 뒤 Codex. 12-20 이후 이 Claude 세션이 살아 있어야 하는 일은 없습니다(예약 작업은 세션 안에만 있고 12-17 아침에 끝남).

## 0. 처음 30분에 할 일

1. 이 문서 → `docs/plans/14-launch-checklist.md`(출시 체크리스트) → `docs/team/qa/device-backlog.md`(기기 대기열) 순으로 읽습니다.
2. `git fetch && git log --oneline -15 origin/main`, `gh pr list`로 이 문서 뒤에 바뀐 것을 봅니다.
3. 총괄 창구에서 새 메시지를 확인합니다(§6).
4. 오너 답을 기다리는 일(§2)은 건너뛰고, §3 "팀이 할 수 있는 일"에서 위부터 잡습니다.

## 1. 지금 상태

### 앱
- 저장소 `Piousangel/gahwamansa`, 로컬 `~/Desktop/bumo-jasik`. React Native(Android 먼저), 서버 Supabase.
- main은 CI(`app.yml` 타입체크·린트·jest, `deleted-files`)가 통과하는 상태입니다. 12-16 기준 jest 185묶음 2131건 통과, tsc 오류 0.
- 12-16 머지: #336~#341(첫 화면 낱말 꺾임 D-44·D-45, P1 '더 있음' 띠 D-42, 대기열 재확인 D-39·D-11·D-41, 연결 확인 번호 한 줄 D-46).
- 기기 확인은 에뮬레이터 `gahwa_parent`(320×640dp·글자 200%·제스처 내비가 기본 상태)에서 합니다. 절차는 §4.3.

### 출시
| 항목 | 상태 | 막는 것 |
|---|---|---|
| Play 개발자 계정(개인) | 본인 확인 "조치 필요"(12-12), 앱 0개 | 오너 재제출 |
| production Supabase | 없음. 조직은 있음(무료 한도) | 오너 Pro 결제 |
| 도메인 `gahwamansa.com` | 구입·메일 라우팅(`help@`)·DNSSEC 완료 | — |
| 약관·방침·삭제 안내 게시 | 게시본 준비, 남은 빈칸은 시행일뿐 | 게시일 결정(오너) |
| `app/env/production.env` | 없음(값 표는 `docs/plans/19`) | Supabase production |
| 테스터 12명+ | 모집 페이지 초안 `site/join/`, 신청서 문항 확정 | 오너 답(§2) |

## 2. 열린 결정 — 오너 답 대기

| 무엇 | 언제까지 | 어디 |
|---|---|---|
| 테스터 신청서 만들기(서비스·보관 나라) | 12-22 | `docs/plans/20` §5 |
| 테스터 감사 방식(추천: 금전 보상 없음) | 12-22 | 같은 문서 |
| 함께 할 가족 쌍 수 | 12-22 | 같은 문서 |
| Play 본인 확인 재제출 | 가능한 빨리(14일 비공개 테스트가 그 뒤에 시작) | 체크리스트 U1 |
| Supabase Pro 결제 | U7 앞 | 체크리스트 U4 |
| 휴지통 비우기(`~/.Trash/gahwa-worktrees-*`) | 아무 때나 | 오너 선택 |

## 3. 남은 일과 날짜

### 팀이 할 수 있는 일(오너 답 없이)
1. 기기 대기열의 열린 항목(`device-backlog.md`에서 상태가 '수정'·'통과'가 아닌 행) — 에뮬레이터로 확인 → 고치면 PR.
2. P1c 320×640·130% 하단 고정 넘침(D-46 후속): '다른 번호 쓰기'가 흐림에 반쯤 걸림.
3. 출시 체크리스트 A5(release 번들 grep·AD_ID), A8(콘솔 답안 갱신), A9·A10(등록정보·그래픽 — 출시 빌드 화면이 필요).

### 오너 답 뒤
- 신청서·감사 방식 → `site/join` 빈칸 채움(`scripts/render-site.mjs`) → 게시는 오너.
- Play 본인 확인 승인 → 전화 인증 → 앱 만들기(U7) → 내부 테스트(G1) → 비공개 테스트 14일 → 프로덕션 신청.
- Supabase Pro → `db-push.sh production` dry-run 검토(A7) → 오너 실행(U6) → production 빌드(A12).

## 4. 일하는 절차

### 4.1 일 하나(코드)
1. `git worktree add -b <브랜치> .claude/worktrees/<이름> origin/main` — main 작업 트리는 건드리지 않습니다(`docs/team/OPERATING.md`에 오너의 커밋 안 된 수정이 있음).
2. 고치기 전에 실패하는 시험부터(`app/__tests__/`). UI는 확인할 화면 목록부터.
3. `cd app && npx tsc --noEmit && npx eslint <바꾼 파일> && npx jest` 전체.
4. 코드 리뷰(크기별 레벨: S low · 버그·M medium · 구조 변경 high). 지적마다 고침/동의 안 함(이유 한 줄).
5. 화면을 바꿨으면 에뮬레이터 캡처를 `docs/team/qa/evidence/<날짜>-<이름>/`에 README와 함께 남기고, 대기열 행을 갱신합니다.
6. PR 본문: 목적·변경·검증·리뷰 결과·`## 결정`(있으면). CI 두 검사(check·deleted-files)가 통과하면 머지(`gh pr merge --merge`).
7. 끝난 작업 트리는 `~/.Trash/gahwa-worktrees-<날짜>/`로 옮기고 `git worktree prune`, 브랜치 삭제. 휴지통 비우기는 오너 몫.

### 4.2 결정 기록
- 작업 PR은 `DECISIONS.md`를 고치지 않습니다. PR 본문 `## 결정` → 머지 뒤 `scripts/collect-decisions.sh <PR번호…>`로 결정 모음 PR(한 번에 하나).
- 진행 기록은 `.claude/progress.md`(gitignore, 로컬에만 있음 — 이 문서가 그 요약입니다).

### 4.3 에뮬레이터 확인(fake API)
- 도구와 자세한 절차는 `scripts/emu/README.md`(글자로 찾아 누르기 `adbui.py`, 연결 확인 화면 캡처 `p1c.sh`, 기본 상태로 `restore.sh`).
- SDK: `/opt/homebrew/share/android-commandlinetools`, AVD `gahwa_parent`, staging 앱 `com.bumojasik.app.staging`.
- 서버 없이 보려면 `app/src/lib/config.local.ts`(gitignore)에 `{API_MODE: 'fake', SUPABASE_URL: ''}`를 두고 Metro를 `--reset-cache`로 다시 띄웁니다. 확인 뒤 그 파일을 지웁니다. fake에서 연결 번호 `123456`이 통과합니다.
- Metro 포트를 바꿨으면 `adb reverse tcp:<포트> tcp:<포트>`와 앱 개발 설정(`debug_http_host`)을 맞춥니다.
- 끝나면 원래 상태로: `wm size 960x1920`, `font_scale 2.0`, 제스처 내비.
- 탭은 화면에 그 글자가 나온 뒤에만 보냅니다(번들 중에 보낸 탭이 런처의 다른 앱을 연 적이 있음).

### 4.4 총괄 정기 질문
- 총괄이 매시 20분 화면을 보고, 아침 08:30에 오너에게 보고합니다. 총괄 질문에는 "막힌 것이 있을 때만" 답하라는 경우가 많으니 본문 끝 지시를 따릅니다.

## 5. 오너만 하는 일
계정·결제·게시·삭제·약관 동의·사람에게 메시지 보내기·비밀번호와 키 입력. 팀은 준비물(값 표·문안·순서표)까지 만들고 멈춥니다. 대표 목록: Play 본인 확인·전화 인증·앱 만들기·업로드, Supabase Pro 결제·production DB 반영 실행, 사이트 게시, 테스터 신청서 만들기·모집 글 게시, 휴지통 비우기.

## 6. 총괄 창구
- 오너와의 창구는 Orca 총괄 봇(`bot:오케스트레이션`)입니다.
- 보내기: `orca orchestration send --to bot:오케스트레이션 --chat <채팅 id> --from <내 터미널 id> --type status|question --subject "…" --body-file <파일>`
- 답하기: `orca orchestration reply --id <메시지 id> --from <내 터미널 id> --body-file <파일>`
- 받기: `orca orchestration check --terminal <내 터미널 id>`
- 채팅·터미널 id는 세션마다 다릅니다. 새 도구에서는 `orca skills get orchestration`으로 그 버전 안내를 먼저 읽습니다.

## 7. 지킬 규칙
- 모든 보고·답은 한국어.
- 완료 보고에는 실제로 돌린 검사 결과만 적고, 못 돌린 것은 적습니다.
- 비밀값(DB 비밀번호, `sb_secret_`·service_role, 카카오·구글 client secret, FCM 서비스 계정)은 env 파일·채팅·커밋에 넣지 않습니다. `config.local.ts`·`.env*`·키스토어는 읽지도 출력하지도 않습니다.
- 개인 정보를 공개 글·외부 요청에 넣지 않습니다.
- 유료 테스터 서비스, 리뷰·별점 보상은 쓰지 않습니다.
- 지우는 일은 되돌릴 수 있게(휴지통). 내가 띄운 프로그램만 끕니다.
- 소프트웨어 내려받기·설치(예: Maestro용 JDK)는 오너 허락 뒤에.
- "치매 예방/치료" 효과를 단정하는 표현 금지.

## 8. Claude Code에만 있는 절차 — 다음 도구에서 대신할 방법

| 지금 쓰는 것 | 어디 | 하는 일 | 다른 도구에서 |
|---|---|---|---|
| 스킬 `flow` | `~/.claude/skills/flow` | 크기별 절차·리뷰 레벨·완료 보고 형식 | §4.1이 같은 내용. 이 절을 따르면 됩니다 |
| `/code-review <레벨>` | Claude Code 기본 명령 | 바뀐 코드 리뷰 | 그 도구의 리뷰 기능, 또는 작성자가 아닌 다른 세션에 diff를 주고 리뷰 요청 |
| 훅: 한국어 규칙·Stop 검증·비밀 파일 막기 | `~/.claude/settings.json`, `~/.claude/hooks/` | 영어 답 막기, 끝낼 때 관련 시험, 비밀 파일 읽기 막기 | 자동으로 안 걸립니다. §7 규칙을 직접 지킵니다 |
| 권한 금지 목록 | 저장소 `.claude/settings.json` | `.env*`·`config.local.ts`·키스토어 읽기, 강제 푸시, production 빌드 금지 | 그 도구의 설정에 같은 금지 목록을 옮깁니다 |
| 예약 작업(CronCreate) | 세션 안에만 | 밤 정기 실행·아침 보고 | 그 도구의 예약 기능 또는 총괄의 매시 점검에 맡깁니다 |
| 하위 에이전트(리뷰어·조사) | 세션 안 | 병렬 리뷰·조사 | 별도 세션/작업자 |
| 메모리 | `~/.claude/projects/…/memory/` | 위임 범위·인계 일정 | 이 문서 §5~§7에 옮겨 둠 |
| `.claude/progress.md` | 로컬(gitignore) | 날짜별 진행 기록 | 이 문서 §1~§3이 요약. 원본은 로컬 파일 |
| 에뮬레이터 도우미 스크립트 | `scripts/emu/`(12-16 저장소로 옮김) | 글자로 탭·키패드 탭·화면 기다리기·P1c 캡처 | 도구와 상관없이 그대로 씀(python3·bash·adb) |
