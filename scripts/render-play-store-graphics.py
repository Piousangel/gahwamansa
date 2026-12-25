#!/usr/bin/env python3
"""
가화만사성 Google Play 스토어 그래픽 7종 생성기 (Pillow / AppleSDGothicNeo).

출력 위치: docs/release/store-graphics/
  - feature-graphic-1024x500.png (1024x500)
  - phone-01-family-letter-home.png (1080x1920)
  - phone-02-big-screen-3min.png (1080x1920)
  - phone-03-voice-reply-15s.png (1080x1920)
  - phone-04-child-album-home.png (1080x1920)
  - phone-05-weekly-album-share.png (1080x1920)
  - phone-06-easy-connect-privacy.png (1080x1920)

팔레트: 가화만사성 v5.1 한지 웜 톤
  #F7F3EC (한지 배경), #FFFDF9 (카드), #2E1C0E (진한 먹색),
  #6E3F19 (따뜻한 호두 갈색), #166534 (소나무 초록), #FFD43B (햇살 노랑 팻말)
"""

from __future__ import annotations

import math
import os
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "docs" / "release" / "store-graphics"
SAMPLE_IMG_DIR = ROOT / "docs" / "design" / "v3" / "store" / "img"
FONT_TTC = "/System/Library/Fonts/AppleSDGothicNeo.ttc"

# v5.1 Hanji Warm Palette
PAPER = "#F7F3EC"
PAPER_WARM = "#EFE6D6"
PAPER_DEEP = "#E7DAC6"
CARD = "#FFFDF9"
INK = "#2E1C0E"
INK_SUB = "#5B422E"
ACTION = "#6E3F19"
ACTION_SOFT = "#F3E6D8"
DONE = "#166534"
DONE_SOFT = "#E6F4EB"
HIGHLIGHT = "#FFD43B"
HIGHLIGHT_SOFT = "#FFF6CC"
LINE = "#DAC9B2"
LINE_SOFT = "#EAE0D1"
WHITE = "#FFFFFF"
KAKAO_YELLOW = "#FEE500"
BEZEL = "#231A14"
BEZEL_INNER = "#3B2D23"

FONT_INDEX = {
    "regular": 0,
    "medium": 2,
    "semibold": 4,
    "bold": 6,
    "extrabold": 14,
    "heavy": 16,
}


def font(size: int, weight: str = "regular") -> ImageFont.FreeTypeFont:
    idx = FONT_INDEX[weight]
    return ImageFont.truetype(FONT_TTC, size=size, index=idx)


def hex_rgb(color: str) -> tuple[int, int, int]:
    h = color.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def lerp_rgb(c1: str, c2: str, t: float) -> tuple[int, int, int]:
    r1, g1, b1 = hex_rgb(c1)
    r2, g2, b2 = hex_rgb(c2)
    return (
        int(r1 + (r2 - r1) * t),
        int(g1 + (g2 - g1) * t),
        int(b1 + (b2 - b1) * t),
    )


def make_hanji_canvas(width: int, height: int, seed: int = 42) -> Image.Image:
    """따뜻한 한지 그라데이션 + 은은한 섬유 질감 배경 생성."""
    img = Image.new("RGBA", (width, height), hex_rgb(PAPER) + (255,))
    draw = ImageDraw.Draw(img)

    # 세로 부드러운 한지 톤 변화
    for y in range(height):
        t = y / max(1, height - 1)
        col = lerp_rgb("#FBF8F2", "#EFE6D7", t * 0.72)
        draw.line([(0, y), (width, y)], fill=col + (255,))

    # 상단 은은한 햇살 원형 글로우
    glow = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow)
    cx = int(width * 0.84)
    cy = int(height * 0.10)
    r_max = int(min(width, height) * 0.55)
    gdraw.ellipse((cx - r_max, cy - r_max, cx + r_max, cy + r_max), fill=(255, 212, 59, 26))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=60))
    img = Image.alpha_composite(img, glow)

    # 한지 미세 섬유선(결정론적 시드)
    rng = random.Random(seed)
    fiber = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    fdraw = ImageDraw.Draw(fiber)
    count = (width * height) // 18000
    for _ in range(count):
        x0 = rng.randint(0, width)
        y0 = rng.randint(0, height)
        length = rng.randint(14, 46)
        angle = rng.uniform(0, math.pi)
        x1 = x0 + int(math.cos(angle) * length)
        y1 = y0 + int(math.sin(angle) * length)
        alpha = rng.randint(10, 22)
        fdraw.line([(x0, y0), (x1, y1)], fill=(180, 152, 118, alpha), width=1)
    img = Image.alpha_composite(img, fiber)
    return img


def draw_shadow_rect(
    canvas: Image.Image,
    box: tuple[int, int, int, int],
    radius: int,
    fill: str,
    outline: str | None = None,
    outline_width: int = 2,
    shadow_offset: tuple[int, int] = (0, 10),
    shadow_blur: int = 18,
    shadow_alpha: int = 34,
) -> None:
    """부드러운 그림자가 있는 둥근 카드 그리기."""
    x0, y0, x1, y1 = box
    pad = shadow_blur * 2 + max(abs(shadow_offset[0]), abs(shadow_offset[1])) + 8
    sw = (x1 - x0) + pad * 2
    sh = (y1 - y0) + pad * 2
    shadow_layer = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(shadow_layer)
    sx0 = pad + shadow_offset[0]
    sy0 = pad + shadow_offset[1]
    sx1 = sx0 + (x1 - x0)
    sy1 = sy0 + (y1 - y0)
    sdraw.rounded_rectangle(
        (sx0, sy0, sx1, sy1),
        radius=radius,
        fill=(46, 28, 14, shadow_alpha),
    )
    shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(radius=shadow_blur))
    canvas.alpha_composite(shadow_layer, (x0 - pad, y0 - pad))

    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle(
        box,
        radius=radius,
        fill=hex_rgb(fill) + (255,),
        outline=hex_rgb(outline) + (255,) if outline else None,
        width=outline_width if outline else 0,
    )


def text_size(draw: ImageDraw.ImageDraw, text: str, fnt: ImageFont.FreeTypeFont) -> tuple[int, int]:
    bbox = draw.textbbox((0, 0), text, font=fnt)
    return (bbox[2] - bbox[0], bbox[3] - bbox[1])


def draw_centered_text(
    draw: ImageDraw.ImageDraw,
    center_x: int,
    y: int,
    text: str,
    fnt: ImageFont.FreeTypeFont,
    fill: str,
) -> int:
    bbox = draw.textbbox((0, 0), text, font=fnt)
    w = bbox[2] - bbox[0]
    h = bbox[3] - bbox[1]
    draw.text((center_x - w // 2 - bbox[0], y - bbox[1]), text, font=fnt, fill=hex_rgb(fill) + (255,))
    return y + h


def draw_left_text(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    text: str,
    fnt: ImageFont.FreeTypeFont,
    fill: str,
) -> int:
    bbox = draw.textbbox((0, 0), text, font=fnt)
    h = bbox[3] - bbox[1]
    draw.text((x - bbox[0], y - bbox[1]), text, font=fnt, fill=hex_rgb(fill) + (255,))
    return y + h


def wrap_lines(draw: ImageDraw.ImageDraw, text: str, fnt: ImageFont.FreeTypeFont, max_width: int) -> list[str]:
    """공백 단위 + 필요 시 글자 단위 줄바꿈으로 박스 넘침 방지."""
    lines: list[str] = []
    for raw_para in text.split("\n"):
        words = raw_para.split(" ")
        current = ""
        for word in words:
            candidate = f"{current} {word}".strip() if current else word
            if text_size(draw, candidate, fnt)[0] <= max_width:
                current = candidate
            else:
                if current:
                    lines.append(current)
                # 단일 어절이 너무 길면 글자 단위로 나눔
                if text_size(draw, word, fnt)[0] <= max_width:
                    current = word
                else:
                    chunk = ""
                    for ch in word:
                        if text_size(draw, chunk + ch, fnt)[0] <= max_width:
                            chunk += ch
                        else:
                            if chunk:
                                lines.append(chunk)
                            chunk = ch
                    current = chunk
        if current:
            lines.append(current)
    return lines


def draw_wrapped(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    text: str,
    fnt: ImageFont.FreeTypeFont,
    fill: str,
    max_width: int,
    line_gap: int = 12,
    align: str = "left",
) -> int:
    lines = wrap_lines(draw, text, fnt, max_width)
    cur_y = y
    for line in lines:
        bbox = draw.textbbox((0, 0), line, font=fnt)
        w = bbox[2] - bbox[0]
        h = bbox[3] - bbox[1]
        if align == "center":
            lx = x + (max_width - w) // 2 - bbox[0]
        else:
            lx = x - bbox[0]
        draw.text((lx, cur_y - bbox[1]), line, font=fnt, fill=hex_rgb(fill) + (255,))
        cur_y += h + line_gap
    return cur_y - line_gap if lines else y


def draw_pill(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    text: str,
    fnt: ImageFont.FreeTypeFont,
    bg: str,
    fg: str,
    pad_x: int = 24,
    pad_y: int = 12,
    outline: str | None = None,
    outline_width: int = 2,
    center_x: int | None = None,
) -> tuple[int, int, int, int]:
    bbox = draw.textbbox((0, 0), text, font=fnt)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    w = tw + pad_x * 2
    h = th + pad_y * 2
    if center_x is not None:
        x = center_x - w // 2
    box = (x, y, x + w, y + h)
    draw.rounded_rectangle(
        box,
        radius=h // 2,
        fill=hex_rgb(bg) + (255,),
        outline=hex_rgb(outline) + (255,) if outline else None,
        width=outline_width if outline else 0,
    )
    tx = x + pad_x - bbox[0]
    ty = y + pad_y - bbox[1]
    draw.text((tx, ty), text, font=fnt, fill=hex_rgb(fg) + (255,))
    return box


def draw_button(
    canvas: Image.Image,
    box: tuple[int, int, int, int],
    label: str,
    fnt: ImageFont.FreeTypeFont,
    bg: str = ACTION,
    fg: str = WHITE,
    radius: int = 20,
    outline: str | None = None,
    outline_width: int = 3,
    shadow: bool = True,
) -> None:
    if shadow:
        draw_shadow_rect(
            canvas,
            box,
            radius=radius,
            fill=bg,
            outline=outline,
            outline_width=outline_width,
            shadow_offset=(0, 8),
            shadow_blur=14,
            shadow_alpha=42,
        )
    else:
        draw = ImageDraw.Draw(canvas)
        draw.rounded_rectangle(
            box,
            radius=radius,
            fill=hex_rgb(bg) + (255,),
            outline=hex_rgb(outline) + (255,) if outline else None,
            width=outline_width if outline else 0,
        )
    draw = ImageDraw.Draw(canvas)
    x0, y0, x1, y1 = box
    bbox = draw.textbbox((0, 0), label, font=fnt)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    tx = x0 + (x1 - x0 - tw) // 2 - bbox[0]
    ty = y0 + (y1 - y0 - th) // 2 - bbox[1]
    draw.text((tx, ty), label, font=fnt, fill=hex_rgb(fg) + (255,))


# --- 벡터 아이콘 드로잉 (두부 0건 보장) ---

def draw_sun_seal(draw: ImageDraw.ImageDraw, cx: int, cy: int, r: int) -> None:
    """가화만사성 따뜻한 해님 도장 심볼."""
    ray_col = hex_rgb(ACTION) + (255,)
    for i in range(12):
        ang = (math.pi * 2 * i) / 12
        x0 = cx + int(math.cos(ang) * (r * 1.12))
        y0 = cy + int(math.sin(ang) * (r * 1.12))
        x1 = cx + int(math.cos(ang) * (r * 1.44))
        y1 = cy + int(math.sin(ang) * (r * 1.44))
        draw.line([(x0, y0), (x1, y1)], fill=ray_col, width=max(3, r // 7))
    draw.ellipse(
        (cx - r, cy - r, cx + r, cy + r),
        fill=hex_rgb(HIGHLIGHT) + (255,),
        outline=ray_col,
        width=max(3, r // 8),
    )
    # 미소
    eye_r = max(2, r // 9)
    draw.ellipse((cx - r // 3 - eye_r, cy - r // 6 - eye_r, cx - r // 3 + eye_r, cy - r // 6 + eye_r), fill=hex_rgb(INK) + (255,))
    draw.ellipse((cx + r // 3 - eye_r, cy - r // 6 - eye_r, cx + r // 3 + eye_r, cy - r // 6 + eye_r), fill=hex_rgb(INK) + (255,))
    draw.arc((cx - r // 3, cy - r // 10, cx + r // 3, cy + r // 2), start=20, end=160, fill=hex_rgb(INK) + (255,), width=max(3, r // 8))


def draw_speaker_icon(draw: ImageDraw.ImageDraw, cx: int, cy: int, size: int, color: str) -> None:
    col = hex_rgb(color) + (255,)
    s = size // 2
    # 스피커 본체
    draw.polygon(
        [
            (cx - s, cy - s // 3),
            (cx - s // 3, cy - s // 3),
            (cx + s // 5, cy - s * 3 // 4),
            (cx + s // 5, cy + s * 3 // 4),
            (cx - s // 3, cy + s // 3),
            (cx - s, cy + s // 3),
        ],
        fill=col,
    )
    # 음파 2개
    draw.arc((cx + s // 8, cy - s // 2, cx + s * 3 // 4, cy + s // 2), start=-50, end=50, fill=col, width=max(3, size // 11))
    draw.arc((cx + s // 4, cy - s * 4 // 5, cx + s + s // 5, cy + s * 4 // 5), start=-50, end=50, fill=col, width=max(3, size // 11))


def draw_mic_icon(draw: ImageDraw.ImageDraw, cx: int, cy: int, size: int, color: str) -> None:
    col = hex_rgb(color) + (255,)
    w = int(size * 0.34)
    h = int(size * 0.56)
    lw = max(4, size // 11)
    # 캡슐
    draw.rounded_rectangle((cx - w // 2, cy - h // 2 - size // 10, cx + w // 2, cy + h // 2 - size // 10), radius=w // 2, fill=col)
    # U자 스탠드
    arc_r = int(size * 0.34)
    draw.arc((cx - arc_r, cy - arc_r // 2, cx + arc_r, cy + arc_r), start=0, end=180, fill=col, width=lw)
    # 받침대
    draw.line([(cx, cy + arc_r), (cx, cy + arc_r + size // 6)], fill=col, width=lw)
    draw.line([(cx - size // 4, cy + arc_r + size // 6), (cx + size // 4, cy + arc_r + size // 6)], fill=col, width=lw)


def draw_check_circle(draw: ImageDraw.ImageDraw, cx: int, cy: int, r: int, bg: str = DONE, fg: str = WHITE) -> None:
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=hex_rgb(bg) + (255,))
    lw = max(4, r // 4)
    draw.line(
        [(cx - r // 2 + 2, cy + 1), (cx - r // 8, cy + r // 2 - 3), (cx + r // 2, cy - r // 3)],
        fill=hex_rgb(fg) + (255,),
        width=lw,
        joint="curve",
    )


def draw_envelope_icon(draw: ImageDraw.ImageDraw, cx: int, cy: int, w: int, h: int, color: str) -> None:
    col = hex_rgb(color) + (255,)
    x0, y0 = cx - w // 2, cy - h // 2
    x1, y1 = cx + w // 2, cy + h // 2
    lw = max(3, w // 14)
    draw.rounded_rectangle((x0, y0, x1, y1), radius=6, outline=col, width=lw)
    draw.line([(x0 + 3, y0 + 4), (cx, cy + 3), (x1 - 3, y0 + 4)], fill=col, width=lw)


def draw_shield_check(draw: ImageDraw.ImageDraw, cx: int, cy: int, size: int, bg: str = DONE, fg: str = WHITE) -> None:
    s = size // 2
    pts = [
        (cx, cy - s),
        (cx + int(s * 0.85), cy - int(s * 0.58)),
        (cx + int(s * 0.72), cy + int(s * 0.30)),
        (cx, cy + s),
        (cx - int(s * 0.72), cy + int(s * 0.30)),
        (cx - int(s * 0.85), cy - int(s * 0.58)),
    ]
    draw.polygon(pts, fill=hex_rgb(bg) + (255,))
    lw = max(4, size // 12)
    draw.line(
        [(cx - s // 3, cy + 2), (cx - s // 10, cy + s // 3), (cx + s // 2 - 2, cy - s // 4)],
        fill=hex_rgb(fg) + (255,),
        width=lw,
        joint="curve",
    )


def paste_rounded_photo(
    canvas: Image.Image,
    photo_path: Path,
    box: tuple[int, int, int, int],
    radius: int = 20,
) -> None:
    x0, y0, x1, y1 = box
    tw, th = x1 - x0, y1 - y0
    src = Image.open(photo_path).convert("RGBA")
    # 중앙 크롭(cover)
    sw, sh = src.size
    scale = max(tw / sw, th / sh)
    nw, nh = int(sw * scale), int(sh * scale)
    src = src.resize((nw, nh), Image.Resampling.LANCZOS)
    cx0 = (nw - tw) // 2
    cy0 = (nh - th) // 2
    src = src.crop((cx0, cy0, cx0 + tw, cy0 + th))

    mask = Image.new("L", (tw, th), 0)
    mdraw = ImageDraw.Draw(mask)
    mdraw.rounded_rectangle((0, 0, tw, th), radius=radius, fill=255)
    canvas.paste(src, (x0, y0), mask)


# --- 공통 폰 목업 레이아웃 (1080x1920) ---

def create_phone_showcase(
    badge_text: str,
    headline_line1: str,
    headline_line2: str,
    sub_text: str,
    seed: int,
    badge_bg: str = ACTION_SOFT,
    badge_fg: str = ACTION,
) -> tuple[Image.Image, tuple[int, int, int, int]]:
    """상단 헤드라인 + 중앙 안드로이드 폰 프레임 공통 템플릿. 내부 뷰포트 박스 반환."""
    canvas = make_hanji_canvas(1080, 1920, seed=seed)
    draw = ImageDraw.Draw(canvas)

    # 상단 배지
    draw_pill(
        draw,
        0,
        74,
        badge_text,
        font(28, "bold"),
        bg=badge_bg,
        fg=badge_fg,
        pad_x=28,
        pad_y=12,
        outline=LINE,
        outline_width=2,
        center_x=540,
    )

    # 2줄 대형 헤드라인
    y = draw_centered_text(draw, 540, 156, headline_line1, font(60, "extrabold"), INK)
    y = draw_centered_text(draw, 540, y + 18, headline_line2, font(60, "extrabold"), ACTION)
    draw_centered_text(draw, 540, y + 26, sub_text, font(30, "medium"), INK_SUB)

    # 안드로이드 폰 외곽 베젤
    phone_box = (96, 424, 984, 1846)
    draw_shadow_rect(
        canvas,
        phone_box,
        radius=62,
        fill=BEZEL,
        outline=BEZEL_INNER,
        outline_width=5,
        shadow_offset=(0, 22),
        shadow_blur=34,
        shadow_alpha=68,
    )

    # 내부 화면 뷰포트
    vp = (118, 446, 962, 1824)
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle(vp, radius=46, fill=hex_rgb(PAPER) + (255,))

    # 상단 안드로이드 상태바 + 카메라 홀
    draw.text((156, 468), "9:00", font=font(24, "semibold"), fill=hex_rgb(INK) + (255,))
    draw.ellipse((526, 468, 554, 496), fill=hex_rgb(BEZEL) + (255,))
    # 배터리/신호 미니 도형
    draw.rounded_rectangle((874, 473, 922, 495), radius=5, outline=hex_rgb(INK) + (255,), width=2)
    draw.rounded_rectangle((878, 477, 912, 491), radius=2, fill=hex_rgb(DONE) + (255,))
    draw.rectangle((922, 479, 927, 489), fill=hex_rgb(INK) + (255,))

    # 하단 제스처 바
    draw.rounded_rectangle((450, 1802, 630, 1810), radius=4, fill=hex_rgb(LINE) + (255,))

    return canvas, (vp[0] + 32, 520, vp[2] - 32, 1784)


# ==============================================================================
# 1. Feature Graphic (1024x500)
# ==============================================================================
def render_feature_graphic() -> None:
    canvas = make_hanji_canvas(1024, 500, seed=101)
    draw = ImageDraw.Draw(canvas)

    # 왼쪽 상단 브랜드 행
    draw_sun_seal(draw, 84, 86, 24)
    draw_left_text(draw, 128, 60, "가화만사성", font(52, "heavy"), INK)

    # 메인 카피
    draw_left_text(draw, 58, 148, "하루 한 장 옛날 사진과", font(38, "extrabold"), INK)
    draw_left_text(draw, 58, 200, "따뜻한 가족 편지", font(44, "extrabold"), ACTION)

    draw_left_text(draw, 58, 268, "부모님은 큰 글씨 한지 화면에서 편하게,", font(23, "medium"), INK_SUB)
    draw_left_text(draw, 58, 302, "자녀는 고르신 답으로 자연스럽게 말을 걸어요.", font(23, "medium"), INK_SUB)

    # 하단 신뢰 배지 3개
    b1 = draw_pill(draw, 58, 358, "광고 0", font(22, "bold"), bg=DONE_SOFT, fg=DONE, pad_x=20, pad_y=10, outline=DONE, outline_width=2)
    b2 = draw_pill(draw, b1[2] + 12, 358, "무료", font(22, "bold"), bg=HIGHLIGHT_SOFT, fg=INK, pad_x=20, pad_y=10, outline=ACTION, outline_width=2)
    draw_pill(draw, b2[2] + 12, 358, "큰 글씨 한지 화면", font(22, "bold"), bg=CARD, fg=ACTION, pad_x=20, pad_y=10, outline=LINE, outline_width=2)

    # AI 그림 고지 (명확하게)
    draw_left_text(draw, 58, 434, "앱 속 옛날 사진은 AI가 만든 그림·실제 장소가 아니에요", font(19, "medium"), INK_SUB)

    # 오른쪽 감성 카드 1: 옛날 감나무 사진 폴라로이드
    photo_card = (600, 34, 968, 322)
    draw_shadow_rect(canvas, photo_card, radius=24, fill=CARD, outline=LINE, outline_width=2, shadow_offset=(0, 12), shadow_blur=20)
    paste_rounded_photo(canvas, SAMPLE_IMG_DIR / "fs_e16997.jpg", (616, 50, 952, 258), radius=16)
    draw = ImageDraw.Draw(canvas)
    draw_left_text(draw, 622, 272, "가을 마당 감나무", font(24, "bold"), INK)
    draw_pill(draw, 842, 268, "오늘 사진", font(18, "bold"), bg=ACTION_SOFT, fg=ACTION, pad_x=14, pad_y=6)

    # 오른쪽 감성 카드 2: 노란 팻말 + 가족 편지 카드
    reply_card = (566, 332, 968, 468)
    draw_shadow_rect(canvas, reply_card, radius=22, fill=CARD, outline=ACTION, outline_width=3, shadow_offset=(0, 10), shadow_blur=18)
    draw = ImageDraw.Draw(canvas)
    draw_pill(draw, 588, 352, "엄마가 고르신 답", font(19, "bold"), bg=HIGHLIGHT, fg=INK, pad_x=16, pad_y=7)
    draw_left_text(draw, 756, 352, "가을", font(34, "extrabold"), ACTION)
    draw_left_text(draw, 588, 408, "\"엄마, 옛날 감나무 이야기 들려주세요\"", font(22, "semibold"), INK_SUB)

    out_path = OUT_DIR / "feature-graphic-1024x500.png"
    canvas.convert("RGB").save(out_path, format="PNG", optimize=True)


# ==============================================================================
# 2. Phone-01: 따뜻한 한지 '오늘의 가족 편지' 홈 + 72dp CTA
# ==============================================================================
def render_phone_01() -> None:
    canvas, vp = create_phone_showcase(
        badge_text="부모님 첫 화면 · 큰 글씨 한지 홈",
        headline_line1="매일 아침 도착하는",
        headline_line2="따뜻한 오늘의 가족 편지",
        sub_text="한지 화면 · 큰 글씨 · 누르면 소리 내어 읽어 드려요",
        seed=201,
    )
    x0, y0, x1, y1 = vp
    draw = ImageDraw.Draw(canvas)

    # 앱 상단 헤더
    draw_sun_seal(draw, x0 + 26, y0 + 26, 20)
    draw_left_text(draw, x0 + 64, y0 + 8, "가화만사성", font(34, "extrabold"), INK)
    draw_pill(draw, x1 - 122, y0 + 4, "설정", font(26, "bold"), bg=CARD, fg=ACTION, pad_x=28, pad_y=10, outline=LINE, outline_width=2)

    # 오늘의 가족 편지 카드
    letter_box = (x0, y0 + 84, x1, y0 + 574)
    draw_shadow_rect(canvas, letter_box, radius=26, fill=CARD, outline=LINE, outline_width=3)
    draw = ImageDraw.Draw(canvas)

    # 카드 상단 칩 + 제목
    draw_pill(draw, x0 + 32, y0 + 118, "오늘", font(24, "bold"), bg=HIGHLIGHT, fg=INK, pad_x=22, pad_y=8)
    draw_left_text(draw, x0 + 144, y0 + 122, "오늘의 가족 편지", font(32, "extrabold"), INK)

    # 편지 본문
    draw_line_y = y0 + 186
    draw.line([(x0 + 32, draw_line_y), (x1 - 32, draw_line_y)], fill=hex_rgb(LINE_SOFT) + (255,), width=2)
    draw_wrapped(
        draw,
        x0 + 34,
        y0 + 214,
        "엄마, 오늘도 날이 많이 맑네요.\n따뜻한 차 한 잔 드시고\n편안한 하루 보내세요.",
        font(38, "bold"),
        INK,
        max_width=(x1 - x0 - 68),
        line_gap=18,
    )
    draw_left_text(draw, x0 + 34, y0 + 412, "보낸 이 · 큰딸", font(26, "semibold"), INK_SUB)

    # 크게 듣기 버튼 (카드 내)
    listen_box = (x0 + 32, y0 + 468, x0 + 332, y0 + 544)
    draw_button(canvas, listen_box, "      크게 듣기", font(30, "bold"), bg=ACTION_SOFT, fg=ACTION, radius=18, outline=ACTION, outline_width=2, shadow=False)
    draw = ImageDraw.Draw(canvas)
    draw_speaker_icon(draw, x0 + 84, y0 + 506, 36, ACTION)

    # 이번 주 코스 요약 카드
    course_box = (x0, y0 + 606, x1, y0 + 992)
    draw_shadow_rect(canvas, course_box, radius=24, fill=CARD, outline=LINE, outline_width=2)
    draw = ImageDraw.Draw(canvas)
    draw_left_text(draw, x0 + 32, y0 + 638, "오늘 코스 · 하나씩 차례로 해요", font(30, "extrabold"), INK)

    steps = [
        ("1", "사진 보기", "지금 할 차례", True),
        ("2", "떠올려 보기", "다음 차례", False),
        ("3", "둘 중 고르기", "다음 차례", False),
        ("4", "낱말 쓰기", "다음 차례", False),
    ]
    sy = y0 + 704
    for num, title, status, active in steps:
        row_bg = HIGHLIGHT_SOFT if active else PAPER
        row_out = ACTION if active else LINE_SOFT
        draw.rounded_rectangle((x0 + 28, sy, x1 - 28, sy + 60), radius=14, fill=hex_rgb(row_bg) + (255,), outline=hex_rgb(row_out) + (255,), width=2)
        draw.ellipse((x0 + 44, sy + 12, x0 + 80, sy + 48), fill=hex_rgb(ACTION if active else LINE) + (255,))
        draw_centered_text(draw, x0 + 62, sy + 16, num, font(24, "bold"), WHITE if active else INK)
        draw_left_text(draw, x0 + 98, sy + 15, title, font(28, "bold"), INK)
        st_col = ACTION if active else INK_SUB
        sw, _ = text_size(draw, status, font(23, "semibold"))
        draw_left_text(draw, x1 - 48 - sw, sy + 18, status, font(23, "semibold"), st_col)
        sy += 70

    # 하단 고정 72dp 주 CTA 버튼
    cta_box = (x0, y1 - 196, x1, y1 - 76)
    draw_button(canvas, cta_box, "오늘 3분 놀이 시작하기", font(38, "extrabold"), bg=ACTION, fg=WHITE, radius=22)

    # 하단 보조 링크
    draw = ImageDraw.Draw(canvas)
    draw_centered_text(draw, (x0 + x1) // 2, y1 - 46, "지난 날 보기   ·   가족에게 답 보여 주기 켜짐", font(24, "semibold"), INK_SUB)

    out_path = OUT_DIR / "phone-01-family-letter-home.png"
    canvas.convert("RGB").save(out_path, format="PNG", optimize=True)


# ==============================================================================
# 3. Phone-02: 큰 글씨·7:1+ 고대비·한 화면 한 행동 3분 놀이
# ==============================================================================
def render_phone_02() -> None:
    canvas, vp = create_phone_showcase(
        badge_text="7:1+ 고대비 · 한 화면 한 행동",
        headline_line1="큰 글씨로 천천히 즐기는",
        headline_line2="정답 없는 오늘 3분 놀이",
        sub_text="글자를 200% 키워도 겹침 없이 편안하게 읽혀요",
        seed=202,
    )
    x0, y0, x1, y1 = vp
    draw = ImageDraw.Draw(canvas)

    # 단계 헤더
    draw_pill(draw, x0, y0 + 4, "4단계 중 3단계", font(24, "bold"), bg=HIGHLIGHT_SOFT, fg=INK, pad_x=22, pad_y=8, outline=ACTION, outline_width=2)
    draw_left_text(draw, x0 + 206, y0 + 10, "둘 중 고르기", font(32, "extrabold"), INK)

    # 진행 도트 바
    bar_y = y0 + 68
    seg_w = (x1 - x0 - 36) // 4
    for i in range(4):
        sx = x0 + i * (seg_w + 12)
        col = DONE if i < 2 else (ACTION if i == 2 else LINE)
        draw.rounded_rectangle((sx, bar_y, sx + seg_w, bar_y + 12), radius=6, fill=hex_rgb(col) + (255,))

    # 옛날 사진 카드 + 필수 AI 고지
    photo_wrap = (x0, y0 + 104, x1, y0 + 544)
    draw_shadow_rect(canvas, photo_wrap, radius=24, fill=CARD, outline=LINE, outline_width=2)
    paste_rounded_photo(canvas, SAMPLE_IMG_DIR / "fs_8870e6.jpg", (x0 + 20, y0 + 124, x1 - 20, y0 + 464), radius=18)
    draw = ImageDraw.Draw(canvas)
    draw_left_text(draw, x0 + 28, y0 + 480, "마을 입구 느티나무", font(28, "bold"), INK)
    # 필수 AI 고지 정확히 표기
    ai_note = "AI가 만든 그림·실제 장소가 아니에요"
    nw, _ = text_size(draw, ai_note, font(21, "semibold"))
    draw_left_text(draw, x1 - 28 - nw, y0 + 485, ai_note, font(21, "semibold"), INK_SUB)

    # 질문 제목 + 안내
    draw_left_text(draw, x0 + 6, y0 + 574, "어느 계절이 더 좋으세요?", font(40, "extrabold"), INK)
    draw_left_text(draw, x0 + 6, y0 + 632, "정답은 없어요. 하나를 눌러 주세요.", font(28, "medium"), INK_SUB)

    # 큰 선택 카드 2개 (132dp 이상 고대비)
    # 선택 A (미선택)
    opt_a = (x0, y0 + 694, x1, y0 + 848)
    draw_shadow_rect(canvas, opt_a, radius=22, fill=CARD, outline=LINE, outline_width=3, shadow_offset=(0, 6), shadow_blur=10)
    draw = ImageDraw.Draw(canvas)
    draw.ellipse((x0 + 36, y0 + 748, x0 + 84, y0 + 796), outline=hex_rgb(ACTION) + (255,), width=4)
    draw_left_text(draw, x0 + 112, y0 + 746, "봄", font(46, "extrabold"), INK)
    draw_left_text(draw, x0 + 184, y0 + 760, "꽃피는 따뜻한 봄날", font(28, "medium"), INK_SUB)

    # 선택 B (선택됨 — 노란 팻말 강조)
    opt_b = (x0, y0 + 876, x1, y0 + 1030)
    draw_shadow_rect(canvas, opt_b, radius=22, fill=HIGHLIGHT_SOFT, outline=ACTION, outline_width=5, shadow_offset=(0, 8), shadow_blur=14)
    draw = ImageDraw.Draw(canvas)
    draw_check_circle(draw, x0 + 60, y0 + 953, 26, bg=DONE, fg=WHITE)
    draw_left_text(draw, x0 + 112, y0 + 928, "가을", font(46, "extrabold"), INK)
    draw_left_text(draw, x0 + 220, y0 + 942, "선선한 단풍 가을날", font(28, "bold"), ACTION)
    draw_pill(draw, x1 - 170, y0 + 928, "고르셨어요", font(23, "bold"), bg=HIGHLIGHT, fg=INK, pad_x=18, pad_y=9)

    # 하단 고정 버튼
    draw_button(canvas, (x0, y1 - 188, x1, y1 - 74), "정했어요", font(38, "extrabold"), bg=ACTION, fg=WHITE, radius=22)
    draw = ImageDraw.Draw(canvas)
    draw_centered_text(draw, (x0 + x1) // 2, y1 - 44, "오늘은 넘어갈게요", font(26, "semibold"), INK_SUB)

    out_path = OUT_DIR / "phone-02-big-screen-3min.png"
    canvas.convert("RGB").save(out_path, format="PNG", optimize=True)


# ==============================================================================
# 4. Phone-03: 1탭 15초 부모님 목소리 답장 (정적 88dp 버튼, 질문형 CTA 0)
# ==============================================================================
def render_phone_03() -> None:
    canvas, vp = create_phone_showcase(
        badge_text="한 번 눌러 15초 목소리 답장",
        headline_line1="타자 없이 한 번 눌러",
        headline_line2="부모님 목소리로 바로 답장",
        sub_text="누르고 말하면 끝 · 보내기 전에 내 목소리 먼저 들어 봐요",
        seed=203,
    )
    x0, y0, x1, y1 = vp
    draw = ImageDraw.Draw(canvas)

    # 상단 바
    draw_left_text(draw, x0, y0 + 8, "오늘의 가족 편지", font(32, "extrabold"), INK)
    draw_pill(draw, x1 - 122, y0 + 4, "닫기", font(26, "bold"), bg=CARD, fg=INK_SUB, pad_x=28, pad_y=10, outline=LINE, outline_width=2)

    # 시트 배경 카드
    sheet = (x0, y0 + 82, x1, y1 - 12)
    draw_shadow_rect(canvas, sheet, radius=30, fill=CARD, outline=LINE, outline_width=3)
    draw = ImageDraw.Draw(canvas)

    # 시트 핸들
    draw.rounded_rectangle(((x0 + x1) // 2 - 44, y0 + 104, (x0 + x1) // 2 + 44, y0 + 114), radius=5, fill=hex_rgb(LINE) + (255,))

    # 시트 제목 (선언형, 질문형 CTA 없음)
    draw_centered_text(draw, (x0 + x1) // 2, y0 + 146, "가족에게 목소리로 답장 보내요", font(38, "extrabold"), INK)
    draw_centered_text(draw, (x0 + x1) // 2, y0 + 206, "최대 15초까지 따뜻하게 담겨요", font(28, "medium"), INK_SUB)

    # 정적 88dp 대형 원형 녹음 버튼 영역 (흔들림·깜빡임 없는 안정적 링)
    cx = (x0 + x1) // 2
    cy = y0 + 440
    # 외곽 안정 테두리
    draw.ellipse((cx - 156, cy - 156, cx + 156, cy + 156), fill=hex_rgb(ACTION_SOFT) + (255,), outline=hex_rgb(LINE) + (255,), width=4)
    # 88dp급 핵심 정적 원형 버튼 (직경 236px)
    draw.ellipse((cx - 118, cy - 118, cx + 118, cy + 118), fill=hex_rgb(ACTION) + (255,))
    draw_mic_icon(draw, cx, cy - 18, 72, WHITE)
    draw_centered_text(draw, cx, cy + 38, "눌러서 말하기", font(28, "extrabold"), WHITE)

    # 정적 15초 진행 막대 안내 카드
    rec_card = (x0 + 32, y0 + 636, x1 - 32, y0 + 848)
    draw.rounded_rectangle(rec_card, radius=22, fill=hex_rgb(PAPER) + (255,), outline=hex_rgb(LINE) + (255,), width=2)
    draw_pill(draw, x0 + 58, y0 + 662, "미리 듣기 준비", font(22, "bold"), bg=DONE_SOFT, fg=DONE, pad_x=18, pad_y=7)
    dur_text = "00:08 / 00:15"
    dur_w, _ = text_size(draw, dur_text, font(25, "bold"))
    draw_left_text(draw, x1 - 58 - dur_w, y0 + 668, dur_text, font(25, "bold"), INK_SUB)

    # 정적 파형 막대 (장식)
    bar_heights = [20, 38, 56, 44, 68, 52, 34, 62, 74, 48, 36, 58, 42, 28, 18, 18, 18, 18]
    bx = x0 + 64
    for i, bh in enumerate(bar_heights):
        col = ACTION if i < 14 else LINE
        draw.rounded_rectangle((bx, y0 + 762 - bh // 2, bx + 16, y0 + 762 + bh // 2), radius=8, fill=hex_rgb(col) + (255,))
        bx += 36

    draw_centered_text(draw, cx, y0 + 802, "잘 담겼는지 먼저 들어 보세요", font(24, "semibold"), INK_SUB)

    # 하단 선언형 버튼 2개 (질문형 CTA 0)
    draw_button(canvas, (x0 + 32, y0 + 886, x1 - 32, y0 + 986), "      내 목소리 듣기", font(34, "bold"), bg=CARD, fg=ACTION, radius=20, outline=ACTION, outline_width=3, shadow=False)
    draw = ImageDraw.Draw(canvas)
    draw_speaker_icon(draw, x0 + 236, y0 + 936, 38, ACTION)

    draw_button(canvas, (x0 + 32, y0 + 1012, x1 - 32, y0 + 1126), "가족에게 보내기", font(38, "extrabold"), bg=DONE, fg=WHITE, radius=22)

    draw = ImageDraw.Draw(canvas)
    draw_centered_text(draw, cx, y0 + 1158, "다시 말하기   ·   다음에", font(26, "semibold"), INK_SUB)

    out_path = OUT_DIR / "phone-03-voice-reply-15s.png"
    canvas.convert("RGB").save(out_path, format="PNG", optimize=True)


# ==============================================================================
# 5. Phone-04: 자녀 '우리 집 앨범' 홈 + 부모님 오늘 고르신 답 & 이야기 꺼내기
# ==============================================================================
def render_phone_04() -> None:
    canvas, vp = create_phone_showcase(
        badge_text="자녀 화면 · 우리 집 앨범",
        headline_line1="부모님이 고르신 답으로",
        headline_line2="자연스럽게 이야기를 꺼내요",
        sub_text="노란 팻말 한 줄이면 오늘 전화할 이야기가 생겨요",
        seed=204,
    )
    x0, y0, x1, y1 = vp
    draw = ImageDraw.Draw(canvas)

    # 자녀 앱 헤더
    draw_left_text(draw, x0, y0 + 10, "우리 집 앨범", font(38, "extrabold"), INK)
    draw_pill(draw, x1 - 122, y0 + 6, "설정", font(25, "bold"), bg=CARD, fg=ACTION, pad_x=28, pad_y=10, outline=LINE, outline_width=2)

    # 메인 답 카드
    card1 = (x0, y0 + 84, x1, y0 + 664)
    draw_shadow_rect(canvas, card1, radius=26, fill=CARD, outline=LINE, outline_width=3)
    draw = ImageDraw.Draw(canvas)

    draw_left_text(draw, x0 + 34, y0 + 118, "엄마의 최근 답", font(30, "extrabold"), INK)
    date_label = "오늘 · 12월 25일"
    dl_w, _ = text_size(draw, date_label, font(21, "bold"))
    draw_pill(draw, x1 - 34 - dl_w - 32, y0 + 114, date_label, font(21, "bold"), bg=PAPER_WARM, fg=INK_SUB, pad_x=16, pad_y=7)

    # 질문 줄
    draw_left_text(draw, x0 + 34, y0 + 178, "봄과 가을 중 고르신 쪽", font(26, "semibold"), INK_SUB)

    # 노란 팻말 강조 박스
    placard = (x0 + 34, y0 + 226, x1 - 34, y0 + 356)
    draw.rounded_rectangle(placard, radius=18, fill=hex_rgb(HIGHLIGHT) + (255,), outline=hex_rgb(ACTION) + (255,), width=3)
    draw_centered_text(draw, (x0 + x1) // 2, y0 + 256, "가을", font(60, "heavy"), INK)

    # 이야기 꺼내기 박스
    talk_box = (x0 + 34, y0 + 384, x1 - 34, y0 + 516)
    draw.rounded_rectangle(talk_box, radius=18, fill=hex_rgb(PAPER) + (255,), outline=hex_rgb(LINE) + (255,), width=2)
    draw_pill(draw, x0 + 54, y0 + 404, "이야기 꺼내기", font(22, "bold"), bg=ACTION_SOFT, fg=ACTION, pad_x=16, pad_y=6)
    draw_wrapped(
        draw,
        x0 + 54,
        y0 + 450,
        "\"가을에 자주 가시던 곳이 있었는지 여쭤봐요\"",
        font(26, "bold"),
        INK,
        max_width=(x1 - x0 - 108),
    )

    # 응원 보내기 버튼
    draw_button(canvas, (x0 + 34, y0 + 544, x1 - 34, y0 + 634), "응원 보내기", font(32, "extrabold"), bg=ACTION, fg=WHITE, radius=18)

    # 최근 한 달 고르신 것 + 부모님 목소리 답장 미니 카드
    voice_card = (x0, y0 + 694, x1, y0 + 868)
    draw_shadow_rect(canvas, voice_card, radius=24, fill=DONE_SOFT, outline=DONE, outline_width=2)
    draw = ImageDraw.Draw(canvas)
    draw_left_text(draw, x0 + 32, y0 + 724, "엄마의 목소리 답장", font(28, "extrabold"), DONE)
    draw_left_text(draw, x0 + 32, y0 + 766, "오늘 도착한 12초 목소리", font(23, "medium"), INK_SUB)
    draw_button(canvas, (x1 - 246, y0 + 736, x1 - 28, y0 + 826), "     목소리 듣기", font(25, "bold"), bg=DONE, fg=WHITE, radius=16, shadow=False)
    draw = ImageDraw.Draw(canvas)
    draw_speaker_icon(draw, x1 - 210, y0 + 781, 30, WHITE)

    # 최근 한 달 모음
    hist_card = (x0, y0 + 898, x1, y0 + 1126)
    draw_shadow_rect(canvas, hist_card, radius=24, fill=CARD, outline=LINE, outline_width=2)
    draw = ImageDraw.Draw(canvas)
    draw_left_text(draw, x0 + 32, y0 + 924, "최근 한 달 고르신 것", font(28, "extrabold"), INK)
    rows = [
        ("12월 24일", "산과 바다 중", "바다"),
        ("12월 22일", "시장 구경과 공원 산책 중", "시장 구경"),
    ]
    ry = y0 + 980
    for d_str, q_str, ans in rows:
        draw.rounded_rectangle((x0 + 28, ry, x1 - 28, ry + 58), radius=12, fill=hex_rgb(PAPER) + (255,))
        draw_left_text(draw, x0 + 44, ry + 16, f"{d_str} · {q_str}", font(23, "medium"), INK_SUB)
        aw, _ = text_size(draw, ans, font(22, "bold"))
        draw_pill(draw, x1 - 44 - aw - 32, ry + 10, ans, font(22, "bold"), bg=HIGHLIGHT, fg=INK, pad_x=16, pad_y=6)
        ry += 68

    # 하단 탭 바
    tab_y = y1 - 102
    draw.line([(x0 - 32, tab_y), (x1 + 32, tab_y)], fill=hex_rgb(LINE) + (255,), width=2)
    draw_centered_text(draw, x0 + (x1 - x0) // 4, tab_y + 28, "앨범", font(30, "extrabold"), ACTION)
    draw.rounded_rectangle((x0 + (x1 - x0) // 4 - 38, tab_y + 72, x0 + (x1 - x0) // 4 + 38, tab_y + 80), radius=4, fill=hex_rgb(ACTION) + (255,))
    draw_centered_text(draw, x0 + (x1 - x0) * 3 // 4, tab_y + 28, "지난 날", font(30, "semibold"), INK_SUB)

    out_path = OUT_DIR / "phone-04-child-album-home.png"
    canvas.convert("RGB").save(out_path, format="PNG", optimize=True)


# ==============================================================================
# 6. Phone-05: 9:16 주간 우리 집 앨범 가족방 공유 카드 (점수·횟수·본명 0)
# ==============================================================================
def render_phone_05() -> None:
    canvas, vp = create_phone_showcase(
        badge_text="가족 단톡방 공유 · 점수·본명 0",
        headline_line1="한 주의 따뜻한 이야기를",
        headline_line2="우리 집 앨범 카드로 나눠요",
        sub_text="점수·횟수·본명 없이 가족방에 편안하게 전하는 한 장",
        seed=205,
    )
    x0, y0, x1, y1 = vp
    draw = ImageDraw.Draw(canvas)

    # 시트 상단 제목
    draw_left_text(draw, x0, y0 + 10, "이번 주 우리 집 앨범", font(34, "extrabold"), INK)
    draw_pill(draw, x1 - 122, y0 + 6, "닫기", font(25, "bold"), bg=CARD, fg=INK_SUB, pad_x=28, pad_y=10, outline=LINE, outline_width=2)
    draw_left_text(draw, x0, y0 + 62, "가족 단톡방에 따뜻하게 나눌 수 있어요", font(25, "medium"), INK_SUB)

    # 9:16 비율 주간 앨범 공유 카드 프레임
    card_w = 576
    card_h = 924
    cx = (x0 + x1) // 2
    ac_x0 = cx - card_w // 2
    ac_y0 = y0 + 114
    ac_x1 = ac_x0 + card_w
    ac_y1 = ac_y0 + card_h

    draw_shadow_rect(canvas, (ac_x0, ac_y0, ac_x1, ac_y1), radius=30, fill=CARD, outline=ACTION, outline_width=4, shadow_offset=(0, 14), shadow_blur=24)
    draw = ImageDraw.Draw(canvas)

    # 카드 상단 띠
    draw.rounded_rectangle((ac_x0 + 4, ac_y0 + 4, ac_x1 - 4, ac_y0 + 100), radius=26, fill=hex_rgb(PAPER_WARM) + (255,))
    draw.rectangle((ac_x0 + 4, ac_y0 + 70, ac_x1 - 4, ac_y0 + 102), fill=hex_rgb(PAPER_WARM) + (255,))
    draw_sun_seal(draw, ac_x0 + 54, ac_y0 + 52, 18)
    draw_left_text(draw, ac_x0 + 90, ac_y0 + 36, "가화만사성 · 우리 집 앨범", font(26, "extrabold"), ACTION)

    # 카드 타이틀 (점수·횟수·본명 0)
    draw_centered_text(draw, cx, ac_y0 + 132, "이번 주 우리 집 이야기", font(36, "extrabold"), INK)
    draw_centered_text(draw, cx, ac_y0 + 184, "이번 주도 가족과 따뜻한 이야기를 나눴어요", font(23, "semibold"), INK_SUB)

    # 사진 썸네일 1장 + AI 고지
    paste_rounded_photo(canvas, SAMPLE_IMG_DIR / "fs_1283f4.jpg", (ac_x0 + 34, ac_y0 + 232, ac_x1 - 34, ac_y0 + 462), radius=18)
    draw = ImageDraw.Draw(canvas)
    draw_centered_text(draw, cx, ac_y0 + 474, "AI가 만든 그림·실제 장소가 아니에요", font(18, "medium"), INK_SUB)

    # 이번 주 고르신 이야기 리스트 (점수·횟수 0)
    draw_left_text(draw, ac_x0 + 34, ac_y0 + 518, "이번 주 고르신 이야기", font(26, "extrabold"), ACTION)

    highlights = [
        ("봄과 가을 중", "가을"),
        ("산과 바다 중", "바다"),
        ("시장 구경과 공원 산책 중", "시장 구경"),
    ]
    hy = ac_y0 + 564
    for q_label, choice_val in highlights:
        draw.rounded_rectangle((ac_x0 + 34, hy, ac_x1 - 34, hy + 72), radius=14, fill=hex_rgb(PAPER) + (255,), outline=hex_rgb(LINE_SOFT) + (255,), width=2)
        draw_left_text(draw, ac_x0 + 54, hy + 22, q_label, font(24, "semibold"), INK)
        pw, _ = text_size(draw, choice_val, font(23, "extrabold"))
        draw_pill(draw, ac_x1 - 54 - pw - 36, hy + 14, choice_val, font(23, "extrabold"), bg=HIGHLIGHT, fg=INK, pad_x=18, pad_y=8)
        hy += 84

    # 하단 시그니처 (개인정보·본명 0)
    draw.line([(ac_x0 + 34, ac_y1 - 86), (ac_x1 - 34, ac_y1 - 86)], fill=hex_rgb(LINE_SOFT) + (255,), width=2)
    draw_centered_text(draw, cx, ac_y1 - 62, "점수 없이, 마음을 잇는 우리 집 앨범", font(22, "semibold"), INK_SUB)

    # 공유 CTA 버튼
    draw_button(canvas, (x0, y1 - 156, x1, y1 - 44), "가족에게 카드 나누기", font(36, "extrabold"), bg=ACTION, fg=WHITE, radius=22)

    out_path = OUT_DIR / "phone-05-weekly-album-share.png"
    canvas.convert("RGB").save(out_path, format="PNG", optimize=True)


# ==============================================================================
# 7. Phone-06: 카톡 3초 편지 초대 연결 + 광고 0·무료·동의 철회 즉시 중단
# ==============================================================================
def render_phone_06() -> None:
    canvas, vp = create_phone_showcase(
        badge_text="부모님 가입 0 · 안전 설계",
        headline_line1="카톡 초대 한 번으로 연결,",
        headline_line2="광고 0 · 무료 · 동의 존중",
        sub_text="부모님이 원하실 때만 나누고, 언제든 바로 멈출 수 있어요",
        seed=206,
        badge_bg=DONE_SOFT,
        badge_fg=DONE,
    )
    x0, y0, x1, y1 = vp
    draw = ImageDraw.Draw(canvas)

    # 섹션 1: 카톡 편지 초대 & 6자리 번호 카드
    invite_card = (x0, y0 + 18, x1, y0 + 492)
    draw_shadow_rect(canvas, invite_card, radius=26, fill=CARD, outline=LINE, outline_width=3)
    draw = ImageDraw.Draw(canvas)

    draw_pill(draw, x0 + 32, y0 + 48, "카톡 3초 초대", font(23, "bold"), bg=KAKAO_YELLOW, fg=INK, pad_x=20, pad_y=8)
    draw_left_text(draw, x0 + 210, y0 + 54, "부모님 회원가입 없음", font(28, "extrabold"), INK)

    draw_left_text(draw, x0 + 34, y0 + 116, "자녀가 만든 6자리 번호를 보내요", font(27, "bold"), INK_SUB)

    # 6자리 연결 번호 칸
    digits = ["3", "8", "4", "1", "9", "2"]
    box_w = 104
    gap = 14
    total_w = box_w * 6 + gap * 5
    dx = (x0 + x1 - total_w) // 2
    for d in digits:
        draw.rounded_rectangle((dx, y0 + 168, dx + box_w, y0 + 278), radius=14, fill=hex_rgb(PAPER) + (255,), outline=hex_rgb(ACTION) + (255,), width=3)
        draw_centered_text(draw, dx + box_w // 2, y0 + 194, d, font(52, "heavy"), INK)
        dx += box_w + gap

    # 카톡 초대 미리보기 문구
    draw.rounded_rectangle((x0 + 32, y0 + 306, x1 - 32, y0 + 382), radius=14, fill=hex_rgb(HIGHLIGHT_SOFT) + (255,), outline=hex_rgb(LINE) + (255,), width=2)
    draw_envelope_icon(draw, x0 + 70, y0 + 344, 34, 24, ACTION)
    draw_left_text(draw, x0 + 104, y0 + 328, "\"엄마, 우리 집 옛날 사진 같이 봐요\"", font(25, "bold"), INK)

    draw_button(canvas, (x0 + 32, y0 + 402, x1 - 32, y0 + 470), "카카오톡으로 초대 보내기", font(28, "extrabold"), bg=KAKAO_YELLOW, fg=INK, radius=16, shadow=False)

    # 섹션 2: 4가지 신뢰·프라이버시 약속 카드
    trust_card = (x0, y0 + 524, x1, y1 - 36)
    draw_shadow_rect(canvas, trust_card, radius=26, fill=CARD, outline=DONE, outline_width=3)
    draw = ImageDraw.Draw(canvas)

    draw_shield_check(draw, x0 + 62, y0 + 576, 52, bg=DONE, fg=WHITE)
    draw_left_text(draw, x0 + 106, y0 + 556, "가족이 편안하게 쓰는 약속", font(32, "extrabold"), DONE)

    promises = [
        ("광고 0 · 무료", "배너·전면 광고와 결제 유도가 없어요"),
        ("부모님 동의가 먼저", "'안 보여 줄게요'를 눌러도 앱은 그대로 써요"),
        ("동의 철회 즉시 중단", "설정에서 그만 보여 주기·모두 지우기 바로 적용"),
        ("31일 자동 만료", "고르신 답은 한 달 뒤 자동으로 깨끗이 지워져요"),
    ]
    py = y0 + 634
    for title, desc in promises:
        draw.rounded_rectangle((x0 + 30, py, x1 - 30, py + 124), radius=16, fill=hex_rgb(PAPER) + (255,), outline=hex_rgb(LINE_SOFT) + (255,), width=2)
        draw_check_circle(draw, x0 + 68, py + 62, 22, bg=DONE, fg=WHITE)
        draw_left_text(draw, x0 + 108, py + 24, title, font(30, "extrabold"), INK)
        draw_left_text(draw, x0 + 108, py + 70, desc, font(23, "medium"), INK_SUB)
        py += 142

    out_path = OUT_DIR / "phone-06-easy-connect-privacy.png"
    canvas.convert("RGB").save(out_path, format="PNG", optimize=True)


def main() -> None:
    if not Path(FONT_TTC).exists():
        raise FileNotFoundError(f"한국어 폰트 파일이 없습니다: {FONT_TTC}")
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    render_feature_graphic()
    render_phone_01()
    render_phone_02()
    render_phone_03()
    render_phone_04()
    render_phone_05()
    render_phone_06()

    expected = [
        ("feature-graphic-1024x500.png", (1024, 500)),
        ("phone-01-family-letter-home.png", (1080, 1920)),
        ("phone-02-big-screen-3min.png", (1080, 1920)),
        ("phone-03-voice-reply-15s.png", (1080, 1920)),
        ("phone-04-child-album-home.png", (1080, 1920)),
        ("phone-05-weekly-album-share.png", (1080, 1920)),
        ("phone-06-easy-connect-privacy.png", (1080, 1920)),
    ]
    for name, dims in expected:
        p = OUT_DIR / name
        with Image.open(p) as im:
            if im.size != dims:
                raise RuntimeError(f"{name}: expected {dims}, got {im.size}")
            print(f"OK {name} ({im.size[0]}x{im.size[1]}, {p.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
