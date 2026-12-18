# 가화만사성 인계 문서

> 기준: **2026-12-18 11:35 갱신본** (origin/main `c9ddf9cb`, #412 까지). 12-19 18:00 전에 바뀐 것이 있으면 이 문서를 고쳐 둡니다. 다음 세션(Codex 포함)은 이 문서 한 장으로 이어서 일할 수 있게 씁니다.
> 오너 계획(참고): 12-19까지 Claude Code, 그 뒤 Codex. 12-20 이후 이 Claude 세션이 살아 있어야 하는 일은 없습니다(예약 작업은 세션 안에만 있고 12-18 23:47에 끝남).

## 0. 처음 30분에 할 일

1. 이 문서 → `docs/plans/14-launch-checklist.md`(출시 체크리스트) → `docs/team/qa/device-backlog.md`(기기 대기열) 순으로 읽습니다.
2. `git fetch && git log --oneline -15 origin/main`, `gh pr list`로 이 문서 뒤에 바뀐 것을 봅니다.
3. 총괄 창구에서 새 메시지를 확인합니다(§6).
4. 오너 답을 기다리는 일(§2)은 건너뛰고, §3 "팀이 할 수 있는 일"에서 위부터 잡습니다.

## 1. 지금 상태

### 앱
- 저장소 `Piousangel/gahwamansa`, 로컬 `~/Desktop/bumo-jasik`. React Native(Android 먼저), 서버 Supabase.
- main은 CI(`app.yml` 타입체크·린트·jest, `deleted-files`)가 통과하는 상태입니다. 12-18 01:20 기준 jest 193묶음 2307건 통과, tsc 오류 0.
- 12-16 머지: #336~#341(첫 화면 낱말 꺾임 D-44·D-45, P1 '더 있음' 띠 D-42, 대기열 재확인 D-39·D-11·D-41, 연결 확인 번호 한 줄 D-46).
- 12-16~17 머지:
  - 앱 고침: #343 다 마친 순간 코스 홈 맨 위로(D-47), #344 P1c Dock 넘침 시 큰 글자 배치(D-48), #348 모든 supabase 요청에 시간 제한(D-25), #355 자녀 '계정 지우기' 첫 누름 무반응 → 한 번에 지우기(마지막 자녀만 글자 확인).
  - 시험 고정: #347 popTo(D-07), #349 자정 지나 복귀(D-26).
  - 도구: #346 에뮬레이터 도우미 `scripts/emu/`.
  - QA 증거: #345·#350·#351·#354(자녀 150%·200%, D-35 통과).
  - 스토어: #352 A8 콘솔 답안 v2.4, #353 A9 등록정보 제출안(긴 설명 A안).
  - 1등 로드맵: #356 A14 `docs/plans/21-number-one-roadmap.md`.
- 12-17 오후 머지:
  - #357 이 문서 중간본.
  - #358 테스터 모집 페이지 `/join` 값(신청서 주소·Google 설문지·보관 나라·감사 방식 '돈·선물 없음').
  - #359 마지막 자녀 '지우기' 글자 칸이 자판에 가리던 것(D-06), 다크 모드 통과(D-24).
  - #360 3버튼 내비 통과(D-05). 연결 확인(P1c) 큰 글자 배치 첫 화면의 '더 있음'을 ds 띠로 바꿈(D-42와 같은 문제). Dock 표시가 시스템 내비 자리에 그려지는 문제는 D-49 로 남김.
  - #361 스플래시 녹화(디버그는 판정 불가), 글자 크기를 바꾸면 3초 멈추던 결함 고침(D-50).
  - #362 이 문서 오후본. #363 오프라인 문구 에뮬레이터 확인(D-25, 확인한 범위 통과).
  - #364 TalkBack 포커스 에뮬레이터 확인: 응원 대화상자 통과(D-13). '연결된 가족' 그만두기 시트를 닫으면 연 행으로 돌아가게 고침(D-15).
  - #365 P7 음악 권유 대화상자 복귀 대상 없음(D-51) → 화면 읽기가 켜져 있으면 권유가 아예 안 떠서 닫음. 그 전제를 시험으로 고정.
  - #366 모션 녹화: P7 도장은 전환 뒤 찍힘(통과). 코스 홈에서 방금 마친 행 도장이 '찍힘 → 사라짐 → 나타남'으로 깜빡이던 것을 고침(D-17).
  - #367 이 문서 중간본. #368 첫 화면 사진 묶음 렌더·모션 순서·동작 줄이기 통과(D-20, 실기기 체감만 남음).
  - #369 **응원 유실 고침(D-29)**:
    - 문제: Android 10+ 은 최근 앱 화면에서 앱을 일시정지하지 않습니다. 그래서 '되돌리기' 4초 중 밀어 끄면 보내기 시작 35ms 뒤 프로세스가 죽었습니다.
    - 고침: 창 포커스를 잃을 때(blur)도 바로 보냅니다.
    - 받아들인 대가: 분할 화면·알림창처럼 보이는 채 포커스만 잃어도 4초 안이면 되돌리기 없이 보냅니다.
  - #370 토스트 자리 통과(D-30). 함께 고침: 토스트 글이 Android 에서 낱말 가운데서 꺾이던 것.
  - #371 결정 모음 #274~#369(72건). 11-25 뒤로 모으지 않았던 것을 한 번에 붙였습니다.
  - #372 이 문서 갱신.
  - #373 연결 화면이 떠 있는 동안 새 링크(D-09): 코드·통합 시험 통과. 실제 링크는 도메인 빌드 뒤(D-31과 함께).
  - #374 소리 스트림(D-40·D-19·D-33): 도장·배경 음악 모두 미디어 스트림, 볼륨 키는 미디어, 무음·진동이면 음악 일시정지.
  - #375 **틀린 번호 오류를 TalkBack 이 읽지 않던 것 고침(D-08)**:
    - 문제: 칸 묶음으로 옮기는 300ms 포커스가 칸 아래 오류 줄의 알림을 밀어냈습니다. 그래서 '연결 번호 6자리, 다 썼어요'만 읽었습니다.
    - 고침: 포커스가 가는 칸 묶음이 오류 문장부터 읽습니다. 줄 알림은 대비로 둡니다.
  - #376 낱말 쓰기 일치 알림(D-12) 통과: 포커스 이동이 알림을 끊지 않고 뒤에 섭니다.
  - #377 이 문서 갱신.
  - #378 **응원 대화상자를 닫으면 '지금 할 차례' 행으로 가던 것 고침(D-13)**:
    - 문제: 응원이 코스 홈 제목 포커스(300ms)보다 먼저 뜨면 제목은 읽히기만 하고 포커스가 안 갔습니다. 닫을 때 TalkBack 되돌림이 제목이 아닌 곳으로 갔습니다.
    - 고침: 화면 읽기가 켜져 있으면 코스 홈 제목이 앱의 마지막 포커스가 된 뒤에 띄웁니다(`lastFocusSent`). 아니면 제목으로 옮기고 띄웁니다.
  - #379 **응원 보낸 뒤 '되돌리기' 포커스가 덮이던 것 고침(D-53)**:
    - 문제: 600ms 포커스가 TalkBack 되돌림(시트가 닫히고 0.7~1.3초)에 덮였습니다.
    - 고침: Android 는 시트가 닫히고 2.5초 뒤 '되돌리기'로 보내고, 되돌리기 창도 그만큼 늘립니다.
  - #380 이 문서 갱신, #381 결정 모음(#375·#378·#379).
  - #382 **시트를 열면 TalkBack 포커스가 '시트 손잡이'에 머물던 것 고침(D-54)**: TalkBack 은 새 창의 첫 포커스를 위치로 고릅니다(맨 위 손잡이). 칸이 하나인 시트는 손잡이를 화면 읽기에서 숨겨 제목에 갑니다(닫기는 X·뒤로).
  - #383 **시트·대화상자를 닫으면 연 버튼을 두 번 읽던 것 고침(D-52)**:
    - Android 는 닫힘 포커스를 TalkBack 되돌림에 맡깁니다(`useModalFocus`, iOS 는 그대로 앱이 되돌림).
    - 열린 동안 연 버튼이 바뀌었거나 비었을 때만 닫힘 + 2초(`MODAL_RETURN_FALLBACK_MS`)에 앱이 되돌립니다. 입력 칸에 포커스가 있으면 안 합니다.
  - #384 이 문서 갱신. #385 D-15 손가락 경로 에뮬레이터 통과(아래 §3). #386 결정 모음(#382·#383·#385).
  - #387 **Dock '더 있음' 표시 기준·자리 고침(D-49)**:
    - 옛 `ui/Screen` 의 Dock 흐림·띠와 `onDockOverflow`(D-48 P1c 배치 바꾸기)가 같은 판정 `dockHidesContent` 를 씁니다. 기준은 실제 내용(아래 여백 뺌)이 내비 위로 보이는 창 밖에 남았는가입니다.
    - 내비 가림 `dockNavCover`: 버튼 내비(아래 inset 40 이상)만 inset 만큼 가립니다. 제스처 막대·자판이 열림·하단 탭 안은 0입니다.
    - 흐림·띠는 내비 위에 그립니다. 3버튼 320×640 100% P1c 는 큰 글자 배치로 바뀌어 막대 밑 버튼이 없습니다.
    - 자판 높이 훅은 `ui/useKeyboardHeight.ts`(ds Screen 과 같이 씀, 마운트·다시 켜질 때 `Keyboard.isVisible()`).
  - #388 이 문서 갱신, #389 결정 모음(#387).
  - #390 **D-52 후속: 시트를 닫은 뒤 2초 되돌리기가 사용자가 옮긴 포커스를 끌어오던 것 고침**:
    - 누를 때 손으로 ref 에 행을 넣고 여는 화면(연결된 가족 '그만두기'·자녀 설정 이름 행)에서, #383 이 닫을 때마다 '연 버튼이 바뀜'으로 판정했습니다. 에뮬레이터에서 처음 열고 닫은 뒤 1.6초에 포커스를 옮기면 '그만두기' 행으로 끌려왔습니다.
    - 이제 연 버튼은 열리는 그리기에서 적습니다. 열 때 비어 있었으면 되돌리지 않습니다.
    - 여는 그리기 안에서 연 버튼이 바뀌는 곳(200% 자판 열림의 줄 안 '다 썼어요')은 부르는 쪽이 `ui/Dialog` `returnFocusReplaced` 로 알립니다. 닫히는 그리기의 값으로 봅니다. '다시 써 볼게요'는 끄고, 저장 실패 때는 오류 Dock '다시 하기'로 보냅니다.
  - #391 결정 모음(#390).
- 12-17 저녁 ~ 12-18 머지:
  - #392 이 문서 갱신.
  - #393 자녀 로그인 C0 Dock 카카오 버튼(D-38) 에뮬레이터 통과. 함께 고침: 360×780·100% 에서 '이런 앱이에요' 카드가 안내·약관 줄을 첫 화면 밖으로 밀던 것 → 카드는 묶음 전체가 첫 화면에 들 때만. #394 결정 모음.
  - #395 360×780·100% 주요 화면 훑기(N47). 동의 화면에서 본문 끝으로 내린 두 버튼이 첫 화면 끝에 조각으로 걸리던 것 → R-15 대로 묶음째 밀고 '더 있음' 띠. #396 결정 모음.
  - #397 production release Firebase 검사가 staging release 빌드를 막던 것 고침. 이제 작업 트리·새 복제에서도 staging release 를 만듭니다(§4.3).
  - #398 **스플래시 → 첫 화면 넘겨받기 깜빡임 고침(D-22)**, D-36 콜드 스타트 10번:
    - release 녹화에서 넘겨받을 때 심볼 없는 빈 종이 프레임이 끼었습니다. 주원인은 시스템 기본 퇴장(스플래시 창을 내린 다음 앱 창을 올림)입니다.
    - 고침: 퇴장 애니메이션 없이 바로 뗍니다(`setOnExitAnimationListener { it.remove() … }`). JS 는 같은 자리·같은 크기 심볼 그림이 불러와진 뒤 걷고, 심볼 `Image` 페이드를 끕니다.
  - #399 결정 모음(#397·#398).
  - #400 **D-55**: 글자 1.6배 이상 첫 화면(질문 먼저 배치)에서 날아가는 심볼이 첫 화면 밖 워드마크 자리로 사라지던 것 → 그 배치면 날아가지 않고 제자리에서 300ms 흐려집니다. 날아가는 중 목표가 바뀌면 그 자리에서 멈추고 흐려집니다. 결정은 이 PR 안에서 DECISIONS.md 에 직접 넣었습니다(예외).
  - #401 **D-56 스플래시 복사본을 뗀 뒤에 걷기**:
    - 문제: 바로 떼기(#398) 뒤 시스템이 스플래시 복사본을 앱 창에 붙이기 전에 앱 프레임이 보였습니다(첫 화면 → 스플래시 → 첫 화면, 녹화 37번 중 1번). 날아가기가 스플래시 밑에서 끝나기도 했습니다.
    - 고침: 네이티브가 퇴장 콜백에서 복사본을 뗀 뒤 `SplashRemoved`(대기 번호)를 보내고, JS(`useNativeSplashHandOff`)는 그때까지 종이·심볼 덮개를 두고 날아가기·첫 화면 모션을 미룹니다.
    - 스플래시 없는 틀(Android 12 이상, 살아 있는 프로세스에서 앞 틀의 스플래시가 떼어진 뒤 저장된 상태로 다시 만든 틀 — 글자 크기 변경 등)은 onCreate 에서 바로 '뗌' 입니다. 11 이하는 추적하지 않습니다(경합 없음). 그 밖은 안전망 1.5초.
    - 알려진 한계 둘: 뒤에서 지워진 틀로 런처에서 돌아올 때(이 PR 전 동작), 첫 스플래시가 걷히는 바로 그 순간 설정이 바뀔 때(날아가기가 새 스플래시 밑에서 끝남).
    - 스플래시를 고칠 때 먼저 읽을 것: `app/src/app/splash.ts`·`SplashOverlay.tsx`·`AppRoot.tsx`, `MainActivity.kt`·`splash/SplashState.kt`·`SplashModule.kt`, 증거 `docs/team/qa/evidence/2026-12-17-d22-release-splash`·`-d55-offscreen-fade`·`-d56-splash-removed`.
  - #402 이 문서 갱신 + 결정 모음(#401).
  - #403 **N51 자녀 앨범·지난 날 '답이 쌓인 상태' 첫 기기 확인**(그 전에는 빈 상태만 봄). 찾아서 고친 것:
    - 320×640·200% 에서 첫 카드 다음 '응원 보내기'가 '더 있음' 띠에 반쯤 가려졌습니다. 카드 + 버튼을 한 접힘 단위로 봐서, 둘을 합친 높이가 한 화면보다 크면 밀지 않았습니다. 이제 버튼은 따로 한 단위입니다.
    - 끝 낱말 하나만 다음 줄로 떨어지던 것("… 고르신 / 것", "… 보기 / 중"). `lib/keepTail`(끝 두 어절을 줄바꿈 없는 빈칸으로 붙임)을 한 달 목록·지난 날 날짜 줄과 제목에 씁니다.
    - 어르신이 여럿일 때 '지금은 답이 보이지 않아요'는 왼쪽 정렬입니다.
    - 지난 날 탭(C5)의 접힘 맞춤은 C5 리뷰 L3 대로 list 틀이 생길 때 합니다.
  - #404 이 문서 갱신 + 결정 모음(#403).
  - #405 **N52 어르신 미리보기(P13)·자녀 앨범 150% '답이 쌓인 상태' 훑기**. 줄바꿈 7곳을 고쳤습니다:
    - 날짜가 "12월 14 / 일"로 어절 안에서 끊겼습니다. `ui/koreanText` `keepAll` 이 이제 숫자·영문과 한글이 맞닿은 자리도 붙입니다(CSS keep-all 과 같은 범위, Android 만).
    - 끝 낱말 하나만 떨어지던 곳(한 달 목록 여쭤볼 거리·안내 줄, 지난 날 날짜 줄, 자녀 홈 카드 머리, 역할 고르기 버튼 설명, 미리보기 설명·머리·안내 점)에 `keepTail` 을 넣었습니다. 첫 화면 소개 제목만 끝 세 어절(`keepTail(t, 3)`)입니다.
  - #406 **N53 첫 화면 끝 글줄·목록 행이 '더 있음' 띠에 걸치던 것(R-15)**:
    - 미리보기(P13, 옛 `ui/Screen`): 소개문을 문장마다 접힘 단위로 나눴습니다(문장마다 새 줄, 화면 읽기는 원문 한 덩어리). 기기 틀은 머리(라벨 + 첫 카드)로 걸침을 보고, 밀 때는 틀째 밉니다. 틀 안 한 달 목록 단위도 같은 묶음에 이었습니다.
    - 자녀 홈: 한 달 목록(`shared/MonthList`)의 제목·호칭 머리·행·안내 줄이 접힘 단위입니다(`useMonthFold`). 첫 행이 걸치면 제목째 밉니다. 360×780·100% 에서는 그래서 카드 아래가 빕니다(다른 화면의 R-15 와 같은 동작).
    - `ui/ds/foldPush`: glue(다음 단위와 붙여 미는 번호)가 이어지면 맨 앞까지 거슬러 붙여 밉니다(리뷰 반영, 어르신 여럿일 때 목록 제목만 홀로 남던 것).
  - #407 이 문서 갱신 + 결정 모음(#405·#406).
  - #408 **N54 320×640·글자 130% 훑기**(큰 글자 배치 문턱 1.5 아래, 보통 배치 + 큰 글자). 둘을 고쳤습니다:
    - D-57 첫 화면 115%·130% 에서 '자녀 휴대폰이에요' 카드가 화면 끝에 잘렸습니다. Android 는 글자 배율을 float 로 넘겨 130% 가 `1.2999999523…` 로 와서 `>= 1.3` 이 거짓이었습니다. `ui/bigText` `roundScale` 로 맞춰 비교하고, 1.3 미만 Dock 상한을 머리 자리(위 여백 + 120)를 뺀 높이로(0.6 이상) 바꿨습니다.
    - D-58 코스 홈에서 단계를 마치고 돌아오면 지금 행을 덜 내려 이름이 띠 밑에 가렸습니다. 위 화면 전환이 끝날 때까지는 측정이 바뀔 때마다 다시 정하고, 끝나면 고정합니다(그 사이 위쪽 안내가 생기면 바로 고정).
    - 남긴 것: D-59(P5 둘 중 고르기 130% 에서 보기 두 장이 첫 화면 밖, 디자인 판단), D-60(설정 첫 화면 끝 카드 흐림 비침, 작음).
  - #409 이 문서 갱신 + 결정 모음(#408).
  - #410 **N55 어르신 설정 첫 화면 접힘 맞춤(D-60)**: 설정(옛 `ui/Screen`) 목록을 접힘 단위로 나눴습니다(묶음 제목 glue, 보여 주는 범위 글 문장마다, 행 하나씩). '더 있음'은 공용 띠(R-19)입니다. 눌러서 펼친 칸(확인·알림·오류 줄)은 접힘 단위가 아니고, 펼친 동안은 처음 정한 접힘을 그대로 둡니다(민 자리는 단위 이름으로). 100~150%에서는 '가족에게 답 보여 주기' 카드가 첫 화면 아래로 밀려 그 자리가 빕니다(R-15).
  - #411 이 문서 갱신 + 결정 모음(#410).
  - #412 **N56 D-59 받아들임**: 둘 중 고르기(P5) 130% 에서 보기가 첫 화면에 한 장도 안 보이는 것은 320×640 뿐입니다(360×780 은 안내 줄 + 보기 한 장). 간단한 방법으로는 안 들어가고 나머지 안은 P5 배치 개편이라, 그때 같이 봅니다(`docs/team/qa/evidence/2026-12-18-n56-d59`).
  - #413 이 문서 갱신 + 결정 모음(#412).
- 기기 확인은 에뮬레이터 `gahwa_parent`(320×640dp·글자 200%·제스처 내비가 기본 상태)에서 합니다. 절차는 §4.3.

### 출시
| 항목 | 상태 | 막는 것 |
|---|---|---|
| Play 개발자 계정(개인) | 본인 확인 "조치 필요"(12-12), 앱 0개 | 오너 재제출 |
| production Supabase | 없음. 조직은 있음(무료 한도) | 오너 Pro 결제 |
| 도메인 `gahwamansa.com` | 구입·메일 라우팅(`help@`)·DNSSEC 완료 | — |
| 약관·방침·삭제 안내 게시 | 게시본 준비, 남은 빈칸은 시행일뿐 | 게시일 결정(오너) |
| `app/env/production.env` | 없음(값 표는 `docs/plans/19`) | Supabase production |
| 테스터 12명+ | 신청서(Google 설문지)는 총괄이 12-17에 만듦. `/join` 값 채움(#358) | 게시 전 빈칸 `{상호}`·`{문의 메일}`(오너 값) → 총괄 승인 → 오너 게시 |
| 스토어 답안·등록정보 | 콘솔 답안 v2.4(A8)·긴 설명 제출안(A9) 끝. 그래픽(A10)은 출시 빌드 캡처 뒤 | 앱 만들기(U7) |
| 1등 | 정의 확정(검색어 1위 + 시즌 피처드). **어버이날 피처링 양식 2027-03-13까지 제출(오너)** | 공개일 |

## 2. 열린 결정 — 오너 답 대기

| 무엇 | 언제까지 | 어디 |
|---|---|---|
| 함께 할 가족 쌍 수 | 12-22 | `docs/plans/20` §5. 12-15 총괄에 질문함(답 기록 없음) |
| `/join` 게시 빈칸 `{상호}`·`{문의 메일}` 값 | 모집 글 전 | 오너 값. 공개 저장소라 문서에는 적지 않습니다 |
| Play 본인 확인 재제출 | 가능한 빨리(14일 비공개 테스트가 그 뒤에 시작) | 체크리스트 U1 |
| Supabase Pro 결제 | U7 앞 | 체크리스트 U4 |
| 휴지통 비우기(`~/.Trash/gahwa-worktrees-*`) | 아무 때나 | 오너 선택 |
| staging 푸시 마무리·staging DB 반영(0057~0071) | 오너가 따로 판단 | 총괄 12-17: "수파베이스 작업 제외" 지시가 우선이라 **잠금**. 순서표는 총괄에게 보낸 답(12-17)과 `docs/plans/19` |
| Play 개발자 이름 | 콘솔 입력 때 | 사업자 상호와 같게(12-17 결정). 상호 값은 오너가 입력 |

## 3. 남은 일과 날짜

### 팀이 할 수 있는 일(오너 답 없이)
1. 기기 대기열의 열린 항목(`device-backlog.md`에서 상태가 '수정'·'통과'가 아닌 행).
   - D-22·D-55·D-56(스플래시 넘겨받기)은 고쳤습니다(#398·#400·#401). 남은 것은 #401 의 알려진 한계 둘과 실기기 체감입니다. D-36(성능)은 에뮬레이터 콜드 스타트 10번만 쟀고 저가 실기기 끊김·jank 가 남았습니다. release 확인 방법은 §4.3.
   - **D-59**: P5 둘 중 고르기 320×640·130% 에서 보기 두 장이 모두 접힘 아래입니다. #412 에서 받아들였습니다(360×780 은 보기 한 장이 보임). P5 배치를 다시 볼 때 같이 봅니다. D-60(설정 흐림 비침)은 #410 에서 고쳤습니다.
   - 12-18 오후 기준, 에뮬레이터·코드로 확인할 수 있는 열린 행은 없습니다. 남은 열린 행은 실기기·staging(잠금)·오너 일이 필요합니다.
   - **D-49** 남음(#387 뒤): 3버튼 320×640 100% 첫 화면은 두 번째 카드 아래 22dp가 막대 밑입니다. 이제 흐림으로 알립니다. 첫 화면 배치를 바꿀지는 디자인 판단입니다.
   - **D-25**: 코스 중·세션이 있는 첫 실행의 끊김은 staging 로그인 세션이 있어야 봅니다(Supabase 잠금이라 남김).
   - 실기기·디자이너가 필요한 행:
     - TalkBack 읽는 말·손가락 경로는 이제 에뮬레이터로 봅니다(§4.3 '음성 출력 표시'·'손가락 경로 재현'). D-08·D-13·D-52·D-53·D-54 고침, D-12 통과. 실기기에서는 다른 TalkBack 버전·삼성 TTS 만 보면 됩니다
     - D-15 남은 경로 '연결된 가족 → 그만두기 → 닫기 → 행으로 돌아옴'은 에뮬레이터 손가락 경로로 통과했습니다(12-17). 시트를 열 때 TalkBack 새 창 알림이 제목을 한 번 더 읽는 것은 받아들였습니다
     - D-10 키보드 3종, D-23 아이콘(Android 11 이하), D-36 성능, D-03 밝기, D-17·D-20 모션 체감, 스플래시 넘겨받기(Android 11 이하는 에뮬레이터가 없어 시험으로만 봄)
   - 에뮬레이터로 되는 것만 골라 확인하고, 고치면 PR.
2. 자녀 C6 200%(12-17 관찰): 재판정 결과 **고칠 것 없음**. 접힘이 글줄 경계에 있어(마지막 줄이 통째로 띠 아래) R-15 를 충족합니다(`docs/team/qa/evidence/2026-12-17-child-150-200/README.md`).
3. 1등 로드맵(`docs/plans/21`)의 공개 전 준비: 설 연휴 글 초안(01-18 주), 피처링 제안서 숫자 칸은 공개 뒤.
4. 출시 체크리스트 A10(그래픽)·A12(production 빌드)·A13(측정 틀)은 앞 단계가 끝나야 합니다(⏸).

### 오너 답 뒤
- `/join` 게시: 오너가 `{상호}`·`{문의 메일}` 값을 주면 `scripts/render-site.mjs` 로 렌더 → 총괄에 "무엇을, 어디에, 어떤 글로" 승인 요청 → 게시는 오너. 신청서 링크·서비스·보관 나라·감사 방식은 #358 로 채웠습니다.
- Play 본인 확인 승인 → 전화 인증 → 앱 만들기(U7) → 내부 테스트(G1) → 비공개 테스트 14일 → 프로덕션 신청.
- Supabase Pro → `db-push.sh production` dry-run 검토(A7) → 오너 실행(U6) → production 빌드(A12).

## 4. 일하는 절차

### 4.1 일 하나(코드)
1. `git worktree add -b <브랜치> .claude/worktrees/<이름> origin/main` — main 작업 트리는 건드리지 않습니다(`docs/team/OPERATING.md`에 오너의 커밋 안 된 수정이 있음).
2. 고치기 전에 실패하는 시험부터(`app/__tests__/`). UI는 확인할 화면 목록부터.
3. `cd app && npx tsc --noEmit && npx eslint <바꾼 파일> && npm test` 전체.
   - `npm test` 는 `__integration__`(로컬 Supabase 통합 시험)을 뺍니다. 그냥 `npx jest` 를 돌리면 그 9묶음이 실패로 잡힙니다.
   - **포커스·접근성 시험 함정**: RN jest 프리셋의 `AccessibilityInfo` 함수는 이미 목이라 `jest.spyOn` 이 같은 목을 돌려줍니다. 앞선 호출 기록이 남아 거짓 통과가 납니다(12-17 #365 에서 겪음). 스파이 직후 `spy.mockClear()` 를 하고, 고치기 전에 실패하는지 꼭 봅니다.
   - **애니메이션·네이티브 시험 요령(12-17 스플래시)**:
     - 프리셋에서 `useNativeDriver` 애니메이션은 바로 끝납니다. 진행 중을 보려면 `Animated.timing` 을 `{start: cb => …}` 로 잡아 두는 목을 씁니다(`__tests__/splash.test.tsx` 의 `heldTiming`).
     - 프리셋 뷰의 `measureInWindow` 는 모두 한 목(`@react-native/jest-preset/jest/MockNativeMethods`)입니다. 부른 횟수·돌려줄 값은 그것으로 다룹니다(`splashBigText.test.tsx`).
     - `Platform.OS`·`Platform.Version` 은 `Object.defineProperty(Platform, 'Version', {value: 30, configurable: true, writable: true})` 로 바꾸고 `afterEach` 에서 되돌립니다.
     - 네이티브 이벤트는 `DeviceEventEmitter.emit('이름', 값)` 으로 흉내 냅니다. Kotlin 쪽은 소스를 읽어 정규식으로 고정합니다(`splashRemoved.test.tsx`).
     - 실제 타이머 + `waitFor` 시험은 부하가 높으면 1초를 넘겨 깨집니다. 시각이 걸린 시험은 `jest.useFakeTimers()` 로 씁니다.
4. 코드 리뷰(크기별 레벨: S low · 버그·M medium · 구조 변경 high). 지적마다 고침/동의 안 함(이유 한 줄).
5. 화면을 바꿨으면 에뮬레이터 캡처를 `docs/team/qa/evidence/<날짜>-<이름>/`에 README와 함께 남기고, 대기열 행을 갱신합니다.
6. PR 본문: 목적·변경·검증·리뷰 결과·`## 결정`(있으면). CI 두 검사(check·deleted-files)가 통과하면 머지(`gh pr merge --merge`). 문서만 바꾼 PR은 `deleted-files`만 돕니다.
7. 끝난 작업 트리는 `~/.Trash/gahwa-worktrees-<날짜>/`로 옮기고 `git worktree prune`, 브랜치 삭제. 휴지통 비우기는 오너 몫. **주의: `gh pr merge --delete-branch`는 그 브랜치의 로컬 작업 트리까지 바로 지웁니다**(12-17 확인). 휴지통에 남기려면 머지 전에 옮기거나 `--delete-branch` 없이 머지합니다.

### 4.2 결정 기록
- 작업 PR은 `DECISIONS.md`를 고치지 않습니다. PR 본문 `## 결정` → 머지 뒤 `scripts/collect-decisions.sh <PR번호…>`로 결정 모음 PR(한 번에 하나).
  - 마지막 모음: #413(12-18, #412 까지). #400 은 PR 안에서 DECISIONS.md 에 직접 넣었으니 다시 모으지 않습니다. 그 뒤 `## 결정` 이 있는 PR 을 모읍니다.
  - 찾는 법: `gh pr list --state merged --search "merged:>=2026-12-17" --json number,body --jq '.[] | select(.body|test("(?m)^## 결정")) | .number'`. `--dry-run` 을 먼저 돌립니다.
- 진행 기록은 `.claude/progress.md`(gitignore, 로컬에만 있음 — 이 문서가 그 요약입니다).

### 4.3 에뮬레이터 확인(fake API)
- 도구와 자세한 절차는 `scripts/emu/README.md`(글자로 찾아 누르기 `adbui.py`, 연결 확인 화면 캡처 `p1c.sh`, 기본 상태로 `restore.sh`).
- SDK: `/opt/homebrew/share/android-commandlinetools`, AVD `gahwa_parent`, staging 앱 `com.bumojasik.app.staging`.
- 서버 없이 보려면 `app/src/lib/config.local.ts`(gitignore)에 `{API_MODE: 'fake', SUPABASE_URL: ''}`를 두고 Metro를 `--reset-cache`로 다시 띄웁니다. 확인 뒤 그 파일을 지웁니다. fake에서 연결 번호 `123456`이 통과합니다.
- Metro 포트를 바꿨으면 `adb reverse tcp:<포트> tcp:<포트>`와 앱 개발 설정(`debug_http_host`)을 맞춥니다.
- 끝나면 원래 상태로: `wm size 960x1920`, `font_scale 2.0`, 제스처 내비.
- 탭은 화면에 그 글자가 나온 뒤에만 보냅니다(번들 중에 보낸 탭이 런처의 다른 앱을 연 적이 있음).
- **`adb shell input text`는 터치 모드를 끕니다.** 그러면 목록이 포커스 칸으로 내려가고 버튼에 회색 포커스 면이 그려져 앱 버그처럼 보입니다. 판정용 캡처 전에는 화면 자판을 좌표로 누르거나 빈 곳을 한 번 탭합니다. `pm clear` 뒤 Metro 주소 다시 넣기, fake 자녀 인증번호 `246810`도 `scripts/emu/README.md` '겪은 일'에 있습니다.
- **3버튼 내비 확인(D-05)**: `adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton`. 끝나면 `…navbar.gestural` 로 되돌립니다(`restore.sh`).
  - 내비를 바꾸면 액티비티가 다시 만들어져 앱이 첫 화면으로 돌아갑니다. 바꾼 뒤 다시 들어갑니다.
  - 내비 높이: `adb shell dumpsys window | grep "type=navigationBars"` 의 frame(에뮬레이터 320×640 에서 3버튼 48dp·제스처 24dp). 앱은 inset 40 이상을 버튼 내비로 봅니다(D-49).
- **전환 장면 확인(D-22·D-50)**: 순간 장면은 캡처로 못 잡습니다. 이렇게 봅니다.
  - `adb shell screenrecord --time-limit 7 /sdcard/x.mp4` 를 띄우고 그 사이에 앱을 시작하거나 설정을 바꿉니다.
  - `ffmpeg -i x.mp4 -fps_mode passthrough f%03d.png` 로 바뀐 프레임만 뽑습니다.
  - 프레임 시각은 `ffprobe -show_entries frame=pts_time` 으로 봅니다.
  - 디버그 콜드 스타트의 검은 화면은 'Loading from Metro' 팝업 탓이라(1.1~1.4초) 판정할 수 없습니다. 스플래시·콜드 스타트는 아래 release 빌드로 봅니다.
  - 녹화 폴더를 다시 쓸 때는 앞 녹화의 프레임을 먼저 지웁니다. ffmpeg 는 새 장 수만큼만 덮어써 옛 프레임이 섞입니다(12-17 한 번 섞여 다시 봄).
- **staging release 빌드로 확인(D-22·D-36·D-55·D-56, 12-17)**:
  - 만들기: 작업 트리에서 `source scripts/env.sh && cd app/android && ./gradlew assembleStagingRelease -PreactNativeArchitectures=arm64-v8a`(20초~2.5분). `app/env/staging.env` 는 저장소에 있어 작업 트리에서도 됩니다(#397 뒤). production release 빌드는 권한 목록에서 막혀 있고 하지 않습니다.
  - 확인 전: `pm clear` 를 하면 디버그 앱의 개발 설정(Metro 주소)도 지워집니다. 먼저 `run-as` 로 `shared_prefs/com.bumojasik.app.staging_preferences.xml` 을 `/data/local/tmp/` 에 복사해 둡니다.
  - 설치·조건: `adb install -r <release apk>`, 비행기 모드(`cmd connectivity airplane-mode enable`), `pm clear` 로 새 설치 상태.
  - 콜드 스타트 녹화: `am force-stop` → `screenrecord` 시작 → `am start -W -n com.bumojasik.app.staging/com.bumojasik.app.MainActivity` → 위처럼 프레임 추출.
  - 가르는 법: staging 아이콘의 파란 'T' 배지는 시스템 스플래시에만 있습니다. 배지가 보이면 시스템 스플래시, 없으면 JS 덮개입니다. 배지 프레임 사이에 첫 화면(글자)이 끼면 D-56 재발입니다. 배지가 한 장 사라졌다 돌아오는 것은 staging 만의 깜빡임입니다(production 은 같은 그림).
  - 켜진 채 글자 크기 바꾸기·스플래시 도중 바꾸기(`am start` 뒤 0.8~1초에 `settings put system font_scale`)도 같은 방식으로 찍습니다. 다시 만들어졌는지는 `logcat -b events` 의 `wm_on_create_called`·`wm_on_destroy_called` 로 봅니다.
  - 끝나면: 디버그 APK 를 `adb install -r -d`(낮은 판 허용)로 다시 깔고, 개발 설정 파일을 `run-as` 로 되돌리고, 비행기 모드를 끕니다. `dumpsys package` 의 flags 에 `DEBUGGABLE` 이 있는지 봅니다.
- **가짜 API 로 '답이 쌓인' 자녀·어르신 화면 보기(12-18 N51)**: 확인용 작업 트리에서만 `selectApi.ts` 의 `createFakeApi()` 에 옵션을 넣습니다(커밋 금지).
  - 자녀: `{who: 'child', childLinked: true, consented: true, consentVersion: 'v6', parentTitle, latest, starter, history, month}`. 역할 고르기에서 '자녀 휴대폰이에요'를 누르면 로그인 없이 바로 앨범입니다.
  - 어르신 여럿·나누지 않음·연결 풀림은 `parents: [{title, latest, history, month, shared, connected}]` 로 만듭니다.
  - 상태를 바꾸면 앱을 `am force-stop` 뒤 다시 엽니다(가짜 API 는 앱을 시작할 때 만들어짐).
  - 에뮬레이터의 디버그 앱이 옛 네이티브면 새 JS 와 맞지 않습니다(12-18: #398 전 앱 + 새 JS → `hide` 인자 수 오류). 그때는 작업 트리에서 `source scripts/env.sh && cd app/android && ./gradlew assembleStagingDebug -PreactNativeArchitectures=arm64-v8a` 로 만들어 `adb install -r` 합니다(개발 설정은 남음).
- **첫 화면 접힘 맞추기(R-15, 12-18 N51·N53)**: 첫 화면 끝에서 글줄·요소가 '더 있음' 띠에 반쯤 걸치면 그 단위를 통째로 접힘 아래로 밉니다.
  - 계산은 `ui/ds/foldPush.ts`, 화면 쪽 훅은 `ui/ds/useFoldGap.tsx`(`onViewport`·`onBlock`·`onItem`/`onHeights`·`gapStyle`)입니다. 단위 위 여백(`marginTop`)으로 밉니다.
  - 단위 묶음(`onBlock`)은 스크롤 내용의 바로 아래 자식이어야 합니다. 단위 사이 간격은 부모 `gap` 대신 단위 위 여백으로 둡니다(높이만 쌓아 위치를 셈).
  - 한 화면보다 큰 단위는 밀지 않습니다. 큰 덩어리는 머리 부분 높이로 판단하게 나눕니다(미리보기 기기 틀).
  - 제목처럼 홀로 남으면 안 되는 단위는 glue 번호로 넘깁니다(다음 단위가 걸리면 제목째).
  - 접힘 기준: DsScreen 은 `onViewport`(본문 영역 − 띠 24 − 띠 아래 여백), 옛 `ui/Screen` 은 `onBodyArea` 에서 같은 셈을 화면이 합니다(`FamilyPreview`).
  - 시험은 `fireEvent(…, 'layout', …)` 로 높이를 넣고 `marginTop` 을 봅니다(`__tests__/childHome.test.tsx`·`familyPreview.test.tsx` 의 N53 묶음, `parentSettingsFold.test.tsx`).
  - 눌러서 펼치는 칸(확인 칸 등)이 있는 화면은 그 칸을 단위에서 빼고, 펼친 동안은 높이를 넘기지 않아 처음 정한 접힘을 둡니다. 민 자리는 번호가 아니라 단위 이름으로 붙입니다(끼어든 칸 때문에 번호가 한 번 어긋나 스크롤이 튀었음, #410 리뷰). 본보기는 `ParentSettings`.
- **Android 글자 배율은 float(12-18 N54)**: 130% 가 JS 에 `1.2999999523162842`, 115% 가 `1.149999976158142` 로 옵니다. 1.3 처럼 이진수로 딱 떨어지지 않는 문턱과 비교할 때는 `ui/bigText` `roundScale` 을 거칩니다(1.5·2.0 은 그대로 같음). 시험도 정확한 1.3 대신 이 값을 넣습니다(`__tests__/firstScreenReview.test.tsx` N54 묶음).
- **코스 홈 지금 행 자동 스크롤(12-18 N54)**: 단계를 마치면 기록이 위 화면이 닫히기 전에 바뀌어, 그 순간 잰 높이는 옛 값입니다. 판단은 `useAfterTransition` 이 돌 때까지 임시입니다. 시험에서 고정을 보려면 `AFTER_FOCUS_FALLBACK_MS` 만큼 기다린 뒤 봅니다(`__tests__/fiveStepsFollowup.test.tsx`).
- **디스크(12-18)**: 에뮬레이터는 디스크 여유가 모자라면 켜지지 않습니다(`Your device does not have enough disk space`). 빌드한 작업 트리는 휴지통으로 옮겨도 각 1.2~1.7GB 가 그대로 남으니, 휴지통 비우기는 오너께 부탁합니다.
- **에뮬레이터가 느릴 때(12-17)**:
  - 부팅이 끝나고 30초는 기다린 뒤 녹화합니다. 그 전에는 4~20장만 잡히고 앱 ANR 이 나기도 했습니다.
  - 'System UI isn't responding' 창은 BACK(= 기다리기)으로 닫습니다. 보고는 보내지 않습니다.
  - 1분 부하 30 이상에서 찍은 녹화는 프레임이 빠져 판정에 쓰지 않습니다.
  - `settings put global always_finish_activities 1`('활동 유지 안 함')은 바로 먹지 않았습니다(홈에서 돌아와도 onCreate 없음). 뒤에서 지워진 틀 경로는 다른 방법이 필요합니다.
- **글자 크기를 앱이 켜진 채 바꾸면 액티비티가 다시 만들어집니다**(`configChanges` 에 `fontScale` 없음). 큰 글자 확인을 '앱 종료 → 글자 크기 → 다시 시작'으로만 하면 이 경로를 놓칩니다(D-50).
- **모션 확인(D-17)은 글자 100%로** 봅니다. 200%는 P7 '본문 먼저' 배치라 도장이 처음부터 찍힌 채 나와 모션이 없습니다. 도장 색·글자 픽셀 수를 프레임마다 세면 시각이 나옵니다(`docs/team/qa/evidence/2026-12-17-d17-motion`).
- **TalkBack 확인(D-13·D-15, 12-17)**:
  - 켜기: `settings put secure enabled_accessibility_services com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService` + `settings put secure accessibility_enabled 1`. 끄기는 빈 값·0.
  - 처음 켜면 알림 권한 창이 뜹니다. 초록 테두리가 TalkBack 포커스이고, 녹화 프레임에서 그 위치·시각을 잽니다.
  - **켠 뒤에는 `uiautomator dump`/`events` 를 쓰지 않습니다.** TalkBack 이 멈췄다 다시 켜져 권한 창이 다시 뜨고, 포커스가 창의 첫 요소로 갑니다(앱 결함처럼 보임). 누를 좌표는 켜기 전에 재 둡니다.
  - `input tap`(주입)은 TalkBack 터치 탐색을 거치지 않습니다. 한 번이 곧 '누르기'이고 포커스는 안 옮겨집니다. `input keycombination`(Alt·Search+→)과 `sendevent` 로도 포커스를 못 옮겼습니다.
  - **손가락 경로 재현(D-52, 12-17)**: '버튼에 포커스 → 두 번 눌러 열기'를 이렇게 만듭니다.
    - `input keyevent KEYCODE_TAB`·`KEYCODE_DPAD_DOWN`(주입)으로 키보드 포커스를 옮기면 TalkBack 포커스가 따라갑니다. 녹화·캡처로 초록 테두리가 원하는 버튼에 왔는지 봅니다.
    - 그 버튼을 `input tap` 으로 누릅니다. 터치 모드로 돌아가며 열리고, TalkBack 의 마지막 포커스 = 그 버튼이라 손가락 경로와 같습니다.
    - 키보드(Enter)로 열지 않습니다. Android 입력 포커스가 창을 따라 움직여 손가락 경로와 달라집니다.
    - 닫기는 `input keyevent KEYCODE_BACK`.
    - 예: `docs/team/qa/evidence/2026-12-17-d52-modal-return/README.md`.
- **TalkBack 읽는 말을 글자로 보기(D-08·D-12, 12-17)**: 소리를 못 들어도 읽는 말을 확인할 수 있습니다.
  - 개발자 옵션 켜기: `settings put global development_settings_enabled 1`.
  - TalkBack 설정 열기: `am start -n com.google.android.marvin.talkback/com.android.talkback.TalkBackPreferencesActivity`.
  - Advanced settings → Developer settings → **Display speech output** 를 켭니다. 이 단계는 TalkBack 을 켜기 전에 `uiautomator` 로 눌러도 됩니다.
  - 그러면 TalkBack 이 읽는 말이 화면 아래 띠로 뜹니다. `screenrecord` 로 찍고, `ffmpeg -vf fps=4,crop=…` 로 아래쪽만 잘라 바뀐 프레임을 봅니다.
  - 말 시각: `dumpsys audio` 의 재생 기록에서 `usage=USAGE_ASSISTANCE_ACCESSIBILITY` 인 AudioTrack 의 started/stopped. 다음 말이 앞 말이 끝나고 수십 ms 안에 시작하면 줄 선 것이고, 앞 말이 원래 길이보다 짧으면 끊긴 것입니다. 이 기록은 짧게만 남으니 녹화 직후 바로 떠 둡니다.
  - **말 횟수**: `adb logcat -d -v time | grep "TTS dispatch"` — 읽을 때마다 한 줄, 언어(ko-kr·en-us)가 붙습니다. 그 시각의 녹화 프레임(아래 띠)으로 무슨 말인지 맞춥니다. 띠는 몇 초 남아 프레임만으로는 같은 말이 두 번인지 모릅니다.
  - '음성 출력 표시' 줄이 화면 맨 아래면 누르기가 빗나갈 수 있습니다. 끈 뒤 `uiautomator dump` 의 스위치 `checked` 로 확인합니다(TalkBack 꺼진 상태에서).
  - 말 속도: `settings put secure tts_default_rate 60`(느리게).
  - 끝나면 되돌립니다: Display speech output 끄기, `settings delete global development_settings_enabled`, `settings delete secure tts_default_rate`.
  - 한글은 `input text` 로 칠 수 없습니다. 확인할 때만 가짜 낱말을 영문으로 잠깐 바꾸고 커밋하지 않습니다(`fakeApi.ts`).
  - 배운 것: polite live region 알림은 300ms 뒤 포커스 이동에 밀려 사라집니다(D-08). `announceForAccessibility` 는 포커스 읽기를 뒤에 세웁니다(D-12).
- **TalkBack 창 되돌림(D-13·D-53, 12-17)**: 포커스 시각을 정할 때 꼭 알아 둘 동작입니다.
  - 별도 창(대화상자·시트, RN `Modal`)이 닫히면 TalkBack 이 아래 창에서 마지막으로 포커스했던 곳으로 되돌립니다. 닫히고 약 0.7~1.3초 뒤입니다(에뮬레이터).
  - 그 전에 앱이 보낸 포커스(`sendAccessibilityEvent(…, 'focus')`)는 **읽히기만 하고 덮입니다**. 그래서 300ms 복귀·600ms 토스트 포커스가 효과가 없었습니다.
  - 창이 열려 있는 동안 아래 창 요소로 보낸 포커스도 읽히기만 하고 자리 잡지 않습니다(D-13 코스 홈 제목).
  - 대응:
    - 연 버튼 없이 뜨는 창은 '돌아갈 곳이 마지막 포커스가 된 뒤'에 엽니다(`CheerDialog`, `lastFocusSent`).
    - 창이 닫힌 직후 포커스는 되돌림 뒤로 미룹니다(`ds/Toast` `TOAST_FOCUS_AFTER_MODAL_MS`).
    - 공용 복귀(`useModalFocus`)는 iOS 만 300ms 에 앱이 되돌립니다(VoiceOver 는 되돌림이 없음). Android 는 TalkBack 되돌림에 맡깁니다. 2초에 앱이 되돌리는 것은 열린 동안 연 버튼이 바뀐 경우와 부르는 쪽이 `returnFocusReplaced` 로 알린 경우뿐입니다(D-52, #390). 연 버튼은 열리는 그리기에서 적으므로, 누를 때 ref 에 손으로 넣어도 됩니다.
  - 새 창이 열릴 때 TalkBack 은 첫 포커스를 그리는 순서가 아니라 **위치**(맨 위)로 고릅니다. 시트 손잡이처럼 제목 위에 있는 요소는 화면 읽기에서 숨기거나 제목 뒤로 둡니다(D-54).
  - 확인은 '음성 출력 표시' 녹화에서 초록 테두리 위치와 읽는 말을 함께 봅니다. 테두리 없이 읽기만 했다면 포커스가 자리 잡지 않은 것입니다.
- **소리 확인(D-40, 12-17)**:
  - 무엇이 어느 스트림으로 나오는지: `dumpsys audio` 의 `AudioPlaybackConfiguration … usage=` 와 재생 기록(started/stopped 시각).
  - 벨소리 모드: `cmd audio set-ringer-mode NORMAL|SILENT|VIBRATE`.
  - 볼륨 키: `input keyevent KEYCODE_VOLUME_UP` 앞뒤로 `dumpsys audio` 의 STREAM_MUSIC 값을 비교합니다. 끝나면 되돌립니다.
  - 배경 음악은 공개 전이라 숨겨져 있습니다. 개발자 메뉴 '배경 음악 미리 듣기'(설정의 버전 줄 여러 번 탭)나 확인용 임시 수정으로 켭니다.
- **링크 인텐트(D-09)**: staging 디버그 빌드의 App Links 도메인은 자리표시 `applinks.invalid` 입니다. 그래서 `am start -d https://…/c#번호` 를 앱이 받지 않습니다. `pm set-app-links` 승인으로도 안 됐습니다. 실제 도메인 빌드에서 봅니다.
- **최근 앱 화면과 앱 수명(D-29)**: Android 10+ 은 최근 앱 화면을 열어도 앱을 일시정지하지 않습니다(`wm_on_top_resumed_lost_called` 만, RN AppState 는 active). 그래서 RN 에서는 창 포커스 `blur` 를 봐야 합니다. 밀어 끄면 stop → background 뒤 수십 ms 안에 프로세스가 죽습니다. 볼 때는 `adb logcat -b main,events -v time` 에서 `wm_on_*_called`·`am_kill`·`ReactNativeJS` 를 봅니다.
- **설정 바꾼 뒤 에뮬레이터를 끌 때**: `settings put` 직후 `adb emu kill` 하면 값이 저장되지 않아 다음 부팅에 글자 1.0 으로 뜬 적이 있습니다. 6~8초 기다리고 `adb shell sync` 뒤에 끕니다.
- **동작 줄이기**: RN 은 `transition_animation_scale` 을 봅니다(`animator_duration_scale` 아님).
- 무거운 일(에뮬레이터·전체 시험·헤드리스 브라우저) 전에 `uptime`을 봅니다. 1분 부하가 30을 넘으면 시작하지 않고, 팀당 한 번에 하나만 돌립니다. 끝나면 바로 끕니다(총괄 규칙).

### 4.4 총괄 정기 질문
- 총괄이 매시 20분 화면을 보고, 아침 08:30에 오너에게 보고합니다. 총괄 질문에는 "막힌 것이 있을 때만" 답하라는 경우가 많으니 본문 끝 지시를 따릅니다.

## 4.5 위임 규칙 (총괄 12-16·12-17)
1. **팀 내부 결정**: 추천안대로 진행하고 총괄에 알립니다.
2. **밖으로 나가는 일**: 게시·제출·사람에게 보내기·외부 서비스 설정이 해당합니다. 먼저 총괄에 "무엇을, 어디에, 어떤 글로"를 보내 승인을 받습니다. 카카오톡 1:1 요청은 오너가 보내고, 팀은 글만 준비합니다.
3. **오너만**: 로그인·비밀번호·인증번호, 결제·세금, 신분 서류, 오너만 아는 사실, 실기기 확인, 영구 삭제. 약관·방침 게시(운영자 정보 포함)와 DNS 레코드도 오너 몫입니다.
- Supabase staging·production 작업은 오너가 풀기 전까지 하지 않습니다(§2).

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
