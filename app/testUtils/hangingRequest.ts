// 끝나지 않는 요청(응답이 오지 않는 서버) 대역 — 테스트가 끝나면 거절해 앱이 건 시간 제한 타이머를 정리한다(대기열 74, #308 QA M1).
//
// 왜: 지우기 화면은 요청에 안전망 withTimeout(DELETE_TIMEOUT_MS 50초, lib/timeout)을 건다. 요청이 끝나지 않으면
// 그 타이머는 테스트가 끝난 뒤에도 진짜 시계로 남아, jest 가 결과를 낸 뒤 최대 50초 더 떠 있었다
// (deleteAccount 단독 벽시계 56초 → 16초, deleteBusyNav 56초 → 수정 후 PR 본문). --detectOpenHandles 는 이 타이머를 보고하지 않았다.
// 거절하면 withTimeout 의 finally 가 clearTimeout 한다. 화면은 이미 내려갔으므로(RNTL cleanup) 거절은 보이지 않는다.
//
// 쓰는 법: 파일 맨 위에서 const hanging = setupHangingRequests(); → jest.spyOn(api, 'deleteMyAccount').mockImplementation(hanging)
import {OfflineError} from '../src/features/types';

export function setupHangingRequests(): () => Promise<never> {
  const pending: ((e: Error) => void)[] = [];
  afterEach(() => {
    pending.splice(0).forEach(reject => reject(new OfflineError('test_end')));
  });
  return () =>
    new Promise<never>((_, reject) => {
      pending.push(reject);
    });
}
