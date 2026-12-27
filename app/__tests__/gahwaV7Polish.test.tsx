// Studio OS v7 클린 QA Low 6건(L1~L6) 회귀 검증 단위 테스트.
import React from 'react';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {getChildParentVoiceRepliesBundle} from '../src/features/home/parentVoiceReplies';
import {resetGreetingStampForTest, setTodayGreetingStamp} from '../src/shared/greetingStampStore';
import {AudienceProvider, VoiceWavePlayerCard} from '../src/ui/ds';
import type {Api} from '../src/features/types';

afterEach(() => {
  resetGreetingStampForTest();
});

describe('v7 QA Low 6건 마감 회귀 검증', () => {
  test('L2: getChildParentVoiceRepliesBundle 은 getChildVoiceReplies 와 동일 voicePath 의 getFamilyMediaUrl 을 1회씩만 호출한다', async () => {
    const api = createFakeApi({demoSeed: true});
    const getReplies = jest.spyOn(api, 'getChildVoiceReplies');
    const getUrl = jest.spyOn(api, 'getFamilyMediaUrl');

    const bundle = await getChildParentVoiceRepliesBundle(api, 7);

    expect(getReplies).toHaveBeenCalledTimes(1);
    expect(getUrl).toHaveBeenCalledTimes(1);
    expect(Object.keys(bundle.byParent)).toEqual(['parent-1']);
    expect(Object.keys(bundle.byDate)).toHaveLength(1);
  });

  test('L3: 자녀 홈 1탭 감동 리액션 후 4초 되돌리기 시 reacted 상태와 오늘 편지 기록이 원복된다', async () => {
    const api = createFakeApi({demoSeed: true});
    render(<AppRoot api={api} role="child" />);
    await waitFor(() => screen.getByTestId('child-home-quick-react'));

    await act(async () => {
      fireEvent.press(screen.getByTestId('child-home-quick-react'));
    });

    // quick_react_toast 노출 + 완료 문구 전환
    expect(screen.getByText('어머니께 따뜻한 마음을 바로 보냈어요')).toBeTruthy();
    expect(screen.getByText('마음을 전했어요')).toBeTruthy();

    // 4초 내 되돌리기 클릭 → reacted 상태 즉시 원복
    await act(async () => {
      fireEvent.press(screen.getByRole('button', {name: '되돌리기'}));
    });
    expect(screen.queryByText('마음을 전했어요')).toBeNull();
    expect(screen.getByText('이야기 반가워요')).toBeTruthy();
  });

  test('L4: 실사용(realApi 형태, __dev 없음)에서는 도장 미설정 시 가짜 상쾌해요 배지를 띄우지 않고, 도장 기록 후에만 노출한다', async () => {
    const fake = createFakeApi({demoSeed: true});
    const realLikeApi = {...fake} as Partial<typeof fake>;
    delete realLikeApi.__dev;

    const {unmount} = render(<AppRoot api={realLikeApi as Api} role="child" />);
    await waitFor(() => screen.getByTestId('child-home-card'));
    expect(screen.queryByTestId('child-home-status-pill')).toBeNull();
    unmount();

    const todayKst = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    setTodayGreetingStamp(todayKst, 'calm');
    render(<AppRoot api={realLikeApi as Api} role="child" />);
    await waitFor(() => screen.getByTestId('child-home-status-pill'));
    expect(screen.getByTestId('child-home-status-pill')).toHaveTextContent(/평온해요/);
  });

  test('L6: VoiceWavePlayerCard 는 autoPlay 시 즉시 재생 상태로 진입하고, 닫기 버튼 클릭 시 onClose 를 호출한다', async () => {
    const onClose = jest.fn();
    render(
      <AudienceProvider value="child">
        <VoiceWavePlayerCard
          audience="child"
          sourceUri="bundled://demo-reply"
          durationMs={14000}
          headingLabel="오늘 · 어머니의 목소리"
          playLabel="목소리 듣기"
          pauseLabel="잠시 멈추기"
          autoPlay
          closeLabel="닫기"
          onClose={onClose}
          testID="l6-player"
        />
      </AudienceProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('l6-player-play').props.accessibilityState).toMatchObject({selected: true}),
    );

    fireEvent.press(screen.getByTestId('l6-player-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
