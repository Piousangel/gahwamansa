# 가화만사성 Stage C 오너 실기기 10분 확인 체크리스트

> **대상 브랜치**: `feat/gahwa-stage-c-pilot-1229` (로컬 커밋 전용 · Round 2 Red-Team 전수 해소 · 0-GPU 완결)  
> **소요 시간**: 약 10분 (Android 실기기 1대 + 스마트폰 카메라 1대)  
> **안전 원칙**: 실운영 DB 미접촉 · `PUSH_DRY_RUN=true` 유지 · 실결제/스토어 제출 없음

---

## 1. Android 실기기 4×2 홈 위젯 고정 · 사진 표시 확인 (2분)

- [ ] **앱 내 위젯 고정 버튼**: 부모님 가족 액자 화면 상단 **`[설정]`** → **`"홈 화면 4×2 가족 액자 추가"`** (`settings-row-pin-widget` → `requestPinFamilyWidget()`) 1탭으로 홈 화면에 위젯 고정(또는 홈 화면 빈 공간 길게 누르기 → 위젯 → 가화만사성 4×2 배치).
- [ ] **실사 사진·텍스트 표시**:
  - 부모님 액자 화면이 열릴 때 `Image.resolveAssetSource` / 로컬 캐시 URI가 위젯으로 동기화되어 최신 가족 사진이 썸네일(`80dp×80dp`)에 표시된다.
  - 사진 미수신 상태에서도 세이지-한지 플레이스홀더(`widget_photo_placeholder`)가 표시된다.
  - 발신자·날짜·캡션·하단 버튼 모든 글자가 **20sp 큰글씨**로 또렷하게 읽힌다.
- [ ] **1탭 진입**: 위젯 사진 또는 `"목소리 듣기 / 가족 액자 열기"` 버튼 1탭 → `ParentStack`의 `consumeWidgetOpenTarget()`이 `living_frame`을 소비해 즉시 **부모님 가족 액자 화면(`LivingFrame`)**으로 열린다.

---

## 2. 충전 거치 시 `DreamService` 안부 액자 · 1탭 깨우기 · 야간 절전 확인 (2분)

- [ ] **앱 내 화면보호기 설정 이동**: 부모님 가족 액자 화면 상단 **`[설정]`** → **`"충전 중 탁상 액자 켜기"`** (`settings-row-dream-frame` → `openAndroidDreamFrameSettings()`) 1탭 → Android 화면보호기 목록에서 **가화만사성** 선택.
- [ ] **충전 시작 자동 전환**: 충전 케이블 연결(또는 "지금 시작" 미리보기) 시 어두운 배경(`#191613`) 위에 최신 가족 사진 + 시계 + 발신자 + 23sp 캡션이 즉시 표시된다.
- [ ] **OLED 번인 방지 확인**: 60초 대기 시 전체 프레임 콘텐츠(`dream_shift_content`)가 `±6dp` 미세 이동한다.
- [ ] **1탭 깨우기**: 액자 화면 아무 곳이나 1회 터치 → 즉시 가화만사성 가족 액자 화면(`LivingFrame`)으로 전환된다.
- [ ] **야간 절전 · 과열 보호**:
  - 야간 `23:00~06:30` 시간대 진입 시 밝기(`0.04f`) 및 투명도(`0.28f`)가 자동 저감된다.
  - 기기 배터리 온도 `39.0°C` 이상(`EXTRA_TEMPERATURE >= 390`) 시 과열 방지를 위해 자동 종료된다.

---

## 3. 시니어 청력 `0.85x` 피치 보존 + `2~4kHz +4dB` 자음 EQ + 스피커폰 귀 테스트 (2분)

- [ ] **기본 액자 화면 스피커폰 출력 확인**: 부모님 가족 액자 화면에서 **`[목소리 듣기]`** 1탭 → 번들 데모 한국어 음성(`android.resource://com.bumojasik.app/raw/gahwa_demo_voice`)이 수화기가 아닌 **하단 외부 스피커폰**으로, 이중 재생 없이 단일 네이티브 오디오로 출력된다(`1.0x` + `2~4kHz +4dB` 자음 EQ, `MODIFY_AUDIO_SETTINGS` 팝업 없음).
- [ ] **`탁상 액자` 화면 `0.85x 또렷 듣기` 귀 테스트**:
  - 부모님 가족 액자 화면 상단 **`[탁상 액자]`** 버튼 1탭 → `StandByDeskFrameView` 진입.
  - 하단 컨트롤의 **`[0.85x 또렷 듣기]`** 토글을 ON/OFF 전환하며 귀로 직접 확인:
    * ON 상태: 목소리가 웅얼거리거나 저음으로 변조되지 않고(**피치 `1.0f` 보존**) 천천히 들리며, `ㅅ·ㅈ·ㅊ·ㅋ·ㅌ` 자음 발음이 또렷하다(`2~4kHz +4dB` EQ).
    * OFF 상태: `1.0x` 일반 속도와 기본 EQ로 끊김 없이 즉시 전환된다.

---

## 4. 16쪽 A5+3mm 재단선 POD PDF 스마트폰 카메라 QR 스캔 확인 (2분)

- [ ] **인쇄 제출용 PDF 열기**: `gahwa-monthly-16p-a5-bleed.pdf`를 PC 모니터 또는 태블릿에 띄운다(총 16쪽 · `MediaBox 154×216mm` · 표준 `TrimBox 148×210mm` · **4모서리 crop marks만 표시, 비인쇄 점선/기술 문구 0건**).
- [ ] **카메라 QR 스캔 실측 (전 13쪽 p.3~p.15 CoreImage + OpenCV 13/13 검증 완료)**:
  - **p.3** QR 스캔 → `https://gahwamansa.com/v/ginkgo2612a` 즉시 인식
  - **p.4** QR 스캔 → `https://gahwamansa.com/v/lunch2612b` 즉시 인식
  - **p.15** (일요일 인생 이야기 1주차) QR 스캔 → `https://gahwamansa.com/v/sunday-w01-2612` 즉시 인식
- [ ] **문구·가독성 육안 확인**:
  - p.1 표지·p.3~14 본문 큰글씨 `20pt`가 어르신 시야 거리(40cm)에서 편안하게 읽히며 어떤 선도 글자를 가로지르지 않는다.
  - p.16 뒤표지 **3대 영구 가족 약속** 및 `"목소리 QR 평생 재생 보장 · 멤버십 없이도 영구 보관"` 확인, 전 16쪽 내 `"구독"`·금지어·인쇄소 기술 문구 0건 확인.

---

## 5. Supabase 스테이징(무료 티어) 적용 전 오너 1분 확인 항목 (2분)

> 아래 4항목을 모두 확인하기 전까지 원격 스테이징 적용을 진행하지 않으며, 기본값은 안전 모드(`GAHWA_DATA_MODE=mock`, `PUSH_DRY_RUN=true`)를 유지한다.

- [ ] **실제 무료 티어 프로젝트 Ref 대조**: Supabase 무료 티어 프로젝트 URL(`https://<staging-ref>.supabase.co`, 예: `https://abcdefghij1234567890.supabase.co`)과 환경변수 **`GAHWA_STAGING_PROJECT_REF=<staging-ref>`**가 정확히 일치하며, **`GAHWA_PRODUCTION_PROJECT_REF`(운영 프로젝트)와 다름**을 확인했다(`supabaseStageConfig.ts`가 미등록 ref 및 비-Supabase 외부 도메인을 자동 차단).
- [ ] **푸시 드라이런 고정 확인**: 스테이징 환경변수 `PUSH_DRY_RUN=true` 유지 여부를 확인했다(실제 가족 기기로 오발송 차단).
- [ ] **공개 `anon` JWT 키 확인**: 클라이언트 `.env`에는 JWT 페이로드가 `role: "anon"`인 공개 `GAHWA_SUPABASE_ANON_KEY`만 주입한다(`service_role` 키는 평문·JWT 페이로드 디코딩 양쪽에서 런타임 자동 차단).
- [ ] **마이그레이션 정본 검토**: `supabase/migrations/20261229000001_stage_c_family_archive.sql`의 기존 0073 `family_letters` 무접촉 분리(`family_archive_letters` 독립 신설), 무재귀 RLS(`public.my_family_id()`), `allow_ai_training = false` DB CHECK, `voice_qr_tokens`/`presence_events` `UPDATE` 차단, 최대 8명 무료 구성원 `SECURITY DEFINER` 트리거(직접 실행 회수)를 확인했다.
