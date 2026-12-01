// 대기열 74·#308 QA L2: 끝나지 않는 지우기 요청이 jest 종료를 붙잡는 일(안전망 50초 타이머)이 다시 생기지 않게 하는 가벼운 장치.
// 종료 지연은 시험이 통과한 뒤에 생겨 시험 결과로는 안 보인다 → (1) 도우미가 테스트 끝에 실제로 거절하는지, (2) 지우기 요청을
// 도우미 없이 '끝나지 않는 약속'으로 흉내 내는 시험 파일이 없는지 본다.
// 고장을 일부러 넣어 확인(커밋하지 않음): deleteBusyNav 에 옛 never 도우미나 () => new Promise(() => {}) 를 되살리면 (2)가 실패, 도우미의 afterEach 를 지우면 (1)이 실패.
import {setupHangingRequests} from '../testUtils/hangingRequest';
import {OfflineError} from '../src/features/types';

declare const __dirname: string;
const fs = require('fs');
const path = require('path');

describe('setupHangingRequests', () => {
  const hanging = setupHangingRequests();
  let left: Promise<unknown> | null = null;

  it('테스트 안에서는 끝나지 않는다', async () => {
    let settled = false;
    left = hanging().catch(e => e);
    left.then(() => {
      settled = true;
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(settled).toBe(false);
  });

  it('테스트가 끝나면 OfflineError 로 거절돼 앱의 시간 제한 타이머가 정리된다', async () => {
    expect(left).not.toBeNull();
    await expect(left).resolves.toBeInstanceOf(OfflineError);
  });
});

test('deleteMyAccount 를 끝나지 않는 약속으로 흉내 낼 때는 testUtils/hangingRequest 만 쓴다', () => {
  const dir = path.join(__dirname);
  const offenders: string[] = [];
  for (const f of fs.readdirSync(dir) as string[]) {
    if (!/\.test\.tsx?$/.test(f)) {
      continue;
    }
    const src: string = fs.readFileSync(path.join(dir, f), 'utf8');
    // spyOn(api, 'deleteMyAccount') 뒤에 이어지는 mock 호출(줄바꿈 체인 포함, 괄호 두 겹까지)의 인자
    for (const m of src.matchAll(/deleteMyAccount'\)((?:\s*\.mock\w+\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))+)/g)) {
      if (/\.mockImplementation(?:Once)?\(\s*(?:never\b|\(\)\s*=>\s*new Promise(?:<[^>]*>)?\(\(\)\s*=>\s*\{\}\))/.test(m[1])) {
        offenders.push(`${f}: ${m[1].trim().slice(0, 80)}`);
      }
    }
  }
  expect(offenders).toEqual([]);
});
