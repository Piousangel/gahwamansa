# GHDS v1.2 — 가화만사성 Heirloom Senior Warmth Design & Motion System 정본 명세서

- **버전**: `GHDS v1.2.0` (`GHDS_VERSION = '1.2.0'`)
- **코드 정본(SSOT)**:
  - 컬러·타이포·간격·반경·고도·상태 토큰: `app/src/design-system/ghdsTokens.ts`
  - 모션·스프링·이징·안전 상한 해석기: `app/src/design-system/ghdsMotion.ts`
  - 배럴 진입점: `app/src/design-system/index.ts`
  - 비-상업 공용 프리미티브: `app/src/ui/ghds/GhdsText.tsx`, `app/src/ui/ghds/GhdsBackBar.tsx`, `app/src/ui/ghds/GhdsPressable.tsx`
  - 자동 드리프트 린트 게이트: `app/__tests__/ghdsDriftLint.test.ts`
- **아키텍처 방화벽**: 100% 비-상업 순수 디자인 시스템 계층. `ParentStack`(어르신 영구 무상업·무결제 영역)과 `ChildStack`(자녀 기록·단권 소책자 영역) 양쪽 모두에서 상업 침투 없이 안전하게 참조한다 (`ParentStack BFS 0 violations`).

---

## 1. 철학 — 왜 토스 디자인 시스템(TDS)보다 더 뾰족해야 하는가

토스 디자인 시스템(TDS)은 20~40대 핀테크 고속 거래와 디지털 효율에 최적화된 **차가운 산세리프·고속 스프링·화이트/블루** 문법이다. 가화만사성은 반대로 **70~80대 부모님과 30~50대 자녀가 목소리와 사진으로 한 권의 가보(Heirloom)를 남기는 가족 앱**이다.

GHDS v1.2는 TDS의 "모든 픽셀·상태·모션을 코드 SSOT와 자동 린트로 강제한다"는 엄격함을 계승하면서, 시니어 인지·시각·전정안전과 한국 종이·인장·호박빛 물성에서 TDS·Aura·Storyworth·Apple HIG를 초월한다.

| 차원 | TDS (핀테크 기준) | **GHDS v1.2 (가화만사성 Heirloom Senior Warmth)** |
| --- | --- | --- |
| 표면 물성 | 순백 `#FFFFFF` + 쿨 그레이 카드 | **코튼 한지 `#F5EFE6` + 면지 매트 `#EBE2D5` 0px 톤 리프트** / 야간 **True Black OLED `#000000`** |
| 타이포그래피 | 단일 산세리프 중심, 13~17pt 본문 | **`MaruBuri`(명조 감성 제호) + `Pretendard`(명료한 본문·숫자)**, 시니어 **최소 `18pt+` / 권장 `20pt+` / `2.0x` 확대** |
| 접근성 명암비 | WCAG AA(`4.5:1`) 중심 | **전 2테마 5종 상태 알파 합성 포함 전 텍스트 WCAG AAA(`>= 7.0:1`, 실측 최솟값 `7.23:1`) + 전 비텍스트 SC 1.4.11(`>= 3.0:1`, 실측 최솟값 `3.17:1`)** |
| 모션 리듬 | 180~350ms 경쾌한 핀테크 바운스 | **느린 호흡(`>= 2200ms`) · 한지 펼침 3단계 아크(`Anticipation→Unfold→Settle`) · 매화 인장 착지 + 최대 6조각 종이꽃 · 0Hz 점멸 · Frame-0 플래시 0** |
| 아키텍처 방화벽 | 단일 앱 내 커머스/금융 혼재 | **`ParentStack` 영구 무상업 물리 방화벽(`BFS 0 violations`) + 5대 자동 드리프트 린트** |

---

## 2. Foundation — 시니어 안전 접근성 불변식

GHDS v1.2의 모든 시니어 대면 화면 및 공용 촉각 컴포넌트는 아래 7개 불변식을 코드와 자동 검증으로 영구 강제한다.

1. **본문·주버튼 글자 크기 하한**: 시니어 텍스트 최소 **`18pt+`** (`elderMinFontSizePt = 18`), 시니어 핵심 본문·상태·주버튼 권장 **`20pt+`** (`elderRecommendedBodyPt = 20`).
2. **터치 타겟 하한**: 모든 누를 수 있는 컨트롤 최소 **`48dp+`** (`touchMin = 48`, 자녀 최소 `touchChildMin = 48`, 자녀 주 행·CTA `touchChildPrimary = 56`), 시니어 보조 버튼 **`52dp+`** (`touchElderSecondary = 52`), 시니어 주 캡슐 버튼 **`58dp+`** (`touchElderPrimary = 58`), 시니어 녹음·상단 돌아가기 **`64dp+`** (`touchElderRecord = 64`).
3. **터치 간격 하한**: 인접 인터랙티브 요소 간격 최소 **`12dp+`** (`touchGapMin = 12`).
4. **동적 글자 확대(Font Scaling)**: 시니어 본문·상태·안내·버튼 `elderMaxFontScale = 2.0`, 시니어 고정 상단 크롬(`GhdsBackBar`) `elderFixedChromeMaxFontScale = 1.5`, 자녀 보조 메타 `childMaxFontScale = 1.5`, 2글자 낙관 인장 장식 `sealGlyphMaxFontScale = 1.2`. `360dp` 좁은 화면과 `2.0x` 확대에서도 레이아웃 점프(0-CLS) 및 가로 잘림 0건.
5. **명암비 불변식 (WCAG AAA & SC 1.4.11)**:
   - 모든 텍스트(`default` / `pressed` / `disabled` / `loading` / `error` 상태 `opacity` 알파 합성 포함): **`>= 7.0:1`** (WCAG AAA).
   - 모든 비텍스트 UI 그래픽(호박빛 호흡 링, 진행 트랙 `inkTrack`, 책등 전개선, 매화 낙관, 종이꽃 6조각): 알파 합성 실측 **`>= 3.0:1`** (WCAG 2.1 SC 1.4.11).
6. **전정·광과민 안전**: 3Hz 이상 점멸 **0건** (`maxFlashHz = 0`), 반복 호흡 주기 **`2200ms ~ 2800ms`** (`<= 0.455Hz < 0.5Hz`), 3D 과회전 **`0도`** (`maxRotationDeg = 0`), 이동 변위 **`<= 14dp`**, 크기 진폭 **`<= 8%`**.
7. **OS 동작 줄이기(`reduceMotion`) & Frame-0 무플래시**: `useResolvedReduceMotion()` 비동기 판정 전(`null`) 첫 프레임 애니메이션 호출 **0회**. `reduceMotion = true` 시 팽창·이동·종이꽃 0건, 정적 온기 및 `reduceFade` 투명도 페이드 **`<= 220ms`** (표준 `160ms`).

---

## 3. 2테마 OKLCH + Hex 시맨틱 컬러 토큰 (27/27 1:1 정본 · Python 실측 검증)

### 3.1 Theme 1: Warm Hanji Heirloom (`hanji`) — 주간 본체 (27종 전수)

| 시맨틱 토큰 | sRGB Hex / RGBA | OKLCH 좌표 | 용도 | 대표 명암비 (Python 실측) |
| --- | :---: | --- | --- | --- |
| `bgPrimary` | `#F5EFE6` | `oklch(0.9543 0.0136 78.3)` | 코튼 한지 주 배경 | 기준면 |
| `bgSecondary` | `#EBE2D5` | `oklch(0.9164 0.0200 77.3)` | 면지 매트 톤 리프트 (0px 보더) | 기준면 |
| `surfaceElevated` | `#FAF6F0` | `oklch(0.9746 0.0090 78.3)` | 따뜻한 크림 카드 / 낙관 텍스트 배경 | 기준면 |
| `surfaceRecording` | `#F5EAE4` | `oklch(0.9440 0.0144 50.8)` | 녹음·재생 온기 리프트 표면 | 기준면 |
| `surfacePressed` | `#E3D9CA` | `oklch(0.8892 0.0230 78.2)` | 누름 상태 한지 눌림 | 기준면 (`textPrimary` `11.93:1`, `@0.88` `8.79:1` **AAA**) |
| `surfaceDisabled` | `#E3D9CA` | `oklch(0.8892 0.0230 78.2)` | 비활성 정적 표면 | 기준면 (`textDisabled` `7.23:1` **AAA**) |
| `surfaceError` | `#F7E6E2` | `oklch(0.9374 0.0194 33.4)` | 부드러운 오류 안내 표면 | 기준면 (`textError` `9.66:1` **AAA**) |
| `textPrimary` | `#231D19` | `oklch(0.2363 0.0120 55.7)` | 먹빛 주 본문·제목 | `14.57:1` (`bgPrimary`), `12.98:1` (`bgSecondary`), `15.47:1` (`surfaceElevated`) **AAA** |
| `textSecondary` | `#433931` | `oklch(0.3526 0.0195 60.8)` | 보조 메타·안내 | `9.83:1` (`bgPrimary`), `10.44:1` (`surfaceElevated`) **AAA** |
| `textMuted` | `#3E342C` | `oklch(0.3332 0.0198 60.7)` | 면지 매트 위 보조 본문 | `10.60:1` (`bgPrimary`), `9.45:1` (`bgSecondary`) **AAA** |
| `textWarm` | `#FAF6F0` | `oklch(0.9746 0.0090 78.3)` | 먹빛·매화 적갈 표면 위 크림 글자 | `15.47:1` (`textPrimary`), `9.22:1` (`accentPrimary`) **AAA** |
| `textAccent` | `#682312` | `oklch(0.3587 0.1031 35.0)` | 매화 잉크 강조 제목 | `10.00:1` (`bgPrimary`), `8.91:1` (`bgSecondary`), `9.67:1` (`surfaceRecording`) **AAA** |
| `textOnAccent` | `#FAF6F0` | `oklch(0.9746 0.0090 78.3)` | 매화 적갈 주 CTA·낙관 글자 | `9.22:1` (`accentSurface`), `15.47:1` (`textPrimary`) **AAA** |
| `textDisabled` | `#4A4038` | `oklch(0.3792 0.0192 60.8)` | 비활성 고대비 글자 (`opacity: 1.0`) | `7.23:1` (`surfaceDisabled`), `8.83:1` (`bgPrimary`) **AAA** |
| `textError` | `#6E180C` | `oklch(0.3560 0.1217 31.2)` | 오류 안내 글자 | `9.66:1` (`surfaceError`), `10.21:1` (`bgPrimary`) **AAA** |
| `accentPrimary` | `#762A18` | `oklch(0.3943 0.1110 34.6)` | 매화 적갈 주 강조·밀랍 낙관 | `8.69:1` (`bgPrimary`), `4.97:1` (@0.78 on `surfaceRecording`) **SC 1.4.11** |
| `accentSurface` | `#762A18` | `oklch(0.3943 0.1110 34.6)` | 주 강조 캡슐 배경 | `8.69:1` (`bgPrimary`), `textOnAccent` `9.22:1` **AAA** |
| `accentSecondary` | `#56614E` | `oklch(0.4773 0.0327 132.2)` | 솔잎 보조·종이꽃 | `5.71:1` (`bgPrimary`), `4.40:1` (@0.86 on `surfaceElevated`) **SC 1.4.11** |
| `accentWarmDot` | `#A8462E` | `oklch(0.5201 0.1349 35.0)` | 비텍스트 밀랍 방점·진행 포인트 | `5.06:1` (`bgPrimary`), `4.51:1` (`bgSecondary`) **SC 1.4.11** |
| `voiceAmberCore` | `#8C4718` | `oklch(0.4761 0.1101 50.6)` | 호박빛 음성 호흡 코어·내부 링 | `3.17:1` (@0.72 on `bgSecondary`), `3.48:1` (@0.74 on `surfaceRecording`) **SC 1.4.11** |
| `voiceAmberGlow` | `#7A431D` | `oklch(0.4428 0.0915 52.5)` | 호박빛 호흡 외곽 파동 | `3.40:1` (@0.72 on `bgSecondary`) **SC 1.4.11** |
| `voiceAmberEmphasis` | `#9B5624` | `oklch(0.5253 0.1109 53.2)` | 호박빛 음성 강조(비텍스트) | `4.90:1` (`bgPrimary`), `4.37:1` (`bgSecondary`), `5.20:1` (`surfaceElevated`) **SC 1.4.11** |
| `hanjiPetal` | `#78634B` | `oklch(0.5138 0.0448 70.3)` | 닥나무 면지 종이꽃 조각 | `4.28:1` (@0.90 on `surfaceElevated`) **SC 1.4.11** |
| `hanjiSpine` | `#5D4A36` | `oklch(0.4234 0.0404 67.8)` | 한지 책등 전개 음영 | `4.69:1` (@0.82 on `bgPrimary`) **SC 1.4.11** |
| `inkTrack` | `#786652` | `oklch(0.5220 0.0378 69.8)` | 만년필 잉크 고대비 진행 트랙 | `4.81:1` (`bgPrimary`), `4.28:1` (`bgSecondary`), `5.10:1` (`surfaceElevated`) **SC 1.4.11** |
| `statusError` | `#7A1C10` | `oklch(0.3838 0.1305 30.8)` | 오류 아이콘·표시기 | `8.68:1` (`surfaceError`) **SC 1.4.11** |
| `scrim` | `rgba(35, 29, 25, 0.56)` | 반투명 먹빛 모달 배경막 | 모달·시트 뒤 배경 가림막 | 오버레이 전용 |

### 3.2 Theme 2: Night True Black OLED (`nightOled`) — 야간 탁상 액자 (27종 전수)

| 시맨틱 토큰 | sRGB Hex / RGBA | OKLCH 좌표 | 용도 | 대표 명암비 (Python 실측) |
| --- | :---: | --- | --- | --- |
| `bgPrimary` | `#000000` | `oklch(0.0000 0.0000 0.0)` | 순수 블랙 OLED 배경 (픽셀 소등) | 기준면 |
| `bgSecondary` | `#12100E` | `oklch(0.1747 0.0052 67.5)` | 야간 카드 표면 | 기준면 |
| `surfaceElevated` | `#120B07` | `oklch(0.1576 0.0151 53.0)` | 야간 웜 OLED 보조 표면 | 기준면 |
| `surfaceRecording` | `#1E120C` | `oklch(0.1964 0.0232 47.5)` | 야간 음성 녹음·재생 표면 | 기준면 (`textAccent` `7.99:1` **AAA**) |
| `surfacePressed` | `#1F1814` | `oklch(0.2161 0.0136 51.4)` | 야간 누름 상태 표면 | 기준면 (`textPrimary` `14.73:1`, `@0.88` `11.62:1` **AAA**) |
| `surfaceDisabled` | `#1B1815` | `oklch(0.2114 0.0075 67.4)` | 야간 비활성 표면 | 기준면 (`textDisabled` `7.64:1` **AAA**) |
| `surfaceError` | `#24100D` | `oklch(0.2017 0.0345 29.5)` | 야간 오류 배경 | 기준면 (`textError` `10.03:1` **AAA**) |
| `textPrimary` | `#F3EAE0` | `oklch(0.9414 0.0166 70.5)` | 야간 주 본문 | `17.66:1` (`bgPrimary`), `15.96:1` (`bgSecondary`), `16.40:1` (`surfaceElevated`) **AAA** |
| `textSecondary` | `#DE9A78` | `oklch(0.7449 0.0944 47.4)` | 야간 보조 메타·날짜 | `9.00:1` (`bgPrimary`), `8.14:1` (`bgSecondary`) **AAA** |
| `textMuted` | `#D6C5B5` | `oklch(0.8332 0.0291 65.7)` | 야간 보조 안내 | `12.51:1` (`bgPrimary`), `11.31:1` (`bgSecondary`) **AAA** |
| `textWarm` | `#F0D5C2` | `oklch(0.8904 0.0396 57.3)` | 야간 큰글씨 자막 | `15.00:1` (`bgPrimary`), `13.56:1` (`bgSecondary`) **AAA** |
| `textAccent` | `#E89872` | `oklch(0.7516 0.1096 46.0)` | 호박빛 야간 시계·포커스 텍스트 | `9.17:1` (`bgPrimary`), `8.29:1` (`bgSecondary`), `7.99:1` (`surfaceRecording`) **AAA** |
| `textOnAccent` | `#F5B896` | `oklch(0.8304 0.0846 50.3)` | 야간 다크 앰버 캡슐 글자 | `10.05:1` (`accentSurface`) **AAA** |
| `textDisabled` | `#B7A89A` | `oklch(0.7405 0.0263 65.5)` | 야간 비활성 고대비 글자 (`opacity: 1.0`) | `7.64:1` (`surfaceDisabled`), `9.08:1` (`bgPrimary`) **AAA** |
| `textError` | `#FFABA0` | `oklch(0.8201 0.1010 27.7)` | 야간 오류 글자 | `10.03:1` (`surfaceError`), `11.58:1` (`bgPrimary`) **AAA** |
| `accentPrimary` | `#E89872` | `oklch(0.7516 0.1096 46.0)` | 호박빛 야간 시계·포커스·활성 링 | `9.17:1` (`bgPrimary`), `4.79:1` (@0.72 on `bgSecondary`) **SC 1.4.11** |
| `accentSurface` | `#26170F` | `oklch(0.2220 0.0286 48.9)` | 야간 단일 캡슐 배경 | 기준면 (`textOnAccent` `10.05:1` **AAA**) |
| `accentSecondary` | `#9EB093` | `oklch(0.7352 0.0455 133.6)` | 야간 솔잎 장식 | `9.09:1` (`bgPrimary`), `6.34:1` (@0.86 on `bgSecondary`) **SC 1.4.11** |
| `accentWarmDot` | `#F0A882` | `oklch(0.7921 0.0996 48.7)` | 야간 비텍스트 방점 | `10.80:1` (`bgPrimary`), `9.76:1` (`bgSecondary`) **SC 1.4.11** |
| `voiceAmberCore` | `#E89872` | `oklch(0.7516 0.1096 46.0)` | 야간 음성 호흡 코어 | `4.88:1` (@0.74 on `surfaceRecording`), `4.79:1` (@0.72 on `bgSecondary`) **SC 1.4.11** |
| `voiceAmberGlow` | `#D4855E` | `oklch(0.6909 0.1112 46.6)` | 야간 호박빛 외곽 링 | `3.95:1` (@0.72 on `bgSecondary`) **SC 1.4.11** |
| `voiceAmberEmphasis` | `#F5B896` | `oklch(0.8304 0.0846 50.3)` | 야간 음성 강조 하이라이트 | `12.18:1` (`bgPrimary`), `11.01:1` (`bgSecondary`) **SC 1.4.11** |
| `hanjiPetal` | `#C9B49C` | `oklch(0.7815 0.0409 70.9)` | 야간 절제 종이꽃 | `7.88:1` (@0.90 on `bgSecondary`) **SC 1.4.11** |
| `hanjiSpine` | `#B89F84` | `oklch(0.7176 0.0478 69.1)` | 야간 책등 여운 | `5.73:1` (@0.82 on `bgPrimary`) **SC 1.4.11** |
| `inkTrack` | `#8F7A67` | `oklch(0.5938 0.0382 64.1)` | 야간 고대비 진행 트랙 | `5.15:1` (`bgPrimary`), `4.65:1` (`bgSecondary`), `4.78:1` (`surfaceElevated`) **SC 1.4.11** |
| `statusError` | `#FF8C7D` | `oklch(0.7619 0.1420 28.6)` | 야간 오류 아이콘 | `8.05:1` (`surfaceError`) **SC 1.4.11** |
| `scrim` | `rgba(0, 0, 0, 0.72)` | 반투명 블랙 모달 배경막 | 야간 모달·시트 배경 가림막 | 오버레이 전용 |

---

## 4. 타이포그래피 · 간격(4dp Grid) · 반경 · 고도 · 5종 컴포넌트 상태

### 4.1 타이포그래피 (`MaruBuri` + `Pretendard`, 로컬 번들 100%, 외부 CDN 0%)
- **Android 네이티브 규칙**: 커스텀 폰트 파일명(`MaruBuri-Bold`, `Pretendard-SemiBold` 등)을 `hybridFontStyle()`로 직접 매핑하고 `fontWeight`를 생략해 Roboto 폴백 및 페이크 볼드를 차단한다.
- **역할 위계 (`GHDS_TYPOGRAPHY.roles`)**:
  - `nightClock`: `64 / 68pt` (`Pretendard SemiBold`, `tabular-nums`, `1.5x`)
  - `elderCodeDisplay`: `52 / 64pt` (`Pretendard Bold`, `letterSpacing: 6`, `1.5x`) — 6자리 초대 번호 확인 카드 대형 숫자
  - `elderCodeDisplayOneLine`: `52 / 64pt` (`Pretendard Bold`, `letterSpacing: 1`, `1.2x`) — 좁은 폭·200% 큰글씨 한 줄 초대 번호
  - `elderTitleLarge`: `30 / 40pt` (`MaruBuri Bold`, `1.5x`) — 초대 번호 확인 화면 주 제호
  - `elderDisplay`: `29 / 38pt` (`MaruBuri SemiBold`, `2.0x`)
  - `elderTitleCompact`: `28 / 38pt` (`MaruBuri Bold`, `1.5x`) — 초대 번호 입력 0단계·오류 복구 화면 제호
  - `elderTitle`: `22 / 30pt` (`MaruBuri Bold`, `2.0x`)
  - `elderHeading`: `20 / 28pt` (`MaruBuri Bold`, `2.0x`)
  - `elderStatus` / `elderBody`: `20 / 29pt` (`Pretendard SemiBold` / `Regular`, `2.0x`)
  - `elderSerifBody`: `20 / 28pt` (`MaruBuri Regular`, `2.0x`) — 한지 소책자 헌사·인용 명조 본문
  - `elderButton`: `20 / 26pt` (`Pretendard SemiBold`, `2.0x`)
  - `elderMeta`: `18 / 26pt` (`Pretendard Medium`, `2.0x`) — 시니어 화면 절대 하한선
  - `childTitle` (`16 / 23pt`, `1.5x`), `childSubtitle` (`16 / 24pt`, `2.0x`), `childStatus` (`15 / 22pt`, `1.5x`), `childBody` (`14 / 21pt`, `1.5x`), `childMetaLabel` (`13.5 / 20pt`, `1.5x`), `childCaption` (`13 / 19pt`, `1.5x`), `childSealMicro` (`12 / 15pt`, `1.5x`) — 자녀 전용·소책자 메타 영역
  - `sealGlyph` (`16 / 20pt`, `1.2x`, `MaruBuri Bold`) — 2글자 낙관 인장 전용

### 4.2 간격(4dp Grid) · 반경 · 고도 (`GHDS_SPACING`, `GHDS_RADIUS`, `GHDS_ELEVATION`)
- **4dp 기본 격자**: `gridUnit=4`, `s1=4`, `s2=8`, `s3=12`, `s35=14`, `s4=16`, `s45=18`, `s5=20`, `screenPadX=22`, `s6=24`, `s8=32`, `bodyTopInset=4`, `bodyBottomInset=8`, `bodyGap=16`.
- **터치·슬롯 치수 불변식**: `touchMin=48`, `touchChildMin=48`, `touchChildPrimary=56`, `touchElderSecondary=52`, `touchElderPrimary=58`, `touchElderRecord=64`, `touchGapMin=12`, `tabBarHeight=68`, `orbSlotSizeDp=84`, `sealClusterSizeDp=60`, `sealStampSizeDp=52`, `coreDotSizeDp=18`, `checkingDotSizeDp=14`, `edgeCueWidthDp=4`, `edgeCueInsetDp=8`, `textColMinWidthDp=160`, `copyColMinWidthDp=170`.
- **반경**: `edgeCue=2`, `sealMini=6`, `checkingDot=7`, `coreDot=9`, `chip=10`, `emblem=11`, `sheet=12`, `photo/tile/sealStamp=14`, `surface=16`, `oledPhoto/row=18`, `capsule=999`.
- **고도 & 0px 보더 원칙**: 카드와 매트는 1px 테두리 박스 대신 **면지 톤 리프트(`borderWidth: 0`)**로 구분한다. 주 CTA 캡슐 및 기념일 표지 카드(`milestoneCoverCard`)에만 조각형 부드러운 그림자(`espressoCapsule` / `waxCapsule` / `oledCapsule` / `milestoneCoverCard`)를 허용한다.

### 4.3 5종 컴포넌트 상태 규격 (`GHDS_COMPONENT_STATES`)

시니어 가독성을 훼손하는 반투명 비활성(`opacity < 1.0`)을 배제하고, `disabled`와 `loading`도 `opacity: 1.00` 순수 표면·글자 톤 전환으로 **알파 합성 후 전 5종 상태·양 테마 WCAG AAA(`>= 7.0:1`)**를 100% 보장한다.

| 상태 | 불투명도 | 스케일 | 인터랙션 | 표면 토큰 | 글자 토큰 | 접근성 상태 & 실측 알파 합성 명암비 (`hanji` / `nightOled`) |
| --- | :---: | :---: | :---: | --- | --- | --- |
| `default` | `1.00` | `1.00` | 활성 | `surfaceElevated` | `textPrimary` | `busy: false, disabled: false` (`15.47:1` / `16.40:1` **AAA**) |
| `pressed` | `0.88` | `0.99` | 활성 | `surfacePressed` | `textPrimary` | 촉각 눌림 톤 전환 (`8.79:1` / `11.62:1` **AAA**) |
| `disabled` | `1.00` | `1.00` | 차단 | `surfaceDisabled` | `textDisabled` | `disabled: true` (`7.23:1` / `7.64:1` **AAA**) |
| `loading` | `1.00` | `1.00` | 차단 | `surfaceRecording` | `textAccent` | `busy: true, disabled: true` + 호박빛 호흡 (`9.67:1` / `7.99:1` **AAA**) |
| `error` | `1.00` | `1.00` | 활성 | `surfaceError` | `textError` | `accessibilityLiveRegion="polite"` (`9.66:1` / `10.03:1` **AAA**) |

---

## 5. Motion & Staging Grammar (연출·물리·이징 정본)

모든 모션은 `GHDS_SPRINGS`, `GHDS_DURATIONS`, `GHDS_EASINGS`, `resolveGhdsMotion(kind, { reduceMotion })`, `resolveGhdsEasing(Easing, key)`를 경유하며 **`useNativeDriver: true` + `opacity`/`transform` 전용(0-CLS)**으로 실행된다.

### 5.1 보이스 리플 (Amber Breath Ripple — `voiceBreath`)
- **스프링 기준 (`GHDS_SPRINGS.voiceBreath`)**: `stiffness: 72, damping: 18, mass: 1.2, useNativeDriver: true`.
- **호흡 주기**: 녹음 `2200ms` (`breathRecordingMs`), 재생 `2600ms` (`breathPlayingMs`), 대기 `2800ms` (`breathIdleMs`) — 모두 `>= 2200ms`, `<= 0.455Hz`, `maxFlashHz = 0`.
- **3단계 아크**: `Anticipation (18%)` → `Breath Peak (44%, breathSine)` → `Settle (38%, breathSine)`.
- **0ms 위상 표류 규칙**: 링 간 초기 스태거(`breathStaggerStepMs = 320ms × index`)는 반드시 `Animated.loop` **외부** `setTimeout`으로 분리하고, 언마운트 시 스태거 타이머와 루프를 즉시 정리한다.
- **컨테이너 안전 클램프**: 동심원 `[42dp, 58dp, 74dp]` × 최대 진폭 `<= 1.08` → 최대 팽창 직경 **`<= 79.92dp <= 84dp (orbSlotSizeDp)`** 완전 수용.

### 5.2 책장 넘김 (Hanji Page-Turn Unfold — `pageTurn`)
- **스프링 기준 (`GHDS_SPRINGS.pageTurn`)**: `stiffness: 165, damping: 24, mass: 1.0, useNativeDriver: true`.
- **3단계 아크**:
  1. **Anticipation (`60ms`, `gentleOut`)**: 미세한 종이 들림(`±12dp → ±13dp`), 책등 음영 심화(`0.45 → 0.82`).
  2. **Unfold (`200ms` open / `220ms` next·prev, `cubic-bezier(0.22, 1, 0.36, 1)`)**: 최고 속도 한지 본편 전개(`±13dp → ±1dp`, `scale → 0.999`).
  3. **Settle (`80ms` open / `100ms` next·prev, `gentleOut`)**: 여유로운 종이 안착(`translateX = 0`, `scale = 1`, `opacity = 1`, 책등 음영 `0`).
- **속도 비례 불변식**: `Unfold(Glide) 속도 > Anticipation 속도` 및 `Unfold 속도 > Settle 속도`.

### 5.3 밀랍·매화 인장 스탬프 (Heirloom Seal Stamp — `waxSealStamp`)
- **스프링 기준 (`GHDS_SPRINGS.waxSealStamp`)**: `stiffness: 210, damping: 22, mass: 1.05, useNativeDriver: true`.
- **3단계 아크**: `Anticipation (120ms)` → `Stamp Impact (280ms, sealLanding, scale 1.06 → 1.0)` → `Settle (420ms)` → `Auto-Settle (3600ms)`.
- **절제된 면지 종이꽃**: 최대 **`6조각`** (`maxPetalCount = 6`), 지속시간 `petalDurationMinMs = 620ms` ~ `petalDurationMaxMs = 700ms`, 솔잎(`#56614E`)·닥나무 한지(`#78634B`)·호박빛(`#8C4718`) 3색만 사용, 알파 합성 명암비 전 조각 **SC 1.4.11 `>= 3.0:1`**.

### 5.4 첫 10초 시니어 편안한 도착 (`calmArrival`)
- **스프링 기준 (`GHDS_SPRINGS.calmArrival`)**: `stiffness: 140, damping: 24, mass: 1.05, useNativeDriver: true`.
- **첫 10초 윈도우**: `calmArrivalFirstTenSecMs = 10000ms`.
- **3단계 안착**: `60ms` 들림 → `220ms` 한지 전개 → `100ms` 정갈한 안착 (`380ms` 총합), `transitionKey`당 1회만 실행.

### 5.5 `reduceMotion` 안전 폴백 규격
- OS 판정 전(`useResolvedReduceMotion() === null`): **Frame-0 애니메이션 호출 0회**, 정적 레이아웃 즉시 표시.
- `reduceMotion = true`:
  - `voiceBreath`: 팽창·루프 0회, 정적 온기 링(`staticOpacity` 알파 합성 `>= 3.0:1`) 유지.
  - `pageTurn` / `waxSealStamp` / `calmArrival`: 이동(`translateX/Y = 0`)·크기 변형(`scale = 1`)·종이꽃(`0조각`) 차단, `resolveGhdsEasing(Easing, 'reduceFade')` 투명도 크로스페이드 **`160ms`** (상한 `<= 220ms`, `useNativeDriver: true`).

---

## 6. 영구 안티패턴 (위반 시 자동 드리프트 린트 차단)

1. **작은 글씨 회귀**: `child*`·`sealGlyph` 전용 역할 외 모든 컴포넌트·인라인 스타일 내 `fontSize < 18` 금지.
2. **구독·압박 카피 및 금지어**: `"구독"`, `"매월"`, `"양장본"`, `"프리뷰"`, `"!"` 및 레포 38종 금지어(의료·감시·죄책감·유아화) 전면 금지.
3. **3Hz+ 점멸 및 어지러운 3D 회전**: `periodMs < 2200`, `rotateX/rotateY` 3D 플립, 0.5Hz 이상 반복 점멸 금지.
4. **1px Box-in-Box 네모 폼박스**: `borderWidth: 1` 중첩 카드/와이어프레임 금지(면지 톤 리프트 사용).
5. **`ParentStack` 상업 침투**: 부모 화면 경로에 결제·단권 소책자 상점·자녀 스택 모듈 단 1줄도 유입 금지.
6. **불법 React Native 보더 혼합**: 동일 스타일 객체 내 `borderWidth` + 단면 보더(`borderTopWidth` / `borderBottomWidth` / `borderLeftWidth` / `borderRightWidth`) + `borderRadius` 혼합 금지 (Android 렌더링 크래시·아티팩트 원천 차단).
7. **Raw Hex/RGBA/템플릿 색상 · Magic Duration/delay · 비-네이티브 드라이버 애니메이션 드리프트**: GHDS 적용 컴포넌트 내 `ghdsTokens.ts` 외부 원시·보간 색상 리터럴, `ghdsMotion.ts` 외부 매직 `duration`/`delay`/베지어 리터럴, `useNativeDriver: true`에 비-네이티브 스타일(`backgroundColor`/`width`/`height`/`borderWidth` 등) 바인딩 전면 금지.

---

## 7. GHDS v1.1 이관 부록 (버전 `1.1.0` · 레거시 핵심 3화면 + 야간 OLED 스택 이관)

### 7.1 버전 `1.1.0` 신규 비-상업 SSOT 토큰 정본

v1.1은 기존 2테마 52종 정밀 OKLCH+Hex 컬러(오차 `0.0000`, 전 텍스트 WCAG AAA `>= 7.23:1`, 전 비텍스트 SC 1.4.11 `>= 3.17:1`)를 100% 그대로 재사용하며, 핵심 3화면과 야간 OLED 동반 화면 이관에 필요한 타이포·간격·타이머 토큰만 비-상업 SSOT로 확장했다.

| 구분 | 신규 토큰 키 | 정본 값 | 용도 및 적용 화면 |
| --- | --- | :---: | --- |
| **타이포 (`GHDS_TYPOGRAPHY.roles`)** | `elderTitleLarge` | `30 / 40pt`, `MaruBuri Bold`, `1.5x` | `ConnectScreen` 연결 확인 주 제호 |
| **타이포 (`GHDS_TYPOGRAPHY.roles`)** | `elderTitleCompact` | `28 / 38pt`, `MaruBuri Bold`, `1.5x` | `ConnectScreen` 0단계 입력·오류 복구 제호 |
| **타이포 (`GHDS_TYPOGRAPHY.roles`)** | `elderCodeDisplay` | `52 / 64pt`, `Pretendard Bold`, 자간 `6`, `1.5x` | `ConnectScreen` 6자리 초대 번호 확인 카드 |
| **타이포 (`GHDS_TYPOGRAPHY.roles`)** | `elderCodeDisplayOneLine` | `52 / 64pt`, `Pretendard Bold`, 자간 `1`, `1.2x` | `ConnectScreen` 좁은 폭·200% 큰글씨 한 줄 초대 번호 |
| **간격 (`GHDS_SPACING`)** | `s45` / `screenPadX` | `18dp` / `22dp` | 카드 내부 여백(`SundayInterviewScreen`, `ConnectScreen`) · 화면 좌우 여백(`ParentLivingFrameScreen`, `StandByDeskFrameView`) |
| **간격 (`GHDS_SPACING`)** | `touchElderRecord` | `64dp` | `SundayInterviewScreen` 녹음 주 버튼 · `ConnectScreen` 돌아가기 캡슐(`GhdsBackBar`) 및 하단 링크 터치 영역 |
| **간격 (`GHDS_SPACING`)** | `bodyTopInset` / `bodyBottomInset` / `bodyGap` | `4dp` / `8dp` / `16dp` | `ConnectScreen` 첫 화면 접힘 계산 및 섹션 간격 |
| **시간 (`GHDS_DURATIONS`)** | `interviewTickMs` | `1000ms` | `SundayInterviewScreen` 구술 녹음 경과 초 시계 간격 |
| **시간 (`GHDS_DURATIONS`)** | `interviewMaxDurationMs` | `180000ms` | `SundayInterviewScreen` 일요 구술 3분 녹음 상한 |
| **시간 (`GHDS_DURATIONS`)** | `standByClockPollMs` | `30000ms` | `StandByDeskFrameView` 야간 OLED 시계 갱신 간격 |

### 7.2 레거시 핵심 3화면 + 야간 OLED 동반 화면 이관 매트릭스 (드리프트 0건)

| 화면 구분 | 대상 파일 | 이관 전 레거시 참조 (제거) | 이관 후 GHDS v1.1 정본 토큰 (OKLCH+Hex) | 보존된 핵심 기능 |
| --- | --- | --- | --- | --- |
| **홈 (거실 액자)** | `app/src/features/frame/ParentLivingFrameScreen.tsx` | `hybridColors.cottonHanji`, `hybridColors.waxInk`, `hybridRadii.photo` | `GHDS_COLORS.hanji.bgPrimary` (`#F5EFE6` · `oklch(0.9543 0.0136 78.3)`), `textAccent` (`#682312` · `oklch(0.3587 0.1031 35.0)`), `GHDS_RADIUS.photo`, `GHDS_SPACING` | `0.85x` 또렷 듣기 · `AmberBreathRing` · `ElderCalmArrivalCue` · `ElderCalmArrivalFrame` · 위젯 동기화 |
| **홈 동반 (야간 OLED)** | `app/src/features/frame/StandByDeskFrameView.tsx` | `hybridColors.oledBlack/oledAmber/oledAmberMeta`, `hybridRadii.oledPhoto`, `30_000` 리터럴 | `GHDS_COLORS.nightOled.bgPrimary` (`#000000` · `oklch(0.0000 0.0000 0.0)`), `accentPrimary` (`#E89872` · `oklch(0.7516 0.1096 46.0)`), `textSecondary` (`#DE9A78` · `oklch(0.7449 0.0944 47.4)`), `GHDS_RADIUS.oledPhoto`, `GHDS_DURATIONS.standByClockPollMs` | True Black OLED 야간 시계 · `0.85x` 또렷 듣기 · 충전 대기 접힘 |
| **음성 녹음 (일요 구술)** | `app/src/features/interview/SundayInterviewScreen.tsx` | `1000` 타이머 리터럴, 하드코딩 `minHeight={52/58/64}`, GHDS 미참조 | `GHDS_DURATIONS.interviewTickMs` (`1000ms`), `interviewMaxDurationMs` (`180000ms`), `GHDS_SPACING.touchElderSecondary`/`touchElderPrimary`/`touchElderRecord`/`s45`/`s5`/`s4`/`touchGapMin` | 52주 일요 구술 · 4계절 챕터 · `AmberBreathRing` · `WarmSealCelebrationBanner` · `syncAdapter` 멱등 저장 |
| **가족 초대 (6자리 연결)** | `app/src/features/link/ConnectScreen.tsx` | `ui/tokens` (`color.*`, `layout.*`, `radius.*`), `ui/ds/roles`, `hybridTokens`, `<Text20 size={...}>` 5건, `../../app/*` 3건, 주석 금지어 3건 | `GHDS_COLORS.hanji.bgPrimary`/`bgSecondary`/`surfaceElevated`/`textPrimary` (`#231D19` · `oklch(0.2363 0.0120 55.7)`)/`textSecondary` (`#433931` · `oklch(0.3526 0.0195 60.8)`)/`textAccent`/`textError` (`#6E180C` · `oklch(0.3560 0.1217 31.2)`)/`accentPrimary` (`#762A18` · `oklch(0.3943 0.1110 34.6)`)/`statusError` (`#7A1C10` · `oklch(0.3838 0.1305 30.8)`), `GhdsText`, `GhdsBackBar`, `state/session` | 6대 에러 복구 · 초대 호스트 화이트리스트 붙여넣기 · `CheckingAmberDot` · `ElderCalmArrivalCue` · `Consent` 핸드오프 |

---

## 8. GHDS v1.2 이관 부록 (버전 `1.2.0` · 자녀 서브화면 전면 이관 및 L-01/L-02 해소)

### 8.1 버전 `1.2.0` 신규 비-상업 SSOT 토큰 및 Sprint 2 Low(`L-01`, `L-02`) 해소

v1.2는 기존 2테마 52종 정밀 OKLCH+Hex 컬러(오차 `0.0000`, 전 텍스트 WCAG AAA `>= 7.23:1`, 전 비텍스트 SC 1.4.11 `>= 3.17:1`)를 100% 유지하면서 자녀 서브화면 전면 이관에 필요한 비-상업 타이포·터치·반경·그림자·타이머 토큰을 추가하고, Sprint 2 QA Low 2건(`L-01`: `elderFixedChromeMaxFontScale = 1.5`, `L-02`: 본문 버전 `1.2.0` 및 `pressed @0.88` 실측 `8.79:1 / 11.62:1` 정합)을 일괄 해소했다.

| 구분 | 신규 토큰 키 | 정본 값 | 용도 및 적용 화면 |
| --- | --- | :---: | --- |
| **접근성 불변식 (`GHDS_TYPOGRAPHY.invariants`)** | `elderFixedChromeMaxFontScale` | `1.5` | `L-01` 해소 · `GhdsBackBar` 고정 상단 캡슐 바 글자 확대 상한 |
| **타이포 (`GHDS_TYPOGRAPHY.roles`)** | `elderSerifBody` | `20 / 28pt`, `MaruBuri Regular`, `2.0x` | `MagazineSpreadModal` 기념일 표지 가족 헌사 큰글씨 명조 |
| **타이포 (`GHDS_TYPOGRAPHY.roles`)** | `childSubtitle` / `childMetaLabel` / `childCaption` / `childSealMicro` | `16/24 (2.0x)` · `13.5/20 (1.5x)` · `13/19 (1.5x)` · `12/15 (1.5x)` | `MagazineSpreadModal` 한지 소책자 폴리오·호수·배지·세로 낙관 인장 |
| **간격 (`GHDS_SPACING`)** | `touchChildMin` / `touchChildPrimary` / `tabBarHeight` | `48dp` / `56dp` / `68dp` | 자녀 화면 버튼·칩 최소 터치 영역(`48dp+`), 주 설정 행·CTA(`56dp`), 하단 3탭 바 높이(`68dp`) |
| **반경 (`GHDS_RADIUS`)** | `sealMini` / `chip` / `sheet` | `6dp` / `10dp` / `12dp` | 세로 낙관 상자, 칩·배지, 시트·소책자 지면 카드 |
| **고도 (`GHDS_ELEVATION`)** | `milestoneCoverCard` | `elevation: 3` / `0px 8px 24px rgba(35, 29, 25, 0.14)` | `MilestoneCoverShowcase` A5 기념일 한지 표지 카드 그림자 |
| **시간 (`GHDS_DURATIONS`)** | `voiceRecordTickMs` / `copyFeedbackShortMs` / `copyFeedbackMs` / `connectionBannerMs` / `otpResendCooldownMs` / `otpValidWindowMs` | `200ms` / `2000ms` / `2500ms` / `6000ms` / `60000ms` / `600000ms` | 자녀 음성 녹음 타이머, 초대 복사 안내, 연결 배너 표시, 이메일 인증 재전송·유효 시간 |
| **비-상업 공용 프리미티브** | `GhdsPressable` · `useGhdsBackAction` · `navigation/backRegistry` | `>= 48dp` 터치 · `GHDS_COMPONENT_STATES.pressed` | 자녀 설정·앱 정보·알림 행·연결 배너의 RN 원시 `Pressable` 대체 및 스택 뒤로가기 통합 |

### 8.2 자녀 서브화면 전면 이관 매트릭스 (23개 화면·모달·섹션·크롬 + 공용 모듈 드리프트 0건)

| 영역 | 이관 대상 파일 | 이관 핵심 (GHDS v1.2 SSOT 직결 · 드리프트 0건 · ESLint 0 warnings) |
| --- | --- | --- |
| **자녀 루트·크롬** | `ChildStack.tsx`, `ChildChrome.tsx` | `GHDS_SPACING.tabBarHeight`, `GHDS_COLORS.hanji.bgSecondary`, `GHDS_ELEVATION.borderlessSurface`, `state/session`, `navigation/childParams` |
| **자녀 3탭 핵심 화면** | `ChildHome.tsx`, `ChildAlbumScreen.tsx`, `ChildPrintStoreScreen.tsx` | `GHDS_COLORS.hanji.*`, `GHDS_RADIUS.photo/sheet`, `GHDS_SPACING.touchChildMin/touchChildPrimary`, `GHDS_DURATIONS.copyFeedbackMs`, 금지어 0건 |
| **계절 달력 · 기념일 표지 · 16쪽 모달** | `FamilySeasonalCalendarSection.tsx`, `MilestoneCoverShowcase.tsx`, `MagazineSpreadModal.tsx` | `GHDS_COLORS.hanji.*`, `GHDS_ELEVATION.milestoneCoverCard`, `GHDS_RADIUS.*`, `GhdsText` 전면 치환(원시 `<Text>`·`fontSize` 0건), 닫기/이동 버튼 `48dp+` |
| **자녀 시트 · 배너 · 안내** | `ChildDialectPolishSheet.tsx`, `ChildDigitalPassSheet.tsx`, `ChildCheerSheet.tsx`, `ChildHomeEmpty.tsx`, `NewConnectionBanner.tsx`, `TitleDupNotice.tsx` | 1px 보더 제거(`0px` 톤 리프트), `GHDS_DURATIONS.voiceRecordTickMs`/`connectionBannerMs`, `GhdsText`, `GhdsPressable`, `Text20`/`ui/tokens`/`ds` 제거 |
| **`ChildStack` 직결 서브화면 (9종)** | `ChildGate.tsx`, `ChildLogin.tsx`, `RelationScreen.tsx`, `ChildCodeScreen.tsx`, `ChildWaitScreen.tsx`, `ChildSettings.tsx`, `ChildAppInfo.tsx`, `ChildNotifyPrompt.tsx`, `FamilyPushRow.tsx` | `GhdsBackBar`, `useGhdsBackAction`, `GhdsPressable`, `GhdsText`, `state/session`, `state/splash`, `navigation/childParams`, `shared/CodeShow`, `GHDS_DURATIONS.copyFeedback*`/`otp*` |

### 8.3 드리프트 린트 커버리지 확장 (`[GHDS-12]`, `[GHDS-13]`)
- **확장 차단 규칙**: CSS 명명 색상(`white`/`black`/`red` 등), `fontWeight` 리터럴(Android Roboto 폴백 방지), `ds.(color|radius|touch|space).*`, `size.touchMin`, `FONT_SCALE_MAX`, `color.done` 전면 차단.
- **감사 대상**: GHDS 코어·촉각 8파일(`[GHDS-02]`) + 시니어 핵심 4화면·프리미티브 2종(`[GHDS-10]`) + 자녀 서브화면 전면 23파일·`GhdsPressable`·`CodeShow`(`25`파일, `[GHDS-12]`) = **총 39개 파일 드리프트 0건 강제**.
