import React from 'react';
import {NativeModules, Platform, StyleSheet} from 'react-native';
import {act, fireEvent, render} from '@testing-library/react-native';
import {ChildPrintStoreScreen} from '../src/features/home/ChildPrintStoreScreen';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {StandByDeskFrameView} from '../src/features/frame/StandByDeskFrameView';
import {RoleSelect, resetFirstScreenMotion} from '../src/features/link/RoleSelect';
import {finishFlight} from '../src/app/splash';
import {resetFeaturesForTest, setFeature, isFeatureOn} from '../src/lib/features';
import {startStageARecording} from '../src/shared/stageAMedia';
import * as voiceRecorderMod from '../src/native/voiceRecorder';
import {buildMonthlyMagazine16p, POD_FORBIDDEN_COPY_RE} from '../src/shared/podPdfCore';
import {STAGE_A_LIVING_FRAME_ENTRIES} from '../src/data/stageADemoData';

declare const __dirname: string;
const fs: {readFileSync(p: string, e: 'utf8'): string} = require('fs');
const path: {join(...p: string[]): string; resolve(...p: string[]): string} = require('path');

const REPO_ROOT = path.resolve(__dirname, '../..');
const SRC_ROOT = path.resolve(__dirname, '../src');

describe('Wave 3 적대적 QA REVISE 전결함 Fail-before-fix 회귀 검증', () => {
  beforeEach(() => {
    resetFeaturesForTest();
    resetFirstScreenMotion();
    finishFlight();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('[H-01] 2슬롯 QR 외곽 >= 29.5mm(순수 흑색 모듈 >= 22.5mm 확보) 및 verify-pod-pdf.mjs 다중 QR 검증 지원', () => {
    const exportSrc = fs.readFileSync(path.join(REPO_ROOT, 'scripts/export-magazine-pod-pdf.mjs'), 'utf8');
    // HTML renderPhotoSlotDual QR >= 29.5mm
    const dualHtmlMatch = exportSrc.match(/renderPhotoSlotDual[\s\S]*?renderQrSvg\([^,]+,\s*(\d+(?:\.\d+)?)\)/);
    expect(dualHtmlMatch).not.toBeNull();
    expect(Number(dualHtmlMatch![1])).toBeGreaterThanOrEqual(29.5);

    // CoreGraphics dual-slot QR >= 29.5mm
    const dualCgMatch = exportSrc.match(/slots\.count >= 2[\s\S]*?drawQr\([^)]*cgRect\([^,]+,\s*[^,]+,\s*(\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?)\)/);
    expect(dualCgMatch).not.toBeNull();
    expect(Number(dualCgMatch![1])).toBeGreaterThanOrEqual(29.5);

    // verify-pod-pdf.mjs 다중 QR 검증(상/하 슬롯 지원)
    const verifySrc = fs.readFileSync(path.join(REPO_ROOT, 'scripts/verify-pod-pdf.mjs'), 'utf8');
    expect(verifySrc).toMatch(/decode_all_qrs_opencv|detectAndDecodeMulti|qrItems/);
  });

  test('[H-03] ChildPrintStoreScreen 정기 청구·매월 안전결제·양장본 문구 0건 및 단권 주문형 순수 실물 책자 문구 일치', () => {
    const src = fs.readFileSync(path.join(SRC_ROOT, 'features/home/ChildPrintStoreScreen.tsx'), 'utf8');
    expect(src).not.toMatch(/매월|다음 달부터|첫 권 체험|양장본/);
    expect(src).toMatch(/정기 청구 없음/);
    expect(src).toMatch(/코튼 한지 책자/);

    const view = render(<ChildPrintStoreScreen />);
    expect(view.queryByText(/매월|다음 달부터|첫 권 체험|양장본/)).toBeNull();
    expect(view.getAllByText(/정기 청구 없음/).length).toBeGreaterThanOrEqual(1);
  });

  test('[H-04] voicePhotoLetters=false 시 RECORD_AUDIO 네이티브 녹음 호출 0회 가드 + ParentLivingFrameScreen 0.85x 또렷 듣기 토글 실연동', async () => {
    expect(isFeatureOn('voicePhotoLetters')).toBe(false);
    const startMock = jest.fn(async (maxDurationMs = 30_000) => ({uri: 'file:///never.m4a', maxDurationMs}));
    jest.spyOn(voiceRecorderMod, 'voiceRecorder').mockReturnValue({
      startRecording: startMock,
      stopRecording: jest.fn(async () => ({
        uri: 'file:///never.m4a',
        durationMs: 1000,
        sizeBytes: 1024,
        mimeType: 'audio/mp4' as const,
      })),
      cancelRecording: jest.fn(async () => {}),
      deleteLocalFile: jest.fn(async () => true),
    });

    const offRes = await startStageARecording(30_000);
    expect(offRes.mode).toBe('fallback');
    expect(startMock).not.toHaveBeenCalled();

    setFeature('voicePhotoLetters', true);
    const onRes = await startStageARecording(30_000);
    expect(onRes.mode).toBe('native');
    expect(startMock).toHaveBeenCalledTimes(1);

    // ParentLivingFrameScreen 0.85x 또렷 듣기 토글 검증
    const origOs = Platform.OS;
    const origAudio = NativeModules.GahwaAudioClarity;
    const playWithClarity = jest.fn(async () => true);
    const setSlowClearMode = jest.fn(async () => true);
    try {
      Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
      NativeModules.GahwaAudioClarity = {
        playWithClarity,
        setPlaybackRate: setSlowClearMode,
        setConsonantBoostEnabled: jest.fn(async () => true),
        setSpeakerphoneEnabled: jest.fn(async () => true),
        stop: jest.fn(async () => true),
      };
      const entry = {
        ...STAGE_A_LIVING_FRAME_ENTRIES[0],
        voiceUri: 'file:///cache/voice-clarity.m4a',
      };
      const living = render(<ParentLivingFrameScreen entries={[entry]} />);
      const clarityBtn = living.getByTestId('living-frame-clarity-toggle');
      const clarityStyle = StyleSheet.flatten(
        typeof clarityBtn.props.style === 'function' ? clarityBtn.props.style({pressed: false}) : clarityBtn.props.style,
      );
      expect(clarityStyle.minHeight).toBeGreaterThanOrEqual(48);

      await act(async () => {
        fireEvent.press(clarityBtn);
      });
      await act(async () => {
        fireEvent.press(living.getByTestId('living-frame-listen-btn'));
      });
      expect(playWithClarity).toHaveBeenCalledWith('file:///cache/voice-clarity.m4a', 0.85, 400, true);
    } finally {
      Object.defineProperty(Platform, 'OS', {value: origOs, configurable: true});
      NativeModules.GahwaAudioClarity = origAudio;
    }
  });

  test('[M-01] 360dp 2~3열 버튼 flexWrap: wrap 보강 및 hitSlop <= 4dp 데드존 보호', () => {
    const checkWrap = (relPath: string, styleNames: string[]) => {
      const src = fs.readFileSync(path.join(SRC_ROOT, relPath), 'utf8');
      for (const name of styleNames) {
        const m = src.match(new RegExp(`${name}:\\s*\\{([^}]*)\\}`));
        expect(m).not.toBeNull();
        expect(m![1]).toMatch(/flexWrap:\s*'wrap'/);
      }
    };
    checkWrap('features/frame/SafeVoiceReplyScreen.tsx', ['twoColRow']);
    checkWrap('features/interview/SundayInterviewScreen.tsx', ['twoColRow', 'weekNavRow']);
    checkWrap('features/frame/ParentLivingFrameScreen.tsx', ['gestureBar']);
    checkWrap('features/frame/StandByDeskFrameView.tsx', ['belowRow']);

    const hybridSrc = fs.readFileSync(path.join(SRC_ROOT, 'ui/hybrid/HybridPrimitives.tsx'), 'utf8');
    expect(hybridSrc).not.toMatch(/hitSlop=\{[^}]*top:\s*6/);
  });

  test('[M-02] CoreGraphics hangulWordPriority 어절 줄바꿈, 단일 캡션 박스 >= 50.5mm, slots.count == 0 quietNote 렌더', () => {
    const exportSrc = fs.readFileSync(path.join(REPO_ROOT, 'scripts/export-magazine-pod-pdf.mjs'), 'utf8');
    expect(exportSrc).toContain('hangulWordPriority');
    expect(exportSrc).toMatch(/slots\.count\s*==\s*0[\s\S]*?quietNote/);
    const captionHeightMatch = exportSrc.match(/drawText\(ctx,\s*text:\s*caption,\s*rect:\s*cgRect\([^,]+,\s*[^,]+,\s*[^,]+,\s*(\d+(?:\.\d+)?)\)/);
    expect(captionHeightMatch).not.toBeNull();
    expect(Number(captionHeightMatch![1])).toBeGreaterThanOrEqual(50.5);
  });

  test('[M-03] 12월 겨울호 헤더·금지어(안부/평생/양장본) 0건 및 표지 기술 스펙 제거', () => {
    expect(POD_FORBIDDEN_COPY_RE.test('안부')).toBe(true);
    expect(POD_FORBIDDEN_COPY_RE.test('평생')).toBe(true);
    expect(POD_FORBIDDEN_COPY_RE.test('양장본')).toBe(true);

    const bundle = buildMonthlyMagazine16p();
    expect(bundle.copyAudit.passed).toBe(true);
    const cover = bundle.document.pages[0];
    expect(cover.kind).toBe('cover');
    if (cover.kind === 'cover') {
      expect(cover.paperSpecLabel).not.toMatch(/148×210mm|185g|20pt/);
    }
    const p3 = bundle.document.pages[2];
    expect(p3.kind).toBe('photo_page');
    if (p3.kind === 'photo_page') {
      expect(p3.sectionTitle).not.toContain('가을');
      expect(p3.sectionTitle).not.toContain('안부');
    }
  });

  test('[M-04] verify-pod-pdf.mjs 위치 인자 수용 및 실제 대면 펼침면 p.4|p.5 Proof 생성', () => {
    const verifySrc = fs.readFileSync(path.join(REPO_ROOT, 'scripts/verify-pod-pdf.mjs'), 'utf8');
    expect(verifySrc).toContain('pod-pdf-spread-p4-p5.png');
    expect(verifySrc).toMatch(/!a\.startsWith\('--'\)/);
  });

  test('[M-05 & L-03] ParentLivingFrame heroHeight 하한 완화(<=400), StandByDeskFrame 초기 playing=false, RoleSelect "매일" 제거', () => {
    const livingSrc = fs.readFileSync(path.join(SRC_ROOT, 'features/frame/ParentLivingFrameScreen.tsx'), 'utf8');
    expect(livingSrc).not.toContain('Math.max(512');
    expect(livingSrc).toMatch(/Math\.max\(360/);

    const standby = render(<StandByDeskFrameView initialControlsOpen clockLabel="오전 9:12" />);
    expect(standby.getByText('목소리 다시 듣기')).toBeTruthy();

    const onboard = render(<RoleSelect onChoose={() => {}} />);
    expect(onboard.queryByText(/매일/)).toBeNull();
    onboard.unmount();
  });
});
