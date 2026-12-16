#!/bin/bash
# 사용: scripts/emu/p1c.sh <wm크기 예 960x1920> <글자배율 예 1.3> <저장 경로(확장자 없이)>
# fake API 앱을 새로 띄워 부모님 → 123456 → 연결 확인(P1c)까지 가서 화면(.png)과 화면 트리(.xml)를 남기고,
# Dock 이 넘쳐 '더 있음' 표시가 나왔는지(screen-dock-more*) 출력한다. 앱이 fake 모드여야 한다(README '서버 없이 보기').
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
ADB="${ADB:-$(command -v adb || echo /opt/homebrew/share/android-commandlinetools/platform-tools/adb)}"
APP="${APP_PACKAGE:-com.bumojasik.app.staging}"
[ $# -eq 3 ] || { echo "사용: $0 <wm크기> <글자배율> <저장 경로>"; exit 2; }
size="$1"; scale="$2"; out="$3"
"$ADB" shell wm size "$size"
"$ADB" shell settings put system font_scale "$scale"
sleep 2
"$ADB" shell am force-stop "$APP"
"$ADB" shell am start -n "$APP/com.bumojasik.app.MainActivity" >/dev/null
python3 "$here/adbui.py" tap "부모님 휴대폰이에요" --wait 150 >/dev/null || { echo "$out: 첫 화면을 못 찾음"; exit 1; }
sleep 3
for d in 1 2 3 4 5 6; do python3 "$here/adbui.py" key "$d" >/dev/null; sleep 0.5; done
sleep 4
"$ADB" shell uiautomator dump /data/local/tmp/ui.xml >/dev/null 2>&1
"$ADB" shell cat /data/local/tmp/ui.xml > "$out.xml"
grep -q "이 번호가 맞나요" "$out.xml" || { echo "$out: 연결 확인 화면이 아님"; exit 1; }
"$ADB" exec-out screencap -p > "$out.png"
more=$(grep -o 'resource-id="screen-dock-more[a-z-]*"' "$out.xml" | head -1 || true)
echo "$out $size $scale Dock넘침표시=${more:-없음}"
