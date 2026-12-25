// B안 Phase B3-1 백엔드·계약·아웃박스 단위 테스트(기능 스위치 OFF · 0073 RPC 4종 · 오프라인 미디어 큐).
import {
  clampVoiceReplyDays,
  FAMILY_MEDIA_MAX_BYTES,
  isFamilyPhotoPath,
  isFamilyVoicePath,
  isMediaSizeOk,
  isUuid,
  isVoiceDurationMs,
  parseChildVoiceReplies,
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
import {ServerError} from '../src/features/types';
import {handleChildPushOpen} from '../src/features/home/pushOpen';
import {accountKey, clearAccountKeys, MEDIA_OUTBOX_KEY} from '../src/lib/accountStore';
import {FEATURE_DEFAULTS, isFeatureOn, resetFeaturesForTest, setFeature} from '../src/lib/features';
import {memoryStore, type KeyValueStore} from '../src/lib/kvStore';
import {createMediaOutbox, OUTBOX_BACKOFF_MS, OUTBOX_TTL_MS, outboxBackoffDelayMs} from '../src/lib/mediaOutbox';
import {isParentKind} from '../src/push/openRoute';

const FAM = '11111111-1111-4111-8111-111111111111';
const PROF = '22222222-2222-4222-8222-222222222222';
const OBJ1 = '33333333-3333-4333-8333-333333333331';
const OBJ2 = '33333333-3333-4333-8333-333333333332';
const REQ1 = '44444444-4444-4444-a444-444444444441';
const REQ2 = '44444444-4444-4444-8444-444444444442';
const REQ3 = '44444444-4444-4444-8444-444444444443';
const REQ4 = '44444444-4444-4444-8444-444444444444';
const VALID_JPG = `${FAM}/${PROF}/${OBJ1}.jpg`;
const VALID_M4A = `${FAM}/${PROF}/${OBJ2}.m4a`;

afterEach(() => {
  resetFeaturesForTest();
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

describe('계약 파서·검증기 (api/contract/familyLetters.ts)', () => {
  test('경로 정규식·traversal 차단·길이(500..15000ms)·용량(<=512KB)·UUID 검증', () => {
    expect(isUuid(REQ1)).toBe(true);
    expect(isUuid('not-a-uuid')).toBe(false);
    expect(isUuid(REQ1.toUpperCase())).toBe(false);

    expect(isFamilyPhotoPath(VALID_JPG)).toBe(true);
    expect(isFamilyVoicePath(VALID_M4A)).toBe(true);
    // 확장자 불일치·path traversal·세그먼트 변조 차단
    expect(isFamilyPhotoPath(VALID_M4A)).toBe(false);
    expect(isFamilyVoicePath(VALID_JPG)).toBe(false);
    expect(isFamilyPhotoPath(`../${VALID_JPG}`)).toBe(false);
    expect(isFamilyPhotoPath(`${FAM}/../${OBJ1}.jpg`)).toBe(false);
    expect(isFamilyVoicePath(`${FAM}/${PROF}/extra/${OBJ2}.m4a`)).toBe(false);
    expect(isFamilyVoicePath(`${FAM}/${PROF}/${OBJ2}.m4a?x=1`)).toBe(false);

    // 길이 경계(500..15000 정수)
    expect(isVoiceDurationMs(VOICE_DURATION_MIN_MS)).toBe(true);
    expect(isVoiceDurationMs(VOICE_DURATION_MAX_MS)).toBe(true);
    expect(isVoiceDurationMs(499)).toBe(false);
    expect(isVoiceDurationMs(15001)).toBe(false);
    expect(isVoiceDurationMs(1000.5)).toBe(false);

    // 파일 용량 경계(1..524288 정수)
    expect(isMediaSizeOk(1)).toBe(true);
    expect(isMediaSizeOk(FAMILY_MEDIA_MAX_BYTES)).toBe(true);
    expect(isMediaSizeOk(0)).toBe(false);
    expect(isMediaSizeOk(FAMILY_MEDIA_MAX_BYTES + 1)).toBe(false);
    expect(isMediaSizeOk(1024.5)).toBe(false);

    // 조회 일수 클램핑(1..31, 기본 7)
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

    // 금지·알 수 없는 키 거부
    expect(validateSendFamilyLetterInput({parentId: 'parent-1', messageKey: 'ans_seen'})).toEqual({
      ok: false,
      reason: 'invalid_key',
    });
    // voice_path 와 voice_duration_ms 쌍 불일치 거부
    expect(
      validateSendFamilyLetterInput({parentId: 'parent-1', messageKey: 'love_you', voicePath: VALID_M4A}),
    ).toEqual({ok: false, reason: 'invalid_voice_duration'});
    expect(
      validateSendFamilyLetterInput({parentId: 'parent-1', messageKey: 'love_you', voiceDurationMs: 5000}),
    ).toEqual({ok: false, reason: 'invalid_voice_duration'});
    // traversal 경로 거부
    expect(
      validateSendFamilyLetterInput({
        parentId: 'parent-1',
        messageKey: 'love_you',
        photoPath: `${FAM}/../../etc/passwd.jpg`,
      }),
    ).toEqual({ok: false, reason: 'invalid_media_path'});
    // requestId UUID 형식 검증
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

  test('RPC 응답 파서: 정상 모양 통과, 깨진 모양 null 반환', () => {
    expect(parseSendFamilyLetterResult({ok: true, letter_id: 'l-1'})).toEqual({ok: true, letterId: 'l-1'});
    expect(parseSendFamilyLetterResult({ok: false, reason: 'daily_limit'})).toEqual({ok: false, reason: 'daily_limit'});
    expect(parseSendFamilyLetterResult({ok: false, reason: 'unknown'})).toBeNull();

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

  test('푸시 2종 계약: PUSH_KINDS·채널·어르신/자녀 라우팅 정합', () => {
    expect(PUSH_KINDS).toContain('family_letter');
    expect(PUSH_KINDS).toContain('parent_voice_reply');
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

describe('fakeApi 0073 RPC 4종: 한도·멱등·동의 거부 차단·철회 삭제', () => {
  test('sendFamilyLetter: 일일 3회 한도 + requestId 멱등 + getParentLatestLetter 최신 1건', async () => {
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
    // 같은 requestId 재시도 → 동일 letterId, 한도 차감 없음
    const r1Retry = await api.sendFamilyLetter({
      parentId: 'parent-1',
      messageKey: 'love_you',
      requestId: REQ1,
    });
    expect(r1Retry).toEqual(r1);

    expect((await api.sendFamilyLetter({parentId: 'parent-1', messageKey: 'warm_day', requestId: REQ2})).ok).toBe(true);
    expect((await api.sendFamilyLetter({parentId: 'parent-1', messageKey: 'thanks_always', requestId: REQ3})).ok).toBe(true);
    // 4번째는 daily_limit
    expect(await api.sendFamilyLetter({parentId: 'parent-1', messageKey: 'peaceful_day', requestId: REQ4})).toEqual({
      ok: false,
      reason: 'daily_limit',
    });
    // 한도 도달 뒤에도 기존 requestId 재시도는 멱등 성공
    expect(await api.sendFamilyLetter({parentId: 'parent-1', messageKey: 'thanks_always', requestId: REQ3})).toMatchObject({
      ok: true,
    });

    const latest = await api.getParentLatestLetter();
    expect(latest.unreadCount).toBe(3);
    expect(latest.letter?.messageKey).toBe('thanks_always');
  });

  test('saveParentVoiceReply: 동의 거부 차단(consent_required) + 일일 3회 한도 + requestId 멱등 + 철회 시 즉시 삭제', async () => {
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

    // 동의 철회 → 저장된 음성 답장 즉시 삭제
    await api.withdrawConsent();
    expect(await api.getChildVoiceReplies(7)).toEqual([]);
  });

  test('realApi: 4개 RPC 이름·인자·파싱·contract_mismatch 검증(표 .from 직접 접근 0)', async () => {
    const rpc = jest.fn(async (name: string): Promise<{data: unknown; error: null}> => {
      if (name === 'send_family_letter') return {data: {ok: true, letter_id: 'l-99'}, error: null};
      if (name === 'get_parent_latest_letter') return {data: {unread_count: 1, letter: null}, error: null};
      if (name === 'save_parent_voice_reply') return {data: {ok: true, reply_id: 'r-99', session_date: '2026-12-25'}, error: null};
      if (name === 'get_child_voice_replies') return {data: {replies: []}, error: null};
      return {data: null, error: null};
    });
    const from = jest.fn();
    const api = createRealApi({rpc, from} as never);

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
    expect(await api.saveParentVoiceReply({voicePath: VALID_M4A, durationMs: 3000, requestId: REQ2})).toEqual({
      ok: true,
      replyId: 'r-99',
      sessionDate: '2026-12-25',
    });
    expect(await api.getChildVoiceReplies(99)).toEqual([]);
    expect(rpc).toHaveBeenCalledWith('get_child_voice_replies', {p_days: 31});
    expect(from).not.toHaveBeenCalled();

    // 깨진 응답은 contract_mismatch
    rpc.mockResolvedValueOnce({data: {unexpected: true}, error: null});
    await expect(api.getParentLatestLetter()).rejects.toBeInstanceOf(ServerError);
  });
});

describe('mediaOutbox: 오프라인 큐·지수 백오프·24h 만료·계정 격리·clearAccountKeys·손상 JSON 복구', () => {
  test('지수 백오프(5s → 30s → 2m) + requestId 멱등 + 완료 시 임시 파일 정리', async () => {
    expect(OUTBOX_BACKOFF_MS).toEqual([5_000, 30_000, 120_000]);
    expect(outboxBackoffDelayMs(1)).toBe(5_000);
    expect(outboxBackoffDelayMs(2)).toBe(30_000);
    expect(outboxBackoffDelayMs(3)).toBe(120_000);
    expect(outboxBackoffDelayMs(8)).toBe(120_000);

    let clock = 1_700_000_000_000;
    const cleaned: string[] = [];
    const store = memoryStore();
    const outbox = createMediaOutbox(store, {
      now: () => clock,
      onCleanupFile: uri => {
        cleaned.push(uri);
      },
    });

    const first = await outbox.enqueue('acc-a', {
      requestId: REQ1,
      kind: 'parent_voice',
      localUri: 'file:///cache/v1.m4a',
      durationMs: 4200,
    });
    // 같은 requestId 중복 enqueue 는 멱등
    const dup = await outbox.enqueue('acc-a', {
      requestId: REQ1,
      kind: 'parent_voice',
      localUri: 'file:///cache/v1-other.m4a',
      durationMs: 4200,
    });
    expect(dup).toEqual(first);
    expect(await outbox.list('acc-a')).toHaveLength(1);

    // 1차 실패 → +5s 백오프
    const f1 = await outbox.flush('acc-a', async () => 'retry');
    expect(f1).toEqual({sent: 0, retried: 1, dropped: 0, expired: 0, remaining: 1});
    let items = await outbox.list('acc-a');
    expect(items[0].attempts).toBe(1);
    expect(items[0].nextRetryAt).toBe(clock + 5_000);

    // 4초 뒤에는 아직 실행되지 않음
    clock += 4_000;
    const skipped = jest.fn(async () => 'sent' as const);
    await outbox.flush('acc-a', skipped);
    expect(skipped).not.toHaveBeenCalled();

    // +1초(=5초) 뒤 2차 실패(예외) → +30s 백오프
    clock += 1_000;
    await outbox.flush('acc-a', async () => {
      throw new Error('offline');
    });
    items = await outbox.list('acc-a');
    expect(items[0].attempts).toBe(2);
    expect(items[0].nextRetryAt).toBe(clock + 30_000);

    // +30s 뒤 3차 실패 → +2m 백오프
    clock += 30_000;
    await outbox.flush('acc-a', async () => 'retry');
    items = await outbox.list('acc-a');
    expect(items[0].attempts).toBe(3);
    expect(items[0].nextRetryAt).toBe(clock + 120_000);

    // +2m 뒤 전송 성공 → 큐 제거 + 임시 파일 정리 콜백 호출
    clock += 120_000;
    const fDone = await outbox.flush('acc-a', async () => 'sent');
    expect(fDone).toEqual({sent: 1, retried: 0, dropped: 0, expired: 0, remaining: 0});
    expect(await outbox.list('acc-a')).toEqual([]);
    expect(cleaned).toEqual(['file:///cache/v1.m4a']);
  });

  test('24시간 TTL 자동 만료 + 취소 시 임시 파일 정리', async () => {
    let clock = 1_700_000_000_000;
    const cleaned: string[] = [];
    const store = memoryStore();
    const outbox = createMediaOutbox(store, {
      now: () => clock,
      onCleanupFile: uri => {
        cleaned.push(uri);
      },
    });

    await outbox.enqueue('acc-ttl', {
      requestId: REQ1,
      kind: 'parent_voice',
      localUri: 'file:///cache/expire.m4a',
      durationMs: 3000,
    });
    await outbox.enqueue('acc-ttl', {
      requestId: REQ2,
      kind: 'child_letter',
      localUri: 'file:///cache/cancel.jpg',
      captionKey: 'love_you',
      targetParentId: 'parent-1',
    });

    expect(await outbox.cancel('acc-ttl', REQ2)).toBe(true);
    expect(cleaned).toEqual(['file:///cache/cancel.jpg']);

    // 24시간 경과 시 자동 만료·임시 파일 정리
    clock += OUTBOX_TTL_MS;
    expect(await outbox.list('acc-ttl')).toEqual([]);
    expect(cleaned).toEqual(['file:///cache/cancel.jpg', 'file:///cache/expire.m4a']);
  });

  test('계정별 격리 및 clearAccountKeys 파기 + 깨진 JSON·스토리지 예외 격리', async () => {
    const store = memoryStore();
    const outbox = createMediaOutbox(store);

    await outbox.enqueue('acc-1', {requestId: REQ1, kind: 'parent_voice', localUri: 'file:///cache/a.m4a', durationMs: 2000});
    await outbox.enqueue('acc-2', {requestId: REQ2, kind: 'parent_voice', localUri: 'file:///cache/b.m4a', durationMs: 2500});
    expect(await outbox.list('acc-1')).toHaveLength(1);
    expect(await outbox.list('acc-2')).toHaveLength(1);

    // 로그아웃·계정 삭제 시 clearAccountKeys 로 acc-1 큐 100% 즉시 파기(acc-2 보존)
    await clearAccountKeys(store, 'acc-1');
    expect(await outbox.list('acc-1')).toEqual([]);
    expect(await outbox.list('acc-2')).toHaveLength(1);

    // 깨진 JSON 복구
    await store.setItem(accountKey(MEDIA_OUTBOX_KEY, 'acc-bad'), '{corrupted-json');
    expect(await outbox.list('acc-bad')).toEqual([]);
    expect(await store.getItem(accountKey(MEDIA_OUTBOX_KEY, 'acc-bad'))).toBeNull();

    // 스토리지 예외 격리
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
