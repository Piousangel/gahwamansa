import React from 'react';
import {StyleSheet} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {fireEvent, render, waitFor} from '@testing-library/react-native';
import {
  createMemoryCheckinStorage,
  formatDateKey,
  loadDailyCheckin,
  recordDailyTearOff,
} from '../v5/checkin/dailyCheckin';
import {TearOffCalendar} from '../v5/components/TearOffCalendar';
import * as voiceAdapter from '../v5/voice/voiceAdapter';

describe('v5 Task 3: 물리 종이 일력 찢기 (TearOffCalendar) & 조용한 안부 체크인', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('recordDailyTearOff는 날짜 키 기반으로 멱등 저장하며 독촉 푸시 0% 조용한 안부 타임스탬프를 반환한다', async () => {
    const storage = createMemoryCheckinStorage();
    const fixedDate = new Date(2027, 0, 2, 8, 52, 0);
    const dateKey = formatDateKey(fixedDate);
    expect(dateKey).toBe('2027-01-02');

    const first = await recordDailyTearOff(storage, fixedDate);
    expect(first.created).toBe(true);
    expect(first.record).toMatchObject({
      dateKey: '2027-01-02',
      silentCheckin: true,
      pushNagging: false,
    });
    expect(first.record.tornAtIso).toBe(fixedDate.toISOString());

    const later = new Date(2027, 0, 2, 11, 10, 0);
    const second = await recordDailyTearOff(storage, later);
    expect(second.created).toBe(false);
    expect(second.record.tornAtIso).toBe(first.record.tornAtIso);

    const loaded = await loadDailyCheckin(storage, fixedDate);
    expect(loaded).toEqual(first.record);
  });

  test('>= 56dp 탭 폴백 버튼으로 일력을 찢으면 조용한 안부 콜백·아침 음성 인사(.m4a)가 실행되고 재로딩 시 멱등 유지된다', async () => {
    const resolveSpy = jest.spyOn(voiceAdapter, 'resolveVoicePlayback');
    const playSpy = jest.spyOn(voiceAdapter, 'playResolvedVoice').mockResolvedValue({
      ok: true,
      playedKind: 'tier1-studio',
      fallbackUsed: false,
      aiDisclosure: false,
      audioSessionCategory: 'Playback',
    });

    const storage = createMemoryCheckinStorage();
    const fixedDate = new Date(2027, 0, 2, 9, 5, 0);
    const onCheckinComplete = jest.fn();

    const firstRender = render(
      <GestureHandlerRootView>
        <TearOffCalendar
          date={fixedDate}
          storage={storage}
          onCheckinComplete={onCheckinComplete}
        />
      </GestureHandlerRootView>,
    );

    // H-2: TearOffCalendar 내부에 중첩 GestureHandlerRootView가 없어야 한다
    expect(firstRender.queryByTestId('tear-off-nested-ghrv')).toBeNull();
    // P2-2: 계절 한지 SVG 모티프 장식 확인
    expect(
      firstRender.getByTestId('calendar-seasonal-motif-svg', {includeHiddenElements: true}),
    ).toBeTruthy();

    const tearBtn = firstRender.getByTestId('tear-off-tap-fallback-btn');
    const flatStyle = StyleSheet.flatten(tearBtn.props.style);
    expect(flatStyle.minHeight).toBeGreaterThanOrEqual(56);

    fireEvent.press(tearBtn);

    await waitFor(() => {
      expect(onCheckinComplete).toHaveBeenCalledTimes(1);
      expect(onCheckinComplete).toHaveBeenCalledWith(
        expect.objectContaining({
          dateKey: '2027-01-02',
          tornAtIso: fixedDate.toISOString(),
          silentCheckin: true,
          pushNagging: false,
        }),
      );
      expect(resolveSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          bundledAssetUri: expect.stringMatching(/\.m4a$/),
        }),
      );
      expect(playSpy).toHaveBeenCalled();
      expect(firstRender.getByTestId('tear-off-done-badge')).toBeTruthy();
    });

    firstRender.unmount();

    // 재로딩 시 이미 찢김 상태가 멱등 복원되어야 한다
    const secondRender = render(
      <GestureHandlerRootView>
        <TearOffCalendar
          date={fixedDate}
          storage={storage}
          onCheckinComplete={onCheckinComplete}
        />
      </GestureHandlerRootView>,
    );

    await waitFor(() => {
      expect(secondRender.getByTestId('tear-off-done-badge')).toBeTruthy();
    });
    expect(onCheckinComplete).toHaveBeenCalledTimes(1);
  });

  test('H-2: TearOffCalendar는 중첩 GestureHandlerRootView 없이 부모 ScrollView 잠금 콜백을 지원한다', () => {
    const fs: {readFileSync(p: string, e: 'utf8'): string} = require('fs');
    const path: {resolve(...p: string[]): string} = require('path');
    const src = fs.readFileSync(
      path.resolve(__dirname, '../v5/components/TearOffCalendar.tsx'),
      'utf8',
    );
    expect(src).not.toContain('<GestureHandlerRootView');
    expect(src).toContain('activeOffsetY');
    expect(src).toContain('onScrollLockChange');
  });
});
