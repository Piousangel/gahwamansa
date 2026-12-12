# 19. production.env 값 표와 출시 반영 순서 (12-12)

> 실행은 사용자(🔒). 비밀 값은 채팅·커밋에 붙이지 않는다. 이 문서는 "무엇을 어디에 넣나"만 정리한다. 절차 원본은 `docs/team/RELEASE.md` 8·9절.

## 1. `app/env/production.env` (gitignore, 사용자 맥)
| 키 | 값 | 상태 |
|---|---|---|
| APP_ENV / API_MODE | `production` / `real` | 확정 |
| SUPABASE_PROJECT_REF | 새 Pro 프로젝트 ref(소문자 20자) | ⏳ U4(Pro 결제 → 프로젝트 생성) |
| SUPABASE_URL | `https://<ref>.supabase.co` | ⏳ 같음 |
| SUPABASE_PUBLISHABLE_KEY | `sb_publishable_…`(대시보드 API 화면) | ⏳ 같음. secret 키는 넣지 않음 |
| KAKAO_NATIVE_APP_KEY | 예시 파일 값(앱 1653853 = production) | 확정 |
| GOOGLE_WEB_CLIENT_ID | 예시 파일 값 | 확정 |
| TERMS_URL | `https://gahwamansa.com/terms.html` | 확정(게시 뒤 열림) |
| PRIVACY_URL | **`https://gahwamansa.com/`** (방침은 `index.html`로 게시됨. 예시 파일의 `/privacy.html`은 틀린 안내라 고침) | 확정 |
| CONTACT_EMAIL | `help@gahwamansa.com` | 확정 |
| BIZ_NAME / BIZ_CEO | 행복가게 / 양현석 | 확정 |
| BIZ_REG_NO | `246-68-00659` | 확정 |
| BIZ_ADDRESS | 서울특별시 노원구 동일로 1000, 와이엔타워 1810호 (≤80자) | 확정 |

Play 콘솔 "개인정보처리방침 URL"도 같은 `https://gahwamansa.com/`를 쓴다. 이 한 곳이 다르면 앱·콘솔·사이트가 어긋난다(방침 P16 "5곳 일치").

## 2. 반영 순서 (앞 단계가 끝나야 다음)
1. 사이트 게시: `scripts/render-site.mjs`로 시행일 채워 렌더 → `gahwamansa-site` 푸시 → Pages·DNS. 앱(테스터 포함)보다 먼저.
2. production DB: `scripts/db-push.sh production`(main·깨끗한 트리·origin과 같은 커밋에서만). 0061·0067~0071이 한 번에 들어간다. 스키마 백업은 스크립트가 만든다. **앱 업로드보다 먼저.**
3. 반영 후 `get_today_content` 두 표지(`five_steps_supported`·`four_steps_supported`) 확인(RELEASE 8.0 ②).
4. 콘텐츠: 시드 SQL을 직접 실행하지 않는다. 사진이 생긴 뒤 `publish-content.mjs`로만(8.0 ⑥).
5. `source scripts/env.sh && scripts/build-production.sh` → aab → Play 내부 테스트 업로드.
6. 첫 업로드 뒤 앱 서명 키 SHA-1을 카카오·구글 production 설정에, SHA-256을 값 파일 `playSigningSha256`에 넣고 사이트를 다시 렌더(assetlinks.json).

## 3. 아직 사람 결정·작업이 필요한 곳
- Supabase Pro 결제(사용자), 운영 프로젝트 생성(같이), DB 비밀번호는 비밀번호 관리자에만.
- 카카오 production 앱에 앱 서명 키 해시 추가, 구글 Android 클라이언트(production) 생성, Firebase production 프로젝트(FCM).
- 카카오·구글 연결 끊기 메뉴 경로는 실제 화면 대조 필요(삭제 안내 4절).

## 결정
- PRIVACY_URL은 `/`(index.html)로 통일한다. 방침을 `privacy.html`로 따로 두지 않는다(링크 7곳이 이미 `index.html`을 가리킴).
