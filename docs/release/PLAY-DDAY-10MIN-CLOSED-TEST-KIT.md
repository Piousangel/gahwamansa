# Google Play 승인 당일 10분 비공개 테스트(12가족) 턴키 키트

> **대상**: 오너(Google Play Console 실행 담당)  
> **목적**: Play 본인 확인·이의 제기 승인 메일 도착 즉시 **10분 안에** 비공개 테스트(12명 · 14일 유지) 트랙을 열고 `/join` 신청자 안내 발송까지 끝내는 복붙 정본  
> **정합 기준**: `site/join/index.html` · `docs/team/copy.ko.json` · `scripts/day0-play-preflight.mjs` · `docs/team/store/play-console-draft.md` · `docs/team/legal/data-safety-form.md` · `docs/team/RELEASE.md`  
> **자동 검증**: `node scripts/check-play-dday-kit.mjs` (글자 수 상한 · 통합 금지어 0건 · 스토어 그래픽 7장 치수 일괄 검사)

---

## 0. D-Day 전 사전 확인 (운영 안전 경계)

- **자동 배포·제출 금지**: 모든 Play Console 입력·업로드·`/join` 안내 발송은 오너가 직접 실행합니다.
- **운영 DB 선행 조건**(`docs/team/RELEASE.md` §8.0 · `supabase/migrations/` 최신 번호 `0074` 기준):
  1. `scripts/db-push.sh production` 실행 시 `supabase/migrations/`의 최신 마이그레이션 **`20261116000074_family_media_cleanup_cron.sql`**까지 일괄 적용됩니다(`0061`·`0067`·`0068`·`0069`·`0070`·`0071` + **`0072`·`0073`·`0074`** 포함).
     - **`0072` (`20261116000072_revoke_answers_direct_dml.sql`)**: `public.answers` 표에 대한 `public`·`anon`·`authenticated` 직접 `INSERT`/`UPDATE`/`DELETE` 권한 및 `answers_insert` 정책을 회수해 `SECURITY DEFINER` RPC(`save_answer` 등)만 통과하도록 보안을 강화합니다(앱 영향 없음).
     - **`0073` (`20261116000073_family_letters_voice.sql`) · `0074` (`20261116000074_family_media_cleanup_cron.sql`)**: 차기 B3 스키마(`family-media` 비공개 버킷·`family_letters`/`parent_voice_replies`/`family_media_delete_queue`)와 15분 주기 `pg_cron` 잡 `family-media-cleanup` → `family_media_cleanup_kick()`을 함께 생성합니다.
     - **운영 v1 무영향 안전 보장**: 첫 비공개 테스트 Production AAB는 `FEATURE_DEFAULTS.voicePhotoLetters = false` + `DevMenuHost.stub.tsx` 치환으로 빌드되므로 앱에서 `0073` RPC·스토리지를 호출하지 않습니다(호출 0건). 또한 `family_media_delete_queue`가 비어 있으므로 `family_media_cleanup_kick()`은 15분마다 즉시 `{"status":"nothing_to_send"}`를 반환하고 종료하며, Vault 비밀값(`project_url`·`push_cron_secret`)이 미설정이거나 `family-media-cleanup` Edge Function이 미배포 상태여도 `push_kick()`이 안전하게 `{"status":"not_configured"}`를 반환해 오류를 유발하지 않습니다.
  2. 마이그레이션 반영 직후 운영 `get_today_content` 응답에 `five_steps_supported`·`four_steps_supported` 두 표지가 모두 포함되는지 확인합니다.
  3. 개인정보처리방침·이용약관·계정 삭제 안내(`/index.html`, `/terms.html`, `/delete-account.html`)와 `/join` 페이지의 빈칸(`{상호}`, `{문의 메일}`, `{신청서 링크}` 등) 채움 및 호스팅 게시를 완료합니다.
  4. Day-0 프리플라이트 통과 확인:
     ```bash
     node scripts/day0-play-preflight.mjs --target launch \
       --values-file /path/to/values.json \
       --play-testing-url https://play.google.com/apps/testing/com.bumojasik.app
     ```
- **Production AAB 빌드 경계**(`scripts/build-production.sh`):
  - `main` 브랜치 · `git status` clean · `app/env/production.env` 실값 채움 · `~/.gradle/gradle.properties` release 서명 키 설정 · `versionCode > app/android/release-versions.txt` 마지막 번호 조건을 **모두** 충족할 때만 빌드됩니다.
  - `app/firebase.json`의 `crashlytics_auto_collection_enabled: false` 및 `FEATURE_DEFAULTS.voicePhotoLetters: false` 유지 여부를 빌드 전 확인합니다.

---

## 1. 10분 Play Console 실행표 (승인 도착 즉시 복붙 진행)

| 소요 | 단계 | Play Console 메뉴 / 실행 명령 | 확인 항목 |
|---|---|---|---|
| **0~1분** | **① 승인 확인 & 전화번호 인증(이슈 #2)** | Play Console → 계정 세부정보 / 개발자 계정 확인 | 이의 제기 승인 알림 확인 후 개발자 계정 전화번호 인증(이슈 #2) 즉시 완료 |
| **1~3분** | **② 앱 생성 & 기본 스토어 등록정보 입력** | `모든 앱 → 앱 만들기` → `기본 스토어 등록정보` | 앱 이름 `가화만사성: 부모님과 나누는 3분 이야기`, 기본 언어 `한국어(ko-KR)`, 앱/무료, 카테고리 `라이프스타일`. §2 복붙 텍스트 + `docs/release/store-graphics/` 7장(`feature-graphic-1024x500.png` + `phone-01..06`) 업로드 |
| **3~5분** | **③ 앱 콘텐츠(심사 답변서) 입력** | `정책 및 프로그램 → 앱 콘텐츠` | §3 정본 그대로 입력: 개인정보처리방침 URL · 건강 앱(**건강 기능 없음**) · 데이터 보안 · 광고(**아니오**) · 광고 ID(**아니오**) · 대상 연령(**만 18세 이상**) · 앱 액세스(심사 안내) |
| **5~7분** | **④ Production AAB 빌드 & 비공개 테스트 트랙 업로드** | 로컬 터미널 → `테스트 → 비공개 테스트 → 트랙 만들기` | `source scripts/env.sh && scripts/build-production.sh` 실행 → `app/android/app/build/outputs/bundle/productionRelease/app-production-release.aab` 업로드 → 출시 노트(§2-4) 입력 → 검토 제출. 업로드 후 `app/android/release-versions.txt`에 버전 기록 커밋 |
| **7~9분** | **⑤ 테스터 12가족 이메일 목록 등록 & 옵트인 링크 확보** | `비공개 테스트 → 테스터 → 이메일 목록 만들기` | `/join` 신청자 + 지인 0~2쌍 + 외부 모집(목표 18~20명, 12명 이탈 방어) Gmail 일괄 등록 → **웹에서 참여 링크(`https://play.google.com/apps/testing/com.bumojasik.app`)** 복사 |
| **9~10분** | **⑥ `/join` 신청자 안내 메일 발송 & D+14 운영 시작** | 이메일(숨은 참조 BCC) / 1:1 안내 | 아래 §4 안내문 복붙 발송(부모님 폰은 자녀가 옆에서 링크 열어 **[테스터 되기] → [설치]** 지원). D+3 설치 확인 · D+7 중간 설문 · D+14 종료 설문 캘린더 등록 |

> **첫 AAB 업로드 직후 추가 1분 체크**(`docs/team/RELEASE.md` §6 표 6번):  
> `Play Console → 설정 → 앱 무결성`의 **Google Play 앱 서명 키 SHA-1**을 확인해 카카오 디벨로퍼스(키 해시)와 Google Cloud(Android OAuth 클라이언트)의 production 설정에 등록해야 실기기 소셜 로그인이 동작합니다.

---

## 2. Google Play 스토어 등록정보 복붙 정본

> 글자 수 상한(유니코드 문자 기준)과 팀 카피 가드레일을 엄수하며 `scripts/check-play-dday-kit.mjs`로 자동 검증합니다.

### 2-1. 앱 이름 (≤ 30자, ASO v2 정본 · 압박어 제외 보정)
<!-- play:title:start -->
```
가화만사성: 부모님과 나누는 3분 이야기
```
<!-- play:title:end -->
- *(참고)* 앱 런처 표시명·약관·개인정보처리방침·앱 정보의 서비스명은 기존과 같이 `가화만사성`으로 통일합니다(`docs/team/store/play-console-draft.md` §1).

### 2-2. 간단한 설명 (≤ 80자, ASO v2 정본)
<!-- play:short-desc:start -->
```
큰 글씨 추억·속담 놀이와 인사 도장, 자녀에겐 오늘의 전화 첫마디를 전해 드려요. 광고·점수 없는 안드로이드 앱
```
<!-- play:short-desc:end -->

### 2-3. 자세한 설명 (≤ 4,000자, v3 ASO v2 정본)
<!-- play:full-desc:start -->
```
부모님과 전화하면 "밥 먹었니"에서 끝나곤 하시나요?
가화만사성은 큰 글씨 옛 추억 그림 고르기, 옛 속담 이어 말하기, 한 번 누르는 오늘 인사 도장으로 부모님이 먼저 이야기를 열어 주시는 가족 소통 앱입니다.
자녀 화면에는 오늘 바로 꺼내기 좋은 전화 첫마디가 떠오르고, 점수도 광고도 부모님 화면의 결제 유도도 없습니다. 부모님 휴대폰이 안드로이드일 때 연결됩니다.

■ 부모님은 따뜻한 한지 화면에서 천천히 시작해요
· 오늘의 가족 편지를 큰 글씨로 읽고, '크게 듣기'를 누르면 소리 내어 읽어 드려요
· 그 시절 옛날 사진 한 장을 크게 보고, 먼저 떠오르는 말을 골라요
· 옛 추억 고르기와 옛 속담 이어 말하기를 편하게 즐겨요. 어느 쪽을 골라도 따뜻하게 이어지며 정답도 점수도 없어요
· 사진 속 낱말 하나를 휴대폰 자판으로 써 보거나, '오늘은 넘어갈게요'로 편하게 넘길 수 있어요
· '상쾌해요', '평온해요' 같은 오늘 인사 도장을 한 번 눌러 가족에게 바로 전해요
· 다 하시면 그날 도장을 찍어 드려요. 하루 쉬셔도 빈칸이나 압박 표시가 남지 않아요
· 최근 한 달 동안 본 사진을 '지난 날 보기'에서 다시 볼 수 있어요

■ 자녀는 '우리 집 앨범'에서 오늘의 전화 첫마디를 만나요
· 부모님이 보여 주기로 정하시면, 고르신 추억과 오늘 인사 도장이 자녀 홈에 모여요
· 부모님이 고르신 이야기에 맞춰 오늘 통화에서 바로 꺼내기 좋은 전화 첫마디 문장이 칩으로 준비돼요
· 최근 한 달 동안 고르신 답과 날짜를 한눈에 모아 보고, 정해진 따뜻한 응원 한마디를 보낼 수 있어요
· 사진과 이야기가 두 쪽짜리 '월간 가족 소식지'로 차곡차곡 묶여 가족 단톡방에 점수나 순위 없이 나눌 수 있어요

■ 보이는 것은 부모님이 직접 정해요
· 고르신 답을 가족에게 보여 줄지는 부모님이 처음에 직접 정해요. '안 보여 줄게요'를 눌러도 앱은 그대로 쓰실 수 있어요
· 가족에게는 최근 한 달 동안 고르신 답과 날짜, 연결된 날과 답을 보여 주는 중인지가 보여요. 쉬신 날은 보이지 않고, 자판으로 쓰신 낱말은 부모님 휴대폰에만 남아요
· 앱은 고르신 답을 해석하거나 어떤 분인지 풀이하지 않아요
· 언제든 설정에서 '그만 보여 주기'로 지난 답을 지우거나, '모두 지우기'로 연결과 기록을 즉시 정리할 수 있어요

■ 부모님은 가입 없이 숫자 6자리로 연결해요
1. 자녀가 앱을 설치하고 카카오·구글·이메일 인증번호 중 하나로 로그인해요
2. 따뜻한 첫 인사를 골라 초대 링크와 6자리 번호를 부모님께 보내요
3. 부모님 휴대폰에 앱을 설치하고 번호 6자리를 연결하면 끝이에요. 부모님은 별도 회원가입이 없어요
· 부모님이 먼저 설치하셔도 돼요. 번호가 없어도 '코스 보기'로 오늘의 가족 편지와 사진을 먼저 둘러볼 수 있어요(연결 전 고르신 답은 저장되지 않아요)

■ 알아 두세요
· 앱 속 옛날 사진은 AI가 만든 그림이에요. 실제 장소가 아니에요
· 배경 음악은 AI(Google Lyria)가 만든 연주곡이며, 처음에는 꺼져 있어요
· 현재 모든 기능을 무료로 이용하실 수 있어요
· 이 앱은 의료기기가 아니며 의학적 판단을 대신하지 않는 가족 일상 소통·놀이 앱이에요
· 부모님의 상태를 확인하거나 추적하는 서비스가 아니에요. 고르신 답으로 따뜻한 대화를 여는 앱이에요
```
<!-- play:full-desc:end -->

### 2-4. 출시 노트 / 새 소식 (≤ 500자)
<!-- play:release-notes:start -->
```
가화만사성 첫 비공개 테스트 버전이에요.
· 한지 디자인 '오늘의 가족 편지' 홈과 크게 듣기 기능
· 큰 글씨 옛날 사진(AI가 만든 그림) · 추억 고르기 · 옛 속담 이어 말하기 · 1탭 오늘 인사 도장
· 자녀 '우리 집 앨범' 홈: 오늘의 전화 첫마디 칩, 따뜻한 응원 보내기, 월간 가족 소식지 미리보기·공유
· 초대 링크와 6자리 번호 연결(부모님 회원가입 없음)
· 부모님 동의 중심 설계: '안 보여 줄게요' 선택 및 설정에서 언제든 그만 보여 주기·모두 지우기 가능
```
<!-- play:release-notes:end -->

### 2-5. 스토어 그래픽 업로드 목록 (`docs/release/store-graphics/`, v3 그래픽 7종 동기화)

| Play Console 슬롯 | 파일명 | 규격 | 실제 v3 그래픽 7종 핵심 메시지 및 화면 매핑 |
|---|---|---|---|
| 그래픽 이미지 (필수) | `feature-graphic-1024x500.png` | `1024×500` PNG | "오늘의 옛날 사진, 가족의 따뜻한 대화" + 옛날 사진 폴라로이드(`AI가 만든 그림·실제 장소가 아니에요`) + 오늘 인사 도장 `상쾌해요` |
| 휴대전화 스크린샷 1 | `phone-01-family-letter-home.png` | `1080×1920` PNG | `CourseHome` + `FamilyLetterHero` — 큰 글씨로 여는 오늘의 가족 편지(한지 편지 카드 · 크게 듣기 · 4단계 코스) |
| 휴대전화 스크린샷 2 | `phone-02-big-photo-read.png` | `1080×1920` PNG | `VoiceReply` 예고 시안 — 큰 버튼 한 번, 목소리로 바로 답장(v1 빌드 `voicePhotoLetters=false`로 비활성 · Gate G3 통과 후 활성화) |
| 휴대전화 스크린샷 3 | `phone-03-easy-choice.png` | `1080×1920` PNG | `RecallStep`·`ProverbStep` — 옛 추억과 속담, 웃으며 고르는 한 판(추억 고르기 · 옛 속담 이어 말하기 · 크게 읽어 주기) |
| 휴대전화 스크린샷 4 | `phone-04-child-album-home.png` | `1080×1920` PNG | `ChildHome` — 오늘 전화 첫마디가 홈에 바로 떠올라요(오늘 인사 도장 · 전화 첫마디 대화 칩 · 주간 가족 발자국) |
| 휴대전화 스크린샷 5 | `phone-05-weekly-album-share.png` | `1080×1920` PNG | `MonthlyGazetteSheet` — 사진과 이야기가 월간 소식지로 묶여요(두 쪽 월간 가족 소식지 · 가족 단톡방 공유) |
| 휴대전화 스크린샷 6 | `phone-06-easy-connect-privacy.png` | `1080×1920` PNG | `ChildWaitScreen` — 6자리 번호로 잇는 우리 가족 앨범(부모님 회원가입 없음 · 초대 인사 프리셋 · 광고·결제창 0%) |

---

## 3. Google Play 심사 답변서 복붙 정본

### 3-1. 앱 콘텐츠 · 건강 앱 선언 (Health Apps)
- **콘솔 선택값**: **`건강 기능 없음 (My app does not have any health features)`**
- **보충 설명 복붙문(필요 시)**:
  ```
  가화만사성은 의료기기나 의학·건강 관리 목적이 아닌, 부모님과 자녀가 옛날 사진(AI 생성 일러스트)과 짧은 질문을 매개로 일상을 나누는 라이프스타일·가족 소통 앱입니다.
  질병의 판별·개선·의학적 효과를 표방하거나 사용자 상태를 평가·추적하지 않으며, 건강·생체 데이터를 일절 수집하지 않습니다.
  ```

### 3-2. 앱 콘텐츠 · 데이터 보안 (Data Safety)
> 정본 대조: `docs/team/legal/data-safety-form.md` §1·§2 기준 (제출 v1 AAB의 `crashlytics_auto_collection_enabled: false` · `voicePhotoLetters: false` 기준)

- **공통 답변**:
  - 필수 사용자 데이터 수집 여부: **예** / 제3자 공유 여부: **아니오** (Supabase·Google Firebase·이메일 발송 업체는 서비스 제공자)
  - 전송 중 암호화: **예** (모든 API·인증·스토리지 통신 HTTPS/TLS 암호화)
  - 데이터·계정 삭제 요청 가능: **예**
    - 앱 내 즉시 삭제: 부모님 `설정 → 모두 지우기` / 자녀 `설정 → 내 계정 지우기` (`delete_my_account` RPC 즉시 실행)
    - 계정 유지 부분 삭제: 부모님 `설정 → 그만 보여 주기` (저장된 지난 답 즉시 파기)
    - 웹 삭제 안내 URL: `https://{도메인}/delete-account.html`
  - 자동 만료 보관: 부모님 고르신 답·코스 기록·응원 메시지는 **31일 뒤 자동 파기** (`purge_expired_data` 일일 배치), 연결 전 미사용 익명 계정은 90일 뒤 자동 정리.
  - 계정 생성 방식: **OAuth(카카오·Google)** + **기타(부모님 익명 로그인, 자녀 이메일 인증번호)**
  - 독립 보안 검토(MASA): **아니오**

- **데이터 유형별 입력표 (공유는 전체 `아니오`, 일시적 처리는 전체 `아니오`)**:

| 범주 > 유형 | 수집 | 필수/선택 | 수집 목적 | 비고 |
|---|---|---|---|---|
| 개인 정보 > 사용자 ID | 예 | 필수 | 앱 기능, 계정 관리 | 익명 ID, 카카오 회원번호, Google 고유 ID |
| 개인 정보 > 이메일 주소 | 예 | 선택 | 계정 관리 | Google·이메일 로그인 사용자만 (카카오 미수집) |
| 개인 정보 > 이름 | 예 | 선택 | 계정 관리 | Google 이름·카카오 닉네임(선택 동의) |
| 앱 활동 > 앱 상호작용 | 예 | 필수 | 앱 기능, 분석 | 코스 단계 기록(31일 파기), 자체 서버 `events` 26종 |
| 앱 활동 > 기타 작업 | 예 | 선택 | 앱 기능 | 부모님 고르신 답(A/B, 동의 시만 저장, 31일 자동 만료) |
| 메시지 > 기타 인앱 메시지 | 예 | 선택 | 앱 기능 | 가족 간 응원 메시지(31일 파기) |
| 기기 또는 기타 ID | 예 | 필수(권장) | 앱 기능 | FCM 푸시 토큰·Firebase 설치 ID (알림 끄기·로그아웃·계정 삭제 시 서버 토큰 즉시 삭제) |
| 앱 정보 및 성능 > 비정상 종료 로그 / Diagnostics(앱 성능 지표) | 아니오 | — | — | 제출 AAB 기준 `crashlytics_auto_collection_enabled: false` (켜는 PR 병합 시에만 `예`로 변경) |
| 위치·연락처·사진·동영상·오디오·파일·금융·건강·SMS·웹 기록 | 아니오 | — | — | 제출 v1 빌드(`voicePhotoLetters=false`)에서 사진·오디오 수집 기능 완전 비활성. 스토어 그래픽·설명에도 미포함. 추후 출시 전 데이터 보안 양식 선행 갱신 필수 |

- **데이터 삭제 보충 문구 복붙 정본**:
  ```
  앱 설정(부모님 '모두 지우기', 자녀 '내 계정 지우기') 또는 웹 삭제 안내 페이지를 통해 요청하면 서버의 계정·고르신 답·코스 기록·알림 토큰이 즉시 삭제됩니다.
  고르신 답과 코스 기록은 요청이 없어도 31일 뒤 자동 만료되며, 부모님이 '그만 보여 주기'를 선택하면 계정을 유지한 채 저장된 답만 즉시 파기됩니다.
  시스템 백업 사본은 최대 7일 이내 만료되며, 카카오 연결 끊기 처리 대기열은 최대 30일, 법적·보안 감사 기록(무작위 식별 ID·요청 번호만 보관)은 1년 뒤 파기됩니다.
  ```

### 3-3. 앱 콘텐츠 · 권한 선언 및 기타 선언

| 항목 | 콘솔 답변 | 근거 (`app/android/app/src/main/AndroidManifest.xml`) |
|---|---|---|
| **광고 포함** | **아니오** | 광고 SDK 0건 |
| **광고 ID 사용** | **아니오** | 병합 매니페스트 `com.google.android.gms.permission.AD_ID` 0건 |
| **대상 연령** | **만 18세 이상** / 어린이 어필 **아니오** | 성인 자녀 및 부모님 가족 소통 앱 |
| **정부 · 금융 · 뉴스 앱** | 모두 **아니오** | 해당 기능 없음 |
| **마이크 권한 (`RECORD_AUDIO`)** | 차기 선택 기능(현재 비활성) | 차기 출시 예정인 짧은 가족 음성 편지·답장 선택 기능 전용 선언. **현재 v1 출시 빌드에서는 기능 플래그(`voicePhotoLetters=false`)로 완전히 비활성화되어 앱 시작·이용 중 런타임 요청 0회**. 향후 활성화 시에도 사용자가 녹음 버튼을 처음 누를 때만 요청하며 거부해도 기존 놀이는 그대로 이용 가능 |
| **사진·저장소 권한 (`READ_MEDIA_IMAGES` / `READ_EXTERNAL_STORAGE`)** | **권한 선언 0건 (해당 없음)** | 차기 사진 선택 기능도 **Android System Photo Picker**를 사용하므로 `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`, `READ_EXTERNAL_STORAGE` 권한을 매니페스트에 일절 선언하지 않음 |
| **알림 권한 (`POST_NOTIFICATIONS`)** | 선택 기능 | Android 13+에서 사용자가 안내 화면의 알림 켜기 버튼을 눌렀을 때만 런타임 요청 |

### 3-4. 앱 액세스 (심사자 테스트 계정 및 체험 안내 — 영어 복붙 정본)

> 선행: `production` DB에 `0025` `review_access` 반영 후 `supabase/ops/create-review-access.mjs`로 심사 가족 생성 및 고정 6자리 코드 활성화(`max_uses=5`, 심사 종료 후 `admin_cleanup_review_family` 정리). 실제 계정·코드는 Play Console 입력칸에만 적고 저장소에 남기지 않습니다.

```
This app has two roles: Parent (no sign-up required) and Child (adult child).
All features are free and no payment is required.

[Option 1: Quick Preview Without Linking (Parent Demo Flow)]
1. Open the app and tap "부모님 휴대폰이에요" (Parent's phone).
2. Tap "코스 보기" (View course) to preview today's family letter home ("오늘의 가족 편지") and the 4-step activity (사진 보기 -> 떠올려 보기 -> 둘 중 고르기 -> 낱말 쓰기) with large typography without entering a code.

[Option 2: Linked Family Review Flow]
Child side (Google sign-in, 2-step verification disabled):
1. Open the app and tap "자녀 휴대폰이에요" (Child's phone).
2. Tap "Google로 계속하기" (Continue with Google) and sign in with:
   Email: [OWNER: review Google account]
   Password: [OWNER: password]
3. A review family is pre-configured, so you will land directly on "우리 집 앨범" (Family Album home) where you can view answers, open the weekly album postcard, and send a preset cheer message.

Parent side (6-digit reusable review code, no sign-up):
1. On a second device (or after clearing app data), open the app and tap "부모님 휴대폰이에요".
2. Enter the 6-digit code [OWNER: fixed review code] and tap "이 번호로 연결하기".
3. On the consent screen, tap "보여 줄게요" (Show) or "안 보여 줄게요" (Do not show — the app still works fully even if declined).
4. Start the 4-step course from today's home screen.

Permissions & Deletion:
- Zero storage/media permissions are declared (future photo picker uses Android System Photo Picker).
- RECORD_AUDIO is gated off in this v1 release (voicePhotoLetters=false) and never requested at launch or during use.
- Account deletion: Parent -> 설정 (Settings) > 모두 지우기 (Delete all). Child -> 설정 > 내 계정 지우기 (Delete my account) and type 지우기. Web guide: https://[OWNER: domain]/delete-account.html
```

---

## 4. `/join` 신청자 발송용 안내문 (옵트인 링크 확정 직후 복붙)

> 발송 규칙: 수신자 Gmail은 반드시 **숨은 참조(BCC)**로 발송합니다. 리뷰·별점 요청 문구 및 금전 보상 문구는 넣지 않습니다.

```
제목: [가화만사성] 2주 비공개 테스트 참여 링크를 보내드려요

안녕하세요, 가화만사성 2주 테스트에 신청해 주셔서 감사합니다.
Google Play 비공개 테스트 참여 준비가 끝나 안내 링크를 보내드려요.

■ 참여 방법 (안드로이드 폰에서 열어 주세요)
1. 신청서에 적어 주신 Gmail 계정으로 로그인된 폰에서 아래 링크를 열어 주세요.
   {테스트 참여 링크}
2. 화면에서 [테스터 되기]를 누른 뒤, 이어지는 Google Play 화면에서 [설치]를 눌러 주세요.
3. 앱을 열고 안내에 따라 시작해 보세요.
   · 부모님과 함께하실 때: 자녀 폰에서 만든 6자리 번호를 부모님 폰에 입력하면 연결돼요(부모님 회원가입 없음).
   · 혼자 참여하실 때: [부모님 휴대폰이에요] → [코스 보기]를 누르시면 연결 없이도 오늘의 가족 편지와 4단계 놀이를 바로 둘러보실 수 있어요.

■ 꼭 부탁드리는 한 가지
· 오늘부터 14일 동안 테스트 참여를 유지하시고 앱을 삭제하지 말아 주세요.
· D+7(중간)과 D+14(종료)에 짧은 설문 링크를 메일로 보내드릴게요. 별점이나 스토어 리뷰는 부탁드리지 않아요.

■ 알아 두세요
· 앱 속 옛날 사진은 AI가 만든 그림이며 실제 장소가 아니에요.
· 부모님이 고르신 답을 보여 줄지는 부모님 폰에서 직접 정하실 수 있고, 설정에서 언제든 그만 보여 주기·모두 지우기가 가능해요.
· 테스트 신청 시 주신 Gmail 주소와 폰 종류는 테스트 종료 후 30일 안에 모두 삭제해요.

설치가 잘 안 되거나 불편한 점이 있으면 이 메일로 편하게 답장해 주세요.
문의: {문의 메일}
```
