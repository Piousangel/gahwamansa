import React from 'react';
import {StyleSheet} from 'react-native';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {finishBoot, finishFlight} from '../src/app/splash';
import {createFakeApi} from '../src/features/fakeApi';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {StandByDeskFrameView} from '../src/features/frame/StandByDeskFrameView';
import {ChildHome} from '../src/features/home/ChildHome';
import {ChildAlbumScreen} from '../src/features/home/ChildAlbumScreen';
import {ChildPrintStoreScreen} from '../src/features/home/ChildPrintStoreScreen';
import {resetFirstScreenMotion} from '../src/features/link/RoleSelect';
import {isKstNightQuietHour} from '../src/lib/kstDate';
import {stageAColors} from '../src/ui/stageA/stageATokens';

declare const __dirname: string;
const fs: {existsSync(p: string): boolean; readFileSync(p: string, enc: 'utf8'): string} = require('fs');
const path: {resolve(...parts: string[]): string; join(...parts: string[]): string} = require('path');

const APP_ROOT = path.resolve(__dirname, '..');
const ANDROID_MAIN = path.join(APP_ROOT, 'android/app/src/main');
const ANDROID_STAGING = path.join(APP_ROOT, 'android/app/src/staging');
const JAVA_ROOT = path.join(ANDROID_MAIN, 'java/com/bumojasik/app');

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({width: 390, height: 844, scale: 2, fontScale: 1}),
}));

describe('가화만사성 v2 저녁 실기기용 딥 크래프트 7대 축 검증', () => {
  beforeEach(() => {
    resetFirstScreenMotion();
    finishBoot();
    finishFlight();
  });

  test('1. 온보딩 Aura Zero-Touch: 표지 라벨 + 1탭 "연결 없이 가족 액자 먼저 둘러보기"로 즉시 LivingFrame 진입', async () => {
    render(<AppRoot api={createFakeApi()} />);
    expect(screen.getByTestId('cover-eyebrow', {includeHiddenElements: true})).toBeTruthy();
    const previewBtn = screen.getByTestId('first-preview-demo-btn');
    expect(previewBtn).toBeTruthy();

    await act(async () => {
      fireEvent.press(previewBtn);
    });

    await waitFor(() => {
      expect(screen.getByTestId('parent-living-frame')).toBeTruthy();
    });
  });

  test('2. 부모님 LivingFrame: 1/5 페이지, 한지(#FAF6F0)·먹빛(#1F1C18) 토큰, 1탭 따뜻한 마음 3중 피드백', async () => {
    const onSendWarmHeart = jest.fn();
    const view = render(<ParentLivingFrameScreen onSendWarmHeart={onSendWarmHeart} />);

    expect(stageAColors.paper).toBe('#FAF6F0');
    expect(stageAColors.inkPrimary).toBe('#1F1C18');
    expect(view.getByTestId('living-frame-counter').props.children).toBe('1 / 5');
    expect(view.getByTestId('living-frame-date').props.children).toContain('오늘 오전');

    // 1탭 따뜻한 마음 보내기 (비오버레이 · 색상+아이콘+문구 3중 표기)
    expect(view.queryByTestId('living-frame-heart-feedback')).toBeNull();
    fireEvent.press(view.getByTestId('living-frame-heart-btn'));
    expect(onSendWarmHeart).toHaveBeenCalledTimes(1);
    expect(view.getByTestId('living-frame-heart-feedback')).toBeTruthy();
    expect(view.getByText('수진님께 따뜻한 마음을 전했어요')).toBeTruthy();

    // 목소리 재생 상태 명시 안내
    await act(async () => {
      fireEvent.press(view.getByTestId('living-frame-listen-btn'));
    });
    expect(view.getByText('목소리 재생 중 · 아래 버튼으로 멈출 수 있어요')).toBeTruthy();
  });

  test('3. StandByDeskFrameView Apple StandBy Night Mode HIG: True Black #000000 · 58px 시계 · 0.85x 3중 표기 · KST 23:00~06:30 경계', () => {
    // KST 경계 검증 (UTC+9): 22:59(13:59Z) -> false, 23:00(14:00Z) -> true, 06:29(21:29Z) -> true, 06:30(21:30Z) -> false
    expect(isKstNightQuietHour(new Date('2026-12-29T13:59:00Z'))).toBe(false);
    expect(isKstNightQuietHour(new Date('2026-12-29T14:00:00Z'))).toBe(true);
    expect(isKstNightQuietHour(new Date('2026-12-28T21:29:00Z'))).toBe(true);
    expect(isKstNightQuietHour(new Date('2026-12-28T21:30:00Z'))).toBe(false);

    const view = render(
      <StandByDeskFrameView
        initialControlsOpen
        initialSlowClear
        nightModeOverride
        clockLabel="오후 11:20"
      />,
    );

    const rootStyle = StyleSheet.flatten(view.getByTestId('parent-standby-frame').props.style);
    expect(rootStyle.backgroundColor).toBe('#000000');

    const clockStyle = StyleSheet.flatten(view.getByTestId('standby-clock').props.style);
    expect(clockStyle.fontSize).toBeGreaterThanOrEqual(56);
    expect(clockStyle.color).toBe('#F4A574');

    expect(view.getByText('켜짐 · 또렷하게')).toBeTruthy();
    expect(view.getByText('0.85x 또렷 듣기 켜짐 · 또렷하게')).toBeTruthy();

    fireEvent.press(view.getByTestId('standby-slow-toggle'));
    expect(view.getByText('보통 속도')).toBeTruthy();
    expect(view.getByText('0.85x 또렷 듣기 꺼짐 · 보통 속도')).toBeTruthy();

    // 주간 전환 시 #12100E 전환 확인
    fireEvent.press(view.getByTestId('standby-night-toggle'));
    const dayStyle = StyleSheet.flatten(view.getByTestId('parent-standby-frame').props.style);
    expect(dayStyle.backgroundColor).toBe('#12100E');
  });

  test('4. 자녀 3탭 v2 업그레이드: 보내기(일요 질문 1탭 연계) · 가족 앨범(2026년 12월 연대기+교정 배지) · 종이 소식지(12/18장 진행률+무구독)', () => {
    const sendView = render(<ChildHome showStandaloneTabs />);
    expect(sendView.getByTestId('child-home-arrival-badge')).toBeTruthy();
    expect(sendView.getByTestId('child-home-sunday-prompt')).toBeTruthy();
    fireEvent.press(sendView.getByTestId('child-home-sunday-prompt-btn'));
    expect(sendView.getByTestId('child-home-memo-input').props.value).toContain('어릴 적 뛰놀던 골목');

    const albumView = render(<ChildAlbumScreen showStandaloneTabs />);
    expect(albumView.getByTestId('child-album-chronicle-header')).toBeTruthy();
    expect(albumView.getByText(/2026년 12월 · 가족 이야기 5편/)).toBeTruthy();
    expect(albumView.getByTestId('child-album-sunday-section')).toBeTruthy();
    expect(albumView.getByTestId('child-album-polish-badge-1')).toBeTruthy();
    expect(albumView.getByText('10초 다듬기 필요')).toBeTruthy();
    expect(albumView.getAllByText('원고 다듬기 완료').length).toBeGreaterThanOrEqual(1);

    const printView = render(<ChildPrintStoreScreen recordedStoryCount={12} showStandaloneTabs />);
    expect(printView.getByTestId('print-issue-masthead')).toBeTruthy();
    expect(printView.getByTestId('print-magazine-progress')).toBeTruthy();
    expect(printView.getByText('이번 호 사진 12 / 18장 모임')).toBeTruthy();
    expect(printView.queryByText(/구독/)).toBeNull();
  });

  test('5. .staging 실기기 보정 3건 main 정식 통합 검증 (동적 패키지 URI · 드로어블 디코딩 · staging dream XML)', () => {
    // ① GahwaAudioClarityModule.kt: android.resource://com.bumojasik.app/... -> reactContext.packageName 동적 해석
    const audioKt = fs.readFileSync(path.join(JAVA_ROOT, 'audio/GahwaAudioClarityModule.kt'), 'utf8');
    expect(audioKt).toContain('internal fun resolveResourceUri(uri: String, currentPackageName: String): String');
    expect(audioKt).toContain('resolveResourceUri(uri, reactContext.packageName)');
    expect(audioKt).toContain('android.resource://$currentPackageName$tail');

    // ② GahwaFamilyWidgetProvider.kt & GahwaDreamService.kt: src_assets_stagea_* 드로어블 디코딩 + StandBy Night True Black
    const widgetKt = fs.readFileSync(path.join(JAVA_ROOT, 'widget/GahwaFamilyWidgetProvider.kt'), 'utf8');
    expect(widgetKt).toContain('src_assets_stagea_');
    expect(widgetKt).toContain('extractDrawableName');
    expect(widgetKt).toContain('getIdentifier(drawableName, "drawable", context.packageName)');
    expect(widgetKt).toContain('DEFAULT_BUNDLED_PHOTO_DRAWABLE');

    const dreamKt = fs.readFileSync(path.join(JAVA_ROOT, 'dream/GahwaDreamService.kt'), 'utf8');
    const dreamXml = fs.readFileSync(path.join(ANDROID_MAIN, 'res/layout/dream_gahwa_frame.xml'), 'utf8');
    expect(dreamKt).toContain('GahwaFamilyWidgetProvider.extractDrawableName');
    expect(dreamKt).toContain('Color.BLACK');
    expect(dreamKt).toContain('#F4A574');
    expect(dreamXml).toContain('android:textSize="58sp"');
    expect(dreamXml).toContain('android:fontFeatureSettings="tnum"');

    // ③ app/android/app/src/staging/res/xml/gahwa_dream_info.xml: .staging MainActivity 연결
    const stagingDreamInfoPath = path.join(ANDROID_STAGING, 'res/xml/gahwa_dream_info.xml');
    expect(fs.existsSync(stagingDreamInfoPath)).toBe(true);
    const stagingDreamInfo = fs.readFileSync(stagingDreamInfoPath, 'utf8');
    expect(stagingDreamInfo).toContain('com.bumojasik.app.staging/com.bumojasik.app.MainActivity');
  });
});
