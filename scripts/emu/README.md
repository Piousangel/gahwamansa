# 에뮬레이터 확인 도우미

앱 화면을 바꾸면 에뮬레이터(또는 실기기) 캡처를 직접 본 뒤에만 완료로 본다(`docs/team/OPERATING.md` 실기기 캡처 관문). 이 폴더는 그 확인을 손으로 반복하지 않게 하는 작은 도구다.

## 준비
- SDK: `/opt/homebrew/share/android-commandlinetools`(다른 곳이면 `ADB` 환경 변수로 adb 경로), AVD `gahwa_parent`.
- 기본 상태(확인 뒤 돌려놓기): `scripts/emu/restore.sh` — 320×640dp(`wm size 960x1920`, 밀도 480), 글자 200%(`font_scale 2.0`), 제스처 내비.
- staging 앱 `com.bumojasik.app.staging` 이 설치돼 있어야 한다(`docs/team/RELEASE.md`).

## 서버 없이 보기(fake API)
1. `app/src/lib/config.local.ts`(gitignore — 커밋하지 않는다)에:
   ```ts
   import type {AppEnv} from './env';
   const local: Partial<AppEnv> = {API_MODE: 'fake', SUPABASE_URL: ''};
   export default local;
   ```
2. Metro 를 **다시** 띄운다(선택 파일이라 새로 생기면 `--reset-cache` 가 필요): `cd app && npx react-native start --port 8092 --reset-cache`
3. `adb reverse tcp:8092 tcp:8092`, 앱 개발 설정의 서버 주소(`debug_http_host`)를 `localhost:8092` 로.
4. fake 에서는 연결 번호 `123456` 이 통과한다. 끝나면 `config.local.ts` 를 지운다.

## 도구
| 파일 | 하는 일 |
|---|---|
| `adbui.py find "<글자>"` | 화면에서 그 글자를 가진 요소 위치만 출력 |
| `adbui.py tap "<글자>" [--exact] [--wait 초]` | 글자가 나올 때까지 기다렸다가 누름. 우리 앱이 앞에 있을 때만, 화면 아래 200px(Dock·띠)는 누르지 않음 |
| `adbui.py key <숫자>` | 번호 화면 키 누르기 |
| `p1c.sh <wm크기> <배율> <저장 경로>` | fake 앱 → 부모님 → 123456 → 연결 확인 화면 캡처·화면 트리·Dock 넘침 표시 여부 |
| `restore.sh` | 기본 상태로 돌려놓기 |

## 겪은 일(같은 실수 안 하기)
- 번들을 만드는 중에 좌표로 탭을 보내면 런처의 다른 앱이 열린다 → 늘 `adbui.py tap`(글자가 나온 뒤에만 누름)을 쓴다.
- `'더 있음'` 띠(본문 아래 24dp)에 걸친 요소를 누르면 아무 일도 없다 → 먼저 `adb shell input swipe` 로 올린다.
- 맥 부하가 아주 높으면(load 150 이상) 앱·System UI 가 '응답 없음'을 띄운다. 우리 앱 창이면 'Wait'를 누르고, 계속되면 부하가 내려간 뒤 다시 한다.
- zsh 에서 `for c in "960x1920 1.3 이름"; do p1c.sh $c; done` 은 인자를 나누지 않는다 → `bash -c` 안에서 돌리거나 인자를 따로 쓴다.
- 앱이 화면에 쓰는 줄바꿈 방지 문자(NBSP) 때문에 Maestro 정규식의 `' '` 가 맞지 않는다 → `.` 을 쓴다(D-45).
