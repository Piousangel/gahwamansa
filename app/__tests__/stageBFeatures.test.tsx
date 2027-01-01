import React from 'react';
import {act, fireEvent, render, within} from '@testing-library/react-native';
import {NativeModules, Platform} from 'react-native';
import {
  buildMonthlyMagazine,
  createDefaultMonthlyMagazine,
  groupMagazineSpreads,
  MAGAZINE_PAGE_COUNT,
} from '../src/features/print/magazineLayoutEngine';
import {
  generateQrMatrix,
  verifyAndDecodeQrMatrix,
} from '../src/features/print/qrMatrix';
import {
  KOREAN_DIALECT_LEXICON,
  KoreanDialectMockSttAdapter,
  ZERO_RETENTION_HEADERS,
  ZeroRetentionHttpSttAdapter,
} from '../src/features/interview/zeroRetentionSttAdapter';
import {ChildDialectPolishSheet} from '../src/features/home/ChildDialectPolishSheet';
import {ChildAlbumScreen} from '../src/features/home/ChildAlbumScreen';
import {ChildPrintStoreScreen} from '../src/features/home/ChildPrintStoreScreen';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {StandByDeskFrameView} from '../src/features/frame/StandByDeskFrameView';
import {STAGE_A_LIVING_FRAME_ENTRIES, STAGE_A_SUNDAY_ARCHIVE} from '../src/data/stageADemoData';
import * as stageAMedia from '../src/shared/stageAMedia';
import {createAudioClarityController} from '../src/native/audioClarityBridge';
import {createFamilySyncAdapter, fnv1a32Hex} from '../src/features/sync/familySyncAdapter';

declare const __dirname: string;
const fs: {existsSync(p: string): boolean; readFileSync(p: string, e: 'utf8'): string} = require('fs');
const path: {join(...p: string[]): string; resolve(...p: string[]): string} = require('path');

describe('Stage B 4대 핵심 실구현 통합 검증', () => {
  test('1. ISO/IEC 18004 순수 TS QR 생성기: Version 2~4 자동 선택 및 독립 디코더 100% 복호화 성공', () => {
    const urls = [
      'https://gahwamansa.com/v/a1', // short (Version 2/3)
      'https://gahwamansa.com/v/ginkgo2612a', // Version 3 (35 bytes)
      'https://gahwamansa.com/v/sunday-interview-week01-202612', // Version 4 (55 bytes)
    ];

    for (const url of urls) {
      const qr = generateQrMatrix(url);
      expect(qr.ecLevel).toBe('M');
      expect(qr.quietZone).toBe(4);
      expect(qr.version).toBeGreaterThanOrEqual(2);
      expect(qr.version).toBeLessThanOrEqual(5);
      expect(qr.modules).toHaveLength(qr.size);

      const decoded = verifyAndDecodeQrMatrix(qr.modules);
      expect(decoded.valid).toBe(true);
      expect(decoded.finderValid).toBe(true);
      expect(decoded.timingValid).toBe(true);
      expect(decoded.formatBchValid).toBe(true);
      expect(decoded.reedSolomonValid).toBe(true);
      expect(decoded.ecLevel).toBe('M');
      expect(decoded.decodedText).toBe(url);
    }
  });

  test('2. 월간 16쪽 종이 소식지 자동 조판 엔진: 정확히 16쪽 · 8펼침면 · 모든 음성 QR 스캔 유효 · "구독" 0건', () => {
    const doc = createDefaultMonthlyMagazine();
    expect(doc.pages).toHaveLength(MAGAZINE_PAGE_COUNT);
    expect(doc.pages[0].kind).toBe('cover');
    expect(doc.pages[1].kind).toBe('toc');
    for (let i = 2; i <= 13; i += 1) {
      expect(doc.pages[i].kind).toBe('photo_page');
    }
    expect(doc.pages[14].kind).toBe('sunday_story');
    expect(doc.pages[15].kind).toBe('back_cover');

    const toc = doc.pages[1];
    if (toc.kind === 'toc') {
      expect(toc.participants.length).toBeLessThanOrEqual(8);
    }

    const back = doc.pages[15];
    if (back.kind === 'back_cover') {
      expect(back.lifetimeGuaranteeLine).toContain('목소리 QR 영구 재생 보장');
      expect(back.lifetimeGuaranteeLine).not.toContain('구독');
      expect(back.colophon).not.toContain('구독');
    }

    const spreads = groupMagazineSpreads(doc);
    expect(spreads).toHaveLength(8);
    expect(doc.qrUrls.length).toBeGreaterThanOrEqual(13);

    // 모든 페이지의 QR 매트릭스를 독립 디코더로 100% 전수 검증
    for (const page of doc.pages) {
      if (page.kind === 'photo_page') {
        for (const slot of page.slots) {
          if (slot.qr && slot.voiceUrl) {
            const check = verifyAndDecodeQrMatrix(slot.qr.modules);
            expect(check.valid).toBe(true);
            expect(check.decodedText).toBe(slot.voiceUrl);
          }
        }
      } else if (page.kind === 'sunday_story') {
        const check = verifyAndDecodeQrMatrix(page.qr.modules);
        expect(check.valid).toBe(true);
        expect(check.decodedText).toBe(page.voiceUrl);
      }
    }

    // 24장 초과 입력 시에도 최대 24장·정확히 16쪽 유지
    const overPhotos = Array.from({length: 30}, (_, idx) => ({
      id: `p-${idx}`,
      senderName: '수진',
      senderRoleLabel: '큰딸',
      dateLabel: `12월 ${(idx % 28) + 1}일`,
      caption: `가족의 소중한 하루 ${idx + 1}`,
      photo: doc.pages[0].kind === 'cover' ? doc.pages[0].heroPhoto : 0,
      photoAlt: '가족 사진',
      voiceToken: `tok-${idx}`,
      voiceDurationSec: 15,
    }));
    const fullDoc = buildMonthlyMagazine({
      familyName: '김철수 가족',
      issueLabel: '2026년 12월호',
      photos: overPhotos,
      sundayHighlight: {
        week: 1,
        chapterTitle: '1부 · 유년과 고향의 냄새',
        question: '어릴 적 뛰놀던 골목은 어떤 모습이었나요?',
        recordedDate: '12월 27일 일요일',
        durationLabel: '1분 24초',
        editedTranscript: '흙길 골목에서 고무줄놀이를 했단다.',
        voiceToken: 'sunday-full',
      },
    });
    expect(fullDoc.pages).toHaveLength(16);
    expect(fullDoc.photoCount).toBe(24);
  });

  test('3. Zero-Retention STT HTTP 헤더·버퍼 즉시 파기 및 한국어 방언 20+ 어휘 사전 검증', async () => {
    expect(KOREAN_DIALECT_LEXICON.length).toBeGreaterThanOrEqual(20);

    let capturedHeaders: Record<string, string> = {};
    let capturedBodyRef: Uint8Array | null = null;

    const httpAdapter = new ZeroRetentionHttpSttAdapter({
      endpoint: 'https://stt.internal.invalid/v1/transcribe',
      apiKey: 'ephemeral-key',
      fetchImpl: async (_url, init) => {
        capturedHeaders = init.headers;
        capturedBodyRef = init.body;
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              transcript: '영천장 날 어무이가 정구지 전이랑 시루 떡을 사 오셨어.',
            };
          },
        };
      },
    });

    const inputBytes = new Uint8Array([12, 34, 56, 78, 90]);
    const res = await httpAdapter.transcribe({
      audioBytes: inputBytes,
      mimeType: 'audio/mp4',
      durationMs: 14_000,
    });

    expect(capturedHeaders['X-Zero-Retention']).toBe(ZERO_RETENTION_HEADERS['X-Zero-Retention']);
    expect(capturedHeaders['X-No-Model-Training']).toBe(ZERO_RETENTION_HEADERS['X-No-Model-Training']);
    expect(capturedHeaders['Cache-Control']).toBe(ZERO_RETENTION_HEADERS['Cache-Control']);
    expect(res.zeroRetentionVerified).toBe(true);
    expect(res.bufferCleared).toBe(true);
    // 전송 임시 버퍼가 응답 직후 모두 0으로 덮어쓰여 파기됐는지 확인
    expect(Array.from(capturedBodyRef ?? [])).toEqual([0, 0, 0, 0, 0]);
    expect(res.lowConfidenceTokens.map(t => t.original)).toEqual(
      expect.arrayContaining(['영천장 날', '어무이', '정구지', '시루 떡']),
    );

    const mockAdapter = new KoreanDialectMockSttAdapter();
    const mockRes = await mockAdapter.transcribe({
      audioBytes: new Uint8Array([1, 2, 3]),
      mimeType: 'audio/mp4',
      durationMs: 18_000,
    });
    expect(mockRes.provider).toBe('korean-dialect-mock');
    expect(mockRes.lowConfidenceTokens.length).toBeGreaterThanOrEqual(3);
  });

  test('4. 자녀 10초 오타 교정 시트 -> 원터치 교정 적용 -> 가족 앨범 & 16쪽 소식지 p.15 실시간 동기화', async () => {
    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const onSaved = jest.fn();

    const polishView = render(
      <ChildDialectPolishSheet visible standalone syncAdapter={adapter} onSaved={onSaved} />,
    );

    // 0.85x 또렷 듣기 토글 + 재생
    expect(polishView.getByText('0.85x 또렷 켜짐')).toBeTruthy();
    await act(async () => {
      fireEvent.press(polishView.getByTestId('dialect-play-btn'));
    });

    // "구멍 가계" -> "구멍가게" 원터치 교정 칩 적용
    fireEvent.press(polishView.getByText('구멍가게'));
    fireEvent.press(polishView.getByText('영천 장날'));

    await act(async () => {
      fireEvent.press(polishView.getByTestId('dialect-polish-save-btn'));
    });

    expect(onSaved).toHaveBeenCalledTimes(1);
    const savedText: string = onSaved.mock.calls[0][0];
    expect(savedText).toContain('구멍가게');
    expect(savedText).toContain('영천 장날');
    expect(savedText).not.toContain('구멍 가계');

    // 가족 앨범 화면에 교정된 원고 즉시 반영 확인
    const albumView = render(<ChildAlbumScreen syncAdapter={adapter} />);
    expect(albumView.getByText(savedText)).toBeTruthy();

    // 16쪽 소식지 1쪽 풀 뷰 미리보기 열기(p.1 시작) -> p.15까지 탐색 시 교정 원고 반영 확인
    const printView = render(<ChildPrintStoreScreen syncAdapter={adapter} />);
    fireEvent.press(printView.getByTestId('print-open-spread-preview'));
    expect(printView.getByTestId('magazine-spread-modal')).toBeTruthy();
    expect(printView.getByTestId('magazine-spread-indicator').props.children).toBe('1 / 16쪽');
    // p.15(15 / 16쪽)까지 이동
    for (let i = 0; i < 14; i += 1) {
      fireEvent.press(printView.getByTestId('magazine-spread-next'));
    }
    expect(printView.getByTestId('magazine-spread-indicator').props.children).toBe('15 / 16쪽');
    expect(
      within(printView.getByTestId('magazine-p15-sunday-story')).getByText(
        new RegExp(savedText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
      ),
    ).toBeTruthy();
  });

  test('5. 0.85x 자음 명료도 EQ 오디오 브리지(네이티브 + 웹/폴백) & Android DreamService/EQ/Widget 구조 검증', async () => {
    const origOs = Platform.OS;
    const origMod = NativeModules.GahwaAudioClarity;
    const playWithClarity = jest.fn(async () => true);
    const setPlaybackRate = jest.fn(async () => true);
    const setConsonantBoostEnabled = jest.fn(async () => true);
    const stop = jest.fn(async () => true);

    try {
      Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
      NativeModules.GahwaAudioClarity = {
        playWithClarity,
        setPlaybackRate,
        setConsonantBoostEnabled,
        setSpeakerphoneEnabled: jest.fn(async () => true),
        stop,
      };
      const ctrl = createAudioClarityController({playbackRate: 0.85, consonantBoostDb: 4, speakerphone: true});
      const st = await ctrl.play('file:///voice.m4a');
      expect(st.mode).toBe('native');
      expect(playWithClarity).toHaveBeenCalledWith('file:///voice.m4a', 0.85, 400, true);

      await ctrl.setSlowClearMode(false);
      expect(setPlaybackRate).toHaveBeenCalledWith(1.0);
      expect(setConsonantBoostEnabled).toHaveBeenCalledWith(false);
      await ctrl.release();
      expect(stop).toHaveBeenCalled();
    } finally {
      Object.defineProperty(Platform, 'OS', {value: origOs, configurable: true});
      NativeModules.GahwaAudioClarity = origMod;
    }

    // Android Kotlin 네이티브 구현 정적 완결 검증 (Gradle 미실행)
    const androidMain = path.resolve(__dirname, '../android/app/src/main');
    const dreamKt = path.join(androidMain, 'java/com/bumojasik/app/dream/GahwaDreamService.kt');
    const dreamXml = path.join(androidMain, 'res/layout/dream_gahwa_frame.xml');
    const dreamInfo = path.join(androidMain, 'res/xml/gahwa_dream_info.xml');
    const audioKt = path.join(androidMain, 'java/com/bumojasik/app/audio/GahwaAudioClarityModule.kt');
    const audioPkgKt = path.join(androidMain, 'java/com/bumojasik/app/audio/GahwaAudioClarityPackage.kt');
    const widgetPlaceholder = path.join(androidMain, 'res/drawable/widget_photo_placeholder.xml');
    const manifest = fs.readFileSync(path.join(androidMain, 'AndroidManifest.xml'), 'utf8');
    const mainApp = fs.readFileSync(path.join(androidMain, 'java/com/bumojasik/app/MainApplication.kt'), 'utf8');

    expect(fs.existsSync(dreamKt)).toBe(true);
    expect(fs.existsSync(dreamXml)).toBe(true);
    expect(fs.existsSync(dreamInfo)).toBe(true);
    expect(fs.existsSync(audioKt)).toBe(true);
    expect(fs.existsSync(audioPkgKt)).toBe(true);
    expect(fs.existsSync(widgetPlaceholder)).toBe(true);

    const dreamSrc = fs.readFileSync(dreamKt, 'utf8');
    expect(dreamSrc).toContain('DreamService');
    expect(dreamSrc).toContain('EXTRA_TEMPERATURE');
    expect(dreamSrc).toContain('390');
    expect(dreamSrc).toContain('60_000L');
    expect(dreamSrc).toContain('23');
    expect(dreamSrc).toContain('ContextCompat.registerReceiver');
    expect(dreamSrc).toContain('RECEIVER_NOT_EXPORTED');
    expect(dreamSrc).toContain('ExecutorService');
    expect(manifest).toContain('.dream.GahwaDreamService');
    expect(manifest).toContain('android.permission.BIND_DREAM_SERVICE');
    expect(manifest).toContain('android.permission.MODIFY_AUDIO_SETTINGS');

    const audioSrc = fs.readFileSync(audioKt, 'utf8');
    expect(audioSrc).toContain('PlaybackParams');
    expect(audioSrc).toContain('Equalizer');
    expect(audioSrc).toContain('isSpeakerphoneOn');
    expect(audioSrc).toContain('2_000_000');
    expect(audioSrc).toContain('4_000_000');
    expect(mainApp).toContain('GahwaAudioClarityPackage()');
  });

  test('6. [H-2 & M-1] Android 네이티브 EQ 재생 성공 시 VoicePlayer 이중 재생 0회 & 실제 photoUri 위젯 전달', async () => {
    const origOs = Platform.OS;
    const origAudio = NativeModules.GahwaAudioClarity;
    const origWidget = NativeModules.GahwaFamilyWidget;
    const playWithClarity = jest.fn(async () => true);
    const updateWidgetSnapshot = jest.fn(async () => true);
    const playVoiceSpy = jest.spyOn(stageAMedia, 'playStageAVoice');

    try {
      Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
      NativeModules.GahwaAudioClarity = {
        playWithClarity,
        setPlaybackRate: jest.fn(async () => true),
        setConsonantBoostEnabled: jest.fn(async () => true),
        setSpeakerphoneEnabled: jest.fn(async () => true),
        stop: jest.fn(async () => true),
      };
      NativeModules.GahwaFamilyWidget = {
        updateWidgetSnapshot,
        requestPinWidget: jest.fn(async () => true),
        openDreamSettings: jest.fn(async () => true),
      };

      const entryWithNativeMedia = {
        ...STAGE_A_LIVING_FRAME_ENTRIES[0],
        photo: {uri: 'file:///cache/living-frame-real.jpg'},
        voiceUri: 'file:///cache/voice-letter.m4a',
      };

      // ParentLivingFrameScreen: 네이티브 재생 시 VoicePlayer.play 0회 + 실제 photoUri 전달
      const livingView = render(<ParentLivingFrameScreen entries={[entryWithNativeMedia]} />);
      expect(updateWidgetSnapshot).toHaveBeenCalledWith(
        expect.stringContaining('지은'),
        entryWithNativeMedia.caption.replace(/\n/g, ' '),
        entryWithNativeMedia.dateLabel,
        true,
        'file:///cache/living-frame-real.jpg',
      );
      await act(async () => {
        fireEvent.press(livingView.getByTestId('living-frame-listen-btn'));
      });
      expect(playWithClarity).toHaveBeenCalledWith('file:///cache/voice-letter.m4a', 1.0, 400, true);
      expect(playVoiceSpy).not.toHaveBeenCalled();

      // StandByDeskFrameView: 초기 playing=false -> 1탭 재생 시 네이티브 단독 재생, VoicePlayer.play 0회
      const standbyView = render(
        <StandByDeskFrameView entries={[entryWithNativeMedia]} initialControlsOpen initialSlowClear />,
      );
      await act(async () => {
        fireEvent.press(standbyView.getByTestId('standby-play-btn')); // play
      });
      expect(playWithClarity).toHaveBeenCalledWith('file:///cache/voice-letter.m4a', 0.85, 400, true);
      expect(playVoiceSpy).not.toHaveBeenCalled();
    } finally {
      playVoiceSpy.mockRestore();
      Object.defineProperty(Platform, 'OS', {value: origOs, configurable: true});
      NativeModules.GahwaAudioClarity = origAudio;
      NativeModules.GahwaFamilyWidget = origWidget;
    }
  });

  test('7. [H-4 & M-4] 동일 글자수 오타 재교정("영천장 날"->"영천 장날", "봉투체"->"봉투째") 재저장 반영 및 주차 전환 초기화', async () => {
    expect(fnv1a32Hex('영천장 날')).not.toBe(fnv1a32Hex('영천 장날'));
    expect(fnv1a32Hex('봉투체')).not.toBe(fnv1a32Hex('봉투째'));

    const adapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const week1Story = {
      ...STAGE_A_SUNDAY_ARCHIVE[0],
      rawTranscript: '영천장 날 시장에서 봉투체 들고 샀단다.',
    };

    const polishView = render(
      <ChildDialectPolishSheet visible standalone story={week1Story} syncAdapter={adapter} />,
    );

    // 1차 저장: 원문 그대로 저장
    await act(async () => {
      fireEvent.press(polishView.getByTestId('dialect-polish-save-btn'));
    });
    expect(adapter.getSnapshot().sundayArchive.find(s => s.week === 1)?.editedTranscript).toBe(
      '영천장 날 시장에서 봉투체 들고 샀단다.',
    );

    // 2차 재교정: 동일 글자수 오타 2곳 교정("영천장 날" -> "영천 장날", "봉투체" -> "봉투째")
    fireEvent.press(polishView.getByText('영천 장날'));
    fireEvent.press(polishView.getByText('봉투째'));
    await act(async () => {
      fireEvent.press(polishView.getByTestId('dialect-polish-save-btn'));
    });

    const expectedUpdated = '영천 장날 시장에서 봉투째 들고 샀단다.';
    expect(expectedUpdated.length).toBe(week1Story.rawTranscript.length);
    expect(adapter.getSnapshot().sundayArchive.find(s => s.week === 1)?.editedTranscript).toBe(expectedUpdated);

    // 가족 앨범과 16쪽 소식지 p.15 모두 실제로 갱신되었는지 검증
    const albumView = render(<ChildAlbumScreen syncAdapter={adapter} />);
    expect(albumView.getByText(expectedUpdated)).toBeTruthy();

    const printView = render(<ChildPrintStoreScreen syncAdapter={adapter} />);
    fireEvent.press(printView.getByTestId('print-open-spread-preview'));
    for (let i = 0; i < 14; i += 1) {
      fireEvent.press(printView.getByTestId('magazine-spread-next'));
    }
    expect(
      within(printView.getByTestId('magazine-p15-sunday-story')).getByText(
        new RegExp(expectedUpdated.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
      ),
    ).toBeTruthy();

    // [M-4] 다른 주차 story로 rerender 시 draft/appliedMap이 새 주차 원문으로 초기화
    const week2Story = STAGE_A_SUNDAY_ARCHIVE[1];
    polishView.rerender(
      <ChildDialectPolishSheet visible standalone story={week2Story} syncAdapter={adapter} />,
    );
    expect(polishView.getByTestId('dialect-polish-input').props.value).toBe(week2Story.rawTranscript);
  });
});
