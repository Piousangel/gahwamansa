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
  statSync(p: string): {size: number};
} = require('fs');
const path: {
  join(...parts: string[]): string;
  resolve(...parts: string[]): string;
} = require('path');

const APP_ROOT = path.resolve(__dirname, '..');
const SRC_ROOT = path.join(APP_ROOT, 'src');
const ANDROID_MAIN = path.join(APP_ROOT, 'android/app/src/main');
const ANDROID_STAGING = path.join(APP_ROOT, 'android/app/src/staging');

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

  test('2. 만년필 가변 획 + 밀랍 방점 커스텀 SVG 아이콘 10종+ 렌더링 및 범용 1.5px 와이어프레임 0%', () => {
    expect(HYBRID_EDITORIAL_ICON_NAMES.length).toBeGreaterThanOrEqual(10);
    const iconsSrc = fs.readFileSync(
      path.join(SRC_ROOT, 'components/icons/HybridEditorialIcons.tsx'),
      'utf8',
    );
    expect(iconsSrc).toContain('viewBox="0 0 28 28"');
    expect(iconsSrc).not.toMatch(/strokeWidth=\{?1\.5\}?/);
    expect(iconsSrc).not.toMatch(/lucide-react/i);

    for (const name of HYBRID_EDITORIAL_ICON_NAMES) {
      const view = render(<HybridIcon name={name} testID={`hybrid-ico-${name}`} />);
      expect(view.getByTestId(`hybrid-ico-${name}`)).toBeTruthy();
      view.unmount();
    }
  });

  test('3. 에스프레소 린넨 매화 적응형 앱 아이콘 · 인앱 엠블럼 · 0px 무경계 스팟 아트 · 35mm 필름 에셋 완결', () => {
    const brandSrc = fs.readFileSync(path.join(SRC_ROOT, 'ui/assets/brandSymbol.tsx'), 'utf8');
    expect(brandSrc).toContain('emblem-kinfolk-plum.png');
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
    const adaptiveXml = fs.readFileSync(
      path.join(ANDROID_MAIN, 'res/mipmap-anydpi-v26/ic_launcher.xml'),
      'utf8',
    );
    expect(adaptiveXml).toContain('@color/ic_launcher_background');

    for (const d of ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi']) {
      for (const f of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
        expect(fs.existsSync(path.join(ANDROID_MAIN, 'res', d, f))).toBe(true);
      }
    }
  });

  test('4. 온보딩 B1 먼저 펼쳐보기 1탭 시 LivingFrame 오프라인 체험 즉시 진입', async () => {
    render(<AppRoot api={createFakeApi()} />);
    expect(screen.getByText('어르신으로 시작')).toBeTruthy();
    expect(screen.getByText('자녀로 시작')).toBeTruthy();
    const exploreBtn = screen.getByTestId('onboarding-explore-btn');
    await act(async () => {
      fireEvent.press(exploreBtn);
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

    const dreamXml = fs.readFileSync(path.join(ANDROID_MAIN, 'res/layout/dream_gahwa_frame.xml'), 'utf8');
    expect(dreamXml).toContain('android:background="#000000"');
    expect(dreamXml).toContain('android:textColor="#E89872"');
    expect(dreamXml).toContain('android:textSize="64sp"');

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
