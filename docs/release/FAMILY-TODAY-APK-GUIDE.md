# 오늘 당장 가족 1~2쌍 Android 실기기 RC APK 빌드·설치 가이드

> **대상**: 오너·모바일 리드·가족 1~2쌍 실기기 체험 진행자  
> **기준 저장소**: `Piousangel/gahwamansa` (`main` 최신 기준, `scripts/build-staging.sh` · `app/env/staging.env` · `docs/team/RELEASE.md` · `docs/team/dev-server-notes.md §18E`)  
> **정적 점검 확인**: `bash -n scripts/build-staging.sh` PASS · 필수 환경 파일(`app/env/staging.env`, `scripts/env.sh`, `app/scripts/appEnv.js`) 존재 확인

---

## 0. 절대 안전 경계 (운영 DB 0접촉)

1. **운영(`production`) DB·Supabase·Play Console 0접촉**
   - 본 가이드는 **로컬 무백엔드(`API_MODE=fake`)** 또는 **Staging 전용 Supabase(`eigocuecmaapxnmhttwj`)**만 사용합니다.
   - `scripts/build-production.sh`, `scripts/db-push.sh production`, `app/env/production.env`는 **절대 실행·수정하지 않습니다**.
2. **패키지·앱 이름 분리 확인**
   - Staging APK 패키지 ID: `com.bumojasik.app.staging`
   - Staging 앱 표시 이름: **테스트 가화만사성** (배지 `T` 아이콘)
   - Production 패키지(`com.bumojasik.app`)와 패키지는 다르지만, **현재 `app/env/staging.env`의 `KAKAO_NATIVE_APP_KEY`가 production과 동일**하므로(`docs/team/RELEASE.md` §6 주의), **한 기기에 production 앱과 staging 앱을 동시에 설치하지 마세요**(카카오 웹 로그인 `kakao{키}://oauth` 복귀 충돌 방지).
3. **공개 값 전용 원칙**
   - `app/env/staging.env`에는 공개 값(`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `KAKAO_NATIVE_APP_KEY`, `GOOGLE_WEB_CLIENT_ID`)만 넣습니다. `SECRET`, `SERVICE_ROLE`, `PASSWORD`, `sb_secret_` 값은 `app/scripts/appEnv.js`가 빌드 단계에서 즉시 차단합니다.
4. **기기 안전·개인정보 최소화**
   - 체험 중 실제 가족 이름·이메일·전화번호가 보이는 화면은 외부 캡처에서 제외합니다.
   - 앱 속 옛날 사진은 **AI가 만든 그림·실제 장소가 아니에요** 고지를 유지합니다.

---

## 1. 사전 준비 (빌드 맥에서 1회 확인)

```bash
# 1) 저장소 루트에서 JDK 17 · Android SDK 경로 로드
source scripts/env.sh

# 2) build-staging.sh 문법 및 필수 파일 확인
bash -n scripts/build-staging.sh
ls -la scripts/build-staging.sh scripts/env.sh app/env/staging.env app/scripts/appEnv.js
```

- **서명 키 안내**(`docs/team/RELEASE.md` §5):
  - `~/.gradle/gradle.properties`에 `BUMOJASIK_UPLOAD_STORE_FILE` / `BUMOJASIK_UPLOAD_STORE_PASSWORD` / `BUMOJASIK_UPLOAD_KEY_ALIAS` / `BUMOJASIK_UPLOAD_KEY_PASSWORD`가 설정되어 있으면 업로드 키로 서명됩니다.
  - 미설정 상태여도 `scripts/build-staging.sh`는 debug 키 서명 + 경고와 함께 APK를 생성합니다(단, 모드 B에서 카카오/구글 소셜 로그인을 쓰려면 카카오·구글 콘솔에 해당 키 해시/SHA-1 등록 필요).
- **디스크 여유 공간 확인**: Gradle 빌드 전 `df -h /`로 여유 공간 **30 GiB 이상**을 확인합니다.

---

## 2. 모드 A: 오늘 바로 무백엔드 체험 (`API_MODE=fake` 오프라인 데모 APK)

> **목적**: Google Play 승인·원격 서버·로그인 없이도 오늘 당장 가족 1~2쌍 Android 폰에 설치해 **따뜻한 한지 '오늘의 가족 편지' 홈 · 4단계 놀이(사진 보기 → 떠올려 보기 → 둘 중 고르기 → 낱말 쓰기) · 주간 우리 집 앨범 카드 · 200% 큰 글씨 · TalkBack**을 즉시 체험합니다.

### A-1. 오프라인 독립 APK 빌드 절차 (네트워크·Metro 서버 불필요)

`app/scripts/appEnv.js`는 `staging` flavor에서 `API_MODE=fake`와 `API_MODE=real`을 모두 허용합니다(`production`은 `real`만 허용). 단, **`app/src/lib/config.local.ts`는 개발(`__DEV__`) 빌드에서만 적용되고 release APK에는 들어가지 않으므로**, 폰에 파일로 전달할 독립 체험 APK는 `app/env/staging.env`를 임시로 `API_MODE=fake`로 전환해 빌드한 뒤 즉시 원복합니다.

```bash
# 1) staging.env 를 임시로 오프라인 데모 모드(API_MODE=fake)로 전환 (절대 커밋 금지!)
sed -i '' 's/^API_MODE=real$/API_MODE=fake/' app/env/staging.env
grep '^API_MODE=' app/env/staging.env   # 출력 확인: API_MODE=fake

# 2) 독립 체험용 Staging Release APK 빌드
source scripts/env.sh
scripts/build-staging.sh

# 3) 생성된 APK를 별도 이름으로 복사 보관
cp app/android/app/build/outputs/apk/staging/release/app-staging-release.apk \
   ~/Desktop/gahwa-demo-offline-fake.apk

# 4) staging.env 즉시 원복 및 git clean 확인
git checkout -- app/env/staging.env
git status --short
```

> **참고(USB 연결 개발 즉시 실행 대안)**: 빌드 맥에 USB로 폰을 연결해 바로 띄울 때는 `cp app/src/lib/config.local.example.ts app/src/lib/config.local.ts`(기본값 `API_MODE: 'fake'`) 후 `cd app && npm run android:staging`으로 Metro 연결 데모 실행도 가능합니다.

### A-2. 가족 폰 설치 방법 (2가지 중 선택)

#### 방법 1: USB 케이블 `adb install` (가장 빠름)
1. 가족 Android 폰에서 `설정 → 휴대전화 정보 → 소프트웨어 정보 → 빌드번호 7회 탭` → `개발자 옵션 → USB 디버깅 켜기`.
2. 맥과 USB 연결 후 폰 화면의 "USB 디버깅 허용" 승인.
3. 터미널에서 설치:
   ```bash
   adb devices
   adb install -r ~/Desktop/gahwa-demo-offline-fake.apk
   ```
4. 설치 완료 후 보안을 위해 가족 폰의 USB 디버깅을 다시 끕니다.

#### 방법 2: 카카오톡·파일 전송으로 직접 설치 (원격 가족 폰)
1. `gahwa-demo-offline-fake.apk` 파일을 가족 단톡방/1:1 채팅 또는 이메일·드라이브로 전달합니다.
2. 가족 폰에서 APK 파일을 눌러 다운로드를 마친 뒤 파일을 엽니다.
3. Android 보안 안내창 **"보안을 위해 현재 이 출처의 알 수 없는 앱을 설치할 수 없습니다"**가 뜨면:
   - **[설정]** 버튼 선택 → **[이 출처 허용]** 스위치 1회 켜기 → 뒤로 가기 → **[설치]** 선택.
   - Play 프로텍트 경고("알 수 없는 개발자")가 표시되면 **[세부정보 더보기] → [무시하고 설치]** 선택.
4. 설치가 끝나면 보안을 위해 카카오톡(또는 내 파일)의 "출처를 알 수 없는 앱 설치 허용"을 다시 꺼 두어도 앱 실행에는 영향이 없습니다.

### A-3. 모드 A 체험 동선 체크리스트

| 순서 | 체험 항목 | 확인 포인트 |
|---|---|---|
| 1 | **따뜻한 한지 '오늘의 가족 편지' 홈** | 첫 화면에서 **[부모님 휴대폰이에요]** → **[코스 보기]** 진입, 한지 배경·큰 글씨·`오늘 3분 놀이 시작하기` 버튼·**[크게 듣기]** 확인 |
| 2 | **4단계 놀이 완주** | ① 사진 보기(`AI가 만든 그림·실제 장소가 아니에요` 고지 확인) → ② 떠올려 보기 → ③ 둘 중 고르기(정답 없음) → ④ 낱말 쓰기(또는 `오늘은 넘어갈게요`) → 오늘 도장 완료 |
| 3 | **주간 우리 집 앨범 카드** | 부모님 **`설정` 화면 하단 `앱` 구역의 `버전 ...` 행을 7회 탭** → `개발자 메뉴`에서 **[자녀로]** 전환 → 자녀 '우리 집 앨범' 홈에서 **[앨범 카드 보기]** → 따뜻한 한지 엽서 카드·점수/본명 없음·**[가족에게 카드 나누기]** 확인 |
| 4 | **200% 글자 확대** | 폰 `설정 → 디스플레이 → 글자 크기와 스타일` 최대(또는 `adb shell settings put system font_scale 2.0`)에서 텍스트 잘림·버튼 겹침·하단 버튼 가림 0건 확인 |
| 5 | **TalkBack 접근성** | 폰 `설정 → 접근성 → TalkBack` 켜고 스와이프 순회: 제목 → 편지 → 주요 버튼 순 읽기, 이름 없는 버튼 0건, 포커스 갇힘 0건 확인 |

---

## 3. 모드 B: 실제 부모↔자녀 2대 연결 체험 (Staging `eigocuecmaapxnmhttwj` 전용)

> **목적**: Staging 원격 Supabase(`eigocuecmaapxnmhttwj`)에 연결해 **실제 부모님 폰 + 자녀 폰 2대 연결**, **4단계 답 동기화**, 그리고 `DevMenu`의 **`voicePhotoLetters` ON**을 통한 **부모님 목소리 답장 · 자녀 사진/목소리 편지** 실기기 QA를 수행합니다. (`docs/team/dev-server-notes.md §18E` 기준)

### B-1. 사전 서버 점검 (Staging 전용, 운영 DB 0접촉)

1. `docs/team/dev-server-notes.md §18E` 절차에 따라 **Staging(`eigocuecmaapxnmhttwj`)**에 아래 항목이 반영되었는지 확인합니다.
   - 마이그레이션 `20261116000073_family_letters_voice.sql` · `20261116000074_family_media_cleanup_cron.sql` 반영 (`scripts/db-push.sh staging`)
   - Edge Function `push-events`, `family-media-cleanup` 배포 (`--project-ref eigocuecmaapxnmhttwj`)
   - 푸시 문구 7종(`family_letter` · `parent_voice_reply` 포함) 적재 (`node supabase/ops/load-push-copy.mjs --check-copy`)
   - Studio SQL Editor(상단 프로젝트가 반드시 **`staging / eigocuecmaapxnmhttwj`**인지 확인!)에서 `supabase/ops/remote-checks.sql` 전 항목 `ok=true` 확인
2. **외부 콘솔 점검**(`docs/team/RELEASE.md` §6):
   - 카카오/구글 소셜 로그인은 `com.bumojasik.app.staging` 패키지와 해당 키스토어 지문(키 해시 / SHA-1)이 등록된 경우 동작합니다.
   - 소셜 키가 준비 전이면 자녀 폰에서 **이메일 인증번호 로그인**(`이메일로 시작하기`)을 사용합니다.

### B-2. Staging Release APK 빌드 및 설치

```bash
# 1) app/env/staging.env 가 API_MODE=real, SUPABASE_PROJECT_REF=eigocuecmaapxnmhttwj 인지 확인
grep -E '^(APP_ENV|API_MODE|SUPABASE_PROJECT_REF)=' app/env/staging.env

# 2) Staging Release APK 빌드
source scripts/env.sh
scripts/build-staging.sh

# 3) 설치 전 패키지·환경 정적 확인(선택, aapt2)
AAPT2=$(ls -d "$ANDROID_HOME"/build-tools/*/ | tail -1)aapt2
APK=app/android/app/build/outputs/apk/staging/release/app-staging-release.apk
"$AAPT2" dump badging "$APK" | grep -E "package:|application-label:"
"$AAPT2" dump resources "$APK" | grep -A1 -E "string/(app_env|supabase_url)"

# 4) 부모님 테스트 폰 · 자녀 테스트 폰 각각 설치 (production 앱 미설치 기기 사용!)
adb install -r "$APK"
```

> **주의**: `production` 앱(`com.bumojasik.app`)이 설치된 기기에는 같은 기기 동시 설치를 피하세요(카카오 OAuth 스킴 충돌 방지).

### B-3. `DevMenu` `voicePhotoLetters` ON 진입 방법 (역할별 정확한 화면 경로)

1. **1차 기본 회귀 확인**: 앱을 처음 열면 `FEATURE_DEFAULTS.voicePhotoLetters = false` 상태입니다. 기존 4문구 응원 시트와 한지 편지 홈이 이상 없이 표시되는지 먼저 확인합니다.
2. **개발자 메뉴 열기** (부모님 폰·자녀 폰의 버전 줄 위치가 다릅니다):
   - **부모님 폰** (`app/src/features/account/ParentSettings.tsx`): 별도 `앱 정보` 서브 화면이 없으므로 **`설정` 화면 하단 `앱` 구역의 `버전 1.0.0 (...) · 테스트 · eigocuecmaapxnmhttwj` 행을 직접 7회 탭**합니다.
   - **자녀 폰** (`app/src/features/child/ChildAppInfo.tsx`): **`설정 → 앱 정보` 화면 최하단의 `버전` 줄을 7회 탭**합니다.
   - `개발자 메뉴` 모달이 열리면 **`가족 사진·음성 편지·음성 답장 켜기 (B3 Staging QA)`** 버튼을 탭합니다.
   - 앱이 자동 재마운트되며, 앱을 완전히 종료했다 다시 켜도 기기 로컬 설정(`dev_feature_voice_photo_letters = '1'`)이 유지됩니다.
3. *(참고)* production 릴리스 빌드에서는 Metro `DevMenuHost.stub.tsx` 치환 + Gradle `verifyReleaseBundle` + `isDevMenuAllowed('production', *) === false` + `FEATURE_DEFAULTS.voicePhotoLetters = false`로 개발자 메뉴 진입이 원천 차단됩니다.

### B-4. 모드 B 실기기 QA 핵심 체크표 (Q1~Q10)

| ID | 대상 기기 | 점검 항목 | 합격 기준 |
|---|---|---|---|
| **Q1** | 자녀+부모 2대 | **초대·6자리 번호 연결 & 동의(v6)** | 자녀가 번호 6자리 발급 → 부모님 폰 입력 연결 → 동의 화면에서 **[보여 줄게요]** 선택 시 자녀 홈에 연결 상태 반영 |
| **Q2** | 부모님 폰 | **기본 회귀(`voicePhotoLetters=false`)** | 스위치 켜기 전 기존 4문구 응원 시트·오늘의 가족 편지·4단계 코스 정상 동작, 크래시 0 |
| **Q3** | 자녀+부모 2대 | **`DevMenu` 토글 영속성** | 역할별 버전 행 7회 탭 → `voicePhotoLetters` ON → 앱 완전 종료 후 재실행 시에도 켜짐 상태 유지 |
| **Q4** | 자녀 폰 | **사진 + 한마디 편지 (저장소 권한 0)** | 응원 시트 `[사진 + 한마디]` 탭 → Android System Photo Picker로 사진 선택 시 저장소 권한 요청 창 **0회**, EXIF 제거·512KB 이하 전송 성공 |
| **Q5** | 자녀 폰 | **짧은 목소리 응원 편지 (최대 15,000ms)** | `[목소리 응원]` 탭 → 첫 녹음 탭 시에만 `RECORD_AUDIO` 런타임 요청 → 최대 녹음 시간(15,000ms) 도달 시 자동 정지(하드캡) → 미리 듣기·전송 성공 |
| **Q6** | 부모님 폰 | **가족 편지 수신 + N5 푸시** | 부모님 홈 `오늘의 가족 편지`에 자녀가 보낸 사진·목소리 편지 표시, **[가족 목소리 듣기]** 재생 및 N5(`family_letter`) 푸시 수신 확인 |
| **Q7** | 부모님 폰 | **1탭 부모님 목소리 답장 + N6 푸시** | 부모님 홈 **[목소리로 답장 보내기]** → 정적 88dp **[눌러서 말하기]** 탭 → 최대 녹음 시간(15,000ms) 하드캡 녹음 → **[내 목소리 듣기]** → **[가족에게 보내기]** → 자녀 홈 재생 카드 표시 & N6(`parent_voice_reply`) 푸시 수신 |
| **Q8** | 부모님/자녀 | **오프라인 아웃박스 재전송** | 비행기 모드에서 사진/목소리 편지 또는 음성 답장 전송 시 `전송 준비했어요` 안내 → 네트워크 복구 후 자동 재전송·중복 전송 0 |
| **Q9** | 부모님 폰 | **접근성(200% 글자·TalkBack)** | 200% 글자 확대·360dp 화면에서 음성 답장 시트·편지 카드 잘림/겹침 0, TalkBack 읽기 순서 정상, 마이크 거부 시 앱 크래시 없이 기존 놀이 계속 가능 |
| **Q10** | 부모님+Staging | **동의 철회·계정 삭제 즉시 차단 & 15분 정리** | 부모님 `설정 → 그만 보여 주기` 또는 `모두 지우기` 직후 Storage 접근 즉시 차단, `family_media_delete_queue` 적재 확인, 15분 주기 `family-media-cleanup` 실행 후 `deleted_at IS NOT NULL` 물리 파기 확인 |

---

## 4. 체험 종료 후 정리 체크리스트

1. 가족 폰에서 변경한 접근성·디스플레이 설정 원복(`font_scale 1.0`, `TalkBack` 끔, `USB 디버깅` 끔).
2. 모드 B Staging 테스트에 사용한 임시 가족 데이터는 부모님 설정 **[모두 지우기]** 또는 자녀 설정 **[내 계정 지우기]**로 깔끔히 정리합니다.
3. 빌드 맥 작업 트리에서 `git status --short`가 clean인지 확인합니다(`app/env/staging.env`는 반드시 `API_MODE=real` 원복 상태 유지).
