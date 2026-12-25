// B안 Phase B3-1 백엔드·계약·아웃박스 단위 테스트(기능 스위치 OFF · 0073 RPC 5종 · 오프라인 미디어 큐 H-2/M-3 · L-1/L-2).
import {
  clampVoiceReplyDays,
  FAMILY_MEDIA_MAX_BYTES,
  FAMILY_PHOTO_MIME,
  FAMILY_VOICE_MIME,
  isFamilyPhotoPath,
  isFamilyVoicePath,
  isMediaSizeOk,
  isUuid,
  isVoiceDurationMs,
  mimeTypeForFamilyMediaPath,
  parseChildVoiceReplies,
  parseMarkFamilyLettersRead,
  parseParentLatestLetter,
  parseSaveParentVoiceReplyResult,
  parseSendFamilyLetterResult,
  validateSaveParentVoiceReplyInput,
  validateSendFamilyLetterInput,
  VOICE_DURATION_MAX_MS,
  VOICE_DURATION_MIN_MS,
} from '../src/api/contract/familyLetters';
import {PUSH_KINDS, pushChannelFor} from '../src/api/contract/push';
import {createFakeApi} from '../src/features/fakeApi';
import {createRealApi} from '../src/features/realApi';
import {OfflineError, ServerError, TimeoutError} from '../src/features/types';
import {handleChildPushOpen, parsePushKind} from '../src/features/home/pushOpen';
import {accountKey, clearAccountKeys, MEDIA_OUTBOX_KEY} from '../src/lib/accountStore';
import {FEATURE_DEFAULTS, isFeatureOn, resetFeaturesForTest, setFeature} from '../src/lib/features';
import {memoryStore, type KeyValueStore} from '../src/lib/kvStore';
import {
  classifyMediaOutboxError,
  clearMediaOutbox,
  createMediaOutbox,
  OUTBOX_BACKOFF_MS,
  OUTBOX_MAX_ATTEMPTS,
  OUTBOX_TTL_MS,
  outboxBackoffDelayMs,
  setMediaOutboxForTest,
  type MediaOutboxSendOutcome,
} from '../src/lib/mediaOutbox';
import {isParentKind} from '../src/push/openRoute';

const FAM = '11111111-1111-4111-8111-111111111111';
const PROF = '22222222-2222-4222-8222-222222222222';
const OBJ1 = '33333333-3333-4333-8333-333333333331';
const OBJ2 = '33333333-3333-4333-8333-333333333332';
const REQ1 = '44444444-4444-4444-a444-444444444441';
const REQ2 = '44444444-4444-4444-a444-444444444442';
const REQ3 = '44444444-4444-4444-a444-444444444443';
const REQ4 = '44444444-4444-4444-a444-444444444444';
const VALID_JPG = `${FAM}/${PROF}/${OBJ1}.jpg`;
const VALID_M4A = `${FAM}/${PROF}/${OBJ2}.m4a`;

afterEach(() => {
  resetFeaturesForTest();
  setMediaOutboxForTest(null);
});

describe('기능 스위치 voicePhotoLetters 기본 꺼짐', () => {
  test('FEATURE_DEFAULTS.voicePhotoLetters 는 false 이며 토글·초기화가 동작한다', () => {
    expect(FEATURE_DEFAULTS.voicePhotoLetters).toBe(false);
    expect(isFeatureOn('voicePhotoLetters')).toBe(false);
    setFeature('voicePhotoLetters', true);
    expect(isFeatureOn('voicePhotoLetters')).toBe(true);
    resetFeaturesForTest();
    expect(isFeatureOn('voicePhotoLetters')).toBe(false);
  });
});

describe('계약 파서·검증기 (api/contract/familyLetters.ts · L-1 · M-1)', () => {
  test('MIME 상수·경로 정규식·traversal 차단·길이(500..15000ms)·용량(<=512KB)·UUID 검증', () => {
    expect(FAMILY_PHOTO_MIME).toBe('image/jpeg');
    expect(FAMILY_VOICE_MIME).toBe('audio/mp4');
    expect(mimeTypeForFamilyMediaPath(VALID_JPG)).toBe(FAMILY_PHOTO_MIME);
    expect(mimeTypeForFamilyMediaPath(VALID_M4A)).toBe(FAMILY_VOICE_MIME);
    expect(mimeTypeForFamilyMediaPath('../bad.jpg')).toBeNull();

    expect(isUuid(REQ1)).toBe(true);
    expect(isUuid('not-a-uuid')).toBe(false);
    expect(isUuid(REQ1.toUpperCase())).toBe(false);

    expect(isFamilyPhotoPath(VALID_JPG)).toBe(true);
    expect(isFamilyVoicePath(VALID_M4A)).toBe(true);
    expect(isFamilyPhotoPath(VALID_M4A)).toBe(false);
    expect(isFamilyVoicePath(VALID_JPG)).toBe(false);
    expect(isFamilyPhotoPath(`../${VALID_JPG}`)).toBe(false);
    expect(isFamilyPhotoPath(`${FAM}/../${OBJ1}.jpg`)).toBe(false);
    expect(isFamilyVoicePath(`${FAM}/${PROF}/extra/${OBJ2}.m4a`)).toBe(false);
    expect(isFamilyVoicePath(`${FAM}/${PROF}/${OBJ2}.m4a?x=1`)).toBe(false);

    expect(isVoiceDurationMs(VOICE_DURATION_MIN_MS)).toBe(true);
    expect(isVoiceDurationMs(VOICE_DURATION_MAX_MS)).toBe(true);
    expect(isVoiceDurationMs(499)).toBe(false);
    expect(isVoiceDurationMs(15001)).toBe(false);
    expect(isVoiceDurationMs(1000.5)).toBe(false);

    expect(isMediaSizeOk(1)).toBe(true);
    expect(isMediaSizeOk(FAMILY_MEDIA_MAX_BYTES)).toBe(true);
    expect(isMediaSizeOk(0)).toBe(false);
    expect(isMediaSizeOk(FAMILY_MEDIA_MAX_BYTES + 1)).toBe(false);
    expect(isMediaSizeOk(1024.5)).toBe(false);

    expect(clampVoiceReplyDays()).toBe(7);
    expect(clampVoiceReplyDays(Number.NaN)).toBe(7);
    expect(clampVoiceReplyDays(0)).toBe(1);
    expect(clampVoiceReplyDays(-5)).toBe(1);
    expect(clampVoiceReplyDays(99)).toBe(31);
    expect(clampVoiceReplyDays(14.9)).toBe(14);
  });

  test('입력 검증기: send_family_letter·save_parent_voice_reply 쌍·키·경로·requestId 검사', () => {
    expect(
      validateSendFamilyLetterInput({
        parentId: 'parent-1',
        messageKey: 'love_you',
        photoPath: VALID_JPG,
        voicePath: VALID_M4A,
        voiceDurationMs: 6000,
        requestId: REQ1,
      }).ok,
    ).toBe(true);

    expect(validateSendFamilyLetterInput({parentId: 'parent-1', messageKey: 'ans_seen'})).toEqual({
      ok: false,
      reason: 'invalid_key',
    });
    expect(
      validateSendFamilyLetterInput({parentId: 'parent-1', messageKey: 'love_you', voicePath: VALID_M4A}),
    ).toEqual({ok: false, reason: 'invalid_voice_duration'});
    expect(
      validateSendFamilyLetterInput({parentId: 'parent-1', messageKey: 'love_you', voiceDurationMs: 5000}),
    ).toEqual({ok: false, reason: 'invalid_voice_duration'});
    expect(
      validateSendFamilyLetterInput({
        parentId: 'parent-1',
        messageKey: 'love_you',
        photoPath: `${FAM}/../../etc/passwd.jpg`,
      }),
    ).toEqual({ok: false, reason: 'invalid_media_path'});
    expect(
      validateSendFamilyLetterInput({
        parentId: 'parent-1',
        messageKey: 'love_you',
        requestId: 'bad-id',
      }),
    ).toEqual({ok: false, reason: 'invalid_request_id'});

    expect(validateSaveParentVoiceReplyInput({voicePath: VALID_M4A, durationMs: 3000, requestId: REQ1}).ok).toBe(true);
    expect(validateSaveParentVoiceReplyInput({voicePath: VALID_JPG, durationMs: 3000})).toEqual({
      ok: false,
      reason: 'invalid_media_path',
    });
    expect(validateSaveParentVoiceReplyInput({voicePath: VALID_M4A, durationMs: 100})).toEqual({
      ok: false,
      reason: 'invalid_voice_duration',
    });
  });

  test('RPC 응답 파서(mark_family_letters_read 포함): 정상 모양 통과, 깨진 모양 null 반환', () => {
    expect(parseSendFamilyLetterResult({ok: true, letter_id: 'l-1'})).toEqual({ok: true, letterId: 'l-1'});
    expect(parseSendFamilyLetterResult({ok: false, reason: 'daily_limit'})).toEqual({ok: false, reason: 'daily_limit'});
    expect(parseSendFamilyLetterResult({ok: false, reason: 'feature_disabled'})).toEqual({ok: false, reason: 'feature_disabled'});
    expect(parseSendFamilyLetterResult({ok: false, reason: 'unknown'})).toBeNull();

    expect(parseMarkFamilyLettersRead(0)).toBe(0);
    expect(parseMarkFamilyLettersRead(3)).toBe(3);
    expect(parseMarkFamilyLettersRead(-1)).toBeNull();
    expect(parseMarkFamilyLettersRead(1.5)).toBeNull();
    expect(parseMarkFamilyLettersRead('3')).toBeNull();

    const parsedLatest = parseParentLatestLetter({
      unread_count: 2,
      letter: {
        id: 'l-1',
        message_key: 'love_you',
        photo_path: VALID_JPG,
        voice_path: VALID_M4A,
        voice_duration_ms: 4200,
        sent_at: '2026-12-25T01:00:00Z',
        read_at: null,
      },
    });
    expect(parsedLatest).toEqual({
      unreadCount: 2,
      letter: {
        id: 'l-1',
        messageKey: 'love_you',
        photoPath: VALID_JPG,
        voicePath: VALID_M4A,
        voiceDurationMs: 4200,
        sentAt: '2026-12-25T01:00:00Z',
        readAt: null,
      },
    });
    expect(parseParentLatestLetter({unread_count: 0, letter: null})).toEqual({unreadCount: 0, letter: null});
    expect(parseParentLatestLetter({unread_count: -1, letter: null})).toBeNull();
    expect(
      parseParentLatestLetter({
        unread_count: 1,
        letter: {id: 'l-1', message_key: 'love_you', voice_path: VALID_M4A, voice_duration_ms: null, sent_at: '2026-12-25T00:00:00Z'},
      }),
    ).toBeNull();

    expect(parseSaveParentVoiceReplyResult({ok: true, reply_id: 'r-1', session_date: '2026-12-25'})).toEqual({
      ok: true,
      replyId: 'r-1',
      sessionDate: '2026-12-25',
    });
    expect(parseSaveParentVoiceReplyResult({ok: false, reason: 'consent_required'})).toEqual({
      ok: false,
      reason: 'consent_required',
    });
    expect(parseSaveParentVoiceReplyResult({ok: true, reply_id: 'r-1', session_date: 'invalid'})).toBeNull();

    expect(
      parseChildVoiceReplies({
        replies: [
          {
            id: 'r-1',
            parent_id: 'parent-1',
            parent_title: '엄마',
            session_date: '2026-12-25',
            voice_path: VALID_M4A,
            duration_ms: 7500,
            sent_at: '2026-12-25T02:00:00Z',
          },
        ],
      }),
    ).toHaveLength(1);
    expect(parseChildVoiceReplies({replies: [{id: 'r-1'}]})).toBeNull();
  });

  test('푸시 2종 계약: PUSH_KINDS 단일 정본·채널·어르신/자녀 라우팅 정합(L-2)', () => {
    expect(PUSH_KINDS).toContain('family_letter');
    expect(PUSH_KINDS).toContain('parent_voice_reply');
    expect(parsePushKind({kind: 'family_letter'})).toBe('family_letter');
    expect(parsePushKind({kind: 'parent_voice_reply'})).toBe('parent_voice_reply');
    expect(parsePushKind({kind: 'unknown'})).toBeNull();
    expect(pushChannelFor('family_letter')).toBe('cheer');
    expect(pushChannelFor('parent_voice_reply')).toBe('family');
    expect(isParentKind('family_letter')).toBe(true);
    expect(isParentKind('parent_voice_reply')).toBe(false);

    const api = createFakeApi({linked: true, consented: true});
    const log = jest.spyOn(api, 'logEvent');
    const toAlbum = jest.fn();
    expect(handleChildPushOpen(api, {kind: 'parent_voice_reply'}, toAlbum)).toBe('parent_voice_reply');
    expect(toAlbum).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('push_opened', {push_kind: 'parent_voice_reply'});
  });
});

describe('fakeApi & realApi 0073 RPC 5종: 스위치 가드·읽음 처리·한도·멱등·동의 거부 차단', () => {
  test('fakeApi: sendFamilyLetter·getParentLatestLetter·markFamilyLettersRead(M-1)', async () => {
    const api = createFakeApi({linked: true, consented: true, parentTitle: '엄마'});
    const r1 = await api.sendFamilyLetter({
      parentId: 'parent-1',
      messageKey: 'love_you',
      photoPath: VALID_JPG,
      voicePath: VALID_M4A,
      voiceDurationMs: 5000,
      requestId: REQ1,
    });
    expect(r1.ok).toBe(true);
    expect(await api.sendFamilyLetter({parentId: 'parent-1', messageKey: 'love_you', requestId: REQ1})).toEqual(r1);

    const r2 = await api.sendFamilyLetter({parentId: 'parent-1', messageKey: 'warm_day', requestId: REQ2});
    const r3 = await api.sendFamilyLetter({parentId: 'parent-1', messageKey: 'thanks_always', requestId: REQ3});
    expect(r2.ok && r3.ok).toBe(true);
    expect(await api.sendFamilyLetter({parentId: 'parent-1', messageKey: 'peaceful_day', requestId: REQ4})).toEqual({
      ok: false,
      reason: 'daily_limit',
    });
    expect(await api.sendFamilyLetter({parentId: 'parent-1', messageKey: 'thanks_always', requestId: REQ3})).toMatchObject({
      ok: true,
    });

    let latest = await api.getParentLatestLetter();
    expect(latest.unreadCount).toBe(3);
    expect(latest.letter?.messageKey).toBe('thanks_always');

    // 특정 id 1건 읽음 처리 → 나머지 2건 미읽음 유지
    if (r1.ok) {
      expect(await api.markFamilyLettersRead([r1.letterId])).toBe(1);
      expect(await api.markFamilyLettersRead([r1.letterId])).toBe(0);
    }
    latest = await api.getParentLatestLetter();
    expect(latest.unreadCount).toBe(2);

    // null 로 남은 전부 읽음 처리 → unreadCount 0, 최신 편지 카드는 그대로 유지
    expect(await api.markFamilyLettersRead(null)).toBe(2);
    latest = await api.getParentLatestLetter();
    expect(latest.unreadCount).toBe(0);
    expect(latest.letter?.readAt).toBeTruthy();
  });

  test('fakeApi: saveParentVoiceReply 동의 거부 차단 + 일일 3회 + 멱등 + 철회 삭제', async () => {
    const unconsented = createFakeApi({linked: true, consented: false, parentTitle: '엄마'});
    expect(await unconsented.saveParentVoiceReply({voicePath: VALID_M4A, durationMs: 4000, requestId: REQ1})).toEqual({
      ok: false,
      reason: 'consent_required',
    });
    expect(await unconsented.getChildVoiceReplies(7)).toEqual([]);

    const api = createFakeApi({linked: true, consented: true, parentTitle: '엄마'});
    const s1 = await api.saveParentVoiceReply({voicePath: VALID_M4A, durationMs: 4000, requestId: REQ1});
    expect(s1.ok).toBe(true);
    expect(await api.saveParentVoiceReply({voicePath: VALID_M4A, durationMs: 4000, requestId: REQ1})).toEqual(s1);
    expect((await api.saveParentVoiceReply({voicePath: VALID_M4A, durationMs: 5000, requestId: REQ2})).ok).toBe(true);
    expect((await api.saveParentVoiceReply({voicePath: VALID_M4A, durationMs: 6000, requestId: REQ3})).ok).toBe(true);
    expect(await api.saveParentVoiceReply({voicePath: VALID_M4A, durationMs: 7000, requestId: REQ4})).toEqual({
      ok: false,
      reason: 'daily_limit',
    });

    const replies = await api.getChildVoiceReplies(7);
    expect(replies).toHaveLength(3);
    expect(replies[0].parentTitle).toBe('엄마');

    await api.withdrawConsent();
    expect(await api.getChildVoiceReplies(7)).toEqual([]);
  });

  test('realApi(L-2): voicePhotoLetters OFF 기본 상태에서 5개 메서드 모두 RPC 호출 0건으로 안전 방어', async () => {
    const rpc = jest.fn();
    const from = jest.fn();
    const api = createRealApi({rpc, from} as never);

    expect(isFeatureOn('voicePhotoLetters')).toBe(false);
    expect(await api.sendFamilyLetter({parentId: 'parent-1', messageKey: 'love_you'})).toEqual({
      ok: false,
      reason: 'feature_disabled',
    });
    expect(await api.getParentLatestLetter()).toEqual({unreadCount: 0, letter: null});
    expect(await api.markFamilyLettersRead(null)).toBe(0);
    expect(await api.saveParentVoiceReply({voicePath: VALID_M4A, durationMs: 3000})).toEqual({
      ok: false,
      reason: 'feature_disabled',
    });
    expect(await api.getChildVoiceReplies(7)).toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });

  test('realApi: 스위치 ON 시 5개 RPC 이름·인자·MIME 사전 검사·파싱·contract_mismatch 검증(표 .from 0건)', async () => {
    setFeature('voicePhotoLetters', true);
    const rpc = jest.fn(async (name: string): Promise<{data: unknown; error: null}> => {
      if (name === 'send_family_letter') return {data: {ok: true, letter_id: 'l-99'}, error: null};
      if (name === 'get_parent_latest_letter') return {data: {unread_count: 1, letter: null}, error: null};
      if (name === 'mark_family_letters_read') return {data: 2, error: null};
      if (name === 'save_parent_voice_reply') return {data: {ok: true, reply_id: 'r-99', session_date: '2026-12-25'}, error: null};
      if (name === 'get_child_voice_replies') return {data: {replies: []}, error: null};
      return {data: null, error: null};
    });
    const from = jest.fn();
    const api = createRealApi({rpc, from} as never);

    // 잘못된 확장자/MIME 경로는 RPC 호출 전 사전 거절(L-1)
    expect(await api.saveParentVoiceReply({voicePath: VALID_JPG, durationMs: 3000})).toEqual({
      ok: false,
      reason: 'invalid_media_path',
    });
    expect(rpc).not.toHaveBeenCalled();

    expect(
      await api.sendFamilyLetter({
        parentId: 'parent-1',
        messageKey: 'love_you',
        photoPath: VALID_JPG,
        voicePath: VALID_M4A,
        voiceDurationMs: 3000,
        requestId: REQ1,
      }),
    ).toEqual({ok: true, letterId: 'l-99'});
    expect(rpc).toHaveBeenCalledWith('send_family_letter', {
      p_parent: 'parent-1',
      p_key: 'love_you',
      p_photo_path: VALID_JPG,
      p_voice_path: VALID_M4A,
      p_duration_ms: 3000,
      p_request_id: REQ1,
    });
    expect(await api.getParentLatestLetter()).toEqual({unreadCount: 1, letter: null});
    expect(await api.markFamilyLettersRead(['l-99'])).toBe(2);
    expect(rpc).toHaveBeenCalledWith('mark_family_letters_read', {p_ids: ['l-99']});
    expect(await api.saveParentVoiceReply({voicePath: VALID_M4A, durationMs: 3000, requestId: REQ2})).toEqual({
      ok: true,
      replyId: 'r-99',
      sessionDate: '2026-12-25',
    });
    expect(await api.getChildVoiceReplies(99)).toEqual([]);
    expect(rpc).toHaveBeenCalledWith('get_child_voice_replies', {p_days: 31});
    expect(from).not.toHaveBeenCalled();

    rpc.mockResolvedValueOnce({data: {unexpected: true}, error: null});
    await expect(api.getParentLatestLetter()).rejects.toBeInstanceOf(ServerError);
  });
});

describe('mediaOutbox(H-2 · M-3): 동시성 레이스 차단·재시도 상한·4xx/5xx 분류·다중 첨부·검증·계정 격리', () => {
  test('H-2 동시성 1: 동시 flush() 호출 시 중복 업로드 없이 단일 in-flight flush 에 합류한다', async () => {
    const store = memoryStore();
    const outbox = createMediaOutbox(store);
    await outbox.enqueue('acc-race-1', {
      requestId: REQ1,
      kind: 'parent_voice',
      localUri: 'file:///cache/v1.m4a',
      mimeType: FAMILY_VOICE_MIME,
      sizeBytes: 12_000,
      durationMs: 4000,
    });

    let release!: (v: MediaOutboxSendOutcome) => void;
    let started!: () => void;
    const onStarted = new Promise<void>(r => {
      started = r;
    });
    const send = jest.fn(
      () => {
        started();
        return new Promise<MediaOutboxSendOutcome>(resolve => {
          release = resolve;
        });
      },
    );

    const p1 = outbox.flush('acc-race-1', send);
    const p2 = outbox.flush('acc-race-1', send);
    expect(p1).toBe(p2);
    await onStarted;
    release('sent');
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(send).toHaveBeenCalledTimes(1);
    expect(r1).toEqual({sent: 1, retried: 0, dropped: 0, expired: 0, remaining: 0});
    expect(r2).toEqual(r1);
  });

  test('H-2 동시성 2: flush() 진행 중 새로 enqueue() 된 항목이 덮어쓰기로 유실되지 않는다', async () => {
    const store = memoryStore();
    const outbox = createMediaOutbox(store);
    await outbox.enqueue('acc-race-2', {
      requestId: REQ1,
      kind: 'parent_voice',
      localUri: 'file:///cache/first.m4a',
      mimeType: FAMILY_VOICE_MIME,
      sizeBytes: 10_000,
      durationMs: 3000,
    });

    let release!: (v: MediaOutboxSendOutcome) => void;
    let started!: () => void;
    const onStarted = new Promise<void>(r => {
      started = r;
    });
    const flushPromise = outbox.flush('acc-race-2', async () => {
      started();
      return new Promise<MediaOutboxSendOutcome>(r => {
        release = r;
      });
    });

    await onStarted;
    // flush 가 send() 를 기다리는 동안 새 항목을 enqueue
    await outbox.enqueue('acc-race-2', {
      requestId: REQ2,
      kind: 'parent_voice',
      localUri: 'file:///cache/second.m4a',
      mimeType: FAMILY_VOICE_MIME,
      sizeBytes: 11_000,
      durationMs: 3500,
    });
    release('sent');
    const summary = await flushPromise;
    expect(summary).toEqual({sent: 1, retried: 0, dropped: 0, expired: 0, remaining: 1});
    const remaining = await outbox.list('acc-race-2');
    expect(remaining.map(x => x.requestId)).toEqual([REQ2]);
  });

  test('H-2 동시성 3: flush() 진행 중 cancel() 된 항목이 send() 의 retry 반환으로 부활하지 않는다', async () => {
    const cleaned: string[] = [];
    const store = memoryStore();
    const outbox = createMediaOutbox(store, {
      onCleanupFile: uri => {
        cleaned.push(uri);
      },
    });
    await outbox.enqueue('acc-race-3', {
      requestId: REQ1,
      kind: 'parent_voice',
      localUri: 'file:///cache/cancel-mid.m4a',
      mimeType: FAMILY_VOICE_MIME,
      sizeBytes: 10_000,
      durationMs: 3000,
    });

    let release!: (v: MediaOutboxSendOutcome) => void;
    let started!: () => void;
    const onStarted = new Promise<void>(r => {
      started = r;
    });
    const flushPromise = outbox.flush('acc-race-3', async () => {
      started();
      return new Promise<MediaOutboxSendOutcome>(r => {
        release = r;
      });
    });

    await onStarted;
    expect(await outbox.cancel('acc-race-3', REQ1)).toBe(true);
    release('retry');
    const summary = await flushPromise;
    expect(summary).toEqual({sent: 0, retried: 0, dropped: 0, expired: 0, remaining: 0});
    expect(await outbox.list('acc-race-3')).toEqual([]);
    expect(cleaned).toEqual(['file:///cache/cancel-mid.m4a']);
  });

  test('M-3 분류기·재시도 상한(OUTBOX_MAX_ATTEMPTS=8)·4xx 영구 실패 즉시 파기', async () => {
    expect(OUTBOX_MAX_ATTEMPTS).toBe(8);
    expect(OUTBOX_BACKOFF_MS).toEqual([5_000, 30_000, 120_000]);
    expect(outboxBackoffDelayMs(1)).toBe(5_000);
    expect(outboxBackoffDelayMs(2)).toBe(30_000);
    expect(outboxBackoffDelayMs(3)).toBe(120_000);
    expect(outboxBackoffDelayMs(8)).toBe(120_000);

    // 4xx·도메인 오류·PG 권한 오류 → permanent / 오프라인·429·5xx → retry
    expect(classifyMediaOutboxError(new OfflineError('offline'))).toBe('retry');
    expect(classifyMediaOutboxError(new TimeoutError('timeout'))).toBe('retry');
    expect(classifyMediaOutboxError({status: 429})).toBe('retry');
    expect(classifyMediaOutboxError({status: 503})).toBe('retry');
    expect(classifyMediaOutboxError({status: 400})).toBe('permanent');
    expect(classifyMediaOutboxError({status: 403})).toBe('permanent');
    expect(classifyMediaOutboxError(new ServerError('save', 'consent_required', 'P0001'))).toBe('permanent');
    expect(classifyMediaOutboxError(new ServerError('send', 'daily_limit', 'P0001'))).toBe('permanent');
    expect(classifyMediaOutboxError(new ServerError('send', 'invalid_media_path', 'P0001'))).toBe('permanent');
    expect(classifyMediaOutboxError(new ServerError('send', 'feature_disabled'))).toBe('permanent');
    expect(classifyMediaOutboxError(new ServerError('send', 'denied', '42501'))).toBe('permanent');

    // 4xx 예외 시 1회 만에 영구 드롭 + 로컬 파일 파기(무한 재시도 차단)
    let clock = 1_700_000_000_000;
    const cleaned: string[] = [];
    const store = memoryStore();
    const outbox = createMediaOutbox(store, {
      now: () => clock,
      onCleanupFile: uri => {
        cleaned.push(uri);
      },
    });
    await outbox.enqueue('acc-err', {
      requestId: REQ1,
      kind: 'parent_voice',
      localUri: 'file:///cache/400.m4a',
      mimeType: FAMILY_VOICE_MIME,
      sizeBytes: 8_000,
      durationMs: 2000,
    });
    const permRes = await outbox.flush('acc-err', async () => {
      throw Object.assign(new Error('bad request'), {status: 400});
    });
    expect(permRes).toEqual({sent: 0, retried: 0, dropped: 1, expired: 0, remaining: 0});
    expect(cleaned).toEqual(['file:///cache/400.m4a']);

    // 5xx 재시도 8회 도달 시 영구 실패 처리 + 로컬 파일 파기
    await outbox.enqueue('acc-max', {
      requestId: REQ2,
      kind: 'parent_voice',
      localUri: 'file:///cache/max.m4a',
      mimeType: FAMILY_VOICE_MIME,
      sizeBytes: 8_000,
      durationMs: 2500,
    });
    for (let i = 1; i <= OUTBOX_MAX_ATTEMPTS - 1; i++) {
      const r = await outbox.flush('acc-max', async () => {
        throw Object.assign(new Error('503'), {status: 503});
      });
      expect(r.retried).toBe(1);
      expect(r.dropped).toBe(0);
      clock += 120_000;
    }
    const finalDrop = await outbox.flush('acc-max', async () => {
      throw Object.assign(new Error('503'), {status: 503});
    });
    expect(finalDrop).toEqual({sent: 0, retried: 0, dropped: 1, expired: 0, remaining: 0});
    expect(await outbox.list('acc-max')).toEqual([]);
    expect(cleaned).toEqual(['file:///cache/400.m4a', 'file:///cache/max.m4a']);
  });

  test('M-3 kind별 필수 필드·MIME·용량 검증 + 사진+음성 다중 첨부 동시 파기 + 24h TTL', async () => {
    let clock = 1_700_000_000_000;
    const cleaned: string[] = [];
    const store = memoryStore();
    const outbox = createMediaOutbox(store, {
      now: () => clock,
      onCleanupFile: uri => {
        cleaned.push(uri);
      },
    });

    // parent_voice: 사진 MIME 거부, durationMs 누락 거부, 512KB 초과 거부
    expect(
      await outbox.enqueue('acc-v', {
        requestId: REQ1,
        kind: 'parent_voice',
        localUri: 'file:///cache/p.jpg',
        mimeType: FAMILY_PHOTO_MIME,
        sizeBytes: 10_000,
        durationMs: 3000,
      }),
    ).toBeNull();
    expect(
      await outbox.enqueue('acc-v', {
        requestId: REQ1,
        kind: 'parent_voice',
        localUri: 'file:///cache/p.m4a',
        mimeType: FAMILY_VOICE_MIME,
        sizeBytes: FAMILY_MEDIA_MAX_BYTES + 1,
        durationMs: 3000,
      }),
    ).toBeNull();
    // child_letter: targetParentId 또는 captionKey 누락 거부
    expect(
      await outbox.enqueue('acc-v', {
        requestId: REQ1,
        kind: 'child_letter',
        localUri: 'file:///cache/p.jpg',
        mimeType: FAMILY_PHOTO_MIME,
        sizeBytes: 10_000,
      }),
    ).toBeNull();

    // child_letter 사진+음성 다중 첨부 정상 enqueue → 취소 시 두 임시 파일 모두 파기
    const multi = await outbox.enqueue('acc-v', {
      requestId: REQ1,
      kind: 'child_letter',
      localUri: 'file:///cache/letter-photo.jpg',
      mimeType: FAMILY_PHOTO_MIME,
      sizeBytes: 120_000,
      secondaryLocalUri: 'file:///cache/letter-voice.m4a',
      secondaryMimeType: FAMILY_VOICE_MIME,
      secondarySizeBytes: 42_000,
      durationMs: 7000,
      captionKey: 'love_you',
      targetParentId: 'parent-1',
    });
    expect(multi?.secondaryLocalUri).toBe('file:///cache/letter-voice.m4a');
    expect(await outbox.cancel('acc-v', REQ1)).toBe(true);
    expect(cleaned).toEqual(['file:///cache/letter-photo.jpg', 'file:///cache/letter-voice.m4a']);

    // 24시간 TTL 만료 시 다중 첨부 모두 파기
    await outbox.enqueue('acc-v', {
      requestId: REQ2,
      kind: 'child_letter',
      localUri: 'file:///cache/ttl-photo.jpg',
      mimeType: FAMILY_PHOTO_MIME,
      sizeBytes: 90_000,
      secondaryLocalUri: 'file:///cache/ttl-voice.m4a',
      secondaryMimeType: FAMILY_VOICE_MIME,
      secondarySizeBytes: 30_000,
      durationMs: 5000,
      captionKey: 'warm_day',
      targetParentId: 'parent-1',
    });
    clock += OUTBOX_TTL_MS;
    expect(await outbox.list('acc-v')).toEqual([]);
    expect(cleaned).toEqual([
      'file:///cache/letter-photo.jpg',
      'file:///cache/letter-voice.m4a',
      'file:///cache/ttl-photo.jpg',
      'file:///cache/ttl-voice.m4a',
    ]);
  });

  test('계정별 격리·clearMediaOutbox + clearAccountKeys 파기·깨진 JSON·스토리지 예외 격리', async () => {
    const cleaned: string[] = [];
    const store = memoryStore();
    const outbox = createMediaOutbox(store, {
      onCleanupFile: uri => {
        cleaned.push(uri);
      },
    });
    setMediaOutboxForTest(outbox);

    await outbox.enqueue('acc-1', {
      requestId: REQ1,
      kind: 'parent_voice',
      localUri: 'file:///cache/a.m4a',
      mimeType: FAMILY_VOICE_MIME,
      sizeBytes: 9_000,
      durationMs: 2000,
    });
    await outbox.enqueue('acc-2', {
      requestId: REQ2,
      kind: 'parent_voice',
      localUri: 'file:///cache/b.m4a',
      mimeType: FAMILY_VOICE_MIME,
      sizeBytes: 9_500,
      durationMs: 2500,
    });

    await clearMediaOutbox('acc-1');
    await clearAccountKeys(store, 'acc-1');
    expect(cleaned).toEqual(['file:///cache/a.m4a']);
    expect(await outbox.list('acc-1')).toEqual([]);
    expect(await outbox.list('acc-2')).toHaveLength(1);

    await store.setItem(accountKey(MEDIA_OUTBOX_KEY, 'acc-bad'), '{corrupted-json');
    expect(await outbox.list('acc-bad')).toEqual([]);
    expect(await store.getItem(accountKey(MEDIA_OUTBOX_KEY, 'acc-bad'))).toBeNull();

    const brokenStore: KeyValueStore = {
      getItem: async () => {
        throw new Error('disk_err');
      },
      setItem: async () => {
        throw new Error('disk_err');
      },
      removeItem: async () => {
        throw new Error('disk_err');
      },
    };
    const safeOutbox = createMediaOutbox(brokenStore);
    expect(await safeOutbox.list('acc-x')).toEqual([]);
    expect(await safeOutbox.flush('acc-x', async () => 'sent')).toEqual({
      sent: 0,
      retried: 0,
      dropped: 0,
      expired: 0,
      remaining: 0,
    });
  });
});
