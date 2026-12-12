import {track} from './track';
import type {Api} from './types';

/**
 * 답 나누기 멈추기(철회) 공용 경로: 서버가 철회를 인정한 뒤에만 consent_revoked(AC-05).
 * 설정 P13 · P7 그달 한 줄 미리보기(Q13) · P16 연결된 가족 '그만 보여 주기'가 같은 길을 쓴다(#309 QA-3 L2).
 * 기능 폴더 여럿(account·family)이 같이 쓰므로 track 처럼 features 바로 아래에 둔다(기능 간 import 금지, ARCHITECTURE 2절).
 */
export async function stopSharing(api: Api): Promise<void> {
  await api.withdrawConsent();
  track(api, 'consent_revoked');
}
