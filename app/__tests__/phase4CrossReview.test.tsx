// Phase 4 — 3P 교차심사 지적(H1·M1) + 총괄 (a) 회귀 고정.
// - H1: voicePhotoLetters 꺼짐(출시 빌드) — 어르신 편지 카드 첫 폴드에 번들 옛 풍경 실사(정직한 대체 글·칩), 자녀 홈 거짓 '목소리·사진' 라벨 0건.
//        켜짐(G3 이후·demo) — 기존 음성·사진 UX 그대로.
// - M1: 자녀 홈 카드 안 보조 행동은 채움(primary) 0개 — 채움 CTA 는 하단 '응원 보내기' 하나.
// - 총괄 (a): Sheet 가 넘칠 때만 footer 위 32 한지 흐림(끝까지 내리면 숨김, 누름 통과).
import React from 'react';
import {StyleSheet, Text as RNText} from 'react-native';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {copy} from '../src/copy/copy';
import {FamilyLetterHero} from '../src/features/course/FamilyLetterHero';
import {createFakeApi} from '../src/features/fakeApi';
import {resetFeaturesForTest, setFeature} from '../src/lib/features';
import {getBundledPhotoByIndex} from '../src/ui/assets/bundledPhotos';
import {AudienceProvider, Sheet, WeekFamilyStrip, type WeekFamilyDay} from '../src/ui/ds';
import {SHEET_FADE_H} from '../src/ui/ds/Sheet';
import {ds} from '../src/ui/ds/roles';
import {renderParentScreen} from '../testUtils/parentScreen';

const H = {includeHiddenElements: true};
const h = copy.child.home;

afterEach(() => {
  resetFeaturesForTest();
});

describe('H1 어르신 편지 카드: voicePhotoLetters 꺼짐에서도 첫 폴드 사진 보존(정직한 표기)', () => {
  test('FamilyLetterHero: fallbackPhotoSource 가 있으면 16:10 폴라로이드 + 옛 풍경 대체 글·칩, 가족 사진 testID 는 없음', () => {
    render(
      <AudienceProvider value="elder">
        <FamilyLetterHero cheer={null} preview={false} fallbackPhotoSource={getBundledPhotoByIndex(0)} />
      </AudienceProvider>,
    );
    const photo = screen.getByTestId('family-letter-curated-photo');
    expect(photo.props.accessibilityLabel).toBe(copy.letter.curated_photo_alt);
    expect(photo.props.accessibilityLabel).not.toBe(copy.letter.photo_alt); // '가족이 보낸 사진'이라 거짓 표기하지 않는다
    expect(screen.getByText(copy.letter.curated_photo_chip)).toBeTruthy();
    expect(screen.queryByText(copy.letter.photo_chip)).toBeNull();
    expect(screen.queryByTestId('family-letter-photo')).toBeNull();
    expect(screen.getByTestId('family-letter-body')).toHaveTextContent(copy.letter.default_body);
    // 16:10 비율 래퍼 + embedded 무테(box-in-box 0)
    expect(StyleSheet.flatten(screen.getByTestId('family-letter-curated-photo-ratio').props.style).aspectRatio).toBeCloseTo(16 / 10);
    expect(StyleSheet.flatten(screen.getByTestId('family-letter-curated-photo-wrap').props.style)).toMatchObject({borderWidth: 0});
  });

  test('FamilyLetterHero: 가족 사진이 있으면 가족 사진이 우선이고 옛 풍경은 그리지 않는다', () => {
    render(
      <AudienceProvider value="elder">
        <FamilyLetterHero
          cheer={null}
          preview={false}
          familyLetter={{
            id: 'fl-1',
            messageKey: 'warm_day',
            photoPath: 'bundled://photo-02',
            voicePath: null,
            voiceDurationMs: null,
            sentAt: new Date().toISOString(),
            readAt: null,
          }}
          photoUrl="bundled://photo-02"
          fallbackPhotoSource={getBundledPhotoByIndex(0)}
        />
      </AudienceProvider>,
    );
    expect(screen.getByTestId('family-letter-photo').props.accessibilityLabel).toBe(copy.letter.photo_alt);
    expect(screen.queryByTestId('family-letter-curated-photo')).toBeNull();
  });

  test('CourseHome(꺼짐 기본): 조회 0건 + 옛 풍경 사진 카드 렌더, 목소리 답장 버튼 없음', async () => {
    const api = createFakeApi({linked: true, consented: true});
    const getLetter = jest.spyOn(api, 'getParentLatestLetter');
    const home = await renderParentScreen({route: 'CourseHome', api, ready: 'family-letter-hero'});
    expect(getLetter).not.toHaveBeenCalled();
    expect(home.getByTestId('family-letter-curated-photo')).toBeTruthy();
    expect(home.queryByTestId('family-letter-photo')).toBeNull();
    expect(home.queryByTestId('family-letter-voice-reply')).toBeNull();
    home.unmount();
  });

  test('CourseHome(켜짐, 사진 없는 편지): 옛 풍경 사진으로 첫 폴드를 지킨다', async () => {
    setFeature('voicePhotoLetters', true);
    const api = createFakeApi({linked: true, consented: true});
    const home = await renderParentScreen({route: 'CourseHome', api, ready: 'family-letter-hero'});
    await waitFor(() => expect(home.getByTestId('family-letter-curated-photo')).toBeTruthy());
    expect(home.queryByTestId('family-letter-photo')).toBeNull();
    home.unmount();
  });
});

describe('H1·M1 자녀 홈: 꺼짐이면 정직한 라벨, 카드 안 보조 행동은 채움 0', () => {
  const primaryBgs = [ds.color.action, ds.color.done];
  const bgOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style).backgroundColor;

  test('꺼짐(출시 빌드): "따뜻한 안부 보내기"·"편지 보내기", 목소리 범례·도트 숨김, 거짓 라벨 0', async () => {
    render(<AppRoot api={createFakeApi({demoSeed: true})} role="child" />);
    await waitFor(() => screen.getByTestId('child-home-quick-reply'));
    expect(within(screen.getByTestId('child-home-quick-reply')).getByText(h.quick_reply_text)).toBeTruthy();
    expect(within(screen.getByTestId('child-home-send-media')).getByText(h.action_send_letter)).toBeTruthy();
    expect(screen.queryByText(h.quick_reply_voice)).toBeNull();
    expect(screen.queryByText(h.action_send_media)).toBeNull();
    const strip = screen.queryByTestId('child-home-week-strip');
    if (strip) {
      expect(within(strip).queryByTestId('child-home-week-strip-legend-voice', H)).toBeNull();
      expect(within(strip).queryByText(h.week_legend_voice, H)).toBeNull();
      expect(screen.UNSAFE_root.findAll(n => typeof n.props?.testID === 'string' && n.props.testID.endsWith('-voice-dot'))).toHaveLength(0);
    }
    // M1: 카드 안 보조 행동은 채움 primary 면이 아니다
    for (const id of ['child-home-quick-react', 'child-home-quick-reply', 'child-home-send-media', 'child-home-call']) {
      expect(primaryBgs).not.toContain(bgOf(id));
    }
  });

  test('M1: 1탭 리액션 뒤에도 카드 안 버튼은 채움으로 바뀌지 않는다(완료는 문구로)', async () => {
    render(<AppRoot api={createFakeApi({demoSeed: true})} role="child" />);
    await waitFor(() => screen.getByTestId('child-home-quick-react'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-home-quick-react'));
    });
    expect(screen.getByText(h.quick_react_done)).toBeTruthy();
    expect(primaryBgs).not.toContain(bgOf('child-home-quick-react'));
  });

  test('켜짐(G3 이후·demo): 기존 "목소리 답장"·"사진·목소리 보내기" 그대로', async () => {
    setFeature('voicePhotoLetters', true);
    render(<AppRoot api={createFakeApi({demoSeed: true})} role="child" />);
    await waitFor(() => screen.getByTestId('child-home-quick-reply'));
    expect(within(screen.getByTestId('child-home-quick-reply')).getByText(h.quick_reply_voice)).toBeTruthy();
    expect(within(screen.getByTestId('child-home-send-media')).getByText(h.action_send_media)).toBeTruthy();
    expect(screen.queryByText(h.quick_reply_text)).toBeNull();
    expect(screen.queryByText(h.action_send_letter)).toBeNull();
  });
});

describe('H1 WeekFamilyStrip: showVoiceLegend', () => {
  const days: WeekFamilyDay[] = [
    {key: 'd1', dayLabel: '월', hasPlay: true, hasChildLetter: false, hasParentVoice: false},
    {key: 'd2', dayLabel: '화', hasPlay: false, hasChildLetter: true, hasParentVoice: true, isToday: true},
  ];
  const renderStrip = (showVoiceLegend?: boolean) =>
    render(
      <AudienceProvider value="child">
        <WeekFamilyStrip title="t" legendPlay="놀이" legendLetter="편지" legendVoice="목소리" showVoiceLegend={showVoiceLegend} days={days} />
      </AudienceProvider>,
    );

  test('기본(켬): 세 번째 범례·도트 표시', () => {
    renderStrip();
    expect(screen.getByTestId('week-family-strip-legend-voice', H)).toBeTruthy();
    expect(screen.getByTestId('week-family-strip-day-d2-voice-dot', H)).toBeTruthy();
  });

  test('false: 음성 범례·도트 숨김, 나머지 두 범례 유지', () => {
    renderStrip(false);
    expect(screen.queryByTestId('week-family-strip-legend-voice', H)).toBeNull();
    expect(screen.queryByTestId('week-family-strip-day-d2-voice-dot', H)).toBeNull();
    expect(screen.queryByText('목소리', H)).toBeNull();
    expect(screen.getByText('놀이', H)).toBeTruthy();
    expect(screen.getByText('편지', H)).toBeTruthy();
  });
});

describe('총괄 (a) Sheet 하단 한지 흐림', () => {
  const opener = {current: {tag: 'opener'}};
  const renderSheet = () =>
    render(
      <AudienceProvider value="child">
        <Sheet visible title="제목" testID="s" onClose={() => {}} returnFocusRef={opener} footer={<RNText>foot</RNText>}>
          <RNText>내용</RNText>
        </Sheet>
      </AudienceProvider>,
    );

  test('넘치지 않으면 흐림 없음', () => {
    renderSheet();
    const scroll = screen.getByTestId('s-scroll');
    act(() => {
      fireEvent(scroll, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 360, height: 400}}});
      fireEvent(scroll, 'contentSizeChange', 360, 300);
    });
    expect(screen.queryByTestId('s-fade', H)).toBeNull();
  });

  test('넘치면 footer 위 32 흐림(절대배치·누름 통과·화면 읽기 숨김), 끝까지 내리면 숨김', () => {
    renderSheet();
    const scroll = screen.getByTestId('s-scroll');
    act(() => {
      fireEvent(scroll, 'layout', {nativeEvent: {layout: {x: 0, y: 0, width: 360, height: 400}}});
      fireEvent(scroll, 'contentSizeChange', 360, 900);
    });
    const fade = screen.getByTestId('s-fade', H);
    expect(fade.props.pointerEvents).toBe('none');
    expect(fade.props.accessibilityElementsHidden).toBe(true);
    expect(StyleSheet.flatten(fade.props.style)).toMatchObject({position: 'absolute', bottom: '100%', height: SHEET_FADE_H});
    expect(SHEET_FADE_H).toBe(32);
    expect(within(screen.getByTestId('s-bottom', H)).getByTestId('s-fade', H)).toBeTruthy();
    // 옛 갈색 띠는 여전히 없다
    expect(screen.queryByTestId('s-more', H)).toBeNull();
    expect(screen.queryByTestId('more-band', H)).toBeNull();
    act(() => {
      fireEvent.scroll(scroll, {nativeEvent: {contentOffset: {x: 0, y: 500}, contentSize: {width: 360, height: 900}, layoutMeasurement: {width: 360, height: 400}}});
    });
    expect(screen.queryByTestId('s-fade', H)).toBeNull();
  });
});
