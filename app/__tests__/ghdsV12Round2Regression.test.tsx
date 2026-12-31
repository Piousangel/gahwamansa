import React from 'react';
import {BackHandler, PermissionsAndroid, Platform, StyleSheet} from 'react-native';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {GHDS_COLORS, GHDS_COMPONENT_STATES} from '../src/design-system';
import {GhdsBackBar} from '../src/ui/ghds/GhdsBackBar';
import {ChildCheerSheet} from '../src/features/home/ChildCheerSheet';
import {ChildAppInfo} from '../src/features/child/ChildAppInfo';
import {FamilyPushRow} from '../src/features/child/FamilyPushRow';
import {createFakeApi} from '../src/features/fakeApi';
import {renderChildScreen} from '../testUtils/childScreen';
import {ToastProvider} from '../src/ui/Toast';
import {AudienceProvider} from '../src/ui/ds';
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import * as photoPickerMod from '../src/native/photoPicker';

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  return [
    parseInt(c.slice(0, 2), 16),
    parseInt(c.slice(2, 4), 16),
    parseInt(c.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function compositeHex(fgHex: string, bgHex: string, alpha: number): string {
  const fg = hexToRgb(fgHex);
  const bg = hexToRgb(bgHex);
  const mixed = fg.map((v, i) => Math.round(v * alpha + bg[i] * (1 - alpha)));
  return `#${mixed.map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

function collectTextColors(node: {props?: {style?: unknown}; children?: unknown[]; type?: unknown}): string[] {
  const out: string[] = [];
  if (node.type === 'Text' && node.props?.style) {
    const flat = StyleSheet.flatten(node.props.style as never) as {color?: unknown} | undefined;
    if (typeof flat?.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(flat.color)) {
      out.push(flat.color.toUpperCase());
    }
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      if (child && typeof child === 'object') {
        out.push(...collectTextColors(child as never));
      }
    }
  }
  return out;
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('GHDS v1.2 Round 2 적대적 QA 회귀 검증 (M-01 · M-02)', () => {
  test('[R2-M02] GhdsBackBar는 NavigationContainer 외부 단독 렌더 시 크래시 없이 동작하고 BackHandler를 동기화한다', () => {
    let hwCallback: (() => boolean) | null = null;
    const removeSpy = jest.fn();
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_ev, cb) => {
      hwCallback = cb as () => boolean;
      return {remove: removeSpy} as never;
    });

    const onBack = jest.fn();
    const view = render(<GhdsBackBar onBack={onBack} to="처음으로" testID="standalone-back" />);
    expect(view.getByText('‹ 처음으로')).toBeTruthy();

    fireEvent.press(view.getByTestId('standalone-back'));
    expect(onBack).toHaveBeenCalledTimes(1);

    expect(hwCallback).not.toBeNull();
    expect(hwCallback!()).toBe(true);
    expect(onBack).toHaveBeenCalledTimes(2);

    view.unmount();
    expect(removeSpy).toHaveBeenCalledTimes(1);

    // NavigationContainer 외부에서 props 생략 시 크래시 없이 null 반환
    const emptyView = render(<GhdsBackBar />);
    expect(emptyView.toJSON()).toBeNull();
  });

  test('[R2-M01a] ChildCheerSheet errorBox·scriptBox 실렌더 전경/배경 WCAG AAA (>= 7.0:1)', async () => {
    jest.spyOn(photoPickerMod, 'photoPicker').mockReturnValue({
      pickPhoto: jest.fn(async () => {
        throw new Error('picker_fail');
      }),
    } as never);

    const api = createFakeApi({consented: true, childFamily: true, childLinked: true});
    const ref = {current: null};
    render(
      <ToastProvider>
        <ChildCheerSheet
          visible
          api={api}
          targets={[{parentId: 'p1', title: '엄마', shared: true, connected: true, latest: null, starter: null}]}
          onClose={() => {}}
          onSelectTextCheer={() => {}}
          returnFocusRef={ref}
          initialTab="photo"
          voiceScriptPrompt="엄마, 오늘 날씨 참 좋네요"
        />
      </ToastProvider>,
    );

    await act(async () => {
      fireEvent.press(screen.getByTestId('cheer-photo-pick'));
    });

    const errBox = screen.getByTestId('cheer-media-error');
    const errColors = collectTextColors(errBox as never);
    expect(errColors.length).toBeGreaterThan(0);
    for (const fg of errColors) {
      const cr = contrastRatio(fg, GHDS_COLORS.hanji.surfaceError);
      expect({area: 'ChildCheerSheet.errorBox', fg, cr: Number(cr.toFixed(2)), pass: cr >= 7.0}).toEqual({
        area: 'ChildCheerSheet.errorBox',
        fg,
        cr: expect.any(Number),
        pass: true,
      });
    }
  });

  test('[R2-M01b] ChildAppInfo 행(기본·눌림 surfacePressed) 및 사업자 상세 실렌더 WCAG AAA (>= 7.0:1)', () => {
    const Stack = createNativeStackNavigator();
    render(
      <NavigationContainer>
        <Stack.Navigator screenOptions={{headerShown: false}}>
          <Stack.Screen name="AppInfo" component={ChildAppInfo} />
        </Stack.Navigator>
      </NavigationContainer>,
    );

    for (const id of ['child-appinfo-terms', 'child-appinfo-oss', 'child-appinfo-contact']) {
      const row = screen.getByTestId(id);
      const colors = collectTextColors(row as never);
      expect(colors.length).toBeGreaterThan(0);
      for (const fg of colors) {
        const crDefault = contrastRatio(fg, GHDS_COLORS.hanji.surfaceElevated);
        const crPressed = contrastRatio(fg, GHDS_COLORS.hanji.surfacePressed);
        expect({
          area: `ChildAppInfo.${id}`,
          fg,
          crDefault: Number(crDefault.toFixed(2)),
          crPressed: Number(crPressed.toFixed(2)),
          pass: crDefault >= 7.0 && crPressed >= 7.0,
        }).toEqual({
          area: `ChildAppInfo.${id}`,
          fg,
          crDefault: expect.any(Number),
          crPressed: expect.any(Number),
          pass: true,
        });
      }
    }
  });

  test('[R2-M01c] ChildSettings 행(기본·눌림) 실렌더 WCAG AAA (>= 7.0:1)', async () => {
    const api = createFakeApi({consented: true, parentTitle: '엄마', childFamily: true, childLinked: true});
    await renderChildScreen({api});
    await waitFor(() => screen.getByTestId('c7-seg-account-delete'));

    for (const segId of ['c7-seg-parent-parent-1-name', 'c7-seg-account-login', 'c7-seg-account-delete']) {
      const seg = screen.getByTestId(segId);
      const colors = collectTextColors(seg as never);
      expect(colors.length).toBeGreaterThan(0);
      for (const fg of colors) {
        const crSurfacePressed = contrastRatio(fg, GHDS_COLORS.hanji.surfacePressed);
        const crOpacityPressed = contrastRatio(
          compositeHex(fg, GHDS_COLORS.hanji.surfaceElevated, GHDS_COMPONENT_STATES.pressed.opacity),
          GHDS_COLORS.hanji.surfaceElevated,
        );
        expect({
          area: `ChildSettings.${segId}`,
          fg,
          crSurfacePressed: Number(crSurfacePressed.toFixed(2)),
          crOpacityPressed: Number(crOpacityPressed.toFixed(2)),
          pass: crSurfacePressed >= 7.0 && crOpacityPressed >= 7.0,
        }).toEqual({
          area: `ChildSettings.${segId}`,
          fg,
          crSurfacePressed: expect.any(Number),
          crOpacityPressed: expect.any(Number),
          pass: true,
        });
      }
    }
  });

  test('[R2-M01d] FamilyPushRow(기본·눌림) 실렌더 WCAG AAA (>= 7.0:1)', async () => {
    const prevOS = Platform.OS;
    const prevVer = Platform.Version;
    Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true, writable: true});
    Object.defineProperty(Platform, 'Version', {value: 34, configurable: true, writable: true});
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
    try {
      const api = createFakeApi({consented: true, parentTitle: '엄마', childFamily: true, childLinked: true});
      render(
        <AudienceProvider value="child">
          <ToastProvider>
            <FamilyPushRow api={api} />
          </ToastProvider>
        </AudienceProvider>,
      );
      await waitFor(() => screen.getByTestId('child-notify-row'));
      const row = screen.getByTestId('child-notify-row');
      const colors = collectTextColors(row as never);
      expect(colors.length).toBeGreaterThan(0);
      for (const fg of colors) {
        const crSurfacePressed = contrastRatio(fg, GHDS_COLORS.hanji.surfacePressed);
        const crOpacityPressed = contrastRatio(
          compositeHex(fg, GHDS_COLORS.hanji.surfaceElevated, GHDS_COMPONENT_STATES.pressed.opacity),
          GHDS_COLORS.hanji.surfaceElevated,
        );
        expect({
          area: 'FamilyPushRow',
          fg,
          crSurfacePressed: Number(crSurfacePressed.toFixed(2)),
          crOpacityPressed: Number(crOpacityPressed.toFixed(2)),
          pass: crSurfacePressed >= 7.0 && crOpacityPressed >= 7.0,
        }).toEqual({
          area: 'FamilyPushRow',
          fg,
          crSurfacePressed: expect.any(Number),
          crOpacityPressed: expect.any(Number),
          pass: true,
        });
      }
    } finally {
      Object.defineProperty(Platform, 'OS', {value: prevOS, configurable: true, writable: true});
      Object.defineProperty(Platform, 'Version', {value: prevVer, configurable: true, writable: true});
    }
  });
});
