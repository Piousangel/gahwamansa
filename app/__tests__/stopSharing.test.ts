// 공용 철회 경로(설정 P13·Q13 미리보기·P16): 서버가 철회를 인정한 뒤에만 consent_revoked(AC-05, #315 QA-3 L-1)
import {createFakeApi} from '../src/features/fakeApi';
import {stopSharing} from '../src/features/stopSharing';

const revoked = (log: jest.SpyInstance) => log.mock.calls.filter(c => c[0] === 'consent_revoked').length;

test('철회 성공 → consent_revoked 1회', async () => {
  const api = createFakeApi({consented: true});
  const log = jest.spyOn(api, 'logEvent');
  await stopSharing(api);
  expect(revoked(log)).toBe(1);
});

test('철회 실패(withdrawConsent reject) → 오류를 그대로 던지고 consent_revoked 0회', async () => {
  const api = createFakeApi({consented: true});
  jest.spyOn(api, 'withdrawConsent').mockRejectedValueOnce(new Error('boom'));
  const log = jest.spyOn(api, 'logEvent');
  await expect(stopSharing(api)).rejects.toThrow('boom');
  expect(log).not.toHaveBeenCalled();
});
