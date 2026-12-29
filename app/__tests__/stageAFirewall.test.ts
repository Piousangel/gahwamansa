/**
 * @jest-environment node
 */
declare const __dirname: string;
type Dirent = {name: string; isDirectory(): boolean};
const fs: {
  existsSync(p: string): boolean;
  readdirSync(p: string, o: {withFileTypes: true}): Dirent[];
  readFileSync(p: string, e: 'utf8'): string;
  statSync(p: string): {isFile(): boolean};
} = require('fs');
const path: {
  dirname(p: string): string;
  join(...p: string[]): string;
  relative(a: string, b: string): string;
  resolve(...p: string[]): string;
} = require('path');

const APP_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(APP_ROOT, '..');
const SRC_ROOT = path.join(APP_ROOT, 'src');

function walkFiles(dir: string, exts: RegExp): string[] {
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return walkFiles(full, exts);
    }
    return exts.test(entry.name) ? [full] : [];
  });
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function resolveLocal(fromFile: string, spec: string): string | null {
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return c;
    }
  }
  return null;
}

describe('Stage A 아키텍처 방화벽 · Apple 3.1.3(e) 물리 분리 · Anti-AI-Slop 검증', () => {
  test('ParentStack 정적 import 그래프(BFS)에서 유료·결제·구독·자녀스택·구형 인지코스 참조 0건', () => {
    const entry = path.join(SRC_ROOT, 'app/ParentStack.tsx');
    const visited = new Set<string>();
    const queue = [entry];
    const violations: string[] = [];

    const FORBIDDEN_MOD = /(?:ChildStack|childBackDestination|ChildDigitalPassSheet|ChildPrintStoreScreen|PaidSheet|MonthlyGazette|ExpiryVaultBanner|IAP|PortOne|Billing|Purchase|PhotoStep|QuestionStep|KeyboardStep|RecallStep|ProverbStep|CourseDone|TodayReviewScreen|GreetingStamp|WeekStampStrip|AiNotice|SunBubble|gahwaContentPack|bundledPhotos)/i;
    const SPEC_RE = /(?:^|[;\n])\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]|\brequire\(\s*['"]([^'"]+)['"]\s*\)/g;

    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) {
        continue;
      }
      visited.add(current);
      const rel = path.relative(SRC_ROOT, current);
      if (FORBIDDEN_MOD.test(rel)) {
        violations.push(`module:${rel}`);
      }
      const code = stripComments(fs.readFileSync(current, 'utf8'));
      if (rel !== 'copy/copy.ko.json' && /종이 소식지로/.test(code)) {
        violations.push(`child-string:${rel}`);
      }
      for (const m of code.matchAll(SPEC_RE)) {
        const spec = m[1] ?? m[2];
        if (!spec) {
          continue;
        }
        if (FORBIDDEN_MOD.test(spec)) {
          violations.push(`${rel}->${spec}`);
        }
        if (spec.startsWith('.')) {
          const target = resolveLocal(current, spec);
          if (target && !visited.has(target)) {
            queue.push(target);
          }
        }
      }
    }

    expect(violations).toEqual([]);
  });

  test('app/src/ 전역(.ts/.tsx/.json)에서 구형 인지코스·도장·AI 옛 풍경·구형 유료 키 참조 0건', () => {
    const files = walkFiles(SRC_ROOT, /\.(?:tsx?|json)$/);
    const LEGACY_RE = /\b(?:PhotoStep|QuestionStep|KeyboardStep|RecallStep|PassOnStep|ProverbStep|CourseDone|TodayReviewScreen|GreetingStampSection|StampRow|WeekStampStrip|AiNotice|SunBubble|gahwaContentPack|bundledPhotos|fiveSteps|proverb_card_title|stamp_card_title|family_free_badge|topic_badge|PaidSheet|ChildReport)\b|gahwa-family-content-30d|도장 소리|고르신 답과 도장|앱의 옛날 사진은 AI가 만든 그림이에요|옛날 사진 예시, AI가 만든 그림/;
    const hits: string[] = [];
    for (const f of files) {
      const code = f.endsWith('.json') ? fs.readFileSync(f, 'utf8') : stripComments(fs.readFileSync(f, 'utf8'));
      if (LEGACY_RE.test(code)) {
        hits.push(path.relative(SRC_ROOT, f));
      }
    }
    expect(hits).toEqual([]);
  });

  test('Apple 3.1.3(e) 실물(ChildPrintStoreScreen) vs 3.1.1 디지털(ChildAlbumScreen/ChildDigitalPassSheet) 100% 물리 분리 & 실물 화면 "구독"·"프리뷰" 0건', () => {
    const printSrc = fs.readFileSync(path.join(SRC_ROOT, 'features/home/ChildPrintStoreScreen.tsx'), 'utf8');
    const albumSrc = fs.readFileSync(path.join(SRC_ROOT, 'features/home/ChildAlbumScreen.tsx'), 'utf8');
    const passSrc = fs.readFileSync(path.join(SRC_ROOT, 'features/home/ChildDigitalPassSheet.tsx'), 'utf8');

    expect(printSrc).not.toMatch(/구독|파일럿|프리뷰/);
    expect(printSrc).not.toMatch(/(?:결제|신청)[^\n]*미리보기/);
    expect(printSrc).not.toMatch(/ChildDigitalPassSheet/);
    expect(printSrc).not.toMatch(/ChildAlbumScreen/);
    expect(printSrc).not.toMatch(/앱 내 결제|디지털 패스/);

    expect(albumSrc).not.toMatch(/ChildPrintStoreScreen/);
    expect(passSrc).not.toMatch(/ChildPrintStoreScreen/);
    expect(passSrc).not.toMatch(/종이 소식지|우편 배송|양장본/);
  });

  test('Stage A 신규 화면·데이터·웹 엽서 전역 금지어(치매/감시/효도/테스트/수고했어요/응원해요) 및 감탄부호 0건', () => {
    const targets = [
      ...walkFiles(path.join(SRC_ROOT, 'features/frame'), /\.tsx?$/),
      ...walkFiles(path.join(SRC_ROOT, 'features/interview'), /\.tsx?$/),
      path.join(SRC_ROOT, 'features/home/ChildHome.tsx'),
      path.join(SRC_ROOT, 'features/home/ChildDialectPolishSheet.tsx'),
      path.join(SRC_ROOT, 'features/home/ChildAlbumScreen.tsx'),
      path.join(SRC_ROOT, 'features/home/ChildDigitalPassSheet.tsx'),
      path.join(SRC_ROOT, 'features/home/ChildPrintStoreScreen.tsx'),
      path.join(SRC_ROOT, 'ui/stageA/MagazineSpreadModal.tsx'),
      path.join(SRC_ROOT, 'shared/magazineLayoutCore.ts'),
      path.join(SRC_ROOT, 'shared/zeroRetentionStt.ts'),
      path.join(SRC_ROOT, 'shared/familyPromises.ts'),
      path.join(SRC_ROOT, 'shared/relationQuickReplies.ts'),
      path.join(SRC_ROOT, 'data/sundayLifeQuestions52.ts'),
      path.join(SRC_ROOT, 'data/stageADemoData.ts'),
      path.join(REPO_ROOT, 'site/v/index.html'),
    ];

    const FORBIDDEN_WORDS = /치매|감시|효도|테스트|수고했어요|응원해요/;
    const hits: string[] = [];

    for (const file of targets) {
      const raw = fs.readFileSync(file, 'utf8');
      if (FORBIDDEN_WORDS.test(raw)) {
        hits.push(`forbidden-word:${path.relative(REPO_ROOT, file)}`);
      }
      const koreanExcl = /[가-힣][^'"`\n<>]*!/;
      if (koreanExcl.test(raw)) {
        hits.push(`korean-exclamation:${path.relative(REPO_ROOT, file)}`);
      }
    }

    expect(hits).toEqual([]);
  });

  test('0초 카톡 웹 엽서(site/v/index.html) 자립성 및 Android 4x2 홈 위젯 네이티브 완결 검증', () => {
    const webPath = path.join(REPO_ROOT, 'site/v/index.html');
    expect(fs.existsSync(webPath)).toBe(true);
    const html = fs.readFileSync(webPath, 'utf8');
    expect(html).not.toMatch(/<(?:script|link)[^>]+https?:\/\//i);
    expect(html).toContain('img/ginkgo-park.jpg');
    expect(html).toContain('<audio id="voice-audio"');
    expect(html).toContain('목소리 듣기');
    expect(html).toContain('0.85x 또렷 듣기');
    expect(html).toContain('우리 집 액자 열기');
    expect(html).toContain('/c#');

    const widgetDir = path.join(APP_ROOT, 'android/app/src/main/java/com/bumojasik/app/widget');
    const widgetKt = path.join(widgetDir, 'GahwaFamilyWidgetProvider.kt');
    const moduleKt = path.join(widgetDir, 'GahwaFamilyWidgetModule.kt');
    const pkgKt = path.join(widgetDir, 'GahwaFamilyWidgetPackage.kt');
    const intentKt = path.join(widgetDir, 'WidgetLaunchIntent.kt');
    const widgetXml = path.join(APP_ROOT, 'android/app/src/main/res/xml/gahwa_family_widget_info.xml');
    const widgetLayout = path.join(APP_ROOT, 'android/app/src/main/res/layout/widget_gahwa_family.xml');
    const manifest = fs.readFileSync(path.join(APP_ROOT, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
    const mainApp = fs.readFileSync(path.join(APP_ROOT, 'android/app/src/main/java/com/bumojasik/app/MainApplication.kt'), 'utf8');
    const mainAct = fs.readFileSync(path.join(APP_ROOT, 'android/app/src/main/java/com/bumojasik/app/MainActivity.kt'), 'utf8');
    const layoutSrc = fs.readFileSync(widgetLayout, 'utf8');

    expect(fs.existsSync(widgetKt)).toBe(true);
    expect(fs.existsSync(moduleKt)).toBe(true);
    expect(fs.existsSync(pkgKt)).toBe(true);
    expect(fs.existsSync(intentKt)).toBe(true);
    expect(fs.existsSync(widgetXml)).toBe(true);
    expect(manifest).toContain('.widget.GahwaFamilyWidgetProvider');
    expect(manifest).toContain('@xml/gahwa_family_widget_info');
    expect(mainApp).toContain('GahwaFamilyWidgetPackage()');
    expect(mainAct).toContain('WidgetLaunchIntent.captureFromIntent(intent)');
    expect(layoutSrc).toContain('widget_photo');
    expect(layoutSrc).toContain('가족 사진을 기다리고 있어요');
  });
});

export {};
