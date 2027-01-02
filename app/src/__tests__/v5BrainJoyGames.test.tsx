import React from 'react';
import {StyleSheet} from 'react-native';
import {fireEvent, render, waitFor} from '@testing-library/react-native';
import {createMemoryCheckinStorage} from '../v5/checkin/dailyCheckin';
import {
  BRAIN_JOY_GAMES,
  DAILY_GAME_SOFT_CAP,
  type BrainJoyGameItem,
} from '../v5/games/gameData';
import {
  BRAIN_GAME_MARKER_DIAMETER,
  BRAIN_GAME_SOLVED_MARKER_BG,
  BrainJoyGames,
} from '../v5/components/BrainJoyGames';
import * as voiceAdapter from '../v5/voice/voiceAdapter';
import {isAacM4aUri} from '../v5/voice/aiDisclosure';

describe('v5 Task 5: 스트레스 0% 두뇌 놀이 3종 (퍼블릭 도메인 민요·속담 전용)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('모든 놀이 데이터는 퍼블릭 도메인(민요·속담)·추억 숨은물건·손주 신조어 3종이며 상업 가요·트로트가 0건이다', () => {
    expect(DAILY_GAME_SOFT_CAP).toBe(3);

    const kinds = new Set(BRAIN_JOY_GAMES.map(g => g.kind));
    expect(kinds).toEqual(
      new Set(['minyo_proverb', 'retro_hidden_object', 'grandkid_slang_quiz']),
    );

    const COMMERCIAL_TROT_RE = /남행열차|동백아가씨|무조건|소양강\s*처녀|안동역|사랑의\s*배터리|트로트/;
    for (const item of BRAIN_JOY_GAMES) {
      expect(item.copyrightStatus).toBe('public_domain');
      expect(isAacM4aUri(item.praiseAudioUri)).toBe(true);
      const serialized = JSON.stringify(item);
      expect(serialized).not.toMatch(COMMERCIAL_TROT_RE);
    }
  });

  test('오답 선택 시 빨간 X·틀렸습니다·감점 0%이며 따뜻한 유머 힌트를 보여주고, 정답 시 SVG 꽃 개화와 칭찬 보이스를 재생한다', async () => {
    const playSpy = jest.spyOn(voiceAdapter, 'playResolvedVoice').mockResolvedValue({
      ok: true,
      playedKind: 'tier1-studio',
      fallbackUsed: false,
      aiDisclosure: false,
      audioSessionCategory: 'Playback',
    });

    const storage = createMemoryCheckinStorage();
    const fixedDate = new Date(2027, 0, 2, 10, 0, 0);
    const sampleGames: readonly BrainJoyGameItem[] = BRAIN_JOY_GAMES.slice(0, 3);
    const {getByTestId, queryByText, unmount} = render(
      <BrainJoyGames games={sampleGames} storage={storage} date={fixedDate} />,
    );

    // 1) 첫 게임에서 일부러 오답 선택 → 빨간 X / 틀렸습니다 / 감점 0% + 따뜻한 힌트
    const first = sampleGames[0];
    const wrongIdx = first.choices.findIndex(c => c.id !== first.correctChoiceId);
    const wrongBtn = getByTestId(`brain-game-choice-${first.choices[wrongIdx].id}`);
    expect(StyleSheet.flatten(wrongBtn.props.style).minHeight).toBeGreaterThanOrEqual(56);

    fireEvent.press(wrongBtn);

    expect(getByTestId('brain-game-warm-hint')).toBeTruthy();
    expect(queryByText(/틀렸습니다|오답|감점|❌/)).toBeNull();

    // 2) 정답 선택 → SVG 꽃 개화 축하 + 칭찬 보이스 재생
    fireEvent.press(getByTestId(`brain-game-choice-${first.correctChoiceId}`));

    await waitFor(() => {
      expect(getByTestId('brain-game-bloom-svg')).toBeTruthy();
      expect(playSpy).toHaveBeenCalled();
    });

    // 3) 2번째 게임(추억 숨은 물건 찾기): P0-3 AAA 마커(>= 56dp, #3B4A34) + P1-1 한지풍 겨울 부엌 일러스트 확인
    fireEvent.press(getByTestId('brain-game-next-btn'));
    expect(getByTestId('brain-game-hidden-scene-svg')).toBeTruthy();
    expect(getByTestId('kitchen-agungi-group')).toBeTruthy();
    expect(getByTestId('kitchen-window-shelf-group')).toBeTruthy();
    expect(getByTestId('kitchen-soban-group')).toBeTruthy();

    const correctHotspot = getByTestId(`brain-game-hotspot-${sampleGames[1].correctChoiceId}`);
    expect(BRAIN_GAME_MARKER_DIAMETER).toBeGreaterThanOrEqual(56);
    expect(BRAIN_GAME_SOLVED_MARKER_BG).toBe('#3B4A34');
    const hotspotStyleBefore = StyleSheet.flatten(correctHotspot.props.style);
    expect(hotspotStyleBefore.minWidth).toBeGreaterThanOrEqual(56);
    expect(hotspotStyleBefore.minHeight).toBeGreaterThanOrEqual(56);

    fireEvent.press(correctHotspot);
    await waitFor(() => {
      expect(getByTestId('brain-game-next-btn')).toBeTruthy();
    });
    const hotspotStyleAfter = StyleSheet.flatten(
      getByTestId(`brain-game-hotspot-${sampleGames[1].correctChoiceId}`).props.style,
    );
    expect(hotspotStyleAfter.backgroundColor).toBe('#3B4A34');

    fireEvent.press(getByTestId('brain-game-next-btn'));
    fireEvent.press(getByTestId(`brain-game-choice-${sampleGames[2].correctChoiceId}`));
    await waitFor(() => {
      expect(getByTestId('brain-game-next-btn')).toBeTruthy();
    });

    fireEvent.press(getByTestId('brain-game-next-btn'));
    expect(getByTestId('brain-game-daily-cap-banner')).toBeTruthy();

    // M-3: 같은 날짜로 재마운트 시 일일 3게임 상한 상태가 영속 복원된다
    unmount();
    const reopened = render(
      <BrainJoyGames games={sampleGames} storage={storage} date={fixedDate} />,
    );
    await waitFor(() => {
      expect(reopened.getByTestId('brain-game-daily-cap-banner')).toBeTruthy();
    });
  });
});
