/**
 * 가화만사성 v5.0 스트레스 0% 두뇌 놀이 3종 컴포넌트 (BrainJoyGames).
 * - 오답 시 빨간 X / "틀렸습니다" / 점수 감점 0% → 따뜻한 유머 힌트 제공.
 * - 정답 시 SVG 꽃 개화 축하(Reanimated 스프링) + 칭찬 보이스(.m4a) 재생.
 * - 하루 소프트 상한 3게임 달성 시 부담 없이 마무리 인사.
 * - Dynamic Island / Home Indicator SafeArea 대응 및 전 버튼 >= 56dp.
 */
import React, {useMemo, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, {Circle} from 'react-native-svg';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {useSafeInsetsOptional} from '../../ui/safeInsets';
import {
  BRAIN_JOY_GAMES,
  DAILY_GAME_SOFT_CAP,
  type BrainJoyGameItem,
} from '../games/gameData';
import {playResolvedVoice, resolveVoicePlayback} from '../voice/voiceAdapter';

export interface BrainJoyGamesProps {
  readonly games?: readonly BrainJoyGameItem[];
  readonly dailyCap?: number;
  readonly onSessionComplete?: (completedCount: number) => void;
}

function BloomingFlowerSvg() {
  return (
    <Svg
      testID="brain-game-bloom-svg"
      width={72}
      height={72}
      viewBox="0 0 72 72"
      accessible
      accessibilityLabel="꽃이 피어나는 축하 그림">
      <Circle cx={36} cy={18} r={12} fill={GHDS_COLORS.hanji.accentWarmDot} />
      <Circle cx={52} cy={30} r={12} fill={GHDS_COLORS.hanji.voiceAmberEmphasis} />
      <Circle cx={46} cy={50} r={12} fill={GHDS_COLORS.hanji.accentWarmDot} />
      <Circle cx={26} cy={50} r={12} fill={GHDS_COLORS.hanji.voiceAmberEmphasis} />
      <Circle cx={20} cy={30} r={12} fill={GHDS_COLORS.hanji.accentWarmDot} />
      <Circle cx={36} cy={36} r={11} fill={GHDS_COLORS.hanji.accentPrimary} />
    </Svg>
  );
}

export function BrainJoyGames({
  games = BRAIN_JOY_GAMES,
  dailyCap = DAILY_GAME_SOFT_CAP,
  onSessionComplete,
}: BrainJoyGamesProps) {
  const insets = useSafeInsetsOptional();
  const sessionList = useMemo(
    () => games.slice(0, Math.max(1, dailyCap)),
    [dailyCap, games],
  );
  const [index, setIndex] = useState(0);
  const [solved, setSolved] = useState(false);
  const [showWarmHint, setShowWarmHint] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);
  const [sessionFinished, setSessionFinished] = useState(false);

  const bloomScale = useSharedValue(0.6);

  const animatedBloomStyle = useAnimatedStyle(() => ({
    transform: [{scale: bloomScale.value}],
  }));

  const current = sessionList[index];

  const handleSelectChoice = (choiceId: string) => {
    if (!current || solved) {
      return;
    }
    if (choiceId === current.correctChoiceId) {
      setShowWarmHint(false);
      setSolved(true);
      setCompletedCount(prev => prev + 1);
      bloomScale.value = 0.6;
      bloomScale.value = withSpring(1, {damping: 14, stiffness: 160});

      const payload = resolveVoicePlayback({
        bundledAssetUri: current.praiseAudioUri,
        text: current.praiseText,
      });
      playResolvedVoice(payload).catch(() => {});
    } else {
      setShowWarmHint(true);
    }
  };

  const handleNext = () => {
    if (index + 1 >= sessionList.length) {
      setSessionFinished(true);
      onSessionComplete?.(completedCount);
      return;
    }
    setIndex(prev => prev + 1);
    setSolved(false);
    setShowWarmHint(false);
    bloomScale.value = 0.6;
  };

  if (sessionFinished || !current) {
    return (
      <View
        testID="brain-game-daily-cap-banner"
        style={[
          styles.card,
          {
            paddingTop: Math.max(GHDS_SPACING.s5, insets.top > 0 ? GHDS_SPACING.s4 : GHDS_SPACING.s5),
            paddingBottom: Math.max(GHDS_SPACING.s5, insets.bottom + GHDS_SPACING.s3),
          },
        ]}>
        <View style={styles.bloomWrap}>
          <BloomingFlowerSvg />
        </View>
        <Text style={styles.finishTitle}>오늘의 즐거운 놀이 세 가지를 다 마치셨어요</Text>
        <Text style={styles.finishBody}>
          쉬엄쉬엄 웃으며 함께해 주셔서 기뻐요. 내일 또 정겨운 이야기로 찾아올게요
        </Text>
      </View>
    );
  }

  return (
    <View
      testID="brain-joy-games-root"
      style={[
        styles.card,
        {
          paddingTop: Math.max(GHDS_SPACING.s5, insets.top > 0 ? GHDS_SPACING.s4 : GHDS_SPACING.s5),
          paddingBottom: Math.max(GHDS_SPACING.s5, insets.bottom + GHDS_SPACING.s3),
        },
      ]}>
      <View style={styles.headerRow}>
        <View style={styles.kindChip}>
          <Text style={styles.kindChipText}>{current.kindLabel}</Text>
        </View>
        <Text style={styles.progressText}>
          {`${index + 1} / ${sessionList.length}`}
        </Text>
      </View>

      <Text style={styles.promptText}>{current.prompt}</Text>
      <Text style={styles.sourceNote}>{current.sourceNote}</Text>

      <View style={styles.choicesStack}>
        {current.choices.map(choice => {
          const isCorrectChoice = solved && choice.id === current.correctChoiceId;
          return (
            <Pressable
              key={choice.id}
              testID={`brain-game-choice-${choice.id}`}
              accessibilityRole="button"
              accessibilityLabel={choice.label}
              onPress={() => handleSelectChoice(choice.id)}
              style={[
                styles.choiceBtn,
                isCorrectChoice ? styles.choiceBtnCorrect : null,
              ]}>
              <Text
                style={[
                  styles.choiceBtnText,
                  isCorrectChoice ? styles.choiceBtnTextCorrect : null,
                ]}>
                {choice.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {showWarmHint && !solved ? (
        <View testID="brain-game-warm-hint" style={styles.hintBox}>
          <Text style={styles.hintTitle}>살짝 힌트를 드릴게요</Text>
          <Text style={styles.hintText}>{current.warmHint}</Text>
        </View>
      ) : null}

      {solved ? (
        <View testID="brain-game-success-box" style={styles.successBox}>
          <Animated.View style={[styles.bloomWrap, animatedBloomStyle]}>
            <BloomingFlowerSvg />
          </Animated.View>
          <Text style={styles.praiseText}>{current.praiseText}</Text>
          <Pressable
            testID="brain-game-next-btn"
            accessibilityRole="button"
            accessibilityLabel={
              index + 1 >= sessionList.length ? '오늘 놀이 마무리하기' : '다음 놀이로 넘어가기'
            }
            onPress={handleNext}
            style={styles.nextBtn}>
            <Text style={styles.nextBtnText}>
              {index + 1 >= sessionList.length ? '오늘 놀이 마무리하기' : '다음 놀이 해보기'}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.sheet,
    paddingHorizontal: GHDS_SPACING.s5,
    gap: GHDS_SPACING.s35,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
  },
  kindChip: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    paddingHorizontal: GHDS_SPACING.s3,
    paddingVertical: GHDS_SPACING.s2,
    borderRadius: GHDS_RADIUS.capsule,
  },
  kindChipText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 16,
    fontWeight: '700',
  },
  progressText: {
    color: GHDS_COLORS.hanji.textSecondary,
    fontSize: 17,
    fontWeight: '700',
  },
  promptText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 32,
  },
  sourceNote: {
    color: GHDS_COLORS.hanji.textSecondary,
    fontSize: 15,
    lineHeight: 22,
  },
  choicesStack: {
    gap: GHDS_SPACING.s3,
  },
  choiceBtn: {
    minHeight: 58,
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.tile,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  choiceBtnCorrect: {
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
  },
  choiceBtnText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },
  choiceBtnTextCorrect: {
    color: GHDS_COLORS.hanji.textOnAccent,
  },
  hintBox: {
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s4,
    gap: GHDS_SPACING.s1,
  },
  hintTitle: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 18,
    fontWeight: '700',
  },
  hintText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 18,
    lineHeight: 26,
  },
  successBox: {
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s4,
    gap: GHDS_SPACING.s3,
    alignItems: 'center',
  },
  bloomWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  praiseText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 19,
    fontWeight: '700',
    lineHeight: 28,
    textAlign: 'center',
  },
  nextBtn: {
    minHeight: 58,
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  nextBtnText: {
    color: GHDS_COLORS.hanji.textOnAccent,
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },
  finishTitle: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 32,
  },
  finishBody: {
    color: GHDS_COLORS.hanji.textSecondary,
    fontSize: 18,
    lineHeight: 28,
    textAlign: 'center',
  },
});
