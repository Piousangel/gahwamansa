# #315 과제 77·83·84 — QA-2 기기·접근성 증거 (2026-12-02)

- 브랜치 `chore/queue-77-83-84` @ `ce9519f0`
- 기기: emulator-5556 `gahwa_small`(API 35, `-read-only`, 창 없음). S25는 건드리지 않았다.
  - 시작 때 1080×2340, density 440, 글자 1.0, 제스처 내비게이션.
  - 맥 부하 1분 평균: 00:34에 26~38이었다. 00:42에 13.6으로 내려간 뒤 시작했고, 찍는 동안은 12~20이었다.
- 앱: 기존 stagingDebug APK에 JS는 이 브랜치 Metro **8092**에서 받았다.
  - `debug_http_host=localhost:8092`와 `adb reverse tcp:8092`를 썼다. 8081·8091은 건드리지 않았다.
- **임시 상태** (커밋하지 않았고 끝난 뒤 모두 되돌렸다)
  - `config.local.ts`: 예시 파일을 복사했다(`API_MODE: 'fake'`).
  - `App.tsx`: `createFakeApi({linked: true, consented: true, completedSteps: ['photo','question','hangul'], familyDates: ['2026-11-12','2026-11-20'], accountTag: 'qa-<시각>'})`로 띄우고 `restore`를 켰다.
  - `CourseHome`: 내용이 오면 한 번만 P7로 가게 했다.
- 크기
  - `p100` = 360×640dp, 글자 100% (`wm size 990x1760`)
  - `b200` = 320×640dp, 글자 200% (`wm size 880x1760`, `font_scale 2.0`)
- 끝난 뒤 되돌린 것
  - `wm size`·`wm density`를 reset했다(1080×2340·440). `font_scale`은 1.0으로 돌렸다.
  - 내비게이션은 gestural로 돌렸다. 3버튼은 잠깐 켰다가 껐다.
  - reverse를 지우고 에뮬레이터·Metro 8092를 껐다.

## 84 FamilyPreview '더 있음' 띠 (P7 그달 한 줄 → 미리보기)

| 파일 | 내용 | 결과 |
|---|---|---|
| p100-01-preview-first | 100% 첫 화면 | 아래에 ds 띠(paperSoft·윗선·아래 화살표)가 있고 옛 28 흐림은 없다 ✅. **띠가 시스템 제스처 막대 밑에 깔린다**(화살표에 막대가 겹친다, 아래 M1) |
| p100-02-preview-end | 끝까지 스크롤 | 띠가 사라진다. 본문 끝에 [그만 보여 주기]/[이대로 둘게요] 같은 무게 두 버튼이 있다 ✅(#309 M1 결정 위치 그대로) |
| p100-03-stop-confirm | [그만 보여 주기] → 확인 칸 | showRange가 칸을 창 안으로 올린다. 다만 **칸 아래 테두리·여백이 띠 밑으로 잘리고 띠가 다시 나온다**(아래 L1) |
| p100-04-stop-confirm-end | 손으로 조금 더 내림 | 칸 전체가 보인다. 띠는 사라진다 |
| p100-05-stopped | 확인 → 철회 | 결과 한 줄 + '보여 주지 않는 중' + 하단 [알겠어요]. 본문이 넘쳐 띠는 Dock 위에 있고 제스처 막대와 겹치지 않는다 ✅ |
| b200-01-preview-first | 200% 첫 화면 | 띠가 보인다 ✅. 100%와 같이 제스처 막대와 겹친다(M1) |
| b200-02-preview-end | 200% 끝 | 띠가 사라지고 두 버튼이 보인다 ✅ |
| b200-03-stop-confirm | 200% 확인 칸 | 칸이 창보다 커서 위쪽 맞춤이다(#298 규칙). 띠가 있어 아래에 더 있다는 것이 보인다 ✅ |
| p100-11-preview-first-3button | 3버튼 내비게이션(잠깐 켬) | **◀ ● ■ 버튼이 띠 위에 겹쳐 화살표 대부분이 가린다**(M1) |

## 설정 경로 미리보기 (회귀)

| 파일 | 내용 | 결과 |
|---|---|---|
| p100-06-settings-preview-first | 설정 → 미리보기 | 하단 [알겠어요] Dock 위에 띠가 있다. 예전 흐림 대신 띠로 바뀌었고, 내용·버튼·순서는 같다 ✅ |
| p100-07-settings-preview-end | 끝까지 | 띠가 사라진다 ✅ |

## 77 P16 연결된 가족 '그만 보여 주기'

| 파일 | 내용 | 결과 |
|---|---|---|
| p100-08-p16 | 설정 → 연결된 가족 | 가족 2명. [그만두기] 행이 있다 |
| p100-09-p16-sheet | [그만두기] 시트 | '무엇을 할까요?' · [그만 보여 주기]/[모두 지우기]/[닫기]. 이전과 같다(P16에는 확인 칸이 없고 시트에서 바로 실행) ✅ |
| p100-10-p16-stopped | [그만 보여 주기] | 시트가 닫힌다. 같은 화면에 초록 결과 한 줄('이제 고르신 답은 가족에게 안 보여요…')이 나오고 연결 2명은 그대로다. 화면 이동은 없다 ✅ |

- 코드도 확인했다. `withdrawConsent()`를 `stopSharing(api)`로 바꾼 것만 다르다.
  - `track`은 기다리지 않고 실패를 삼키므로(`.catch(() => {})`) 결과 표시·오류 경로는 같다.

## 판정 메모

- **M1 '더 있음' 띠가 시스템 내비게이션 밑에 깔린다**
  - 범위: Q13(그달 한 줄에서 온 미리보기)처럼 하단 Dock이 없는 화면만 해당한다.
  - 원인: 옛 `ui/Screen`은 Dock이 없으면 아래 안전 영역(`insets.bottom`)을 ScrollView 내용 여백으로만 준다. 그래서 스크롤 밖 띠(24dp)가 화면 맨 아래, 내비게이션 영역 안에 놓인다.
  - 결과: 제스처 모드에서는 막대가 화살표에 겹친다. 3버튼 모드에서는 버튼이 띠 대부분을 덮는다.
  - 이 PR의 목적('아래 더 있음'을 분명히)이 하필 이 경로에서 약해진다. 예전 흐림도 같은 자리였지만 띠는 실제 막대 영역과 겹친다.
  - 제안: Dock이 없을 때 띠 아래에 `insets.bottom`을 더한다(띠 래퍼 paddingBottom). 시험에서 띠 래퍼의 아래 여백을 단언한다.
- **L1 확인 칸 showRange가 띠 높이만큼 덜 올린다**
  - 순서: 끝까지 내린 상태(띠 없음, 창 = V)에서 칸을 연다 → showRange가 V 기준으로 `to - V + 12`만큼 스크롤한다 → 내용이 늘어 띠가 다시 나온다 → 창이 V−24로 줄어 칸 아래 약 12dp가 띠 밑에 깔린다.
  - 버튼은 다 보이고 손으로 조금 내리면 닿는다.
  - jest 시험은 layout을 손으로 넣어 이 순서를 재현하지 않는다.
- L2 R-15 접힘선: 이 화면은 FoldStack을 쓰지 않아 첫 화면 끝에서 줄이 반쯤 잘린다(p100-01 '사진과 자판으로…'). 이 PR 전부터 있었다(띠와 무관).

## 확인

- `tsc --noEmit` 0
- `eslint .` 오류 0(경고 217)
- `npm test`(통합 제외, `caffeinate -i -s`) 181 묶음 / 2105건 통과
- 일부러 깨기 3건은 모두 잡혔고 되돌렸다.
  - ① P16을 `api.withdrawConsent()` 직접 호출로 되돌림 → parentFamily 1건 실패.
  - ② `moreBand` prop 제거 → monthPreview 200% 시험 1건 실패.
  - ③ `stopSharing`이 `consent_revoked`를 두 번 보냄 → 설정·Q13·P16 3건 실패.

## 재확인 r2 — `c377e6cb` (M1·L1 반영, 공용 Screen·DsScreen 변경) (2026-12-02 01:09~01:20)

- 조건은 위와 같다. 같은 APK·fake·Metro 8092를 썼다.
- 맥 부하 1분 평균은 시작 때 5.4~17.7, 찍는 동안 12~17이었다.
- 임시 변경은 모두 되돌렸다.
  - Q13용: App.tsx·CourseHome은 위와 같다.
  - 자녀 화면용: App.tsx `role="child" restore={false}`.
  - 비교 한 장: DsScreen `onViewport`에서 `bandInset`만 잠깐 뺐다.
- 끝난 뒤
  - size·density를 reset했고 font_scale 1.0, 내비게이션 gestural을 확인했다.
  - reverse를 지우고 에뮬레이터·Metro를 껐다.

| 파일 | 내용 | 결과 |
|---|---|---|
| r2-p100-21-preview-gesture | Q13 미리보기, 제스처 | 띠가 제스처 막대 **위**에 놓인다. 아래에 inset 여백이 있다 ✅ (M1 해결) |
| r2-p100-24-preview-3button | Q13 미리보기, 3버튼 | 띠가 ◀●■ 막대 **위**에 놓인다 ✅ (M1 해결) |
| r2-p100-22-stop-confirm-gesture | 끝까지 내린 뒤 [그만 보여 주기] → 확인 칸 | **칸의 [그만 보여 주기] 아래쪽 약 12dp가 띠 밑에 가린다**(버튼 1485~1628px 중 아래가 잘림). r1보다 더 가린다(아래 M2) |
| r2-p100-23-stop-confirm-gesture-end | 손으로 내림 | 약 110px(40dp) 더 내려가야 칸 끝이 보인다 |
| r2-p100-25-stop-confirm-3button | 같은 동작, 3버튼 | **[그만 보여 주기] 버튼 글자가 반쯤 잘린다**(버튼 1485~1562px만 보임). 띠 + 3버튼 inset(48dp)만큼 가린다(M2) |
| r2-b200-26-p1-first | P1 첫 화면 200% | 넘치지 않아 띠가 없다. 접힘·배치가 그대로다 ✅ |
| r2-b200-27-c0b-nokb | C0-b 이메일 200% | Dock에 [인증번호 받기]가 있다. 띠는 Dock 위에 있다 ✅ |
| r2-b200-28-c0b-kb | C0-b 자판 열림 200% | 320×640 200%에서는 Dock이 풀리지 않는다(40% 안). 띠는 Dock 위, 여백 0 ✅. 자판 위 빈 띠 여백은 이 크기에서 재현되지 않았다(아래 L3) |
| r2-b200-30-child-album-tabs | 자녀 앨범(하단 탭 안) | 탭 막대 위에 덧붙는 여백이 없다 ✅ |
| r2-b200-31-child-settings-first | ChildSettings(Dock 없는 DsScreen) 200% | 띠가 제스처 막대 위에 놓인다 ✅. 접힘: '계정' 카드는 접힘 아래로 내려간다 |
| r2-b200-33-child-settings-first-old-fold | 비교: 접힘 창에서 `bandInset`을 빼지 않은 것 | 31과 **같다**. 접힘 회귀가 없다. 카드 윗부분 흰 줄(약 7dp)은 원래 있던 것이다 |
| r2-b200-32-child-settings-end | ChildSettings 끝 | 띠가 사라진다 ✅ |

### r2 판정 메모

- **M1 해결**: 제스처·3버튼 모두에서 띠가 내비게이션 위에 놓인다.
  - 하단 탭 안 화면·Dock 있는 화면에는 여백이 붙지 않는다(코드·캡처 모두).
  - `moreBand`를 쓰는 곳은 DsScreen 전체와 FamilyPreview뿐이다. 다른 옛 Screen 화면(흐림)은 `bandInset`·showRange 새 경로를 타지 않는다.
- **M2 (L1 미해결 → 악화) 확인 칸 showRange가 띠 자리를 빼지 못한다**
  - 기기에서는 칸의 onLayout(showRange)보다 ScrollView `onContentSizeChange`가 먼저 와서 `box.content`가 이미 커져 있다.
  - 그러면 `content - rawView - y > 4`라 `bandHidden=false`로 판정한다. 그런데 띠는 아직 그려지지 않았다(`more` state가 다음 렌더). 그래서 창을 줄이지 않고 맞춘다.
  - 그 뒤 띠가 나오면서 창이 '띠 24 + inset'만큼 줄어든다. 제스처에서는 약 40dp, 3버튼에서는 약 64dp가 가린다.
  - 3버튼에서는 결정 버튼 글자가 반쯤 잘린다(R-19 '잘림 없음'). r1의 L1(약 12dp, 테두리만)보다 커져서 M으로 올린다.
  - jest 시험(L1)은 content를 바꾸지 않은 채 showRange를 불러 이 순서를 재현하지 못한다.
  - 제안: 띠가 **실제로 그려졌는지**를 ref로 들고(`more` state를 ref에 반영) 그 값으로 판정한다. 또는 띠 래퍼 onLayout에서 마지막 showRange 범위를 한 번 다시 맞춘다. 시험은 `contentSizeChange`(칸만큼 증가) → 칸 `layout` 순서로 쏜다.
- **L3 자판 열림 + Dock 풀림(`dockReleaseOnKeyboard`)에서 `bandInset`이 남는다(코드)**
  - `useMoreBandInset(!!dock && !undock)`은 자판이 열려 Dock이 풀린 C0-b에서 `insets.bottom`을 띠 아래에 붙인다. 이때 내비게이션은 자판 밑이다.
  - DsScreen의 Dock 여백은 이미 `kb > 0 ? 0 : insets.bottom`으로 처리한다.
  - 320×640 200%에서는 Dock이 풀리지 않아 기기 재현은 못 했다(r2-b200-28).
  - 제안: `useMoreBandInset(hasBottom || kb > 0)`처럼 자판 높이를 함께 본다.

### r2 확인

- `tsc --noEmit` 0
- `eslint .` 오류 0 / 경고 217
- `npm test`(통합 제외, `caffeinate -i -s`) 183 묶음 / 2114건 통과
- 일부러 깨기 2건 모두 잡혔고 되돌렸다.
  - 탭 안 판정 제거 → 탭 시험 실패.
  - showRange 띠 자리 빼기 제거 → L1 시험 실패.

## 재확인 r3 — `7e356f0b` + main(`origin/main` 합친 상태) (2026-12-12 20:39~20:44)

- 기기: `gahwa_parent`(Pixel 7, API 35), density 480, staging debug APK, fake, Metro 8092.
  - p100: `wm size 1080x1920`, font_scale 1.0 → 360×640dp 100%
  - b200: `wm size 960x1920`, font_scale 2.0 → 320×640dp 200%
- 코드: `chore/queue-77-83-84`(7e356f0b)에 `origin/main`을 합친 로컬 가지. 머지 뒤 모습과 같게 봤다.
- 임시 변경(커밋하지 않고 되돌림)
  - App.tsx: `createFakeApi({linked: true, consented: true, consentVersion: 'v6', completedSteps: ['photo', 'recall', 'question'], familyDates: [...]})`
  - config.local.ts: example 복사본(API_MODE fake). 끝난 뒤 지웠다.
- P7 진입: 코스 홈 [오늘은 여기까지 할게요] → P7 → 그달 한 줄 → 미리보기(Dock 없음). r2처럼 CourseHome을 고치지 않았다.
  - 한 달 한 번 표시라 크기·내비를 바꿀 때마다 `accountTag`를 바꿔 다시 들어갔다.
- 맥 부하 1분 평균은 찍는 동안 약 3~16이었다.
- 끝난 뒤: font_scale 2.0·960x1920·gestural(시작 때 이 에뮬레이터 상태)로 돌려 두었다.

| 파일 | 내용 | 결과 |
|---|---|---|
| r3-p100-41-preview-gesture | Q13 미리보기 첫 화면, 제스처 | 띠가 제스처 막대 위 ✅ (M1 유지) |
| r3-p100-42-stop-confirm-gesture | 끝까지 내림(띠 없음) → [그만 보여 주기] 한 번 → 확인 칸 | 칸 아래 테두리 1740px, 띠 1776px부터. **두 버튼과 칸 끝이 모두 띠 위에 보인다** ✅ (M2 해결) |
| r3-p100-43-preview-3button | 같은 화면, 3버튼 | 띠(1704~1776px)가 ◀●■ 막대 위 ✅ |
| r3-p100-44-stop-confirm-3button | 같은 동작, 3버튼 | 칸 끝 1668px, 띠 1704px부터. **버튼 글자 잘림 없음** ✅ (M2 해결. r2-p100-25에서는 글자가 반쯤 잘렸다) |
| r3-b200-45-preview-end | 200% 끝까지 내림 | 두 버튼이 본문 끝에 있고 띠가 사라진다 ✅ |
| r3-b200-46-stop-confirm-top | 200% 확인 칸 | 칸이 창보다 커서 위쪽 맞춤. [닫기]가 보이고 [그만 보여 주기]는 띠 아래(내려서 닿음). r1 b200-03과 같은 설계 동작 ✅ |

### r3 판정 메모

- **M2 해결**: 기기 순서(내용 크기 변경 → 칸 배치 → 띠 배치)에서도 칸 끝이 띠 위에서 멈춘다. 제스처·3버튼 모두.
- **L3 반영(코드)**: DsScreen이 `useMoreBandInset(!!dock && !undock, kb > 0)`을 넘긴다. 자판이 열리면 띠 아래 여백 0.
  - 320×640 200%에서는 Dock이 풀리지 않아 r2처럼 기기 재현은 하지 않았다.
- 설정 경로 미리보기는 [알겠어요] Dock만 있고 결정 버튼이 없다(설계 그대로, 회귀 없음).
- #315 범위 밖 관찰(별도 건): 200% P1 번호 입력은 R-15로 2번째 키 줄을 접힘 아래로 민다. 그래서 첫 화면에 1·2·3 줄만 보이고, 옛 Screen 흐림이라 '더 있음' 표시가 거의 보이지 않는다. DsScreen 이전 때 띠로 바꾸면 풀린다.

### r3 확인

- `tsc --noEmit` 0 (main 합친 상태)
- jest 4 묶음(screenMoreBandInset·monthPreview·consentFlow·parentFamily) 52/52 통과
- 일부러 깨기 1건: `bandHidden` 판정을 옛 식(`content - rawView - y > 4`)으로 되돌림 → 'M2: 끝까지 내린 뒤 칸이 생기는 기기 순서…' 시험 1건 실패. 되돌렸다.
- 전체 시험·eslint는 이 가지 CI에 맡겼다.
