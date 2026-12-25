// B안 Phase B3-2: mediaOutbox 실전송·오프라인 적재·포그라운드 자동 플러시 오케스트레이션.
// - accountTag 는 기기 안 저장 키에만 쓰며 서버·이벤트·로그로 보내지 않는다(accountTagGuard).
// - voicePhotoLetters === false 일 때 모든 플러시 호출은 즉시 0건 반환(네트워크 호출 0).
import {
  FAMILY_PHOTO_MIME,
  FAMILY_VOICE_MIME,
  type SaveParentVoiceReplyFailReason,
  type SendFamilyLetterFailReason,
} from '../api/contract/familyLetters';
import type {CheerKey} from '../api/contract/cheers';
import type {Api} from '../features/types';
import {isFeatureOn} from '../lib/features';
import {
  classifyMediaOutboxError,
  mediaOutbox,
  type MediaOutbox,
  type MediaOutboxFlushSummary,
  type MediaOutboxItem,
  type MediaOutboxSendOutcome,
} from '../lib/mediaOutbox';
import {deleteLocalMediaFile} from '../native/mediaCache';
import {uuidV4} from '../lib/uuid';

export type DeliverOutcome =
  | {outcome: 'sent'}
  | {outcome: 'retry'}
  | {outcome: 'permanent'; reason?: SaveParentVoiceReplyFailReason | SendFamilyLetterFailReason | string};

export async function deliverMediaOutboxItem(
  api: Pick<Api, 'uploadFamilyMedia' | 'saveParentVoiceReply' | 'sendFamilyLetter'>,
  item: MediaOutboxItem,
): Promise<DeliverOutcome> {
  try {
    if (item.kind === 'parent_voice') {
      const uploaded = await api.uploadFamilyMedia({
        localUri: item.localUri,
        mimeType: item.mimeType,
        sizeBytes: item.sizeBytes,
        objectId: item.requestId,
      });
      const res = await api.saveParentVoiceReply({
        voicePath: uploaded.path,
        durationMs: item.durationMs!,
        requestId: item.requestId,
      });
      if (res.ok) {
        return {outcome: 'sent'};
      }
      return {outcome: 'permanent', reason: res.reason};
    }

    // child_letter: 사진/음성 단일 또는 복합 첨부 업로드 후 sendFamilyLetter 호출
    let photoPath: string | null = null;
    let voicePath: string | null = null;
    let voiceDurationMs: number | null = null;

    const primaryUpload = await api.uploadFamilyMedia({
      localUri: item.localUri,
      mimeType: item.mimeType,
      sizeBytes: item.sizeBytes,
      objectId: item.requestId,
    });
    if (item.mimeType === FAMILY_PHOTO_MIME) {
      photoPath = primaryUpload.path;
    } else if (item.mimeType === FAMILY_VOICE_MIME) {
      voicePath = primaryUpload.path;
      voiceDurationMs = item.durationMs ?? null;
    }

    if (item.secondaryLocalUri && item.secondaryMimeType && item.secondarySizeBytes) {
      const secondaryUpload = await api.uploadFamilyMedia({
        localUri: item.secondaryLocalUri,
        mimeType: item.secondaryMimeType,
        sizeBytes: item.secondarySizeBytes,
        objectId: item.requestId,
      });
      if (item.secondaryMimeType === FAMILY_PHOTO_MIME) {
        photoPath = secondaryUpload.path;
      } else if (item.secondaryMimeType === FAMILY_VOICE_MIME) {
        voicePath = secondaryUpload.path;
        voiceDurationMs = item.durationMs ?? null;
      }
    }

    const res = await api.sendFamilyLetter({
      parentId: item.targetParentId!,
      messageKey: item.captionKey!,
      photoPath,
      voicePath,
      voiceDurationMs,
      requestId: item.requestId,
    });
    if (res.ok) {
      return {outcome: 'sent'};
    }
    return {outcome: 'permanent', reason: res.reason};
  } catch (err) {
    const cls = classifyMediaOutboxError(err);
    const reason =
      err && typeof err === 'object' && 'reason' in err && typeof (err as {reason?: unknown}).reason === 'string'
        ? (err as {reason: string}).reason
        : undefined;
    return cls === 'permanent' ? {outcome: 'permanent', reason} : {outcome: 'retry'};
  }
}

export type SubmitParentVoiceResult =
  | {status: 'sent'}
  | {status: 'queued'}
  | {status: 'failed'; reason?: SaveParentVoiceReplyFailReason | string};

export async function submitParentVoiceReply(
  api: Pick<Api, 'accountTag' | 'uploadFamilyMedia' | 'saveParentVoiceReply' | 'sendFamilyLetter'>,
  input: {localUri: string; sizeBytes: number; durationMs: number; requestId?: string},
  outbox: MediaOutbox = mediaOutbox(),
): Promise<SubmitParentVoiceResult> {
  const tag = await api.accountTag().catch(() => null);
  const requestId = input.requestId ?? uuidV4();
  const queued = tag
    ? await outbox.enqueue(tag, {
        requestId,
        kind: 'parent_voice',
        localUri: input.localUri,
        mimeType: FAMILY_VOICE_MIME,
        sizeBytes: input.sizeBytes,
        durationMs: input.durationMs,
      })
    : null;

  const targetItem: MediaOutboxItem = queued ?? {
    requestId,
    kind: 'parent_voice',
    localUri: input.localUri,
    mimeType: FAMILY_VOICE_MIME,
    sizeBytes: input.sizeBytes,
    durationMs: input.durationMs,
    createdAt: Date.now(),
    attempts: 0,
    nextRetryAt: Date.now(),
  };

  const res = await deliverMediaOutboxItem(api, targetItem);
  if (res.outcome === 'sent') {
    if (tag && queued) {
      await outbox.complete(tag, requestId);
    } else {
      await deleteLocalMediaFile(input.localUri);
    }
    return {status: 'sent'};
  }
  if (res.outcome === 'permanent') {
    if (tag && queued) {
      await outbox.cancel(tag, requestId);
    } else {
      await deleteLocalMediaFile(input.localUri);
    }
    return {status: 'failed', reason: res.reason};
  }
  if (tag && queued) {
    return {status: 'queued'};
  }
  await deleteLocalMediaFile(input.localUri);
  return {status: 'failed', reason: 'offline'};
}

export type SubmitChildLetterResult =
  | {status: 'sent'}
  | {status: 'queued'}
  | {status: 'failed'; reason?: SendFamilyLetterFailReason | string};

export async function submitChildFamilyLetter(
  api: Pick<Api, 'accountTag' | 'uploadFamilyMedia' | 'saveParentVoiceReply' | 'sendFamilyLetter'>,
  input: {
    targetParentId: string;
    captionKey: CheerKey;
    localUri: string;
    mimeType: typeof FAMILY_PHOTO_MIME | typeof FAMILY_VOICE_MIME;
    sizeBytes: number;
    durationMs?: number;
    requestId?: string;
  },
  outbox: MediaOutbox = mediaOutbox(),
): Promise<SubmitChildLetterResult> {
  const tag = await api.accountTag().catch(() => null);
  const requestId = input.requestId ?? uuidV4();
  const queued = tag
    ? await outbox.enqueue(tag, {
        requestId,
        kind: 'child_letter',
        localUri: input.localUri,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        durationMs: input.durationMs,
        captionKey: input.captionKey,
        targetParentId: input.targetParentId,
      })
    : null;

  const targetItem: MediaOutboxItem = queued ?? {
    requestId,
    kind: 'child_letter',
    localUri: input.localUri,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    durationMs: input.durationMs,
    captionKey: input.captionKey,
    targetParentId: input.targetParentId,
    createdAt: Date.now(),
    attempts: 0,
    nextRetryAt: Date.now(),
  };

  const res = await deliverMediaOutboxItem(api, targetItem);
  if (res.outcome === 'sent') {
    if (tag && queued) {
      await outbox.complete(tag, requestId);
    } else {
      await deleteLocalMediaFile(input.localUri);
    }
    return {status: 'sent'};
  }
  if (res.outcome === 'permanent') {
    if (tag && queued) {
      await outbox.cancel(tag, requestId);
    } else {
      await deleteLocalMediaFile(input.localUri);
    }
    return {status: 'failed', reason: res.reason};
  }
  if (tag && queued) {
    return {status: 'queued'};
  }
  await deleteLocalMediaFile(input.localUri);
  return {status: 'failed', reason: 'offline'};
}

const EMPTY_SUMMARY: MediaOutboxFlushSummary = {sent: 0, retried: 0, dropped: 0, expired: 0, remaining: 0};

/**
 * 포그라운드 복귀(AppState 'active') 시 대기 중인 가족 미디어 아웃박스를 자동 플러시한다.
 * voicePhotoLetters 스위치가 꺼져 있거나 로그인 전(accountTag === null)이면 아무 호출도 하지 않는다.
 */
export async function flushFamilyMediaOutbox(
  api: Pick<Api, 'accountTag' | 'uploadFamilyMedia' | 'saveParentVoiceReply' | 'sendFamilyLetter'>,
  outbox: MediaOutbox = mediaOutbox(),
): Promise<MediaOutboxFlushSummary> {
  if (!isFeatureOn('voicePhotoLetters')) {
    return EMPTY_SUMMARY;
  }
  const tag = await api.accountTag().catch(() => null);
  if (!tag) {
    return EMPTY_SUMMARY;
  }
  const send = async (item: MediaOutboxItem): Promise<MediaOutboxSendOutcome> => {
    const r = await deliverMediaOutboxItem(api, item);
    return r.outcome;
  };
  return outbox.flush(tag, send);
}
