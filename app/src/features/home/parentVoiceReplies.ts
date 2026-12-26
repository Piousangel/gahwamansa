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

export type ChildParentVoiceRepliesBundle = {
  byParent: Record<string, ResolvedParentVoiceReply>;
  byDate: Record<string, ResolvedParentVoiceReply>;
};

/**
 * 최근 7일 어르신 음성 답장을 1회 RPC 호출로 조회해
 * 어르신별 최신(byParent) + 날짜별 최신(byDate) 맵을 중복 URL 발급 없이 함께 파생한다.
 */
export async function getChildParentVoiceRepliesBundle(
  api: Pick<Api, 'getChildVoiceReplies' | 'getFamilyMediaUrl'>,
  days = 7,
): Promise<ChildParentVoiceRepliesBundle> {
  const replies = await api.getChildVoiceReplies(days);
  const latestByParent = pickLatestVoiceRepliesByParent(replies);
  const latestByDate = pickLatestVoiceRepliesByDate(replies);
  const uniquePaths = new Set<string>();
  for (const r of Object.values(latestByParent)) {
    uniquePaths.add(r.voicePath);
  }
  for (const r of Object.values(latestByDate)) {
    uniquePaths.add(r.voicePath);
  }
  if (uniquePaths.size === 0) {
    return {byParent: {}, byDate: {}};
  }
  const urlMap = new Map<string, string>();
  await Promise.all(
    [...uniquePaths].map(async voicePath => {
      const url = await api.getFamilyMediaUrl(voicePath).catch(() => null);
      if (url) {
        urlMap.set(voicePath, url);
      }
    }),
  );
  const byParent: Record<string, ResolvedParentVoiceReply> = {};
  for (const [parentId, reply] of Object.entries(latestByParent)) {
    const url = urlMap.get(reply.voicePath);
    if (url) {
      byParent[parentId] = {reply, url};
    }
  }
  const byDate: Record<string, ResolvedParentVoiceReply> = {};
  for (const [sessionDate, reply] of Object.entries(latestByDate)) {
    const url = urlMap.get(reply.voicePath);
    if (url) {
      byDate[sessionDate] = {reply, url};
    }
  }
  return {byParent, byDate};
}

/**
 * 최근 7일 어르신 음성 답장 중 각 어르신의 최신 1건과 Signed URL을 조회한다.
 */
export async function getLatestParentVoiceReply(
  api: Pick<Api, 'getChildVoiceReplies' | 'getFamilyMediaUrl'>,
  days = 7,
): Promise<Record<string, ResolvedParentVoiceReply>> {
  const {byParent} = await getChildParentVoiceRepliesBundle(api, days);
  return byParent;
}

/**
 * 최근 7일 어르신 음성 답장을 날짜별(YYYY-MM-DD)로 묶어 Signed URL 과 함께 반환한다.
 * - WeekFamilyStrip 7일 타임라인의 실데이터 도트·길이·1탭 재생에 사용한다.
 */
export async function getWeekParentVoiceRepliesByDate(
  api: Pick<Api, 'getChildVoiceReplies' | 'getFamilyMediaUrl'>,
  days = 7,
): Promise<Record<string, ResolvedParentVoiceReply>> {
  const {byDate} = await getChildParentVoiceRepliesBundle(api, days);
  return byDate;
}
