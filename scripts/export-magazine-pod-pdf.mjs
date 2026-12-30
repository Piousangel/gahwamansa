#!/usr/bin/env node
/**
 * 가화만사성 Stage C Round 2 POD 인쇄용 16쪽 A5 (148×210mm + 3mm 재단선 = 154×216mm) PDF 익스포터.
 * Red-Team H-1 / M-1 / M-2 / L-1 전수 반영:
 *  - [H-1] 기본 인쇄 제출용 PDF에는 4모서리 crop marks만 출력(점선 안전선·재단 실선 박스 완전 제거 → 텍스트 관통 0px).
 *          교정용 가이드가 필요할 때만 --proof-guides 플래그 사용(이 경우 .safe-area 내부 padding 2.5mm 확보).
 *  - [M-1] page.slots 1슬롯(대형) + 2슬롯(13~24장 사진 입력 시 상하 2분할) 모두 완전 지원.
 *  - [M-2] pypdf 후처리로 표준 PDF TrimBox(8.50, 8.50, 428.03, 603.78 = 148×210mm) 및 BleedBox 설정,
 *          p.16 뒤표지 인쇄소 기술 문구 제거 및 어르신용 담백한 판권 순화.
 *  - [L-1] p.2 차례 · p.15 본문 "1주차" 표기 통일.
 *
 * 사용법:
 *   node scripts/export-magazine-pod-pdf.mjs \
 *     --out-pdf /Users/hyunseok/.orca/bots/bot-6/reports/stage-c-1229/gahwa/gahwa-monthly-16p-a5-bleed.pdf \
 *     [--proof-guides] [--harness-dir /tmp/gahwa-stageb-harness]
 */
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const opts = {
    outPdf: '/Users/hyunseok/.orca/bots/bot-6/reports/stage-c-1229/gahwa/gahwa-monthly-16p-a5-bleed.pdf',
    harnessDir: '/tmp/gahwa-stageb-harness',
    proofGuides: false,
    engine: 'chromium',
    photosCount: 12,
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
      '/Users/hyunseok/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--out-pdf' && argv[i + 1]) {
      opts.outPdf = path.resolve(argv[++i]);
    } else if (a === '--harness-dir' && argv[i + 1]) {
      opts.harnessDir = path.resolve(argv[++i]);
    } else if (a === '--proof-guides') {
      opts.proofGuides = true;
    } else if (a === '--engine' && argv[i + 1]) {
      opts.engine = argv[++i];
    } else if (a === '--photos-count' && argv[i + 1]) {
      opts.photosCount = Number(argv[++i]) || 12;
    } else if (a === '--executable-path' && argv[i + 1]) {
      opts.executablePath = argv[++i];
    }
  }
  return opts;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderQrSvg(qr, sizeMm) {
  const qz = Math.max(4, qr.quietZone);
  const total = qr.size + qz * 2;
  const rects = [];
  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (qr.modules[r][c]) {
        rects.push(`<rect x="${c + qz}" y="${r + qz}" width="1" height="1" fill="#000000" />`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizeMm}mm" height="${sizeMm}mm" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" style="display:block;width:${sizeMm}mm;height:${sizeMm}mm;background:#FFFFFF;">
    <rect x="0" y="0" width="${total}" height="${total}" fill="#FFFFFF" />
    ${rects.join('')}
  </svg>`;
}

/**
 * 154 × 216 mm 판형 4모서리 재단선(crop marks) 전용 SVG.
 * - 기본 인쇄 제출용 PDF(proofGuides=false)에는 3mm bleed 밖 4모서리 crop marks만 출력한다(trim 실선·안전 점선 0건).
 * - --proof-guides 교정본에서만 비인쇄 참조용 가이드 박스를 추가하며, 이 경우 본문은 안쪽 2.5mm 패딩을 갖는다.
 */
function renderCropMarksSvg(proofGuides, pageNumber = 1) {
  const safeX = pageNumber % 2 === 1 ? 19 : 15;
  const guides = proofGuides
    ? `
    <rect x="3" y="3" width="148" height="210" fill="none" stroke="rgba(43,30,20,0.16)" stroke-width="0.12" />
    <rect x="${safeX}" y="15.5" width="120" height="185" fill="none" stroke="rgba(124,71,22,0.24)" stroke-width="0.12" stroke-dasharray="1.2 1.2" />`
    : '';
  return `<svg class="crop-marks" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 154 216" width="154mm" height="216mm" aria-hidden="true">
    <g stroke="#111111" stroke-width="0.14" fill="none">
      <!-- Top-Left (3, 3) -->
      <line x1="0.4" y1="3" x2="2.6" y2="3" />
      <line x1="3" y1="0.4" x2="3" y2="2.6" />
      <!-- Top-Right (151, 3) -->
      <line x1="151.4" y1="3" x2="153.6" y2="3" />
      <line x1="151" y1="0.4" x2="151" y2="2.6" />
      <!-- Bottom-Left (3, 213) -->
      <line x1="0.4" y1="213" x2="2.6" y2="213" />
      <line x1="3" y1="213.4" x2="3" y2="215.6" />
      <!-- Bottom-Right (151, 213) -->
      <line x1="151.4" y1="213" x2="153.6" y2="213" />
      <line x1="151" y1="213.4" x2="151" y2="215.6" />
    </g>${guides}
  </svg>`;
}

function resolvePhotoDataUri(photoRef, photoCache) {
  let filePath = null;
  if (typeof photoRef === 'string') {
    filePath = photoRef;
  } else if (photoRef && typeof photoRef === 'object') {
    filePath = photoRef.uri || photoRef.default || null;
  }
  if (!filePath || !fs.existsSync(filePath)) {
    filePath = path.join(ROOT, 'app/src/assets/stage-a/ginkgo-park.jpg');
  }
  if (photoCache.has(filePath)) {
    return photoCache.get(filePath);
  }
  const b64 = fs.readFileSync(filePath).toString('base64');
  const uri = `data:image/jpeg;base64,${b64}`;
  photoCache.set(filePath, uri);
  return uri;
}

function renderPhotoSlotDual(slot, photoCache) {
  const photoUri = resolvePhotoDataUri(slot.photo, photoCache);
  const qrHtml = slot.qr
    ? `<div class="dual-qr-frame">${renderQrSvg(slot.qr, 30)}</div>`
    : '';
  return `
    <div class="dual-slot">
      <div class="dual-photo-box">
        <img src="${photoUri}" alt="${escapeHtml(slot.photoAlt)}" />
      </div>
      <div class="dual-meta">
        <div class="dual-text-col">
          <div class="dual-sender-row">
            <span class="dual-sender">${escapeHtml(slot.senderLine)}</span>
            <span class="dual-date">${escapeHtml(slot.dateLabel)}</span>
          </div>
          <p class="dual-caption">${escapeHtml(slot.caption)}</p>
          ${slot.voiceUrl ? `<div class="dual-qr-hint">목소리 ${escapeHtml(slot.voiceDurationLabel || '0:15')} · 카메라로 비춰 듣기</div>` : ''}
        </div>
        ${qrHtml}
      </div>
    </div>
  `;
}

function renderPageBody(page, photoCache) {
  if (page.kind === 'cover') {
    const heroUri = resolvePhotoDataUri(page.heroPhoto, photoCache);
    return `
      <div class="cover-wrap">
        <div class="cover-top">
          <div class="kicker">${escapeHtml(page.issueLabel)} · 가족 아카이브 소식지</div>
          <h1 class="cover-title">${escapeHtml(page.title)}</h1>
          <p class="cover-sub">${escapeHtml(page.subtitle)}</p>
        </div>
        <div class="cover-photo-box">
          <img src="${heroUri}" alt="${escapeHtml(page.heroPhotoAlt)}" />
        </div>
        <div class="cover-footer">
          <div class="cover-rule"></div>
          <div class="cover-meta-row">
            <span>${escapeHtml(page.familyName)}</span>
            <span>${escapeHtml(page.paperSpecLabel)}</span>
          </div>
        </div>
      </div>
    `;
  }

  if (page.kind === 'toc') {
    const sectionsHtml = page.sections
      .map(
        s => `
        <div class="toc-row">
          <span class="toc-label">${escapeHtml(s.label)}</span>
          <span class="toc-dots"></span>
          <span class="toc-range">${escapeHtml(s.pageRange)}</span>
        </div>`,
      )
      .join('');
    const participantsHtml = page.participants
      .map(
        p => `
        <div class="participant-card">
          <div class="participant-name">${escapeHtml(p.roleLabel)} ${escapeHtml(p.name)}</div>
          <div class="participant-note">${escapeHtml(p.contributionNote || '함께 마음을 모았습니다')}</div>
        </div>`,
      )
      .join('');
    return `
      <div class="inner-page">
        <div class="page-head">
          <span class="head-kicker">${escapeHtml(page.issueLabel)}</span>
          <span class="head-num">2쪽</span>
        </div>
        <h2 class="section-heading">${escapeHtml(page.heading)}</h2>
        <div class="toc-list">${sectionsHtml}</div>
        <div class="sub-section-title">이번 호를 함께 만든 가족 (최대 8명 무료 참여)</div>
        <div class="participant-grid">${participantsHtml}</div>
      </div>
    `;
  }

  if (page.kind === 'photo_page') {
    if (page.slots.length === 0) {
      return `
        <div class="inner-page">
          <div class="page-head">
            <span class="head-kicker">${escapeHtml(page.sectionTitle)}</span>
            <span class="head-num">${page.pageNumber}쪽</span>
          </div>
          <p class="body-20">${escapeHtml(page.quietNote || '')}</p>
        </div>
      `;
    }

    // [M-1] 13~24장 사진 입력 시 2슬롯 상하 분할 레이아웃 지원
    if (page.slots.length >= 2) {
      const dualHtml = page.slots
        .slice(0, 2)
        .map(s => renderPhotoSlotDual(s, photoCache))
        .join('');
      return `
        <div class="inner-page photo-page-dual">
          <div class="page-head">
            <span class="head-kicker">${escapeHtml(page.sectionTitle)}</span>
            <span class="head-num">${page.pageNumber}쪽</span>
          </div>
          <div class="dual-stack">${dualHtml}</div>
        </div>
      `;
    }

    const slot = page.slots[0];
    const photoUri = resolvePhotoDataUri(slot.photo, photoCache);
    const qrHtml = slot.qr
      ? `
        <div class="qr-card">
          <div class="qr-frame">${renderQrSvg(slot.qr, 30)}</div>
          <div class="qr-copy">
            <div class="qr-badge">목소리 편지 ${escapeHtml(slot.voiceDurationLabel || '0:15')}</div>
            <div class="qr-guide">휴대폰 카메라로 비추면<br/>가족의 목소리가 바로 들립니다</div>
            <div class="qr-url">${escapeHtml(slot.voiceUrl || '')}</div>
          </div>
        </div>`
      : '';
    return `
      <div class="inner-page photo-page">
        <div class="page-head">
          <span class="head-kicker">${escapeHtml(page.sectionTitle)}</span>
          <span class="head-num">${page.pageNumber}쪽</span>
        </div>
        <div class="photo-frame">
          <img src="${photoUri}" alt="${escapeHtml(slot.photoAlt)}" />
        </div>
        <div class="sender-bar">
          <span class="sender-name">${escapeHtml(slot.senderLine)}</span>
          <span class="sender-date">${escapeHtml(slot.dateLabel)}</span>
        </div>
        <p class="body-20 photo-caption">${escapeHtml(slot.caption)}</p>
        ${qrHtml}
      </div>
    `;
  }

  if (page.kind === 'sunday_story') {
    const seasonHoliday = [page.seasonLabel, page.holidayTag].filter(Boolean).join(' · ');
    const chapterLine = seasonHoliday ? `${page.chapterTitle} · ${seasonHoliday}` : page.chapterTitle;
    return `
      <div class="inner-page sunday-page">
        <div class="page-head">
          <span class="head-kicker">이달의 일요일 인생 이야기 · ${page.week}주차</span>
          <span class="head-num">15쪽</span>
        </div>
        <div class="chapter-pill">${escapeHtml(chapterLine)}</div>
        <h2 class="sunday-question">${escapeHtml(page.question)}</h2>
        <div class="sunday-meta">${escapeHtml(page.recordedDate)} · 원본 목소리 ${escapeHtml(page.durationLabel)}</div>
        <div class="sunday-transcript-box">
          <p class="body-20 sunday-transcript">${escapeHtml(page.editedTranscript)}</p>
        </div>
        <div class="qr-card sunday-qr-card">
          <div class="qr-frame">${renderQrSvg(page.qr, 30)}</div>
          <div class="qr-copy">
            <div class="qr-badge">어머니 원본 목소리 영구 보관</div>
            <div class="qr-guide">카메라로 비추면 교정 원고와 함께<br/>어머니의 원래 목소리를 다시 듣습니다</div>
            <div class="qr-url">${escapeHtml(page.voiceUrl)}</div>
          </div>
        </div>
      </div>
    `;
  }

  // p.16 back_cover ([M-2] 어르신 책자 판권에 어울리는 담백한 문구, 인쇄소 기술 스펙 비노출)
  const promisesHtml = page.promises
    .map(
      (p, idx) => `
      <div class="promise-card">
        <div class="promise-num">약속 ${idx + 1} · ${escapeHtml(p.shortBadge)}</div>
        <div class="promise-title">${escapeHtml(p.title)}</div>
        <div class="promise-body">${escapeHtml(p.body)}</div>
      </div>`,
    )
    .join('');
  return `
    <div class="inner-page back-cover">
      <div class="page-head">
        <span class="head-kicker">${escapeHtml(page.familyName)} · ${escapeHtml(page.issueLabel)}</span>
        <span class="head-num">16쪽</span>
      </div>
      <h2 class="back-heading">가화만사성 3대 영구 가족 약속</h2>
      <div class="guarantee-banner">${escapeHtml(page.lifetimeGuaranteeLine)}</div>
      <div class="promise-list">${promisesHtml}</div>
      <div class="colophon-box">
        <div class="colophon-line">발행 ${escapeHtml(page.issueLabel)} · 가화만사성 가족 아카이브 · A5 무광 코튼지</div>
        <div class="colophon-sub">${escapeHtml(page.familyName)}의 소중한 사진과 목소리를 한 권에 오래도록 간직합니다</div>
      </div>
    </div>
  `;
}

export function buildMagazineHtml(bundle, options = {}) {
  const proofGuides = Boolean(options.proofGuides);
  const photoCache = new Map();
  const pagesHtml = bundle.document.pages
    .map(page => {
      const sideClass = page.pageNumber % 2 === 1 ? 'page-odd' : 'page-even';
      const safeClass = proofGuides
        ? `safe-area ${sideClass} proof-padded`
        : `safe-area ${sideClass}`;
      return `
      <section class="pod-page" data-page="${page.pageNumber}" data-kind="${page.kind}" data-side="${sideClass}">
        ${renderCropMarksSvg(proofGuides, page.pageNumber)}
        <div class="${safeClass}">
          ${renderPageBody(page, photoCache)}
        </div>
      </section>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(bundle.document.familyName)} ${escapeHtml(bundle.document.issueLabel)} POD 16쪽</title>
  <style>
    @page {
      size: 154mm 216mm;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #FAF7F2;
      color: #2B1E14;
      font-family: 'Nanum Myeongjo', 'AppleMyungjo', serif;
    }
    .pod-page {
      position: relative;
      width: 154mm;
      height: 216mm;
      background: #FAF7F2;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
    }
    .pod-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .crop-marks {
      position: absolute;
      inset: 0;
      width: 154mm;
      height: 216mm;
      pointer-events: none;
      z-index: 10;
    }
    .safe-area {
      position: absolute;
      top: 15.5mm;
      width: 120mm;
      height: 185mm;
      display: flex;
      flex-direction: column;
      z-index: 2;
    }
    /* 홀수 쪽(우면/Recto): 좌측 제본 안쪽 여백 16mm(3+16=19mm), 우측 바깥 여백 12mm */
    .safe-area.page-odd {
      left: 19mm;
    }
    /* 짝수 쪽(좌면/Verso): 좌측 바깥 여백 12mm(3+12=15mm), 우측 제본 안쪽 여백 16mm */
    .safe-area.page-even {
      left: 15mm;
    }
    .safe-area.proof-padded {
      padding: 2.5mm;
    }
    .kicker, .head-kicker, .head-num, .sender-date, .qr-badge, .qr-guide, .qr-url,
    .toc-range, .participant-note, .sub-section-title, .chapter-pill, .sunday-meta,
    .promise-num, .promise-body, .colophon-line, .colophon-sub, .cover-meta-row, .guarantee-banner,
    .dual-date, .dual-qr-hint {
      font-family: 'Apple SD Gothic Neo', 'Nanum Gothic', sans-serif;
    }
    .cover-wrap {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      height: 100%;
    }
    .kicker {
      font-size: 9.5pt;
      font-weight: 700;
      color: #1F4A32;
      letter-spacing: 0.04em;
      margin-bottom: 3mm;
    }
    .cover-title {
      margin: 0 0 3mm 0;
      font-size: 22pt;
      line-height: 1.28;
      font-weight: 800;
      color: #2B1E14;
      letter-spacing: -0.02em;
      word-break: keep-all;
    }
    .cover-sub {
      margin: 0;
      font-size: 13pt;
      line-height: 1.5;
      color: #483728;
      word-break: keep-all;
    }
    .cover-photo-box {
      width: 100%;
      height: 108mm;
      border-radius: 3mm;
      overflow: hidden;
      border: 0.35mm solid #E5DDD0;
      background: #EFE9DF;
      margin: 4mm 0;
    }
    .cover-photo-box img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .cover-rule {
      height: 0.35mm;
      background: #1F4A32;
      margin-bottom: 2.5mm;
    }
    .cover-meta-row {
      display: flex;
      justify-content: space-between;
      font-size: 8.5pt;
      color: #483728;
      font-weight: 600;
    }
    .inner-page {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    .page-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 2.5mm;
      margin-bottom: 4mm;
      border-bottom: 0.35mm solid #E5DDD0;
    }
    .head-kicker {
      font-size: 9.5pt;
      font-weight: 700;
      color: #1F4A32;
    }
    .head-num {
      font-size: 9.5pt;
      font-weight: 700;
      color: #483728;
    }
    .section-heading {
      margin: 0 0 5mm 0;
      font-size: 18pt;
      line-height: 1.3;
      color: #2B1E14;
      word-break: keep-all;
    }
    .toc-list {
      display: flex;
      flex-direction: column;
      gap: 3mm;
      margin-bottom: 7mm;
    }
    .toc-row {
      display: flex;
      align-items: baseline;
      gap: 2mm;
      font-size: 11.5pt;
      line-height: 1.4;
    }
    .toc-label {
      color: #2B1E14;
      font-weight: 700;
      word-break: keep-all;
    }
    .toc-dots {
      flex: 1;
      border-bottom: 0.3mm dotted #C9BEAE;
    }
    .toc-range {
      font-size: 10pt;
      font-weight: 700;
      color: #1F4A32;
      white-space: nowrap;
    }
    .sub-section-title {
      font-size: 10pt;
      font-weight: 700;
      color: #1F4A32;
      margin-bottom: 3mm;
    }
    .participant-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 2.8mm;
    }
    .participant-card {
      background: #FFFFFF;
      border: 0.3mm solid #E5DDD0;
      border-radius: 2.5mm;
      padding: 2.8mm 3.2mm;
    }
    .participant-name {
      font-size: 11pt;
      font-weight: 800;
      color: #2B1E14;
      margin-bottom: 0.8mm;
    }
    .participant-note {
      font-size: 8.8pt;
      color: #483728;
    }
    .photo-frame {
      width: 100%;
      height: 70mm;
      border-radius: 3mm;
      overflow: hidden;
      border: 0.35mm solid #E5DDD0;
      background: #EFE9DF;
      margin-bottom: 4mm;
    }
    .photo-frame img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .sender-bar {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: 2.5mm;
    }
    .sender-name {
      font-size: 12pt;
      font-weight: 800;
      color: #1F4A32;
    }
    .sender-date {
      font-size: 9.5pt;
      color: #483728;
      font-weight: 600;
    }
    .body-20 {
      margin: 0;
      font-size: 20pt;
      line-height: 1.42;
      font-weight: 700;
      color: #2B1E14;
      letter-spacing: -0.02em;
      word-break: keep-all;
    }
    .photo-caption {
      flex: 1;
      overflow: hidden;
      overflow-wrap: break-word;
    }
    .dual-stack {
      display: flex;
      flex-direction: column;
      gap: 3.5mm;
      flex: 1;
    }
    .dual-slot {
      flex: 1;
      display: flex;
      flex-direction: column;
      background: #FFFFFF;
      border: 0.3mm solid #E5DDD0;
      border-radius: 2.8mm;
      padding: 2.2mm;
      gap: 1.8mm;
    }
    .dual-photo-box {
      width: 100%;
      height: 36mm;
      border-radius: 2mm;
      overflow: hidden;
      background: #EFE9DF;
    }
    .dual-photo-box img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .dual-meta {
      display: flex;
      align-items: center;
      gap: 3mm;
      flex: 1;
    }
    .dual-text-col {
      flex: 1;
      min-width: 0;
    }
    .dual-sender-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: 1mm;
    }
    .dual-sender {
      font-size: 10pt;
      font-weight: 800;
      color: #1F4A32;
    }
    .dual-date {
      font-size: 8pt;
      color: #483728;
    }
    .dual-caption {
      margin: 0 0 1mm 0;
      font-size: 13pt;
      line-height: 1.38;
      font-weight: 700;
      color: #2B1E14;
      word-break: keep-all;
    }
    .dual-qr-hint {
      font-size: 7.8pt;
      color: #483728;
    }
    .dual-qr-frame {
      flex: 0 0 auto;
      padding: 0.8mm;
      background: #FFFFFF;
      border: 0.25mm solid #D7CEC0;
      border-radius: 1.5mm;
    }
    .qr-card {
      margin-top: auto;
      display: flex;
      align-items: center;
      gap: 4mm;
      padding: 3.2mm;
      background: #FFFFFF;
      border: 0.35mm solid #E5DDD0;
      border-radius: 3mm;
    }
    .qr-frame {
      flex: 0 0 auto;
      padding: 1mm;
      background: #FFFFFF;
      border: 0.25mm solid #D7CEC0;
      border-radius: 1.5mm;
    }
    .qr-copy {
      flex: 1;
      min-width: 0;
    }
    .qr-badge {
      font-size: 9.5pt;
      font-weight: 800;
      color: #1F4A32;
      margin-bottom: 1.2mm;
    }
    .qr-guide {
      font-size: 9.2pt;
      line-height: 1.42;
      color: #2B1E14;
      font-weight: 600;
      margin-bottom: 1.2mm;
      word-break: keep-all;
    }
    .qr-url {
      font-size: 7.5pt;
      color: #483728;
      word-break: break-all;
    }
    .chapter-pill {
      display: inline-block;
      align-self: flex-start;
      padding: 1.2mm 3mm;
      border-radius: 2mm;
      background: #E8F0EB;
      color: #1F4A32;
      font-size: 9pt;
      font-weight: 800;
      margin-bottom: 2.5mm;
    }
    .sunday-question {
      margin: 0 0 2mm 0;
      font-size: 15pt;
      line-height: 1.35;
      color: #2B1E14;
      word-break: keep-all;
    }
    .sunday-meta {
      font-size: 9pt;
      color: #483728;
      margin-bottom: 4mm;
    }
    .sunday-transcript-box {
      flex: 1;
      padding: 4mm;
      background: #FFFFFF;
      border: 0.35mm solid #E5DDD0;
      border-radius: 3mm;
      margin-bottom: 4mm;
      overflow: hidden;
      overflow-wrap: break-word;
    }
    .sunday-transcript {
      font-size: 16pt;
      line-height: 1.52;
      font-weight: 700;
    }
    .back-heading {
      margin: 0 0 3.5mm 0;
      font-size: 17pt;
      line-height: 1.3;
      color: #2B1E14;
    }
    .guarantee-banner {
      padding: 3mm 3.5mm;
      border-radius: 2.5mm;
      background: #1F4A32;
      color: #FAF7F2;
      font-size: 10pt;
      font-weight: 800;
      text-align: center;
      margin-bottom: 4.5mm;
      word-break: keep-all;
    }
    .promise-list {
      display: flex;
      flex-direction: column;
      gap: 3.5mm;
      flex: 1;
    }
    .promise-card {
      background: #FFFFFF;
      border: 0.35mm solid #E5DDD0;
      border-radius: 2.8mm;
      padding: 3.5mm 4mm;
    }
    .promise-num {
      font-size: 8.8pt;
      font-weight: 800;
      color: #1F4A32;
      margin-bottom: 1.2mm;
    }
    .promise-title {
      font-size: 12pt;
      font-weight: 800;
      color: #2B1E14;
      margin-bottom: 1.2mm;
      word-break: keep-all;
    }
    .promise-body {
      font-size: 9.2pt;
      line-height: 1.48;
      color: #483728;
      word-break: keep-all;
    }
    .colophon-box {
      margin-top: auto;
      padding-top: 3mm;
      border-top: 0.35mm solid #E5DDD0;
    }
    .colophon-line {
      font-size: 8.6pt;
      font-weight: 700;
      color: #2B1E14;
      margin-bottom: 1mm;
    }
    .colophon-sub {
      font-size: 7.8pt;
      color: #483728;
    }
  </style>
</head>
<body>
${pagesHtml}
</body>
</html>`;
}

const PYTHON_SET_TRIM_BLEED_BOX = `
import sys
from pypdf import PdfReader, PdfWriter
from pypdf.generic import RectangleObject

pdf_path = sys.argv[1]
reader = PdfReader(pdf_path)
writer = PdfWriter()

# Exact POD A5 + 3mm bleed boxes in PDF points:
# BleedBox = MediaBox = (0, 0, page_w, page_h) ~ (0, 0, 436.54, 612.28)
# TrimBox  = (8.50, 8.50, 428.03, 603.78) = 148 x 210 mm centered inside 3mm bleed
TRIM_BOX = RectangleObject((8.50, 8.50, 428.03, 603.78))

for page in reader.pages:
    mb = page.mediabox
    bleed_box = RectangleObject((0.0, 0.0, float(mb.width), float(mb.height)))
    page.bleedbox = bleed_box
    page.trimbox = TRIM_BOX
    writer.add_page(page)

tmp_out = pdf_path + ".boxes.tmp"
with open(tmp_out, "wb") as fh:
    writer.write(fh)
import os
os.replace(tmp_out, pdf_path)
`;

const SWIFT_COREGRAPHICS_PDF_RENDERER = `
import Foundation
import AppKit
import CoreGraphics
import CoreText

let MM: CGFloat = 72.0 / 25.4
let PAGE_W: CGFloat = 154.0 * MM
let PAGE_H: CGFloat = 216.0 * MM

func hexColor(_ hex: String) -> NSColor {
    let clean = hex.replacingOccurrences(of: "#", with: "")
    var rgb: UInt64 = 0
    Scanner(string: clean).scanHexInt64(&rgb)
    let r = CGFloat((rgb >> 16) & 0xFF) / 255.0
    let g = CGFloat((rgb >> 8) & 0xFF) / 255.0
    let b = CGFloat(rgb & 0xFF) / 255.0
    return NSColor(calibratedRed: r, green: g, blue: b, alpha: 1.0)
}

func resolveFont(_ names: [String], size: CGFloat) -> NSFont {
    for n in names {
        if let f = NSFont(name: n, size: size) { return f }
    }
    return NSFont.systemFont(ofSize: size)
}

let SERIF_BOLD = ["MaruBuri-Bold", "MaruBuri-SemiBold", "AppleMyungjo"]
let SERIF_REG  = ["MaruBuri-Regular", "AppleMyungjo"]
let SANS_BOLD  = ["Pretendard-Bold", "Pretendard-SemiBold", "AppleSDGothicNeo-Bold"]
let SANS_SEMI  = ["Pretendard-SemiBold", "Pretendard-Medium", "AppleSDGothicNeo-SemiBold"]
let SANS_REG   = ["Pretendard-Regular", "AppleSDGothicNeo-Regular"]

func registerBundledFonts(_ fontDir: String) {
    let fm = FileManager.default
    if let files = try? fm.contentsOfDirectory(atPath: fontDir) {
        for f in files where f.hasSuffix(".ttf") || f.hasSuffix(".otf") {
            let url = URL(fileURLWithPath: fontDir).appendingPathComponent(f) as CFURL
            CTFontManagerRegisterFontsForURL(url, .process, nil)
        }
    }
}

// Flip helper: convert top-down mm rect (xMm, yTopMm, wMm, hMm) -> CoreGraphics bottom-up pt rect
func cgRect(_ xMm: CGFloat, _ yTopMm: CGFloat, _ wMm: CGFloat, _ hMm: CGFloat) -> CGRect {
    return CGRect(x: xMm * MM, y: PAGE_H - (yTopMm + hMm) * MM, width: wMm * MM, height: hMm * MM)
}

func fillRounded(_ ctx: CGContext, rect: CGRect, radiusMm: CGFloat, fill: NSColor, stroke: NSColor? = nil, lineWidthMm: CGFloat = 0.35) {
    let r = radiusMm * MM
    let path = CGPath(roundedRect: rect, cornerWidth: r, cornerHeight: r, transform: nil)
    ctx.saveGState()
    ctx.addPath(path)
    ctx.setFillColor(fill.cgColor)
    ctx.fillPath()
    if let st = stroke {
        ctx.addPath(path)
        ctx.setStrokeColor(st.cgColor)
        ctx.setLineWidth(lineWidthMm * MM)
        ctx.strokePath()
    }
    ctx.restoreGState()
}

func drawPhotoCover(_ ctx: CGContext, imagePath: String, rect: CGRect, radiusMm: CGFloat) {
    fillRounded(ctx, rect: rect, radiusMm: radiusMm, fill: hexColor("#EFE9DF"))
    if let nsImg = NSImage(contentsOfFile: imagePath),
       let cgImg = nsImg.cgImage(forProposedRect: nil, context: nil, hints: nil) {
        let iw = CGFloat(cgImg.width)
        let ih = CGFloat(cgImg.height)
        let scale = max(rect.width / iw, rect.height / ih)
        let dw = iw * scale
        let dh = ih * scale
        let drawRect = CGRect(
            x: rect.minX + (rect.width - dw) / 2.0,
            y: rect.minY + (rect.height - dh) / 2.0,
            width: dw,
            height: dh
        )
        let clipPath = CGPath(roundedRect: rect, cornerWidth: radiusMm * MM, cornerHeight: radiusMm * MM, transform: nil)
        ctx.saveGState()
        ctx.addPath(clipPath)
        ctx.clip()
        ctx.draw(cgImg, in: drawRect)
        ctx.restoreGState()
    }
    let borderPath = CGPath(roundedRect: rect, cornerWidth: radiusMm * MM, cornerHeight: radiusMm * MM, transform: nil)
    ctx.saveGState()
    ctx.addPath(borderPath)
    ctx.setStrokeColor(hexColor("#E5DDD0").cgColor)
    ctx.setLineWidth(0.35 * MM)
    ctx.strokePath()
    ctx.restoreGState()
}

func drawText(_ ctx: CGContext, text: String, rect: CGRect, fontNames: [String], sizePt: CGFloat, lineHeightMult: CGFloat, colorHex: String, align: NSTextAlignment = .left) {
    let para = NSMutableParagraphStyle()
    para.alignment = align
    para.minimumLineHeight = sizePt * lineHeightMult
    para.maximumLineHeight = sizePt * lineHeightMult
    para.lineBreakMode = .byWordWrapping
    para.lineBreakStrategy = .hangulWordPriority
    let font = resolveFont(fontNames, size: sizePt)
    let attrs: [NSAttributedString.Key: Any] = [
        .font: font,
        .foregroundColor: hexColor(colorHex),
        .paragraphStyle: para
    ]
    let attrStr = NSAttributedString(string: text, attributes: attrs)
    ctx.saveGState()
    ctx.translateBy(x: 0, y: PAGE_H)
    ctx.scaleBy(x: 1, y: -1)
    let flippedRect = CGRect(x: rect.minX, y: PAGE_H - rect.maxY, width: rect.width, height: rect.height)
    let nsCtx = NSGraphicsContext(cgContext: ctx, flipped: true)
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = nsCtx
    attrStr.draw(with: flippedRect, options: [.usesLineFragmentOrigin, .usesFontLeading])
    NSGraphicsContext.restoreGraphicsState()
    ctx.restoreGState()
}

func drawQr(_ ctx: CGContext, modules: [[Bool]], quietZone: Int, rect: CGRect) {
    let qz = max(4, quietZone)
    let n = modules.count
    let total = n + qz * 2
    let cell = rect.width / CGFloat(total)
    ctx.saveGState()
    ctx.setFillColor(NSColor(calibratedWhite: 1.0, alpha: 1.0).cgColor)
    ctx.fill(rect)
    ctx.setFillColor(NSColor(calibratedWhite: 0.0, alpha: 1.0).cgColor)
    for r in 0..<n {
        for c in 0..<n {
            if modules[r][c] {
                let x = rect.minX + CGFloat(c + qz) * cell
                let y = rect.maxY - CGFloat(r + qz + 1) * cell
                ctx.fill(CGRect(x: x, y: y, width: cell + 0.02, height: cell + 0.02))
            }
        }
    }
    ctx.restoreGState()
}

func drawCropMarks(_ ctx: CGContext) {
    ctx.saveGState()
    ctx.setStrokeColor(hexColor("#111111").cgColor)
    ctx.setLineWidth(0.14 * MM)
    let segs: [(CGFloat, CGFloat, CGFloat, CGFloat)] = [
        (0.4, 3.0, 2.6, 3.0), (3.0, 0.4, 3.0, 2.6),
        (151.4, 3.0, 153.6, 3.0), (151.0, 0.4, 151.0, 2.6),
        (0.4, 213.0, 2.6, 213.0), (3.0, 213.4, 3.0, 215.6),
        (151.4, 213.0, 153.6, 213.0), (151.0, 213.4, 151.0, 215.6)
    ]
    for (x1, y1, x2, y2) in segs {
        ctx.move(to: CGPoint(x: x1 * MM, y: PAGE_H - y1 * MM))
        ctx.addLine(to: CGPoint(x: x2 * MM, y: PAGE_H - y2 * MM))
    }
    ctx.strokePath()
    ctx.restoreGState()
}

func drawPageHead(_ ctx: CGContext, sx: CGFloat, sy: CGFloat, sw: CGFloat, kicker: String, pageNum: Int) {
    drawText(ctx, text: kicker, rect: cgRect(sx, sy, sw - 20, 6.5), fontNames: SANS_BOLD, sizePt: 9.5, lineHeightMult: 1.25, colorHex: "#1F4A32", align: .left)
    drawText(ctx, text: "\\(pageNum)쪽", rect: cgRect(sx + sw - 20, sy, 20, 6.5), fontNames: SANS_BOLD, sizePt: 9.5, lineHeightMult: 1.25, colorHex: "#483728", align: .right)
    ctx.saveGState()
    ctx.setStrokeColor(hexColor("#E5DDD0").cgColor)
    ctx.setLineWidth(0.35 * MM)
    let lineY = PAGE_H - (sy + 7.2) * MM
    ctx.move(to: CGPoint(x: sx * MM, y: lineY))
    ctx.addLine(to: CGPoint(x: (sx + sw) * MM, y: lineY))
    ctx.strokePath()
    ctx.restoreGState()
}

let args = CommandLine.arguments
guard args.count >= 3 else {
    fputs("Usage: swift render.swift <data.json> <out.pdf> [fontDir]\\n", stderr)
    exit(1)
}
if args.count >= 4 {
    registerBundledFonts(args[3])
}
let dataUrl = URL(fileURLWithPath: args[1])
let outUrl = URL(fileURLWithPath: args[2])
let raw = try Data(contentsOf: dataUrl)
let doc = try JSONSerialization.jsonObject(with: raw) as! [String: Any]
let pages = doc["pages"] as! [[String: Any]]

var mediaBox = CGRect(x: 0, y: 0, width: PAGE_W, height: PAGE_H)
guard let ctx = CGContext(outUrl as CFURL, mediaBox: &mediaBox, nil) else {
    fputs("Failed to create PDF context\\n", stderr)
    exit(1)
}

for page in pages {
    let pageNum = page["pageNumber"] as! Int
    let kind = page["kind"] as! String
    // Mirrored inner gutter: odd(recto)=16.2mm left (x=19.2mm), even(verso)=16.2mm right (x=15.3mm)
    // Including 0.35mm card border stroke, guarantees innerGutter >= 16.0mm and outerMargin >= 12.0mm strictly.
    let sx: CGFloat = (pageNum % 2 == 1) ? 19.2 : 15.3
    let sy: CGFloat = 15.5
    let sw: CGFloat = 119.5
    let sh: CGFloat = 185.0

    ctx.beginPDFPage(nil)
    ctx.setFillColor(hexColor("#FAF7F2").cgColor)
    ctx.fill(mediaBox)
    drawCropMarks(ctx)

    if kind == "cover" {
        let issue = page["issueLabel"] as! String
        let title = page["title"] as! String
        let subtitle = page["subtitle"] as! String
        let familyName = page["familyName"] as! String
        let paperSpec = page["paperSpecLabel"] as! String
        let heroPhoto = page["heroPhotoPath"] as! String

        drawText(ctx, text: "\\(issue) · 가족 아카이브 소식지", rect: cgRect(sx, sy, sw, 6), fontNames: SANS_BOLD, sizePt: 9.5, lineHeightMult: 1.3, colorHex: "#1F4A32")
        drawText(ctx, text: title, rect: cgRect(sx, sy + 7.5, sw, 22), fontNames: SERIF_BOLD, sizePt: 22, lineHeightMult: 1.28, colorHex: "#2B1E14")
        let cleanSub = subtitle.replacingOccurrences(of: "한 달", with: "한\\u{00A0}달")
        drawText(ctx, text: cleanSub, rect: cgRect(sx, sy + 30, sw, 14), fontNames: SERIF_REG, sizePt: 12.2, lineHeightMult: 1.45, colorHex: "#483728")
        drawPhotoCover(ctx, imagePath: heroPhoto, rect: cgRect(sx, sy + 49, sw, 114), radiusMm: 3.0)

        ctx.setFillColor(hexColor("#1F4A32").cgColor)
        ctx.fill(cgRect(sx, sy + sh - 9.5, sw, 0.4))
        drawText(ctx, text: familyName, rect: cgRect(sx, sy + sh - 6.5, sw * 0.34, 6), fontNames: SANS_SEMI, sizePt: 8.0, lineHeightMult: 1.3, colorHex: "#483728")
        drawText(ctx, text: paperSpec, rect: cgRect(sx + sw * 0.34, sy + sh - 6.5, sw * 0.66, 6), fontNames: SANS_SEMI, sizePt: 7.5, lineHeightMult: 1.3, colorHex: "#483728", align: .right)
    } else if kind == "toc" {
        let issue = page["issueLabel"] as! String
        let heading = page["heading"] as! String
        let sections = page["sections"] as! [[String: Any]]
        let participants = page["participants"] as! [[String: Any]]

        drawPageHead(ctx, sx: sx, sy: sy, sw: sw, kicker: issue, pageNum: pageNum)
        drawText(ctx, text: heading, rect: cgRect(sx, sy + 11.5, sw, 12), fontNames: SERIF_BOLD, sizePt: 18, lineHeightMult: 1.3, colorHex: "#2B1E14")

        var cy = sy + 27.0
        for s in sections {
            let lbl = s["label"] as! String
            let rng = s["pageRange"] as! String
            drawText(ctx, text: lbl, rect: cgRect(sx, cy, sw - 22, 7.5), fontNames: SERIF_BOLD, sizePt: 11.5, lineHeightMult: 1.35, colorHex: "#2B1E14")
            drawText(ctx, text: rng, rect: cgRect(sx + sw - 22, cy, 22, 7.5), fontNames: SANS_BOLD, sizePt: 10, lineHeightMult: 1.35, colorHex: "#1F4A32", align: .right)
            cy += 9.5
        }

        cy += 6.0
        drawText(ctx, text: "이번 호를 함께 만든 가족 (최대 8명 무료 참여)", rect: cgRect(sx, cy, sw, 7), fontNames: SANS_BOLD, sizePt: 10, lineHeightMult: 1.3, colorHex: "#1F4A32")
        cy += 9.5

        let colW = (sw - 3.0) / 2.0
        for (idx, p) in participants.enumerated() {
            let col = idx % 2
            let row = idx / 2
            let px = sx + CGFloat(col) * (colW + 3.0)
            let py = cy + CGFloat(row) * 18.5
            fillRounded(ctx, rect: cgRect(px, py, colW, 15.8), radiusMm: 2.5, fill: hexColor("#FFFFFF"), stroke: hexColor("#E5DDD0"), lineWidthMm: 0.3)
            let role = p["roleLabel"] as! String
            let name = p["name"] as! String
            let note = (p["contributionNote"] as? String) ?? "함께 마음을 모았습니다"
            drawText(ctx, text: "\\(role) \\(name)", rect: cgRect(px + 3.2, py + 2.6, colW - 6.4, 6), fontNames: SERIF_BOLD, sizePt: 11, lineHeightMult: 1.25, colorHex: "#2B1E14")
            drawText(ctx, text: note, rect: cgRect(px + 3.2, py + 9.0, colW - 6.4, 5), fontNames: SANS_REG, sizePt: 8.8, lineHeightMult: 1.25, colorHex: "#483728")
        }
    } else if kind == "photo_page" {
        let sectionTitle = page["sectionTitle"] as! String
        let slots = page["slots"] as! [[String: Any]]
        drawPageHead(ctx, sx: sx, sy: sy, sw: sw, kicker: sectionTitle, pageNum: pageNum)

        if slots.count == 0 {
            let quietNote = (page["quietNote"] as? String) ?? "이번 달에 남겨 둔 여백입니다. 다음 호에는 더 많은 가족의 하루가 채워집니다."
            drawText(ctx, text: quietNote, rect: cgRect(sx, sy + 20.0, sw, 60.0), fontNames: SERIF_BOLD, sizePt: 20, lineHeightMult: 1.48, colorHex: "#2B1E14")
        } else if slots.count == 1 {
            let slot = slots[0]
            let photoPath = slot["photoPath"] as! String
            let senderLine = slot["senderLine"] as! String
            let dateLabel = slot["dateLabel"] as! String
            let caption = slot["caption"] as! String

            drawPhotoCover(ctx, imagePath: photoPath, rect: cgRect(sx, sy + 11.5, sw, 70.0), radiusMm: 3.0)
            drawText(ctx, text: senderLine, rect: cgRect(sx, sy + 85.5, sw * 0.55, 7), fontNames: SERIF_BOLD, sizePt: 12, lineHeightMult: 1.3, colorHex: "#1F4A32")
            drawText(ctx, text: dateLabel, rect: cgRect(sx + sw * 0.55, sy + 86.2, sw * 0.45, 6), fontNames: SANS_SEMI, sizePt: 9.5, lineHeightMult: 1.3, colorHex: "#483728", align: .right)
            drawText(ctx, text: caption, rect: cgRect(sx, sy + 94.5, sw, 50.5), fontNames: SERIF_BOLD, sizePt: 20, lineHeightMult: 1.42, colorHex: "#2B1E14")

            if let qr = slot["qr"] as? [String: Any] {
                let cardH: CGFloat = 38.4
                let cardY = sy + sh - cardH
                fillRounded(ctx, rect: cgRect(sx, cardY, sw, cardH), radiusMm: 3.0, fill: hexColor("#FFFFFF"), stroke: hexColor("#E5DDD0"), lineWidthMm: 0.35)
                let qrFrame = cgRect(sx + 3.2, cardY + 3.2, 32.0, 32.0)
                fillRounded(ctx, rect: qrFrame, radiusMm: 1.5, fill: hexColor("#FFFFFF"), stroke: hexColor("#D7CEC0"), lineWidthMm: 0.25)
                let modules = qr["modules"] as! [[Bool]]
                let qz = qr["quietZone"] as! Int
                drawQr(ctx, modules: modules, quietZone: qz, rect: cgRect(sx + 4.2, cardY + 4.2, 30.0, 30.0))

                let dur = (slot["voiceDurationLabel"] as? String) ?? "0:15"
                let url = (slot["voiceUrl"] as? String) ?? ""
                let tx = sx + 39.0
                let tw = sw - 42.2
                drawText(ctx, text: "목소리 편지 \\(dur)", rect: cgRect(tx, cardY + 6.0, tw, 6.0), fontNames: SANS_BOLD, sizePt: 9.5, lineHeightMult: 1.3, colorHex: "#1F4A32")
                drawText(ctx, text: "휴대폰 카메라로 비추면\\n가족의 목소리가 바로 들립니다", rect: cgRect(tx, cardY + 13.0, tw, 12.0), fontNames: SANS_SEMI, sizePt: 9.2, lineHeightMult: 1.42, colorHex: "#2B1E14")
                drawText(ctx, text: url, rect: cgRect(tx, cardY + 26.5, tw, 7.0), fontNames: SANS_REG, sizePt: 7.5, lineHeightMult: 1.3, colorHex: "#483728")
            }
        } else if slots.count >= 2 {
            let slotH: CGFloat = 85.0
            for (idx, slot) in slots.prefix(2).enumerated() {
                let topY = sy + 11.5 + CGFloat(idx) * (slotH + 3.5)
                fillRounded(ctx, rect: cgRect(sx, topY, sw, slotH), radiusMm: 2.8, fill: hexColor("#FFFFFF"), stroke: hexColor("#E5DDD0"), lineWidthMm: 0.3)
                drawPhotoCover(ctx, imagePath: slot["photoPath"] as! String, rect: cgRect(sx + 2.2, topY + 2.2, sw - 4.4, 36.0), radiusMm: 2.0)
                let metaY = topY + 40.4
                let textW = sw - 38.5
                drawText(ctx, text: slot["senderLine"] as! String, rect: cgRect(sx + 2.2, metaY, textW * 0.58, 5.5), fontNames: SERIF_BOLD, sizePt: 10, lineHeightMult: 1.3, colorHex: "#1F4A32")
                drawText(ctx, text: slot["dateLabel"] as! String, rect: cgRect(sx + 2.2 + textW * 0.58, metaY + 0.4, textW * 0.42, 5.0), fontNames: SANS_REG, sizePt: 8, lineHeightMult: 1.3, colorHex: "#483728", align: .right)
                drawText(ctx, text: slot["caption"] as! String, rect: cgRect(sx + 2.2, metaY + 6.2, textW, 29.0), fontNames: SERIF_BOLD, sizePt: 12.5, lineHeightMult: 1.36, colorHex: "#2B1E14")
                let dur = (slot["voiceDurationLabel"] as? String) ?? "0:15"
                drawText(ctx, text: "목소리 \\(dur) · 카메라로 비춰 듣기", rect: cgRect(sx + 2.2, topY + slotH - 6.8, textW, 5.0), fontNames: SANS_REG, sizePt: 7.8, lineHeightMult: 1.3, colorHex: "#483728")
                if let qr = slot["qr"] as? [String: Any] {
                    let qrX = sx + sw - 33.8
                    let qrY = topY + slotH - 33.8
                    fillRounded(ctx, rect: cgRect(qrX, qrY, 31.6, 31.6), radiusMm: 1.5, fill: hexColor("#FFFFFF"), stroke: hexColor("#D7CEC0"), lineWidthMm: 0.25)
                    drawQr(ctx, modules: qr["modules"] as! [[Bool]], quietZone: qr["quietZone"] as! Int, rect: cgRect(qrX + 0.8, qrY + 0.8, 30.0, 30.0))
                }
            }
        }
    } else if kind == "sunday_story" {
        let week = page["week"] as! Int
        let chapterTitle = page["chapterTitle"] as! String
        let seasonLabel = (page["seasonLabel"] as? String) ?? ""
        let holidayTag = (page["holidayTag"] as? String) ?? ""
        let seasonParts = [seasonLabel, holidayTag].filter { !$0.isEmpty }
        let chapterLine = seasonParts.isEmpty ? chapterTitle : "\\(chapterTitle) · \\(seasonParts.joined(separator: " · "))"
        let question = page["question"] as! String
        let recordedDate = page["recordedDate"] as! String
        let durationLabel = page["durationLabel"] as! String
        let transcript = page["editedTranscript"] as! String
        let voiceUrl = page["voiceUrl"] as! String
        let qr = page["qr"] as! [String: Any]

        drawPageHead(ctx, sx: sx, sy: sy, sw: sw, kicker: "이달의 일요일 인생 이야기 · \\(week)주차", pageNum: pageNum)
        fillRounded(ctx, rect: cgRect(sx, sy + 11.5, sw, 6.8), radiusMm: 2.0, fill: hexColor("#E8F0EB"))
        drawText(ctx, text: chapterLine, rect: cgRect(sx + 3.0, sy + 12.6, sw - 6.0, 5.0), fontNames: SANS_BOLD, sizePt: 8.5, lineHeightMult: 1.25, colorHex: "#1F4A32")
        drawText(ctx, text: question, rect: cgRect(sx, sy + 21.0, sw, 15.0), fontNames: SERIF_BOLD, sizePt: 15, lineHeightMult: 1.35, colorHex: "#2B1E14")
        drawText(ctx, text: "\\(recordedDate) · 원본 목소리 \\(durationLabel)", rect: cgRect(sx, sy + 37.0, sw, 5.5), fontNames: SANS_REG, sizePt: 9, lineHeightMult: 1.3, colorHex: "#483728")

        let boxY = sy + 45.5
        let cardH: CGFloat = 38.4
        let cardY = sy + sh - cardH
        let boxH = cardY - boxY - 4.0
        fillRounded(ctx, rect: cgRect(sx, boxY, sw, boxH), radiusMm: 3.0, fill: hexColor("#FFFFFF"), stroke: hexColor("#E5DDD0"), lineWidthMm: 0.35)
        drawText(ctx, text: transcript, rect: cgRect(sx + 4.0, boxY + 4.0, sw - 8.0, boxH - 8.0), fontNames: SERIF_BOLD, sizePt: 16, lineHeightMult: 1.52, colorHex: "#2B1E14")

        fillRounded(ctx, rect: cgRect(sx, cardY, sw, cardH), radiusMm: 3.0, fill: hexColor("#FFFFFF"), stroke: hexColor("#E5DDD0"), lineWidthMm: 0.35)
        fillRounded(ctx, rect: cgRect(sx + 3.2, cardY + 3.2, 32.0, 32.0), radiusMm: 1.5, fill: hexColor("#FFFFFF"), stroke: hexColor("#D7CEC0"), lineWidthMm: 0.25)
        drawQr(ctx, modules: qr["modules"] as! [[Bool]], quietZone: qr["quietZone"] as! Int, rect: cgRect(sx + 4.2, cardY + 4.2, 30.0, 30.0))

        let tx = sx + 39.0
        let tw = sw - 42.2
        drawText(ctx, text: "어머니 원본 목소리 영구 보관", rect: cgRect(tx, cardY + 6.0, tw, 6.0), fontNames: SANS_BOLD, sizePt: 9.5, lineHeightMult: 1.3, colorHex: "#1F4A32")
        drawText(ctx, text: "카메라로 비추면 교정 원고와 함께\\n어머니의 원래 목소리를 다시 듣습니다", rect: cgRect(tx, cardY + 13.0, tw, 12.0), fontNames: SANS_SEMI, sizePt: 9.2, lineHeightMult: 1.42, colorHex: "#2B1E14")
        drawText(ctx, text: voiceUrl, rect: cgRect(tx, cardY + 26.5, tw, 7.0), fontNames: SANS_REG, sizePt: 7.5, lineHeightMult: 1.3, colorHex: "#483728")
    } else if kind == "back_cover" {
        let familyName = page["familyName"] as! String
        let issue = page["issueLabel"] as! String
        let guarantee = page["lifetimeGuaranteeLine"] as! String
        let promises = page["promises"] as! [[String: Any]]

        drawPageHead(ctx, sx: sx, sy: sy, sw: sw, kicker: "\\(familyName) · \\(issue)", pageNum: pageNum)
        drawText(ctx, text: "가화만사성 3대 영구 가족 약속", rect: cgRect(sx, sy + 11.5, sw, 10.0), fontNames: SERIF_BOLD, sizePt: 17, lineHeightMult: 1.3, colorHex: "#2B1E14")
        fillRounded(ctx, rect: cgRect(sx, sy + 24.5, sw, 11.0), radiusMm: 2.5, fill: hexColor("#1F4A32"))
        drawText(ctx, text: guarantee, rect: cgRect(sx + 3.0, sy + 27.5, sw - 6.0, 6.0), fontNames: SANS_BOLD, sizePt: 10, lineHeightMult: 1.3, colorHex: "#FAF7F2", align: .center)

        var py = sy + 40.0
        for (idx, p) in promises.enumerated() {
            let shortBadge = p["shortBadge"] as! String
            let title = p["title"] as! String
            let body = p["body"] as! String
            let cardH: CGFloat = 35.0
            fillRounded(ctx, rect: cgRect(sx, py, sw, cardH), radiusMm: 2.8, fill: hexColor("#FFFFFF"), stroke: hexColor("#E5DDD0"), lineWidthMm: 0.35)
            drawText(ctx, text: "약속 \\(idx + 1) · \\(shortBadge)", rect: cgRect(sx + 4.0, py + 3.2, sw - 8.0, 5.0), fontNames: SANS_BOLD, sizePt: 8.8, lineHeightMult: 1.25, colorHex: "#1F4A32")
            drawText(ctx, text: title, rect: cgRect(sx + 4.0, py + 9.2, sw - 8.0, 6.5), fontNames: SERIF_BOLD, sizePt: 12, lineHeightMult: 1.3, colorHex: "#2B1E14")
            drawText(ctx, text: body, rect: cgRect(sx + 4.0, py + 16.5, sw - 8.0, 16.0), fontNames: SANS_REG, sizePt: 9.2, lineHeightMult: 1.45, colorHex: "#483728")
            py += cardH + 4.0
        }

        let colY = sy + sh - 13.5
        ctx.saveGState()
        ctx.setStrokeColor(hexColor("#E5DDD0").cgColor)
        ctx.setLineWidth(0.35 * MM)
        let cyPt = PAGE_H - colY * MM
        ctx.move(to: CGPoint(x: sx * MM, y: cyPt))
        ctx.addLine(to: CGPoint(x: (sx + sw) * MM, y: cyPt))
        ctx.strokePath()
        ctx.restoreGState()
        drawText(ctx, text: "발행 \\(issue) · 가화만사성 가족 아카이브 · A5 무광 코튼지", rect: cgRect(sx, colY + 2.8, sw, 5.0), fontNames: SANS_BOLD, sizePt: 8.6, lineHeightMult: 1.3, colorHex: "#2B1E14")
        drawText(ctx, text: "\\(familyName)의 소중한 사진과 목소리를 한 권에 오래도록 간직합니다", rect: cgRect(sx, colY + 8.2, sw, 5.0), fontNames: SANS_REG, sizePt: 7.8, lineHeightMult: 1.3, colorHex: "#483728")
    }

    ctx.endPDFPage()
}

ctx.closePDF()
`;

function resolvePhotoFilePath(photoRef) {
  let filePath = null;
  if (typeof photoRef === 'string') {
    filePath = photoRef;
  } else if (photoRef && typeof photoRef === 'object') {
    filePath = photoRef.uri || photoRef.default || null;
  }
  if (!filePath || !fs.existsSync(filePath)) {
    filePath = path.join(ROOT, 'app/src/assets/stage-a/ginkgo-park.jpg');
  }
  return filePath;
}

function serializeBundleForCoreGraphics(bundle) {
  return {
    pages: bundle.document.pages.map(page => {
      if (page.kind === 'cover') {
        return {...page, heroPhotoPath: resolvePhotoFilePath(page.heroPhoto)};
      }
      if (page.kind === 'photo_page') {
        return {
          ...page,
          slots: page.slots.map(slot => ({
            ...slot,
            photoPath: resolvePhotoFilePath(slot.photo),
          })),
        };
      }
      return page;
    }),
  };
}

function buildBundleWithPhotoCount(podMod, photosCount) {
  const base = podMod.buildMonthlyMagazine16p();
  if (!photosCount || photosCount <= 12) {
    return base;
  }
  const photoPages = base.document.pages.filter(p => p.kind === 'photo_page');
  const baseSlots = photoPages.flatMap(p => p.slots);
  const sundayPage = base.document.pages.find(p => p.kind === 'sunday_story');
  const expanded = [];
  for (let i = 0; i < Math.min(24, photosCount); i += 1) {
    const src = baseSlots[i % baseSlots.length];
    const parts = src.senderLine.split(' ');
    expanded.push({
      id: `dual-${String(i + 1).padStart(2, '0')}`,
      senderRoleLabel: parts[0] || '가족',
      senderName: parts.slice(1).join(' ') || '수진',
      dateLabel: src.dateLabel,
      caption: src.caption,
      photo: src.photo,
      photoAlt: src.photoAlt,
      voiceToken: `dual2612p${String(i + 1).padStart(2, '0')}`,
      voiceDurationSec: 15 + (i % 10),
    });
  }
  return podMod.buildMonthlyMagazine16p({
    familyName: base.document.familyName,
    issueLabel: base.document.issueLabel,
    photos: expanded,
    sundayHighlight: {
      week: sundayPage.week,
      chapterTitle: sundayPage.chapterTitle,
      seasonLabel: sundayPage.seasonLabel,
      holidayTag: sundayPage.holidayTag,
      question: sundayPage.question,
      recordedDate: sundayPage.recordedDate,
      durationLabel: sundayPage.durationLabel,
      editedTranscript: sundayPage.editedTranscript,
      voiceToken: 'sunday-w01-2612',
    },
  });
}

function loadMagazineBundleWithTsFallback(workDir, photosCount) {
  const tsReq = createRequire(path.join(ROOT, 'app/package.json'));
  const ts = tsReq('typescript');
  const cache = new Map();
  const ASSET_RE = /\.(jpg|jpeg|png|m4a)$/i;

  function loadModule(absPath) {
    if (cache.has(absPath)) {
      return cache.get(absPath).exports;
    }
    const mod = {exports: {}};
    cache.set(absPath, mod);
    const src = fs.readFileSync(absPath, 'utf8');
    const out = ts.transpileModule(src, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
      fileName: absPath,
    }).outputText;

    const localRequire = spec => {
      if (spec === 'react-native') {
        return {Platform: {OS: 'node'}, Image: {resolveAssetSource: () => null}};
      }
      if (spec.startsWith('.')) {
        const base = path.resolve(path.dirname(absPath), spec);
        if (ASSET_RE.test(base)) {
          return base;
        }
        for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, path.join(base, 'index.ts')]) {
          if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
            return loadModule(cand);
          }
        }
      }
      return tsReq(spec);
    };

    const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', out);
    fn(localRequire, mod, mod.exports, absPath, path.dirname(absPath));
    return mod.exports;
  }

  const podMod = loadModule(path.join(ROOT, 'app/src/shared/podPdfCore.ts'));
  return buildBundleWithPhotoCount(podMod, photosCount);
}

async function loadMagazineBundle(harnessDir, workDir, photosCount) {
  const harnessPkg = path.join(harnessDir, 'package.json');
  if (!fs.existsSync(harnessPkg)) {
    return loadMagazineBundleWithTsFallback(workDir, photosCount);
  }
  const req = createRequire(harnessPkg);
  const esbuild = req('esbuild');
  const outCjs = path.join(workDir, 'pod-bundle.cjs');
  await esbuild.build({
    entryPoints: [path.join(ROOT, 'app/src/shared/podPdfCore.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: outCjs,
    plugins: [
      {
        name: 'stage-a-assets-and-rn',
        setup(build) {
          build.onResolve({filter: /^react-native$/}, () => ({
            path: 'react-native-stub',
            namespace: 'rn-stub',
          }));
          build.onLoad({filter: /.*/, namespace: 'rn-stub'}, () => ({
            contents: 'module.exports = { Platform: { OS: "node" }, Image: { resolveAssetSource: () => null } };',
            loader: 'js',
          }));
          build.onLoad({filter: /\.(jpg|jpeg|png|m4a)$/i}, args => ({
            contents: `module.exports = ${JSON.stringify(args.path)};`,
            loader: 'js',
          }));
        },
      },
    ],
  });
  const mod = createRequire(import.meta.url)(outCjs);
  return buildBundleWithPhotoCount(mod, photosCount);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  fs.mkdirSync(path.dirname(opts.outPdf), {recursive: true});
  const workDir = fs.mkdtempSync('/tmp/gahwa-pod-pdf-');
  const userDataDir = `/tmp/pw-gahwa-stagec-${process.pid}`;
  let context;

  try {
    const bundle = await loadMagazineBundle(opts.harnessDir, workDir, opts.photosCount);
    if (!bundle.copyAudit.passed) {
      throw new Error(`POD 카피 감사 실패: ${JSON.stringify(bundle.copyAudit)}`);
    }
    const invalidQrs = bundle.qrVerification.filter(q => !q.valid);
    if (invalidQrs.length > 0) {
      throw new Error(`POD QR 매트릭스 검증 실패: ${JSON.stringify(invalidQrs)}`);
    }

    if (opts.engine === 'coregraphics') {
      const dataPath = path.join(workDir, 'bundle.json');
      const swiftPath = path.join(workDir, 'render_pod_pdf.swift');
      const fontDir = path.join(ROOT, 'app/assets/fonts');
      fs.writeFileSync(dataPath, JSON.stringify(serializeBundleForCoreGraphics(bundle)), 'utf8');
      fs.writeFileSync(swiftPath, SWIFT_COREGRAPHICS_PDF_RENDERER, 'utf8');
      execFileSync('swift', [swiftPath, dataPath, opts.outPdf, fontDir], {encoding: 'utf8'});
    } else {
      const html = buildMagazineHtml(bundle, {proofGuides: opts.proofGuides});
      const htmlPath = path.join(workDir, 'magazine-16p.html');
      fs.writeFileSync(htmlPath, html, 'utf8');

      const req = createRequire(path.join(opts.harnessDir, 'package.json'));
      const {chromium} = req('playwright');
      const launchOpts = {
        headless: true,
        args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
      };
      if (opts.executablePath && fs.existsSync(opts.executablePath)) {
        launchOpts.executablePath = opts.executablePath;
      }

      context = await chromium.launchPersistentContext(userDataDir, launchOpts);
      const page = context.pages()[0] || (await context.newPage());
      await page.goto(`file://${htmlPath}`, {waitUntil: 'load'});
      await page.evaluate(() => document.fonts && document.fonts.ready);
      await page.waitForTimeout(120);

      await page.pdf({
        path: opts.outPdf,
        width: '154mm',
        height: '216mm',
        printBackground: true,
        preferCSSPageSize: true,
        margin: {top: '0mm', right: '0mm', bottom: '0mm', left: '0mm'},
      });
    }

    // [M-2] 표준 PDF TrimBox (148×210mm) 및 BleedBox (154×216mm) 설정
    execFileSync('python3', ['-c', PYTHON_SET_TRIM_BLEED_BOX, opts.outPdf], {encoding: 'utf8'});

    const stat = fs.statSync(opts.outPdf);
    console.log(
      JSON.stringify(
        {
          ok: true,
          engine: opts.engine,
          outPdf: opts.outPdf,
          proofGuides: opts.proofGuides,
          sizeBytes: stat.size,
          pages: bundle.document.pages.length,
          qrCount: bundle.qrVerification.length,
          boxes: {
            mediaBoxPt: `${bundle.spec.pageWidthPt}x${bundle.spec.pageHeightPt}`,
            trimBoxPt: '8.50,8.50,428.03,603.78 (148x210mm)',
            innerGutterMm: bundle.spec.innerGutterMm,
            outerMarginMm: bundle.spec.outerMarginMm,
          },
          copyAudit: bundle.copyAudit,
        },
        null,
        2,
      ),
    );
  } finally {
    if (context) {
      await context.close().catch(() => {});
    }
    fs.rmSync(workDir, {recursive: true, force: true});
    fs.rmSync(userDataDir, {recursive: true, force: true});
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main().catch(err => {
    console.error('[EXPORT-POD-PDF FAIL]', err);
    process.exit(1);
  });
}
