#!/usr/bin/env python3
"""에뮬레이터 화면을 글자로 찾고 누르는 도우미(앱 기기 확인용, 12-16 밤 작업에서 정리).

사용:
  python3 scripts/emu/adbui.py find "<글자>" [--exact]            보이는 요소의 위치만 출력(누르지 않음)
  python3 scripts/emu/adbui.py tap "<글자>" [--exact] [--wait 초]  글자가 화면에 나올 때까지 기다렸다가 가운데를 누른다
  python3 scripts/emu/adbui.py key <숫자>                          번호 화면 키(testID key-<숫자>)를 누른다(아래에 가려 있으면 한 번 내림)

- 글자는 text·content-desc 를 본다. 줄바꿈 방지 문자(WJ U+2060, NBSP)는 빼고 비교한다(앱이 keepTail 로 끝 어절을 NBSP 로 붙인다).
- 앱이 앞에 있을 때만 누른다(APP_PACKAGE, 기본 staging). 번들을 만드는 중에 보낸 탭이 런처의 다른 앱을 연 적이 있다.
- Dock·'더 있음' 띠 아래(화면 아래 200px)는 누르지 않는다 — 띠에 가린 요소를 눌러 아무 일도 안 일어난 적이 있다. 그럴 땐 먼저 내린다.
- adb 경로: 환경 변수 ADB → PATH 의 adb → $ANDROID_HOME/platform-tools/adb → Homebrew commandlinetools.
"""
import html
import os
import re
import shutil
import subprocess
import sys
import time

APP = os.environ.get('APP_PACKAGE', 'com.bumojasik.app.staging')
DUMP = '/data/local/tmp/ui.xml'


def adb_path() -> str:
    for cand in (
        os.environ.get('ADB'),
        shutil.which('adb'),
        os.path.join(os.environ.get('ANDROID_HOME', ''), 'platform-tools', 'adb') if os.environ.get('ANDROID_HOME') else None,
        '/opt/homebrew/share/android-commandlinetools/platform-tools/adb',
    ):
        if cand and os.path.exists(cand):
            return cand
    sys.exit('adb 를 찾지 못함: ADB 환경 변수로 경로를 주세요')


ADB = adb_path()


def adb(*args: str) -> str:
    return subprocess.run([ADB, *args], capture_output=True, text=True).stdout


def screen_h() -> int:
    # 기기가 없거나 바쁘면 빈 답이 온다(12-16: 맥 부하로 에뮬레이터가 멈춤) → 몇 번 다시 묻고, 그래도 없으면 멈춘다
    for _ in range(5):
        lines = adb('shell', 'wm', 'size').strip().splitlines()
        if lines and 'x' in lines[-1]:
            return int(lines[-1].split()[-1].split('x')[1])
        time.sleep(2)
    sys.exit('기기 화면 크기를 읽지 못함: adb devices 로 에뮬레이터가 살아 있는지 확인')


def nodes():
    adb('shell', 'uiautomator', 'dump', DUMP)
    x = adb('shell', 'cat', DUMP)
    if APP not in x:
        return None  # 우리 앱이 앞에 없음
    out = []
    for m in re.finditer(r'<node [^>]*>', x):
        n = m.group(0)
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
        if not b:
            continue
        texts = [html.unescape(v).replace('⁠', '').replace('\xa0', ' ') for v in re.findall(r'(?:text|content-desc)="([^"]*)"', n)]
        rid = re.search(r'resource-id="([^"]*)"', n)
        out.append({'texts': texts, 'id': rid.group(1) if rid else '', 'bounds': tuple(map(int, b.groups()))})
    return out


def match(node, want: str, exact: bool) -> bool:
    return any((t == want) if exact else (want in t) for t in node['texts'] if t)


def center(bounds):
    x1, y1, x2, y2 = bounds
    return (x1 + x2) // 2, (y1 + y2) // 2


def find(want: str, exact: bool):
    ns = nodes()
    if ns is None:
        print('우리 앱이 앞에 없음')
        return 1
    hits = [n for n in ns if match(n, want, exact)]
    for n in hits:
        print(n['bounds'], n['id'], ' | '.join(t for t in n['texts'] if t)[:60])
    return 0 if hits else 1


def tap(want: str, exact: bool, wait: float):
    limit = screen_h() - 200
    end = time.time() + wait
    while True:
        ns = nodes()
        if ns is not None:
            for n in ns:
                if not match(n, want, exact):
                    continue
                cx, cy = center(n['bounds'])
                if cy >= limit or n['bounds'][3] <= n['bounds'][1]:
                    continue  # 띠·Dock 아래이거나 잘려 보이지 않는 요소
                adb('shell', 'input', 'tap', str(cx), str(cy))
                print('tap', want, cx, cy)
                return 0
        if time.time() >= end:
            print('not found', want)
            return 1
        time.sleep(1.5)


def key(d: str):
    h = screen_h()
    for _ in range(3):
        ns = nodes() or []
        for n in ns:
            if n['id'] == f'key-{d}':
                x1, y1, x2, y2 = n['bounds']
                if y2 > y1 and y2 < h - 200:
                    adb('shell', 'input', 'tap', *map(str, center(n['bounds'])))
                    return 0
        adb('shell', 'input', 'swipe', '300', str(h * 3 // 4), '300', str(h // 3), '300')
        time.sleep(1)
    print('key not found', d)
    return 1


def main(argv):
    if len(argv) < 3 or argv[1] not in ('find', 'tap', 'key'):
        print(__doc__)
        return 2
    cmd, arg = argv[1], argv[2]
    exact = '--exact' in argv
    wait = float(argv[argv.index('--wait') + 1]) if '--wait' in argv else 20.0
    if cmd == 'find':
        return find(arg, exact)
    if cmd == 'tap':
        return tap(arg, exact, wait)
    return key(arg)


if __name__ == '__main__':
    sys.exit(main(sys.argv))
