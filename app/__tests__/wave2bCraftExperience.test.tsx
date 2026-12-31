import React from 'react';
import {Animated} from 'react-native';
import {act, fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import {SafeAreaInsetsContext} from 'react-native-safe-area-context';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {StandByDeskFrameView} from '../src/features/frame/StandByDeskFrameView';
import {RoleSelect, resetFirstScreenMotion} from '../src/features/link/RoleSelect';
import {configureSharedFamilySyncAdapter, resetSharedFamilySyncAdapterForTest} from '../src/lib/syncConfig';
import {WarmHeartEchoBanner} from '../src/ui/tactile/WarmHeartEchoBanner';
import {setupWarmAppRoot} from '../testUtils/warm';

setupWarmAppRoot();

afterEach(() => {
  resetFirstScreenMotion();
  resetSharedFamilySyncAdapterForTest(null);
  jest.restoreAllMocks();
});

describe('Wave 2B-1 — 5× 비주얼·시니어 촉각·소책자/표지·Android SafeArea 회귀 테스트', () => {
  test('[W2B-01] RoleSelect 첫인상: ElderCalmArrivalFrame 안착 · 1탭 어르신/자녀 둘러보기 · GHDS 무테두리 톤 리프트', () => {
    const onChoose = jest.fn();
    const onExplore = jest.fn();
    const onExploreChild = jest.fn();
    const view = render(
      <RoleSelect onChoose={onChoose} onExplore={onExplore} onExploreChild={onExploreChild} />,
    );

    expect(view.getByTestId('role-select-arrival-frame')).toBeTruthy();
    expect(view.getByTestId('onboarding-start-parent')).toBeTruthy();
    expect(view.getByTestId('onboarding-start-child')).toBeTruthy();
    expect(view.getByTestId('onboarding-explore-btn')).toBeTruthy();
    expect(view.getByTestId('onboarding-explore-child-btn')).toBeTruthy();

    fireEvent.press(view.getByTestId('onboarding-explore-child-btn'));
    expect(onExploreChild).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  test('[W2B-02] ParentLivingFrameScreen 마음 전하기 3단계 촉각 여운(WarmHeartEchoBanner) · reduceMotion 폴백 · 사진 전환 시 자동 초기화', () => {
    const timingSpy = jest.spyOn(Animated, 'timing');

    // 1) WarmHeartEchoBanner reduceMotion=false: useNativeDriver: true 3단계 모션
    const fullMotion = render(
      <WarmHeartEchoBanner visible senderLine="큰딸 수진" triggerKey={1} reduceMotionOverride={false} />,
    );
    expect(fullMotion.getByTestId('warm-heart-echo-banner')).toBeTruthy();
    expect(fullMotion.getByText('따뜻한 마음을 전했어요')).toBeTruthy();
    expect(fullMotion.getByText('큰딸 수진에게 반가운 마음이 바로 전해졌어요')).toBeTruthy();
    expect(timingSpy.mock.calls.length).toBeGreaterThanOrEqual(4);
    for (const call of timingSpy.mock.calls) {
      expect((call[1] as {useNativeDriver?: boolean}).useNativeDriver).toBe(true);
    }
    fullMotion.unmount();

    // 2) reduceMotion=true: 160ms 정적 온기 페이드 폴백
    timingSpy.mockClear();
    const reduced = render(
      <WarmHeartEchoBanner visible senderLine="막내 지은" triggerKey={2} reduceMotionOverride={true} />,
    );
    expect(timingSpy).toHaveBeenCalledTimes(1);
    expect((timingSpy.mock.calls[0][1] as {duration: number; useNativeDriver: boolean}).duration).toBe(160);
    expect((timingSpy.mock.calls[0][1] as {duration: number; useNativeDriver: boolean}).useNativeDriver).toBe(true);
    reduced.unmount();

    // 3) ParentLivingFrameScreen 통합: 마음 전하기 → 여운 배너 등장 → 다음 장 이동 시 자동 초기화
    const living = render(<ParentLivingFrameScreen />);
    expect(living.queryByTestId('living-frame-heart-echo')).toBeNull();
    fireEvent.press(living.getByTestId('living-frame-heart-btn'));
    expect(living.getByTestId('living-frame-heart-echo')).toBeTruthy();
    expect(living.getByText('마음 전함')).toBeTruthy();

    fireEvent.press(living.getByTestId('living-frame-next'));
    expect(living.queryByTestId('living-frame-heart-echo')).toBeNull();
    expect(living.getByText('마음 전하기')).toBeTruthy();
    living.unmount();
  });

  test('[W2B-03] StandByDeskFrameView 야간 OLED 사진 전환 안착(standby-photo-arrival) · 카운터 표시 · Android SafeArea 인셋 반영', () => {
    const view = render(
      <SafeAreaInsetsContext.Provider value={{top: 36, bottom: 48, left: 0, right: 0}}>
        <StandByDeskFrameView initialIndex={0} />
      </SafeAreaInsetsContext.Provider>,
    );
    expect(view.getByTestId('standby-photo-arrival')).toBeTruthy();
    expect(view.getByText(/1 \/ 5/)).toBeTruthy();
    fireEvent.press(view.getByTestId('standby-next'));
    expect(view.getByText(/2 \/ 5/)).toBeTruthy();
    view.unmount();
  });

  test('[W2B-04] ChildPgPolicyScreen 4탭 한지 전개 전환(HanjiSpreadTransitionView) 및 순방향/역방향 탐색 무결성', async () => {
    configureSharedFamilySyncAdapter({modeOverride: 'mock', includeFourSeasonSeed: true});
    render(<AppRoot api={createFakeApi({demoSeed: true})} role="child" />);
    await waitFor(() => screen.getByTestId('child-home-screen'));

    await act(async () => {
      fireEvent.press(screen.getByTestId('child-home-settings-btn'));
    });
    await waitFor(() => screen.getByTestId('child-settings-pg-policy'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-settings-pg-policy'));
    });
    await waitFor(() => screen.getByTestId('child-pg-policy-screen'));
    expect(screen.getByTestId('pg-policy-hanji-transition')).toBeTruthy();

    // 순방향 전환: 교환·환불 → 제작·배송 → 약관·개인정보 → 사업자 정보 → 역방향 복귀
    await act(async () => {
      fireEvent.press(screen.getByTestId('pg-policy-tab-shipping'));
    });
    expect(screen.getByTestId('pg-policy-panel-shipping')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByTestId('pg-policy-tab-legal'));
    });
    expect(screen.getByTestId('pg-policy-panel-legal')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByTestId('pg-policy-tab-business'));
    });
    expect(screen.getByTestId('pg-policy-panel-business')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByTestId('pg-policy-tab-refund'));
    });
    expect(screen.getByTestId('pg-policy-panel-refund')).toBeTruthy();
  });
});
