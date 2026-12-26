// B안 Phase B3-2 + v7 7일 타임라인 연동: 자녀 홈 어르신 음성 답장 조회 헬퍼.
// - voicePhotoLetters === false 일 때는 호출하지 않으며, 실패 시 조용히 빈 맵을 반환한다.
import type {Api, ParentVoiceReply} from '../types';

export type ResolvedParentVoiceReply = {
  reply: ParentVoiceReply;
  url: string;
};

/** 어르신별 가장 최근 음성 답장 1건씩을 고른다(sentAt 내림차순). */
export function pickLatestVoiceRepliesByParent(replies: readonly ParentVoiceReply[]): Record<string, ParentVoiceReply> {
  const map: Record<string, ParentVoiceReply> = {};
  for (const r of replies) {
    const prev = map[r.parentId];
    if (!prev || Date.parse(r.sentAt) > Date.parse(prev.sentAt)) {
      map[r.parentId] = r;
    }
  }
  return map;
}

/** 날짜별(YYYY-MM-DD) 가장 최근 음성 답장 1건씩을 고른다(sentAt 내림차순). */
export function pickLatestVoiceRepliesByDate(replies: readonly ParentVoiceReply[]): Record<string, ParentVoiceReply> {
  const map: Record<string, ParentVoiceReply> = {};
  for (const r of replies) {
    const prev = map[r.sessionDate];
    if (!prev || Date.parse(r.sentAt) > Date.parse(prev.sentAt)) {
      map[r.sessionDate] = r;
    }
  }
  return map;
}

/**
 * 최근 7일 어르신 음성 답장 중 각 어르신의 최신 1건과 Signed URL을 조회한다.
 */
export async function getLatestParentVoiceReply(
  api: Pick<Api, 'getChildVoiceReplies' | 'getFamilyMediaUrl'>,
  days = 7,
): Promise<Record<string, ResolvedParentVoiceReply>> {
  const replies = await api.getChildVoiceReplies(days);
  const latestByParent = pickLatestVoiceRepliesByParent(replies);
  const entries = Object.entries(latestByParent);
  if (entries.length === 0) {
    return {};
  }
  const resolved = await Promise.all(
    entries.map(async ([parentId, reply]) => {
      const url = await api.getFamilyMediaUrl(reply.voicePath).catch(() => null);
      return url ? ([parentId, {reply, url}] as const) : null;
    }),
  );
  const out: Record<string, ResolvedParentVoiceReply> = {};
  for (const item of resolved) {
    if (item) {
      out[item[0]] = item[1];
    }
  }
  return out;
}

/**
 * 최근 7일 어르신 음성 답장을 날짜별(YYYY-MM-DD)로 묶어 Signed URL 과 함께 반환한다.
 * - WeekFamilyStrip 7일 타임라인의 실데이터 도트·길이·1탭 재생에 사용한다.
 */
export async function getWeekParentVoiceRepliesByDate(
  api: Pick<Api, 'getChildVoiceReplies' | 'getFamilyMediaUrl'>,
  days = 7,
): Promise<Record<string, ResolvedParentVoiceReply>> {
  const replies = await api.getChildVoiceReplies(days);
  const latestByDate = pickLatestVoiceRepliesByDate(replies);
  const entries = Object.entries(latestByDate);
  if (entries.length === 0) {
    return {};
  }
  const resolved = await Promise.all(
    entries.map(async ([sessionDate, reply]) => {
      const url = await api.getFamilyMediaUrl(reply.voicePath).catch(() => null);
      return url ? ([sessionDate, {reply, url}] as const) : null;
    }),
  );
  const out: Record<string, ResolvedParentVoiceReply> = {};
  for (const item of resolved) {
    if (item) {
      out[item[0]] = item[1];
    }
  }
  return out;
}
