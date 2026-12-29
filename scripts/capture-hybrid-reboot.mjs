#!/usr/bin/env node
/**
 * 가화만사성 하이브리드 Gate 0 (안 B 본체 + 안 A 야간 OLED) 실구동 390x844 @2x 캡처 6장 + DOM/폰트/명암비 자동 감사.
 * - app/src 실제 컴포넌트·토큰·만년필 커스텀 SVG·로컬 SIL-OFL 폰트(app/assets/fonts/)·신규 정본 에셋을
 *   esbuild + React-DOM 으로 직접 마운트해 Playwright로 실구동 캡처한다.
 * - 외부 네트워크 요청 0건, 시스템 폴백 폰트 0건, 1px 폼 박스 0건, 사진 오버레이 0건, WCAG AAA >= 8.5:1 실측.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const opts = {
    outDir: '/Users/hyunseok/.orca/bots/bot-6/reports/gahwa-hybrid-reboot-1229/captures',
    harnessDir: '/tmp/gahwa-stageb-harness',
    userDataDir: `/tmp/pw-gahwa-hybrid-${process.pid}`,
    executablePath:
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
      '/Users/hyunseok/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--out-dir' && argv[i + 1]) opts.outDir = path.resolve(argv[++i]);
    else if (a === '--harness-dir' && argv[i + 1]) opts.harnessDir = path.resolve(argv[++i]);
    else if (a === '--user-data-dir' && argv[i + 1]) opts.userDataDir = path.resolve(argv[++i]);
    else if (a === '--executable-path' && argv[i + 1]) opts.executablePath = argv[++i];
  }
  return opts;
}

const RN_SHIM_CODE = `
import React, {useEffect, useRef} from 'react';

function unwrapAnim(v) {
  if (v && typeof v === 'object' && '__animValue' in v) {
    return v.__animValue;
  }
  return v;
}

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
  for (const [k, rawV] of Object.entries(s)) {
    const v = unwrapAnim(rawV);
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
    } else if (k === 'transform' && Array.isArray(v)) {
      const parts = v.map(item => {
        if (item.translateY !== undefined) return 'translateY(' + unwrapAnim(item.translateY) + 'px)';
        if (item.translateX !== undefined) return 'translateX(' + unwrapAnim(item.translateX) + 'px)';
        if (item.scale !== undefined) return 'scale(' + unwrapAnim(item.scale) + ')';
        return '';
      }).filter(Boolean);
      if (parts.length) out.transform = parts.join(' ');
    } else if (k === 'textAlignVertical' || k === 'elevation') {
      // RN Android specific
    } else if (k === 'resizeMode') {
      out.objectFit = v === 'contain' ? 'contain' : 'cover';
    } else if (pxKeys.has(k) && typeof v === 'number') {
      out[k] = v + 'px';
    } else {
      out[k] = v;
    }
  }
  if (out.flex !== undefined && out.minHeight === undefined) {
    out.minHeight = '0px';
  }
  if (
    (out.borderWidth && out.borderWidth !== '0px') ||
    (out.borderTopWidth && out.borderTopWidth !== '0px') ||
    (out.borderBottomWidth && out.borderBottomWidth !== '0px') ||
    (out.borderLeftWidth && out.borderLeftWidth !== '0px') ||
    (out.borderRightWidth && out.borderRightWidth !== '0px')
  ) {
    if (!out.borderStyle) out.borderStyle = 'solid';
  }
  return out;
}

class AnimValue {
  constructor(initial) {
    this.__animValue = initial;
    this.__listeners = new Set();
  }
  setValue(v) {
    this.__animValue = v;
    this.__listeners.forEach(fn => fn(v));
  }
  __subscribe(fn) {
    this.__listeners.add(fn);
    return () => this.__listeners.delete(fn);
  }
  interpolate({outputRange}) {
    return outputRange[outputRange.length - 1];
  }
}

export const Animated = {
  Value: AnimValue,
  View: React.forwardRef(function AnimatedView(props, ref) {
    const [, bump] = React.useState(0);
    React.useEffect(() => {
      const flat = flattenStyle(props.style);
      const unsubs = [];
      for (const v of Object.values(flat)) {
        if (v && typeof v === 'object' && typeof v.__subscribe === 'function') {
          unsubs.push(v.__subscribe(() => bump(n => n + 1)));
        }
      }
      return () => unsubs.forEach(u => u());
    }, [props.style]);
    return React.createElement(View, Object.assign({}, props, {ref}));
  }),
  timing: (val, cfg) => ({
    start: cb => {
      val.setValue(cfg.toValue);
      if (cb) cb({finished: true});
    },
  }),
  parallel: anims => ({
    start: cb => {
      anims.forEach(a => a.start());
      if (cb) cb({finished: true});
    },
  }),
};

export const Easing = {bezier: () => x => x};
export const Platform = {OS: 'web', Version: 34, select: obj => obj.web ?? obj.default ?? obj.ios};
export const I18nManager = {isRTL: false, getConstants: () => ({isRTL: false})};
export const BackHandler = {addEventListener: () => ({remove: () => {}}), exitApp: () => {}};
export const NativeModules = {};
export const TurboModuleRegistry = {get: () => null, getEnforcing: () => ({})};
export const DeviceEventEmitter = {addListener: () => ({remove: () => {}}), emit: () => {}};
export const AppState = {currentState: 'active', addEventListener: () => ({remove: () => {}})};
export const Linking = {openURL: async () => true, canOpenURL: async () => false};
export const Keyboard = {addListener: () => ({remove: () => {}}), dismiss: () => {}};
export const AccessibilityInfo = {
  isScreenReaderEnabled: async () => false,
  isReduceMotionEnabled: async () => true,
  announceForAccessibility: () => {},
  setAccessibilityFocus: () => {},
  addEventListener: () => ({remove: () => {}}),
};
export const findNodeHandle = () => null;
export const Dimensions = {
  get: () => ({width: 390, height: 844, scale: 2, fontScale: 1}),
  addEventListener: () => ({remove: () => {}}),
};
export const useWindowDimensions = () => ({width: 390, height: 844, scale: 2, fontScale: 1});
export const PermissionsAndroid = {PERMISSIONS: {}, RESULTS: {GRANTED: 'granted'}, check: async () => true, request: async () => 'granted'};
export const StyleSheet = {create: obj => obj, flatten: flattenStyle};

export const View = React.forwardRef(function View({style, testID, accessibilityRole, accessibilityLabel, onLayout, children}, ref) {
  const localRef = useRef(null);
  useEffect(() => {
    const el = localRef.current;
    if (el && onLayout) {
      const r = el.getBoundingClientRect();
      onLayout({nativeEvent: {layout: {x: r.left, y: r.top, width: r.width || 342, height: r.height || 240}}});
    }
  }, []);
  return React.createElement(
    'div',
    {
      ref: node => {
        localRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      'data-testid': testID,
      role: accessibilityRole === 'image' ? 'img' : accessibilityRole,
      'aria-label': accessibilityLabel,
      style: toCss(style, {display: 'flex', flexDirection: 'column', boxSizing: 'border-box'}),
    },
    children,
  );
});

export function KeyboardAvoidingView({style, children}) {
  return React.createElement(
    'div',
    {style: toCss(style, {display: 'flex', flexDirection: 'column', flex: 1, height: '100%', boxSizing: 'border-box'})},
    children,
  );
}

export const ScrollView = React.forwardRef(function ScrollView({style, contentContainerStyle, testID, children}, ref) {
  return React.createElement(
    'div',
    {
      ref,
      'data-testid': testID,
      style: toCss(style, {overflowY: 'auto', minHeight: 0, display: 'flex', flexDirection: 'column', boxSizing: 'border-box'}),
    },
    React.createElement(
      'div',
      {
        style: toCss(contentContainerStyle, {display: 'flex', flexDirection: 'column', boxSizing: 'border-box'}),
      },
      children,
    ),
  );
});

export function Text({style, testID, accessibilityRole, children}) {
  const tag = accessibilityRole === 'header' ? 'h2' : 'span';
  return React.createElement(
    tag,
    {
      'data-testid': testID,
      style: toCss(style, {margin: 0, wordBreak: 'keep-all', display: 'block', whiteSpace: 'pre-line'}),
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
        borderStyle: 'none',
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

export function Image({source, style, resizeMode, accessibilityLabel, testID, onLoad}) {
  const src = typeof source === 'string' ? source : source?.uri ?? source?.default ?? '';
  return React.createElement('img', {
    'data-testid': testID,
    src,
    alt: accessibilityLabel || '',
    onLoad,
    style: toCss(style, {display: 'block', objectFit: resizeMode === 'contain' ? 'contain' : 'cover'}),
  });
}
Image.resolveAssetSource = source => ({uri: typeof source === 'string' ? source : ''});

export function TextInput({value, onChangeText, style, multiline, testID, accessibilityLabel}) {
  const tag = multiline ? 'textarea' : 'input';
  return React.createElement(tag, {
    'data-testid': testID,
    'aria-label': accessibilityLabel,
    rows: multiline ? 5 : undefined,
    value: value ?? '',
    onChange: e => onChangeText?.(e.target.value),
    style: toCss(style, {width: '100%', boxSizing: 'border-box', resize: 'none', border: 'none', outline: 'none'}),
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
export function Defs({children, ...props}) { return React.createElement('defs', props, children); }
export function LinearGradient({children, ...props}) { return React.createElement('linearGradient', props, children); }
export function Stop(props) { return React.createElement('stop', props); }
`;

const SAFE_AREA_SHIM = `
import React from 'react';
export const useSafeAreaInsets = () => ({top: 20, bottom: 18, left: 0, right: 0});
export const SafeAreaProvider = ({children}) => React.createElement(React.Fragment, null, children);
export const initialWindowMetrics = {insets: {top: 20, bottom: 18, left: 0, right: 0}, frame: {x: 0, y: 0, width: 390, height: 844}};
`;

const BOTTOM_TABS_SHIM = `
import React from 'react';
export const BottomTabBarHeightContext = React.createContext(undefined);
`;

const ENTRY_CODE = `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {finishFlight, kickBoot} from '${path.join(ROOT, 'app/src/app/splash.ts')}';
import {RoleSelect} from '${path.join(ROOT, 'app/src/features/link/RoleSelect.tsx')}';
import {ParentLivingFrameScreen} from '${path.join(ROOT, 'app/src/features/frame/ParentLivingFrameScreen.tsx')}';
import {StandByDeskFrameView} from '${path.join(ROOT, 'app/src/features/frame/StandByDeskFrameView.tsx')}';
import {ChildHome} from '${path.join(ROOT, 'app/src/features/home/ChildHome.tsx')}';
import {ChildAlbumScreen} from '${path.join(ROOT, 'app/src/features/home/ChildAlbumScreen.tsx')}';
import {ChildPrintStoreScreen} from '${path.join(ROOT, 'app/src/features/home/ChildPrintStoreScreen.tsx')}';

kickBoot();
finishFlight();

const params = new URLSearchParams(window.location.search);
const screenId = params.get('screen') || '01';
const noop = () => {};

function App() {
  switch (screenId) {
    case '01':
      return React.createElement(RoleSelect, {
        onChoose: noop,
        onExplore: noop,
      });
    case '02':
      return React.createElement(ParentLivingFrameScreen, {
        initialIndex: 0,
        onOpenStandBy: noop,
        onOpenVoiceReply: noop,
        onOpenSundayInterview: noop,
        onOpenSettings: noop,
      });
    case '03':
      return React.createElement(StandByDeskFrameView, {
        initialIndex: 1,
        initialControlsOpen: true,
        initialSlowClear: true,
        clockLabel: '오후 11:20',
        onExitStandBy: noop,
      });
    case '04':
      return React.createElement(ChildHome, {
        presenceState: 'active',
        showStandaloneTabs: true,
        onOpenSettings: noop,
      });
    case '05':
      return React.createElement(ChildAlbumScreen, {
        showStandaloneTabs: true,
        onOpenSettings: noop,
        onOpenTerms: noop,
        onOpenPrivacy: noop,
      });
    case '06':
      return React.createElement(ChildPrintStoreScreen, {
        recordedStoryCount: 12,
        collectedPhotoCount: 12,
        showStandaloneTabs: true,
        onBackToAlbum: noop,
        onOpenSettings: noop,
      });
    default:
      return React.createElement('div', null, 'Unknown screen');
  }
}

const rootEl = document.getElementById('root');
createRoot(rootEl).render(React.createElement(App));
`;

const SCREENS = [
  {id: '01', file: '01-onboarding-hybrid.png', urlPath: '/harness.html?screen=01', isLivingFrame: false, isPrint: false, fullPage: false, expectTabBar: false},
  {id: '02', file: '02-parent-living-frame-hybrid.png', urlPath: '/harness.html?screen=02', isLivingFrame: true, isPrint: false, fullPage: false, expectTabBar: false},
  {id: '03', file: '03-standby-oled-hybrid.png', urlPath: '/harness.html?screen=03', isLivingFrame: false, isPrint: false, fullPage: false, isOled: true, expectTabBar: false},
  {id: '04', file: '04-child-send-hybrid.png', urlPath: '/harness.html?screen=04', isLivingFrame: false, isPrint: false, fullPage: false, expectTabBar: true},
  {id: '04b', file: '04b-child-send-compose-hybrid.png', urlPath: '/harness.html?screen=04', isLivingFrame: false, isPrint: false, fullPage: false, scrollToBottom: true, expectTabBar: true},
  {id: '05', file: '05-child-album-hybrid.png', urlPath: '/harness.html?screen=05', isLivingFrame: false, isPrint: false, fullPage: false, expectTabBar: true},
  {id: '06', file: '06-child-magazine-hybrid.png', urlPath: '/harness.html?screen=06', isLivingFrame: false, isPrint: true, fullPage: false, expectTabBar: true},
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
  const safeAreaShimPath = path.join(workDir, 'safe-area-shim.tsx');
  const bottomTabsShimPath = path.join(workDir, 'bottom-tabs-shim.tsx');
  const entryPath = path.join(workDir, 'entry.tsx');

  fs.writeFileSync(rnShimPath, RN_SHIM_CODE);
  fs.writeFileSync(svgShimPath, SVG_SHIM_CODE);
  fs.writeFileSync(safeAreaShimPath, SAFE_AREA_SHIM);
  fs.writeFileSync(bottomTabsShimPath, BOTTOM_TABS_SHIM);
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
        name: 'hybrid-web-alias',
        setup(build) {
          build.onResolve({filter: /^react-native$/}, () => ({path: rnShimPath}));
          build.onResolve({filter: /^react-native-svg$/}, () => ({path: svgShimPath}));
          build.onResolve({filter: /^react-native-safe-area-context$/}, () => ({path: safeAreaShimPath}));
          build.onResolve({filter: /^@react-navigation\/bottom-tabs$/}, () => ({path: bottomTabsShimPath}));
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
  const fontsDir = path.join(ROOT, 'app/assets/fonts');
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.woff2': 'font/woff2',
    '.jpg': 'image/jpeg',
    '.png': 'image/png',
  };
  const server = http.createServer((req, res) => {
    const cleanUrl = (req.url || '/').split('?')[0];
    let filePath;
    if (cleanUrl === '/harness.html' || cleanUrl === '/bundle.js') {
      filePath = path.join(workDir, cleanUrl.slice(1));
    } else if (cleanUrl.startsWith('/fonts/')) {
      filePath = path.join(fontsDir, path.basename(cleanUrl));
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
  return page.evaluate(async ({isLivingFrame, isPrint, isOled, expectTabBar}) => {
    // Trigger loading of all 7 declared @font-face weights so document.fonts reflects full availability
    await Promise.all(
      [...document.fonts].map(f => f.load().catch(() => null)),
    );
    await document.fonts.ready;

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
      return isOled ? {r: 0, g: 0, b: 0, a: 1} : {r: 245, g: 239, b: 230, a: 1};
    }

    const fontFaces = [...document.fonts].map(f => ({
      family: f.family.replace(/['"]/g, ''),
      weight: String(f.weight),
      status: f.status,
    }));
    const fontsLoadedCount = fontFaces.filter(f => f.status === 'loaded').length;
    const loadedFamilies = [...new Set(fontFaces.filter(f => f.status === 'loaded').map(f => f.family))];

    const overflowX = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
    const bodyText = document.body.innerText || '';
    const forbiddenRe = /치매|감시|효도|테스트|수고했어요|응원해요/;
    const forbiddenHits = [];
    if (forbiddenRe.test(bodyText)) forbiddenHits.push('forbidden-word');
    if (/[가-힣][^\n]*!/.test(bodyText)) forbiddenHits.push('korean-exclamation');
    if (isPrint && /구독/.test(bodyText)) forbiddenHits.push('print-gudok');

    function visibleRect(el) {
      const r = el.getBoundingClientRect();
      let left = r.left;
      let top = r.top;
      let right = r.right;
      let bottom = r.bottom;
      let cur = el.parentElement;
      while (cur && cur.nodeType === 1) {
        const cs = getComputedStyle(cur);
        if (
          cs.overflow === 'hidden' ||
          cs.overflow === 'auto' ||
          cs.overflow === 'scroll' ||
          cs.overflowY === 'hidden' ||
          cs.overflowY === 'auto' ||
          cs.overflowY === 'scroll'
        ) {
          const cr = cur.getBoundingClientRect();
          left = Math.max(left, cr.left);
          top = Math.max(top, cr.top);
          right = Math.min(right, cr.right);
          bottom = Math.min(bottom, cr.bottom);
        }
        cur = cur.parentElement;
      }
      const width = Math.max(0, right - left);
      const height = Math.max(0, bottom - top);
      return {left, top, right, bottom, width, height};
    }

    const imgs = [...document.querySelectorAll('img')];
    const brokenImages = imgs.filter(img => !img.complete || img.naturalWidth === 0).length;
    const imgRects = imgs.map(img => visibleRect(img)).filter(r => r.width > 0 && r.height > 0);

    let heroPhotoHeightPx = 0;
    let heroPhotoViewportPct = 0;
    if (isLivingFrame) {
      const hero = document.querySelector('[data-testid="living-frame-photo"]');
      if (hero) {
        const hr = hero.getBoundingClientRect();
        heroPhotoHeightPx = Number(hr.height.toFixed(1));
        heroPhotoViewportPct = Number(((hr.height / 844) * 100).toFixed(2));
      }
    }

    let borderedFormBoxCount = 0;
    for (const el of document.querySelectorAll('div,button,section,input,textarea')) {
      const cs = getComputedStyle(el);
      const bw = [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth]
        .map(x => parseFloat(x) || 0);
      const bc = [cs.borderTopColor, cs.borderRightColor, cs.borderBottomColor, cs.borderLeftColor];
      const hasVisibleBorder = bw.some((w, idx) => {
        if (w <= 0) return false;
        const parsed = parseRgb(bc[idx]);
        return parsed && parsed.a > 0.05;
      });
      if (hasVisibleBorder) {
        borderedFormBoxCount += 1;
      }
    }

    // Box-in-Box detector: catches rounded surface containers (or nested pill divs) with a distinct opaque background nested inside another rounded tone card.
    const rootBgKey = isOled ? '0,0,0' : '245,239,230';
    const isRoundedToneBox = el => {
      const tag = el.tagName;
      if (tag !== 'DIV' && tag !== 'SECTION') return false;
      if (el.getAttribute('role') === 'img' || el.getAttribute('role') === 'tablist') return false;
      const cs = getComputedStyle(el);
      const bg = parseRgb(cs.backgroundColor);
      if (!bg || bg.a < 0.9) return false;
      const r = parseFloat(cs.borderTopLeftRadius) || 0;
      const rect = el.getBoundingClientRect();
      if (r < 8 || rect.width < 60 || rect.height < 24) return false;
      return true;
    };
    const rgbKey = el => {
      const bg = parseRgb(getComputedStyle(el).backgroundColor);
      return bg ? `${bg.r},${bg.g},${bg.b}` : '';
    };
    let boxInBoxCount = 0;
    const boxInBoxSamples = [];
    for (const el of document.querySelectorAll('div,section')) {
      if (!isRoundedToneBox(el)) continue;
      const elKey = rgbKey(el);
      let anc = el.parentElement;
      while (anc && anc !== document.body && anc.id !== 'root') {
        if (isRoundedToneBox(anc)) {
          const ancKey = rgbKey(anc);
          if (ancKey !== rootBgKey && ancKey !== elKey) {
            boxInBoxCount += 1;
            boxInBoxSamples.push(
              `${el.getAttribute('data-testid') || el.tagName}(${elKey}) inside ${anc.getAttribute('data-testid') || anc.tagName}(${ancKey})`,
            );
            break;
          }
        }
        anc = anc.parentElement;
      }
    }

    let tabBarVisible = !expectTabBar;
    if (expectTabBar) {
      const tabBar = document.querySelector('[role="tablist"]');
      if (tabBar) {
        const tr = tabBar.getBoundingClientRect();
        tabBarVisible = tr.height >= 48 && tr.top >= 740 && tr.bottom <= 846;
      } else {
        tabBarVisible = false;
      }
    }

    let systemFallbackCount = 0;
    let minContrast = 999;
    let minContrastSample = '';
    let textOverlayOnPhoto = 0;

    for (const el of document.querySelectorAll('h1,h2,h3,p,span,a,button,div,label')) {
      const directText = [...el.childNodes]
        .filter(n => n.nodeType === 3 && n.textContent.trim().length > 0)
        .map(n => n.textContent.trim())
        .join(' ');
      if (!directText) continue;
      const rect = visibleRect(el);
      if (rect.width === 0 || rect.height === 0) continue;
      const cs = getComputedStyle(el);
      const fam = (cs.fontFamily || '').split(',')[0].replace(/['"]/g, '').trim();
      if (fam !== 'MaruBuri' && fam !== 'Pretendard') {
        systemFallbackCount += 1;
      }

      const fg = parseRgb(cs.color);
      const bg = effectiveBg(el);
      if (fg && bg) {
        const cr = ratio(fg, bg);
        if (cr < minContrast) {
          minContrast = cr;
          minContrastSample = `${directText.slice(0, 24)} (${cr.toFixed(2)}:1)`;
        }
      }

      for (const ir of imgRects) {
        const overlapX = Math.max(0, Math.min(rect.right, ir.right) - Math.max(rect.left, ir.left));
        const overlapY = Math.max(0, Math.min(rect.bottom, ir.bottom) - Math.max(rect.top, ir.top));
        if (overlapX > 4 && overlapY > 4) {
          textOverlayOnPhoto += 1;
        }
      }
    }

    let minTouchPx = 999;
    let primaryCapsulePx = 0;
    for (const btn of document.querySelectorAll('button,a')) {
      const rect = btn.getBoundingClientRect();
      if (rect.height > 0 && rect.height < minTouchPx) {
        minTouchPx = rect.height;
      }
      if (rect.height >= 56 && rect.height <= 64 && rect.width >= 260) {
        primaryCapsulePx = Math.max(primaryCapsulePx, Number(rect.height.toFixed(1)));
      }
    }

    return {
      fontsLoadedCount,
      fontsTotalCount: fontFaces.length,
      loadedFamilies,
      systemFallbackCount,
      borderedFormBoxCount,
      boxInBoxCount,
      boxInBoxSamples,
      tabBarVisible,
      heroPhotoHeightPx,
      heroPhotoViewportPct,
      textOverlayOnPhoto,
      minContrast: minContrast === 999 ? 0 : Number(minContrast.toFixed(2)),
      minContrastSample,
      minTouchPx: minTouchPx === 999 ? 0 : Number(minTouchPx.toFixed(1)),
      primaryCapsulePx,
      overflowX,
      forbiddenHits,
      brokenImages,
      imgCount: imgs.length,
    };
  }, {
    isLivingFrame: Boolean(spec.isLivingFrame),
    isPrint: Boolean(spec.isPrint),
    isOled: Boolean(spec.isOled),
    expectTabBar: Boolean(spec.expectTabBar),
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  fs.mkdirSync(opts.outDir, {recursive: true});
  const workDir = fs.mkdtempSync('/tmp/gahwa-hybrid-build-');
  const userDataDir = opts.userDataDir;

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

  const harnessHtml = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=390, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <style>
    @font-face { font-family: 'MaruBuri'; src: url('/fonts/MaruBuri-Regular.ttf') format('truetype'); font-weight: 400; font-style: normal; font-display: block; }
    @font-face { font-family: 'MaruBuri'; src: url('/fonts/MaruBuri-SemiBold.ttf') format('truetype'); font-weight: 600; font-style: normal; font-display: block; }
    @font-face { font-family: 'MaruBuri'; src: url('/fonts/MaruBuri-Bold.ttf') format('truetype'); font-weight: 700; font-style: normal; font-display: block; }
    @font-face { font-family: 'Pretendard'; src: url('/fonts/Pretendard-Regular.otf') format('opentype'); font-weight: 400; font-style: normal; font-display: block; }
    @font-face { font-family: 'Pretendard'; src: url('/fonts/Pretendard-Medium.otf') format('opentype'); font-weight: 500; font-style: normal; font-display: block; }
    @font-face { font-family: 'Pretendard'; src: url('/fonts/Pretendard-SemiBold.otf') format('opentype'); font-weight: 600; font-style: normal; font-display: block; }
    @font-face { font-family: 'Pretendard'; src: url('/fonts/Pretendard-Bold.otf') format('opentype'); font-weight: 700; font-style: normal; font-display: block; }
    html, body, #root {
      margin: 0;
      padding: 0;
      width: 390px;
      height: 844px;
      background: #F5EFE6;
      font-family: 'Pretendard', sans-serif;
      -webkit-font-smoothing: antialiased;
      overflow: hidden;
    }
    #root { display: flex; flex-direction: column; overflow: hidden; }
    #root > div { min-height: 0; height: 100%; overflow: hidden; }
    * { box-sizing: border-box; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script src="/bundle.js"></script>
</body>
</html>`;
  fs.writeFileSync(path.join(workDir, 'harness.html'), harnessHtml);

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

    for (const spec of SCREENS) {
      let externalRequestsCount = 0;
      const consoleErrors = [];
      const onReq = reqObj => {
        const u = reqObj.url();
        if (!u.startsWith(`http://127.0.0.1:${srv.port}`) && !u.startsWith('data:')) {
          externalRequestsCount += 1;
        }
      };
      const onErr = err => consoleErrors.push(String(err));
      const onConsole = msg => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      };
      page.on('request', onReq);
      page.on('pageerror', onErr);
      page.on('console', onConsole);

      await page.setViewportSize({width: 390, height: 844});
      await page.goto(`http://127.0.0.1:${srv.port}${spec.urlPath}`, {waitUntil: 'networkidle'});
      await page.evaluate(async () => {
        await Promise.all([...document.fonts].map(f => f.load().catch(() => null)));
        await document.fonts.ready;
      });
      await page.waitForTimeout(260);
      if (spec.scrollToBottom) {
        await page.evaluate(() => {
          for (const el of document.querySelectorAll('div')) {
            const cs = getComputedStyle(el);
            if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 20) {
              el.scrollTop = el.scrollHeight;
            }
          }
        });
        await page.waitForTimeout(120);
      }

      const outPath = path.join(opts.outDir, spec.file);
      await page.screenshot({path: outPath, fullPage: spec.fullPage});
      const audit = await runDomAudit(page, spec);

      page.off('request', onReq);
      page.off('pageerror', onErr);
      page.off('console', onConsole);

      const row = {
        id: spec.id,
        file: spec.file,
        ...audit,
        externalRequestsCount,
        consoleErrorsCount: consoleErrors.length,
        consoleErrors,
      };
      report.push(row);
      console.log(`[HYBRID ${spec.id}] ${spec.file} | ${JSON.stringify(row)}`);
    }

    fs.writeFileSync(path.join(opts.outDir, 'dom-audit.json'), JSON.stringify(report, null, 2));

    const failed = report.filter(
      r =>
        r.fontsLoadedCount !== 7 ||
        r.systemFallbackCount > 0 ||
        r.borderedFormBoxCount > 0 ||
        r.boxInBoxCount > 0 ||
        !r.tabBarVisible ||
        r.textOverlayOnPhoto > 0 ||
        r.brokenImages > 0 ||
        r.overflowX > 0 ||
        r.externalRequestsCount > 0 ||
        r.consoleErrorsCount > 0 ||
        r.forbiddenHits.length > 0 ||
        r.minContrast < 8.5 ||
        r.minTouchPx < 48 ||
        (r.id === '02' && r.heroPhotoViewportPct < 60),
    );
    if (failed.length > 0) {
      console.error('[HYBRID CAPTURE AUDIT FAIL]', JSON.stringify(failed, null, 2));
      process.exitCode = 1;
    } else {
      console.log(`[HYBRID CAPTURE AUDIT PASS] ${report.length} / ${report.length} screens passed all Gate 0 checks!`);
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
