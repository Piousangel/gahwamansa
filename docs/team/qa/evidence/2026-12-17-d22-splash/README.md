# 12-17 D-22 스플래시 → 첫 화면 전환 (에뮬레이터 화면 녹화)

- 에뮬레이터 gahwa_parent(API 35, 320×640dp·글자 200%·제스처 내비). staging **디버그** 빌드 + Metro(fake API).
- 방법:
  - `adb shell screenrecord` 로 콜드 스타트를 3번 녹화했습니다.
  - `ffmpeg -fps_mode passthrough` 로 화면이 바뀐 프레임만 뽑았습니다.
  - 프레임마다 바탕색과 심볼 상자를 재서 시각을 맞췄습니다.
- 그림은 400px 폭으로 줄인 프레임입니다.

## 1. 콜드 스타트(디버그): 시스템 스플래시 뒤 약 1.1~1.4초 검은 화면 — 디버그 전용으로 판단
| 파일 | 녹화 시각(r1) | 화면 |
|---|---|---|
| `cold-1-native-splash.png` | 1.53초 | 시스템 스플래시(종이색 + 심볼, staging 은 T 배지) |
| `cold-2-splash-fading.png` | 2.56초 | 스플래시 심볼이 흐려지며 걷힘 |
| `cold-3-darkening.png` | 2.73초 | 위에서부터 어두워짐 |
| `cold-4-black.png` | 2.93초 | 검은 화면(3.84초까지) |
| `cold-5-first-screen.png` | 3.86초~ | 첫 화면(역할 선택)이 바로 나옴. JS 대기 심볼·심볼 이동은 보이지 않음 |

- 3번 모두 같았습니다. 첫 화면은 3.86초·4.04초·4.23초에 나왔고, 그 전 약 1.1~1.4초는 아무것도 그려지지 않았습니다.
- **원인(로그 근거):** 디버그 빌드는 JS 를 Metro 에서 받는 동안 'Loading from Metro' 팝업 창(PopupWindow)을 띄웁니다.
  - 팝업이 먼저 그려진 직후 시스템이 스플래시 퇴장을 시작했습니다. 기록: `viewroot_draw_event … PopupWindow reportDrawFinished` 바로 뒤 `jank_cuj_events_begin`, 0.4초 뒤 `Splash Screen … EXITING`.
  - 그런데 액티비티 창은 아직 `setKeepOnScreenCondition` 으로 그리기를 막고 있었습니다(`Canceling draw. cancelDueToPreDrawListener=true`).
  - 그래서 그 사이가 검게 보였습니다.
- 출시 빌드에는 이 팝업이 없어, 스플래시가 앱 첫 그림까지 남는 것이 정상입니다.
- **D-22 본래 판정(스플래시 심볼 → JS 대기 심볼 크기·자리 튐)은 디버그 빌드로는 할 수 없습니다.** 넘겨받는 순간이 검은 화면에 가립니다.
  - 출시(또는 staging release) 빌드 콜드 스타트 녹화가 필요합니다. 이번에는 빌드하지 않았습니다. 무거운 빌드이고, env 파일을 작업 트리로 옮겨야 해서입니다.
  - 코드상 크기·자리는 같습니다. 164dp, 가운데에서 2dp 위이고 `splash.test.tsx` 가 디자이너 생성기 값과 대조합니다.
  - 그림도 같은 3D 심볼입니다(`symbol-3d-164.png`). 처음 지적 '3D → 평면판'은 11-17 D안 이후 해당 없습니다.
  - staging 만 시스템 스플래시에 T 배지가 있어 넘겨받을 때 배지가 사라집니다. production 은 배지가 없습니다.

## 2. 찾아서 고친 것: 앱이 켜진 채 글자 크기를 바꾸면 약 3초 멈춤 + 검은 화면(출시 빌드에도 해당)
- **재현:** 앱을 연 채 `settings put system font_scale 1.3`.
  - `configChanges` 에 `fontScale` 이 없어 액티비티가 다시 만들어집니다(`wm_relaunch_resume_activity`, destroy → create).
  - 접근성 설정에서 글자 크기를 바꿀 때와 같은 경로입니다.

| 파일 | 화면 |
|---|---|
| `font-before-1-frozen.png` | 바꾼 뒤 약 2초 동안 옛 배치 그대로 멈춤 |
| `font-before-2-darkening.png` → `font-before-3-black.png` | 어두워진 뒤 약 0.9초 검은 화면 |
| `font-before-4-redrawn.png` | 바꾼 지 약 3.2초 뒤에야 새 배치(= 3초 안전장치) |
| `font-after-1-crossfade.png` → `font-after-2-redrawn.png` | 고친 뒤: 약 0.5초 안에 새 배치로 겹쳐 바뀜, 멈춤·검은 화면 없음 |
| `font-after-3-back-to-200.png` | 고친 뒤 1.3 → 2.0 도 약 0.4초 안에 새 배치 |

- **원인:** 생명 주기가 서로 다릅니다.
  - 네이티브(`MainActivity.onCreate`)는 액티비티를 만들 때마다 `SplashState.ready=false` 로 스플래시 대기를 다시 겁니다.
  - JS 의 걷기 신호(`hideNativeSplash`)는 모듈 전역 `hidden` 으로 **프로세스에 한 번**만 보냈습니다.
  - 그래서 새 액티비티는 3초 안전장치가 풀릴 때까지 그려지지 않았습니다.
  - 시스템이 앱 창을 잠시 내렸다가 다시 만드는 경우(백그라운드에서 액티비티만 정리된 뒤 최근 앱으로 복귀)도 같은 경로입니다.
- **고침:** 걷기 신호를 `AppRoot` 마운트(= 액티비티 하나)마다 첫 onLayout 에 한 번 보냅니다(`useRef`).
  - 네이티브 `hide()` 는 몇 번 불러도 같습니다.
  - 시험 `splash.test.tsx` '새 화면 틀마다 첫 onLayout 에 한 번 걷는다'는 고치기 전에 실패하는 것을 확인했습니다(1회 ≠ 2회).
- 남은 것: 다시 만들어진 액티비티는 화면 쌓임(내비게이션 상태)을 처음부터 시작합니다. RN 기본 동작이고 이번 범위 밖입니다. 대기열 D-50 에 적었습니다.
