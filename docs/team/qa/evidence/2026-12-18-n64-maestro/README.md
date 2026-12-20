# N64 Maestro 필수 5흐름 재실행 + D-65·D-66 수정 (2026-12-18~20)

에뮬레이터 `gahwa_parent`(Android 15, 제스처 내비)에서 최신 `stagingDebug` 빌드(arm64-v8a)와 가짜 API(`API_MODE: 'fake'`)로 내부 테스트 완료 기준 S2(필수 5흐름: F1·F2·F5·F6·F9)를 재실행했습니다.

## 1. 흐름 갱신과 발견 결함(1번, 고치기 전 320×640 200%)

11-25 초록 뒤 처음 다시 돌렸더니 5흐름이 모두 낡은 전제로 실패했습니다(코스 4단계 떠올리기 미반영, 동의 '좋아요' → '보여 줄게요', P2 '고른' → '고르신', R-15 접힘 맞춤으로 첫 화면 밖으로 밀린 요소, 큰 Dock 위 75% 끌기 시작점).

흐름을 현행 4단계·문구·`edge-scroll`(62% 시작)·`scroll-to-id`로 맞춘 1차 실행(12-18 320×640 200%, 5/5 통과) 캡처를 훑다 앱 결함 2건을 찾았습니다(1번 왼쪽·오른쪽):

- **D-66(왼쪽 `f1-recall`)**: ② 떠올려 보기 200%에서 첫 카드를 누르자 `'✓ 고르셨어요'`가 아래 줄로 붙으며 카드가 커졌고, `Choice`가 접힘 밀기를 다시 계산하면서 방금 누른 카드가 접힘선 밖으로 통째로 밀려 사라졌습니다(Dock `[이걸로 할게요]`만 파랗게 활성화되고 본문 아래가 빔).
- **D-65(오른쪽 `f1-p5`)**: ③ 둘 중 고르기 200%에서 고른 뒤 `'✓ 고르셨어요'`가 답 옆에 붙어 320×640 폭에서 답 칸이 좁아졌고, `"봄"`이 한 글자 조각으로 잘렸습니다(② 떠올리기는 `tagBelow={large}`로 아래 줄이었는데 `QuestionStep`은 빠져 있었음).

## 2. 고친 것

- **D-65(`app/src/features/course/QuestionStep.tsx`)**: `Choice`에 `tagBelow={large}`(150% 이상)를 넣어 고른 표시 `'✓ 고르셨어요'`를 답 아래 줄에 둡니다.
- **D-66(`app/src/ui/ds/Choice.tsx`)**: 처음 누른 순간의 접힘 밀기(`push`)를 그대로 유지해(`held`), 카드를 고른 뒤 카드가 커져도 방금 누른 카드가 접힘선 밖으로 튀지 않게 했습니다(② 떠올리기·③ 고르기·⑤·자녀 호칭 고르기 공통).
- **회귀 시험(`app/__tests__/fiveStepsOn.test.tsx`)**: 두 결함을 먼저 실패 시험으로 재현한 뒤 고쳐 고정했습니다.
- **Maestro 흐름(`app/e2e/`)**: 필수 5흐름(`f1`·`f2`·`f6`·`f9`), 공용 조각(`parent-connect`·`child-linked-home`·`edge-scroll`·`scroll-to-id`), 주석(`audit/common-200`·`app/e2e/README.md`)을 현행 4단계·문구·접힘에 맞췄습니다.

## 3. 고친 뒤 재실행 결과(12-20, D-65·D-66 반영 후)

- **2번(320×640 200%, 고친 뒤 `f1-recall`·`f1-p5`)**:
  - `f1-recall`(왼쪽): `"그늘"` 카드를 눌러도 그 자리에 남아 있습니다(밀려 사라지지 않음).
  - `f1-p5`(오른쪽): `"봄"` 전체가 한 줄에 보이고, `"✓ 고르셨어요"`가 아래 줄에 깔끔하게 놓입니다.
- **3번(320×640 200% 전체 5흐름 주요 장면)**: `f1-p3-1of4`, `f2-recall-skip`, `f5-c4`, `f6-p8`, `f9-p10` — **5/5 통과(13분 17초, 앱 ANR·크래시 0)**.
- **4번(360×780 100% 전체 5흐름 주요 장면)**: `f1-recall`, `f1-p5`, `f2-p7-unlinked`, `f6-p8`, `f9-p9` — **5/5 통과(9분 33초, 앱 ANR·크래시 0)**.

## 4. 검증

- `npx tsc --noEmit`: 오류 0
- `npx eslint src/features/course/QuestionStep.tsx src/ui/ds/Choice.tsx __tests__/fiveStepsOn.test.tsx`: 오류 0, 경고 3(기존 `QuestionStep.tsx` `no-restricted-imports`와 동일)
- `npm test`: 198묶음 2,368건 통과(새 시험 2건 포함)
- `gradlew assembleStagingDebug -PreactNativeArchitectures=arm64-v8a`: 빌드 성공
- Maestro 필수 5흐름(`app/e2e/run.sh`, 기본 포트 8081):
  - `DP_SIZE=320x640 FONT_SCALE=2.0`: 5/5 통과(13분 17초, ANR·크래시 0)
  - `DP_SIZE=360x780 FONT_SCALE=1.0`: 5/5 통과(9분 33초, ANR·크래시 0)
- `audit/` 감사 흐름 21개는 S2 범위 밖이라 이번에 다시 돌리지 않았습니다(`app/e2e/README.md`에 기록).
