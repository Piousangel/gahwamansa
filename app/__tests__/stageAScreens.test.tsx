import React from 'react';
import {act, fireEvent, render} from '@testing-library/react-native';
import {ParentLivingFrameScreen} from '../src/features/frame/ParentLivingFrameScreen';
import {StandByDeskFrameView} from '../src/features/frame/StandByDeskFrameView';
import {SafeVoiceReplyScreen} from '../src/features/frame/SafeVoiceReplyScreen';
import {SundayInterviewScreen} from '../src/features/interview/SundayInterviewScreen';
import {SundayArchiveScreen} from '../src/features/interview/SundayArchiveScreen';
import {ChildHome} from '../src/features/home/ChildHome';
import {ChildAlbumScreen} from '../src/features/home/ChildAlbumScreen';
import {ChildPrintStoreScreen} from '../src/features/home/ChildPrintStoreScreen';
import {STAGE_A_LIVING_FRAME_ENTRIES} from '../src/data/stageADemoData';
import {createFamilySyncAdapter} from '../src/features/sync/familySyncAdapter';

describe('Stage A 실구동 화면 인터랙션 검증', () => {
  test('1. 부모님 통합 액자: 이전/다음 탐색, 목소리 듣기, 설정·일요일 이야기 진입, 내부 스펙 문구 0건', async () => {
    const onOpenStandBy = jest.fn();
    const onOpenVoiceReply = jest.fn();
    const onOpenSunday = jest.fn();
    const onOpenSettings = jest.fn();

    const {getByTestId, queryByText} = render(
      <ParentLivingFrameScreen
        entries={STAGE_A_LIVING_FRAME_ENTRIES}
        onOpenStandBy={onOpenStandBy}
        onOpenVoiceReply={onOpenVoiceReply}
        onOpenSundayInterview={onOpenSunday}
        onOpenSettings={onOpenSettings}
      />,
    );

    expect(getByTestId('living-frame-sender-date').props.children).toContain('막내 지은 · 12월 26일');
    expect(getByTestId('living-frame-counter').props.children).toContain('1 / 5');
    expect(queryByText(/단일 통합 액자|댓글 갈등/)).toBeNull();

    fireEvent.press(getByTestId('living-frame-next'));
    expect(getByTestId('living-frame-counter').props.children).toContain('2 / 5');

    await act(async () => {
      fireEvent.press(getByTestId('living-frame-listen-btn'));
    });
    expect(getByTestId('living-frame-playing')).toBeTruthy();

    fireEvent.press(getByTestId('living-frame-standby-btn'));
    expect(onOpenStandBy).toHaveBeenCalledTimes(1);

    fireEvent.press(getByTestId('living-frame-reply-btn'));
    expect(onOpenVoiceReply).toHaveBeenCalledTimes(1);

    fireEvent.press(getByTestId('living-frame-more-btn'));
    fireEvent.press(getByTestId('living-frame-settings-btn'));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);

    fireEvent.press(getByTestId('living-frame-more-btn'));
    fireEvent.press(getByTestId('living-frame-sunday-btn'));
    expect(onOpenSunday).toHaveBeenCalledTimes(1);
  });

  test('2. 충전 탁상 액자 + 시니어 청력 모드: 0.85x 토글, 1탭 숨김/열기, 정돈된 야간 UI', () => {
    const {getByTestId, getByText, queryByTestId, queryByText} = render(
      <StandByDeskFrameView initialControlsOpen initialSlowClear clockLabel="오전 9:12" />,
    );

    expect(getByTestId('standby-clock').props.children).toBe('9:12');
    expect(getByTestId('standby-subtitle')).toBeTruthy();
    expect(queryByText(/39\.0°C|스피커폰|야간 액자/)).toBeNull();
    expect(getByText('0.85x 또렷 · 자동 넘김 1분')).toBeTruthy();

    fireEvent.press(getByTestId('standby-slow-toggle'));
    expect(getByText('1.0x 보통 · 자동 넘김 1분')).toBeTruthy();

    fireEvent.press(getByTestId('standby-hide-controls'));
    expect(queryByTestId('standby-hearing-panel')).toBeNull();
    expect(getByTestId('standby-idle-card')).toBeTruthy();

    fireEvent.press(getByTestId('standby-reveal-btn'));
    expect(getByTestId('standby-hearing-panel')).toBeTruthy();
  });

  test('3. 2-스텝 안전 음성 답장: 기본 진입 ready(0:00), 딸 반말 vs 사위 해요체 자동 분기 및 보내기', async () => {
    const onSent = jest.fn();
    const defaultView = render(
      <SafeVoiceReplyScreen entry={STAGE_A_LIVING_FRAME_ENTRIES[0]} onSent={onSent} />,
    );
    expect(defaultView.getByTestId('voice-reply-timer').props.children).toBe('0:00 / 0:30');
    expect(defaultView.getByTestId('voice-reply-start-btn')).toBeTruthy();

    await act(async () => {
      fireEvent.press(defaultView.getByTestId('voice-reply-start-btn'));
    });
    expect(defaultView.getByTestId('voice-reply-stop-btn')).toBeTruthy();

    await act(async () => {
      fireEvent.press(defaultView.getByTestId('voice-reply-stop-btn'));
    });
    expect(defaultView.getByTestId('voice-reply-send-btn')).toBeTruthy();

    const previewView = render(
      <SafeVoiceReplyScreen
        entry={STAGE_A_LIVING_FRAME_ENTRIES[0]}
        initialStep="preview"
        initialRecordedSec={6}
        onSent={onSent}
      />,
    );
    expect(previewView.getByText('막내 지은이에게')).toBeTruthy();
    expect(previewView.getByText('잘 봤다, 고맙다')).toBeTruthy();
    expect(previewView.getByTestId('voice-reply-timer').props.children).toBe('0:06 / 0:30');

    fireEvent.press(previewView.getByTestId('voice-reply-send-btn'));
    expect(onSent).toHaveBeenCalledWith({kind: 'voice', durationSec: 6, uri: undefined});

    const sonInLawView = render(
      <SafeVoiceReplyScreen entry={STAGE_A_LIVING_FRAME_ENTRIES[2]} initialStep="preview" initialRecordedSec={6} />,
    );
    expect(sonInLawView.getByText('사위 현우에게')).toBeTruthy();
    expect(sonInLawView.getByText('잘 봤어요, 고마워요')).toBeTruthy();
  });

  test('4. 일요일 1분 구술 인생 인터뷰 & 지난 기록 화면: 기본 idle(0:00), 52선 전환, Archive 진입', async () => {
    const onOpenArchive = jest.fn();
    const idleView = render(<SundayInterviewScreen initialWeek={1} onOpenArchive={onOpenArchive} />);
    expect(idleView.getByTestId('sunday-timer').props.children).toBe('0:00 / 3:00');
    expect(idleView.getByTestId('sunday-start-record')).toBeTruthy();
    expect(idleView.queryByText(/전 가족 평생 무료|목소리 QR/)).toBeNull();

    fireEvent.press(idleView.getByTestId('sunday-archive-btn'));
    expect(onOpenArchive).toHaveBeenCalledTimes(1);

    const recordedView = render(
      <SundayInterviewScreen initialWeek={1} initialRecordState="recorded" initialDurationSec={48} />,
    );
    expect(recordedView.getByTestId('sunday-question-text').props.children).toBe(
      '어릴 적 뛰놀던 골목은 어떤 모습이었나요?',
    );
    expect(recordedView.getByText('자녀가 오타를 다듬어 드려요 · 영구 보관')).toBeTruthy();
    expect(recordedView.getByTestId('sunday-timer').props.children).toBe('0:48 / 3:00');

    // v4.3 단순화: 4부 가로 탭 대신 '다른 질문 듣기'로 바로 다음 질문 전환
    fireEvent.press(recordedView.getByTestId('sunday-next-week'));
    expect(recordedView.getByTestId('sunday-question-text').props.children).toBe(
      '어머니 부엌에서 늘 나던 냄새는 무엇인가요?',
    );

    fireEvent.press(recordedView.getByTestId('sunday-save-btn'));
    expect(recordedView.getByText('일요일 이야기를 잘 담아 두었어요.')).toBeTruthy();

    const onOpenWeek = jest.fn();
    const archiveView = render(<SundayArchiveScreen onOpenWeek={onOpenWeek} />);
    expect(archiveView.getByTestId('sunday-archive-item-1')).toBeTruthy();
    await act(async () => {
      fireEvent.press(archiveView.getByTestId('sunday-archive-play-1'));
    });
    fireEvent.press(archiveView.getByTestId('sunday-archive-open-1'));
    expect(onOpenWeek).toHaveBeenCalledWith(1);
  });

  test('5. 자녀 6단 경량 홈: 정직 안부, quiet_48h 데이터 분기(예시 토글 0건), 설정 진입, 10초 오타 교정 시트 연동', async () => {
    const onOpenSettings = jest.fn();
    const isolatedAdapter = createFamilySyncAdapter({modeOverride: 'mock'});
    const activeView = render(
      <ChildHome showStandaloneTabs syncAdapter={isolatedAdapter} onOpenSettings={onOpenSettings} />,
    );

    expect(activeView.getByText('오늘 오전 9:12 · 엄마가 서촌 돌담길 사진을 2번 보셨어요')).toBeTruthy();
    expect(activeView.queryByTestId('child-home-fallback-toggle')).toBeNull();
    expect(activeView.getByText('서촌 · 오후')).toBeTruthy();
    expect(activeView.getByTestId('child-home-mission-row')).toBeTruthy();

    fireEvent.press(activeView.getByTestId('child-home-settings-btn'));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);

    fireEvent.press(activeView.getByTestId('child-home-dialect-toggle'));
    expect(activeView.getByTestId('child-dialect-polish-sheet')).toBeTruthy();
    await act(async () => {
      fireEvent.press(activeView.getByTestId('dialect-polish-save-btn'));
    });
    expect(activeView.getByTestId('dialect-polish-saved-notice')).toBeTruthy();
    fireEvent.press(activeView.getByTestId('dialect-polish-close'));
    // v3 A-M01: 미검수 구술 교정 저장 완료 후 조건부 리본 자동 소멸
    expect(activeView.queryByTestId('child-home-dialect-section')).toBeNull();

    fireEvent.press(activeView.getByTestId('child-home-mission-lunch_table'));
    await act(async () => {
      fireEvent.press(activeView.getByTestId('child-home-submit-btn'));
    });
    expect(activeView.getByTestId('child-home-sent-notice')).toBeTruthy();

    const quietView = render(<ChildHome presenceState="quiet_48h" />);
    expect(
      quietView.getByText('최근 액자 확인 2일 전 · 외출 중이시거나 충전 전에는 소식이 잠시 쉬어요'),
    ).toBeTruthy();
  });

  test('6. 가족 앨범(순수 디지털 패스 + 약관/방침 실링크 + 설정) & 종이 소식지(실물 전용, 구독/프리뷰 0건)', () => {
    const onOpenSettings = jest.fn();
    const onOpenTerms = jest.fn();
    const onOpenPrivacy = jest.fn();
    const album = render(
      <ChildAlbumScreen
        showStandaloneTabs
        onOpenSettings={onOpenSettings}
        onOpenTerms={onOpenTerms}
        onOpenPrivacy={onOpenPrivacy}
      />,
    );
    fireEvent.press(album.getByTestId('child-album-settings-btn'));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);

    fireEvent.press(album.getByTestId('child-album-open-pass'));
    expect(album.getByTestId('digital-pass-sheet')).toBeTruthy();
    expect(album.getByTestId('digital-pass-disclosure')).toBeTruthy();
    fireEvent.press(album.getByTestId('digital-pass-terms'));
    expect(onOpenTerms).toHaveBeenCalledTimes(1);

    const printStore = render(<ChildPrintStoreScreen recordedStoryCount={12} showStandaloneTabs />);
    expect(printStore.getByText('1권 ₩14,900')).toBeTruthy();
    expect(printStore.getByText('현재 12/52편 기록됨 (12편부터 미니 책자 제작 가능)')).toBeTruthy();
    expect(printStore.getByTestId('print-book-count').props.children).toBe('2권');
    expect(printStore.queryByText(/구독|파일럿|프리뷰/)).toBeNull();
    expect(printStore.getByTestId('print-open-spread-preview')).toBeTruthy();

    fireEvent.press(printStore.getByTestId('print-book-plus'));
    expect(printStore.getByTestId('print-book-count').props.children).toBe('3권');
    expect(printStore.getByText(/₩124,000/)).toBeTruthy();
    fireEvent.press(printStore.getByTestId('print-magazine-cta'));
    expect(printStore.getByTestId('print-request-notice')).toBeTruthy();
  });
});
