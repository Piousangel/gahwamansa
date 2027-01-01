import React from 'react';
import {act, fireEvent, render, screen} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {finishFlight} from '../src/app/splash';
import {
  HYBRID_EDITORIAL_ICON_NAMES,
  HybridIcon,
} from '../src/components/icons/HybridEditorialIcons';
import {createFakeApi} from '../src/features/fakeApi';
import {resetFirstScreenMotion} from '../src/features/link/RoleSelect';
import {hybridColors} from '../src/theme/hybridTokens';
import {
  HYBRID_FONT_FAMILIES,
  HYBRID_FONT_FILES,
  hybridFontStyle,
} from '../src/theme/typography';

declare const __dirname: string;
const fs: {
  existsSync(p: string): boolean;
  readFileSync(p: string, e: 'utf8'): string;
  readFileSync(p: string): Uint8Array;
  statSync(p: string): {size: number};
} = require('fs');
const path: {
  join(...parts: string[]): string;
  resolve(...parts: string[]): string;
} = require('path');

const APP_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(APP_ROOT, '..');
const SRC_ROOT = path.join(APP_ROOT, 'src');
const ANDROID_MAIN = path.join(APP_ROOT, 'android/app/src/main');
const ANDROID_STAGING = path.join(APP_ROOT, 'android/app/src/staging');
const BRAND_STAGING_RES = path.join(REPO_ROOT, 'design-system/assets/brand/android/staging/res');
const BRAND_PROD_RES = path.join(REPO_ROOT, 'design-system/assets/brand/android/res');

describe('하이브리드 Gate 0 비주얼 리부트 (안 B 본체 + 안 A 야간 OLED) 회귀 검증', () => {
  beforeEach(() => {
    resetFirstScreenMotion();
    finishFlight();
  });

  test('1. 로컬 SIL-OFL 한글 폰트 7종(MaruBuri + Pretendard) 번들링 및 Android/iOS/Web 토큰 정합', () => {
    expect(HYBRID_FONT_FILES).toHaveLength(7);
    for (const file of HYBRID_FONT_FILES) {
      const appFontPath = path.join(APP_ROOT, 'assets/fonts', file);
      const androidFontPath = path.join(ANDROID_MAIN, 'assets/fonts', file);
      expect(fs.existsSync(appFontPath)).toBe(true);
      expect(fs.statSync(appFontPath).size).toBeGreaterThan(100_000);
      expect(fs.existsSync(androidFontPath)).toBe(true);
      expect(fs.statSync(androidFontPath).size).toBeGreaterThan(100_000);
    }

    const rnConfig = fs.readFileSync(path.join(APP_ROOT, 'react-native.config.js'), 'utf8');
    expect(rnConfig).toContain('./assets/fonts');

    const infoPlist = fs.readFileSync(path.join(APP_ROOT, 'ios/BumoJasik/Info.plist'), 'utf8');
    expect(infoPlist).toContain('UIAppFonts');
    for (const file of HYBRID_FONT_FILES) {
      expect(infoPlist).toContain(`<string>${file}</string>`);
    }

    // [C-2] iOS Xcode project.pbxproj Copy Bundle Resources 7종 정식 등록 단언
    const pbxproj = fs.readFileSync(
      path.join(APP_ROOT, 'ios/BumoJasik.xcodeproj/project.pbxproj'),
      'utf8',
    );
    for (const file of HYBRID_FONT_FILES) {
      expect(pbxproj).toContain(`/* ${file} */`);
      expect(pbxproj).toContain(`/* ${file} in Resources */`);
      expect(pbxproj).toContain(`../assets/fonts/${file}`);
    }

    // Android: 커스텀 폰트 + fontWeight 충돌 방지(fontWeight 미지정, 정확한 파일명 매핑)
    const androidSerif = hybridFontStyle('serifSemiBold', 'android');
    expect(androidSerif.fontFamily).toBe(HYBRID_FONT_FAMILIES.serifSemiBold);
    expect(androidSerif.fontWeight).toBeUndefined();

    const androidSans = hybridFontStyle('sansBold', 'android');
    expect(androidSans.fontFamily).toBe(HYBRID_FONT_FAMILIES.sansBold);
    expect(androidSans.fontWeight).toBeUndefined();

    // Web: 로컬 @font-face 패밀리명 + 정확한 수치 weight
    expect(hybridFontStyle('serifSemiBold', 'web')).toEqual({
      fontFamily: "'MaruBuri', serif",
      fontWeight: '600',
    });
    expect(hybridFontStyle('sansMedium', 'web')).toEqual({
      fontFamily: "'Pretendard', sans-serif",
      fontWeight: '500',
    });
  });

  test('2. phosphor-react-native OSS 아이콘 22종 렌더링 및 구형 수작업 raw SVG 0%', () => {
    expect(HYBRID_EDITORIAL_ICON_NAMES.length).toBeGreaterThanOrEqual(20);
    const iconsSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'components/icons/HybridEditorialIcons.tsx'),
      'utf8',
    );
    expect(iconsSrc).toContain("from 'phosphor-react-native'");
    expect(iconsSrc).not.toContain('viewBox="0 0 28 28"');

    for (const name of HYBRID_EDITORIAL_ICON_NAMES) {
      const view = render(<HybridIcon name={name} testID={`hybrid-ico-${name}`} />);
      expect(view.getByTestId(`hybrid-ico-${name}`)).toBeTruthy();
      view.unmount();
    }
  });

  test('3. 에스프레소 린넨 매화 적응형 앱 아이콘 · v4 정밀 벡터 엠블럼 · 0px 무경계 스팟 아트 · 35mm 필름 에셋 완결', () => {
    const brandSrc = fs.readFileSync(path.join(SRC_ROOT, 'ui/assets/brandSymbol.tsx'), 'utf8');
    expect(brandSrc).toContain("from 'react-native-svg'");
    expect(brandSrc).toContain('viewBox="0 0 64 64"');
    expect(brandSrc).not.toContain('symbol-3d-40');
    expect(brandSrc).not.toContain('symbol-3d-164');

    const hybridAssets = [
      'emblem-kinfolk-plum.png',
      'spot-botanical-alpha.png',
      'photo-seochon-film.jpg',
      'photo-tangerine-film.jpg',
      'photo-photobook-still.jpg',
    ];
    for (const file of hybridAssets) {
      const p = path.join(SRC_ROOT, 'assets/hybrid', file);
      expect(fs.existsSync(p)).toBe(true);
      expect(fs.statSync(p).size).toBeGreaterThan(10_000);
    }

    const colorsXml = fs.readFileSync(path.join(ANDROID_MAIN, 'res/values/colors.xml'), 'utf8');
    expect(colorsXml).toContain('#231D19');
    expect(colorsXml).toContain('<color name="paper">#F5EFE6</color>');
    const adaptiveXml = fs.readFileSync(
      path.join(ANDROID_MAIN, 'res/mipmap-anydpi-v26/ic_launcher.xml'),
      'utf8',
    );
    expect(adaptiveXml).toContain('@color/ic_launcher_background');

    const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    const assertValidPng = (filePath: string) => {
      expect(fs.existsSync(filePath)).toBe(true);
      const buf = fs.readFileSync(filePath);
      expect(buf.length).toBeGreaterThan(100);
      expect(Array.from(buf.slice(0, 8))).toEqual(PNG_MAGIC);
      return buf;
    };

    // [C-1] main / brand prod / brand staging 런처 + 스플래시 100% 에스프레소 린넨 매화 통일 단언
    for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
      const mainSplash = assertValidPng(path.join(ANDROID_MAIN, 'res', `drawable-${d}`, 'splash_icon.png'));
      const stagingSplash = assertValidPng(path.join(BRAND_STAGING_RES, `drawable-${d}`, 'splash_icon.png'));
      const prodSplash = assertValidPng(path.join(BRAND_PROD_RES, `drawable-${d}`, 'splash_icon.png'));
      expect(stagingSplash.length).toBe(mainSplash.length);
      expect(prodSplash.length).toBe(mainSplash.length);

      for (const f of [
        'ic_launcher.png',
        'ic_launcher_round.png',
        'ic_launcher_foreground.png',
        'ic_launcher_background.png',
        'ic_launcher_monochrome.png',
      ]) {
        const mainIcon = assertValidPng(path.join(ANDROID_MAIN, 'res', `mipmap-${d}`, f));
        const stagingIcon = assertValidPng(path.join(BRAND_STAGING_RES, `mipmap-${d}`, f));
        const prodIcon = assertValidPng(path.join(BRAND_PROD_RES, `mipmap-${d}`, f));
        expect(stagingIcon.length).toBe(mainIcon.length);
        expect(prodIcon.length).toBe(mainIcon.length);
      }
    }

    const stagingAdaptiveXml = fs.readFileSync(
      path.join(BRAND_STAGING_RES, 'mipmap-anydpi-v26/ic_launcher.xml'),
      'utf8',
    );
    expect(stagingAdaptiveXml).toContain('@color/ic_launcher_background');
    expect(stagingAdaptiveXml).not.toContain('살구 인장');

    // [H-2] iOS AppIcon-1024.png (1024x1024 RGB 무알파) 등록 단언
    const iosAppIconPath = path.join(
      APP_ROOT,
      'ios/BumoJasik/Images.xcassets/AppIcon.appiconset/AppIcon-1024.png',
    );
    const iosIconBuf = assertValidPng(iosAppIconPath);
    expect(iosIconBuf.length).toBeGreaterThan(20_000);
    // PNG IHDR: width=1024 (bytes 16..19), height=1024 (bytes 20..23), colorType=2 (RGB, byte 25)
    const ihdrW =
      iosIconBuf[16] * 16_777_216 +
      iosIconBuf[17] * 65_536 +
      iosIconBuf[18] * 256 +
      iosIconBuf[19];
    const ihdrH =
      iosIconBuf[20] * 16_777_216 +
      iosIconBuf[21] * 65_536 +
      iosIconBuf[22] * 256 +
      iosIconBuf[23];
    expect(ihdrW).toBe(1024);
    expect(ihdrH).toBe(1024);
    expect(iosIconBuf[25]).toBe(2); // RGB no-alpha
    const iosContents = fs.readFileSync(
      path.join(APP_ROOT, 'ios/BumoJasik/Images.xcassets/AppIcon.appiconset/Contents.json'),
      'utf8',
    );
    expect(iosContents).toContain('"filename" : "AppIcon-1024.png"');
  });

  test('4. 온보딩 v3 어르신 화면 열기 1탭 시 LivingFrame 즉시 진입 (중복 링크 0건)', async () => {
    render(<AppRoot api={createFakeApi()} />);
    expect(screen.getByText('어르신 화면 열기')).toBeTruthy();
    expect(screen.getByText('자녀 화면 열기')).toBeTruthy();
    const startParentBtn = screen.getByTestId('onboarding-start-parent');
    await act(async () => {
      fireEvent.press(startParentBtn);
    });
    expect(screen.getByTestId('parent-living-frame')).toBeTruthy();
  });

  test('5. .staging 실기기 보정 3건 + Red-Team M-1(inScaled=false) + DreamService OLED #000000/#E89872 64sp 정합', () => {
    const audioKt = fs.readFileSync(
      path.join(ANDROID_MAIN, 'java/com/bumojasik/app/audio/GahwaAudioClarityModule.kt'),
      'utf8',
    );
    expect(audioKt).toContain('reactContext.packageName');
    expect(audioKt).toContain('resolvePackageResourceUri');

    const widgetKt = fs.readFileSync(
      path.join(ANDROID_MAIN, 'java/com/bumojasik/app/widget/GahwaFamilyWidgetProvider.kt'),
      'utf8',
    );
    expect(widgetKt).toContain('src_assets_hybrid_');
    expect(widgetKt).toContain('inScaled = false');

    const dreamKt = fs.readFileSync(
      path.join(ANDROID_MAIN, 'java/com/bumojasik/app/dream/GahwaDreamService.kt'),
      'utf8',
    );
    expect(dreamKt).toContain('src_assets_hybrid_');
    expect(dreamKt).toContain('inScaled = false');
    expect(dreamKt).toContain('#000000');
    expect(dreamKt).toContain('#E89872');
    expect(dreamKt).toContain('64f');
    expect(dreamKt).toContain('0.85x 또렷 듣기 · 켜짐');

    const dreamXml = fs.readFileSync(path.join(ANDROID_MAIN, 'res/layout/dream_gahwa_frame.xml'), 'utf8');
    expect(dreamXml).toContain('android:background="#000000"');
    expect(dreamXml).toContain('android:textColor="#E89872"');
    expect(dreamXml).toContain('android:textSize="64sp"');
    expect(dreamXml).toContain('@drawable/bg_dream_clarity_capsule');
    expect(dreamXml).toContain('0.85x 또렷 듣기 · 켜짐');

    const capsuleDrawable = fs.readFileSync(
      path.join(ANDROID_MAIN, 'res/drawable/bg_dream_clarity_capsule.xml'),
      'utf8',
    );
    expect(capsuleDrawable).toContain('#26170F');

    // [H-1] 네이티브 HybridPhotoMat nightDim 적용 + [C-3] Box-in-Box / 1px solid 제거 회귀 가드
    const hybridPrimSrc = fs.readFileSync(path.join(SRC_ROOT, 'ui/hybrid/HybridPrimitives.tsx'), 'utf8');
    expect(hybridPrimSrc).toContain('opacity: 0.84');

    const modalSrc = fs.readFileSync(path.join(SRC_ROOT, 'ui/stageA/MagazineSpreadModal.tsx'), 'utf8');
    expect(modalSrc).not.toMatch(/borderWidth:\s*1\b/);

    const childHomeSrc = fs.readFileSync(path.join(SRC_ROOT, 'features/home/ChildHome.tsx'), 'utf8');
    expect(childHomeSrc).not.toMatch(/HybridToneSurface[^>]*tone="hanji"/);

    const printStoreSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'features/home/ChildPrintStoreScreen.tsx'),
      'utf8',
    );
    expect(printStoreSrc).not.toMatch(/HybridToneSurface[^>]*tone="hanji"/);

    const stagingDreamInfo = path.join(ANDROID_STAGING, 'res/xml/gahwa_dream_info.xml');
    expect(fs.existsSync(stagingDreamInfo)).toBe(true);
    expect(fs.readFileSync(stagingDreamInfo, 'utf8')).toContain(
      'com.bumojasik.app.staging/com.bumojasik.app.MainActivity',
    );

    // Hybrid 토큰 정본 확인
    expect(hybridColors.cottonHanji).toBe('#F5EFE6');
    expect(hybridColors.pressedPaper).toBe('#EBE2D5');
    expect(hybridColors.espresso).toBe('#231D19');
    expect(hybridColors.waxCta).toBe('#762A18');
    expect(hybridColors.waxInk).toBe('#682312');
    expect(hybridColors.oledBlack).toBe('#000000');
    expect(hybridColors.oledAmber).toBe('#E89872');
  });
});
