import React from 'react';
import {StyleSheet} from 'react-native';
import {render} from '@testing-library/react-native';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {StandByDeskFrameView} from '../src/features/frame/StandByDeskFrameView';
import {SafeVoiceReplyScreen} from '../src/features/frame/SafeVoiceReplyScreen';
import {SundayInterviewScreen} from '../src/features/interview/SundayInterviewScreen';
import {SundayArchiveScreen} from '../src/features/interview/SundayArchiveScreen';
import {RoleSelect, resetFirstScreenMotion} from '../src/features/link/RoleSelect';
import {finishFlight} from '../src/app/splash';
import {hybridColors} from '../src/theme/hybridTokens';

declare const __dirname: string;
const fs: {readFileSync(p: string, e: 'utf8'): string} = require('fs');
const path: {join(...p: string[]): string; resolve(...p: string[]): string} = require('path');

const SRC_ROOT = path.resolve(__dirname, '../src');

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  return [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16)];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function flatStyle(style: unknown): Record<string, unknown> {
  if (typeof style === 'function') {
    return (StyleSheet.flatten(style({pressed: false})) ?? {}) as Record<string, unknown>;
  }
  return (StyleSheet.flatten(style as never) ?? {}) as Record<string, unknown>;
}

describe('Wave 1 Pod B — ParentStack 20pt+ 시니어 타이포·터치타겟·간격·WCAG AAA 전수 감사', () => {
  beforeEach(() => {
    resetFirstScreenMotion();
    finishFlight();
  });

  test('[S-01] StageA 어르신 텍스트 역할(elderBody/elderLabel/elderButton/elderCounter) 전 항목 >= 20pt', () => {
    const voiceView = render(<SafeVoiceReplyScreen />);
    const timerStyle = flatStyle(voiceView.getByTestId('voice-reply-timer').props.style);
    expect(timerStyle.fontSize).toBeGreaterThanOrEqual(20);

    const recipientStyle = flatStyle(voiceView.getByTestId('voice-reply-recipient').props.style);
    expect(recipientStyle.fontSize).toBeGreaterThanOrEqual(20);

    const startBtn = voiceView.getByTestId('voice-reply-start-btn');
    const startBtnStyle = flatStyle(startBtn.props.style);
    expect(startBtnStyle.minHeight).toBeGreaterThanOrEqual(56);
    expect(startBtnStyle.minWidth).toBeGreaterThanOrEqual(48);

    const interviewView = render(<SundayInterviewScreen />);
    const reassureStyle = flatStyle(interviewView.getByTestId('sunday-reassure').props.style);
    expect(reassureStyle.fontSize).toBeGreaterThanOrEqual(20);

    const primSrc = fs.readFileSync(path.join(SRC_ROOT, 'ui/stageA/Primitives.tsx'), 'utf8');
    const elderRoles = ['elderBrand', 'elderQuestion', 'elderCaption', 'elderSubtitle', 'elderBody', 'elderLabel', 'elderButton', 'elderCounter'];
    for (const role of elderRoles) {
      const m = primSrc.match(new RegExp(`${role}:\\s*\\{[^}]*fontSize:\\s*(\\d+(?:\\.\\d+)?)`));
      expect(m).not.toBeNull();
      expect(Number(m![1])).toBeGreaterThanOrEqual(20);
    }
  });

  test('[S-02] ParentLivingFrameScreen & StandByDeskFrameView 핵심 읽기 텍스트·주 CTA >= 20pt, 모든 터치타겟 >= 48dp & minWidth >= 48dp, 본문 200% 큰글씨 허용', () => {
    const living = render(
      <ParentLivingFrameScreen
        onOpenStandBy={() => {}}
        onOpenVoiceReply={() => {}}
        onOpenSundayInterview={() => {}}
        onOpenSettings={() => {}}
      />,
    );

    // 캡션 20pt+ & 200% 폰트 스케일 허용(maxFontSizeMultiplier >= 2)
    const captionNode = living.getByTestId('living-frame-caption');
    const captionStyle = flatStyle(captionNode.props.style);
    expect(captionStyle.fontSize).toBeGreaterThanOrEqual(20);
    expect(captionNode.props.allowFontScaling).not.toBe(false);
    expect(captionNode.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);

    // 일요일 이야기 안내 본문 20pt+
    const sundayGuide = living.getByText('편하게 3분까지 들려주세요. 가족 모두가 오래 간직해요');
    expect(flatStyle(sundayGuide.props.style).fontSize).toBeGreaterThanOrEqual(20);

    // 주 CTA(목소리 듣기 / 일요일 이야기 남기기) minHeight >= 56, minWidth >= 48, 텍스트 >= 20pt
    const listenBtn = living.getByTestId('living-frame-listen-btn');
    const listenStyle = flatStyle(listenBtn.props.style);
    expect(listenStyle.minHeight).toBeGreaterThanOrEqual(56);
    expect(listenStyle.minWidth).toBeGreaterThanOrEqual(48);
    const listenText = living.getByText(/목소리 듣기/);
    expect(flatStyle(listenText.props.style).fontSize).toBeGreaterThanOrEqual(20);

    // 야간 OLED 액자
    const standby = render(<StandByDeskFrameView initialControlsOpen clockLabel="오전 9:12" />);
    const subtitleNode = standby.getByTestId('standby-subtitle');
    expect(flatStyle(subtitleNode.props.style).fontSize).toBeGreaterThanOrEqual(20);
    expect(subtitleNode.props.maxFontSizeMultiplier).toBeGreaterThanOrEqual(2);

    const slowBtn = standby.getByTestId('standby-slow-toggle');
    const slowBtnStyle = flatStyle(slowBtn.props.style);
    expect(slowBtnStyle.minHeight).toBeGreaterThanOrEqual(56);
    expect(slowBtnStyle.minWidth).toBeGreaterThanOrEqual(48);
    expect(flatStyle(standby.getByText('0.85x 또렷 듣기 · 켜짐').props.style).fontSize).toBeGreaterThanOrEqual(20);

    // 온보딩 어르신 시작 버튼
    const onboard = render(<RoleSelect onChoose={() => {}} />);
    const startParent = onboard.getByTestId('onboarding-start-parent');
    expect(flatStyle(startParent.props.style).minHeight).toBeGreaterThanOrEqual(56);
    expect(flatStyle(onboard.getByText('어르신으로 시작').props.style).fontSize).toBeGreaterThanOrEqual(20);
    onboard.unmount();
  });

  test('[S-03] ParentStack 핵심 화면 인접 터치 요소 최소 간격 >= 12dp 및 VoiceWavePlayerCard closeBtn >= 48dp', () => {
    const checkMinGap = (relPath: string, styleNames: string[]) => {
      const src = fs.readFileSync(path.join(SRC_ROOT, relPath), 'utf8');
      for (const name of styleNames) {
        const m = src.match(new RegExp(`${name}:\\s*\\{([^}]*)\\}`));
        expect(m).not.toBeNull();
        const gapMatch = m![1].match(/gap:\s*(\d+(?:\.\d+)?)/);
        expect(gapMatch).not.toBeNull();
        expect(Number(gapMatch![1])).toBeGreaterThanOrEqual(12);
      }
    };

    checkMinGap('features/frame/ParentLivingFrameScreen.tsx', ['folioRight', 'actionsBlock', 'gestureBar']);
    checkMinGap('features/frame/StandByDeskFrameView.tsx', ['belowRow']);
    checkMinGap('features/frame/SafeVoiceReplyScreen.tsx', ['twoColRow', 'quickButtons']);
    checkMinGap('features/interview/SundayInterviewScreen.tsx', ['topBar', 'chapterGrid', 'weekNavRow', 'actionStack', 'twoColRow']);
    checkMinGap('features/interview/SundayArchiveScreen.tsx', ['actionRow']);
    checkMinGap('features/link/RoleSelect.tsx', ['capsuleStack', 'actionsWrap']);

    const voiceCardSrc = fs.readFileSync(path.join(SRC_ROOT, 'ui/ds/VoiceWavePlayerCard.tsx'), 'utf8');
    const closeMatch = voiceCardSrc.match(/closeBtn:\s*\{([^}]*)\}/);
    expect(closeMatch).not.toBeNull();
    const minH = Number(closeMatch![1].match(/minHeight:\s*(\d+)/)?.[1] ?? 0);
    const minW = Number(closeMatch![1].match(/minWidth:\s*(\d+)/)?.[1] ?? 0);
    expect(minH).toBeGreaterThanOrEqual(48);
    expect(minW).toBeGreaterThanOrEqual(48);

    // SundayArchiveScreen도 렌더링 정상 확인
    const archive = render(<SundayArchiveScreen />);
    expect(archive.getByTestId('parent-sunday-archive')).toBeTruthy();
  });

  test('[S-04] Day 코튼 한지(#F5EFE6/#EBE2D5) 및 Night True Black OLED(#000000/#26170F) 전 텍스트 토큰 쌍 WCAG 2.1 AAA >= 7.0:1', () => {
    const pairs: readonly [string, string, string][] = [
      ['espresso on cottonHanji', hybridColors.espresso, hybridColors.cottonHanji],
      ['espressoMeta on cottonHanji', hybridColors.espressoMeta, hybridColors.cottonHanji],
      ['espressoMetaSoft on cottonHanji', hybridColors.espressoMetaSoft, hybridColors.cottonHanji],
      ['waxInk on cottonHanji', hybridColors.waxInk, hybridColors.cottonHanji],
      ['espresso on pressedPaper', hybridColors.espresso, hybridColors.pressedPaper],
      ['espressoMeta on pressedPaper', hybridColors.espressoMeta, hybridColors.pressedPaper],
      ['espressoMetaSoft on pressedPaper', hybridColors.espressoMetaSoft, hybridColors.pressedPaper],
      ['waxInk on pressedPaper', hybridColors.waxInk, hybridColors.pressedPaper],
      ['cottonHanji on espresso', hybridColors.cottonHanji, hybridColors.espresso],
      ['warmCream on waxCta', hybridColors.warmCream, hybridColors.waxCta],
      ['waxInk on recordSoft', hybridColors.waxInk, hybridColors.recordSoft],
      ['oledAmber on oledBlack', hybridColors.oledAmber, hybridColors.oledBlack],
      ['oledAmberCream on oledBlack', hybridColors.oledAmberCream, hybridColors.oledBlack],
      ['oledAmberMeta on oledBlack', hybridColors.oledAmberMeta, hybridColors.oledBlack],
      ['oledAmberPillText on oledAmberPill', hybridColors.oledAmberPillText, hybridColors.oledAmberPill],
      ['oledAmberMeta on oledSurface', hybridColors.oledAmberMeta, hybridColors.oledSurface],
    ];

    for (const [label, fg, bg] of pairs) {
      const ratio = contrastRatio(fg, bg);
      expect({label, passAAA: ratio >= 7.0}).toEqual({label, passAAA: true});
    }
  });
});
