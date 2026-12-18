import {useEffect, useState} from 'react';
import type {LayoutChangeEvent} from 'react-native';
import {useMoreBandInset} from './moreBandInset';
import {MORE_BAND_H} from './ds/MoreBand';
import {useFoldGap} from './ds/useFoldGap';

/**
 * 이름 붙인 접힘 단위(R-15) — P15 목록·P16 한 날(N60)·연결된 가족(N61)이 같이 쓴다. keys 순서대로 잰 높이를 접힘 계산에 넘긴다.
 * 옛 ui/Screen 에 Dock 이 없으면 본문 아래 여백(space.bottom + inset)이 넘침 판정에 들어가 접힘 창 = 넘치지 않는 한계라 fitBottom 은 필요 없다(C7·FamilyPreview 와 같음).
 * Dock(bottom)이 있는 화면은 hasBottom true — 띠 아래 여백이 내비 inset 이 아니라 Dock 이 맡는다.
 * 쓰는 쪽: <Screen moreBand onBodyArea={onBodyArea}> … <View onLayout={fold.onBlock}> 단위마다 onLayout={onUnit(key)} style={fold.gapStyle(i)}
 */
export function useKeyedFold(keys: readonly string[], from: number, hasBottom: boolean) {
  const fold = useFoldGap(0, 0, from);
  const sig = keys.join('|');
  const [heights, setHeights] = useState<Record<string, number>>({});
  const onUnit = (key: string) => (e: LayoutChangeEvent) => {
    const hh = e.nativeEvent.layout.height;
    setHeights(cur => (cur[key] === hh ? cur : {...cur, [key]: hh}));
  };
  const onFoldHeights = fold.onHeights;
  useEffect(() => {
    const list = sig ? sig.split('|').map(k => heights[k]) : [];
    if (list.length && list.every(v => v !== undefined)) {
      onFoldHeights(list as number[]);
    }
    // onHeights 는 같은 값이면 상태를 바꾸지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, heights]);
  const bandInset = useMoreBandInset(hasBottom); // Screen 이 띠 아래에 두는 여백과 같은 값
  const onBodyArea = (area: number) => fold.onViewport(Math.max(0, area - MORE_BAND_H - bandInset));
  return {fold, onUnit, onBodyArea};
}
