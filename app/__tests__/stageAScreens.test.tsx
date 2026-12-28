import React from 'react';
import {fireEvent, render} from '@testing-library/react-native';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {StandByDeskFrameView} from '../src/features/frame/StandByDeskFrameView';
import {SafeVoiceReplyScreen} from '../src/features/frame/SafeVoiceReplyScreen';
import {SundayInterviewScreen} from '../src/features/interview/SundayInterviewScreen';
import {ChildHome} from '../src/features/home/ChildHome';
import {ChildAlbumScreen} from '../src/features/home/ChildAlbumScreen';
import {ChildPrintStoreScreen} from '../src/features/home/ChildPrintStoreScreen';
import {STAGE_A_LIVING_FRAME_ENTRIES} from '../src/data/stageADemoData';

describe('Stage A 실구동 화면 인터랙션 검증', () => {
  test('1. 부모님 단일 통합 액자: 이전/다음 탐색, 목소리 듣기, 일요일 이야기 진입', () => {
    const onOpenStandBy = jest.fn();
    const onOpenVoiceReply = jest.fn();
    const onOpenSunday = jest.fn();

    const {getByTestId, getByText} = render(
      <ParentLivingFrameScreen
        onOpenStandBy={onOpenStandBy}
        onOpenVoiceReply={onOpenVoiceReply}
        onOpenSundayInterview={onOpenSunday}
      />,
    );

    expect(getByTestId('living-frame-counter').props.children).toBe('1 / 3');
    expect(getByText('큰딸 수진이가 보낸 사진')).toBeTruthy();

    fireEvent.press(getByTestId('living-frame-next'));
    expect(getByTestId('living-frame-counter').props.children).toBe('2 / 3');

    fireEvent.press(getByTestId('living-frame-listen-btn'));
    expect(getByTestId('living-frame-playing')).toBeTruthy();

    fireEvent.press(getByTestId('living-frame-standby-btn'));
    expect(onOpenStandBy).toHaveBeenCalledTimes(1);

    fireEvent.press(getByTestId('living-frame-reply-btn'));
    expect(onOpenVoiceReply).toHaveBeenCalledTimes(1);

    fireEvent.press(getByTestId('living-frame-sunday-btn'));
    expect(onOpenSunday).toHaveBeenCalledTimes(1);
  });

  test('2. 충전 탁상 액자 + 시니어 청력 모드: 0.85x 토글, 1탭 숨김/열기, 39.0°C 보호 표기', () => {
    const {getByTestId, getByText, queryByTestId} = render(<StandByDeskFrameView initialControlsOpen />);

    expect(getByTestId('standby-subtitle')).toBeTruthy();
    expect(getByText(/39\.0°C/)).toBeTruthy();
    expect(getByText('0.85x 또렷 듣기 켜짐')).toBeTruthy();

    fireEvent.press(getByTestId('standby-slow-toggle'));
    expect(getByText('0.85x 또렷 듣기 꺼짐')).toBeTruthy();

    fireEvent.press(getByTestId('standby-hide-controls'));
    expect(queryByTestId('standby-hearing-panel')).toBeNull();
    expect(getByTestId('standby-idle-card')).toBeTruthy();

    fireEvent.press(getByTestId('standby-reveal-btn'));
    expect(getByTestId('standby-hearing-panel')).toBeTruthy();
  });

  test('3. 2-스텝 안전 음성 답장: 딸 반말 vs 사위 해요체 자동 분기 및 보내기', () => {
    const onSent = jest.fn();
    const daughterView = render(
      <SafeVoiceReplyScreen entry={STAGE_A_LIVING_FRAME_ENTRIES[0]} initialStep="preview" onSent={onSent} />,
    );
    expect(daughterView.getByText('큰딸 수진이에게')).toBeTruthy();
    expect(daughterView.getByText('잘 봤다, 고맙다')).toBeTruthy();
    expect(daughterView.getByTestId('voice-reply-timer').props.children).toBe('0:06 / 0:30');

    fireEvent.press(daughterView.getByTestId('voice-reply-send-btn'));
    expect(onSent).toHaveBeenCalledWith({kind: 'voice', durationSec: 6});

    const sonInLawView = render(
      <SafeVoiceReplyScreen entry={STAGE_A_LIVING_FRAME_ENTRIES[1]} initialStep="preview" />,
    );
    expect(sonInLawView.getByText('사위 현우에게')).toBeTruthy();
    expect(sonInLawView.getByText('잘 봤어요, 고마워요')).toBeTruthy();
  });

  test('4. 일요일 1분 구술 인생 인터뷰: 52선 챕터 전환, 3:00 녹음 바, 영구 보관', () => {
    const {getByTestId, getByText} = render(<SundayInterviewScreen initialWeek={1} initialRecordState="recorded" />);

    expect(getByTestId('sunday-question-text').props.children).toBe('어릴 적 뛰놀던 골목은 어떤 모습이었나요?');
    expect(getByText('자녀가 오타를 다듬어 드려요 · 영구 보관')).toBeTruthy();
    expect(getByTestId('sunday-timer').props.children).toBe('0:48 / 3:00');

    fireEvent.press(getByTestId('sunday-chapter-2'));
    expect(getByTestId('sunday-question-text').props.children).toBe('스무 살 무렵 라디오에서 좋아하던 노래는요?');

    fireEvent.press(getByTestId('sunday-save-btn'));
    expect(getByText('가족 책자에 영구 보관됐어요')).toBeTruthy();
  });

  test('5. 자녀 6단 경량 홈: 정직 안부, 48시간 폴백, 10초 오타 다듬기, 퀵 미션, 올리기', () => {
    const {getByTestId, getByText} = render(<ChildHome showStandaloneTabs />);

    expect(getByText('오늘 오전 9:12 · 엄마가 은행나무 공원 사진을 2번 보셨어요')).toBeTruthy();
    fireEvent.press(getByTestId('child-home-fallback-toggle'));
    expect(getByText('최근 액자 확인 2일 전 · 외출 중이시거나 충전 전에는 소식이 잠시 쉬어요')).toBeTruthy();

    fireEvent.press(getByTestId('child-home-dialect-toggle'));
    expect(getByTestId('child-home-dialect-editor')).toBeTruthy();
    fireEvent.press(getByTestId('child-home-dialect-save'));
    expect(getByText('원고 다듬기 완료')).toBeTruthy();

    fireEvent.press(getByTestId('child-home-mission-lunch_table'));
    fireEvent.press(getByTestId('child-home-submit-btn'));
    expect(getByTestId('child-home-sent-notice')).toBeTruthy();
  });

  test('6. 가족 앨범(순수 디지털 패스) & 종이 소식지(실물 전용, 구독 0건, 수량 스테퍼)', () => {
    const album = render(<ChildAlbumScreen showStandaloneTabs />);
    fireEvent.press(album.getByTestId('child-album-open-pass'));
    expect(album.getByTestId('digital-pass-sheet')).toBeTruthy();
    expect(album.getByTestId('digital-pass-disclosure')).toBeTruthy();

    const printStore = render(<ChildPrintStoreScreen recordedStoryCount={12} showStandaloneTabs />);
    expect(printStore.getByText('첫 권 ₩2,900')).toBeTruthy();
    expect(printStore.getByText('현재 12/52편 기록됨 (12편부터 미니 양장본 제작 가능)')).toBeTruthy();
    expect(printStore.getByTestId('print-book-count').props.children).toBe('2권');
    expect(printStore.queryByText(/구독/)).toBeNull();

    fireEvent.press(printStore.getByTestId('print-book-plus'));
    expect(printStore.getByTestId('print-book-count').props.children).toBe('3권');
    expect(printStore.getByText(/₩124,000/)).toBeTruthy();
  });
});
