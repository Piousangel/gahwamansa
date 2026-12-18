// N61(12-18): P16 '연결된 가족' — 옛 Screen 흐림이 첫 화면 끝 '그만두기' 행을 가르던 것(D-63, 360×780 200% "있어요" 잘림).
// 접힘 단위 = 요약 줄(+ 알림 띠) · 가족 행 하나씩 · 더하기 안내 · 그만두기. 에뮬레이터 실측 docs/team/qa/evidence/2026-12-18-n61-family.
import {StyleSheet} from 'react-native';
import {act, fireEvent, screen} from '@testing-library/react-native';
import {createFakeApi} from '../src/features/fakeApi';
import {renderParentScreen} from '../testUtils/parentScreen';
import {MORE_BAND_H} from '../src/ui/ds/MoreBand';

const ids = (re: RegExp) => screen.UNSAFE_root.findAll(n => typeof n.type === 'string' && re.test(n.props?.testID ?? '')).map(n => n.props.testID as string);
const mt = (id: string) => ((StyleSheet.flatten(screen.getByTestId(id).props.style) ?? {}).marginTop as number | undefined) ?? 0;
const lay = (id: string, h: number) => fireEvent(screen.getByTestId(id), 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 312, height: h}}});
async function layFold(area: number, hs: Record<string, number>) {
  await act(async () => {
    lay('screen-body-area', area);
    lay('family-fold', 0);
    ids(/^family-unit-/).forEach(id => lay(id, hs[id] ?? 100));
  });
}

async function open(dates: string[]) {
  await renderParentScreen({route: 'Family', api: createFakeApi({linked: true, consented: true, familyDates: dates}), ready: 'family-fold'});
}

test('접힘 단위 = 요약 · 가족 행 하나씩 · 더하기 안내 · 그만두기(행 testID family-row 는 그대로)', async () => {
  await open(['2026-12-18', '2026-12-10']);
  expect(ids(/^family-unit-/)).toEqual(['family-unit-summary', 'family-unit-row-1', 'family-unit-row-2', 'family-unit-hint', 'family-unit-stop']);
  expect(screen.getAllByTestId('family-row')).toHaveLength(2);
});

test('첫 화면 끝에 걸친 그만두기 행은 통째로 민다(예전엔 흐림이 "있어요"를 갈랐다)', async () => {
  await open(['2026-12-18']);
  // 요약 120 · 행 150 · 안내 170(누적 440) · 그만두기 200(440~640)이 접힘 560 − 24 = 536 에 걸림
  await layFold(560, {'family-unit-summary': 120, 'family-unit-row-1': 150, 'family-unit-hint': 170, 'family-unit-stop': 200});
  expect(mt('family-unit-stop')).toBe(560 - MORE_BAND_H - 440 + 1);
  expect(mt('family-unit-hint')).toBe(0);
});

test('첫 가족 행은 밀지 않는다(밀면 첫 화면에 요약 줄만 남는다)', async () => {
  await open(['2026-12-18']);
  await layFold(200, {'family-unit-summary': 120, 'family-unit-row-1': 150});
  expect(mt('family-unit-row-1')).toBe(0);
});

test('흐림 대신 공용 \'더 있음\' 띠(R-19)', async () => {
  await open(['2026-12-18']);
  const body = screen.getByTestId('screen-body');
  await act(async () => {
    fireEvent(body, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 312, height: 400}}});
    fireEvent(body, 'contentSizeChange', 312, 1200);
  });
  expect(screen.getByTestId('screen-more-band', {includeHiddenElements: true})).toBeTruthy();
  expect(screen.queryByTestId('screen-more', {includeHiddenElements: true})).toBeNull();
});
