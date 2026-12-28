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
function renderCropMarksSvg(proofGuides) {
  const guides = proofGuides
    ? `
    <rect x="3" y="3" width="148" height="210" fill="none" stroke="rgba(43,30,20,0.16)" stroke-width="0.12" />
    <rect x="15" y="15" width="124" height="186" fill="none" stroke="rgba(124,71,22,0.24)" stroke-width="0.12" stroke-dasharray="1.2 1.2" />`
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
    ? `<div class="dual-qr-frame">${renderQrSvg(slot.qr, 20)}</div>`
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
          <div class="qr-frame">${renderQrSvg(slot.qr, 28)}</div>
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
    return `
      <div class="inner-page sunday-page">
        <div class="page-head">
          <span class="head-kicker">이달의 일요일 인생 이야기 · ${page.week}주차</span>
          <span class="head-num">15쪽</span>
        </div>
        <div class="chapter-pill">${escapeHtml(page.chapterTitle)}</div>
        <h2 class="sunday-question">${escapeHtml(page.question)}</h2>
        <div class="sunday-meta">${escapeHtml(page.recordedDate)} · 원본 목소리 ${escapeHtml(page.durationLabel)}</div>
        <div class="sunday-transcript-box">
          <p class="body-20 sunday-transcript">${escapeHtml(page.editedTranscript)}</p>
        </div>
        <div class="qr-card sunday-qr-card">
          <div class="qr-frame">${renderQrSvg(page.qr, 30)}</div>
          <div class="qr-copy">
            <div class="qr-badge">어머니 원본 목소리 평생 보관</div>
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
  const safeClass = proofGuides ? 'safe-area proof-padded' : 'safe-area';
  const pagesHtml = bundle.document.pages
    .map(
      page => `
      <section class="pod-page" data-page="${page.pageNumber}" data-kind="${page.kind}">
        ${renderCropMarksSvg(proofGuides)}
        <div class="${safeClass}">
          ${renderPageBody(page, photoCache)}
        </div>
      </section>`,
    )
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
      top: 15mm;
      left: 15mm;
      width: 124mm;
      height: 186mm;
      display: flex;
      flex-direction: column;
      z-index: 2;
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
      height: 82mm;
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
    }
    .dual-stack {
      display: flex;
      flex-direction: column;
      gap: 4mm;
      flex: 1;
    }
    .dual-slot {
      flex: 1;
      display: flex;
      flex-direction: column;
      background: #FFFFFF;
      border: 0.3mm solid #E5DDD0;
      border-radius: 2.8mm;
      padding: 2.8mm;
      gap: 2.2mm;
    }
    .dual-photo-box {
      width: 100%;
      height: 46mm;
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

async function loadMagazineBundle(harnessDir, workDir) {
  const req = createRequire(path.join(harnessDir, 'package.json'));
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
  return mod.buildMonthlyMagazine16p();
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  fs.mkdirSync(path.dirname(opts.outPdf), {recursive: true});
  const workDir = fs.mkdtempSync('/tmp/gahwa-pod-pdf-');
  const userDataDir = `/tmp/pw-gahwa-stagec-${process.pid}`;
  let context;

  try {
    const bundle = await loadMagazineBundle(opts.harnessDir, workDir);
    if (!bundle.copyAudit.passed) {
      throw new Error(`POD 카피 감사 실패: ${JSON.stringify(bundle.copyAudit)}`);
    }
    const invalidQrs = bundle.qrVerification.filter(q => !q.valid);
    if (invalidQrs.length > 0) {
      throw new Error(`POD QR 매트릭스 검증 실패: ${JSON.stringify(invalidQrs)}`);
    }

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

    // [M-2] 표준 PDF TrimBox (148×210mm) 및 BleedBox (154×216mm) 설정
    execFileSync('python3', ['-c', PYTHON_SET_TRIM_BLEED_BOX, opts.outPdf], {encoding: 'utf8'});

    const stat = fs.statSync(opts.outPdf);
    console.log(
      JSON.stringify(
        {
          ok: true,
          outPdf: opts.outPdf,
          proofGuides: opts.proofGuides,
          sizeBytes: stat.size,
          pages: bundle.document.pages.length,
          qrCount: bundle.qrVerification.length,
          boxes: {
            mediaBoxPt: `${bundle.spec.pageWidthPt}x${bundle.spec.pageHeightPt}`,
            trimBoxPt: '8.50,8.50,428.03,603.78 (148x210mm)',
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
