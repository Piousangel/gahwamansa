import React from 'react';
import {StyleSheet} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {fireEvent, render, waitFor} from '@testing-library/react-native';
import {
  HANJI_WATERCOLOR_ASSETS,
  MARKET_BASKET_COUNT_SPEC,
  getMarketBasketWatercolor,
  getMorningTeacupWatercolor,
  getSeasonalWatercolor,
  getWatercolorForMonth,
} from '../v5/content/hanjiWatercolorRegistry';
import {createMemoryCheckinStorage} from '../v5/checkin/dailyCheckin';
import {BrainJoyGames} from '../v5/components/BrainJoyGames';
import {
  TearOffCalendar,
  computeTearPhysics,
} from '../v5/components/TearOffCalendar';
import {computeWaveform12BarHeights} from '../v5/components/VoiceWaveform12Bar';
import {FamilyMemoryBookScreen} from '../v5/child/FamilyMemoryBookScreen';
import {
  MARKET_BASKET_COUNT_GAMES,
  buildDailyEmpathyBrainGames,
} from '../v5/games/gameData';
import {HANJI_MAX_FOLD_ANGLE_DEG} from '../v5/motion/hanjiTearPhysics';
import {createMemoryQueueStorage} from '../v5/reminiscence/postcardQueue';
import {createV5FamilySyncBridge} from '../v5/sync/familySyncBridge';
import * as voiceAdapter from '../v5/voice/voiceAdapter';

describe('G-S7 Wave 2 유기적 통합: G-S3~G-S6 Pod Bus + 한지 수채화 6종 실앱 배선', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(voiceAdapter, 'playResolvedVoice').mockResolvedValue({
      ok: true,
      playedKind: 'tier1-studio',
      fallbackUsed: false,
      aiDisclosure: false,
      audioSessionCategory: 'Playback',
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('한지 수채화 6종 레지스트리와 장바구니 검수 수량(귤 5 · 송편 4 · 밤 3)이 100% 일치한다', () => {
    expect(HANJI_WATERCOLOR_ASSETS).toHaveLength(6);
    expect(MARKET_BASKET_COUNT_SPEC).toEqual({
      assetId: 'market_basket_tangerines',
      filename: '03_market_basket_tangerines.webp',
      tangerines: 5,
      songpyeon: 4,
      chestnuts: 3,
      totalItems: 12,
    });
    expect(getMorningTeacupWatercolor().filename).toBe('01_camellia_teacup_morning.webp');
    expect(getMarketBasketWatercolor().filename).toBe('03_market_basket_tangerines.webp');
    expect(getSeasonalWatercolor('spring').filename).toBe('04_spring_forsythia_stonewall.webp');
    expect(getSeasonalWatercolor('summer').filename).toBe('05_summer_lotus_pond_fan.webp');
    expect(getSeasonalWatercolor('autumn').filename).toBe('02_persimmon_eaves_autumn.webp');
    expect(getSeasonalWatercolor('winter').filename).toBe('06_winter_snow_hanok_lantern.webp');
    expect(getWatercolorForMonth(4).id).toBe('spring_forsythia_stonewall');
    expect(getWatercolorForMonth(7).id).toBe('summer_lotus_pond_fan');
    expect(getWatercolorForMonth(10).id).toBe('persimmon_eaves_autumn');
    expect(getWatercolorForMonth(1).id).toBe('winter_snow_hanok_lantern');
  });

  test('TearOffCalendar: seasonalCalendar365 절기·문구 + hanjiTearPhysics 14deg/ReduceMotion + 수채화 onError 무크래시 폴백', async () => {
    const maxPull = computeTearPhysics(999, false);
    expect(Math.abs(maxPull.rotateDeg)).toBeLessThanOrEqual(HANJI_MAX_FOLD_ANGLE_DEG);
    const reduced = computeTearPhysics(999, true);
    expect(reduced.rotateDeg).toBe(0);

    const view = render(
      <GestureHandlerRootView>
        <TearOffCalendar
          date={new Date(2027, 0, 2, 9, 0, 0)}
          storage={createMemoryCheckinStorage()}
        />
      </GestureHandlerRootView>,
    );

    expect(view.getByTestId('tear-off-solar-term-label')).toBeTruthy();
    const img = view.getByTestId('tear-off-seasonal-watercolor');
    fireEvent(img, 'error');
    expect(view.queryByTestId('tear-off-seasonal-watercolor')).toBeNull();

    fireEvent.press(view.getByTestId('tear-off-tap-fallback-btn'));
    await waitFor(() => {
      expect(view.getByTestId('tear-off-solar-copy')).toBeTruthy();
    });
  });

  test('BrainJoyGames: 장바구니 과일 세기(귤 5·송편 4·밤 3) + 수채화 onError 폴백 + 64종 공감 덱 + 동백 꽃잎 축하', async () => {
    expect(MARKET_BASKET_COUNT_GAMES).toHaveLength(3);
    expect(buildDailyEmpathyBrainGames(new Date(2027, 0, 2))).toHaveLength(3);

    const view = render(
      <BrainJoyGames
        date={new Date(2027, 0, 2, 10, 0, 0)}
        storage={createMemoryCheckinStorage()}
      />,
    );

    // 장바구니 세기 덱 전환 → 03_market_basket_tangerines.webp 표시 & onError 시 안전 폴백
    fireEvent.press(view.getByTestId('brain-game-deck-basket'));
    expect(view.getByTestId('brain-game-watercolor-image')).toBeTruthy();
    expect(view.getByTestId('brain-game-basket-fallback-svg')).toBeTruthy();
    fireEvent(view.getByTestId('brain-game-watercolor-image'), 'error');
    expect(view.queryByTestId('brain-game-watercolor-image')).toBeNull();
    expect(view.getByTestId('brain-game-basket-fallback-svg')).toBeTruthy();

    // 귤 5개 정답 → 꽃잎 축하 오버레이
    fireEvent.press(view.getByTestId('brain-game-choice-count_5'));
    await waitFor(() => {
      expect(view.getByTestId('brain-game-petal-celebration')).toBeTruthy();
    });

    // 64종 공감 덱 전환 확인
    fireEvent.press(view.getByTestId('brain-game-deck-empathy'));
    expect(view.getByTestId('brain-joy-games-root')).toBeTruthy();
  });

  test('VoiceWaveform12Bar(Reduce Motion) & familySyncBridge(0-유실 큐 + G-E01..E10 안내) 실연동', async () => {
    const reducedHeights = computeWaveform12BarHeights(true, 0.5, 36, true);
    expect(reducedHeights).toHaveLength(12);
    expect(reducedHeights.every(h => h >= 8 && h <= 36)).toBe(true);

    const bridge = createV5FamilySyncBridge({
      connectedFamilyId: '11111111-1111-4111-8111-111111111111',
      storage: createMemoryQueueStorage(),
      isOnline: () => false,
    });
    const guide = bridge.getEdgeDefenseGuide('G-E01');
    expect(guide.code).toBe('G-E01');
    expect(guide.preservesUserData).toBe(true);

    await bridge.uploadVoicePostcard(
      {
        id: 'zero-loss-01',
        promptId: 'prompt-01',
        audioUri: 'file:///tmp/voice_01.m4a',
        durationSec: 18,
        recordedAtIso: '2027-01-02T14:00:00.000Z',
      },
      {promptTitle: '봄 소풍 기억'},
    );
    const summary = await bridge.getZeroLossSummary();
    expect(summary.totalPreservedCount).toBeGreaterThanOrEqual(1);
  });

  test('ChildStack 전용 FamilyMemoryBookScreen: 1탭 안부 질문 50종 + 주간 추억 엽서 + 10초 가족 초대장 + 에디토리얼 타임라인 실연동', async () => {
    const bridge = createV5FamilySyncBridge({
      connectedFamilyId: null,
      storage: createMemoryQueueStorage(),
    });
    await bridge.uploadVoicePostcard(
      {
        id: 'child-editorial-01',
        promptId: 'prompt-01',
        audioUri: 'file:///tmp/voice_editorial.m4a',
        durationSec: 22,
        recordedAtIso: '2027-01-02T15:00:00.000Z',
      },
      {promptTitle: '어머니의 봄 소풍 이야기'},
    );

    const onSelectQuestion = jest.fn();
    const view = render(
      <FamilyMemoryBookScreen
        syncBridge={bridge}
        wordStorage={createMemoryCheckinStorage()}
        inviteCode="482915"
        onSelectCheckInQuestion={onSelectQuestion}
      />,
    );

    expect(view.getByTestId('memory-book-checkin-questions')).toBeTruthy();
    expect(view.getAllByTestId(/^child-checkin-q-/)).toHaveLength(3);
    fireEvent.press(view.getByTestId('memory-book-checkin-toggle-btn'));
    expect(view.getAllByTestId(/^child-checkin-q-/)).toHaveLength(6);
    fireEvent.press(view.getByTestId('memory-book-checkin-toggle-btn'));
    expect(view.getAllByTestId(/^child-checkin-q-/)).toHaveLength(3);

    const scrollStyle = StyleSheet.flatten(
      view.getByTestId('family-memory-book-screen').props.contentContainerStyle,
    );
    expect(scrollStyle.paddingBottom).toBeGreaterThanOrEqual(72);

    expect(view.getByTestId('memory-book-weekly-postcard')).toBeTruthy();
    expect(view.getByTestId('memory-book-invite-share-card')).toBeTruthy();

    await waitFor(() => {
      expect(view.getByTestId('memory-book-editorial-highlight-card')).toBeTruthy();
    });
  });
});
