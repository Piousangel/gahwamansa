import React, {useState} from 'react';
import {StyleSheet, View} from 'react-native';
import {STAGE_A_PHOTOS} from '../../data/stageADemoData';
import {
  getQuestionByWeek,
  LIFE_STORY_CHAPTERS,
  SUNDAY_LIFE_QUESTIONS_52,
  type LifeStoryChapterId,
} from '../../data/sundayLifeQuestions52';
import {PERMANENT_FAMILY_PROMISES} from '../../shared/familyPromises';
import {
  StageAButton,
  StageACard,
  StageAPhoto,
  StageAScreen,
  StageAText,
  StageATouchChip,
  StageAWaveform,
} from '../../ui/stageA/Primitives';

export type InterviewRecordState = 'idle' | 'recording' | 'recorded' | 'saved';

export interface SundayInterviewProps {
  readonly initialWeek?: number;
  readonly initialRecordState?: InterviewRecordState;
  readonly initialDurationSec?: number;
  readonly onBack?: () => void;
  readonly onOpenArchive?: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * 매주 일요일 1분 구술 인생 인터뷰 (FAMILY-ARCHIVE-BIBLE.md §1.2 해자 2 · 제4장 52선 직연동).
 * - 전 가족 평생 무료, 실제 녹음 상한 3:00 개방.
 * - 부모 화면 타자 부담 0%: "자녀가 오타를 다듬어 드려요 · 영구 보관".
 */
export function SundayInterviewScreen({
  initialWeek = 1,
  initialRecordState = 'recorded',
  initialDurationSec = 48,
  onBack,
  onOpenArchive,
}: SundayInterviewProps) {
  const [week, setWeek] = useState(Math.max(1, Math.min(SUNDAY_LIFE_QUESTIONS_52.length, initialWeek)));
  const [recordState, setRecordState] = useState<InterviewRecordState>(initialRecordState);
  const [durationSec, setDurationSec] = useState(initialDurationSec);
  const [playing, setPlaying] = useState(false);

  const currentQuestion = getQuestionByWeek(week);
  const promiseLifetime = PERMANENT_FAMILY_PROMISES[0];

  const handleSelectChapter = (chapterId: LifeStoryChapterId) => {
    const chapter = LIFE_STORY_CHAPTERS.find(ch => ch.id === chapterId);
    if (chapter) {
      setWeek(chapter.weekRange[0]);
      setPlaying(false);
    }
  };

  const handlePrevWeek = () => {
    setPlaying(false);
    setWeek(w => (w <= 1 ? SUNDAY_LIFE_QUESTIONS_52.length : w - 1));
  };

  const handleNextWeek = () => {
    setPlaying(false);
    setWeek(w => (w >= SUNDAY_LIFE_QUESTIONS_52.length ? 1 : w + 1));
  };

  const header = (
    <View style={styles.topBar}>
      <StageAButton
        testID="sunday-back-btn"
        label="액자로"
        icon="chevronLeft"
        variant="paper"
        minHeight={52}
        elder
        onPress={onBack}
        style={styles.topBtn}
      />
      <StageAButton
        testID="sunday-archive-btn"
        label="지난 기록"
        trailingIcon="chevronRight"
        variant="sage"
        minHeight={52}
        elder
        onPress={onOpenArchive}
        style={styles.topBtn}
      />
    </View>
  );

  return (
    <StageAScreen testID="parent-sunday-interview" header={header} contentPadding={18} gap={14}>
      <View style={styles.chapterBlock}>
        <StageAText role="elderLabel" tone="pine" testID="sunday-chapter-heading">
          {`일요일 인생 이야기 · ${week} / ${SUNDAY_LIFE_QUESTIONS_52.length}주`}
        </StageAText>
        <View style={styles.chapterGrid}>
          {LIFE_STORY_CHAPTERS.map(ch => (
            <StageATouchChip
              key={ch.id}
              testID={`sunday-chapter-${ch.id}`}
              label={ch.seasonLabel}
              selected={currentQuestion.chapterId === ch.id}
              minHeight={52}
              elder
              onPress={() => handleSelectChapter(ch.id)}
              style={styles.chapterCell}
            />
          ))}
        </View>
      </View>

      <StageAPhoto
        testID="sunday-editorial-photo"
        source={STAGE_A_PHOTOS.sundayMorningTeacup}
        aspectRatio={16 / 9}
        accessibilityLabel="따뜻한 일요일 아침 찻잔이 놓인 고요한 식탁 사진"
      />

      <StageACard tone="white" padding={18} gap={12} testID="sunday-question-card">
        <StageAText role="elderBody" tone="pine">
          {currentQuestion.chapter}
        </StageAText>
        <StageAText role="elderQuestion" tone="primary" testID="sunday-question-text">
          {currentQuestion.parentQuestion}
        </StageAText>
        <StageAText role="elderBody" tone="muted" testID="sunday-question-hint">
          {`떠올려 보기 · ${currentQuestion.hint}`}
        </StageAText>
        <View style={styles.weekNavRow}>
          <StageAButton
            testID="sunday-prev-week"
            label="이전 질문"
            icon="chevronLeft"
            variant="paper"
            minHeight={52}
            elder
            onPress={handlePrevWeek}
            style={styles.weekNavBtn}
          />
          <StageAButton
            testID="sunday-next-week"
            label="다른 질문"
            trailingIcon="chevronRight"
            variant="paper"
            minHeight={52}
            elder
            onPress={handleNextWeek}
            style={styles.weekNavBtn}
          />
        </View>
      </StageACard>

      <StageACard
        tone={recordState === 'recording' ? 'recordSoft' : 'sage'}
        padding={18}
        gap={12}
        testID="sunday-recorder-card">
        <View style={styles.recorderTopRow}>
          <StageAText role="elderLabel" tone={recordState === 'recording' ? 'record' : 'pine'}>
            {recordState === 'recording'
              ? '이야기를 듣고 있어요'
              : recordState === 'saved'
                ? '가족 책자에 영구 보관됐어요'
                : '전 가족 평생 무료 녹음'}
          </StageAText>
          <StageAText role="elderCounter" tone="walnut" testID="sunday-timer">
            {`${formatDuration(durationSec)} / 3:00`}
          </StageAText>
        </View>

        <StageAWaveform
          active={recordState === 'recording' || playing}
          tone={recordState === 'recording' ? 'record' : 'pine'}
        />

        <StageAText role="elderBody" tone="muted" testID="sunday-reassure">
          자녀가 오타를 다듬어 드려요 · 영구 보관
        </StageAText>

        {recordState === 'idle' ? (
          <StageAButton
            testID="sunday-start-record"
            label="이야기 녹음 시작"
            icon="mic"
            variant="pine"
            minHeight={64}
            elder
            onPress={() => {
              setDurationSec(48);
              setRecordState('recording');
            }}
          />
        ) : null}

        {recordState === 'recording' ? (
          <StageAButton
            testID="sunday-stop-record"
            label="이야기 마침"
            icon="check"
            variant="record"
            minHeight={64}
            elder
            onPress={() => setRecordState('recorded')}
          />
        ) : null}

        {recordState === 'recorded' ? (
          <View style={styles.actionStack}>
            <View style={styles.twoColRow}>
              <StageAButton
                testID="sunday-listen-btn"
                label={playing ? '멈추기' : '목소리 듣기'}
                icon={playing ? 'pause' : 'volume'}
                variant="paper"
                minHeight={58}
                elder
                onPress={() => setPlaying(v => !v)}
                style={styles.weekNavBtn}
              />
              <StageAButton
                testID="sunday-retry-btn"
                label="다시 말하기"
                icon="rotateCcw"
                variant="paper"
                minHeight={58}
                elder
                onPress={() => {
                  setPlaying(false);
                  setRecordState('recording');
                }}
                style={styles.weekNavBtn}
              />
            </View>
            <StageAButton
              testID="sunday-save-btn"
              label="영구 보관하기"
              icon="check"
              variant="pine"
              minHeight={64}
              elder
              onPress={() => {
                setPlaying(false);
                setRecordState('saved');
              }}
            />
          </View>
        ) : null}

        {recordState === 'saved' ? (
          <StageAButton
            testID="sunday-record-another"
            label="이야기 더 보태기"
            icon="mic"
            variant="outline"
            minHeight={58}
            elder
            onPress={() => setRecordState('recording')}
          />
        ) : null}

        <StageAText role="elderBody" tone="pine">
          {promiseLifetime.shortBadge}
        </StageAText>
      </StageACard>
    </StageAScreen>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  topBtn: {paddingHorizontal: 14},
  chapterBlock: {gap: 10},
  chapterGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chapterCell: {
    width: '48%',
    flexGrow: 1,
  },
  weekNavRow: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 4,
  },
  weekNavBtn: {flex: 1, paddingHorizontal: 10},
  recorderTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  actionStack: {gap: 10},
  twoColRow: {flexDirection: 'row', gap: 10},
});
