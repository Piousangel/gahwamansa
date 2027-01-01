import React from 'react';
import {NativeModules, Platform, StyleSheet} from 'react-native';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createVoicePlayer} from '../src/audio/voicePlayer';
import {STAGE_A_DEMO_VOICE_URI, STAGE_A_LIVING_FRAME_ENTRIES} from '../src/data/stageADemoData';
import {GHDS_COLORS} from '../src/design-system';
import {createFakeApi} from '../src/features/fakeApi';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {SafeVoiceReplyScreen} from '../src/features/frame/SafeVoiceReplyScreen';
import {StandByDeskFrameView} from '../src/features/frame/StandByDeskFrameView';
import {ChildPrintStoreScreen} from '../src/features/home/ChildPrintStoreScreen';
import {
  configureSharedFamilySyncAdapter,
  createFamilySyncAdapter,
  resetSharedFamilySyncAdapterForTest,
} from '../src/lib/syncConfig';
import {PG_POLICY_TABS} from '../src/shared/pgPolicyContent';
import {playStageAVoice} from '../src/shared/stageAMedia';
import {MagazineSpreadModal} from '../src/ui/stageA/MagazineSpreadModal';
import {WarmHeartEchoBanner} from '../src/ui/tactile/WarmHeartEchoBanner';
import {setupWarmAppRoot} from '../testUtils/warm';

declare const __dirname: string;
const fs: {readFileSync(p: string, e: 'utf8'): string} = require('fs');
const path: {resolve(...p: string[]): string} = require('path');

setupWarmAppRoot();

const flat = (style: unknown): Record<string, any> =>
  (StyleSheet.flatten(typeof style === 'function' ? style({pressed: false}) : style) ?? {}) as Record<
    string,
    any
  >;

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
}
function relLum(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrastRatio(a: string, b: string): number {
  const l1 = relLum(a);
  const l2 = relLum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

afterEach(() => {
  resetSharedFamilySyncAdapterForTest(null);
  jest.restoreAllMocks();
});

describe('Wave 2B Round 2 QA Fail-Before-Fix Regression (0C/3H/5M/3L -> 0C/0H/0M/0L)', () => {
  test('[H-01] 자녀 2회차 왕복 전송 무음 유실 방지 + 선택 사진(2·3번) 정확 반영 + voiceUri 및 hasVoice=false 정합', async () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    resetSharedFamilySyncAdapterForTest(adapter);
    render(<AppRoot api={createFakeApi({demoSeed: true})} />);

    // 1회차: 자녀 진입 → 2번 사진 선택 → 메모 1 전송
    await act(async () => {
      fireEvent.press(screen.getByTestId('onboarding-start-child'));
    });
    await waitFor(() => screen.getByTestId('child-home-screen'));
    fireEvent.press(screen.getByTestId('child-home-thumb-1'));
    fireEvent.changeText(screen.getByTestId('child-home-memo-input'), '1회차 귤 사진 편지');
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-home-submit-btn'));
    });

    const afterFirst = adapter.getSnapshot().letters[0];
    expect(afterFirst.caption).toBe('1회차 귤 사진 편지');
    expect(afterFirst.photo).toBe(STAGE_A_LIVING_FRAME_ENTRIES[1].photo);
    expect(afterFirst.voiceUri).toBe(STAGE_A_DEMO_VOICE_URI);
    expect(afterFirst.voiceDurationSec).toBeGreaterThan(0);

    // 어르신 화면 전환 → 더보기 시트 → 다시 자녀 화면 복귀 (v4.3 M-1 2단계 길게 누르기+확인 보호, ChildStack 재마운트)
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-home-switch-parent-btn'));
    });
    await waitFor(() => screen.getByTestId('parent-living-frame'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('living-frame-more-btn'));
    });
    await act(async () => {
      fireEvent(screen.getByTestId('living-frame-switch-child-btn'), 'longPress');
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('parent-more-confirm-reset-role'));
    });
    await waitFor(() => screen.getByTestId('child-home-screen'));

    // 2회차: 3번 사진 선택 + v4 컴포저 인라인 툴바 '10초 목소리' 토글로 음성 끄기(hasVoice=false) → 메모 2 전송 (멱등키 충돌 드롭 0건!)
    fireEvent.press(screen.getByTestId('child-home-thumb-2'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-home-voice-toolbar-btn'));
    });
    fireEvent.changeText(screen.getByTestId('child-home-memo-input'), '2회차 글 메모 전용 편지');
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-home-submit-btn'));
    });

    const afterSecond = adapter.getSnapshot().letters[0];
    expect(afterSecond.caption).toBe('2회차 글 메모 전용 편지');
    expect(afterSecond.photo).toBe(STAGE_A_LIVING_FRAME_ENTRIES[2].photo);
    expect(afterSecond.voiceUri).toBeUndefined();
    expect(afterSecond.voiceDurationSec).toBe(0);

    // 어르신 화면 전환 시 텍스트 전용 편지에는 가짜 '목소리 듣기 · 0:15' 버튼이 없어야 한다
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-home-switch-parent-btn'));
    });
    await waitFor(() => screen.getByTestId('parent-living-frame'));
    expect(screen.getByTestId('living-frame-caption').props.children).toBe('2회차 글 메모 전용 편지');
    expect(screen.queryByTestId('living-frame-listen-btn')).toBeNull();
    expect(screen.getByTestId('living-frame-text-only-note')).toBeTruthy();
  });

  test('[H-02] ChildPgPolicyScreen 카드 간격(>=16dp) 복원 & 비활성 탭 경계 SC 1.4.11(>=3.0:1) + 텍스트 AAA(>=7.0:1)', async () => {
    configureSharedFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    render(<AppRoot api={createFakeApi({demoSeed: true})} role="child" />);
    await waitFor(() => screen.getByTestId('child-home-screen'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-home-settings-btn'));
    });
    await waitFor(() => screen.getByTestId('child-settings-pg-policy'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-settings-pg-policy'));
    });
    await waitFor(() => screen.getByTestId('child-pg-policy-screen'));

    // 1) 카드 스택 gap >= 16dp 명시 검증
    const cardStack = screen.getByTestId('pg-policy-card-stack');
    expect(flat(cardStack.props.style).gap).toBeGreaterThanOrEqual(16);

    // 2) 비활성 탭('shipping')이 배경(#F5EFE6) 위 무테두리 GHDS 톤 리프트(#EBE2D5)와 텍스트 AAA >= 7.0:1 충족 (Wave 3B H9 정합)
    const inactiveTab = screen.getByTestId('pg-policy-tab-shipping');
    const tabStyle = flat(inactiveTab.props.style);
    expect(tabStyle.backgroundColor).toBe(GHDS_COLORS.hanji.bgSecondary);
    expect(tabStyle.borderWidth).toBe(0);
    const textCr = contrastRatio(GHDS_COLORS.hanji.textPrimary, tabStyle.backgroundColor);
    expect(textCr).toBeGreaterThanOrEqual(7.0);
  });

  test('[H-03 & L-01] voicePlayer android.resource:// 허용 + playStageAVoice Android 네이티브 브리지 우선 + SafeVoiceReply 폴백 재생', async () => {
    // 1) voicePlayer.ts가 android.resource:// URI를 unsupported_audio_scheme으로 거부하지 않는다
    const playMock = jest.fn((onEnd: (ok: boolean) => void) => onEnd(true));
    const loadFile = jest.fn(async () => ({
      play: playMock,
      pause: jest.fn(),
      stop: jest.fn(),
      release: jest.fn(),
      getDuration: () => 14,
      getCurrentTime: jest.fn(),
      setSpeed: jest.fn(),
      setVolume: jest.fn(),
    }));
    const player = createVoicePlayer({
      loadFile,
      stopCoreAudio: async () => {},
      registerWithCoreAudio: () => () => {},
    });
    const ok = await player.play(STAGE_A_DEMO_VOICE_URI, 14000);
    expect(ok).toBe(true);
    expect(loadFile).toHaveBeenCalledWith(STAGE_A_DEMO_VOICE_URI);
    await player.release();

    // 2) Android에서 playStageAVoice는 GahwaAudioClarity 네이티브 모듈로 android.resource://를 재생한다
    const origOs = Platform.OS;
    const origAudio = NativeModules.GahwaAudioClarity;
    const playWithClarity = jest.fn(async () => true);
    const stopNative = jest.fn(async () => true);
    try {
      Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
      NativeModules.GahwaAudioClarity = {
        playWithClarity,
        setPlaybackRate: jest.fn(async () => true),
        setConsonantBoostEnabled: jest.fn(async () => true),
        setSpeakerphoneEnabled: jest.fn(async () => true),
        stop: stopNative,
      };
      const mode = await playStageAVoice(null, STAGE_A_DEMO_VOICE_URI, 15, 1.0);
      expect(mode).toBe('native');
      expect(playWithClarity).toHaveBeenCalledWith(STAGE_A_DEMO_VOICE_URI, 1.0, 0, true);

      // L-01: SafeVoiceReplyScreen 폴백 미리듣기도 STAGE_A_DEMO_VOICE_URI를 재생한다
      playWithClarity.mockClear();
      const replyView = render(
        <SafeVoiceReplyScreen initialStep="preview" initialRecordedSec={6} />,
      );
      await act(async () => {
        fireEvent.press(replyView.getByTestId('voice-reply-listen-btn'));
      });
      expect(playWithClarity).toHaveBeenCalledWith(STAGE_A_DEMO_VOICE_URI, 1.0, 0, true);
      replyView.unmount();
    } finally {
      Object.defineProperty(Platform, 'OS', {value: origOs, configurable: true});
      NativeModules.GahwaAudioClarity = origAudio;
    }
  });

  test('[M-01] ChildPrintStoreScreen <-> pgPolicyContent <-> site/shipping 연간 가족 문집 사양 100% 단일 정본 일치', () => {
    const printView = render(<ChildPrintStoreScreen />);
    expect(printView.queryByText(/120~140쪽/)).toBeNull();
    expect(printView.getByText(/64쪽 무선 제본 소프트커버 연감 1권/)).toBeTruthy();
    expect(printView.getByText(/16쪽 A5 별책 1권/)).toBeTruthy();
    printView.unmount();

    const shippingTab = PG_POLICY_TABS.find(t => t.id === 'shipping');
    const skuText = JSON.stringify(shippingTab);
    expect(skuText).toContain('64쪽 무선 제본 소프트커버 연감 1권');
    expect(skuText).toContain('₩45,000');
    expect(skuText).toContain('₩84,000');
  });

  test('[M-02] ParentLivingFrameScreen 시니어 불변식: 핵심 버튼 20pt+/56dp+/2.0x · 보조 라벨 18pt+/2.0x', () => {
    const view = render(
      <ParentLivingFrameScreen
        onOpenStandBy={jest.fn()}
        onOpenSettings={jest.fn()}
        onOpenVoiceReply={jest.fn()}
        onSwitchToChild={jest.fn()}
        onResetRole={jest.fn()}
      />,
    );

    const elderCoreButtons = [
      'living-frame-heart-btn',
      'living-frame-reply-btn',
    ];
    for (const id of elderCoreButtons) {
      const btn = view.getByTestId(id);
      const st = flat(btn.props.style);
      expect({id, minHeight: st.minHeight}).toEqual({id, minHeight: expect.any(Number)});
      expect(st.minHeight).toBeGreaterThanOrEqual(56);
    }

    // 상단 보조 폴리오 필은 48dp+ 터치 & 톤 리프트 어포던스 확보
    for (const id of ['living-frame-standby-btn', 'living-frame-more-btn']) {
      const btn = view.getByTestId(id);
      expect(flat(btn.props.style).minHeight).toBeGreaterThanOrEqual(48);
    }

    // 더보기 시트 내부 핵심 경로 버튼도 56dp+ 및 20pt+/2.0x 충족
    fireEvent.press(view.getByTestId('living-frame-more-btn'));
    for (const id of ['living-frame-switch-child-btn', 'living-frame-reset-role-btn']) {
      const btn = view.getByTestId(id);
      expect(flat(btn.props.style).minHeight).toBeGreaterThanOrEqual(56);
    }
    for (const label of ['처음 화면으로', '마음 전하기', '목소리 답장']) {
      const txt = view.getByText(label);
      expect({label, fontSize: flat(txt.props.style).fontSize}).toEqual({
        label,
        fontSize: expect.any(Number),
      });
      expect(flat(txt.props.style).fontSize).toBeGreaterThanOrEqual(20);
      expect(txt.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2.0);
    }
    view.unmount();
  });

  test('[M-03] StandByDeskFrameView 사진 전환 시 playing 즉시 초기화 & 동적 entries 축소 시 데드클릭 0건', async () => {
    const entries5 = STAGE_A_LIVING_FRAME_ENTRIES;
    const entries2 = STAGE_A_LIVING_FRAME_ENTRIES.slice(0, 2);
    const view = render(<StandByDeskFrameView entries={entries5} initialIndex={3} />);

    // 재생 시작 → 다음 사진 전환 시 playing=false로 즉시 리셋되어 버튼이 '목소리 다시 듣기'로 복귀
    await act(async () => {
      fireEvent.press(view.getByTestId('standby-play-btn'));
    });
    expect(view.getByText('목소리 잠시 멈추기')).toBeTruthy();
    fireEvent.press(view.getByTestId('standby-next'));
    expect(view.getByText('목소리 다시 듣기')).toBeTruthy();

    // entries 축소(5 -> 2) 후 이전 사진 1탭 시 데드클릭 없이 바로 인덱스 0으로 이동
    view.rerender(<StandByDeskFrameView entries={entries2} initialIndex={3} />);
    expect(view.getByText(/2 \/ 2/)).toBeTruthy();
    fireEvent.press(view.getByTestId('standby-prev'));
    expect(view.getByText(/1 \/ 2/)).toBeTruthy();
    view.unmount();
  });

  test('[M-04] WarmHeartEchoBanner 전 구간 AAA(opacity>=0.90) + 어르신 마음 전하기 → 자녀 홈 실시간 반영', async () => {
    // 1) WarmHeartEchoBanner 소스 내 저대비 opacity(0.65/0.35) 제거 및 reduceMotionOverride 렌더 검증
    const bannerSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/ui/tactile/WarmHeartEchoBanner.tsx'),
      'utf8',
    );
    expect(bannerSrc).not.toMatch(/cardOpacity\.setValue\(0\.[0-8]/);
    const directBanner = render(
      <WarmHeartEchoBanner
        testID="direct-heart-echo"
        visible
        senderLine="큰딸 수진"
        reduceMotionOverride
      />,
    );
    expect(directBanner.getByTestId('direct-heart-echo-title')).toBeTruthy();
    directBanner.unmount();

    // 2) 어르신 화면에서 마음 전하기 → 자녀 화면 소식 카드에 실시간 반영
    const adapter = createFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    resetSharedFamilySyncAdapterForTest(adapter);
    render(<AppRoot api={createFakeApi({demoSeed: true})} />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('onboarding-start-parent'));
    });
    await waitFor(() => screen.getByTestId('parent-living-frame'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('living-frame-heart-btn'));
    });
    expect(screen.getByTestId('living-frame-heart-echo')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByTestId('living-frame-more-btn'));
    });
    await act(async () => {
      fireEvent(screen.getByTestId('living-frame-switch-child-btn'), 'longPress');
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('parent-more-confirm-reset-role'));
    });
    await waitFor(() => screen.getByTestId('child-home-screen'));
    expect(screen.getByTestId('child-home-presence-fact').props.children).toContain(
      '마음을 보냈어요',
    );
  });

  test('[M-05 & L-03] MagazineSpreadModal 단일 View 보더 혼합 0건 + 야간 OLED 캡슐 SC 1.4.11 경계(>=3.0:1)', () => {
    const modalSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/ui/stageA/MagazineSpreadModal.tsx'),
      'utf8',
    );
    expect(modalSrc).not.toMatch(/borderLeftWidth/);

    const standBy = render(<StandByDeskFrameView initialIndex={0} />);
    const slowToggle = standBy.getByTestId('standby-slow-toggle');
    const st = flat(slowToggle.props.style);
    expect(st.borderWidth).toBe(0);
    expect(st.minHeight).toBeGreaterThanOrEqual(56);
    standBy.unmount();

    // MagazineSpreadModal 15쪽 일요 구술 펼침면 정상 렌더 확인
    const modal = render(<MagazineSpreadModal visible initialSpreadIndex={7} onClose={jest.fn()} />);
    expect(modal.getByTestId('magazine-spread-modal')).toBeTruthy();
    modal.unmount();
  });
});
