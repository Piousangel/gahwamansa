/**
 * @jest-environment node
 */
// 레이어 규칙 기준선(ARCHITECTURE 2절, 계획 12 1-3). lint 는 warn 이라 npm run lint 가 막지 못하므로 여기서 수를 지킨다.
// 늘면 실패: 새 import 를 shared/·ui/·state/ 쪽으로 옮긴다. 줄면 실패: 아래 숫자를 내려 기준선을 갱신한다(.eslintrc.js 주석도).
declare const __dirname: string;
declare const process: {pid: number};
type LintMessage = {ruleId: string | null; message: string};
type LintResult = {messages: LintMessage[]};
type Dirent = {name: string; isDirectory(): boolean};
const {ESLint}: {ESLint: new (o: {cwd: string}) => {lintFiles(p: string[]): Promise<LintResult[]>}} = require('eslint');
const fs: {
  existsSync(p: string): boolean;
  mkdirSync(p: string, o: object): void;
  readdirSync(p: string, o: {withFileTypes: true}): Dirent[];
  readFileSync(p: string, e: 'utf8'): string;
  rmSync(p: string, o: object): void;
  statSync(p: string): {isFile(): boolean};
  writeFileSync(p: string, d: string): void;
} = require('fs');
const os: {tmpdir(): string} = require('os');
const path: {dirname(p: string): string; join(...p: string[]): string; relative(a: string, b: string): string; resolve(...p: string[]): string; sep: string} = require('path');

const BASELINE = {app: 61, crossFeature: 5, uiDeps: 1}; // app 59→61: 5단계 ②·⑤ RecallStep·PassOnStep 의 app/session(다른 단계 화면과 같은 세션 읽기 — 내비·뒤로는 app/ 없이, AU-10 에서 함께 옮길 대상); // app 58→59: D-3 TodayReviewScreen 의 app/session(다른 단계 화면과 같은 콘텐츠 읽기, AU-10 에서 함께 옮길 대상); // crossFeature 6→5: P3 v4 가 link/TextLink 대신 ui/ds Button; // app 59→58: CG v4 가 app/BackBar 대신 DsScreen back; // app 61→59: C1 v4 가 app/ChildStack 타입·app/BackBar 대신 CommonActions·DsScreen back; // crossFeature 7→6: C0 v4 가 link/TextLink 대신 ui/ds Button; // app 59→61: features/account/FamilyPreview 의 session·BackBar(PR #11 리뷰 L1 권고, AU-10 에서 ui/shared 로 옮길 대상)

// Studio OS v5 Wave 3 & Wave 5 Stage 2: ParentStack 영구 0원·무광고·결제·만료 유료배너 모듈 침투 0건 정적/동적 의존성 가드.
const MONETIZATION_MODULE_RE =
  /(?:^|\/)(?:PaidSheet|ExpiryVaultBanner|Paywall|Supporter|Billing|Purchase|Entitlement|InAppPurchase|Subscription|FamilyVault|AdBanner|AdMob)[^/]*$/i;
const MONETIZATION_PKG_RE = /^(?:react-native-iap|react-native-purchases|@revenuecat\/|expo-in-app-purchases|@stripe\/|react-native-google-mobile-ads|expo-ads-|react-native-admob)/i;
const PARENT_DIRECT_FORBIDDEN_REF_RE =
  /\b(?:PaidSheet|ExpiryVaultBanner|evaluateExpiryVaultBanner|resolveExpiryDaysFromHistory|resolveExpiryCandidateFromHistory|PAID_PRICES|PAID_INTEREST_KEY|paid_sheet_opened|paid_interest_tapped)\b|copy\.(?:paid|child\.expiry_banner)\b/;
// 런타임 의존성(import/export type 제외)만 전이 탐색: 정적 import/export · require() · 동적 import('...') 까지 모두 탐지한다.
// 공용 backDestination.ts 의 `import type {ChildParams}` 같은 컴파일 타임 소거 타입 참조로 ChildStack 전체가 딸려오는 오탐은 막는다.
const RUNTIME_SPECIFIER_RE =
  /(?:^|[;\n])\s*(?:import|export)\s+(?!type\b)(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|\brequire\(\s*['"]([^'"]+)['"]\s*\)|(?<![.\w$])import\(\s*['"`]([^'"`$]+)['"`]\s*\)/g;
const ANY_SPECIFIER_RE =
  /(?:^|[;\n])\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|\brequire\(\s*['"]([^'"]+)['"]\s*\)|(?<![.\w$])import\(\s*['"`]([^'"`$]+)['"`]\s*\)/g;

const PARENT_DEDICATED_DIRS = ['features/course', 'features/family'] as const;
const PARENT_DEDICATED_FILES = [
  'app/ParentStack.tsx',
  'features/account/ParentSettings.tsx',
  'features/account/FamilyPreview.tsx',
  'features/link/ConnectScreen.tsx',
  'features/link/ConsentScreen.tsx',
] as const;

const toPosix = (p: string) => p.split(path.sep).join('/');
const stripComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

function walkTsFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap(e => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walkTsFiles(full) : /\.tsx?$/.test(e.name) ? [full] : [];
  });
}

function resolveLocalModule(fromFile: string, spec: string): string | null {
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return c;
    }
  }
  return null;
}

function extractSpecifiers(source: string, re: RegExp): string[] {
  const out: string[] = [];
  for (const m of source.matchAll(re)) {
    const spec = m[1] ?? m[2] ?? m[3];
    if (spec) {
      out.push(spec);
    }
  }
  return out;
}

/**
 * ParentStack 정적 런타임 의존성 그래프 전이 탐색 + 부모님 전용 화면/컴포넌트 직접 스캔.
 * - ParentStack.tsx 에서 런타임으로 도달 가능한 모든 파일(전이 포함)에 PaidSheet·결제·후원·유료·광고 모듈/SDK import 가 0건이어야 한다.
 * - 부모님 전용 화면/컴포넌트에 PaidSheet·PAID_PRICES·PAID_INTEREST_KEY·paid_* 이벤트·copy.paid 참조(타입 import 포함)가 0건이어야 한다.
 */
export function findParentStackMonetizationViolations(srcDir: string): string[] {
  const violations: string[] = [];
  const entry = path.join(srcDir, 'app/ParentStack.tsx');
  if (!fs.existsSync(entry)) {
    return ['app/ParentStack.tsx 파일을 찾을 수 없습니다'];
  }

  // 1) ParentStack.tsx 기준 런타임 전이 의존성 그래프 BFS
  const visited = new Set<string>();
  const queue: string[] = [entry];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) {
      continue;
    }
    visited.add(current);
    const rel = toPosix(path.relative(srcDir, current));
    if (MONETIZATION_MODULE_RE.test(rel.replace(/\.tsx?$/, ''))) {
      violations.push(`[transitive-module] ${rel}`);
    }
    const stripped = stripComments(fs.readFileSync(current, 'utf8'));
    for (const spec of extractSpecifiers(stripped, RUNTIME_SPECIFIER_RE)) {
      if (MONETIZATION_PKG_RE.test(spec)) {
        violations.push(`[external-sdk] ${rel} -> ${spec}`);
        continue;
      }
      if (!spec.startsWith('.')) {
        continue;
      }
      const targetNoExt = toPosix(path.relative(srcDir, path.resolve(path.dirname(current), spec))).replace(/\.tsx?$/, '');
      if (MONETIZATION_MODULE_RE.test(targetNoExt)) {
        violations.push(`[monetization-import] ${rel} -> ${targetNoExt}`);
      }
      const resolved = resolveLocalModule(current, spec);
      if (resolved && !visited.has(resolved)) {
        queue.push(resolved);
      }
    }
  }

  // 2) 부모님 전용 화면·디렉터리 직접 스캔(런타임·타입 import·식별자 참조·copy.paid·결제/광고 SDK)
  const parentFiles = new Set<string>();
  for (const dir of PARENT_DEDICATED_DIRS) {
    for (const f of walkTsFiles(path.join(srcDir, dir))) {
      parentFiles.add(f);
    }
  }
  for (const relFile of PARENT_DEDICATED_FILES) {
    const full = path.join(srcDir, relFile);
    if (fs.existsSync(full)) {
      parentFiles.add(full);
    }
  }
  for (const file of parentFiles) {
    const rel = toPosix(path.relative(srcDir, file));
    const stripped = stripComments(fs.readFileSync(file, 'utf8'));
    if (PARENT_DIRECT_FORBIDDEN_REF_RE.test(stripped)) {
      violations.push(`[parent-direct-ref] ${rel}`);
    }
    for (const spec of extractSpecifiers(stripped, ANY_SPECIFIER_RE)) {
      if (MONETIZATION_PKG_RE.test(spec)) {
        violations.push(`[parent-external-sdk] ${rel} -> ${spec}`);
      }
      if (spec.startsWith('.')) {
        const targetNoExt = toPosix(path.relative(srcDir, path.resolve(path.dirname(file), spec))).replace(/\.tsx?$/, '');
        if (MONETIZATION_MODULE_RE.test(targetNoExt)) {
          violations.push(`[parent-monetization-import] ${rel} -> ${targetNoExt}`);
        }
      }
    }
  }

  return [...new Set(violations)].sort();
}

jest.setTimeout(120000);

test('레이어 위반 수가 기준선과 같다', async () => {
  const eslint = new ESLint({cwd: path.join(__dirname, '..')});
  const results = await eslint.lintFiles(['src/**/*.{ts,tsx}']);
  // 같은 규칙에 얹은 디자인 시스템 경고([DS:rnImport])는 dsBaseline.test.ts 가 센다
  const msgs = results.flatMap(r =>
    r.messages.filter(m => m.ruleId === 'no-restricted-imports' && !m.message.includes('[DS:')).map(m => m.message),
  );
  const count = (needle: string) => msgs.filter(m => m.includes(needle)).length;
  expect({
    app: count('조립 계층'),
    crossFeature: count('기능 간'),
    uiDeps: count('ui/ 는'),
  }).toEqual(BASELINE);
  // 위 세 갈래 밖의 레이어 위반(아래 계층→features, contract 의 React·copy)은 0
  expect(msgs.length).toBe(BASELINE.app + BASELINE.crossFeature + BASELINE.uiDeps);
});

test('ParentStack 및 모든 부모님 전용 화면/컴포넌트는 PaidSheet·ExpiryVaultBanner·결제·후원·유료·광고 모듈을 0건 참조한다', () => {
  const srcDir = path.join(__dirname, '../src');
  expect(findParentStackMonetizationViolations(srcDir)).toEqual([]);
});

test('ParentStack 침투 가드는 직접·전이·동적 import(), ExpiryVaultBanner, 결제 SDK, copy.paid 참조를 실제로 차단한다', () => {
  const tmp = path.join(os.tmpdir(), `parent-stack-guard-${process.pid}-${Date.now()}`);
  fs.mkdirSync(path.join(tmp, 'app'), {recursive: true});
  fs.mkdirSync(path.join(tmp, 'shared'), {recursive: true});
  fs.mkdirSync(path.join(tmp, 'features/home'), {recursive: true});
  fs.mkdirSync(path.join(tmp, 'features/course'), {recursive: true});
  fs.writeFileSync(path.join(tmp, 'features/home/PaidSheet.tsx'), 'export const PaidSheet = () => null;\n');
  fs.writeFileSync(path.join(tmp, 'features/home/ExpiryVaultBanner.tsx'), 'export const ExpiryVaultBanner = () => null;\n');
  fs.writeFileSync(path.join(tmp, 'shared/expiryVaultBanner.ts'), 'export const helper = () => false;\n');
  fs.writeFileSync(path.join(tmp, 'features/course/Helper.ts'), "import {PaidSheet} from '../home/PaidSheet';\nexport const x = PaidSheet;\n");
  fs.writeFileSync(
    path.join(tmp, 'features/course/LazyLeak.ts'),
    "export const loadBanner = () => import('../home/ExpiryVaultBanner');\nexport const loadLogic = () => import('../../shared/expiryVaultBanner');\nexport const loadIap = () => import('react-native-iap');\n",
  );
  fs.writeFileSync(
    path.join(tmp, 'features/course/CourseHome.tsx'),
    "import Purchases from 'react-native-purchases';\nimport {x} from './Helper';\nimport {loadBanner} from './LazyLeak';\nexport const a = [Purchases, x, loadBanner, copy.paid.title];\n",
  );
  fs.writeFileSync(path.join(tmp, 'app/ParentStack.tsx'), "import {a} from '../features/course/CourseHome';\nexport const ParentStack = () => a;\n");
  try {
    const hits = findParentStackMonetizationViolations(tmp);
    expect(hits).toEqual(
      expect.arrayContaining([
        '[monetization-import] features/course/Helper.ts -> features/home/PaidSheet',
        '[transitive-module] features/home/PaidSheet.tsx',
        '[monetization-import] features/course/LazyLeak.ts -> features/home/ExpiryVaultBanner',
        '[monetization-import] features/course/LazyLeak.ts -> shared/expiryVaultBanner',
        '[transitive-module] features/home/ExpiryVaultBanner.tsx',
        '[transitive-module] shared/expiryVaultBanner.ts',
        '[external-sdk] features/course/LazyLeak.ts -> react-native-iap',
        '[external-sdk] features/course/CourseHome.tsx -> react-native-purchases',
        '[parent-direct-ref] features/course/CourseHome.tsx',
        '[parent-direct-ref] features/course/Helper.ts',
      ]),
    );
  } finally {
    fs.rmSync(tmp, {recursive: true, force: true});
  }
});

export {};
