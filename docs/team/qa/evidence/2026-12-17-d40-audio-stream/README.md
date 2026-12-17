# 12-17 D-40·D-19·D-33 소리 스트림 (에뮬레이터)

- 에뮬레이터 gahwa_parent(API 35, 320×640dp·글자 200%, 제스처 내비). staging 디버그 빌드 + Metro.
- 가짜 API. 확인하려고 두 곳을 잠깐 고쳤고, 확인 뒤 되돌렸습니다. 서버에는 요청이 가지 않았습니다.
  - `selectApi.ts`: 사진 보기·떠올려 보기·둘 중 고르기를 마친 상태로 시작.
  - `bgmAsset.ts`: 공개 전이라 숨겨 둔 배경 음악을 미리 듣기로 켬. 개발자 메뉴 '배경 음악 미리 듣기'와 같은 효과입니다.
- 소리는 귀로 듣지 않았습니다. 재생 사실과 스트림은 `adb shell dumpsys audio` 의 재생 기록(AudioPlaybackConfiguration)으로 봤습니다.

## 판정
| 파일 | 장면 | 결과 |
|---|---|---|
| `1-p7-stamp.png` | 낱말 쓰기 '다 썼어요' → P7 도장 | **통과.** 도장 소리 MediaPlayer 가 `usage=USAGE_MEDIA` 로 0.24초 재생됐습니다(22050Hz 모노 = `stamp.wav`). 알림 스트림(USAGE_NOTIFICATION)이 아닙니다 |
| `2-home-bgm-on.png` | 설정 '배경 음악' 켬 → 코스 홈 | **통과.** 배경 음악 MediaPlayer 가 `usage=USAGE_MEDIA` 로 재생 중(44100Hz)입니다. 화면에 '음악 끄기'가 보입니다 |
| `3-volume-key-music.png` | 코스 홈에서 볼륨 올림 키 | **통과.** STREAM_MUSIC 만 5 → 6 으로 바뀌었고, 벨소리·알림은 5 그대로였습니다. 볼륨 패널도 음표(미디어)입니다. 확인 뒤 5로 되돌렸습니다 |
| (기록만) | 음악이 도는 중 벨소리 모드 바꿈(`cmd audio set-ringer-mode`) | **통과.** 무음으로 바꾸자 0.2초 안에 일시정지, 진동에서도 멈춘 채였습니다. 보통으로 돌리자 다시 재생됐습니다. 확인 뒤 보통(`mode_ringer`=2)으로 두었습니다 |

## 재생 기록(요약)
```
13:39:03.632 player piid:79 new AudioAttributes: usage=USAGE_MEDIA   ← 도장 소리 준비
13:39:04.507 player piid:79 event:started   (22050Hz 모노)
13:39:04.744 player piid:79 event:stopped   ← 0.24초, 도장 소리 길이
13:40:10.865 player piid:71 event:started   (44100Hz, usage=USAGE_MEDIA) ← 코스 홈 배경 음악
13:40:57.212 player piid:71 event:paused    ← 무음으로 바꾼 직후
13:41:05.369 player piid:71 event:started   ← 보통으로 되돌린 뒤
```
- P7 에서는 마친 화면 음악(piid:87)도 미리 열렸습니다. 꺼져 있어 재생하지 않았고(idle), 화면을 떠날 때 닫혔습니다(13:39:35 releasing).

## 남은 것
- 실기기 청취: 스피커 크기·도장과 촉각의 시차(D-18), release 빌드 재생(D-19 — 디버그는 Metro 주소로 받음, release 는 res/raw).
- 방해 금지 켬에서의 동작은 보지 않았습니다.
