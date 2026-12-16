#!/bin/bash
# 사용: scripts/emu/restore.sh — 에뮬레이터를 기본 확인 상태로 돌려놓는다(320×640dp·글자 200%·제스처 내비)
set -euo pipefail
ADB="${ADB:-$(command -v adb || echo /opt/homebrew/share/android-commandlinetools/platform-tools/adb)}"
"$ADB" shell wm size 960x1920
"$ADB" shell settings put system font_scale 2.0
"$ADB" shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural >/dev/null 2>&1 || true
echo "wm $("$ADB" shell wm size | tail -1) / font_scale $("$ADB" shell settings get system font_scale)"
