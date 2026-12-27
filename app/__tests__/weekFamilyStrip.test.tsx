// Studio OS v7 킬러 ②: WeekFamilyStrip 7일 실데이터 바인딩 & 인라인 상세 드로어 테스트.
import React from 'react';
import {fireEvent, render, screen} from '@testing-library/react-native';
import {AudienceProvider, WeekFamilyStrip, type WeekFamilyDay} from '../src/ui/ds';

const sampleDays: WeekFamilyDay[] = [
  {
    key: '2026-12-21',
    dayLabel: '월',
    dateShort: '12월 21일 월요일',
    hasPlay: false,
    hasChildLetter: false,
    hasParentVoice: false,
    summary: '쉬어 간 날',
  },
  {
    key: '2026-12-22',
    dayLabel: '화',
    dateShort: '12월 22일 화요일',
    hasPlay: true,
    hasChildLetter: true,
    hasParentVoice: true,
    choiceLabel: '꽃 피는 봄',
    careHint: '봄나들이 추억을 여쭤보세요.',
    voiceDurationLabel: '목소리 답장 0:14',
    hasVoicePlayable: true,
    summary: '화요일 · 꽃 피는 봄',
  },
  {
    key: '2026-12-26',
    dayLabel: '토',
    dateShort: '12월 26일 토요일',
    isToday: true,
    hasPlay: true,
    hasChildLetter: false,
    hasParentVoice: false,
    stampBadge: '오늘 인사 · 상쾌해요',
    choiceLabel: '붕어빵',
    careHint: '겨울 간식 이야기를 꺼내 보세요.',
    summary: '토요일 · 붕어빵',
  },
];

describe('WeekFamilyStrip v7 7일 인라인 상세 드로어', () => {
  test('오늘 날짜가 기본 선택되고, 기록이 있는 날·빈 날 탭 시 인라인 상세 드로어와 1탭 콜백이 동작한다', () => {
    const onPlayVoice = jest.fn();
    const onSendLetter = jest.fn();
    render(
      <AudienceProvider value="child">
        <WeekFamilyStrip
          title="이번 주 우리 가족 발자국"
          legendPlay="오늘 인사·놀이"
          legendLetter="가족 편지"
          legendVoice="목소리 답장"
          voicePlayLabel="바로 듣기"
          emptyBody="이날은 쉬어 간 날이에요. 편할 때 목소리 편지로 먼저 인사해 볼까요?"
          emptyCtaLabel="목소리 편지 보내기"
          onPlayVoiceForDay={onPlayVoice}
          onSendLetterForDay={onSendLetter}
          days={sampleDays}
        />
      </AudienceProvider>,
    );

    // 기본 선택: 오늘(토)
    expect(screen.getByTestId('week-family-strip-detail-date')).toHaveTextContent('12월 26일 토요일');
    expect(screen.getByTestId('week-family-strip-detail-stamp')).toHaveTextContent('오늘 인사 · 상쾌해요');
    expect(screen.getByTestId('week-family-strip-detail-choice')).toHaveTextContent('「붕어빵」');

    // 음성 답장이 있는 날(화) 탭 → 길이 표시 및 바로 듣기 1탭 콜백
    fireEvent.press(screen.getByTestId('week-family-strip-day-2026-12-22'));
    expect(screen.getByTestId('week-family-strip-detail-choice')).toHaveTextContent('「꽃 피는 봄」');
    expect(screen.getByTestId('week-family-strip-detail-voice')).toHaveTextContent(/목소리 답장 0:14/);
    fireEvent.press(screen.getByTestId('week-family-strip-detail-voice-play'));
    expect(onPlayVoice).toHaveBeenCalledWith('2026-12-22');

    // 빈 날(월) 탭 → 무압박 안내 + 목소리 편지 보내기 CTA
    fireEvent.press(screen.getByTestId('week-family-strip-day-2026-12-21'));
    expect(screen.getByTestId('week-family-strip-detail-empty')).toBeTruthy();
    fireEvent.press(screen.getByTestId('week-family-strip-detail-send-letter'));
    expect(onSendLetter).toHaveBeenCalledWith('2026-12-21');
  });
});
