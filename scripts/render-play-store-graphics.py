#!/usr/bin/env python3
"""
가화만사성 Google Play 스토어 그래픽 7종 상용 에디토리얼 렌더러
(Headless Google Chrome HTML/CSS 2x Retina -> PNG, GUI 창 0건).

출력 위치: docs/release/store-graphics/
  - feature-graphic-1024x500.png (1024x500)
  - phone-01-family-letter-home.png (1080x1920)
  - phone-02-big-photo-read.png (1080x1920)
  - phone-03-easy-choice.png (1080x1920)
  - phone-04-child-album-home.png (1080x1920)
  - phone-05-weekly-album-share.png (1080x1920)
  - phone-06-easy-connect-privacy.png (1080x1920)

실제 출시 v1(voicePhotoLetters=false) 화면·카피·브랜드 심볼·AI 옛날 사진 에셋과 100% 일치합니다.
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


# --- Crisp inline SVG icons (Lucide-grade 2px strokes, zero emoji) ---
SVG_MAIL = """<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/></svg>"""

SVG_SPEAKER = """<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" fill-opacity="0.14"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.5a9.2 9.2 0 0 1 0 13"/></svg>"""

SVG_CHECK = """<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>"""

SVG_SHARE = """<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>"""

SVG_SHIELD = """<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>"""

SVG_KEY = """<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9"/><path d="m16 7 3 3"/><path d="m19 4 2 2"/></svg>"""

SVG_SPARKLE = """<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"/></svg>"""

SVG_HEART = """<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 12.5 12 20l-7.5-7.5a5 5 0 0 1 7.5-6.6 5 5 0 0 1 7.5 6.6z"/></svg>"""

SVG_NOISE_DATA = (
    "data:image/svg+xml;utf8,"
    "<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'>"
    "<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/></filter>"
    "<rect width='100%' height='100%' filter='url(%23n)' opacity='0.5'/>"
    "</svg>"
)

BASE_CSS = f"""
:root {{
  --paper: #F7F3EC;
  --paper-soft: #EFE7DA;
  --card: #FFFDF9;
  --ink: #26180C;
  --ink-body: #3E2D20;
  --ink-sub: #6D5642;
  --action: #6E3F19;
  --action-deep: #552F11;
  --action-soft: #F3E8DA;
  --done: #166534;
  --done-soft: #E8F4EC;
  --highlight: #FFD43B;
  --highlight-soft: #FFF7D6;
  --hairline: rgba(110, 63, 25, 0.13);
  --hairline-strong: rgba(110, 63, 25, 0.24);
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
    radial-gradient(circle at 12% 88%, rgba(212, 169, 120, 0.14) 0%, rgba(212, 169, 120, 0) 48%),
    linear-gradient(175deg, #FCF9F4 0%, #F6EFE3 56%, #EFE6D6 100%);
  overflow: hidden;
}}
.canvas::after {{
  content: '';
  position: absolute;
  inset: 0;
  background-image: url("{SVG_NOISE_DATA}");
  opacity: 0.045;
  pointer-events: none;
  mix-blend-mode: multiply;
}}
.editorial-serif {{
  font-family: 'Nanum Myeongjo', 'Apple SD Gothic Neo', serif;
}}
.phone-headline {{
  position: relative;
  z-index: 2;
  padding: 58px 40px 0;
  text-align: center;
}}
.eyebrow {{
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13.5px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--action);
  background: rgba(255, 253, 249, 0.85);
  border: 1px solid var(--hairline);
  padding: 6px 14px;
  border-radius: 999px;
  margin-bottom: 18px;
  box-shadow: 0 2px 8px rgba(46, 28, 14, 0.04);
}}
.h1 {{
  font-size: 36px;
  line-height: 1.24;
  font-weight: 800;
  letter-spacing: -0.035em;
  color: var(--ink);
}}
.h1 .accent {{
  color: var(--action);
}}
.sub {{
  margin-top: 13px;
  font-size: 16px;
  line-height: 1.48;
  font-weight: 500;
  letter-spacing: -0.015em;
  color: var(--ink-sub);
}}

/* Sleek open-bottom phone chassis */
.device-open {{
  position: relative;
  z-index: 2;
  width: 444px;
  margin: 34px auto 0;
  background: linear-gradient(160deg, #2E241D 0%, #1F1712 100%);
  border-radius: 42px 42px 0 0;
  padding: 11px 11px 0 11px;
  box-shadow:
    0 34px 72px -14px rgba(46, 28, 14, 0.24),
    0 12px 28px -8px rgba(46, 28, 14, 0.14),
    inset 0 1px 0 rgba(255, 255, 255, 0.22);
}}
.viewport-open {{
  background: var(--paper);
  border-radius: 32px 32px 0 0;
  padding: 14px 20px 36px;
  min-height: 706px;
  position: relative;
  overflow: hidden;
}}
.status-bar {{
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 6px 14px;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink);
}}
.camera-dot {{
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: #1F1712;
  opacity: 0.9;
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
  width: 78%;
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
  margin-bottom: 16px;
}}
.brand-inline {{
  display: flex;
  align-items: center;
  gap: 9px;
}}
.brand-inline img {{
  width: 28px;
  height: 28px;
  object-fit: contain;
}}
.brand-inline span {{
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.025em;
  color: var(--ink);
}}
.ghost-pill {{
  font-size: 13px;
  font-weight: 700;
  color: var(--action);
  background: var(--card);
  border: 1px solid var(--hairline);
  padding: 6px 13px;
  border-radius: 999px;
}}
.surface-card {{
  background: var(--card);
  border: 1px solid var(--hairline);
  border-radius: 20px;
  box-shadow: 0 6px 20px rgba(46, 28, 14, 0.05);
}}
.btn-primary {{
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 58px;
  border-radius: 14px;
  background: linear-gradient(180deg, #77461E 0%, #633715 100%);
  color: #FFFFFF;
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.02em;
  box-shadow: 0 10px 24px -6px rgba(110, 63, 25, 0.42);
}}
.btn-secondary {{
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 44px;
  padding: 0 18px;
  border-radius: 12px;
  background: var(--action-soft);
  color: var(--action);
  font-size: 15px;
  font-weight: 800;
  letter-spacing: -0.015em;
  border: 1px solid rgba(110, 63, 25, 0.16);
}}
.ai-disclosure {{
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-sub);
  letter-spacing: -0.01em;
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
# 1. Feature Graphic (CSS 512x250 @2x -> 1024x500)
# ==============================================================================
def build_feature_graphic(assets: dict[str, str]) -> str:
    extra_css = """
    .fg-wrap {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 30px 0 32px;
      height: 100%;
    }
    .fg-left {
      position: relative;
      z-index: 2;
      width: 262px;
    }
    .fg-brand {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 16px;
    }
    .fg-brand img {
      width: 28px;
      height: 28px;
      object-fit: contain;
    }
    .fg-brand span {
      font-size: 17px;
      font-weight: 800;
      letter-spacing: -0.025em;
      color: var(--action);
    }
    .fg-hook {
      font-size: 24.5px;
      line-height: 1.28;
      font-weight: 900;
      letter-spacing: -0.038em;
      color: var(--ink);
    }
    .fg-hook .em {
      color: var(--action);
    }
    .fg-sub {
      margin-top: 11px;
      font-size: 12.5px;
      line-height: 1.48;
      font-weight: 600;
      color: var(--ink-sub);
      letter-spacing: -0.015em;
    }
    .fg-right {
      position: relative;
      z-index: 2;
      width: 196px;
      height: 214px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .polaroid {
      width: 184px;
      background: #FFFDF9;
      border-radius: 14px;
      padding: 8px 8px 11px;
      border: 1px solid rgba(110, 63, 25, 0.14);
      transform: rotate(-2.8deg) translateY(4px);
      box-shadow:
        0 20px 42px -12px rgba(46, 28, 14, 0.22),
        0 6px 14px -6px rgba(46, 28, 14, 0.12);
    }
    .polaroid img {
      width: 100%;
      height: 118px;
      object-fit: cover;
      border-radius: 8px;
      display: block;
    }
    .polaroid-cap {
      margin-top: 8px;
      font-size: 11px;
      font-weight: 800;
      color: var(--ink);
      text-align: center;
    }
    .polaroid-ai {
      margin-top: 2px;
      font-size: 8.5px;
      font-weight: 600;
      color: var(--ink-sub);
      text-align: center;
      letter-spacing: -0.02em;
    }
    .placard-float {
      position: absolute;
      right: -12px;
      top: 4px;
      background: var(--highlight);
      color: var(--ink);
      border-radius: 12px;
      padding: 6px 13px;
      border: 1px solid rgba(110, 63, 25, 0.18);
      box-shadow:
        0 14px 28px -8px rgba(46, 28, 14, 0.24),
        0 3px 8px rgba(46, 28, 14, 0.10);
      transform: rotate(3.2deg);
    }
    .placard-label {
      font-size: 9px;
      font-weight: 700;
      color: var(--action);
      display: block;
      margin-bottom: 1px;
    }
    .placard-val {
      font-size: 18px;
      font-weight: 900;
      letter-spacing: -0.03em;
      color: var(--ink);
      line-height: 1.1;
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
          <div class="fg-hook">부모님과 전화,<br><span class="em">‘밥 먹었니’</span>로 끝나시나요?</div>
          <div class="fg-sub">옛날 사진 한 장으로 열리는 따뜻한 가족 대화</div>
        </div>
        <div class="fg-right">
          <div class="polaroid">
            <img src="{assets['persimmon']}" alt="" />
            <div class="polaroid-cap">가을 마당 감나무</div>
            <div class="polaroid-ai">AI가 만든 그림·실제 장소가 아니에요</div>
          </div>
          <div class="placard-float">
            <span class="placard-label">엄마가 고르신 답</span>
            <span class="placard-val">「가을」</span>
          </div>
        </div>
      </div>
    </div>
    """
    return wrap_doc(body, extra_css)


# ==============================================================================
# 2. Phone-01: 실제 v1 FamilyLetterHero + CourseHome (CSS 540x960 @2x -> 1080x1920)
# ==============================================================================
def build_phone_01(assets: dict[str, str]) -> str:
    extra_css = """
    .letter-card {
      padding: 20px 20px 18px;
      margin-bottom: 14px;
    }
    .letter-head {
      display: flex;
      align-items: center;
      gap: 9px;
      margin-bottom: 14px;
    }
    .letter-icon {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      background: var(--action-soft);
      color: var(--action);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .letter-title {
      font-size: 16px;
      font-weight: 800;
      color: var(--ink);
      letter-spacing: -0.02em;
    }
    .today-chip {
      font-size: 12px;
      font-weight: 700;
      color: var(--action);
      background: var(--action-soft);
      padding: 3px 10px;
      border-radius: 999px;
    }
    .letter-quote {
      font-size: 25px;
      line-height: 1.38;
      font-weight: 800;
      color: var(--ink);
      letter-spacing: -0.03em;
      margin-bottom: 16px;
    }
    .course-card {
      padding: 18px 18px 16px;
      margin-bottom: 18px;
    }
    .course-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      margin-bottom: 12px;
    }
    .course-title {
      font-size: 17px;
      font-weight: 800;
      color: var(--ink);
    }
    .course-sub {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ink-sub);
    }
    .step-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .step-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 11px 14px;
      border-radius: 12px;
      background: var(--paper);
      border: 1px solid rgba(110, 63, 25, 0.08);
    }
    .step-row.active {
      background: var(--highlight-soft);
      border-color: rgba(110, 63, 25, 0.24);
    }
    .step-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .step-num {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: rgba(110, 63, 25, 0.14);
      color: var(--ink);
      font-size: 13px;
      font-weight: 800;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .step-row.active .step-num {
      background: var(--action);
      color: #FFF;
    }
    .step-name {
      font-size: 15.5px;
      font-weight: 700;
      color: var(--ink);
    }
    .step-state {
      font-size: 12.5px;
      font-weight: 700;
      color: var(--ink-sub);
    }
    .step-row.active .step-state {
      color: var(--action);
    }
    .quiet-link {
      margin-top: 14px;
      text-align: center;
      font-size: 13.5px;
      font-weight: 600;
      color: var(--ink-sub);
    }
    """
    body = f"""
    <div class="canvas">
      <div class="phone-headline">
        <div class="eyebrow">따뜻한 가족 편지 홈</div>
        <div class="h1">부모님과 전화,<br><span class="accent">‘밥 먹었니’</span>로 끝나시나요?</div>
        <div class="sub">오늘의 가족 편지와 옛날 사진 한 장으로 대화를 열어요</div>
      </div>
      <div class="device-open">
        <div class="viewport-open">
          {status_bar_html()}
          <div class="app-topbar">
            <div class="brand-inline">
              <img src="{assets['symbol']}" alt="" />
              <span>가화만사성</span>
            </div>
            <div class="ghost-pill">설정</div>
          </div>

          <div class="surface-card letter-card">
            <div class="letter-head">
              <div class="letter-icon">{SVG_MAIL}</div>
              <span class="letter-title">오늘의 가족 편지</span>
              <span class="today-chip">오늘</span>
            </div>
            <div class="letter-quote">“늘 고마워요”</div>
            <div class="btn-secondary">{SVG_SPEAKER}<span>크게 듣기</span></div>
          </div>

          <div class="surface-card course-card">
            <div class="course-head">
              <span class="course-title">오늘 코스</span>
              <span class="course-sub">하나씩 차례로 해요</span>
            </div>
            <div class="step-list">
              <div class="step-row active">
                <div class="step-left"><span class="step-num">1</span><span class="step-name">사진 보기</span></div>
                <span class="step-state">지금 할 차례</span>
              </div>
              <div class="step-row">
                <div class="step-left"><span class="step-num">2</span><span class="step-name">떠올려 보기</span></div>
                <span class="step-state">다음 차례</span>
              </div>
              <div class="step-row">
                <div class="step-left"><span class="step-num">3</span><span class="step-name">둘 중 고르기</span></div>
                <span class="step-state">다음 차례</span>
              </div>
              <div class="step-row">
                <div class="step-left"><span class="step-num">4</span><span class="step-name">낱말 쓰기</span></div>
                <span class="step-state">다음 차례</span>
              </div>
            </div>
          </div>

          <div class="btn-primary">오늘 3분 놀이 시작하기</div>
          <div class="quiet-link">지난 날 보기</div>
        </div>
      </div>
    </div>
    """
    return wrap_doc(body, extra_css)


# ==============================================================================
# 3. Phone-02: 돋보기 없이 한눈에 읽히는 큰 글씨 (Photo-forward + floating audio bar)
# ==============================================================================
def build_phone_02(assets: dict[str, str]) -> str:
    extra_css = """
    .stage-02 {
      position: relative;
      z-index: 2;
      margin: 30px 26px 0;
    }
    .photo-showcase {
      background: var(--card);
      border-radius: 30px;
      padding: 18px 18px 22px;
      border: 1px solid var(--hairline);
      box-shadow:
        0 28px 64px -16px rgba(46, 28, 14, 0.20),
        0 8px 20px -6px rgba(46, 28, 14, 0.08);
    }
    .step-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;
    }
    .step-badge {
      font-size: 13px;
      font-weight: 800;
      color: var(--action);
      background: var(--action-soft);
      padding: 5px 12px;
      border-radius: 999px;
    }
    .step-bars {
      display: flex;
      gap: 5px;
    }
    .step-bars span {
      width: 28px;
      height: 5px;
      border-radius: 999px;
      background: rgba(110, 63, 25, 0.14);
    }
    .step-bars span.on {
      background: var(--action);
    }
    .hero-photo-wrap {
      position: relative;
      border-radius: 20px;
      overflow: hidden;
      box-shadow: 0 12px 30px -10px rgba(46, 28, 14, 0.24);
    }
    .hero-photo-wrap img {
      width: 100%;
      height: 318px;
      object-fit: cover;
      display: block;
    }
    .photo-footer {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      margin-top: 14px;
      gap: 8px;
    }
    .photo-title {
      font-size: 24px;
      font-weight: 900;
      letter-spacing: -0.03em;
      color: var(--ink);
    }
    .big-guide {
      margin-top: 14px;
      padding-top: 14px;
      border-top: 1px solid var(--hairline);
      font-size: 21px;
      line-height: 1.44;
      font-weight: 700;
      letter-spacing: -0.025em;
      color: var(--ink-body);
    }
    .floating-read {
      margin-top: 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: var(--highlight-soft);
      border: 1px solid rgba(110, 63, 25, 0.22);
      border-radius: 18px;
      padding: 14px 18px;
      box-shadow: 0 14px 30px -12px rgba(110, 63, 25, 0.24);
    }
    .read-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .read-circle {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      background: var(--action);
      color: #FFF;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .read-main {
      font-size: 19px;
      font-weight: 800;
      color: var(--ink);
      letter-spacing: -0.02em;
    }
    .read-sub {
      font-size: 13px;
      font-weight: 600;
      color: var(--ink-sub);
      margin-top: 1px;
    }
    .read-cta {
      font-size: 14px;
      font-weight: 800;
      color: var(--action);
      background: #FFFDF9;
      padding: 8px 14px;
      border-radius: 999px;
      border: 1px solid var(--hairline);
    }
    .next-wrap {
      margin-top: 16px;
    }
    """
    body = f"""
    <div class="canvas">
      <div class="phone-headline">
        <div class="eyebrow">큰 글씨 · 크게 듣기</div>
        <div class="h1">돋보기 없이 한눈에<br><span class="accent">읽히는 큰 글씨</span></div>
        <div class="sub">옛날 사진을 천천히 보고, 누르면 소리 내어 읽어 드려요</div>
      </div>

      <div class="stage-02">
        <div class="photo-showcase">
          <div class="step-meta">
            <span class="step-badge">4단계 중 1단계 · 사진 보기</span>
            <div class="step-bars"><span class="on"></span><span></span><span></span><span></span></div>
          </div>
          <div class="hero-photo-wrap">
            <img src="{assets['zelkova']}" alt="" />
          </div>
          <div class="photo-footer">
            <span class="photo-title">마을 입구 느티나무</span>
            <span class="ai-disclosure">AI가 만든 그림·실제 장소가 아니에요</span>
          </div>
          <div class="big-guide">천천히 보세요.<br>서두르지 않아도 돼요.</div>

          <div class="floating-read">
            <div class="read-left">
              <div class="read-circle">{SVG_SPEAKER}</div>
              <div>
                <div class="read-main">크게 듣기</div>
                <div class="read-sub">누르면 천천히 읽어 드려요</div>
              </div>
            </div>
            <span class="read-cta">소리 켜기</span>
          </div>

          <div class="next-wrap">
            <div class="btn-primary">다 봤어요</div>
          </div>
        </div>
      </div>
    </div>
    """
    return wrap_doc(body, extra_css)


# ==============================================================================
# 4. Phone-03: 실제 v1 떠올려 보기 · 둘 중 고르기 (Toss Senior layered depth cards)
# ==============================================================================
def build_phone_03(assets: dict[str, str]) -> str:
    extra_css = """
    .stage-03 {
      position: relative;
      z-index: 2;
      margin: 34px 28px 0;
    }
    .backdrop-sheet {
      background: rgba(255, 253, 249, 0.78);
      border: 1px solid var(--hairline);
      border-radius: 30px;
      padding: 26px 24px 28px;
      box-shadow: 0 22px 54px -18px rgba(46, 28, 14, 0.16);
    }
    .q-step-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 18px;
    }
    .q-pill {
      font-size: 13px;
      font-weight: 800;
      color: var(--action);
      background: var(--action-soft);
      padding: 5px 13px;
      border-radius: 999px;
    }
    .q-bars {
      display: flex;
      gap: 6px;
    }
    .q-bars span {
      width: 26px;
      height: 5px;
      border-radius: 999px;
      background: rgba(110, 63, 25, 0.14);
    }
    .q-bars span.done { background: var(--done); }
    .q-bars span.now { background: var(--action); }
    .q-title {
      font-size: 28px;
      line-height: 1.3;
      font-weight: 900;
      letter-spacing: -0.035em;
      color: var(--ink);
    }
    .q-hint {
      margin-top: 8px;
      font-size: 16px;
      font-weight: 600;
      color: var(--ink-sub);
    }
    .choice-stack {
      margin-top: 26px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .choice-card {
      background: var(--card);
      border: 1.5px solid var(--hairline);
      border-radius: 22px;
      padding: 24px 22px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      box-shadow: 0 8px 22px -8px rgba(46, 28, 14, 0.08);
    }
    .choice-card.selected {
      background: linear-gradient(135deg, #FFF9DF 0%, #FFF3BE 100%);
      border: 2px solid var(--action);
      transform: scale(1.03);
      box-shadow:
        0 20px 44px -12px rgba(110, 63, 25, 0.24),
        0 6px 16px -6px rgba(110, 63, 25, 0.12);
    }
    .choice-left {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .radio-off {
      width: 30px;
      height: 30px;
      border-radius: 50%;
      border: 2px solid rgba(110, 63, 25, 0.30);
      background: var(--paper);
      flex-shrink: 0;
    }
    .radio-on {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: var(--done);
      color: #FFF;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 4px 10px rgba(22, 101, 52, 0.30);
    }
    .choice-word {
      font-size: 30px;
      font-weight: 900;
      letter-spacing: -0.03em;
      color: var(--ink);
    }
    .choice-desc {
      margin-top: 3px;
      font-size: 14.5px;
      font-weight: 600;
      color: var(--ink-sub);
    }
    .chosen-tag {
      font-size: 13px;
      font-weight: 800;
      color: var(--ink);
      background: var(--highlight);
      padding: 6px 13px;
      border-radius: 999px;
      border: 1px solid rgba(110, 63, 25, 0.16);
    }
    .recall-preview {
      margin-top: 22px;
      background: var(--paper);
      border-radius: 16px;
      padding: 14px 18px;
      border: 1px solid var(--hairline);
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .recall-label {
      font-size: 13px;
      font-weight: 700;
      color: var(--ink-sub);
    }
    .recall-chip {
      font-size: 14.5px;
      font-weight: 800;
      color: var(--action);
    }
    .action-dock {
      margin-top: 24px;
    }
    .skip-link {
      margin-top: 14px;
      text-align: center;
      font-size: 15px;
      font-weight: 700;
      color: var(--ink-sub);
    }
    """
    body = f"""
    <div class="canvas">
      <div class="phone-headline">
        <div class="eyebrow">떠올려 보기 · 둘 중 고르기</div>
        <div class="h1">정답도, 점수도 없는<br><span class="accent">마음 편한 한 장</span></div>
        <div class="sub">떠오르는 대로 편하게 하나만 골라 주세요</div>
      </div>

      <div class="stage-03">
        <div class="backdrop-sheet">
          <div class="q-step-row">
            <span class="q-pill">4단계 중 3단계 · 둘 중 고르기</span>
            <div class="q-bars"><span class="done"></span><span class="done"></span><span class="now"></span><span></span></div>
          </div>

          <div class="q-title">어느 계절이 더 좋으세요?</div>
          <div class="q-hint">정답은 없어요. 하나를 눌러 주세요.</div>

          <div class="choice-stack">
            <div class="choice-card">
              <div class="choice-left">
                <span class="radio-off"></span>
                <div>
                  <div class="choice-word">봄</div>
                  <div class="choice-desc">꽃피는 따뜻한 봄날</div>
                </div>
              </div>
            </div>

            <div class="choice-card selected">
              <div class="choice-left">
                <span class="radio-on">{SVG_CHECK}</span>
                <div>
                  <div class="choice-word">가을</div>
                  <div class="choice-desc">선선한 단풍 가을날</div>
                </div>
              </div>
              <span class="chosen-tag">고르셨어요</span>
            </div>
          </div>

          <div class="recall-preview">
            <span class="recall-label">방금 떠올리신 말</span>
            <span class="recall-chip">“고향 마당 감나무”</span>
          </div>

          <div class="action-dock">
            <div class="btn-primary">정했어요</div>
            <div class="skip-link">오늘은 넘어갈게요</div>
          </div>
        </div>
      </div>
    </div>
    """
    return wrap_doc(body, extra_css)


# ==============================================================================
# 5. Phone-04: 실제 v1 ChildHome (SignPair 노란 팻말 + 이야기 꺼내기, 음성 카드 0!)
# ==============================================================================
def build_phone_04(assets: dict[str, str]) -> str:
    extra_css = """
    .device-04 {
      margin-top: 26px;
    }
    .viewport-04 {
      padding: 13px 20px 0;
      min-height: 700px;
      display: flex;
      flex-direction: column;
    }
    .child-card {
      padding: 18px 18px 16px;
      margin-bottom: 12px;
    }
    .child-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 6px;
    }
    .child-card-title {
      font-size: 17px;
      font-weight: 800;
      color: var(--ink);
    }
    .date-tag {
      font-size: 12px;
      font-weight: 700;
      color: var(--ink-sub);
      background: var(--paper-soft);
      padding: 4px 10px;
      border-radius: 999px;
    }
    .prompt-sub {
      font-size: 13.5px;
      font-weight: 600;
      color: var(--ink-sub);
      margin-bottom: 10px;
    }
    /* 실제 앱 SignPair: A(차분) | B(노란 팻말 강조) */
    .sign-pair {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-bottom: 13px;
    }
    .sign-box {
      border-radius: 12px;
      padding: 15px 10px;
      text-align: center;
      background: var(--paper);
      border: 1px solid var(--hairline);
      color: var(--ink-sub);
      font-size: 20px;
      font-weight: 700;
    }
    .sign-box.picked {
      background: var(--highlight);
      border: 1.5px solid rgba(110, 63, 25, 0.28);
      color: var(--ink);
      font-size: 26px;
      font-weight: 900;
      letter-spacing: -0.03em;
      box-shadow: 0 10px 24px -10px rgba(110, 63, 25, 0.28);
    }
    .starter-box {
      background: var(--paper);
      border: 1px solid var(--hairline);
      border-radius: 14px;
      padding: 12px 14px;
      margin-bottom: 14px;
    }
    .starter-tag {
      display: inline-block;
      font-size: 11.5px;
      font-weight: 800;
      color: var(--action);
      background: var(--action-soft);
      padding: 3px 9px;
      border-radius: 999px;
      margin-bottom: 6px;
    }
    .starter-text {
      font-size: 14.5px;
      line-height: 1.42;
      font-weight: 700;
      color: var(--ink);
      letter-spacing: -0.015em;
    }
    .month-card {
      padding: 15px 16px 14px;
    }
    .month-title {
      font-size: 15px;
      font-weight: 800;
      color: var(--ink);
      margin-bottom: 10px;
    }
    .month-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 9px 12px;
      border-radius: 11px;
      background: var(--paper);
      margin-bottom: 7px;
    }
    .month-row:last-child { margin-bottom: 0; }
    .month-q {
      font-size: 13px;
      font-weight: 600;
      color: var(--ink-body);
    }
    .month-ans {
      font-size: 12.5px;
      font-weight: 800;
      color: var(--ink);
      background: var(--highlight);
      padding: 4px 11px;
      border-radius: 8px;
      flex-shrink: 0;
    }
    .tab-bar {
      display: grid;
      grid-template-columns: 1fr 1fr;
      border-top: 1px solid var(--hairline);
      margin: 14px -20px 0;
      padding: 13px 0 18px;
      background: var(--card);
    }
    .tab-item {
      text-align: center;
      font-size: 14px;
      font-weight: 700;
      color: var(--ink-sub);
    }
    .tab-item.on {
      color: var(--action);
      font-weight: 800;
    }
    .tab-dot {
      display: block;
      width: 24px;
      height: 3px;
      border-radius: 999px;
      background: var(--action);
      margin: 5px auto 0;
    }
    """
    body = f"""
    <div class="canvas">
      <div class="phone-headline">
        <div class="eyebrow">자녀 홈 · 우리 집 앨범</div>
        <div class="h1">퇴근길에 만나는<br><span class="accent">엄마의 오늘 한마디</span></div>
        <div class="sub">고르신 답 하나로 오늘 전화할 이야기가 생겨요</div>
      </div>

      <div class="device-open device-04">
        <div class="viewport-open viewport-04">
          {status_bar_html()}
          <div class="app-topbar" style="margin-bottom: 12px;">
            <div class="brand-inline">
              <img src="{assets['symbol']}" alt="" />
              <span>우리 집 앨범</span>
            </div>
            <div class="ghost-pill">설정</div>
          </div>

          <div class="surface-card child-card">
            <div class="child-card-head">
              <span class="child-card-title">엄마의 최근 답</span>
              <span class="date-tag">오늘</span>
            </div>
            <div class="prompt-sub">봄과 가을 중 고르신 쪽</div>

            <div class="sign-pair">
              <div class="sign-box">봄</div>
              <div class="sign-box picked">가을</div>
            </div>

            <div class="starter-box">
              <span class="starter-tag">이야기 꺼내기</span>
              <div class="starter-text">“가을에 자주 가시던 곳이 있었는지 여쭤봐요”</div>
            </div>

            <div class="btn-primary" style="height: 50px; font-size: 16.5px;">{SVG_HEART}<span>응원 보내기</span></div>
          </div>

          <div class="surface-card month-card">
            <div class="month-title">최근 한 달 고르신 것</div>
            <div class="month-row">
              <span class="month-q">어제 · 산과 바다 중</span>
              <span class="month-ans">바다</span>
            </div>
            <div class="month-row">
              <span class="month-q">지난 화요일 · 시장 구경과 공원 산책 중</span>
              <span class="month-ans">시장 구경</span>
            </div>
            <div class="month-row">
              <span class="month-q">지난 일요일 · 라디오와 텔레비전 중</span>
              <span class="month-ans">라디오</span>
            </div>
          </div>

          <div class="tab-bar">
            <div class="tab-item on">앨범<span class="tab-dot"></span></div>
            <div class="tab-item">지난 날</div>
          </div>
        </div>
      </div>
    </div>
    """
    return wrap_doc(body, extra_css)


# ==============================================================================
# 6. Phone-05: 실제 v1 WeeklyAlbumCard (떠 있는 한지 텍스트 엽서 — 허위 사진 0!)
# ==============================================================================
def build_phone_05(assets: dict[str, str]) -> str:
    extra_css = """
    .stage-05 {
      position: relative;
      z-index: 2;
      margin: 34px 36px 0;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .postcard {
      width: 100%;
      background: linear-gradient(170deg, #FFFDF9 0%, #FAF4E9 100%);
      border-radius: 26px;
      padding: 26px 26px 24px;
      border: 1px solid rgba(110, 63, 25, 0.18);
      transform: rotate(-1.1deg);
      box-shadow:
        0 34px 72px -18px rgba(46, 28, 14, 0.24),
        0 10px 24px -8px rgba(46, 28, 14, 0.10),
        inset 0 1px 0 rgba(255, 255, 255, 0.9);
      position: relative;
    }
    .postcard-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 18px;
      border-bottom: 1px solid var(--hairline);
    }
    .pc-brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .pc-brand img {
      width: 34px;
      height: 34px;
      object-fit: contain;
    }
    .pc-brand-name {
      font-size: 13.5px;
      font-weight: 800;
      color: var(--action);
    }
    .pc-range {
      font-size: 12px;
      font-weight: 600;
      color: var(--ink-sub);
      margin-top: 2px;
    }
    .pc-stamp {
      font-size: 11.5px;
      font-weight: 800;
      color: var(--action);
      background: var(--action-soft);
      padding: 5px 11px;
      border-radius: 999px;
    }
    .pc-inner {
      margin-top: 22px;
      background: rgba(247, 243, 236, 0.68);
      border: 1px solid rgba(110, 63, 25, 0.10);
      border-radius: 18px;
      padding: 22px 20px;
    }
    .pc-title {
      font-size: 25px;
      line-height: 1.32;
      font-weight: 800;
      color: var(--ink);
      letter-spacing: -0.02em;
    }
    .pc-days {
      display: inline-block;
      margin-top: 12px;
      font-size: 14px;
      font-weight: 800;
      color: var(--action);
      background: var(--highlight-soft);
      border: 1px solid rgba(110, 63, 25, 0.18);
      padding: 6px 14px;
      border-radius: 999px;
    }
    .pc-section-label {
      margin-top: 20px;
      margin-bottom: 10px;
      font-size: 12.5px;
      font-weight: 700;
      color: var(--ink-sub);
    }
    .pc-highlights {
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .pc-row {
      background: var(--card);
      border: 1px solid rgba(110, 63, 25, 0.10);
      border-radius: 12px;
      padding: 12px 15px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .pc-row-q {
      font-size: 13px;
      font-weight: 600;
      color: var(--ink-sub);
    }
    .pc-row-ans {
      font-size: 16.5px;
      font-weight: 900;
      color: var(--ink);
      letter-spacing: -0.02em;
      flex-shrink: 0;
    }
    .pc-divider {
      height: 1px;
      background: var(--hairline);
      margin: 18px 0 14px;
    }
    .pc-summary {
      font-size: 15px;
      line-height: 1.5;
      font-weight: 700;
      color: var(--ink-body);
    }
    .pc-foot {
      margin-top: 16px;
      text-align: center;
      font-size: 12px;
      font-weight: 700;
      color: var(--ink-sub);
      letter-spacing: 0.01em;
    }
    .share-dock {
      width: 100%;
      margin-top: 28px;
    }
    .share-note {
      margin-top: 12px;
      text-align: center;
      font-size: 13.5px;
      font-weight: 600;
      color: var(--ink-sub);
    }
    """
    body = f"""
    <div class="canvas">
      <div class="phone-headline">
        <div class="eyebrow">주간 우리 집 앨범 엽서</div>
        <div class="h1">이번 주 엄마 이야기를<br><span class="accent">가족방에 그대로</span></div>
        <div class="sub">고르신 이야기를 따뜻한 한지 엽서 한 장으로 나눠요</div>
      </div>

      <div class="stage-05">
        <div class="postcard">
          <div class="postcard-top">
            <div class="pc-brand">
              <img src="{assets['symbol']}" alt="" />
              <div>
                <div class="pc-brand-name">가화만사성 · 우리 집 앨범</div>
                <div class="pc-range">이번 주 가족 기록</div>
              </div>
            </div>
            <span class="pc-stamp">우리 집</span>
          </div>

          <div class="pc-inner">
            <div class="pc-title editorial-serif">엄마와 함께한 이번 주</div>
            <div class="pc-days">이번 주 4일 이야기를 나눴어요</div>

            <div class="pc-section-label">이번 주 고르신 이야기</div>
            <div class="pc-highlights">
              <div class="pc-row">
                <span class="pc-row-q">오늘 · 봄과 가을 중</span>
                <span class="pc-row-ans">「가을」</span>
              </div>
              <div class="pc-row">
                <span class="pc-row-q">어제 · 산과 바다 중</span>
                <span class="pc-row-ans">「바다」</span>
              </div>
              <div class="pc-row">
                <span class="pc-row-q">지난 화요일 · 나들이 간다면</span>
                <span class="pc-row-ans">「시장 구경」</span>
              </div>
            </div>

            <div class="pc-divider"></div>
            <div class="pc-summary">이번 주도 가족과 따뜻한 이야기를 나눴어요.</div>
          </div>

          <div class="pc-foot">가화만사성 · 우리 집 앨범</div>
        </div>

        <div class="share-dock">
          <div class="btn-primary">{SVG_SHARE}<span>가족에게 카드 나누기</span></div>
          <div class="share-note">점수도 순위도 없이, 가족 단톡방에 편하게 나눠요</div>
        </div>
      </div>
    </div>
    """
    return wrap_doc(body, extra_css)


# ==============================================================================
# 7. Phone-06: 실제 v1 ChildWaitScreen + inviteGreeting.ts 프리셋 + 번호 보내기
# ==============================================================================
def build_phone_06(assets: dict[str, str]) -> str:
    extra_css = """
    .stage-06 {
      position: relative;
      z-index: 2;
      margin: 34px 30px 0;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    .invite-card {
      background: var(--card);
      border-radius: 28px;
      padding: 26px 24px 24px;
      border: 1px solid var(--hairline);
      box-shadow:
        0 28px 60px -16px rgba(46, 28, 14, 0.20),
        0 8px 20px -6px rgba(46, 28, 14, 0.08);
    }
    .invite-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 18px;
    }
    .invite-wait-chip {
      font-size: 12.5px;
      font-weight: 800;
      color: var(--action);
      background: var(--action-soft);
      padding: 5px 12px;
      border-radius: 999px;
    }
    .invite-title {
      font-size: 22px;
      line-height: 1.34;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: var(--ink);
      margin-bottom: 18px;
    }
    .code-label {
      font-size: 12.5px;
      font-weight: 700;
      color: var(--ink-sub);
      margin-bottom: 10px;
    }
    .code-grid {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 8px;
      margin-bottom: 20px;
    }
    .code-cell {
      height: 66px;
      border-radius: 14px;
      background: var(--paper);
      border: 1.5px solid rgba(110, 63, 25, 0.22);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 28px;
      font-weight: 900;
      color: var(--ink);
      box-shadow: inset 0 2px 4px rgba(46, 28, 14, 0.04);
    }
    .preset-quote {
      background: var(--highlight-soft);
      border: 1px solid rgba(110, 63, 25, 0.16);
      border-radius: 14px;
      padding: 14px 16px;
      margin-bottom: 18px;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .preset-icon {
      color: var(--action);
      flex-shrink: 0;
      display: flex;
    }
    .preset-text {
      font-size: 15px;
      font-weight: 700;
      color: var(--ink);
      letter-spacing: -0.02em;
    }
    .trust-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .trust-item {
      background: rgba(255, 253, 249, 0.9);
      border: 1px solid var(--hairline);
      border-radius: 20px;
      padding: 18px 18px 16px;
      box-shadow: 0 8px 22px -10px rgba(46, 28, 14, 0.10);
    }
    .trust-icon {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      background: var(--done-soft);
      color: var(--done);
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 10px;
    }
    .trust-title {
      font-size: 16.5px;
      font-weight: 800;
      color: var(--ink);
      letter-spacing: -0.02em;
    }
    .trust-desc {
      margin-top: 4px;
      font-size: 13px;
      line-height: 1.45;
      font-weight: 500;
      color: var(--ink-sub);
    }
    .bottom-note {
      text-align: center;
      font-size: 13.5px;
      font-weight: 600;
      color: var(--ink-sub);
      margin-top: 4px;
    }
    """
    body = f"""
    <div class="canvas">
      <div class="phone-headline">
        <div class="eyebrow">간편한 가족 연결</div>
        <div class="h1">부모님은 가입 없이<br><span class="accent">숫자 6자리면 끝</span></div>
        <div class="sub">자녀가 보낸 번호만 넣으면 바로 이어져요</div>
      </div>

      <div class="stage-06">
        <div class="invite-card">
          <div class="invite-head">
            <div class="brand-inline">
              <img src="{assets['symbol']}" alt="" />
              <span style="font-size:16px;">가화만사성</span>
            </div>
            <span class="invite-wait-chip">연결 기다리는 중</span>
          </div>

          <div class="invite-title">엄마 폰에서 번호를 쓰면<br>바로 이어져요</div>

          <div class="code-label">연결 번호</div>
          <div class="code-grid">
            <div class="code-cell">3</div>
            <div class="code-cell">8</div>
            <div class="code-cell">4</div>
            <div class="code-cell">1</div>
            <div class="code-cell">9</div>
            <div class="code-cell">2</div>
          </div>

          <div class="preset-quote">
            <span class="preset-icon">{SVG_MAIL}</span>
            <span class="preset-text">“엄마, 사진 보며 옛날 얘기 들려주세요”</span>
          </div>

          <div class="btn-primary">{SVG_SHARE}<span>번호 보내기</span></div>
        </div>

        <div class="trust-grid">
          <div class="trust-item">
            <div class="trust-icon">{SVG_SHIELD}</div>
            <div class="trust-title">광고 없음 · 무료</div>
            <div class="trust-desc">방해되는 광고나 결제 유도 없이 편하게 써요</div>
          </div>
          <div class="trust-item">
            <div class="trust-icon">{SVG_KEY}</div>
            <div class="trust-title">언제든 연결 해제</div>
            <div class="trust-desc">‘안 보여 줄게요’를 눌러도 앱은 그대로 써요</div>
          </div>
        </div>

        <div class="bottom-note">부모님 휴대폰이 안드로이드일 때 연결돼요</div>
      </div>
    </div>
    """
    return wrap_doc(body, extra_css)


# ==============================================================================
# 8. /join OG Image (CSS 600x315 @2x -> 1200x630)
# ==============================================================================
def build_og_join(assets: dict[str, str]) -> str:
    extra_css = """
    .og-wrap {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 38px 0 42px;
      height: 100%;
    }
    .og-left {
      position: relative;
      z-index: 2;
      width: 300px;
    }
    .og-brand {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      margin-bottom: 18px;
    }
    .og-brand img {
      width: 30px;
      height: 30px;
      object-fit: contain;
    }
    .og-brand span {
      font-size: 16.5px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: var(--action);
    }
    .og-badge {
      display: inline-block;
      font-size: 11.5px;
      font-weight: 800;
      color: var(--action);
      background: rgba(255, 253, 249, 0.88);
      border: 1px solid var(--hairline);
      padding: 4px 11px;
      border-radius: 999px;
      margin-left: 6px;
    }
    .og-hook {
      font-size: 29px;
      line-height: 1.28;
      font-weight: 900;
      letter-spacing: -0.038em;
      color: var(--ink);
    }
    .og-hook .em {
      color: var(--action);
    }
    .og-sub {
      margin-top: 14px;
      font-size: 14px;
      line-height: 1.5;
      font-weight: 600;
      color: var(--ink-sub);
      letter-spacing: -0.015em;
    }
    .og-foot {
      margin-top: 18px;
      font-size: 12px;
      font-weight: 700;
      color: var(--action);
      letter-spacing: -0.01em;
    }
    .og-right {
      position: relative;
      z-index: 2;
      width: 214px;
      height: 248px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .og-polaroid {
      width: 204px;
      background: #FFFDF9;
      border-radius: 16px;
      padding: 9px 9px 13px;
      border: 1px solid rgba(110, 63, 25, 0.14);
      transform: rotate(-2.5deg) translateY(8px);
      box-shadow:
        0 24px 48px -14px rgba(46, 28, 14, 0.22),
        0 8px 18px -6px rgba(46, 28, 14, 0.12);
    }
    .og-polaroid img {
      width: 100%;
      height: 138px;
      object-fit: cover;
      border-radius: 10px;
      display: block;
    }
    .og-cap {
      margin-top: 9px;
      font-size: 12px;
      font-weight: 800;
      color: var(--ink);
      text-align: center;
    }
    .og-ai {
      margin-top: 2px;
      font-size: 9px;
      font-weight: 600;
      color: var(--ink-sub);
      text-align: center;
      letter-spacing: -0.02em;
    }
    .og-placard {
      position: absolute;
      right: -12px;
      top: 4px;
      background: var(--highlight);
      color: var(--ink);
      border-radius: 13px;
      padding: 7px 14px;
      border: 1px solid rgba(110, 63, 25, 0.18);
      box-shadow:
        0 14px 28px -8px rgba(46, 28, 14, 0.24),
        0 3px 8px rgba(46, 28, 14, 0.10);
      transform: rotate(3deg);
    }
    .og-placard-label {
      font-size: 9.5px;
      font-weight: 700;
      color: var(--action);
      display: block;
      margin-bottom: 1px;
    }
    .og-placard-val {
      font-size: 20px;
      font-weight: 900;
      letter-spacing: -0.03em;
      color: var(--ink);
      line-height: 1.1;
    }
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


def main() -> None:
    chrome = find_chrome()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    SITE_IMG_DIR.mkdir(parents=True, exist_ok=True)

    assets = {
        "symbol": data_uri(BRAND_SYMBOL_PNG, "image/png"),
        "persimmon": data_uri(SAMPLE_IMG_DIR / "fs_e16997.jpg", "image/jpeg"),
        "zelkova": data_uri(SAMPLE_IMG_DIR / "fs_8870e6.jpg", "image/jpeg"),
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
            with Image.open(out_path) as im:
                if im.size != expected_dims:
                    raise RuntimeError(f"{out_path.name}: expected {expected_dims}, got {im.size}")
                print(f"OK {out_path.relative_to(ROOT)} ({im.size[0]}x{im.size[1]}, {out_path.stat().st_size} bytes)")

        # /join 첫 화면용 경량 부모님 홈 미리보기 PNG (phone-01 기반 600x1066)
        preview_out = SITE_IMG_DIR / "parent-preview.png"
        with Image.open(OUT_DIR / "phone-01-family-letter-home.png") as src_im:
            resized = src_im.convert("RGB").resize((600, 1066), Image.Resampling.LANCZOS)
            resized.save(preview_out, format="PNG", optimize=True)
        with Image.open(preview_out) as pim:
            if pim.size != (600, 1066):
                raise RuntimeError(f"parent-preview.png: expected (600, 1066), got {pim.size}")
            print(f"OK {preview_out.relative_to(ROOT)} ({pim.size[0]}x{pim.size[1]}, {preview_out.stat().st_size} bytes)")
    finally:
        shutil.rmtree(PROFILE_DIR, ignore_errors=True)


if __name__ == "__main__":
    main()
