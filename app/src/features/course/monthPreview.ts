// 기획 v2.1 Q13: 그달(KST) 첫 P7 마침 화면 아래 '가족에게 이렇게 보여요' 한 줄을 띄울지 정한다(푸시 아님).
// - 답을 보여 주는 중(연결 + 동의)일 때만. 보여 주지 않는 중이면 띄우지 않고 그달 기록도 남기지 않는다.
// - 계정별 기기 기억값(accountKey 관례, lib/accountStore) — 같은 기기에서 계정이 바뀌어도 섞이지 않고, 로그아웃·삭제 때 지운다.
// - 계정 가명값이 없거나 저장소 읽기가 실패하면 띄우지 않는다(같은 달에 거듭 뜨는 쪽보다 안 뜨는 쪽이 안전).
// 새 이벤트는 보내지 않는다(측정은 기존 consent_revoked 로 본다, 성장 리뷰 Q13).
import {prefs as defaultPrefs, type Prefs} from '../../lib/prefs';
import {kstYmd} from './stamps';

/** KST 달(YYYY-MM) */
export const kstYm = (now: Date = new Date()): string => kstYmd(now).slice(0, 7);

/** 그달 첫 번째면 true 를 돌려주고 그달을 기록한다(같은 달 두 번째부터 false) */
export async function claimMonthPreview({shared, tag, now = new Date(), prefs = defaultPrefs()}: {shared: boolean; tag: string | null; now?: Date; prefs?: Prefs}): Promise<boolean> {
  if (!shared || !tag) {
    return false;
  }
  const ym = kstYm(now);
  try {
    if ((await prefs.monthPreviewShown(tag)) === ym) {
      return false;
    }
  } catch {
    return false;
  }
  await prefs.markMonthPreviewShown(tag, ym);
  return true;
}
