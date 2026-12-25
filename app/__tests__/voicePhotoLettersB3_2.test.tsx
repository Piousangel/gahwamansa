// B안 Phase B3-2 종합 단위 테스트:
// 1) 네이티브 래퍼(VoiceRecorderModule·PhotoPickerModule) & family-media-cache 경로 탈출 차단 & 매니페스트/Info.plist 무권한 확인
// 2) 음성 재생기(voicePlayer) ↔ audioCore 상호 배타성 · 원격 캐시 다운로드/정리 · VoicePlayBar(64dp/56dp·200%·접근성)
// 3) mediaOutbox 다건 플러시 중 선행 항목 전송 시 cancel/clear 된 후속 항목 미전송 가드(Phase B3-1 델타 리뷰 권고) & 실연동 플러시 & 포그라운드 자동 플러시
// 4) 어르신 VoiceReplySheet 3단계 상태 머신(88dp·15초 자동 정지·미리듣기·다시말하기·권한거부·daily_limit·consent_required·오프라인 큐)
// 5) 어르신 홈(FamilyLetterHero·CourseHome·CourseDone) voicePhotoLetters OFF 무변경 회귀 & ON 실연동(사진·음성·1회 읽음·답장 진입)
// 6) 자녀 홈(ChildHome·ChildCheerSheet) voicePhotoLetters OFF 무변경 회귀 & ON 어르신 음성 답장 재생 + 3탭 사진/음성 편지 전송
import React from 'react';
import {AppState, NativeModules, PermissionsAndroid, Platform, StyleSheet} from 'react-native';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {FAMILY_PHOTO_MIME, FAMILY_VOICE_MIME} from '../src/api/contract/familyLetters';
import {createAudio} from '../src/audio/audioCore';
import {setAudioForTest} from '../src/audio/instance';
import {
  createVoicePlayer,
  formatVoiceTime,
  setVoicePlayerFactoryForTest,
  type NativeSoundInstance,
  type VoicePlayer,
  type VoicePlayerState,
} from '../src/audio/voicePlayer';
import {AppRoot} from '../src/app/AppRoot';
import {copy} from '../src/copy/copy';
import {FamilyLetterHero} from '../src/features/course/FamilyLetterHero';
import {VoiceReplySheet} from '../src/features/course/VoiceReplySheet';
import {createFakeApi} from '../src/features/fakeApi';
import {createRealApi} from '../src/features/realApi';
import {ChildCheerSheet} from '../src/features/home/ChildCheerSheet';
import {resetFeaturesForTest, setFeature} from '../src/lib/features';
import {memoryStore} from '../src/lib/kvStore';
import {classifyMediaOutboxError, createMediaOutbox, setMediaOutboxForTest} from '../src/lib/mediaOutbox';
import {
  deleteLocalMediaFile,
  isSafeMediaCacheUri,
  setDeleteLocalMediaFileForTest,
} from '../src/native/mediaCache';
import {photoPicker, setPhotoPickerForTest} from '../src/native/photoPicker';
import {
  MAX_VOICE_DURATION_MS,
  VoiceRecorderError,
  setVoiceRecorderForTest,
  voiceRecorder,
} from '../src/native/voiceRecorder';
import {flushFamilyMediaOutbox, submitParentVoiceReply} from '../src/shared/familyMediaOutbox';
import {AudienceProvider, ToastProvider} from '../src/ui/ds';
import {VoicePlayBar} from '../src/ui/VoicePlayBar';
import {renderChildScreen} from '../testUtils/childScreen';
import {renderParentScreen} from '../testUtils/parentScreen';

declare const __dirname: string;
const fs = require('fs') as {readFileSync(p: string, e: 'utf8'): string};
const path = require('path') as {join(...p: string[]): string};

const VALID_M4A_URI = 'file:///data/user/0/com.bumojasik.app/cache/family-media-cache/voice_1.m4a';
const VALID_JPG_URI = 'file:///data/user/0/com.bumojasik.app/cache/family-media-cache/photo_1.jpg';
const VALID_M4A_PATH =
  '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/33333333-3333-4333-8333-333333333333.m4a';
const VALID_JPG_PATH =
  '11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/44444444-4444-4444-8444-444444444444.jpg';
const REQ1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const REQ2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';

function makeFakeVoicePlayer(): {player: VoicePlayer; emit: (s: VoicePlayerState) => void; playMock: jest.Mock; stopMock: jest.Mock; releaseMock: jest.Mock} {
  let state: VoicePlayerState = {status: 'idle', positionMs: 0, durationMs: 0};
  const listeners = new Set<(s: VoicePlayerState) => void>();
  const emit = (next: VoicePlayerState) => {
    state = next;
    listeners.forEach(l => l(state));
  };
  const playMock = jest.fn(async (_uri: string, dur = 0) => {
    emit({status: 'playing', positionMs: 0, durationMs: dur});
    return true;
  });
  const stopMock = jest.fn(async () => {
    emit({status: 'idle', positionMs: 0, durationMs: state.durationMs});
  });
  const releaseMock = jest.fn(async () => {
    listeners.clear();
  });
  const player: VoicePlayer = {
    getState: () => state,
    subscribe: l => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    play: playMock,
    pause: jest.fn(() => emit({...state, status: 'paused'})),
    resume: jest.fn(() => emit({...state, status: 'playing'})),
    toggle: jest.fn(async (uri, dur = 0) => {
      if (state.status === 'playing') {
        emit({...state, status: 'paused'});
      } else {
        await playMock(uri, dur);
      }
    }),
    stop: stopMock,
    release: releaseMock,
  };
  return {player, emit, playMock, stopMock, releaseMock};
}

afterEach(() => {
  jest.useRealTimers();
  resetFeaturesForTest();
  setVoiceRecorderForTest(null);
  setPhotoPickerForTest(null);
  setDeleteLocalMediaFileForTest(null);
  setVoicePlayerFactoryForTest(null);
  setMediaOutboxForTest(null);
  setAudioForTest(null);
  delete (NativeModules as Record<string, unknown>).VoiceRecorderModule;
  delete (NativeModules as Record<string, unknown>).PhotoPickerModule;
  jest.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// 1. 네이티브 설정·경로 탈출 방지·TS 래퍼 검증
// ---------------------------------------------------------------------------
describe('네이티브 모듈 설정 · 캐시 경로 탈출 차단 · TS 래퍼', () => {
  test('AndroidManifest: RECORD_AUDIO 허용, 저장소 권한(READ_MEDIA_IMAGES·READ_EXTERNAL_STORAGE) 0건, MainApplication 패키지 등록', () => {
    const manifest = fs.readFileSync(
      path.join(__dirname, '../android/app/src/main/AndroidManifest.xml'),
      'utf8',
    );
    expect(manifest).toContain('android.permission.RECORD_AUDIO');
    expect(manifest).not.toContain('READ_MEDIA_IMAGES');
    expect(manifest).not.toContain('READ_EXTERNAL_STORAGE');
    expect(manifest).not.toContain('WRITE_EXTERNAL_STORAGE');

    const mainApp = fs.readFileSync(
      path.join(__dirname, '../android/app/src/main/java/com/bumojasik/app/MainApplication.kt'),
      'utf8',
    );
    expect(mainApp).toContain('add(FamilyMediaPackage())');

    const plist = fs.readFileSync(path.join(__dirname, '../ios/BumoJasik/Info.plist'), 'utf8');
    expect(plist).toContain('<key>NSMicrophoneUsageDescription</key>');
    expect(plist).toMatch(/목소리/);
  });

  test('isSafeMediaCacheUri & deleteLocalMediaFile: family-media-cache 외 경로·경로 탈출(..) 절대 거부', async () => {
    const nativeDel = jest.fn(async () => true);
    setDeleteLocalMediaFileForTest(nativeDel);

    expect(isSafeMediaCacheUri(VALID_M4A_URI)).toBe(true);
    expect(isSafeMediaCacheUri(VALID_JPG_URI)).toBe(true);

    const unsafe = [
      'file:///data/user/0/com.bumojasik.app/cache/family-media-cache/../databases/app.db',
      'file:///data/user/0/com.bumojasik.app/cache/other/voice_1.m4a',
      'file:///data/user/0/com.bumojasik.app/cache/family-media-cache/nested/voice_1.m4a',
      'https://example.test/family-media-cache/voice_1.m4a',
      'content://media/external/images/1',
      '/data/user/0/com.bumojasik.app/cache/family-media-cache/voice_1.m4a',
      'file:///cache/family-media-cache/voice_1.m4a\0.txt',
      '',
    ];
    for (const bad of unsafe) {
      expect(isSafeMediaCacheUri(bad)).toBe(false);
      expect(await deleteLocalMediaFile(bad)).toBe(false);
    }
    expect(nativeDel).not.toHaveBeenCalled();

    expect(await deleteLocalMediaFile(VALID_M4A_URI)).toBe(true);
    expect(nativeDel).toHaveBeenCalledWith(VALID_M4A_URI);
  });

  test('VoiceRecorder TS 래퍼: 첫 탭 시 권한 요청, 15초 하드캡 클램핑, 권한 거부·짧은 녹음 처리', async () => {
    const startNative = jest.fn(async (maxMs: number) => ({uri: VALID_M4A_URI, maxDurationMs: maxMs}));
    const stopNative = jest.fn(async () => ({
      uri: VALID_M4A_URI,
      durationMs: 18_500,
      sizeBytes: 48_000,
      mimeType: FAMILY_VOICE_MIME,
    }));
    const cancelNative = jest.fn(async () => true);
    const deleteNative = jest.fn(async () => true);
    (NativeModules as Record<string, unknown>).VoiceRecorderModule = {
      startRecording: startNative,
      stopRecording: stopNative,
      cancelRecording: cancelNative,
      deleteLocalFile: deleteNative,
    };

    const origOs = Platform.OS;
    Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true});
    const checkSpy = jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
    const reqSpy = jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(PermissionsAndroid.RESULTS.DENIED);

    try {
      // 권한 거부 시 네이티브 startRecording 미호출 + VoiceRecorderError('permission_denied')
      await expect(voiceRecorder().startRecording(30_000)).rejects.toMatchObject({
        name: 'VoiceRecorderError',
        code: 'permission_denied',
      });
      expect(reqSpy).toHaveBeenCalledWith(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
      expect(startNative).not.toHaveBeenCalled();

      // 권한 허용 시 30초 요청도 15초(MAX_VOICE_DURATION_MS) 하드캡으로 클램핑
      reqSpy.mockResolvedValueOnce(PermissionsAndroid.RESULTS.GRANTED);
      await voiceRecorder().startRecording(30_000);
      expect(startNative).toHaveBeenCalledWith(MAX_VOICE_DURATION_MS);

      const res = await voiceRecorder().stopRecording();
      expect(res).toEqual({
        uri: VALID_M4A_URI,
        durationMs: MAX_VOICE_DURATION_MS,
        sizeBytes: 48_000,
        mimeType: FAMILY_VOICE_MIME,
      });

      // 500ms 미만 짧은 녹음은 too_short 에러 + 임시 파일 즉시 삭제
      stopNative.mockResolvedValueOnce({
        uri: VALID_M4A_URI,
        durationMs: 250,
        sizeBytes: 1200,
        mimeType: FAMILY_VOICE_MIME,
      });
      await expect(voiceRecorder().stopRecording()).rejects.toBeInstanceOf(VoiceRecorderError);
      expect(deleteNative).toHaveBeenCalledWith(VALID_M4A_URI);
      expect(checkSpy).toHaveBeenCalled();
    } finally {
      Object.defineProperty(Platform, 'OS', {value: origOs, configurable: true});
    }
  });

  test('PhotoPicker TS 래퍼: 취소 시 null, 규격(<=1080px, <=512KB, family-media-cache) 통과 및 위반 차단', async () => {
    const pickNative = jest.fn();
    const delNative = jest.fn(async () => true);
    (NativeModules as Record<string, unknown>).PhotoPickerModule = {
      pickPhoto: pickNative,
      deleteLocalFile: delNative,
    };

    pickNative.mockResolvedValueOnce(null);
    expect(await photoPicker().pickPhoto()).toBeNull();

    pickNative.mockResolvedValueOnce({
      uri: VALID_JPG_URI,
      width: 1080,
      height: 810,
      sizeBytes: 210_000,
      mimeType: FAMILY_PHOTO_MIME,
    });
    expect(await photoPicker().pickPhoto()).toEqual({
      uri: VALID_JPG_URI,
      width: 1080,
      height: 810,
      sizeBytes: 210_000,
      mimeType: FAMILY_PHOTO_MIME,
    });

    // 512KB 초과 규격 위반 시 거부 + 임시 파일 삭제
    pickNative.mockResolvedValueOnce({
      uri: VALID_JPG_URI,
      width: 1080,
      height: 810,
      sizeBytes: 700_000,
      mimeType: FAMILY_PHOTO_MIME,
    });
    await expect(photoPicker().pickPhoto()).rejects.toThrow('invalid_picked_photo');
    expect(delNative).toHaveBeenCalledWith(VALID_JPG_URI);
  });
});

// ---------------------------------------------------------------------------
// 2. 음성 재생기 상호 배타성 · 원격 캐시 정리 · VoicePlayBar
// ---------------------------------------------------------------------------
describe('voicePlayer 상호 배타성 & VoicePlayBar', () => {
  test('voicePlayer ↔ audioCore 상호 배타 정지 + 원격 Signed URL 임시 다운로드 후 정지 시 파일 삭제', async () => {
    const bgmTrack = {play: jest.fn(), stop: jest.fn(), setVolume: jest.fn(), setLoops: jest.fn(), release: jest.fn()};
    const ttsStop = jest.fn(async () => {});
    const core = createAudio({
      tts: {
        hasKorean: async () => true,
        speak: async () => {},
        stop: ttsStop,
        onStart: () => () => {},
        onDone: () => () => {},
      },
      loadSfx: () => null,
    });
    setAudioForTest(core);
    const bgm = core.bgm(bgmTrack);
    bgm.play();
    expect(bgm.isPlaying()).toBe(true);

    let playEndCb: ((ok: boolean) => void) | null = null;
    const mockSound: NativeSoundInstance = {
      play: jest.fn(cb => {
        playEndCb = cb;
      }),
      pause: jest.fn(),
      stop: jest.fn(),
      release: jest.fn(),
      getDuration: () => 8,
      getCurrentTime: cb => cb(3, true),
    };
    const downloadedUri = 'file:///cache/family-media-cache/play_remote.m4a';
    const downloadRemote = jest.fn(async () => downloadedUri);
    const deleteTempFile = jest.fn(async () => true);

    const player = createVoicePlayer({
      loadFile: async () => mockSound,
      downloadRemote,
      deleteTempFile,
    });

    // 재생 시작 시 audioCore BGM 자동 정지
    const ok = await player.play('https://example.test/signed/a.m4a', 8000);
    expect(ok).toBe(true);
    expect(bgm.isPlaying()).toBe(false);
    expect(bgmTrack.stop).toHaveBeenCalled();
    expect(downloadRemote).toHaveBeenCalledWith('https://example.test/signed/a.m4a');
    expect(player.getState().status).toBe('playing');

    // 반대로 audioCore.speak 시작 시 voicePlayer 자동 정지 + release + 임시 파일 삭제
    await core.speak('안녕하세요', {screenReader: false});
    await waitFor(() => expect(player.getState().status).toBe('idle'));
    expect(mockSound.stop).toHaveBeenCalled();
    expect(mockSound.release).toHaveBeenCalled();
    expect(deleteTempFile).toHaveBeenCalledWith(downloadedUri);

    // 로컬 file:// 재생은 정지 시 호출자 원본 파일을 삭제하지 않음
    deleteTempFile.mockClear();
    await player.play(VALID_M4A_URI, 5000);
    expect(playEndCb).not.toBeNull();
    await player.stop();
    expect(deleteTempFile).not.toHaveBeenCalled();
  });

  test('VoicePlayBar: 어르신 64dp / 자녀 56dp 최소 높이, 1탭 재생·일시정지, 언마운트 시 release', async () => {
    expect(formatVoiceTime(8000)).toBe('0:08');
    expect(formatVoiceTime(15000)).toBe('0:15');

    const fake = makeFakeVoicePlayer();
    setVoicePlayerFactoryForTest(() => fake.player);
    const onFirstPlay = jest.fn();

    const elderView = render(
      <AudienceProvider value="elder">
        <VoicePlayBar
          sourceUri={VALID_M4A_URI}
          durationMs={8000}
          playLabel="가족 목소리 듣기"
          pauseLabel="잠시 멈추기"
          onFirstPlay={onFirstPlay}
          testID="elder-play"
        />
      </AudienceProvider>,
    );
    const elderBtn = elderView.getByTestId('elder-play');
    const elderStyle = StyleSheet.flatten(
      typeof elderBtn.props.style === 'function' ? elderBtn.props.style({pressed: false}) : elderBtn.props.style,
    );
    expect(elderStyle.minHeight).toBeGreaterThanOrEqual(64);
    expect(elderBtn.props.accessibilityLabel).toBe('가족 목소리 듣기, 0:08');

    await act(async () => {
      fireEvent.press(elderBtn);
    });
    expect(onFirstPlay).toHaveBeenCalledTimes(1);
    expect(elderView.getByTestId('elder-play').props.accessibilityState.selected).toBe(true);

    elderView.unmount();
    expect(fake.releaseMock).toHaveBeenCalledTimes(1);

    const fakeChild = makeFakeVoicePlayer();
    setVoicePlayerFactoryForTest(() => fakeChild.player);
    const childView = render(
      <AudienceProvider value="child">
        <VoicePlayBar
          sourceUri={VALID_M4A_URI}
          durationMs={5000}
          playLabel="목소리 듣기"
          pauseLabel="잠시 멈추기"
          testID="child-play"
        />
      </AudienceProvider>,
    );
    const childBtn = childView.getByTestId('child-play');
    const childStyle = StyleSheet.flatten(
      typeof childBtn.props.style === 'function' ? childBtn.props.style({pressed: false}) : childBtn.props.style,
    );
    expect(childStyle.minHeight).toBeGreaterThanOrEqual(56);
  });
});

// ---------------------------------------------------------------------------
// 3. mediaOutbox 다건 플러시 취소/초기화 가드 · realApi Storage 가드 · 포그라운드 자동 플러시
// ---------------------------------------------------------------------------
describe('mediaOutbox 실연동 · 델타 리뷰 가드 · 포그라운드 자동 플러시', () => {
  test('Phase B3-1 델타 리뷰 권고: 다건 flush 중 선행 항목 send 중 cancel/clear 된 후속 항목은 send() 호출 0회', async () => {
    const store = memoryStore();
    const cleaned: string[] = [];
    const outbox = createMediaOutbox(store, {
      now: () => 1_700_000_000_000,
      onCleanupFile: uri => {
        cleaned.push(uri);
      },
    });
    await outbox.enqueue('acc-guard', {
      requestId: REQ1,
      kind: 'parent_voice',
      localUri: 'file:///cache/family-media-cache/v1.m4a',
      mimeType: FAMILY_VOICE_MIME,
      sizeBytes: 12_000,
      durationMs: 3000,
    });
    await outbox.enqueue('acc-guard', {
      requestId: REQ2,
      kind: 'parent_voice',
      localUri: 'file:///cache/family-media-cache/v2.m4a',
      mimeType: FAMILY_VOICE_MIME,
      sizeBytes: 14_000,
      durationMs: 4000,
    });

    const sentIds: string[] = [];
    const summary = await outbox.flush('acc-guard', async item => {
      sentIds.push(item.requestId);
      if (item.requestId === REQ1) {
        // 선행 항목 전송 중 후속 항목(REQ2)을 취소
        await outbox.cancel('acc-guard', REQ2);
      }
      return 'sent';
    });

    expect(sentIds).toEqual([REQ1]);
    expect(summary.sent).toBe(1);
    expect(summary.remaining).toBe(0);
    expect(cleaned).toEqual([
      'file:///cache/family-media-cache/v2.m4a',
      'file:///cache/family-media-cache/v1.m4a',
    ]);
  });

  test('realApi: voicePhotoLetters OFF 일 때 uploadFamilyMedia·getFamilyMediaUrl 네트워크/Storage 호출 0건', async () => {
    const upload = jest.fn();
    const createSignedUrl = jest.fn();
    const sb = {
      auth: {getSession: jest.fn()},
      from: jest.fn(),
      storage: {from: jest.fn(() => ({upload, createSignedUrl}))},
      rpc: jest.fn(),
    };
    const api = createRealApi(sb as never);

    await expect(
      api.uploadFamilyMedia({localUri: VALID_M4A_URI, mimeType: FAMILY_VOICE_MIME, sizeBytes: 10_000}),
    ).rejects.toMatchObject({reason: 'feature_disabled'});
    expect(await api.getFamilyMediaUrl(VALID_M4A_PATH)).toBeNull();
    expect(sb.storage.from).not.toHaveBeenCalled();
    expect(sb.auth.getSession).not.toHaveBeenCalled();

    // ON 상태: Storage 업로드(409 멱등 재시도 포함) 및 Signed URL 발급
    setFeature('voicePhotoLetters', true);
    const origFetch = globalThis.fetch;
    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => new ArrayBuffer(1024),
    })) as unknown as typeof fetch;
    sb.auth.getSession.mockResolvedValue({data: {session: {user: {id: 'u-1'}}}, error: null});
    sb.from.mockReturnValue({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              id: '22222222-2222-4222-8222-222222222222',
              family_id: '11111111-1111-4111-8111-111111111111',
            },
            error: null,
          }),
        }),
      }),
    });
    upload.mockResolvedValueOnce({data: null, error: {message: 'The resource already exists', statusCode: '409'}});
    createSignedUrl.mockResolvedValueOnce({data: {signedUrl: 'https://signed.test/a.m4a'}, error: null});

    try {
      const up = await api.uploadFamilyMedia({
        localUri: VALID_M4A_URI,
        mimeType: FAMILY_VOICE_MIME,
        sizeBytes: 1024,
        objectId: REQ1,
      });
      expect(up.path).toBe(
        `11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/${REQ1}.m4a`,
      );
      expect(await api.getFamilyMediaUrl(VALID_M4A_PATH)).toBe('https://signed.test/a.m4a');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  test('AppRoot 포그라운드(active) 복귀: OFF 시 플러시 0건, ON 시 대기 중 아웃박스 자동 전송 및 임시 파일 삭제', async () => {
    const cleaned: string[] = [];
    const store = memoryStore();
    const outbox = createMediaOutbox(store, {
      onCleanupFile: uri => {
        cleaned.push(uri);
      },
    });
    setMediaOutboxForTest(outbox);

    await outbox.enqueue('acc-fg', {
      requestId: REQ1,
      kind: 'parent_voice',
      localUri: VALID_M4A_URI,
      mimeType: FAMILY_VOICE_MIME,
      sizeBytes: 18_000,
      durationMs: 5000,
    });

    const api = createFakeApi({linked: true, consented: true, accountTag: 'acc-fg'});
    const saveSpy = jest.spyOn(api, 'saveParentVoiceReply');

    // OFF 기본 상태: 플러시 0건
    const resOff = await flushFamilyMediaOutbox(api, outbox);
    expect(resOff.sent).toBe(0);
    expect(saveSpy).not.toHaveBeenCalled();

    // AppRoot 마운트 + voicePhotoLetters ON + AppState active 이벤트 → 자동 플러시
    let appStateCb: ((state: string) => void) | null = null;
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((event: string, cb: (s: string) => void) => {
      if (event === 'change') {
        appStateCb = cb;
      }
      return {remove: jest.fn()};
    }) as never);

    setFeature('voicePhotoLetters', true);
    render(<AppRoot api={api} role="parent" />);
    await waitFor(() => expect(saveSpy).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(cleaned).toEqual([VALID_M4A_URI]));
    expect(await outbox.list('acc-fg')).toEqual([]);

    // 두 번째 항목 적재 후 AppState('active') 이벤트로 재플러시
    await outbox.enqueue('acc-fg', {
      requestId: REQ2,
      kind: 'parent_voice',
      localUri: VALID_M4A_URI,
      mimeType: FAMILY_VOICE_MIME,
      sizeBytes: 19_000,
      durationMs: 6000,
    });
    await act(async () => {
      appStateCb?.('active');
    });
    await waitFor(() => expect(saveSpy).toHaveBeenCalledTimes(2));
  });
});

// ---------------------------------------------------------------------------
// 4. 어르신 VoiceReplySheet & 홈(FamilyLetterHero·CourseHome·CourseDone) 연동
// ---------------------------------------------------------------------------
describe('어르신 VoiceReplySheet & 홈/완료 연동', () => {
  test('VoiceReplySheet: 3단계 상태 머신(88dp 준비 → 15초 자동 정지 → 미리듣기/전송) & 오프라인 아웃박스 적재', async () => {
    jest.useFakeTimers();
    const cleaned: string[] = [];
    const store = memoryStore();
    const outbox = createMediaOutbox(store, {
      onCleanupFile: uri => {
        cleaned.push(uri);
      },
    });
    setMediaOutboxForTest(outbox);
    const fakePlayer = makeFakeVoicePlayer();
    setVoicePlayerFactoryForTest(() => fakePlayer.player);

    const startMock = jest.fn(async () => ({uri: VALID_M4A_URI, maxDurationMs: MAX_VOICE_DURATION_MS}));
    const stopMock = jest.fn(async () => ({
      uri: VALID_M4A_URI,
      durationMs: 15_000,
      sizeBytes: 52_000,
      mimeType: FAMILY_VOICE_MIME,
    }));
    const cancelMock = jest.fn(async () => {});
    setVoiceRecorderForTest({
      startRecording: startMock,
      stopRecording: stopMock,
      cancelRecording: cancelMock,
      deleteLocalFile: async () => true,
    });

    // 오프라인 실패 1회 → mediaOutbox 적재 + 따뜻한 오프라인 안내
    const api = createFakeApi({linked: true, consented: true, accountTag: 'acc-voice', failMediaUpload: 1});
    const onClose = jest.fn();
    const onSent = jest.fn();
    const focusRef = {current: null};

    render(
      <VoiceReplySheet
        visible
        api={api}
        consented
        onClose={onClose}
        returnFocusRef={focusRef}
        onSent={onSent}
      />,
    );

    // 상태 1(준비): 88dp 정적 버튼 '눌러서 말하기' + '최대 15초까지 담겨요' + '다음에'
    const startBtn = screen.getByTestId('voice-reply-start');
    const startStyle = StyleSheet.flatten(
      typeof startBtn.props.style === 'function' ? startBtn.props.style({pressed: false}) : startBtn.props.style,
    );
    expect(startStyle.minHeight).toBeGreaterThanOrEqual(88);
    expect(screen.getByText('눌러서 말하기')).toBeTruthy();
    expect(screen.getByText('최대 15초까지 담겨요')).toBeTruthy();
    expect(screen.getByText('다음에')).toBeTruthy();

    // 상태 2(녹음 중) 진입 → 15.0초 경과 시 자동 정지 → 상태 3(미리 듣기 & 전송)
    await act(async () => {
      fireEvent.press(startBtn);
    });
    expect(screen.getByTestId('voice-reply-stage-recording')).toBeTruthy();
    expect(screen.getByText('다 말했어요')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(15_000);
    });
    await waitFor(() => expect(screen.getByTestId('voice-reply-stage-preview')).toBeTruthy());
    expect(screen.getByText('내 목소리 듣기')).toBeTruthy();
    expect(screen.getByText('다시 말하기')).toBeTruthy();
    expect(screen.getByText('가족에게 보내기')).toBeTruthy();

    // 전송 → 오프라인 실패 → 아웃박스 적재 및 즉시 따뜻한 안내(임시 파일 유지)
    await act(async () => {
      fireEvent.press(screen.getByTestId('voice-reply-send'));
    });
    await waitFor(() =>
      expect(screen.getByText(copy.voice_reply.queued_offline)).toBeTruthy(),
    );
    expect(onSent).toHaveBeenCalledWith('queued');
    expect((await outbox.list('acc-voice')).length).toBe(1);
    expect(cleaned).toEqual([]);
  });

  test('VoiceReplySheet: 마이크 권한 거부·daily_limit·consent_required 안내', async () => {
    setVoiceRecorderForTest({
      startRecording: async () => {
        throw new VoiceRecorderError('permission_denied', 'denied');
      },
      stopRecording: async () => {
        throw new Error('unused');
      },
      cancelRecording: async () => {},
      deleteLocalFile: async () => true,
    });
    const api = createFakeApi({linked: true, consented: true, accountTag: 'acc-perm'});
    render(
      <VoiceReplySheet
        visible
        api={api}
        consented
        onClose={jest.fn()}
        returnFocusRef={{current: null}}
      />,
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('voice-reply-start'));
    });
    await waitFor(() => expect(screen.getByText(copy.voice_reply.permission_denied)).toBeTruthy());

    // daily_limit (submitParentVoiceReply 직결 검증)
    const limitApi = createFakeApi({linked: true, consented: true, voiceReplyDailyLimit: 0, accountTag: 'acc-lim'});
    const delCalls: string[] = [];
    setDeleteLocalMediaFileForTest(async uri => {
      delCalls.push(uri);
      return true;
    });
    const outbox = createMediaOutbox(memoryStore(), {onCleanupFile: u => { delCalls.push(u); }});
    const res = await submitParentVoiceReply(
      limitApi,
      {localUri: VALID_M4A_URI, sizeBytes: 12_000, durationMs: 4000},
      outbox,
    );
    expect(res).toEqual({status: 'failed', reason: 'daily_limit'});
    expect(delCalls).toContain(VALID_M4A_URI);
  });

  test('어르신 홈(CourseHome) & 완료(CourseDone): voicePhotoLetters OFF 시 조회·버튼 0건, ON 시 사진/음성/1회 읽음/답장 표시', async () => {
    // 1) OFF 기본 상태: getParentLatestLetter 호출 0건, 답장 버튼 없음
    const offApi = createFakeApi({
      linked: true,
      consented: true,
      familyLetters: [
        {
          id: 'letter-1',
          messageKey: 'love_you',
          photoPath: VALID_JPG_PATH,
          voicePath: VALID_M4A_PATH,
          voiceDurationMs: 7000,
          sentAt: new Date().toISOString(),
          readAt: null,
        },
      ],
    });
    const getLetterOff = jest.spyOn(offApi, 'getParentLatestLetter');
    const offHome = await renderParentScreen({route: 'CourseHome', api: offApi, ready: 'family-letter-hero'});
    expect(getLetterOff).not.toHaveBeenCalled();
    expect(offHome.queryByTestId('family-letter-photo')).toBeNull();
    expect(offHome.queryByTestId('family-letter-voice-play')).toBeNull();
    expect(offHome.queryByTestId('family-letter-voice-reply')).toBeNull();
    offHome.unmount();

    const offDone = await renderParentScreen({route: 'CourseDone', api: offApi, ready: 'done-family-card'});
    expect(offDone.queryByTestId('done-voice-reply-button')).toBeNull();
    offDone.unmount();

    // 2) ON 상태: 사진 + VoicePlayBar(64dp) + markFamilyLettersRead 1회 + 목소리 답장 진입 버튼
    setFeature('voicePhotoLetters', true);
    const fakePlayer = makeFakeVoicePlayer();
    setVoicePlayerFactoryForTest(() => fakePlayer.player);

    const onApi = createFakeApi({
      linked: true,
      consented: true,
      familyLetters: [
        {
          id: 'letter-1',
          messageKey: 'love_you',
          photoPath: VALID_JPG_PATH,
          voicePath: VALID_M4A_PATH,
          voiceDurationMs: 7000,
          sentAt: new Date().toISOString(),
          readAt: null,
        },
      ],
    });
    const markReadSpy = jest.spyOn(onApi, 'markFamilyLettersRead');
    const onHome = await renderParentScreen({route: 'CourseHome', api: onApi, ready: 'family-letter-hero'});
    await waitFor(() => expect(onHome.getByTestId('family-letter-photo')).toBeTruthy());
    expect(onHome.getByTestId('family-letter-photo').props.accessibilityLabel).toBe(copy.letter.photo_alt);
    expect(onHome.getByTestId('family-letter-voice-play')).toBeTruthy();
    expect(onHome.getByTestId('family-letter-voice-reply')).toBeTruthy();
    await waitFor(() => expect(markReadSpy).toHaveBeenCalledTimes(1));
    expect(markReadSpy).toHaveBeenCalledWith(['letter-1']);
    onHome.unmount();

    const onDone = await renderParentScreen({route: 'CourseDone', api: onApi, ready: 'done-family-card'});
    await waitFor(() => expect(onDone.getByTestId('done-voice-reply-button')).toBeTruthy());
    onDone.unmount();

    // 3) FamilyLetterHero: 미수신 시 lastCheer 폴백 유지
    const fallbackView = render(
      <FamilyLetterHero
        cheer={{
          id: 'c1',
          messageKey: 'warm_day',
          text: copy.cheers.warm_day,
          sentAt: new Date().toISOString(),
          savedAt: new Date().toISOString(),
        }}
        preview={false}
        familyLetter={null}
      />,
    );
    expect(fallbackView.getByText(`“${copy.cheers.warm_day}”`)).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// 5. 자녀 홈(ChildHome · ChildCheerSheet) 연동
// ---------------------------------------------------------------------------
describe('자녀 홈 어르신 음성 답장 재생 & 3탭 응원 시트', () => {
  test('voicePhotoLetters OFF 시 getChildVoiceReplies 호출 0건, 기존 4문구 응원 시트 100% 유지', async () => {
    const api = createFakeApi({
      linked: true,
      consented: true,
      parentTitle: '엄마',
      latest: {prompt: '더 좋아하는 계절은요?', choiceLabel: '봄', answeredDate: '2026-12-25'},
      voiceReplies: [
        {
          id: 'vr-1',
          parentId: 'parent-1',
          parentTitle: '엄마',
          sessionDate: '2026-12-25',
          voicePath: VALID_M4A_PATH,
          durationMs: 6000,
          sentAt: new Date().toISOString(),
        },
      ],
    });
    const repliesSpy = jest.spyOn(api, 'getChildVoiceReplies');
    await renderChildScreen({api, route: 'Tabs', ready: 'child-home-card'});
    expect(repliesSpy).not.toHaveBeenCalled();
    expect(screen.queryByTestId('child-home-voice-reply')).toBeNull();

    fireEvent.press(screen.getByText(copy.child.cheer.button));
    await waitFor(() => expect(screen.getByTestId('sheet')).toBeTruthy());
    expect(screen.queryByTestId('cheer-tabs')).toBeNull();
  });

  test('voicePhotoLetters ON 시 엄마의 목소리 답장(56dp, "어르신" 0건) 표시 & 3탭 사진/음성 편지 전송', async () => {
    setFeature('voicePhotoLetters', true);
    const fakePlayer = makeFakeVoicePlayer();
    setVoicePlayerFactoryForTest(() => fakePlayer.player);

    const store = memoryStore();
    const cleaned: string[] = [];
    setMediaOutboxForTest(createMediaOutbox(store, {onCleanupFile: u => { cleaned.push(u); }}));

    setPhotoPickerForTest({
      pickPhoto: jest.fn(async () => ({
        uri: VALID_JPG_URI,
        width: 1080,
        height: 810,
        sizeBytes: 180_000,
        mimeType: FAMILY_PHOTO_MIME,
      })),
      deleteLocalFile: async () => true,
    });

    setVoiceRecorderForTest({
      startRecording: jest.fn(async () => ({uri: VALID_M4A_URI, maxDurationMs: MAX_VOICE_DURATION_MS})),
      stopRecording: jest.fn(async () => ({
        uri: VALID_M4A_URI,
        durationMs: 5000,
        sizeBytes: 22_000,
        mimeType: FAMILY_VOICE_MIME,
      })),
      cancelRecording: jest.fn(async () => {}),
      deleteLocalFile: async () => true,
    });

    const api = createFakeApi({
      linked: true,
      consented: true,
      parentTitle: '엄마',
      latest: {prompt: '더 좋아하는 계절은요?', choiceLabel: '봄', answeredDate: '2026-12-25'},
      accountTag: 'acc-child-b3',
      voiceReplies: [
        {
          id: 'vr-1',
          parentId: 'parent-1',
          parentTitle: '엄마',
          sessionDate: new Date().toISOString().slice(0, 10),
          voicePath: VALID_M4A_PATH,
          durationMs: 6000,
          sentAt: new Date().toISOString(),
        },
      ],
    });
    const sendLetterSpy = jest.spyOn(api, 'sendFamilyLetter');

    await renderChildScreen({api, route: 'Tabs', ready: 'child-home-card'});
    await waitFor(() => expect(screen.getByTestId('child-home-voice-reply')).toBeTruthy());
    expect(screen.getByTestId('child-home-voice-reply-title').props.children).toBe('엄마의 목소리 답장');
    expect(screen.queryByText(/어르신/)).toBeNull();

    // 응원 시트 열기 → 3탭 확인 → 사진 + 한마디 선택 후 전송
    fireEvent.press(screen.getByText(copy.child.cheer.button));
    await waitFor(() => expect(screen.getByTestId('cheer-tabs')).toBeTruthy());
    expect(screen.getByTestId('cheer-tabs-text')).toBeTruthy();
    expect(screen.getByTestId('cheer-tabs-photo')).toBeTruthy();
    expect(screen.getByTestId('cheer-tabs-voice')).toBeTruthy();

    fireEvent.press(screen.getByTestId('cheer-tabs-photo'));
    await waitFor(() => expect(screen.getByTestId('cheer-photo-pick')).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByTestId('cheer-photo-pick'));
    });
    await waitFor(() => expect(screen.getByTestId('cheer-photo-preview')).toBeTruthy());

    await act(async () => {
      fireEvent.press(screen.getByTestId('cheer-send-photo'));
    });
    await waitFor(() => expect(sendLetterSpy).toHaveBeenCalledTimes(1));
    expect(sendLetterSpy.mock.calls[0][0]).toMatchObject({
      parentId: 'parent-1',
      messageKey: 'love_you',
      voicePath: null,
    });
    expect(sendLetterSpy.mock.calls[0][0].photoPath).toMatch(/\.jpg$/);
    expect(cleaned).toContain(VALID_JPG_URI);

    // 다시 시트 열기 → 목소리 응원 (15초) 탭 녹음·미리듣기·전송
    fireEvent.press(screen.getByText(copy.child.cheer.button));
    await waitFor(() => expect(screen.getByTestId('cheer-tabs-voice')).toBeTruthy());
    fireEvent.press(screen.getByTestId('cheer-tabs-voice'));
    await waitFor(() => expect(screen.getByTestId('cheer-voice-start')).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByTestId('cheer-voice-start'));
    });
    await waitFor(() => expect(screen.getByTestId('cheer-voice-stop')).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByTestId('cheer-voice-stop'));
    });
    await waitFor(() => expect(screen.getByTestId('cheer-voice-preview')).toBeTruthy());

    await act(async () => {
      fireEvent.press(screen.getByTestId('cheer-send-voice'));
    });
    await waitFor(() => expect(sendLetterSpy).toHaveBeenCalledTimes(2));
    expect(sendLetterSpy.mock.calls[1][0]).toMatchObject({
      parentId: 'parent-1',
      messageKey: 'love_you',
      photoPath: null,
      voiceDurationMs: 5000,
    });
    expect(sendLetterSpy.mock.calls[1][0].voicePath).toMatch(/\.m4a$/);
    expect(cleaned).toContain(VALID_M4A_URI);
  });
});

// ---------------------------------------------------------------------------
// 6. 독립 리뷰 10건 회귀 테스트(H-1~H-3, M-1~M-4, L-1~L-3)
// ---------------------------------------------------------------------------
describe('독립 리뷰 10건 회귀 테스트(H-1~H-3, M-1~M-4, L-1~L-3)', () => {
  test('[H-1] voicePlayer: play → pause → resume 시 자기 종료하지 않고 재생 유지 + 이후 audioCore 시작 시 정상 정지', async () => {
    const core = createAudio({
      tts: {
        hasKorean: async () => true,
        speak: async () => {},
        stop: async () => {},
        onStart: () => () => {},
        onDone: () => () => {},
      },
      loadSfx: () => null,
    });
    setAudioForTest(core);

    const mockSound: NativeSoundInstance = {
      play: jest.fn(),
      pause: jest.fn(),
      stop: jest.fn(),
      release: jest.fn(),
      getDuration: () => 10,
      getCurrentTime: cb => cb(2, true),
    };
    const player = createVoicePlayer({loadFile: async () => mockSound});

    await player.play(VALID_M4A_URI, 10_000);
    expect(player.getState().status).toBe('playing');

    player.pause();
    expect(player.getState().status).toBe('paused');

    player.resume();
    await waitFor(() => expect(player.getState().status).toBe('playing'));
    // resume 직후 자기 리스너에 의해 stop/release 되지 않아야 한다
    expect(mockSound.stop).not.toHaveBeenCalled();
    expect(mockSound.release).not.toHaveBeenCalled();
    expect(mockSound.play).toHaveBeenCalledTimes(2);

    // 재등록된 리스너 검증: 이후 audioCore.speak 시작 시 voicePlayer 가 자동 정지된다
    await core.speak('안녕하세요', {screenReader: false});
    await waitFor(() => expect(player.getState().status).toBe('idle'));
    expect(mockSound.stop).toHaveBeenCalledTimes(1);
    expect(mockSound.release).toHaveBeenCalledTimes(1);
  });

  test('[H-2] ChildCheerSheet: 시트가 열린 상태에서 부모 리렌더(새 targets 배열 참조) 시 탭·사진 상태 보존', async () => {
    const delCalls: string[] = [];
    setDeleteLocalMediaFileForTest(async uri => {
      delCalls.push(uri);
      return true;
    });
    setPhotoPickerForTest({
      pickPhoto: jest.fn(async () => ({
        uri: VALID_JPG_URI,
        width: 1080,
        height: 810,
        sizeBytes: 150_000,
        mimeType: FAMILY_PHOTO_MIME,
      })),
      deleteLocalFile: async () => true,
    });

    const api = createFakeApi({linked: true, consented: true, parentTitle: '엄마'});
    const parent1 = {parentId: 'parent-1', title: '엄마', shared: true, connected: true, latest: null, starter: null};
    const focusRef = {current: null};

    const view = render(
      <ToastProvider>
        <ChildCheerSheet
          visible
          api={api}
          targets={[parent1]}
          onClose={jest.fn()}
          onSelectTextCheer={jest.fn()}
          returnFocusRef={focusRef}
        />
      </ToastProvider>,
    );

    fireEvent.press(view.getByTestId('cheer-tabs-photo'));
    await waitFor(() => expect(view.getByTestId('cheer-photo-pick')).toBeTruthy());
    await act(async () => {
      fireEvent.press(view.getByTestId('cheer-photo-pick'));
    });
    await waitFor(() => expect(view.getByTestId('cheer-photo-preview')).toBeTruthy());

    // 부모가 새 targets 배열 참조로 리렌더해도 탭·사진 미리보기가 유지되고 파일이 삭제되지 않는다
    view.rerender(
      <ToastProvider>
        <ChildCheerSheet
          visible
          api={api}
          targets={[{...parent1}]}
          onClose={jest.fn()}
          onSelectTextCheer={jest.fn()}
          returnFocusRef={focusRef}
        />
      </ToastProvider>,
    );
    expect(view.getByTestId('cheer-photo-preview')).toBeTruthy();
    expect(delCalls).toEqual([]);
  });

  test('[H-3] VoiceReplySheet·ChildCheerSheet: 녹음 중 백그라운드 이탈 시 즉시 녹음 취소 및 상태 초기화', async () => {
    const listeners: Array<(s: string) => void> = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((event: string, cb: (s: string) => void) => {
      if (event === 'change') {
        listeners.push(cb);
      }
      return {remove: jest.fn()};
    }) as never);

    const cancelMock = jest.fn(async () => {});
    setVoiceRecorderForTest({
      startRecording: jest.fn(async () => ({uri: VALID_M4A_URI, maxDurationMs: MAX_VOICE_DURATION_MS})),
      stopRecording: jest.fn(async () => ({
        uri: VALID_M4A_URI,
        durationMs: 4000,
        sizeBytes: 20_000,
        mimeType: FAMILY_VOICE_MIME,
      })),
      cancelRecording: cancelMock,
      deleteLocalFile: async () => true,
    });

    const api = createFakeApi({linked: true, consented: true, parentTitle: '엄마'});
    const elder = render(
      <VoiceReplySheet visible api={api} consented onClose={jest.fn()} returnFocusRef={{current: null}} />,
    );
    await act(async () => {
      fireEvent.press(elder.getByTestId('voice-reply-start'));
    });
    expect(elder.getByTestId('voice-reply-stage-recording')).toBeTruthy();

    await act(async () => {
      listeners.forEach(fn => fn('background'));
    });
    expect(cancelMock).toHaveBeenCalledTimes(1);
    expect(elder.getByTestId('voice-reply-stage-ready')).toBeTruthy();
    elder.unmount();

    cancelMock.mockClear();
    const child = render(
      <ToastProvider>
        <ChildCheerSheet
          visible
          api={api}
          targets={[{parentId: 'parent-1', title: '엄마', shared: true, connected: true, latest: null, starter: null}]}
          onClose={jest.fn()}
          onSelectTextCheer={jest.fn()}
          returnFocusRef={{current: null}}
        />
      </ToastProvider>,
    );
    fireEvent.press(child.getByTestId('cheer-tabs-voice'));
    await waitFor(() => expect(child.getByTestId('cheer-voice-start')).toBeTruthy());
    await act(async () => {
      fireEvent.press(child.getByTestId('cheer-voice-start'));
    });
    expect(child.getByTestId('cheer-voice-recording')).toBeTruthy();

    await act(async () => {
      listeners.forEach(fn => fn('background'));
    });
    expect(cancelMock).toHaveBeenCalledTimes(1);
    expect(child.getByTestId('cheer-voice-start')).toBeTruthy();
    child.unmount();
  });

  test('[M-1] CourseHome·ChildHome 화면 이탈(blur) 시 audio().stopAll() 호출로 재생 중 음성 정지', async () => {
    setFeature('voicePhotoLetters', true);
    const externalStop = jest.fn();
    const core = createAudio({tts: null, loadSfx: () => null});
    core.registerExclusivePlayer(externalStop);
    const stopAllSpy = jest.spyOn(core, 'stopAll');
    setAudioForTest(core);

    const parentApi = createFakeApi({linked: true, consented: true});
    const parentHome = await renderParentScreen({route: 'CourseHome', api: parentApi, ready: 'family-letter-hero'});
    fireEvent.press(parentHome.getByTestId('course-settings'));
    await waitFor(() => expect(stopAllSpy).toHaveBeenCalled());
    expect(externalStop).toHaveBeenCalled();
    parentHome.unmount();

    stopAllSpy.mockClear();
    externalStop.mockClear();
    const childApi = createFakeApi({
      linked: true,
      consented: true,
      parentTitle: '엄마',
      latest: {prompt: '계절', choiceLabel: '봄', answeredDate: '2026-12-25'},
    });
    await renderChildScreen({api: childApi, route: 'Tabs', ready: 'child-home-card'});
    fireEvent.press(screen.getByLabelText(copy.settings.open));
    await waitFor(() => expect(stopAllSpy).toHaveBeenCalled());
    expect(externalStop).toHaveBeenCalled();
  });

  test('[M-2] realApi.uploadFamilyMedia: Storage 4xx(408·429 제외) 및 로컬 파일 유실 → permanent, 429/500 → retry', async () => {
    setFeature('voicePhotoLetters', true);
    const upload = jest.fn();
    const sb = {
      auth: {getSession: jest.fn(async () => ({data: {session: {user: {id: 'u-1'}}}, error: null}))},
      from: jest.fn(() => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                id: '22222222-2222-4222-8222-222222222222',
                family_id: '11111111-1111-4111-8111-111111111111',
              },
              error: null,
            }),
          }),
        }),
      })),
      storage: {from: jest.fn(() => ({upload}))},
      rpc: jest.fn(),
    };
    const api = createRealApi(sb as never);
    const origFetch = globalThis.fetch;

    try {
      // 로컬 file:// 읽기 실패 → invalid_media_path (permanent)
      globalThis.fetch = jest.fn(async () => ({ok: false, status: 404})) as unknown as typeof fetch;
      await api
        .uploadFamilyMedia({localUri: VALID_M4A_URI, mimeType: FAMILY_VOICE_MIME, sizeBytes: 1024})
        .then(
          () => {
            throw new Error('should reject');
          },
          err => {
            expect(classifyMediaOutboxError(err)).toBe('permanent');
          },
        );

      globalThis.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        arrayBuffer: async () => new ArrayBuffer(1024),
      })) as unknown as typeof fetch;

      // Storage 400 / 403 / 413 / 415 / 422 → permanent
      for (const statusCode of ['400', '403', '413', '415', '422']) {
        upload.mockResolvedValueOnce({data: null, error: {message: 'storage rejected', statusCode}});
        await api
          .uploadFamilyMedia({localUri: VALID_M4A_URI, mimeType: FAMILY_VOICE_MIME, sizeBytes: 1024})
          .then(
            () => {
              throw new Error('should reject');
            },
            err => {
              expect(classifyMediaOutboxError(err)).toBe('permanent');
            },
          );
      }

      // Storage 429 / 500 → retry
      for (const statusCode of ['429', '500']) {
        upload.mockResolvedValueOnce({data: null, error: {message: 'temporary', statusCode}});
        await api
          .uploadFamilyMedia({localUri: VALID_M4A_URI, mimeType: FAMILY_VOICE_MIME, sizeBytes: 1024})
          .then(
            () => {
              throw new Error('should reject');
            },
            err => {
              expect(classifyMediaOutboxError(err)).toBe('retry');
            },
          );
      }
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  test('[M-3] ChildCheerSheet: 탭 전환 시 미전송 사진·녹음 임시 파일 즉시 삭제', async () => {
    const delCalls: string[] = [];
    setDeleteLocalMediaFileForTest(async uri => {
      delCalls.push(uri);
      return true;
    });
    setPhotoPickerForTest({
      pickPhoto: jest.fn(async () => ({
        uri: VALID_JPG_URI,
        width: 1080,
        height: 810,
        sizeBytes: 150_000,
        mimeType: FAMILY_PHOTO_MIME,
      })),
      deleteLocalFile: async () => true,
    });
    setVoiceRecorderForTest({
      startRecording: jest.fn(async () => ({uri: VALID_M4A_URI, maxDurationMs: MAX_VOICE_DURATION_MS})),
      stopRecording: jest.fn(async () => ({
        uri: VALID_M4A_URI,
        durationMs: 4000,
        sizeBytes: 20_000,
        mimeType: FAMILY_VOICE_MIME,
      })),
      cancelRecording: jest.fn(async () => {}),
      deleteLocalFile: async () => true,
    });

    const api = createFakeApi({linked: true, consented: true, parentTitle: '엄마'});
    const view = render(
      <ToastProvider>
        <ChildCheerSheet
          visible
          api={api}
          targets={[{parentId: 'parent-1', title: '엄마', shared: true, connected: true, latest: null, starter: null}]}
          onClose={jest.fn()}
          onSelectTextCheer={jest.fn()}
          returnFocusRef={{current: null}}
        />
      </ToastProvider>,
    );

    // 사진 선택 후 목소리 탭 전환 → 사진 파일 즉시 삭제
    fireEvent.press(view.getByTestId('cheer-tabs-photo'));
    await waitFor(() => expect(view.getByTestId('cheer-photo-pick')).toBeTruthy());
    await act(async () => {
      fireEvent.press(view.getByTestId('cheer-photo-pick'));
    });
    await waitFor(() => expect(view.getByTestId('cheer-photo-preview')).toBeTruthy());

    fireEvent.press(view.getByTestId('cheer-tabs-voice'));
    await waitFor(() => expect(delCalls).toContain(VALID_JPG_URI));

    // 목소리 녹음 완료 후 텍스트 탭 전환 → 음성 파일 즉시 삭제
    await act(async () => {
      fireEvent.press(view.getByTestId('cheer-voice-start'));
    });
    await waitFor(() => expect(view.getByTestId('cheer-voice-stop')).toBeTruthy());
    await act(async () => {
      fireEvent.press(view.getByTestId('cheer-voice-stop'));
    });
    await waitFor(() => expect(view.getByTestId('cheer-voice-preview')).toBeTruthy());

    fireEvent.press(view.getByTestId('cheer-tabs-text'));
    await waitFor(() => expect(delCalls).toContain(VALID_M4A_URI));
  });

  test('[M-4] VoiceReplySheet: 녹음 시작 연타 재진입 차단 및 전송 중 닫기 시 아웃박스 파일 삭제 방지', async () => {
    const delCalls: string[] = [];
    setDeleteLocalMediaFileForTest(async uri => {
      delCalls.push(uri);
      return true;
    });
    const fakePlayer = makeFakeVoicePlayer();
    setVoicePlayerFactoryForTest(() => fakePlayer.player);

    let resolveStart!: (v: {uri: string; maxDurationMs: number}) => void;
    const startMock = jest.fn(
      () =>
        new Promise<{uri: string; maxDurationMs: number}>(res => {
          resolveStart = res;
        }),
    );
    setVoiceRecorderForTest({
      startRecording: startMock,
      stopRecording: jest.fn(async () => ({
        uri: VALID_M4A_URI,
        durationMs: 4000,
        sizeBytes: 20_000,
        mimeType: FAMILY_VOICE_MIME,
      })),
      cancelRecording: jest.fn(async () => {}),
      deleteLocalFile: async () => true,
    });

    let resolveUpload!: (v: {path: string}) => void;
    const api = createFakeApi({linked: true, consented: true, accountTag: 'acc-m4'});
    jest.spyOn(api, 'uploadFamilyMedia').mockImplementation(
      () =>
        new Promise<{path: string}>(res => {
          resolveUpload = res;
        }),
    );

    const outbox = createMediaOutbox(memoryStore(), {onCleanupFile: u => { delCalls.push(u); }});
    setMediaOutboxForTest(outbox);

    const onClose = jest.fn();
    const view = render(
      <VoiceReplySheet visible api={api} consented onClose={onClose} returnFocusRef={{current: null}} />,
    );

    // 권한 대기 중 두 번 연타 → startRecording 은 단 1회만 호출
    fireEvent.press(view.getByTestId('voice-reply-start'));
    fireEvent.press(view.getByTestId('voice-reply-start'));
    await waitFor(() => expect(startMock).toHaveBeenCalledTimes(1));

    await act(async () => {
      resolveStart({uri: VALID_M4A_URI, maxDurationMs: MAX_VOICE_DURATION_MS});
    });
    await waitFor(() => expect(view.getByTestId('voice-reply-stop')).toBeTruthy());

    await act(async () => {
      fireEvent.press(view.getByTestId('voice-reply-stop'));
    });
    await waitFor(() => expect(view.getByTestId('voice-reply-send')).toBeTruthy());

    // 전송 시작 후 업로드 완료 전에 시트를 닫아도 아웃박스 임시 파일이 조기 삭제되지 않는다
    fireEvent.press(view.getByTestId('voice-reply-send'));
    await waitFor(() => expect(api.uploadFamilyMedia).toHaveBeenCalledTimes(1));

    view.rerender(
      <VoiceReplySheet visible={false} api={api} consented onClose={onClose} returnFocusRef={{current: null}} />,
    );
    expect(delCalls).toEqual([]);

    // 업로드 완료 후 outbox.complete() 에 의해 비로소 1회 정리된다
    await act(async () => {
      resolveUpload({path: VALID_M4A_PATH});
    });
    await waitFor(() => expect(delCalls).toEqual([VALID_M4A_URI]));
  });

  test('[H-3/L-1/L-2/L-3] 네이티브 코드 방어 가드 정적 검증', () => {
    const androidVoice = fs.readFileSync(
      path.join(__dirname, '../android/app/src/main/java/com/bumojasik/app/media/VoiceRecorderModule.kt'),
      'utf8',
    );
    expect(androidVoice).toContain('LifecycleEventListener');
    expect(androidVoice).toContain('addLifecycleEventListener(this)');
    expect(androidVoice).toContain('removeLifecycleEventListener(this)');
    expect(androidVoice).toContain('override fun onHostPause()');
    expect(androidVoice).toContain('override fun onHostDestroy()');
    expect(androidVoice).toContain('mr?.release()');

    const androidPhoto = fs.readFileSync(
      path.join(__dirname, '../android/app/src/main/java/com/bumojasik/app/media/PhotoPickerModule.kt'),
      'utf8',
    );
    expect(androidPhoto).toContain('AtomicReference<Promise?>');
    expect(androidPhoto).toContain('ORIENTATION_TRANSPOSE');
    expect(androidPhoto).not.toMatch(/ORIENTATION_TRANSPOSE[\s\S]{0,80}preScale/);
    expect(androidPhoto).not.toMatch(/ORIENTATION_TRANSVERSE[\s\S]{0,80}preScale/);

    const iosVoice = fs.readFileSync(
      path.join(__dirname, '../ios/BumoJasik/VoiceRecorderModule.swift'),
      'utf8',
    );
    expect(iosVoice).toContain('didEnterBackgroundNotification');
    expect(iosVoice).toContain('AVAudioSession.interruptionNotification');
    expect(iosVoice).toContain('deinit');
    expect(iosVoice).toContain('willPerformHTTPRedirection');
    expect(iosVoice).toContain('completionHandler(nil)');
    expect(iosVoice).toContain('expectedContentLength');
  });
});
