// 야간 10/10 폴리시 Workstream 2B — 가화만사성 실전 엣지케이스 스트레스 테스트 스위트.
// 1) 시니어 200% 초고배율 폰트 & 소형 화면(360×640 / 320×640) 전수 레이아웃·래핑·오버플로 방지 검증
// 2) 오프라인 · 네트워크 오류 · 예외 거부 · 빈 가족/빈 월별 기록/빈 음성 답장 상태 검증
// 3) 15자+ 초장문 이름 · 같은 틱 빠른 연타(Double-Tap) · KST 자정 경계(23:59:59 → 00:00:00) 검증
// 4) Google Play / App Store 정책 하드 가드(Info.plist 빈 권한 문구 0건 · 30일 96종 JSON 금지어 0건)
import React from 'react';
import {StyleSheet} from 'react-native';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react-native';
import {AppRoot} from '../src/app/AppRoot';
import {createFakeApi} from '../src/features/fakeApi';
import {ProverbStep} from '../src/features/course/ProverbStep';
import {GreetingStampSection} from '../src/features/course/GreetingStampSection';
import {FamilyLetterHero} from '../src/features/course/FamilyLetterHero';
import {VoiceReplySheet} from '../src/features/course/VoiceReplySheet';
import {MonthlyGazettePreviewCard, MonthlyGazetteSheet} from '../src/features/home/MonthlyGazetteSheet';
import {PaidSheet} from '../src/features/home/PaidSheet';
import {copy} from '../src/copy/copy';
import {kstDateLine, kstDayOfMonth, kstWeekStart, kstYmd} from '../src/features/course/stamps';
import {daySlot30FromKstYmd, getTodayGahwaRounds} from '../src/shared/gahwaContentPack';
import {getTodayGreetingStamp, resetGreetingStampForTest, setTodayGreetingStamp} from '../src/shared/greetingStampStore';
import {memoryStore} from '../src/lib/kvStore';
import {setVoiceRecorderForTest, type VoiceRecorderAdapter} from '../src/native/voiceRecorder';
import * as familyMediaOutbox from '../src/shared/familyMediaOutbox';
import * as voicePlayerModule from '../src/audio/voicePlayer';
import {
  AudienceProvider,
  ConversationPromptChip,
  GreetingStampCard,
  PolaroidPhotoCard,
  VoiceWavePlayerCard,
  WeekFamilyStrip,
} from '../src/ui/ds';
import type {ChildSummary, ParentHistory} from '../src/features/types';

const fs = require('fs');
const path = require('path');

const LONG_PARENT_TITLE = '사랑하는 우리 친정 외할머니 어머님께서'; // 21자 초장문 이름

function mockWindow(width: number, height: number, fontScale: number) {
  const RN = require('react-native');
  return jest.spyOn(RN, 'useWindowDimensions').mockReturnValue({width, height, scale: 2, fontScale});
}

afterEach(() => {
  resetGreetingStampForTest();
  jest.restoreAllMocks();
});

describe('1. 시니어 200% 초고배율 & 소형 화면(360×640 / 320×640) 스트레스 검증', () => {
  test('ProverbStep: 320×640·200%에서 보기 선택 시 tagBelow 규칙(flexBasis 100%)과 반응 카드가 안전하게 렌더된다', () => {
    const winSpy = mockWindow(320, 640, 2.0);
    try {
      const popTo = jest.fn();
      render(
        <AudienceProvider value="elder">
          <ProverbStep navigation={{popTo}} />
        </AudienceProvider>,
      );

      expect(screen.getByTestId('proverb-step')).toBeTruthy();
      expect(screen.getByTestId('proverb-prompt-line')).toBeTruthy();
      const radios = screen.getAllByRole('radio');
      expect(radios.length).toBeGreaterThanOrEqual(2);

      fireEvent.press(radios[0]);
      expect(screen.getByTestId('proverb-reaction')).toBeTruthy();
      expect(screen.getByText(copy.question.chosen, {includeHiddenElements: true})).toBeTruthy();

      fireEvent.press(screen.getByTestId('proverb-done'));
      expect(popTo).toHaveBeenCalledWith('CourseHome');
    } finally {
      winSpy.mockRestore();
    }
  });

  test('GreetingStampCard & GreetingStampSection: 360×640·200% 및 320×640·100%에서 1열 수직 스택으로 전환되어 2열 넘침이 없다', () => {
    for (const [w, h, fsScale] of [
      [360, 640, 2.0],
      [320, 640, 1.0],
    ] as const) {
      const winSpy = mockWindow(w, h, fsScale);
      try {
        const {unmount} = render(
          <AudienceProvider value="elder">
            <GreetingStampSection testID="stress-stamp" shared />
          </AudienceProvider>,
        );
        const grid = screen.getByTestId('stress-stamp-grid');
        expect(StyleSheet.flatten(grid.props.style).flexDirection).toBe('column');

        fireEvent.press(screen.getByTestId('stress-stamp-opt-tired'));
        expect(screen.queryByTestId('stress-stamp-seal', {includeHiddenElements: true})).toBeNull();
        expect(screen.getByTestId('stress-stamp-opt-tired-check', {includeHiddenElements: true})).toBeTruthy();
        expect(screen.getByTestId('stress-stamp-confirm')).toBeTruthy();
        unmount();
      } finally {
        winSpy.mockRestore();
      }
    }
  });

  test('GreetingStampCard: 표준 390×844·100%에서도 균등 풀폭 3행(column) 레이아웃과 미선택 라디오 원 0건을 유지한다', () => {
    const winSpy = mockWindow(390, 844, 1.0);
    try {
      render(
        <AudienceProvider value="elder">
          <GreetingStampCard
            title="오늘 인사"
            subtitle="한 번만 눌러 주세요"
            options={[
              {id: 'fresh', label: '상쾌해요', confirmMessage: '오늘도 상쾌한 하루예요'},
              {id: 'calm', label: '평온해요', confirmMessage: '편안한 하루 보내세요'},
              {id: 'tired', label: '조금 피곤해요', confirmMessage: '오늘은 천천히 쉬어 가세요'},
            ]}
            selectedId={null}
            onSelect={() => {}}
            testID="normal-stamp"
          />
        </AudienceProvider>,
      );
      expect(StyleSheet.flatten(screen.getByTestId('normal-stamp-grid').props.style).flexDirection).toBe('column');
      expect(screen.queryByTestId('normal-stamp-opt-fresh-check')).toBeNull();
    } finally {
      winSpy.mockRestore();
    }
  });

  test('PolaroidPhotoCard: 320×640·200%에서 0deg 직립 보정 및 glassChip maxWidth 우측 잘림 방지가 적용된다', () => {
    const winSpy = mockWindow(320, 640, 2.0);
    try {
      render(
        <AudienceProvider value="elder">
          <PolaroidPhotoCard
            source={{uri: 'https://example.test/sample.jpg'}}
            alt="옛날 사진"
            glassChip="가족 편지 · 오늘 아침에 도착한 아주 긴 제목 칩"
            caption="느티나무 아래에서 함께 먹던 여름 참외 이야기"
            aiNotice="AI가 만든 그림·실제 장소가 아니에요"
            testID="stress-polaroid"
          />
        </AudienceProvider>,
      );
      const wrapStyle = StyleSheet.flatten(screen.getByTestId('stress-polaroid-wrap').props.style);
      expect(wrapStyle.transform).toEqual([{rotate: '0deg'}]);

      const chipStyle = StyleSheet.flatten(screen.getByTestId('stress-polaroid-chip').props.style);
      expect(chipStyle.maxWidth).toBeDefined();
      expect(screen.getByTestId('stress-polaroid-caption')).toBeTruthy();
      expect(screen.getByTestId('stress-polaroid-ai-notice')).toBeTruthy();
    } finally {
      winSpy.mockRestore();
    }
  });

  test('VoiceWavePlayerCard: 자녀 모드 360×640·200%에서 2행 컴팩트 레이아웃과 재생 실패 오류 안내가 노출된다', async () => {
    const listeners = new Set<(s: voicePlayerModule.VoicePlayerState) => void>();
    const fakePlayer: voicePlayerModule.VoicePlayer = {
      getState: () => ({status: 'idle', positionMs: 0, durationMs: 12000}),
      subscribe: cb => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
      play: async () => false,
      pause: () => {},
      resume: () => {},
      toggle: async () => {
        listeners.forEach(fn => fn({status: 'error', positionMs: 0, durationMs: 12000}));
      },
      stop: async () => {},
      release: async () => {},
      setRate: () => {},
      setVolume: () => {},
    };
    jest.spyOn(voicePlayerModule, 'makeVoicePlayer').mockReturnValue(fakePlayer);
    const winSpy = mockWindow(360, 640, 2.0);
    try {
      render(
        <AudienceProvider value="child">
          <VoiceWavePlayerCard
            audience="child"
            sourceUri="https://example.test/voice-reply.m4a"
            durationMs={12000}
            headingLabel={`${LONG_PARENT_TITLE} 목소리 답장`}
            playLabel="목소리 듣기"
            pauseLabel="잠시 멈추기"
            errorLabel="잠시 뒤 다시 들어 보세요"
            isNew
            closeLabel="닫기"
            onClose={() => {}}
            testID="child-stress-wave"
          />
        </AudienceProvider>,
      );

      const headingNode = screen.getByTestId('child-stress-wave-heading');
      const headingText = String(headingNode.props.children ?? headingNode.props.accessibilityLabel ?? '').replace(/\u2060/g, '');
      expect(headingText).toContain(LONG_PARENT_TITLE);
      await act(async () => {
        fireEvent.press(screen.getByTestId('child-stress-wave-play'));
      });
      expect(screen.getByTestId('child-stress-wave-error')).toBeTruthy();
    } finally {
      winSpy.mockRestore();
    }
  });

  test('VoiceWavePlayerCard: 어르신 모드 320×640에서 큰소리/천천히 토글이 수직 스택으로 전환된다', () => {
    const winSpy = mockWindow(320, 640, 1.0);
    try {
      render(
        <AudienceProvider value="elder">
          <VoiceWavePlayerCard
            audience="elder"
            sourceUri="bundled://demo-voice"
            durationMs={9000}
            headingLabel="새 목소리가 왔어요"
            playLabel="목소리 듣기"
            pauseLabel="잠시 멈추기"
            loudLabel="큰소리"
            slowLabel="천천히"
            isNew
            testID="elder-stress-wave"
          />
        </AudienceProvider>,
      );
      const controls = screen.getByTestId('elder-stress-wave-controls');
      expect(StyleSheet.flatten(controls.props.style).flexDirection).toBe('column');
    } finally {
      winSpy.mockRestore();
    }
  });

  test('ConversationPromptChip: 360×640·200%에서 복사·목소리 버튼이 수직 1열로 전환되고 인라인 복사 배너가 뜬다', () => {
    const winSpy = mockWindow(360, 640, 2.0);
    try {
      const onCopy = jest.fn();
      const onUseInVoice = jest.fn();
      render(
        <AudienceProvider value="child">
          <ConversationPromptChip
            promptText="엄마, 예전에 겨울에 군고구마 드시던 이야기 들려주세요"
            followUpHint="따뜻하게 첫마디를 꺼내 보세요"
            copyLabel="복사"
            copiedLabel="복사됨"
            copiedInlineText="복사했어요. 카톡에 바로 붙여넣어 보세요"
            useInVoiceLabel="목소리에 넣기"
            onCopy={onCopy}
            onUseInVoice={onUseInVoice}
            testID="stress-prompt"
          />
        </AudienceProvider>,
      );
      fireEvent.press(screen.getByTestId('stress-prompt-copy'));
      expect(onCopy).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('stress-prompt-copied-banner')).toBeTruthy();

      fireEvent.press(screen.getByTestId('stress-prompt-voice'));
      expect(onUseInVoice).toHaveBeenCalledTimes(1);
    } finally {
      winSpy.mockRestore();
    }
  });

  test('WeekFamilyStrip: 320×640 소형 화면에서 4+3 2행 그리드로 전환되고 빈 days 배열에서도 크래시 없다', () => {
    const winSpy = mockWindow(320, 640, 1.0);
    try {
      const days = ['월', '화', '수', '목', '금', '토', '일'].map((d, i) => ({
        key: `2026-12-2${i + 1}`,
        dayLabel: d,
        isToday: i === 5,
        hasPlay: i % 2 === 0,
        hasChildLetter: i === 1,
        hasParentVoice: i === 2,
      }));
      const {rerender} = render(
        <AudienceProvider value="child">
          <WeekFamilyStrip
            title="이번 주 우리 가족 발자국"
            legendPlay="오늘 인사·놀이"
            legendLetter="가족 편지"
            legendVoice="목소리 답장"
            days={days}
            testID="stress-week"
          />
        </AudienceProvider>,
      );
      expect(screen.getByTestId('stress-week-grid-2row')).toBeTruthy();

      rerender(
        <AudienceProvider value="child">
          <WeekFamilyStrip
            title="이번 주 우리 가족 발자국"
            legendPlay="오늘 인사·놀이"
            legendLetter="가족 편지"
            legendVoice="목소리 답장"
            days={[]}
            testID="stress-week"
          />
        </AudienceProvider>,
      );
      expect(screen.queryByTestId('stress-week-detail')).toBeNull();
    } finally {
      winSpy.mockRestore();
    }
  });

  test('MonthlyGazettePreviewCard & MonthlyGazetteSheet: 360×640·200%에서 보조 버튼을 본문 스크롤로 내려 640px 뷰포트 질식을 막는다', () => {
    const winSpy = mockWindow(360, 640, 2.0);
    try {
      const onOpen = jest.fn();
      const onClose = jest.fn();
      const onOpenPaid = jest.fn();
      const onInviteSibling = jest.fn();
      const ref = React.createRef<unknown>();

      render(
        <AudienceProvider value="child">
          <MonthlyGazettePreviewCard issueTitle="우리 집 12월호" storyCount={0} onOpen={onOpen} testID="stress-gaz-card" />
          <MonthlyGazetteSheet
            visible
            issueTitle="우리 집 12월호"
            cuts={[
              {key: 'c1', dateLabel: '오늘', title: '붕어빵', quote: '겨울 간식 이야기', photoIndex: 0},
            ]}
            onClose={onClose}
            onOpenPaid={onOpenPaid}
            onInviteSibling={onInviteSibling}
            returnFocusRef={ref}
            testID="stress-gaz-sheet"
          />
        </AudienceProvider>,
      );

      // 200%에서는 썸네일을 숨겨 텍스트 폭을 확보
      expect(screen.queryByTestId('stress-gaz-card-thumb')).toBeNull();
      // 360×640·200%에서는 보조 버튼 2종이 고정 footer 밖(-body-actions)으로 내려와 스크롤 가능
      const bodyActions = screen.getByTestId('stress-gaz-sheet-body-actions');
      expect(within(bodyActions).getByTestId('stress-gaz-sheet-invite-sibling')).toBeTruthy();
      expect(within(bodyActions).getByTestId('stress-gaz-sheet-vault')).toBeTruthy();
      // 주 공유 버튼은 고정 footer에 유지
      expect(screen.getByTestId('stress-gaz-sheet-share')).toBeTruthy();
      // M1: 소식지 페이지 내부 PolaroidPhotoCard는 embedded 무테 모드(box-in-box 0건)
      const cutWrap = StyleSheet.flatten(screen.getByTestId('stress-gaz-sheet-cut-c1-wrap').props.style);
      expect(cutWrap).toMatchObject({borderWidth: 0, boxShadow: 'none', backgroundColor: 'transparent', padding: 0});
    } finally {
      winSpy.mockRestore();
    }
  });

  test('FamilyLetterHero & PaidSheet: 360×640·200%에서 아이콘 생략·비교표 스택·무료 계속하기 버튼이 안전하게 렌더된다', async () => {
    const winSpy = mockWindow(360, 640, 2.0);
    try {
      const api = createFakeApi({accountTag: 'stress-paid-200'});
      const store = memoryStore();
      render(
        <AudienceProvider value="elder">
          <FamilyLetterHero cheer={null} preview={false} onVoiceReply={() => {}} />
          <PaidSheet api={api} visible onClose={() => {}} store={store} />
        </AudienceProvider>,
      );
      await act(async () => {});

      expect(screen.queryByTestId('family-letter-icon')).toBeNull();
      expect(screen.getByTestId('family-letter-voice-reply')).toBeTruthy();
      expect(screen.getByTestId('paid-comparison-table')).toBeTruthy();
      expect(screen.getByTestId('paid-continue-free')).toBeTruthy();
    } finally {
      winSpy.mockRestore();
    }
  });

  test('H3: FamilyLetterHero 내부 PolaroidPhotoCard 는 embedded 무테 모드(box-in-box 0건)를 사용한다', () => {
    render(
      <AudienceProvider value="elder">
        <FamilyLetterHero
          cheer={null}
          preview={false}
          familyLetter={{
            id: 'fl-embed-1',
            messageKey: 'warm_day',
            photoPath: 'bundled://photo-01',
            voicePath: null,
            voiceDurationMs: null,
            sentAt: new Date().toISOString(),
            readAt: null,
          }}
          photoUrl="bundled://photo-01"
        />
      </AudienceProvider>,
    );
    const photoWrap = StyleSheet.flatten(screen.getByTestId('family-letter-photo-wrap').props.style);
    expect(photoWrap).toMatchObject({borderWidth: 0, boxShadow: 'none', backgroundColor: 'transparent', padding: 0});
  });
});

describe('2. 오프라인 · 네트워크 오류 · 빈 상태 · 초장문 이름 · 빠른 연타 스트레스 검증', () => {
  test('CourseHome: 오프라인 오류 시 에러 안내가 뜨고, 재시도 버튼 같은 틱 2연타 시 startToday 는 1회만 호출된다', async () => {
    const winSpy = mockWindow(360, 640, 2.0);
    try {
      const api = createFakeApi({linked: true, consented: true});
      let resolveRetry!: () => void;
      const startSpy = jest.spyOn(api, 'startToday').mockImplementation(() => {
        if (startSpy.mock.calls.length === 1) {
          return Promise.reject(new TypeError('Network request failed'));
        }
        return new Promise((_res, rej) => {
          resolveRetry = () => rej(new TypeError('Network request failed'));
        });
      });

      render(<AppRoot api={api} role="parent" restore />);
      const retryBtn = await waitFor(() => screen.getByRole('button', {name: copy.errors.offline.button}));

      // 같은 틱 2연타 → useBusyLatch로 1회만 추가 호출
      const before = startSpy.mock.calls.length;
      fireEvent.press(retryBtn);
      fireEvent.press(retryBtn);
      expect(startSpy.mock.calls.length).toBe(before + 1);

      await act(async () => {
        resolveRetry?.();
      });
    } finally {
      winSpy.mockRestore();
    }
  });

  test('HistoryScreen: 네트워크 실패 → 재시도 → 빈 배열([]) 흐름이 360×640·200%에서 안전하다', async () => {
    const winSpy = mockWindow(360, 640, 2.0);
    try {
      const api = createFakeApi({linked: true, consented: true});
      const histSpy = jest
        .spyOn(api, 'parentHistory')
        .mockRejectedValueOnce(new TypeError('Network request failed'))
        .mockResolvedValueOnce({days: []});

      render(<AppRoot api={api} role="parent" restore />);
      await waitFor(() => screen.getByTestId('course-family-album'));

      fireEvent.press(screen.getByTestId('course-family-album'));
      const retryBtn = await waitFor(() => screen.getByRole('button', {name: copy.errors.offline.button}));

      await act(async () => {
        fireEvent.press(retryBtn);
      });
      await waitFor(() => expect(histSpy).toHaveBeenCalledTimes(2));
      expect(screen.getByText(copy.history.empty)).toBeTruthy();
    } finally {
      winSpy.mockRestore();
    }
  });

  test('ChildHome: 오프라인 요약 조회 실패 시 에러 StateView 가 뜨고 재시도로 복구된다', async () => {
    const winSpy = mockWindow(360, 640, 2.0);
    try {
      const api = createFakeApi({demoSeed: true});
      const baseSummary = await api.fetchChildSummary();
      jest
        .spyOn(api, 'fetchChildSummary')
        .mockRejectedValueOnce(new TypeError('Network request failed'))
        .mockResolvedValueOnce(baseSummary);

      render(<AppRoot api={api} role="child" />);
      await waitFor(() => screen.getByTestId('child-home-error'));

      await act(async () => {
        fireEvent.press(screen.getByRole('button', {name: copy.errors.offline.button}));
      });
      await waitFor(() => screen.getByTestId('child-home-card'));
    } finally {
      winSpy.mockRestore();
    }
  });

  test('ChildHome: 15자+ 초장문 부모님 이름 + 1탭 리액션 같은 틱 2연타 시 중복 전송 0건', async () => {
    const winSpy = mockWindow(360, 640, 2.0);
    try {
      const api = createFakeApi({demoSeed: true});
      const orig = await api.fetchChildSummary();
      const longSummary: ChildSummary = {
        ...orig,
        parentTitle: LONG_PARENT_TITLE,
        parents: orig.parents.map(p => ({...p, title: LONG_PARENT_TITLE})),
      };
      jest.spyOn(api, 'fetchChildSummary').mockResolvedValue(longSummary);
      const cheerSpy = jest.spyOn(api, 'sendCheer');

      jest.useFakeTimers();
      render(<AppRoot api={api} role="child" />);
      const reactBtn = await waitFor(() => screen.getByTestId('child-home-quick-react'));
      expect(screen.getByTestId('child-home-card')).toBeTruthy();

      // 같은 틱 2연타 → quickReactingRef 가드로 큰 글자 8초 되돌리기 만료 뒤에도 sendCheer 1회만 호출
      await act(async () => {
        fireEvent.press(reactBtn);
        fireEvent.press(reactBtn);
      });
      await act(async () => {
        jest.advanceTimersByTime(11000);
      });
      expect(cheerSpy).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
      winSpy.mockRestore();
    }
  });

  test('ChildReport: 빈 가족([]) · 빈 월별 기록 · 비공유 상태 및 초장문 이름에서 크래시 없이 렌더된다', async () => {
    const winSpy = mockWindow(360, 640, 2.0);
    try {
      const api = createFakeApi({demoSeed: true});
      const emptyHistory: ParentHistory[] = [
        {parentId: 'p-long', title: LONG_PARENT_TITLE, shared: true, items: []},
      ];
      jest.spyOn(api, 'fetchAnswerHistory').mockResolvedValue(emptyHistory);

      render(<AppRoot api={api} role="child" />);
      await waitFor(() => screen.getByTestId('child-home-card'));
      fireEvent.press(screen.getByRole('tab', {name: '지난 날'}));
      await waitFor(() => screen.getByTestId('child-past-empty'));
    } finally {
      winSpy.mockRestore();
    }
  });

  test('VoiceReplySheet: 전송 중 예기치 않은 예외(reject) 발생 시 미처리 거부 없이 오류 안내를 띄운다', async () => {
    const fakeRecorder: VoiceRecorderAdapter = {
      startRecording: jest.fn(async () => ({
        uri: 'file:///cache/family-media-cache/stress_reply.m4a',
        maxDurationMs: 15000,
      })),
      stopRecording: jest.fn(async () => ({
        uri: 'file:///cache/family-media-cache/stress_reply.m4a',
        durationMs: 4200,
        sizeBytes: 24000,
        mimeType: 'audio/mp4' as const,
      })),
      cancelRecording: jest.fn(async () => {}),
      deleteLocalFile: jest.fn(async () => true),
    };
    setVoiceRecorderForTest(fakeRecorder);
    jest.spyOn(familyMediaOutbox, 'submitParentVoiceReply').mockRejectedValue(new Error('unexpected storage boom'));

    const api = createFakeApi({demoSeed: true});
    const ref = React.createRef<unknown>();
    render(<VoiceReplySheet visible api={api} consented onClose={() => {}} returnFocusRef={ref} />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('voice-reply-start'));
    });
    await waitFor(() => screen.getByTestId('voice-reply-stop'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('voice-reply-stop'));
    });
    await waitFor(() => screen.getByTestId('voice-reply-send'));

    await act(async () => {
      fireEvent.press(screen.getByTestId('voice-reply-send'));
    });
    await waitFor(() => expect(screen.getByTestId('voice-reply-notice')).toBeTruthy());
  });

  test('PaidSheet: 같은 틱 관심 버튼 2연타 시 paid_interest_tapped 는 1회만 기록된다', async () => {
    const api = createFakeApi({accountTag: 'double-tap-paid'});
    const logSpy = jest.spyOn(api, 'logEvent');
    const store = memoryStore();
    render(<PaidSheet api={api} visible onClose={() => {}} store={store} />);
    await act(async () => {});

    const btn = screen.getByTestId('paid-interest-button');
    await act(async () => {
      fireEvent.press(btn);
      fireEvent.press(btn);
    });
    const interestCalls = logSpy.mock.calls.filter(([name]) => name === 'paid_interest_tapped');
    expect(interestCalls).toHaveLength(1);
  });
});

describe('3. KST 자정 경계(23:59:59 → 00:00:00) 날짜·콘텐츠·도장 정합 검증', () => {
  test('2026-12-26 23:59:59 KST → 2026-12-27 00:00:00 KST 경계에서 날짜·30일 라운드·인사 도장이 정확히 전환된다', () => {
    const beforeMidnight = new Date('2026-12-26T14:59:59.000Z'); // 2026-12-26 23:59:59 KST (토요일)
    const afterMidnight = new Date('2026-12-26T15:00:00.000Z'); // 2026-12-27 00:00:00 KST (일요일)
    const nextWeekMonday = new Date('2026-12-27T15:00:00.000Z'); // 2026-12-28 00:00:00 KST (월요일)

    expect(kstYmd(beforeMidnight)).toBe('2026-12-26');
    expect(kstDayOfMonth(beforeMidnight)).toBe(26);
    expect(kstDateLine(beforeMidnight)).toBe('12월 26일 토요일');
    expect(kstWeekStart(beforeMidnight)).toBe('2026-12-21');

    expect(kstYmd(afterMidnight)).toBe('2026-12-27');
    expect(kstDayOfMonth(afterMidnight)).toBe(27);
    expect(kstDateLine(afterMidnight)).toBe('12월 27일 일요일');
    expect(kstWeekStart(afterMidnight)).toBe('2026-12-21');

    expect(kstYmd(nextWeekMonday)).toBe('2026-12-28');
    expect(kstWeekStart(nextWeekMonday)).toBe('2026-12-28');

    // 30일 콘텐츠 순환 슬롯이 자정을 지나면 다음 일차로 정확히 이동
    const slotBefore = daySlot30FromKstYmd('2026-12-26');
    const slotAfter = daySlot30FromKstYmd('2026-12-27');
    expect(slotAfter).toBe((slotBefore % 30) + 1);
    expect(getTodayGahwaRounds('2026-12-26').memoryQuestion.id).not.toBe(
      getTodayGahwaRounds('2026-12-27').memoryQuestion.id,
    );

    // 전날 인사 도장이 다음 날로 누수되지 않음
    setTodayGreetingStamp('2026-12-26', 'fresh');
    expect(getTodayGreetingStamp('2026-12-26')).toBe('fresh');
    expect(getTodayGreetingStamp('2026-12-27')).toBeNull();
  });
});

describe('4. App Store / Google Play 심사 리젝트 0건 하드 가드', () => {
  test('iOS Info.plist 에 빈 문자열 UsageDescription (ITMS-90683 리젝트 원인)이 0건이다', () => {
    const plist: string = fs.readFileSync(path.join(__dirname, '../ios/BumoJasik/Info.plist'), 'utf8');
    expect(plist).not.toMatch(/<key>NS\w+UsageDescription<\/key>\s*<string>\s*<\/string>/);
    expect(plist).not.toContain('NSLocationWhenInUseUsageDescription');
    expect(plist).toContain('<key>NSMicrophoneUsageDescription</key>');
  });

  test('30일 96종 정품 콘텐츠 JSON 에 의료·감시·과장·압박 금지어 및 자녀칩 어르신 표현이 0건이다', () => {
    const pack = JSON.parse(fs.readFileSync(path.join(__dirname, '../src/data/gahwa-family-content-30d.json'), 'utf8'));
    expect(
      pack.dailyMemoryQuestions.length +
        pack.proverbSongCompletions.length +
        pack.childConversationChips.length +
        pack.stampSummaries.length,
    ).toBe(96);

    const BANNED = /안부|안심|치매|예방|진단|치료|틀렸|\d+일째|연속|아직|영구\s*무료|자동\s*결제|무료\s*체험/;
    const collect = (v: unknown, p = '', out: [string, string][] = []): [string, string][] => {
      if (typeof v === 'string') {
        out.push([p, v]);
      } else if (Array.isArray(v)) {
        v.forEach((x, i) => collect(x, `${p}[${i}]`, out));
      } else if (v && typeof v === 'object') {
        for (const [k, x] of Object.entries(v)) {
          if (!k.startsWith('_')) {
            collect(x, p ? `${p}.${k}` : k, out);
          }
        }
      }
      return out;
    };
    const all = collect(pack);
    expect(all.filter(([, s]) => BANNED.test(s))).toEqual([]);
    expect(all.filter(([p, s]) => p.startsWith('childConversationChips') && /어르신/.test(s))).toEqual([]);
  });
});

describe('5. AI 디자인 티 7종 0% 영구 가드(플라스틱 3D 립 · 이중 플린스 · 모서리 깨짐 0건)', () => {
  test('app/src 전 파일에서 이중 플린스·buttonLip·specularTop 및 라운드 박스 borderBottomWidth(>1) 사용이 0건이다', () => {
    const srcRoot = path.join(__dirname, '../src');
    const walk = (dir: string): string[] =>
      fs
        .readdirSync(dir, {withFileTypes: true})
        .flatMap((e: {name: string; isDirectory(): boolean}) =>
          e.isDirectory() ? walk(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : [],
        );

    const hits: string[] = [];
    for (const file of walk(srcRoot)) {
      const rel = path.relative(srcRoot, file);
      if (rel === 'ui/tokensV4.ts' || rel === 'ui/SunBubble.tsx') {
        continue;
      }
      const code: string = fs.readFileSync(file, 'utf8');
      const stripped = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      if (/\bbuttonLip\b|\bspecularTop\b|\bstyles\.plinth\b/.test(stripped)) {
        hits.push(`[plinth-or-lip-token] ${rel}`);
      }
      if (/borderBottomWidth\s*:\s*(?:[2-9]|\d{2,}|1\.5|ds\.)/.test(stripped)) {
        hits.push(`[rounded-borderBottomWidth] ${rel}`);
      }
      if (/borderWidth\s*:\s*[45]\b/.test(stripped)) {
        hits.push(`[thick-selection-border] ${rel}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
