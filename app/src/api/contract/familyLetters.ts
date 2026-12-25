// B안 Phase B3-1 가족 편지·음성 답장 계약(서버 0073: send_family_letter · get_parent_latest_letter · mark_family_letters_read · save_parent_voice_reply · get_child_voice_replies).
// 플랫폼 무관 TS만(React·RN·copy·ui·features import 금지).
import {isCheerKey, type CheerKey} from './cheers';

export const FAMILY_MEDIA_BUCKET = 'family-media';
export const FAMILY_PHOTO_MIME = 'image/jpeg' as const;
export const FAMILY_VOICE_MIME = 'audio/mp4' as const;
export const FAMILY_MEDIA_MIMES = [FAMILY_PHOTO_MIME, FAMILY_VOICE_MIME] as const;
export type FamilyMediaMime = (typeof FAMILY_MEDIA_MIMES)[number];
export const FAMILY_MEDIA_MAX_BYTES = 524_288; // 512KB (Storage 버킷 file_size_limit)
export const VOICE_DURATION_MIN_MS = 500;
export const VOICE_DURATION_MAX_MS = 15_000;
export const FAMILY_LETTER_DAILY_LIMIT = 3;
export const PARENT_VOICE_REPLY_DAILY_LIMIT = 3;
export const VOICE_REPLIES_MIN_DAYS = 1;
export const VOICE_REPLIES_MAX_DAYS = 31;
export const VOICE_REPLIES_DEFAULT_DAYS = 7;

const UUID_SEG = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
export const UUID_RE = new RegExp(`^${UUID_SEG}$`);
export const FAMILY_PHOTO_PATH_RE = new RegExp(`^${UUID_SEG}/${UUID_SEG}/${UUID_SEG}\\.jpg$`);
export const FAMILY_VOICE_PATH_RE = new RegExp(`^${UUID_SEG}/${UUID_SEG}/${UUID_SEG}\\.m4a$`);
const KST_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v);
export const isFamilyPhotoPath = (v: unknown): v is string => typeof v === 'string' && FAMILY_PHOTO_PATH_RE.test(v);
export const isFamilyVoicePath = (v: unknown): v is string => typeof v === 'string' && FAMILY_VOICE_PATH_RE.test(v);
export const isFamilyPhotoMime = (v: unknown): v is typeof FAMILY_PHOTO_MIME => v === FAMILY_PHOTO_MIME;
export const isFamilyVoiceMime = (v: unknown): v is typeof FAMILY_VOICE_MIME => v === FAMILY_VOICE_MIME;
export const isFamilyMediaMime = (v: unknown): v is FamilyMediaMime => isFamilyPhotoMime(v) || isFamilyVoiceMime(v);
export function mimeTypeForFamilyMediaPath(path: string): FamilyMediaMime | null {
  if (isFamilyPhotoPath(path)) {
    return FAMILY_PHOTO_MIME;
  }
  if (isFamilyVoicePath(path)) {
    return FAMILY_VOICE_MIME;
  }
  return null;
}
export const isVoiceDurationMs = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= VOICE_DURATION_MIN_MS && v <= VOICE_DURATION_MAX_MS;
export const isMediaSizeOk = (bytes: unknown): bytes is number =>
  typeof bytes === 'number' && Number.isInteger(bytes) && bytes > 0 && bytes <= FAMILY_MEDIA_MAX_BYTES;

export function clampVoiceReplyDays(days?: number): number {
  if (typeof days !== 'number' || !Number.isFinite(days)) {
    return VOICE_REPLIES_DEFAULT_DAYS;
  }
  return Math.min(VOICE_REPLIES_MAX_DAYS, Math.max(VOICE_REPLIES_MIN_DAYS, Math.trunc(days)));
}

export type FamilyLetter = {
  id: string;
  messageKey: CheerKey;
  photoPath: string | null;
  voicePath: string | null;
  voiceDurationMs: number | null;
  sentAt: string;
  readAt: string | null;
};

export type ParentLatestLetter = {
  unreadCount: number;
  letter: FamilyLetter | null;
};

export type ParentVoiceReply = {
  id: string;
  parentId: string;
  parentTitle: string;
  sessionDate: string; // YYYY-MM-DD (서버 KST)
  voicePath: string;
  durationMs: number;
  sentAt: string;
};

export type SendFamilyLetterInput = {
  parentId: string;
  messageKey: CheerKey;
  photoPath?: string | null;
  voicePath?: string | null;
  voiceDurationMs?: number | null;
  requestId?: string | null;
};

export const SEND_FAMILY_LETTER_FAIL_REASONS = [
  'invalid_key',
  'invalid_target',
  'disconnected',
  'daily_limit',
  'invalid_media_path',
  'invalid_voice_duration',
  'feature_disabled',
] as const;
export type SendFamilyLetterFailReason = (typeof SEND_FAMILY_LETTER_FAIL_REASONS)[number];

export type SendFamilyLetterResult =
  | {ok: true; letterId: string}
  | {ok: false; reason: SendFamilyLetterFailReason};

export type SaveParentVoiceReplyInput = {
  voicePath: string;
  durationMs: number;
  requestId?: string | null;
};

export const SAVE_VOICE_REPLY_FAIL_REASONS = [
  'consent_required',
  'invalid_media_path',
  'invalid_voice_duration',
  'daily_limit',
  'feature_disabled',
] as const;
export type SaveParentVoiceReplyFailReason = (typeof SAVE_VOICE_REPLY_FAIL_REASONS)[number];

export type SaveParentVoiceReplyResult =
  | {ok: true; replyId: string; sessionDate: string}
  | {ok: false; reason: SaveParentVoiceReplyFailReason};

export type ValidationResult<T> =
  | {ok: true; value: T}
  | {ok: false; reason: 'invalid_input' | 'invalid_key' | 'invalid_media_path' | 'invalid_voice_duration' | 'invalid_request_id'};

const asObj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

export function validateSendFamilyLetterInput(input: unknown): ValidationResult<SendFamilyLetterInput> {
  const o = asObj(input);
  if (!o || typeof o.parentId !== 'string' || o.parentId.trim().length === 0) {
    return {ok: false, reason: 'invalid_input'};
  }
  if (typeof o.messageKey !== 'string' || !isCheerKey(o.messageKey)) {
    return {ok: false, reason: 'invalid_key'};
  }
  const photoPath = o.photoPath ?? null;
  if (photoPath !== null && !isFamilyPhotoPath(photoPath)) {
    return {ok: false, reason: 'invalid_media_path'};
  }
  const voicePath = o.voicePath ?? null;
  const voiceDurationMs = o.voiceDurationMs ?? null;
  if ((voicePath === null) !== (voiceDurationMs === null)) {
    return {ok: false, reason: 'invalid_voice_duration'};
  }
  if (voicePath !== null && !isFamilyVoicePath(voicePath)) {
    return {ok: false, reason: 'invalid_media_path'};
  }
  if (voiceDurationMs !== null && !isVoiceDurationMs(voiceDurationMs)) {
    return {ok: false, reason: 'invalid_voice_duration'};
  }
  const requestId = o.requestId ?? null;
  if (requestId !== null && !isUuid(requestId)) {
    return {ok: false, reason: 'invalid_request_id'};
  }
  return {
    ok: true,
    value: {
      parentId: o.parentId,
      messageKey: o.messageKey,
      photoPath,
      voicePath,
      voiceDurationMs,
      requestId,
    },
  };
}

export function validateSaveParentVoiceReplyInput(input: unknown): ValidationResult<SaveParentVoiceReplyInput> {
  const o = asObj(input);
  if (!o) {
    return {ok: false, reason: 'invalid_input'};
  }
  if (!isFamilyVoicePath(o.voicePath)) {
    return {ok: false, reason: 'invalid_media_path'};
  }
  if (!isVoiceDurationMs(o.durationMs)) {
    return {ok: false, reason: 'invalid_voice_duration'};
  }
  const requestId = o.requestId ?? null;
  if (requestId !== null && !isUuid(requestId)) {
    return {ok: false, reason: 'invalid_request_id'};
  }
  return {
    ok: true,
    value: {
      voicePath: o.voicePath,
      durationMs: o.durationMs,
      requestId,
    },
  };
}

export function parseSendFamilyLetterResult(v: unknown): SendFamilyLetterResult | null {
  const o = asObj(v);
  if (!o) {
    return null;
  }
  if (o.ok === true && typeof o.letter_id === 'string' && o.letter_id.length > 0) {
    return {ok: true, letterId: o.letter_id};
  }
  if (
    o.ok === false &&
    typeof o.reason === 'string' &&
    (SEND_FAMILY_LETTER_FAIL_REASONS as readonly string[]).includes(o.reason)
  ) {
    return {ok: false, reason: o.reason as SendFamilyLetterFailReason};
  }
  return null;
}

function parseFamilyLetterRow(v: unknown): FamilyLetter | null {
  const o = asObj(v);
  if (
    !o ||
    typeof o.id !== 'string' ||
    typeof o.message_key !== 'string' ||
    !isCheerKey(o.message_key) ||
    typeof o.sent_at !== 'string'
  ) {
    return null;
  }
  const photoPath = o.photo_path ?? null;
  if (photoPath !== null && !isFamilyPhotoPath(photoPath)) {
    return null;
  }
  const voicePath = o.voice_path ?? null;
  const voiceDurationMs = o.voice_duration_ms ?? null;
  if ((voicePath === null) !== (voiceDurationMs === null)) {
    return null;
  }
  if (voicePath !== null && !isFamilyVoicePath(voicePath)) {
    return null;
  }
  if (voiceDurationMs !== null && !isVoiceDurationMs(voiceDurationMs)) {
    return null;
  }
  const readAt = o.read_at ?? null;
  if (readAt !== null && typeof readAt !== 'string') {
    return null;
  }
  return {
    id: o.id,
    messageKey: o.message_key,
    photoPath,
    voicePath,
    voiceDurationMs,
    sentAt: o.sent_at,
    readAt,
  };
}

export function parseParentLatestLetter(v: unknown): ParentLatestLetter | null {
  const o = asObj(v);
  if (!o || typeof o.unread_count !== 'number' || !Number.isInteger(o.unread_count) || o.unread_count < 0) {
    return null;
  }
  if (o.letter === null || o.letter === undefined) {
    return {unreadCount: o.unread_count, letter: null};
  }
  const letter = parseFamilyLetterRow(o.letter);
  if (!letter) {
    return null;
  }
  return {unreadCount: o.unread_count, letter};
}

export function parseMarkFamilyLettersRead(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null;
}

export function parseSaveParentVoiceReplyResult(v: unknown): SaveParentVoiceReplyResult | null {
  const o = asObj(v);
  if (!o) {
    return null;
  }
  if (
    o.ok === true &&
    typeof o.reply_id === 'string' &&
    o.reply_id.length > 0 &&
    typeof o.session_date === 'string' &&
    KST_DATE_RE.test(o.session_date)
  ) {
    return {ok: true, replyId: o.reply_id, sessionDate: o.session_date};
  }
  if (
    o.ok === false &&
    typeof o.reason === 'string' &&
    (SAVE_VOICE_REPLY_FAIL_REASONS as readonly string[]).includes(o.reason)
  ) {
    return {ok: false, reason: o.reason as SaveParentVoiceReplyFailReason};
  }
  return null;
}

export function parseChildVoiceReplies(v: unknown): ParentVoiceReply[] | null {
  const o = asObj(v);
  if (!o || !Array.isArray(o.replies)) {
    return null;
  }
  const out: ParentVoiceReply[] = [];
  for (const raw of o.replies) {
    const r = asObj(raw);
    if (
      !r ||
      typeof r.id !== 'string' ||
      typeof r.parent_id !== 'string' ||
      typeof r.parent_title !== 'string' ||
      typeof r.session_date !== 'string' ||
      !KST_DATE_RE.test(r.session_date) ||
      !isFamilyVoicePath(r.voice_path) ||
      !isVoiceDurationMs(r.duration_ms) ||
      typeof r.sent_at !== 'string'
    ) {
      return null;
    }
    out.push({
      id: r.id,
      parentId: r.parent_id,
      parentTitle: r.parent_title,
      sessionDate: r.session_date,
      voicePath: r.voice_path,
      durationMs: r.duration_ms,
      sentAt: r.sent_at,
    });
  }
  return out;
}
