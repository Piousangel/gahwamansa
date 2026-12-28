#!/usr/bin/env node
/**
 * Stage B 10장 실구동 PNG 캡처 (390x844 @2x 9장 + 1440x960 @2x 16쪽 펼침면 1장) + DOM/QR 자동 감사 스크립트.
 * - 가짜 정적 목업 HTML 없이 app/src 실제 컴포넌트·데이터·magazineLayoutEngine·qrMatrix·실사 JPG 에셋을
 *   esbuild + React-DOM 으로 마운트하고 site/v/index.html 은 로컬 HTTP 서버로 직접 띄워 Playwright로 캡처한다.
 * - 사용법:
 *   node scripts/capture-stage-b.mjs --out-dir <출력경로> [--harness-dir /tmp/gahwa-stageb-harness]
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const opts = {
    outDir: '/Users/hyunseok/.orca/bots/bot-6/reports/stage-b-1229/gahwa/captures',
    harnessDir: '/tmp/gahwa-stageb-harness',
    onlyScreen: null,
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
      '/Users/hyunseok/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--out-dir' && argv[i + 1]) {
      opts.outDir = path.resolve(argv[++i]);
    } else if (a === '--harness-dir' && argv[i + 1]) {
      opts.harnessDir = path.resolve(argv[++i]);
    } else if (a === '--only-screen' && argv[i + 1]) {
      opts.onlyScreen = argv[++i];
    } else if (a === '--executable-path' && argv[i + 1]) {
      opts.executablePath = argv[++i];
    }
  }
  return opts;
}

const RN_SHIM_CODE = `
import React from 'react';

function flattenStyle(style) {
  if (!style) return {};
  if (Array.isArray(style)) {
    return Object.assign({}, ...style.map(flattenStyle));
  }
  return typeof style === 'object' ? style : {};
}

function toCss(style, defaults = {}) {
  const s = Object.assign({}, defaults, flattenStyle(style));
  const out = {};
  const pxKeys = new Set([
    'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight',
    'padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
    'margin', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
    'gap', 'rowGap', 'columnGap', 'borderRadius', 'borderWidth', 'borderTopWidth',
    'borderBottomWidth', 'borderLeftWidth', 'borderRightWidth', 'fontSize',
    'lineHeight', 'letterSpacing', 'top', 'left', 'right', 'bottom',
  ]);
  for (const [k, v] of Object.entries(s)) {
    if (v === undefined || v === null) continue;
    if (k === 'paddingHorizontal') {
      out.paddingLeft = typeof v === 'number' ? v + 'px' : v;
      out.paddingRight = typeof v === 'number' ? v + 'px' : v;
    } else if (k === 'paddingVertical') {
      out.paddingTop = typeof v === 'number' ? v + 'px' : v;
      out.paddingBottom = typeof v === 'number' ? v + 'px' : v;
    } else if (k === 'marginHorizontal') {
      out.marginLeft = typeof v === 'number' ? v + 'px' : v;
      out.marginRight = typeof v === 'number' ? v + 'px' : v;
    } else if (k === 'marginVertical') {
      out.marginTop = typeof v === 'number' ? v + 'px' : v;
      out.marginBottom = typeof v === 'number' ? v + 'px' : v;
    } else if (k === 'fontVariant' && Array.isArray(v)) {
      if (v.includes('tabular-nums')) out.fontVariantNumeric = 'tabular-nums';
    } else if (k === 'textAlignVertical') {
      // ignore RN Android prop
    } else if (k === 'resizeMode') {
      out.objectFit = v === 'contain' ? 'contain' : 'cover';
    } else if (pxKeys.has(k) && typeof v === 'number') {
      out[k] = v + 'px';
    } else {
      out[k] = v;
    }
  }
  if (
    (out.borderWidth || out.borderTopWidth || out.borderBottomWidth || out.borderLeftWidth || out.borderRightWidth) &&
    !out.borderStyle
  ) {
    out.borderStyle = 'solid';
  }
  return out;
}

export const Platform = {OS: 'web', select: obj => obj.web ?? obj.default ?? obj.ios};
export const NativeModules = {};
export const TurboModuleRegistry = {get: () => null, getEnforcing: () => ({})};
export const AppState = {currentState: 'active', addEventListener: () => ({remove: () => {}})};
export const Linking = {openURL: async () => true, canOpenURL: async () => false};
export const AccessibilityInfo = {
  isScreenReaderEnabled: async () => false,
  isReduceMotionEnabled: async () => false,
  announceForAccessibility: () => {},
};
export const useWindowDimensions = () => ({width: 390, height: 844, scale: 2, fontScale: 1});
export const PermissionsAndroid = {PERMISSIONS: {}, RESULTS: {GRANTED: 'granted'}, check: async () => true, request: async () => 'granted'};
export const StyleSheet = {create: obj => obj, flatten: flattenStyle};

export function View({style, testID, accessibilityRole, accessibilityLabel, children}) {
  return React.createElement(
    'div',
    {
      'data-testid': testID,
      role: accessibilityRole === 'image' ? 'img' : accessibilityRole,
      'aria-label': accessibilityLabel,
      style: toCss(style, {display: 'flex', flexDirection: 'column', boxSizing: 'border-box'}),
    },
    children,
  );
}

export function ScrollView({style, contentContainerStyle, testID, children}) {
  return React.createElement(
    'div',
    {
      'data-testid': testID,
      style: toCss(style, {overflowY: 'auto', display: 'flex', flexDirection: 'column', boxSizing: 'border-box'}),
    },
    React.createElement(
      'div',
      {
        style: toCss(contentContainerStyle, {display: 'flex', flexDirection: 'column', boxSizing: 'border-box'}),
      },
      children,
    ),
  );
}

export function Text({style, testID, accessibilityRole, children}) {
  const tag = accessibilityRole === 'header' ? 'h2' : 'span';
  return React.createElement(
    tag,
    {
      'data-testid': testID,
      style: toCss(style, {margin: 0, wordBreak: 'keep-all', display: 'block'}),
    },
    children,
  );
}

export function Pressable({style, onPress, disabled, testID, accessibilityLabel, accessibilityRole, children}) {
  const resolved = typeof style === 'function' ? style({pressed: false}) : style;
  return React.createElement(
    'button',
    {
      type: 'button',
      'data-testid': testID,
      disabled,
      role: accessibilityRole || 'button',
      'aria-label': accessibilityLabel,
      onClick: disabled ? undefined : onPress,
      style: toCss(resolved, {
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
        backgroundColor: 'transparent',
        borderWidth: 0,
        borderStyle: 'solid',
        borderColor: 'transparent',
        padding: 0,
        margin: 0,
        cursor: disabled ? 'default' : 'pointer',
        appearance: 'none',
      }),
    },
    children,
  );
}

export function Image({source, style, resizeMode, accessibilityLabel}) {
  const src = typeof source === 'string' ? source : source?.uri ?? source?.default ?? '';
  return React.createElement('img', {
    src,
    alt: accessibilityLabel || '',
    style: toCss(style, {display: 'block', objectFit: resizeMode === 'contain' ? 'contain' : 'cover'}),
  });
}

export function TextInput({value, onChangeText, style, multiline, testID, accessibilityLabel}) {
  const tag = multiline ? 'textarea' : 'input';
  return React.createElement(tag, {
    'data-testid': testID,
    'aria-label': accessibilityLabel,
    rows: multiline ? 5 : undefined,
    value: value ?? '',
    onChange: e => onChangeText?.(e.target.value),
    style: toCss(style, {width: '100%', boxSizing: 'border-box', resize: 'none'}),
  });
}

export function Modal({visible, children}) {
  if (!visible) return null;
  return React.createElement(
    'div',
    {style: {position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', flexDirection: 'column'}},
    children,
  );
}
`;

const SVG_SHIM_CODE = `
import React from 'react';
export default function Svg({children, ...props}) { return React.createElement('svg', props, children); }
export function Path(props) { return React.createElement('path', props); }
export function Circle(props) { return React.createElement('circle', props); }
export function Rect(props) { return React.createElement('rect', props); }
export function Line(props) { return React.createElement('line', props); }
export function Polyline(props) { return React.createElement('polyline', props); }
`;

const ENTRY_CODE = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {ParentLivingFrameScreen} from '${path.join(ROOT, 'app/src/features/frame/ParentLivingFrameScreen.tsx')}';
import {StandByDeskFrameView} from '${path.join(ROOT, 'app/src/features/frame/StandByDeskFrameView.tsx')}';
import {SafeVoiceReplyScreen} from '${path.join(ROOT, 'app/src/features/frame/SafeVoiceReplyScreen.tsx')}';
import {SundayInterviewScreen} from '${path.join(ROOT, 'app/src/features/interview/SundayInterviewScreen.tsx')}';
import {ChildHome} from '${path.join(ROOT, 'app/src/features/home/ChildHome.tsx')}';
import {ChildDialectPolishSheet} from '${path.join(ROOT, 'app/src/features/home/ChildDialectPolishSheet.tsx')}';
import {ChildAlbumScreen} from '${path.join(ROOT, 'app/src/features/home/ChildAlbumScreen.tsx')}';
import {ChildPrintStoreScreen} from '${path.join(ROOT, 'app/src/features/home/ChildPrintStoreScreen.tsx')}';
import {MagazineSpreadCanvas} from '${path.join(ROOT, 'app/src/ui/stageA/MagazineSpreadModal.tsx')}';
import {
  createDefaultMonthlyMagazine,
  groupMagazineSpreads,
} from '${path.join(ROOT, 'app/src/features/print/magazineLayoutEngine.ts')}';
import {verifyAndDecodeQrMatrix} from '${path.join(ROOT, 'app/src/features/print/qrMatrix.ts')}';
import {STAGE_A_LIVING_FRAME_ENTRIES} from '${path.join(ROOT, 'app/src/data/stageADemoData.ts')}';

const params = new URLSearchParams(window.location.search);
const screenId = params.get('screen') || '01';
const noop = () => {};

function SpreadPreviewApp() {
  const doc = createDefaultMonthlyMagazine();
  const spreads = groupMagazineSpreads(doc);
  const spread = spreads[1]; // 3-4쪽 (사진 2면 + 큰글씨 20pt 명조 + 스캔 가능한 실제 QR 코드)
  // 브라우저 런타임에서 QR 디코더 검증 결과를 window.__QR_AUDIT__에 노출
  const qrChecks = [];
  for (const page of [spread.left, spread.right]) {
    if (page.kind === 'photo_page') {
      for (const slot of page.slots) {
        if (slot.qr && slot.voiceUrl) {
          const decoded = verifyAndDecodeQrMatrix(slot.qr.modules);
          qrChecks.push({
            id: slot.id,
            expected: slot.voiceUrl,
            decoded: decoded.decodedText,
            valid: decoded.valid && decoded.decodedText === slot.voiceUrl,
            version: decoded.version,
          });
        }
      }
    }
  }
  window.__QR_AUDIT__ = {pageCount: doc.pages.length, totalQrCount: doc.qrUrls.length, spreadChecks: qrChecks};

  return React.createElement(
    'div',
    {style: {padding: '28px 36px', background: '#FAF7F2', minHeight: '960px', display: 'flex', flexDirection: 'column', justifyContent: 'center'}},
    React.createElement(MagazineSpreadCanvas, {
      spread,
      document: doc,
      sideBySide: true,
      qrSize: 150,
    }),
  );
}

function App() {
  switch (screenId) {
    case '01':
      return React.createElement(ParentLivingFrameScreen, {
        onOpenStandBy: noop,
        onOpenVoiceReply: noop,
        onOpenSundayInterview: noop,
        onOpenSettings: noop,
      });
    case '02':
      return React.createElement(StandByDeskFrameView, {
        initialControlsOpen: true,
        initialSlowClear: true,
        clockLabel: '오전 9:12',
        onExitStandBy: noop,
      });
    case '03':
      return React.createElement(SafeVoiceReplyScreen, {
        entry: STAGE_A_LIVING_FRAME_ENTRIES[0],
        initialStep: 'preview',
        initialRecordedSec: 6,
        onBack: noop,
      });
    case '04':
      return React.createElement(SundayInterviewScreen, {
        initialWeek: 1,
        initialRecordState: 'recorded',
        initialDurationSec: 48,
        onBack: noop,
        onOpenArchive: noop,
      });
    case '05':
      return React.createElement(ChildHome, {
        presenceState: 'active',
        showStandaloneTabs: true,
        onOpenSettings: noop,
      });
    case '06':
      return React.createElement(ChildDialectPolishSheet, {
        visible: true,
        standalone: true,
        initialSlowClear: true,
        onClose: noop,
      });
    case '07':
      return React.createElement(ChildAlbumScreen, {
        showStandaloneTabs: true,
        onOpenSettings: noop,
        onOpenTerms: noop,
        onOpenPrivacy: noop,
      });
    case '09':
      return React.createElement(ChildPrintStoreScreen, {
        recordedStoryCount: 12,
        showStandaloneTabs: true,
      });
    case 'spread':
      return React.createElement(SpreadPreviewApp);
    default:
      return React.createElement('div', null, 'Unknown screen');
  }
}

const rootEl = document.getElementById('root');
createRoot(rootEl).render(React.createElement(App));
`;

const SCREENS = [
  {id: '01', file: '01-parent-living-frame.png', urlPath: '/harness.html?screen=01', isParent: true, viewport: {width: 390, height: 844}},
  {id: '02', file: '02-parent-standby-hearing.png', urlPath: '/harness.html?screen=02', isParent: true, viewport: {width: 390, height: 844}},
  {id: '03', file: '03-parent-safe-voice-reply.png', urlPath: '/harness.html?screen=03', isParent: true, viewport: {width: 390, height: 844}},
  {id: '04', file: '04-sunday-52-interview.png', urlPath: '/harness.html?screen=04', isParent: true, viewport: {width: 390, height: 844}},
  {id: '05', file: '05-child-6tier-relay.png', urlPath: '/harness.html?screen=05', isParent: false, viewport: {width: 390, height: 844}},
  {id: '06', file: '06-child-dialect-polish.png', urlPath: '/harness.html?screen=06', isParent: false, viewport: {width: 390, height: 844}},
  {id: '07', file: '07-child-album-digital-pass.png', urlPath: '/harness.html?screen=07', isParent: false, viewport: {width: 390, height: 844}},
  {id: '08', file: '08-zero-install-web-postcard.png', urlPath: '/site/v/index.html', isParent: true, viewport: {width: 390, height: 844}},
  {id: '09', file: '09-print-magazine-autobiography.png', urlPath: '/harness.html?screen=09', isParent: false, isPrint: true, viewport: {width: 390, height: 844}},
  {id: '10', file: 'magazine-spread-16p-preview.png', urlPath: '/harness.html?screen=spread', isParent: false, isPrint: true, isSpread: true, viewport: {width: 1440, height: 960}},
];

async function buildBundle(harnessDir, workDir) {
  const req = createRequire(path.join(harnessDir, 'package.json'));
  const esbuild = req('esbuild');
  const reactPath = req.resolve('react');
  const reactJsxPath = req.resolve('react/jsx-runtime');
  const reactJsxDevPath = req.resolve('react/jsx-dev-runtime');
  const reactDomClientPath = req.resolve('react-dom/client');

  const rnShimPath = path.join(workDir, 'rn-shim.tsx');
  const svgShimPath = path.join(workDir, 'svg-shim.tsx');
  const entryPath = path.join(workDir, 'entry.tsx');
  fs.writeFileSync(rnShimPath, RN_SHIM_CODE);
  fs.writeFileSync(svgShimPath, SVG_SHIM_CODE);
  fs.writeFileSync(entryPath, ENTRY_CODE);

  const outJs = path.join(workDir, 'bundle.js');
  await esbuild.build({
    entryPoints: [entryPath],
    bundle: true,
    format: 'iife',
    outfile: outJs,
    loader: {'.jpg': 'dataurl', '.png': 'dataurl'},
    define: {'process.env.NODE_ENV': '"production"'},
    plugins: [
      {
        name: 'stage-b-web-alias',
        setup(build) {
          build.onResolve({filter: /^react-native$/}, () => ({path: rnShimPath}));
          build.onResolve({filter: /^react-native-svg$/}, () => ({path: svgShimPath}));
          build.onResolve({filter: /^react$/}, () => ({path: reactPath}));
          build.onResolve({filter: /^react\/jsx-runtime$/}, () => ({path: reactJsxPath}));
          build.onResolve({filter: /^react\/jsx-dev-runtime$/}, () => ({path: reactJsxDevPath}));
          build.onResolve({filter: /^react-dom\/client$/}, () => ({path: reactDomClientPath}));
          build.onResolve({filter: /^react-native-sound$/}, () => ({path: path.join(workDir, 'noop-sound.js')}));
          build.onResolve({filter: /^react-native-volume-manager$/}, () => ({path: path.join(workDir, 'noop-vol.js')}));
          build.onResolve({filter: /^@mhpdev\/react-native-speech$/}, () => ({path: path.join(workDir, 'noop-speech.js')}));
          build.onResolve({filter: /^@react-native-async-storage\/async-storage$/}, () => ({path: path.join(workDir, 'noop-storage.js')}));
        },
      },
    ],
  });
  return outJs;
}

function startStaticServer(workDir) {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.css': 'text/css; charset=utf-8',
  };
  const server = http.createServer((req, res) => {
    const cleanUrl = (req.url || '/').split('?')[0];
    let filePath;
    if (cleanUrl === '/harness.html' || cleanUrl === '/bundle.js') {
      filePath = path.join(workDir, cleanUrl.slice(1));
    } else if (cleanUrl.startsWith('/site/')) {
      filePath = path.join(ROOT, cleanUrl.slice(1));
    } else {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      res.writeHead(404);
      res.end('Missing file');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {'Content-Type': mime[ext] || 'application/octet-stream'});
    fs.createReadStream(filePath).pipe(res);
  });
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({server, port: addr.port});
    });
  });
}

async function runDomAudit(page, spec) {
  return page.evaluate(({isParent, isPrint}) => {
    function parseRgb(str) {
      const m = str && str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/);
      if (!m) return null;
      return {r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4]};
    }
    function lum({r, g, b}) {
      const [sr, sg, sb] = [r, g, b].map(v => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * sr + 0.7152 * sg + 0.0722 * sb;
    }
    function ratio(fg, bg) {
      const l1 = lum(fg);
      const l2 = lum(bg);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
    function effectiveBg(el) {
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const c = parseRgb(getComputedStyle(cur).backgroundColor);
        if (c && c.a > 0.9) return c;
        cur = cur.parentElement;
      }
      return parseRgb(getComputedStyle(document.body).backgroundColor) || {r: 250, g: 247, b: 242, a: 1};
    }

    const overflowX = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
    const bodyText = document.body.innerText || '';
    const baseForbidden = /치매|감시|효도|테스트|수고했어요|응원해요|파일럿|프리뷰|무신호\s*예시|단일\s*통합\s*액자|댓글\s*갈등/;
    const parentForbidden = /39\.0°C|스피커폰|1탭으로|전\s*가족\s*평생\s*무료|목소리\s*QR/;
    const forbiddenHits = [];
    if (baseForbidden.test(bodyText)) forbiddenHits.push('base-forbidden');
    if (isParent && parentForbidden.test(bodyText)) forbiddenHits.push('parent-forbidden');
    if (isPrint && /구독/.test(bodyText)) forbiddenHits.push('print-gudok');
    if (/[가-힣][^\n]*!/.test(bodyText)) forbiddenHits.push('korean-exclamation');

    let minFontPx = 999;
    let minContrast = 999;
    let minContrastSample = '';
    const imgs = [...document.querySelectorAll('img')].map(img => img.getBoundingClientRect());
    let textOverlayOnPhoto = 0;

    for (const el of document.querySelectorAll('h1,h2,h3,p,span,a,button,div,label')) {
      const directText = [...el.childNodes]
        .filter(n => n.nodeType === 3 && n.textContent.trim().length > 0)
        .map(n => n.textContent.trim())
        .join(' ');
      if (!directText) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const cs = getComputedStyle(el);
      const fsPx = parseFloat(cs.fontSize);
      if (fsPx > 0 && fsPx < minFontPx) minFontPx = fsPx;

      const fg = parseRgb(cs.color);
      const bg = effectiveBg(el);
      if (fg && bg) {
        const cr = ratio(fg, bg);
        if (cr < minContrast) {
          minContrast = cr;
          minContrastSample = `${directText.slice(0, 24)} (${cr.toFixed(2)}:1)`;
        }
      }

      for (const ir of imgs) {
        const overlapX = Math.max(0, Math.min(rect.right, ir.right) - Math.max(rect.left, ir.left));
        const overlapY = Math.max(0, Math.min(rect.bottom, ir.bottom) - Math.max(rect.top, ir.top));
        if (overlapX > 4 && overlapY > 4) {
          textOverlayOnPhoto += 1;
        }
      }
    }

    let minTouchPx = 999;
    for (const btn of document.querySelectorAll('button,a')) {
      const rect = btn.getBoundingClientRect();
      if (rect.height > 0 && rect.height < minTouchPx) {
        minTouchPx = rect.height;
      }
    }

    return {
      overflowX,
      minFontPx: minFontPx === 999 ? 0 : Number(minFontPx.toFixed(1)),
      minTouchPx: minTouchPx === 999 ? 0 : Number(minTouchPx.toFixed(1)),
      minContrast: minContrast === 999 ? 0 : Number(minContrast.toFixed(2)),
      minContrastSample,
      textOverlayOnPhoto,
      forbiddenHits,
      imgCount: imgs.length,
      qrAudit: window.__QR_AUDIT__ || null,
    };
  }, {isParent: spec.isParent, isPrint: Boolean(spec.isPrint)});
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  fs.mkdirSync(opts.outDir, {recursive: true});
  const workDir = fs.mkdtempSync('/tmp/gahwa-stageb-build-');
  const userDataDir = `/tmp/pw-gahwa-stageb-${process.pid}`;
  fs.writeFileSync(path.join(workDir, 'noop-sound.js'), 'module.exports = function Sound() {};');
  fs.writeFileSync(
    path.join(workDir, 'noop-vol.js'),
    'module.exports = { getRingerMode: async () => 2, getVolume: async () => ({volume: 1}), addRingerListener: () => ({remove(){}}), removeRingerListener: () => {} };',
  );
  fs.writeFileSync(
    path.join(workDir, 'noop-speech.js'),
    'module.exports = { default: { speak: async () => {}, stop: async () => {}, getAvailableVoices: async () => [], onStart: () => ({remove(){}}), onFinish: () => ({remove(){}}) } };',
  );
  fs.writeFileSync(
    path.join(workDir, 'noop-storage.js'),
    'module.exports = { default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } };',
  );
  fs.writeFileSync(
    path.join(workDir, 'harness.html'),
    `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><style>html,body,#root{margin:0;padding:0;min-height:100vh;width:100%;background:#FAF7F2;overflow-x:hidden;}*{box-sizing:border-box;}</style></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>`,
  );

  let server;
  let context;
  try {
    await buildBundle(opts.harnessDir, workDir);
    const srv = await startStaticServer(workDir);
    server = srv.server;
    const req = createRequire(path.join(opts.harnessDir, 'package.json'));
    const {chromium} = req('playwright');
    const launchOpts = {
      headless: true,
      viewport: {width: 390, height: 844},
      deviceScaleFactor: 2,
      args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
    };
    if (opts.executablePath && fs.existsSync(opts.executablePath)) {
      launchOpts.executablePath = opts.executablePath;
    }
    context = await chromium.launchPersistentContext(userDataDir, launchOpts);
    const page = context.pages()[0] || (await context.newPage());
    const report = [];

    const targetScreens = opts.onlyScreen
      ? SCREENS.filter(s => s.id === opts.onlyScreen || s.file === opts.onlyScreen)
      : SCREENS;

    for (const spec of targetScreens) {
      await page.setViewportSize(spec.viewport);
      await page.goto(`http://127.0.0.1:${srv.port}${spec.urlPath}`, {waitUntil: 'networkidle'});
      await page.evaluate(() => document.fonts && document.fonts.ready);
      await page.waitForTimeout(160);
      const outPath = path.join(opts.outDir, spec.file);
      await page.screenshot({path: outPath, fullPage: !spec.isSpread});
      const audit = await runDomAudit(page, spec);
      report.push({id: spec.id, file: spec.file, ...audit});
      console.log(`[CAPTURE ${spec.id}] ${spec.file} | ${JSON.stringify(audit)}`);
    }

    if (!opts.onlyScreen) {
      fs.writeFileSync(path.join(opts.outDir, 'dom-audit.json'), JSON.stringify(report, null, 2));
    }
    const failed = report.filter(
      r =>
        r.overflowX > 0 ||
        r.textOverlayOnPhoto > 0 ||
        r.forbiddenHits.length > 0 ||
        r.minContrast < 8.77 ||
        (SCREENS.find(s => s.id === r.id)?.isParent && r.minFontPx < 20) ||
        (r.qrAudit && !r.qrAudit.spreadChecks.every(c => c.valid)),
    );
    if (failed.length > 0) {
      console.error('[CAPTURE AUDIT FAIL]', JSON.stringify(failed, null, 2));
      process.exitCode = 1;
    }
  } finally {
    if (context) {
      await context.close().catch(() => {});
    }
    if (server) {
      server.close();
    }
    fs.rmSync(workDir, {recursive: true, force: true});
    fs.rmSync(userDataDir, {recursive: true, force: true});
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
