#!/usr/bin/env python3
"""
가화만사성 Google Play 스토어 그래픽 7종 v2 상용 에디토리얼 렌더러
(Headless Google Chrome HTML/CSS 2x Retina -> PNG, GUI 창 0건).

출력 위치: docs/release/store-graphics/
  - feature-graphic-1024x500.png (1024x500)
  - phone-01-family-letter-home.png (1080x1920)
  - phone-02-big-photo-read.png (1080x1920)
  - phone-03-easy-choice.png (1080x1920)
  - phone-04-child-album-home.png (1080x1920)
  - phone-05-weekly-album-share.png (1080x1920)
  - phone-06-easy-connect-privacy.png (1080x1920)

추가 출력: site/img/
  - og-join.png (1200x630, 경량 팔레트 최적화 PNG)
  - parent-preview.png (600x1066, phone-01 파생 경량 PNG)
"""

from __future__ import annotations

import base64
import shutil
import subprocess
import tempfile
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "docs" / "release" / "store-graphics"
SITE_IMG_DIR = ROOT / "site" / "img"
SAMPLE_IMG_DIR = ROOT / "docs" / "design" / "v3" / "store" / "img"
TOPICS_IMG_DIR = ROOT / "app" / "src" / "ui" / "assets" / "topics"
BRAND_SYMBOL_PNG = ROOT / "app" / "src" / "ui" / "assets" / "symbol-3d-164.png"

CHROME_CANDIDATES = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    shutil.which("google-chrome") or "",
    shutil.which("chromium") or "",
]

PROFILE_DIR = Path("/tmp/gahwa-render-profile")


def find_chrome() -> str:
    for candidate in CHROME_CANDIDATES:
        if candidate and Path(candidate).is_file():
            return candidate
    raise RuntimeError("Headless Chrome/Chromium 실행 파일을 찾을 수 없습니다.")


def data_uri(path: Path, mime: str) -> str:
    raw = path.read_bytes()
    b64 = base64.b64encode(raw).decode("ascii")
    return f"data:{mime};base64,{b64}"


# --- Crisp inline SVG icons (zero emoji) ---
SVG_MAIL = """<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/></svg>"""
SVG_SPEAKER = """<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fill-opacity="0.16"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.5a9.2 9.2 0 0 1 0 13"/></svg>"""
SVG_CHECK = """<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>"""
SVG_SHARE = """<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>"""
SVG_SHIELD = """<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>"""
SVG_PLAY = """<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5l12 7-12 7V5z"/></svg>"""
SVG_MIC = """<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><line x1="12" y1="18" x2="12" y2="22"/></svg>"""

SVG_NOISE_DATA = (
    "data:image/svg+xml;utf8,"
    "<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'>"
    "<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/></filter>"
    "<rect width='100%' height='100%' filter='url(%23n)' opacity='0.5'/>"
    "</svg>"
)


def wave_bars_svg(heights: list[int], filled: int, head_idx: int, width_px: int, height_px: int) -> str:
    step = width_px / max(1, len(heights))
    bar_w = max(3.5, step * 0.56)
    rects = []
    for i, h in enumerate(heights):
        y = (height_px - h) / 2
        if i == head_idx:
            fill = "#9B3215"
        elif i < filled:
            fill = "#174A8B"
        else:
            fill = "#D6C7B3"
        x = i * step + (step - bar_w) / 2
        rects.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{bar_w:.1f}" height="{h}" rx="{bar_w/2:.1f}" fill="{fill}"/>')
    return f'<svg width="100%" height="{height_px}" viewBox="0 0 {width_px} {height_px}" preserveAspectRatio="none">{"".join(rects)}</svg>'


BASE_CSS = f"""
:root {{
  --paper: #F7F3EC;
  --paper-soft: #EFE8DC;
  --card: #FFFDF9;
  --ink: #2E1C0E;
  --ink-body: #2B2118;
  --ink-sub: #594533;
  --action: #6E3F19;
  --wood-lip: #512D10;
  --action-soft: #F3E8DA;
  --action-blue: #174A8B;
  --action-blue-lip: #0E315E;
  --action-blue-soft: #E5EFFA;
  --terracotta: #9B3215;
  --terracotta-lip: #691F0B;
  --terracotta-soft: #FCECE6;
  --done: #14532D;
  --done-lip: #0B351C;
  --done-soft: #D6EFE0;
  --card-lip: #D6C7B3;
  --paper-edge: #E2D7C6;
  --pulse-coral: #D9432B;
  --highlight: #FFD43B;
  --highlight-soft: #FFF7D6;
}}
* {{ box-sizing: border-box; margin: 0; padding: 0; }}
html, body {{
  width: 100%;
  height: 100%;
  overflow: hidden;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
  font-family: 'Apple SD Gothic Neo', -apple-system, sans-serif;
  color: var(--ink);
  word-break: keep-all;
}}
.canvas {{
  position: relative;
  width: 100%;
  height: 100%;
  background:
    radial-gradient(circle at 86% 8%, rgba(255, 212, 59, 0.20) 0%, rgba(255, 212, 59, 0) 46%),
    radial-gradient(circle at 12% 88%, rgba(212, 169, 120, 0.16) 0%, rgba(212, 169, 120, 0) 48%),
    linear-gradient(175deg, #FCF9F4 0%, #F6EFE3 56%, #EFE6D6 100%);
  overflow: hidden;
}}
.canvas::after {{
  content: '';
  position: absolute;
  inset: 0;
  background-image: url("{SVG_NOISE_DATA}");
  opacity: 0.04;
  pointer-events: none;
  mix-blend-mode: multiply;
}}
.phone-headline {{
  position: relative;
  z-index: 2;
  padding: 50px 36px 0;
  text-align: center;
}}
.eyebrow {{
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
  font-weight: 800;
  letter-spacing: -0.01em;
  color: var(--action);
  background: rgba(255, 253, 249, 0.92);
  border: 1.5px solid var(--paper-edge);
  border-bottom: 3px solid var(--card-lip);
  padding: 5px 14px;
  border-radius: 999px;
  margin-bottom: 15px;
}}
.h1 {{
  font-size: 35px;
  line-height: 1.24;
  font-weight: 900;
  letter-spacing: -0.035em;
  color: var(--ink);
}}
.h1 .accent {{ color: var(--action); }}
.h1 .accent-blue {{ color: var(--action-blue); }}
.h1 .accent-terra {{ color: var(--terracotta); }}
.sub {{
  margin-top: 11px;
  font-size: 15.5px;
  line-height: 1.46;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--ink-sub);
}}
.device-open {{
  position: relative;
  z-index: 2;
  width: 446px;
  margin: 28px auto 0;
  background: linear-gradient(160deg, #2E241D 0%, #1F1712 100%);
  border-radius: 42px 42px 0 0;
  padding: 11px 11px 0 11px;
  box-shadow:
    0 34px 72px -14px rgba(46, 28, 14, 0.26),
    0 12px 28px -8px rgba(46, 28, 14, 0.14),
    inset 0 1px 0 rgba(255, 255, 255, 0.22);
}}
.viewport-open {{
  background: var(--paper);
  border-radius: 32px 32px 0 0;
  padding: 13px 18px 34px;
  min-height: 720px;
  position: relative;
  overflow: hidden;
}}
.status-bar {{
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 6px 12px;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink);
}}
.camera-dot {{
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #1F1712;
}}
.battery {{
  display: inline-flex;
  align-items: center;
  gap: 2px;
}}
.battery-body {{
  width: 20px;
  height: 10px;
  border-radius: 3px;
  border: 1.5px solid var(--ink);
  padding: 1.5px;
}}
.battery-fill {{
  width: 82%;
  height: 100%;
  background: var(--done);
  border-radius: 1.5px;
}}
.battery-tip {{
  width: 2px;
  height: 5px;
  border-radius: 0 1px 1px 0;
  background: var(--ink);
}}
.app-topbar {{
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}}
.brand-inline {{
  display: flex;
  align-items: center;
  gap: 8px;
}}
.brand-inline img {{
  width: 26px;
  height: 26px;
  object-fit: contain;
}}
.brand-inline span {{
  font-size: 18px;
  font-weight: 900;
  letter-spacing: -0.025em;
  color: var(--ink);
}}
.ghost-pill {{
  font-size: 13px;
  font-weight: 800;
  color: var(--action);
  background: var(--card);
  border: 1.5px solid var(--paper-edge);
  border-bottom: 3px solid var(--card-lip);
  padding: 5px 12px;
  border-radius: 999px;
}}
.card-3d {{
  background: var(--card);
  border: 1.5px solid var(--paper-edge);
  border-bottom: 4px solid var(--card-lip);
  border-radius: 18px;
  box-shadow: 0 4px 12px rgba(42, 29, 18, 0.08);
}}
.btn-3d {{
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 54px;
  padding: 10px 16px;
  border-radius: 14px;
  font-size: 17.5px;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: #FFFFFF;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.45),
    0 4px 10px rgba(42, 29, 18, 0.16);
}}
.btn-wood {{
  background: var(--action);
  border-bottom: 4.5px solid var(--wood-lip);
}}
.btn-blue {{
  background: var(--action-blue);
  border-bottom: 4.5px solid var(--action-blue-lip);
}}
.btn-terra {{
  background: var(--terracotta);
  border-bottom: 4.5px solid var(--terracotta-lip);
}}
.btn-sec {{
  background: var(--card);
  color: var(--action);
  border: 2px solid var(--action);
  border-bottom: 4.5px solid var(--card-lip);
}}
.ai-pill {{
  display: inline-block;
  font-size: 10.5px;
  font-weight: 700;
  color: var(--ink-sub);
  background: var(--paper-soft);
  border: 1px solid var(--paper-edge);
  border-radius: 8px;
  padding: 2px 8px;
}}
"""


def wrap_doc(body_html: str, extra_css: str = "") -> str:
    return f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<style>{BASE_CSS}\n{extra_css}</style>
</head>
<body>
{body_html}
</body>
</html>"""


def status_bar_html() -> str:
    return """
    <div class="status-bar">
      <span>9:00</span>
      <span class="camera-dot"></span>
      <span class="battery"><span class="battery-body"><span class="battery-fill"></span></span><span class="battery-tip"></span></span>
    </div>
    """


# ==============================================================================
# 0. Feature Graphic (CSS 512x250 @2x -> 1024x500)
# ==============================================================================
def build_feature_graphic(assets: dict[str, str]) -> str:
    wave = wave_bars_svg([6, 12, 18, 13, 21, 14, 19, 22, 15, 20, 11, 17, 21, 14, 18, 22, 15, 11, 17, 13, 19, 12, 9, 6], 10, 10, 140, 22)
    extra_css = """
    .fg-wrap {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 26px 0 30px;
      height: 100%;
    }
    .fg-left {
      position: relative;
      z-index: 2;
      width: 246px;
    }
    .fg-brand {
      display: flex;
      align-items: center;
      gap: 7px;
      margin-bottom: 8px;
    }
    .fg-brand img { width: 26px; height: 26px; object-fit: contain; }
    .fg-brand span { font-size: 16px; font-weight: 900; color: var(--action); letter-spacing: -0.02em; }
    .fg-eyebrow {
      display: inline-block;
      font-size: 10px;
      font-weight: 800;
      color: var(--action);
      background: var(--card);
      border: 1px solid var(--paper-edge);
      padding: 2px 9px;
      border-radius: 999px;
      margin-bottom: 8px;
    }
    .fg-hook {
      font-size: 23px;
      line-height: 1.24;
      font-weight: 900;
      letter-spacing: -0.035em;
      color: var(--ink);
    }
    .fg-hook .em { color: var(--action); }
    .fg-sub {
      margin-top: 8px;
      font-size: 11px;
      line-height: 1.46;
      font-weight: 700;
      color: var(--ink-sub);
    }
    .fg-right {
      position: relative;
      z-index: 2;
      width: 196px;
      height: 224px;
      display: flex;
      align-items: flex-start;
      justify-content: center;
      padding-top: 12px;
    }
    .fg-polaroid {
      width: 184px;
      background: var(--card);
      border-radius: 13px;
      padding: 6px 6px 8px;
      border: 1.5px solid var(--paper-edge);
      border-bottom: 3.5px solid var(--card-lip);
      transform: rotate(-1.8deg);
      box-shadow: 0 14px 28px -10px rgba(46, 28, 14, 0.22);
    }
    .fg-polaroid img {
      width: 100%;
      height: 98px;
      object-fit: cover;
      border-radius: 7px;
      display: block;
    }
    .fg-ai {
      margin-top: 4px;
      font-size: 7.8px;
      font-weight: 700;
      color: var(--ink-sub);
      text-align: center;
    }
    .fg-wave-chip {
      position: absolute;
      right: 2px;
      bottom: 8px;
      width: 174px;
      background: var(--card);
      border: 1.5px solid var(--paper-edge);
      border-bottom: 3.5px solid var(--card-lip);
      border-radius: 12px;
      padding: 5px 9px;
      box-shadow: 0 10px 22px -6px rgba(46, 28, 14, 0.20);
    }
    .fg-wave-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 9px;
      font-weight: 800;
      color: var(--action-blue);
      margin-bottom: 2px;
    }
    .fg-stamp {
      position: absolute;
      right: -8px;
      top: 4px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: var(--done-soft);
      color: var(--done);
      border: 1.5px solid var(--done);
      border-bottom: 3px solid var(--done-lip);
      border-radius: 999px;
      padding: 3px 9px;
      font-size: 10px;
      font-weight: 900;
      transform: rotate(3deg);
      box-shadow: 0 8px 18px -6px rgba(20, 83, 45, 0.28);
    }
    """
    body = f"""
    <div class="canvas">
      <div class="fg-wrap">
        <div class="fg-left">
          <div class="fg-brand">
            <img src="{assets['symbol']}" alt="" />
            <span>가화만사성</span>
          </div>
          <div class="fg-eyebrow">부모님과 나누는 작은 이야기</div>
          <div class="fg-hook">오늘의 옛날 사진,<br><span class="em">가족의 따뜻한 대화</span></div>
          <div class="fg-sub">큰 글씨 추억 놀이와 목소리 편지 · 광고 없는 부모님 화면</div>
        </div>
        <div class="fg-right">
          <div class="fg-polaroid">
            <img src="{assets['zelkova']}" alt="" />
            <div class="fg-ai">AI가 만든 그림·실제 장소가 아니에요</div>
          </div>
          <div class="fg-stamp">{SVG_CHECK}<span>상쾌해요</span></div>
          <div class="fg-wave-chip">
            <div class="fg-wave-top"><span>새 목소리</span><span>0:12</span></div>
            {wave}
          </div>
        </div>
      </div>
    </div>
    """
    return wrap_doc(body, extra_css)


# ==============================================================================
# 1. Phone-01: 부모님 큰 글씨 거실 홈 (1080x1920)
# ==============================================================================
def build_phone_01(assets: dict[str, str]) -> str:
    wave = wave_bars_svg([8, 15, 24, 18, 28, 16, 25, 30, 20, 26, 13, 23, 28, 18, 24, 30, 21, 15, 23, 18, 26, 16, 11, 8], 11, 11, 240, 30)
    extra_css = """
    .date-row { font-size: 20px; font-weight: 900; color: var(--ink); letter-spacing: -0.03em; }
    .letter-card { padding: 14px; margin-bottom: 12px; }
    .letter-head { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
    .mail-ico { width: 30px; height: 30px; border-radius: 9px; background: var(--action-soft); color: var(--action); display: flex; align-items: center; justify-content: center; }
    .letter-title { font-size: 16px; font-weight: 900; }
    .chip-today { font-size: 12px; font-weight: 800; color: var(--done); background: var(--done-soft); padding: 2px 9px; border-radius: 999px; }
    .polaroid-box {
      background: var(--card);
      border: 1.5px solid var(--paper-edge);
      border-bottom: 4px solid var(--card-lip);
      border-radius: 14px;
      padding: 7px 7px 9px;
      transform: rotate(-1.2deg);
      margin-bottom: 10px;
    }
    .polaroid-img-wrap { position: relative; border-radius: 9px; overflow: hidden; }
    .polaroid-img-wrap img { width: 100%; height: 156px; object-fit: cover; display: block; }
    .glass-chip {
      position: absolute; left: 8px; bottom: 8px;
      background: rgba(30, 26, 22, 0.80); color: #FFF;
      font-size: 11.5px; font-weight: 800; padding: 3px 10px; border-radius: 999px;
    }
    .polaroid-quote { margin-top: 7px; font-size: 17px; font-weight: 900; color: var(--ink); padding: 0 3px; }
    .voice-box {
      background: var(--paper-soft);
      border: 1.5px solid var(--paper-edge);
      border-bottom: 3.5px solid var(--card-lip);
      border-radius: 15px;
      padding: 11px;
      margin-top: 8px;
    }
    .voice-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 7px; }
    .voice-title { display: flex; align-items: center; gap: 6px; font-size: 15px; font-weight: 900; color: var(--ink); }
    .pulse-dot { width: 9px; height: 9px; border-radius: 50%; background: var(--pulse-coral); }
    .time-pill { font-size: 12.5px; font-weight: 800; color: var(--ink-sub); background: var(--card); border: 1px solid var(--paper-edge); padding: 2px 9px; border-radius: 999px; }
    .wave-frame { background: var(--card); border: 1px solid var(--paper-edge); border-radius: 10px; padding: 5px 8px; margin-bottom: 8px; }
    .ctrl-row { display: flex; gap: 8px; margin-bottom: 8px; }
    .ctrl-pill {
      flex: 1; text-align: center; font-size: 13.5px; font-weight: 800;
      padding: 6px 8px; border-radius: 10px;
      background: var(--card); color: var(--ink-body);
      border: 1.5px solid var(--paper-edge); border-bottom: 3px solid var(--card-lip);
    }
    .ctrl-pill.on { background: var(--action-blue-soft); color: var(--action-blue); border-color: var(--action-blue); border-bottom-color: var(--action-blue-lip); }
    """
    body = f"""
    <div class="canvas">
      <div class="phone-headline">
        <div class="eyebrow">부모님 큰 글씨 거실</div>
        <div class="h1">큰 글씨로 여는<br><span class="accent">오늘의 가족 편지</span></div>
        <div class="sub">가족 사진과 다정한 목소리가 한지 카드에 크게 열려요</div>
      </div>
      <div class="device-open">
        <div class="viewport-open">
          {status_bar_html()}
          <div class="app-topbar">
            <span class="date-row">12월 26일 토요일</span>
            <span class="ghost-pill">설정</span>
          </div>
          <div class="card-3d letter-card">
            <div class="letter-head">
              <div class="mail-ico">{SVG_MAIL}</div>
              <span class="letter-title">오늘의 가족 편지</span>
              <span class="chip-today">오늘</span>
            </div>
            <div class="polaroid-box">
              <div class="polaroid-img-wrap">
                <img src="{assets['zelkova']}" alt="" />
                <div class="glass-chip">가족 편지 · 오늘 아침</div>
              </div>
              <div class="polaroid-quote">“덕분에 하루가 따뜻해요”</div>
              <div style="margin-top:4px"><span class="ai-pill">AI가 만든 그림·실제 장소가 아니에요</span></div>
            </div>
            <div class="voice-box">
              <div class="voice-head">
                <div class="voice-title"><span class="pulse-dot"></span><span>새 목소리가 왔어요</span></div>
                <span class="time-pill">0:12</span>
              </div>
              <div class="wave-frame">{wave}</div>
              <div class="ctrl-row">
                <div class="ctrl-pill on">큰소리</div>
                <div class="ctrl-pill">천천히</div>
              </div>
              <div class="btn-3d btn-blue">{SVG_SPEAKER}<span>목소리 크게 듣기</span></div>
            </div>
          </div>
          <div class="btn-3d btn-wood">오늘의 이야기 시작하기</div>
        </div>
      </div>
    </div>
    """
    return wrap_doc(body, extra_css)


# ==============================================================================
# 2. Phone-02: 한 번 눌러 전하는 목소리 (1080x1920)
# ==============================================================================
def build_phone_02(assets: dict[str, str]) -> str:
    wave = wave_bars_svg([10, 18, 28, 22, 32, 16, 26, 34, 20, 30, 14, 28, 24, 32, 18, 12], 8, 8, 210, 36)
    extra_css = """
    .dim-bg { opacity: 0.36; filter: blur(1px); margin-bottom: 12px; }
    .dim-card { padding: 14px; }
    .sheet-card {
      background: var(--card);
      border-radius: 26px 26px 18px 18px;
      border: 1.5px solid var(--paper-edge);
      border-bottom: 5px solid var(--card-lip);
      padding: 16px 18px 20px;
      box-shadow: 0 -10px 30px rgba(42, 29, 18, 0.14);
    }
    .handle { width: 44px; height: 5px; border-radius: 99px; background: var(--card-lip); margin: 0 auto 14px; }
    .sheet-title { font-size: 24px; line-height: 1.3; font-weight: 900; text-align: center; margin-bottom: 14px; }
    .live-wave {
      background: var(--terracotta-soft);
      border: 1.5px solid var(--paper-edge);
      border-radius: 16px;
      padding: 12px 14px;
      margin-bottom: 14px;
    }
    .giant-rec {
      min-height: 86px;
      border-radius: 22px;
      font-size: 22px;
      margin-bottom: 12px;
    }
    .rec-hint { text-align: center; font-size: 15px; font-weight: 700; color: var(--ink-sub); margin-bottom: 14px; }
    .float-callout {
      position: absolute;
      right: 16px;
      top: 118px;
      z-index: 5;
      background: var(--action-blue);
      color: #FFF;
      border-bottom: 4px solid var(--action-blue-lip);
      border-radius: 14px;
      padding: 8px 13px;
      font-size: 13px;
      font-weight: 800;
      display: flex;
      align-items: center;
      gap: 6px;
      box-shadow: 0 12px 24px -6px rgba(14, 49, 94, 0.42);
    }
    """
    body = f"""
    <div class="canvas">
      <div class="phone-headline">
        <div class="eyebrow">한 번 눌러 전하는 목소리</div>
        <div class="h1">큰 버튼 한 번,<br><span class="accent-terra">목소리로 바로 답장</span></div>
        <div class="sub">타자 입력 부담 없이 꾹 눌러 가족에게 목소리를 보내요</div>
      </div>
      <div class="device-open">
        <div class="viewport-open">
          {status_bar_html()}
          <div class="dim-bg">
            <div class="card-3d dim-card">
              <div style="font-size:15px;font-weight:800;margin-bottom:6px">오늘의 가족 편지</div>
              <div style="font-size:19px;font-weight:900">“덕분에 하루가 따뜻해요”</div>
            </div>
          </div>
          <div class="float-callout">{SVG_SPEAKER}<span>큰소리 · 천천히 듣기</span></div>
          <div class="sheet-card">
            <div class="handle"></div>
            <div class="sheet-title">가족에게 목소리로<br>답장 보내요</div>
            <div class="live-wave">{wave}</div>
            <div class="btn-3d btn-terra giant-rec">{SVG_MIC}<span>한 번 눌러 말하기</span></div>
            <div class="rec-hint">짧은 목소리로 따뜻한 마음을 그대로 전해요</div>
            <div class="btn-3d btn-sec">다음에</div>
          </div>
        </div>
      </div>
    </div>
    """
    return wrap_doc(body, extra_css)


# ==============================================================================
# 3. Phone-03: 옛 추억 · 속담 이어 말하기 (1080x1920)
# ==============================================================================
def build_phone_03(assets: dict[str, str]) -> str:
    extra_css = """
    .back-pill {
      display: inline-flex; align-items: center; gap: 4px;
      font-size: 15px; font-weight: 800; color: var(--action);
      background: var(--card); border: 1.5px solid var(--paper-edge);
      border-bottom: 3.5px solid var(--card-lip);
      padding: 6px 14px; border-radius: 12px; margin-bottom: 12px;
    }
    .step-h { font-size: 20px; font-weight: 900; margin-bottom: 10px; }
    .proverb-card { padding: 15px; margin-bottom: 12px; }
    .proverb-line { font-size: 22px; font-weight: 900; margin-bottom: 5px; }
    .proverb-hint { font-size: 14px; font-weight: 700; color: var(--ink-sub); margin-bottom: 10px; }
    .choice-card {
      padding: 15px 16px;
      border-radius: 16px;
      margin-bottom: 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 18px;
      font-weight: 900;
    }
    .choice-idle {
      background: var(--card);
      border: 2px solid var(--paper-edge);
      border-bottom: 4.5px solid var(--card-lip);
    }
    .choice-picked {
      background: var(--highlight);
      border: 2px solid var(--ink);
      border-bottom: 4.5px solid var(--wood-lip);
    }
    .picked-badge {
      font-size: 12px; font-weight: 900;
      background: var(--ink); color: #FFF;
      padding: 3px 9px; border-radius: 999px;
    }
    .react-banner {
      display: flex; align-items: center; gap: 8px;
      background: var(--done-soft); color: var(--done);
      border: 2px solid var(--done); border-bottom: 4px solid var(--done-lip);
      border-radius: 14px; padding: 11px 13px;
      font-size: 14.5px; font-weight: 800; line-height: 1.38;
      margin-bottom: 12px;
    }
    .mini-photo-strip {
      display: flex; align-items: center; gap: 10px;
      padding: 9px;
    }
    .mini-photo-strip img { width: 74px; height: 58px; object-fit: cover; border-radius: 8px; flex-shrink: 0; }
    """
    body = f"""
    <div class="canvas">
      <div class="phone-headline">
        <div class="eyebrow">옛 추억 · 속담 이어 말하기</div>
        <div class="h1">옛 추억과 속담,<br><span class="accent">웃으며 고르는 한 판</span></div>
        <div class="sub">어느 쪽을 골라도 따뜻하게 이어지고 크게 읽어 드려요</div>
      </div>
      <div class="device-open">
        <div class="viewport-open">
          {status_bar_html()}
          <div class="back-pill">‹ 오늘 코스로</div>
          <div class="step-h">옛 속담 · 노래 이어 말하기</div>
          <div class="card-3d proverb-card">
            <div class="proverb-line">“낮말은 새가 듣고…”</div>
            <div class="proverb-hint">뒷구절을 편하게 골라 보세요</div>
            <div class="btn-3d btn-sec" style="min-height:46px;font-size:15.5px">{SVG_SPEAKER}<span>크게 읽어 주기</span></div>
          </div>
          <div class="choice-card choice-picked">
            <span>밤말은 쥐가 듣는다</span>
            <span class="picked-badge">고르셨어요</span>
          </div>
          <div class="choice-card choice-idle">
            <span>밤말은 달이 듣는다</span>
          </div>
          <div class="react-banner">{SVG_CHECK}<span>정답은 없어요! 정겨운 옛 속담이 딱 맞네요.</span></div>
          <div class="card-3d mini-photo-strip">
            <img src="{assets['hearth']}" alt="" />
            <div>
              <div style="font-size:14px;font-weight:900;margin-bottom:3px">겨울 간식 · 군고구마 · 붕어빵</div>
              <span class="ai-pill">AI가 만든 그림·실제 장소가 아니에요</span>
            </div>
          </div>
        </div>
      </div>
    </div>
    """
    return wrap_doc(body, extra_css)


# ==============================================================================
# 4. Phone-04: 자녀 화면 · 오늘 통화 소재 (1080x1920)
# ==============================================================================
def build_phone_04(assets: dict[str, str]) -> str:
    wave = wave_bars_svg([7, 13, 19, 14, 22, 12, 20, 24, 16, 20, 10, 18, 22, 14, 18, 15, 10, 7], 8, 8, 160, 24)
    extra_css = """
    .tape {
      width: 78px; height: 18px;
      background: rgba(236, 216, 174, 0.92);
      transform: rotate(-2.5deg);
      margin: -6px auto -8px;
      position: relative; z-index: 3;
    }
    .hero-card { padding: 15px 14px 13px; margin-bottom: 12px; }
    .hero-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 9px; }
    .hero-meta { font-size: 13px; font-weight: 800; color: var(--ink-sub); }
    .stamp-pill { font-size: 12px; font-weight: 800; color: var(--done); background: var(--done-soft); padding: 3px 9px; border-radius: 999px; }
    .hero-main { display: flex; align-items: center; gap: 11px; margin-bottom: 10px; }
    .thumb-frame {
      width: 66px; height: 66px; padding: 3px; flex-shrink: 0;
      background: var(--card); border: 1.5px solid var(--paper-edge); border-bottom: 3px solid var(--card-lip);
      border-radius: 11px;
    }
    .thumb-frame img { width: 100%; height: 100%; object-fit: cover; border-radius: 7px; display: block; }
    .ans-word { font-size: 26px; font-weight: 900; letter-spacing: -0.03em; line-height: 1.15; }
    .ans-q { font-size: 12.5px; font-weight: 700; color: var(--ink-sub); margin-bottom: 2px; }
    .voice-inline {
      display: flex; align-items: center; gap: 9px;
      background: var(--paper-soft); border: 1.5px solid var(--paper-edge);
      border-bottom: 3px solid var(--card-lip); border-radius: 13px;
      padding: 8px 10px; margin-bottom: 10px;
    }
    .play-circle {
      width: 36px; height: 36px; border-radius: 50%; flex-shrink: 0;
      background: var(--action-blue); border-bottom: 3px solid var(--action-blue-lip);
      color: #FFF; display: flex; align-items: center; justify-content: center;
    }
    .quick-row { display: flex; gap: 8px; }
    .quick-btn { flex: 1; min-height: 44px; font-size: 13.5px; padding: 8px 8px; }
    .chip-section-h { font-size: 15px; font-weight: 900; margin-bottom: 8px; }
    .prompt-card { padding: 12px; }
    .prompt-q { font-size: 14.5px; font-weight: 800; line-height: 1.4; margin-bottom: 9px; }
    .prompt-btns { display: flex; gap: 8px; }
    .pbtn-copy {
      flex: 0.9; text-align: center; padding: 8px; border-radius: 10px; font-size: 13.5px; font-weight: 800;
      background: var(--action-blue-soft); color: var(--action-blue);
      border: 1.5px solid var(--action-blue); border-bottom: 3px solid var(--action-blue-lip);
    }
    .pbtn-voice {
      flex: 1.3; text-align: center; padding: 8px; border-radius: 10px; font-size: 13.5px; font-weight: 800;
      background: var(--done-soft); color: var(--done);
      border: 1.5px solid var(--done); border-bottom: 3px solid var(--done-lip);
    }
    """
    body = f"""
    <div class="canvas">
      <div class="phone-headline">
        <div class="eyebrow">자녀 화면 · 오늘 통화 소재</div>
        <div class="h1">오늘 전화 첫마디가<br><span class="accent-blue">홈에 바로 떠올라요</span></div>
        <div class="sub">부모님이 고르신 추억과 인사 도장을 보고 자연스레 말 꺼내요</div>
      </div>
      <div class="device-open">
        <div class="viewport-open">
          {status_bar_html()}
          <div class="app-topbar">
            <div class="brand-inline"><img src="{assets['symbol']}" alt="" /><span>우리 집 앨범</span></div>
            <span class="ghost-pill">설정</span>
          </div>
          <div class="tape"></div>
          <div class="card-3d hero-card">
            <div class="hero-top">
              <span class="hero-meta">어머니의 최근 답</span>
              <span class="stamp-pill">오늘 인사 · 상쾌해요</span>
            </div>
            <div class="hero-main">
              <div class="thumb-frame"><img src="{assets['hearth']}" alt="" /></div>
              <div>
                <div class="ans-q">손에 쥐고 싶은 겨울 간식은요?</div>
                <div class="ans-word">붕어빵</div>
              </div>
            </div>
            <div class="voice-inline">
              <div class="play-circle">{SVG_PLAY}</div>
              <div style="flex:1;min-width:0">
                <div style="font-size:12px;font-weight:800;margin-bottom:3px">어머니의 새 목소리</div>
                {wave}
              </div>
              <span style="font-size:11.5px;font-weight:800;color:var(--ink-sub)">0:14</span>
            </div>
            <div class="quick-row">
              <div class="btn-3d btn-blue quick-btn">사진·목소리 보내기</div>
              <div class="btn-3d btn-sec quick-btn">바로 전화드리기</div>
            </div>
          </div>
          <div class="chip-section-h">오늘 통화에서 꺼내기 좋은 이야기</div>
          <div class="card-3d prompt-card">
            <div class="prompt-q">“엄마, 예전에 겨울에 붕어빵 사 드시던 단골집 기억나세요?”</div>
            <div class="prompt-btns">
              <div class="pbtn-copy">복사</div>
              <div class="pbtn-voice">목소리에 넣기</div>
            </div>
          </div>
        </div>
      </div>
    </div>
    """
    return wrap_doc(body, extra_css)


# ==============================================================================
# 5. Phone-05: 월간 가족 소식지 두 쪽 펼침면 (1080x1920)
# ==============================================================================
def build_phone_05(assets: dict[str, str]) -> str:
    extra_css = """
    .week-strip {
      padding: 10px 12px;
      margin-bottom: 12px;
    }
    .week-days { display: flex; justify-content: space-between; gap: 4px; margin-top: 7px; }
    .wday {
      flex: 1; text-align: center; background: var(--paper-soft);
      border: 1px solid var(--paper-edge); border-radius: 9px; padding: 5px 2px;
    }
    .wday.on { background: var(--action-soft); border: 1.5px solid var(--action); }
    .wday-l { font-size: 11px; font-weight: 800; color: var(--ink-sub); margin-bottom: 4px; }
    .wdots { display: flex; justify-content: center; gap: 2.5px; }
    .wdot { width: 5.5px; height: 5.5px; border-radius: 50%; background: var(--paper-edge); }
    .wdot.g { background: var(--done); }
    .wdot.b { background: var(--action-blue); }
    .wdot.t { background: var(--terracotta); }
    .gazette-stage {
      background: var(--paper-soft);
      border: 1.5px solid var(--paper-edge);
      border-bottom: 4px solid var(--card-lip);
      border-radius: 18px;
      padding: 12px;
      margin-bottom: 12px;
    }
    .issue-bar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 9px; }
    .issue-badge { font-size: 11px; font-weight: 800; color: var(--done); background: var(--done-soft); padding: 3px 9px; border-radius: 999px; }
    .spread { display: flex; gap: 8px; }
    .page {
      flex: 1; background: var(--card); border: 1.5px solid var(--paper-edge);
      border-radius: 12px; padding: 8px;
    }
    .mast { font-size: 10px; font-weight: 800; color: var(--ink-sub); border-bottom: 1px solid var(--paper-edge); padding-bottom: 4px; margin-bottom: 7px; }
    .cut-img-wrap { position: relative; border-radius: 8px; overflow: hidden; margin-bottom: 5px; }
    .cut-img-wrap img { width: 100%; height: 84px; object-fit: cover; display: block; }
    .cut-chip { position: absolute; left: 5px; bottom: 5px; background: rgba(30, 26, 22, 0.8); color: #FFF; font-size: 9.5px; font-weight: 800; padding: 2px 6px; border-radius: 999px; }
    .cut-title { font-size: 13px; font-weight: 900; margin-bottom: 3px; }
    .cut-quote { font-size: 11px; line-height: 1.38; font-weight: 600; color: var(--ink-sub); }
    """
    days_html = ""
    for label, g, b, t, active in [
        ("월", True, False, False, False),
        ("화", True, True, True, False),
        ("수", True, False, False, False),
        ("목", False, True, False, False),
        ("금", True, True, True, False),
        ("토", True, True, True, True),
        ("일", False, False, False, False),
    ]:
        cls = "wday on" if active else "wday"
        days_html += f"""
        <div class="{cls}">
          <div class="wday-l">{label}</div>
          <div class="wdots">
            <span class="wdot {'g' if g else ''}"></span>
            <span class="wdot {'b' if b else ''}"></span>
            <span class="wdot {'t' if t else ''}"></span>
          </div>
        </div>
        """
    body = f"""
    <div class="canvas">
      <div class="phone-headline">
        <div class="eyebrow">한 달의 기록을 두 쪽 소식지로</div>
        <div class="h1">사진과 이야기가<br><span class="accent-blue">월간 소식지로 묶여요</span></div>
        <div class="sub">한 달 동안 쌓인 부모님의 답과 편지를 가족과 함께 나눠요</div>
      </div>
      <div class="device-open">
        <div class="viewport-open">
          {status_bar_html()}
          <div class="card-3d week-strip">
            <div style="font-size:13.5px;font-weight:900">이번 주 우리 가족 발자국</div>
            <div class="week-days">{days_html}</div>
          </div>
          <div class="gazette-stage">
            <div class="issue-bar">
              <span style="font-size:14.5px;font-weight:900">우리 집 12월호</span>
              <span class="issue-badge">A4 2쪽 · 4컷</span>
            </div>
            <div class="spread">
              <div class="page">
                <div class="mast">1쪽 · 이번 달 추억</div>
                <div class="cut-img-wrap">
                  <img src="{assets['hearth']}" alt="" />
                  <span class="cut-chip">12월 26일</span>
                </div>
                <div class="cut-title">붕어빵</div>
                <div class="cut-quote">“바삭한 꼬리부터 먹을지 고르는 재미가 쏠쏠해요.”</div>
              </div>
              <div class="page">
                <div class="mast">2쪽 · 가족 편지</div>
                <div class="cut-img-wrap">
                  <img src="{assets['zelkova']}" alt="" />
                  <span class="cut-chip">12월 22일</span>
                </div>
                <div class="cut-title">꽃 피는 봄</div>
                <div class="cut-quote">“주말에 뵈면 봄나들이 얘기 또 들려주세요.”</div>
              </div>
            </div>
            <div style="margin-top:8px;text-align:center"><span class="ai-pill">AI가 만든 그림·실제 장소가 아니에요</span></div>
          </div>
          <div class="btn-3d btn-blue">{SVG_SHARE}<span>가족 단톡방에 공유하기</span></div>
        </div>
      </div>
    </div>
    """
    return wrap_doc(body, extra_css)


# ==============================================================================
# 6. Phone-06: 가입 없는 6자리 가족 연결 + v5.1 지난 날 앨범 (1080x1920)
# ==============================================================================
def build_phone_06(assets: dict[str, str]) -> str:
    extra_css = """
    .code-card { padding: 16px; text-align: center; margin-bottom: 14px; }
    .code-badge {
      display: inline-block; font-size: 12px; font-weight: 800;
      color: var(--done); background: var(--done-soft);
      padding: 3px 10px; border-radius: 999px; margin-bottom: 8px;
    }
    .code-digits {
      font-size: 34px; font-weight: 900; letter-spacing: 0.14em;
      color: var(--action); margin: 4px 0 8px;
    }
    .code-sub { font-size: 13.5px; font-weight: 700; color: var(--ink-sub); }
    .album-head { font-size: 16px; font-weight: 900; margin-bottom: 8px; }
    .album-card {
      padding: 13px; display: flex; align-items: center; gap: 12px; margin-bottom: 14px;
    }
    .album-thumb {
      width: 82px; height: 78px; padding: 4px 4px 8px; flex-shrink: 0;
      background: var(--card); border: 1.5px solid var(--paper-edge);
      border-bottom: 3px solid var(--card-lip); border-radius: 12px;
      transform: rotate(-1.5deg);
    }
    .album-thumb img { width: 100%; height: 100%; object-fit: cover; border-radius: 7px; display: block; }
    .trust-bar {
      display: flex; align-items: center; gap: 10px;
      background: var(--done-soft); color: var(--done);
      border: 1.5px solid var(--done); border-bottom: 3.5px solid var(--done-lip);
      border-radius: 15px; padding: 12px 14px;
      font-size: 14px; font-weight: 800; line-height: 1.4;
    }
    """
    body = f"""
    <div class="canvas">
      <div class="phone-headline">
        <div class="eyebrow">가입 없는 6자리 가족 연결</div>
        <div class="h1">6자리 번호로 잇는<br><span class="accent">우리 가족 앨범</span></div>
        <div class="sub">부모님은 회원가입 없이 시작하고 광고·결제창 없이 편하게 써요</div>
      </div>
      <div class="device-open">
        <div class="viewport-open">
          {status_bar_html()}
          <div class="app-topbar">
            <div class="brand-inline"><img src="{assets['symbol']}" alt="" /><span>가화만사성</span></div>
            <span class="ghost-pill">가족 연결</span>
          </div>
          <div class="card-3d code-card">
            <div class="code-badge">부모님 가입 없음</div>
            <div class="code-digits">3 8 4 · 9 1 2</div>
            <div class="code-sub">가족이 보낸 번호 여섯 자리만 입력하면 바로 이어져요</div>
          </div>
          <div class="album-head">지난 날 · 우리 가족 앨범</div>
          <div class="card-3d album-card">
            <div class="album-thumb"><img src="{assets['hearth']}" alt="" /></div>
            <div style="flex:1;min-width:0">
              <div style="font-size:15.5px;font-weight:900;margin-bottom:4px">12월 26일 토요일</div>
              <div style="font-size:13px;font-weight:700;color:var(--ink-sub);margin-bottom:4px">고르신 답 · 붕어빵</div>
              <span class="code-badge" style="margin-bottom:0">목소리 기록 함께 보관</span>
            </div>
          </div>
          <div class="trust-bar">{SVG_SHIELD}<span>부모님 화면 광고 · 결제창 없음 · 비공개 선택 존중</span></div>
        </div>
      </div>
    </div>
    """
    return wrap_doc(body, extra_css)


# ==============================================================================
# 7. OG Join Card (CSS 600x315 @2x -> 1200x630, palette-optimized lightweight PNG)
# ==============================================================================
def build_og_join(assets: dict[str, str]) -> str:
    extra_css = """
    .og-wrap {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 36px;
      height: 100%;
    }
    .og-left { position: relative; z-index: 2; width: 320px; }
    .og-brand { display: inline-flex; align-items: center; gap: 9px; margin-bottom: 14px; }
    .og-brand img { width: 32px; height: 32px; object-fit: contain; }
    .og-brand span { font-size: 18px; font-weight: 900; color: var(--action); }
    .og-badge { font-size: 11px; font-weight: 800; color: var(--done); background: var(--done-soft); padding: 3px 9px; border-radius: 999px; }
    .og-hook { font-size: 27px; line-height: 1.28; font-weight: 900; letter-spacing: -0.035em; color: var(--ink); }
    .og-hook .em { color: var(--action); }
    .og-sub { margin-top: 12px; font-size: 13.5px; line-height: 1.5; font-weight: 600; color: var(--ink-sub); }
    .og-foot { margin-top: 14px; font-size: 12px; font-weight: 800; color: var(--action); }
    .og-right { position: relative; z-index: 2; width: 204px; height: 240px; display: flex; align-items: center; justify-content: center; }
    .og-polaroid {
      width: 192px; background: var(--card); border-radius: 15px; padding: 8px 8px 12px;
      border: 1.5px solid var(--paper-edge); border-bottom: 4px solid var(--card-lip);
      transform: rotate(-2.5deg) translateY(6px);
      box-shadow: 0 20px 42px -12px rgba(46, 28, 14, 0.24);
    }
    .og-polaroid img { width: 100%; height: 126px; object-fit: cover; border-radius: 8px; display: block; }
    .og-cap { margin-top: 8px; font-size: 12px; font-weight: 900; text-align: center; }
    .og-ai { margin-top: 2px; font-size: 8.5px; font-weight: 700; color: var(--ink-sub); text-align: center; }
    .og-placard {
      position: absolute; right: -10px; top: 8px;
      background: var(--highlight); color: var(--ink); border-radius: 12px; padding: 6px 13px;
      border: 1.5px solid var(--paper-edge); border-bottom: 3.5px solid var(--wood-lip);
      transform: rotate(3deg);
    }
    .og-placard-label { font-size: 9.5px; font-weight: 800; color: var(--action); display: block; }
    .og-placard-val { font-size: 20px; font-weight: 900; line-height: 1.1; }
    """
    body = f"""
    <div class="canvas">
      <div class="og-wrap">
        <div class="og-left">
          <div class="og-brand">
            <img src="{assets['symbol']}" alt="" />
            <span>가화만사성</span>
            <span class="og-badge">2주 가족 테스트</span>
          </div>
          <div class="og-hook">부모님과 전화,<br><span class="em">‘밥 먹었니’</span>로 끝나시나요?</div>
          <div class="og-sub">옛날 사진 한 장으로 자연스럽게 열리는 가족 대화.<br>광고·결제 유도 없는 부모님 전용 큰 글씨 앱.</div>
          <div class="og-foot">안드로이드 폰 · 14일 · 12가족 모집</div>
        </div>
        <div class="og-right">
          <div class="og-polaroid">
            <img src="{assets['persimmon']}" alt="" />
            <div class="og-cap">가을 마당 감나무</div>
            <div class="og-ai">AI가 만든 그림·실제 장소가 아니에요</div>
          </div>
          <div class="og-placard">
            <span class="og-placard-label">엄마가 고르신 답</span>
            <span class="og-placard-val">「가을」</span>
          </div>
        </div>
      </div>
    </div>
    """
    return wrap_doc(body, extra_css)


def render_html_to_png(chrome: str, html_str: str, out_path: Path, css_w: int, css_h: int, scale: int = 2) -> None:
    with tempfile.NamedTemporaryFile("w", suffix=".html", encoding="utf-8", delete=False) as tf:
        tf.write(html_str)
        html_path = Path(tf.name)
    try:
        cmd = [
            chrome,
            "--headless=new",
            "--disable-gpu",
            "--no-sandbox",
            "--hide-scrollbars",
            f"--user-data-dir={PROFILE_DIR}",
            f"--window-size={css_w},{css_h}",
            f"--force-device-scale-factor={scale}",
            f"--screenshot={out_path}",
            f"file://{html_path}",
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if res.returncode != 0 or not out_path.exists():
            raise RuntimeError(f"Chrome 렌더링 실패({out_path.name}): {res.stderr.strip()}")
    finally:
        html_path.unlink(missing_ok=True)


def compress_png_in_place(png_path: Path, colors: int = 256) -> None:
    with Image.open(png_path) as im:
        paletted = im.convert("RGB").quantize(colors=colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
        paletted.save(png_path, format="PNG", optimize=True)


def main() -> None:
    chrome = find_chrome()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    SITE_IMG_DIR.mkdir(parents=True, exist_ok=True)

    hearth_src = TOPICS_IMG_DIR / "topic-winter-hearth.jpg"
    if not hearth_src.is_file():
        hearth_src = SAMPLE_IMG_DIR / "fs_e16997.jpg"

    assets = {
        "symbol": data_uri(BRAND_SYMBOL_PNG, "image/png"),
        "persimmon": data_uri(SAMPLE_IMG_DIR / "fs_e16997.jpg", "image/jpeg"),
        "zelkova": data_uri(SAMPLE_IMG_DIR / "fs_8870e6.jpg", "image/jpeg"),
        "hearth": data_uri(hearth_src, "image/jpeg"),
    }

    jobs = [
        (OUT_DIR / "feature-graphic-1024x500.png", build_feature_graphic(assets), 512, 250, 2, (1024, 500)),
        (OUT_DIR / "phone-01-family-letter-home.png", build_phone_01(assets), 540, 960, 2, (1080, 1920)),
        (OUT_DIR / "phone-02-big-photo-read.png", build_phone_02(assets), 540, 960, 2, (1080, 1920)),
        (OUT_DIR / "phone-03-easy-choice.png", build_phone_03(assets), 540, 960, 2, (1080, 1920)),
        (OUT_DIR / "phone-04-child-album-home.png", build_phone_04(assets), 540, 960, 2, (1080, 1920)),
        (OUT_DIR / "phone-05-weekly-album-share.png", build_phone_05(assets), 540, 960, 2, (1080, 1920)),
        (OUT_DIR / "phone-06-easy-connect-privacy.png", build_phone_06(assets), 540, 960, 2, (1080, 1920)),
        (SITE_IMG_DIR / "og-join.png", build_og_join(assets), 600, 315, 2, (1200, 630)),
    ]

    try:
        for out_path, html_str, css_w, css_h, scale, expected_dims in jobs:
            render_html_to_png(chrome, html_str, out_path, css_w, css_h, scale)
            if out_path.name == "og-join.png":
                compress_png_in_place(out_path, colors=192)
            with Image.open(out_path) as im:
                if im.size != expected_dims:
                    raise RuntimeError(f"{out_path.name}: expected {expected_dims}, got {im.size}")
                print(f"OK {out_path.relative_to(ROOT)} ({im.size[0]}x{im.size[1]}, {out_path.stat().st_size} bytes)")

        # /join 첫 화면용 경량 부모님 홈 미리보기 PNG (phone-01 기반 600x1066)
        preview_out = SITE_IMG_DIR / "parent-preview.png"
        with Image.open(OUT_DIR / "phone-01-family-letter-home.png") as src_im:
            resized = src_im.convert("RGB").resize((600, 1066), Image.Resampling.LANCZOS)
            paletted = resized.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
            paletted.save(preview_out, format="PNG", optimize=True)
        with Image.open(preview_out) as pim:
            if pim.size != (600, 1066):
                raise RuntimeError(f"parent-preview.png: expected (600, 1066), got {pim.size}")
            print(f"OK {preview_out.relative_to(ROOT)} ({pim.size[0]}x{pim.size[1]}, {preview_out.stat().st_size} bytes)")
    finally:
        shutil.rmtree(PROFILE_DIR, ignore_errors=True)


if __name__ == "__main__":
    main()
