// B안 Phase B3-1 M-3 회귀 테스트: 계정 삭제(DeleteAccountScreen)·자녀 로그아웃(ChildSettings) 시
// clearAccountKeys 직전에 clearMediaOutbox(tag)가 호출되어 대기 중 로컬 임시 미디어 파일이 즉시 파기된다.
import {fireEvent, screen, waitFor, within} from '@testing-library/react-native';
import {FAMILY_PHOTO_MIME, FAMILY_VOICE_MIME} from '../src/api/contract/familyLetters';
import {createFakeApi} from '../src/features/fakeApi';
import {memoryStore} from '../src/lib/kvStore';
import {createMediaOutbox, setMediaOutboxForTest} from '../src/lib/mediaOutbox';
import {renderChildScreen} from '../testUtils/childScreen';
import {confirmDeleteAll, press} from '../testUtils/flow';
import {renderLinkedSettings} from '../testUtils/parentScreen';

const REQ1 = '55555555-5555-4555-a555-555555555551';
const REQ2 = '55555555-5555-4555-a555-555555555552';

afterEach(() => {
  setMediaOutboxForTest(null);
});

test('어르신 계정 삭제(DeleteAccountScreen) 시 대기 중 로컬 음성 임시 파일과 아웃박스를 즉시 파기한다', async () => {
  const cleaned: string[] = [];
  const store = memoryStore();
  const outbox = createMediaOutbox(store, {
    onCleanupFile: uri => {
      cleaned.push(uri);
    },
  });
  setMediaOutboxForTest(outbox);

  await outbox.enqueue('acc-parent-del', {
    requestId: REQ1,
    kind: 'parent_voice',
    localUri: 'file:///cache/parent-pending.m4a',
    mimeType: FAMILY_VOICE_MIME,
    sizeBytes: 15_000,
    durationMs: 4000,
  });

  const api = createFakeApi({consented: true, accountTag: 'acc-parent-del'});
  await renderLinkedSettings(api);
  await press('모두 지우기');
  await waitFor(() => screen.getByText('모두 지울까요?'));
  await confirmDeleteAll();
  await waitFor(() => screen.getByText('모두 지웠어요'));

  await waitFor(() => expect(cleaned).toEqual(['file:///cache/parent-pending.m4a']));
  expect(await outbox.list('acc-parent-del')).toEqual([]);
});

test('자녀 로그아웃(ChildSettings) 시 다중 첨부 임시 파일을 파기하고 파일 정리 예외가 나도 로그아웃을 막지 않는다', async () => {
  const cleaned: string[] = [];
  const store = memoryStore();
  const outbox = createMediaOutbox(store, {
    onCleanupFile: uri => {
      cleaned.push(uri);
      throw new Error('unlink_failed');
    },
  });
  setMediaOutboxForTest(outbox);

  await outbox.enqueue('acc-child-out', {
    requestId: REQ2,
    kind: 'child_letter',
    localUri: 'file:///cache/child-photo.jpg',
    mimeType: FAMILY_PHOTO_MIME,
    sizeBytes: 80_000,
    secondaryLocalUri: 'file:///cache/child-voice.m4a',
    secondaryMimeType: FAMILY_VOICE_MIME,
    secondarySizeBytes: 25_000,
    durationMs: 3500,
    captionKey: 'love_you',
    targetParentId: 'parent-1',
  });

  const api = createFakeApi({consented: true, parentTitle: '엄마', accountTag: 'acc-child-out'});
  const signOut = jest.spyOn(api, 'signOut');
  await renderChildScreen({api, route: 'Settings'});
  await waitFor(() => screen.getByText('로그아웃'));
  fireEvent.press(screen.getByText('로그아웃'));
  await waitFor(() => screen.getByTestId('dialog'));
  fireEvent.press(within(screen.getByTestId('dialog')).getByText('로그아웃'));

  await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(cleaned).toEqual(['file:///cache/child-photo.jpg', 'file:///cache/child-voice.m4a']));
  expect(await outbox.list('acc-child-out')).toEqual([]);
});
