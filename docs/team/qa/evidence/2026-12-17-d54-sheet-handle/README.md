# 12-17 D-54 시트를 열면 TalkBack 포커스가 '시트 손잡이'에 머묾 (에뮬레이터)

- 에뮬레이터 gahwa_parent(API 35, 320×640dp·글자 200%·제스처 내비), TalkBack 15.0, staging 디버그 빌드 + Metro.
- 가짜 API. 자녀 홈에 가려고 `selectApi.ts` 를 잠깐 고쳤습니다(`childLinked`·`consented`·`consentVersion: 'v6'`·`parentTitle: '엄마'`). 확인 뒤 되돌렸습니다. 가짜 모드의 '카카오 로그인'은 네이티브 SDK 를 부르지 않습니다(`realApi` 만 부름).
- 읽는 말: TalkBack 개발자 설정 **Display speech output**. 초록 테두리 = TalkBack 포커스. 방법은 HANDOFF §4.3.
- 흐름: TalkBack 을 켠 채 자녀 홈 '응원 보내기' → 시트가 열리고 7초 기다림 → 뒤로(닫기).
- 같은 절차를 고치기 전 코드(`Sheet.tsx` 만 main 으로)와 고친 코드로 한 번씩 녹화했습니다. 사진은 녹화 프레임 12장, 왼쪽 위부터 시간 순서입니다.

## 판정
| 파일 | 상황 | 읽는 말(순서) | 포커스 |
|---|---|---|---|
| `1-before.png` | 고치기 전 | '어떤 말을 보낼까요?'(두 번) → '테스트 가화만사성' → '시트 손잡이. Button. 두 번 누르면 닫혀요' | **결함.** 열리자마자 맨 위 손잡이 줄로 가서 닫을 때까지 머묾. 앱이 제목으로 보낸 포커스는 읽히기만 함 |
| `2-after.png` | 고친 뒤 | '어떤 말을 보낼까요?' → 'keyboard hidden' → '테스트 가화만사성' → '어떤 말을 보낼까요?. Heading' | **통과.** 열리면 제목 '어떤 말을 보낼까요?'로 가서 닫을 때까지 머묾(R12). 닫으면 아래 창 마지막 포커스로 되돌림 |

- '테스트 가화만사성'(앱 이름)·'keyboard hidden' 은 창이 바뀔 때 TalkBack 이 읽는 말입니다. 앱이 보내는 말이 아닙니다.
- 제목은 여전히 두 번 읽힙니다(새 창 알림 + 제목 포커스). D-52 로 따로 남깁니다.

## 원인
- gorhom 은 손잡이를 맨 뒤에 그리고 `column-reverse` 로 위에 보입니다. 그리는 순서는 '제목 → 닫기 → 내용 → 손잡이'입니다(DECISIONS QA-2 M2).
- 그런데 TalkBack 은 새 창의 첫 포커스를 그리는 순서가 아니라 **위치**로 고릅니다. 맨 위인 손잡이가 첫 포커스가 되었습니다.
- 앱이 `onShow` 에 보낸 제목 포커스는 그보다 먼저라 읽히기만 하고 덮였습니다(#378·#379 와 같은 '창이 바뀌는 동안 보낸 포커스' 문제).

## 고친 것
- `ds/Sheet` 손잡이: 칸이 하나인 시트는 손잡이를 화면 읽기에서 숨깁니다(`accessible={false}`·`importantForAccessibility="no-hide-descendants"`·`accessibilityElementsHidden`).
- 숨기기 전 손잡이는 '두 번 누르면 닫혀요' 버튼이었습니다. 제목 바로 뒤 X(닫기)·뒤로와 같은 일이라 빠지는 기능이 없습니다.
- 여러 칸 시트의 손잡이는 조절 막대로 남깁니다. 크기를 바꿀 길이 거기뿐입니다. 지금 여러 칸 시트는 없습니다(모든 시트가 `'content'` 한 칸).
- 시험:
  - `__tests__/sheetDrag.test.tsx` 'D-54: 칸이 하나면 손잡이는 화면 읽기에서 숨는다'.
  - `__tests__/cheerSheetV4.test.tsx` '시트 머리'.
  - 고치기 전 코드에서 둘 다 실패했습니다.
- 버린 안:
  - 열림 포커스를 TalkBack 첫 포커스 뒤로 미루기: '손잡이 → 제목'으로 포커스가 한 번 튀고 읽는 말이 늘어납니다.
  - RN `experimental_accessibilityOrder` 로 손잡이를 맨 뒤로: 네이티브 기능 플래그(`enableAccessibilityOrder`, 기본 꺼짐)를 켜야 하는 실험 기능입니다.
  - gorhom `handleComponent=null` + 내용 안 손잡이: 스크롤 중 손잡이 끌기가 막힙니다(DECISIONS QA-2 M2).
