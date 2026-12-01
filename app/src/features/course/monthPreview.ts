// 기획 v2.1 Q13: 그달(KST) 첫 P7 마침 화면 아래 '가족에게 이렇게 보여요' 한 줄을 띄울지 정한다(푸시 아님).
// - 답을 보여 주는 중(연결 + 동의)일 때만. 보여 주지 않는 중이면 띄우지 않고 그달 기록도 남기지 않는다.
// - 계정별 기기 기억값(accountKey 관례, lib/accountStore) — 같은 기기에서 계정이 바뀌어도 섞이지 않고, 로그아웃·삭제 때 지운다.
// - 계정 가명값이 없거나 저장소 읽기·쓰기가 실패하면 띄우지 않는다(같은 달에 거듭 뜨는 쪽보다 안 뜨는 쪽이 안전).
// - 두 단계: P7 에 들어올 때 monthPreviewDue(읽기만) → 줄을 실제로 그릴 때(연출이 끝난 뒤) markMonthPreview(기록, 성공해야 그림).
//   연출 중에 [알겠어요]로 나가면 그달 기록이 남지 않아 다음 P7 에 뜬다(리뷰: 보이지도 않고 그달 몫이 쓰이지 않게).
// 새 이벤트는 보내지 않는다(측정은 기존 consent_revoked 로 본다, 성장 리뷰 Q13).
import {prefs as defaultPrefs, type Prefs} from '../../lib/prefs';
import {kstYmd} from './stamps';
import type {Api} from '../types';

/** KST 달(YYYY-MM) */
export const kstYm = (now: Date = new Date()): string => kstYmd(now).slice(0, 7);

type Args = {shared: boolean; tag: string | null; now?: Date; prefs?: Prefs};

/** 이 계정이 이 달(KST)에 아직 줄을 보지 않았으면 그 달(YYYY-MM), 아니면 null. 기록하지 않는다 */
export async function monthPreviewDue({shared, tag, now = new Date(), prefs = defaultPrefs()}: Args): Promise<string | null> {
  if (!shared || !tag) {
    return null;
  }
  const ym = kstYm(now);
  try {
    return (await prefs.monthPreviewShown(tag)) === ym ? null : ym;
  } catch {
    return null;
  }
}

/** P7 진입용: 이 기기 계정 가명값(accountTag)을 받아 판정한다. 가명값은 기기 안 키에만 쓴다(서버·이벤트로 보내지 않음, accountTagGuard) */
export async function monthPreviewDueFor(api: Pick<Api, 'accountTag'>, shared: boolean): Promise<{tag: string; ym: string} | null> {
  if (!shared) {
    return null;
  }
  const tag = await api.accountTag().catch(() => null);
  const ym = await monthPreviewDue({shared, tag});
  return tag && ym ? {tag, ym} : null;
}

/** 줄을 그리기 직전 그 달을 기록한다. 기록이 실패하면 false(= 그리지 않음 — 매 P7 마다 뜨지 않게) */
export function markMonthPreview(tag: string, ym: string, prefs: Prefs = defaultPrefs()): Promise<boolean> {
  return prefs.markMonthPreviewShown(tag, ym);
}

/** 판정 + 기록을 한 번에(시험·한 번에 정해도 되는 곳용): 그달 첫 번째면 true */
export async function claimMonthPreview(args: Args): Promise<boolean> {
  const ym = await monthPreviewDue(args);
  return !!ym && !!args.tag && (await markMonthPreview(args.tag, ym, args.prefs));
}
