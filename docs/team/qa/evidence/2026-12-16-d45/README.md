# D-45 증거(12-16) — 첫 화면 질문 줄바꿈

에뮬레이터 gahwa_parent(Android 15), 320×640dp·글자 200%, staging 디버그 앱(Metro).

| 파일 | 왼쪽 | 오른쪽 |
|---|---|---|
| 01-b200-before-after.png | 고치기 전: "이 휴대폰은 누구 / 거예요?" | 고친 뒤: "이 휴대폰은 / 누구 거예요?" |

## Maestro 정규식 대조(실행 대신)

이 컴퓨터에 Java가 없어 Maestro는 돌리지 못했다. 고친 앱의 화면 트리(uiautomator dump)에서 질문 글자를 꺼내 대조했다.

- 화면 글자(content-desc): `'이 휴대폰은 누구\xa0거예요?'`
- 새 정규식 `이 휴대폰은 누구.거예요\?` → 일치
- 옛 정규식 `이 휴대폰은 누구 거예요\?` → 불일치(그대로 두면 공용 흐름 wait-first-screen 이 첫 화면을 못 찾는다)

Java 가 생기면 `maestro test app/e2e/common/wait-first-screen.yaml` 로 한 번 확인한다.
