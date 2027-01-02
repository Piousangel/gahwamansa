/**
 * 가화만사성 v5.0 스트레스 0% 두뇌 놀이 3종 컴포넌트 (BrainJoyGames).
 * - 오답 시 빨간 X / "틀렸습니다" / 점수 감점 / 부정음 0% → 다정한 유머 힌트만 제공.
 * - 정답 시 화면 위로 부드럽게 흩날리는 따뜻한 한지 꽃잎 & 금빛 광채 축하 애니메이션 +
 *   SVG 꽃 개화 + praise_01..06.m4a 칭찬 보이스 + 음성 출처 배지 & 12바 파형 재생.
 * - 원형 마커 56dp 직경 + 정답 짙은 쑥색 #3B4A34.
 * - 70~80년대 한지풍 겨울 부엌 아궁이·창문 선반·소반 밥상 SVG 일러스트.
 * - 일일 3게임 소프트 상한 날짜 키 영속화.
 */
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AccessibilityInfo,
  Image,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {Circle, Ellipse, G, Line, Path, Rect} from 'react-native-svg';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {triggerTactileHaptic} from '../../ui/haptic';
import {useSafeInsetsOptional} from '../../ui/safeInsets';
import {
  defaultCheckinStorage,
  formatDateKey,
  type CheckinStorage,
} from '../checkin/dailyCheckin';
import {
  getWatercolorAssetById,
  type HanjiWatercolorAssetId,
} from '../content/hanjiWatercolorRegistry';
import {
  BRAIN_JOY_GAMES,
  DAILY_GAME_SOFT_CAP,
  MARKET_BASKET_COUNT_GAMES,
  buildDailyEmpathyBrainGames,
  type BrainJoyGameItem,
} from '../games/gameData';
import {
  createPetalCelebrationPlan,
  type CelebrationPetalSpec,
} from '../motion/petalCelebration';
import {
  playResolvedVoice,
  resolveDynamicSeniorVoice,
  resolveVoicePlayback,
  type VoiceBadgeMeta,
} from '../voice/voiceAdapter';
import {getVoicePackClipByEntryId} from '../voice/voicePackRegistry';
import {KoText as Text} from './KoText';
import {VoiceSourceBadge} from './VoiceSourceBadge';
import {VoiceWaveform12Bar} from './VoiceWaveform12Bar';

export const BRAIN_GAME_SOLVED_MARKER_BG = '#3B4A34' as const;
export const BRAIN_GAME_MARKER_DIAMETER = 56 as const;

export interface BrainJoyGamesProps {
  readonly games?: readonly BrainJoyGameItem[];
  readonly dailyCap?: number;
  readonly date?: Date;
  readonly storage?: CheckinStorage;
  readonly applySafeArea?: boolean;
  readonly onSessionComplete?: (completedCount: number) => void;
}

const DAILY_CAP_STORAGE_PREFIX = 'gahwa:v5:brain_joy_done:';

function DriftingHanjiPetal({spec}: {readonly spec: CelebrationPetalSpec}) {
  const ty = useSharedValue(-16);
  const tx = useSharedValue(0);
  const rot = useSharedValue(0);
  const op = useSharedValue(0);

  useEffect(() => {
    op.value = withDelay(
      spec.delayMs,
      withTiming(spec.maxOpacity, {duration: 240, easing: Easing.out(Easing.quad)}),
    );
    ty.value = withDelay(
      spec.delayMs,
      withTiming(spec.fallDistancePx, {
        duration: spec.durationMs,
        easing: Easing.out(Easing.cubic),
      }),
    );
    tx.value = withDelay(
      spec.delayMs,
      withTiming(spec.swayAmplitudePx * spec.swayDirection, {
        duration: spec.durationMs,
        easing: Easing.inOut(Easing.sin),
      }),
    );
    rot.value = withDelay(
      spec.delayMs,
      withTiming(spec.maxRotationDeg * spec.swayDirection, {
        duration: spec.durationMs,
        easing: Easing.out(Easing.quad),
      }),
    );
  }, [
    op,
    rot,
    spec.delayMs,
    spec.durationMs,
    spec.fallDistancePx,
    spec.maxOpacity,
    spec.maxRotationDeg,
    spec.swayAmplitudePx,
    spec.swayDirection,
    tx,
    ty,
  ]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: op.value,
    transform: [
      {translateX: tx.value},
      {translateY: ty.value},
      {rotate: `${rot.value}deg`},
    ],
  }));

  return (
    <Animated.View
      style={[
        styles.petalAnchor,
        {left: `${Math.round(spec.startXRatio * 100)}%`},
        animStyle,
      ]}
      pointerEvents="none">
      <Svg
        width={spec.sizePx}
        height={spec.sizePx}
        viewBox="0 0 20 20"
        accessibilityElementsHidden>
        <Path
          d="M10 2 C15 5 17 12 10 18 C3 12 5 5 10 2 Z"
          fill={spec.color}
        />
      </Svg>
    </Animated.View>
  );
}

/** 정답 시 화면 위로 부드럽게 흩날리는 동백/금빛 꽃잎 축하 레이어 (petalCelebration 실연동 · Reduce Motion 존중) */
function HanjiPetalCelebrationOverlay({reduceMotion = false}: {readonly reduceMotion?: boolean}) {
  const plan = useMemo(
    () =>
      createPetalCelebrationPlan({
        count: 8,
        reduceMotion,
        feedbackKind: 'correct_celebration',
        theme: 'camellia',
      }),
    [reduceMotion],
  );
  const glowScale = useSharedValue(reduceMotion ? 1 : 0.65);
  const glowOpacity = useSharedValue(reduceMotion ? plan.staticBorderGlow.glowOpacity : 0.15);

  useEffect(() => {
    if (reduceMotion) {
      glowScale.value = 1;
      glowOpacity.value = withTiming(plan.staticBorderGlow.glowOpacity, {
        duration: plan.staticBorderGlow.transitionDurationMs,
      });
    } else {
      glowScale.value = withSpring(1.18, {damping: 12, stiffness: 120});
      glowOpacity.value = withTiming(0.85, {duration: 420, easing: Easing.out(Easing.cubic)});
    }
  }, [
    glowOpacity,
    glowScale,
    plan.staticBorderGlow.glowOpacity,
    plan.staticBorderGlow.transitionDurationMs,
    reduceMotion,
  ]);

  const glowStyle = useAnimatedStyle(() => ({
    transform: [{scale: glowScale.value}],
    opacity: glowOpacity.value,
  }));

  return (
    <View
      testID="brain-game-petal-celebration"
      style={[
        styles.celebrationOverlay,
        plan.mode === 'static_warm_border_glow'
          ? {
              borderWidth: plan.staticBorderGlow.borderWidthDp,
              borderColor: plan.staticBorderGlow.borderColor,
              borderRadius: GHDS_RADIUS.tile,
            }
          : null,
      ]}
      pointerEvents="none"
      accessible={false}>
      <Animated.View
        testID="brain-game-golden-glow"
        style={[styles.goldenGlowWrap, glowStyle]}>
        <Svg width={132} height={132} viewBox="0 0 132 132" accessibilityElementsHidden>
          <Circle cx={66} cy={66} r={60} fill="#E8B86D" opacity={0.18} />
          <Circle cx={66} cy={66} r={42} fill="#F0B06A" opacity={0.28} />
          <Circle cx={66} cy={66} r={26} fill="#FAF6F0" opacity={0.45} />
        </Svg>
      </Animated.View>
      {plan.mode === 'drifting_petals'
        ? plan.petals.map(spec => <DriftingHanjiPetal key={spec.id} spec={spec} />)
        : null}
    </View>
  );
}

/** Wave B APK JS OTA 안전 폴백: 한지 장바구니 수채화(귤 5 · 송편 4 · 밤 3) SVG */
function MarketBasketFallbackSvg() {
  return (
    <Svg
      testID="brain-game-basket-fallback-svg"
      width="100%"
      height={200}
      viewBox="0 0 320 200"
      accessible
      accessibilityLabel="귤 5개, 송편 4개, 밤 3개가 담긴 한지 장바구니 그림">
      <Rect x={0} y={0} width={320} height={200} rx={16} fill="#F5EFE6" />
      <Ellipse cx={160} cy={148} rx={118} ry={34} fill="#C89E68" />
      <Ellipse cx={160} cy={136} rx={108} ry={28} fill="#DFBE8F" />
      {/* 귤 5개 */}
      <Circle cx={92} cy={122} r={16} fill="#E2872C" />
      <Circle cx={124} cy={112} r={16} fill="#E89338" />
      <Circle cx={154} cy={124} r={16} fill="#DF7F24" />
      <Circle cx={112} cy={136} r={15} fill="#E89338" />
      <Circle cx={142} cy={142} r={15} fill="#E2872C" />
      {/* 송편 4개 */}
      <Ellipse cx={194} cy={118} rx={15} ry={9} fill="#F7F1E4" stroke="#CBBBA0" strokeWidth={1.5} />
      <Ellipse cx={224} cy={116} rx={15} ry={9} fill="#A6B78D" stroke="#6E8058" strokeWidth={1.5} />
      <Ellipse cx={206} cy={134} rx={15} ry={9} fill="#F2D2CC" stroke="#C98A7E" strokeWidth={1.5} />
      <Ellipse cx={236} cy={134} rx={15} ry={9} fill="#F7F1E4" stroke="#CBBBA0" strokeWidth={1.5} />
      {/* 밤 3개 */}
      <Ellipse cx={170} cy={148} rx={11} ry={9} fill="#6F3E23" />
      <Ellipse cx={192} cy={150} rx={11} ry={9} fill="#5E331B" />
      <Ellipse cx={214} cy={148} rx={11} ry={9} fill="#6F3E23" />
    </Svg>
  );
}

function HanjiWatercolorGameFrame({
  assetId,
}: {
  readonly assetId: HanjiWatercolorAssetId;
}) {
  const asset = useMemo(() => getWatercolorAssetById(assetId), [assetId]);
  const [failed, setFailed] = useState(false);

  return (
    <View
      testID="brain-game-watercolor-frame"
      style={[styles.sceneBox, {backgroundColor: asset.fallbackBgHex}]}>
      <MarketBasketFallbackSvg />
      {!failed ? (
        <Image
          testID="brain-game-watercolor-image"
          source={asset.source}
          style={styles.watercolorOverlayImg}
          resizeMode="cover"
          accessibilityLabel={asset.altKo}
          onError={() => setFailed(true)}
        />
      ) : null}
    </View>
  );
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

/** P1-1: 70~80년대 따뜻한 한지풍 겨울 부엌 일러스트 */
function RetroKitchenSceneSvg() {
  return (
    <Svg
      testID="brain-game-hidden-scene-svg"
      width="100%"
      height={200}
      viewBox="0 0 320 200"
      accessible
      accessibilityLabel="70~80년대 따뜻한 겨울 부엌 아궁이, 창문 선반, 소반 밥상 풍경">
      <Rect x={0} y={0} width={320} height={200} rx={16} fill="#F2E9DB" />
      <Rect x={0} y={0} width={320} height={14} fill="#5D4A36" />
      <Rect x={0} y={142} width={320} height={58} fill="#DFD0BA" />
      <Line x1={0} y1={142} x2={320} y2={142} stroke="#9A846B" strokeWidth={2} />

      <G testID="kitchen-agungi-group">
        <Rect x={14} y={96} width={104} height={56} rx={8} fill="#7A6551" />
        <Ellipse cx={66} cy={96} rx={36} ry={10} fill="#2B2521" />
        <Path d="M36 94 Q66 74 96 94 Z" fill="#3B332E" />
        <Rect x={60} y={76} width={12} height={6} rx={3} fill="#231D19" />
        <Path d="M54 70 Q50 60 56 52" stroke="#FAF6F0" strokeWidth={2.5} strokeLinecap="round" fill="none" />
        <Path d="M74 68 Q78 58 72 48" stroke="#FAF6F0" strokeWidth={2.5} strokeLinecap="round" fill="none" />
        <Path d="M46 152 L46 126 Q66 108 86 126 L86 152 Z" fill="#231D19" />
        <Path d="M54 152 Q66 124 78 152 Z" fill="#C9522B" />
        <Path d="M60 152 Q66 134 72 152 Z" fill="#F0B06A" />
        <Circle cx={106} cy={42} r={3.5} fill="#433931" />
        <Path
          d="M106 45 L98 76 Q95 84 102 86 M106 45 L114 76 Q117 84 110 86"
          stroke="#231D19"
          strokeWidth={3}
          strokeLinecap="round"
          fill="none"
        />
        <Circle cx={106} cy={62} r={2.5} fill="#762A18" />
      </G>

      <G testID="kitchen-window-shelf-group">
        <Rect x={196} y={24} width={104} height={64} rx={4} fill="#FAF6F0" stroke="#5D4A36" strokeWidth={4} />
        <Line x1={230} y1={24} x2={230} y2={88} stroke="#5D4A36" strokeWidth={2} />
        <Line x1={266} y1={24} x2={266} y2={88} stroke="#5D4A36" strokeWidth={2} />
        <Line x1={196} y1={46} x2={300} y2={46} stroke="#5D4A36" strokeWidth={2} />
        <Line x1={196} y1={68} x2={300} y2={68} stroke="#5D4A36" strokeWidth={2} />
        <Rect x={188} y={92} width={118} height={8} rx={3} fill="#6E5238" />
        <Rect x={204} y={76} width={34} height={16} rx={4} fill="#D9A74A" stroke="#8C6220" strokeWidth={1.5} />
        <Line x1={204} y1={82} x2={238} y2={82} stroke="#8C6220" strokeWidth={1.5} />
        <Ellipse cx={274} cy={88} rx={11} ry={4.5} fill="#8C4718" />
        <Path d="M274 84 Q269 76 274 71 Q279 76 274 84 Z" fill="#F0B06A" />
      </G>

      <G testID="kitchen-soban-group">
        <Rect x={144} y={160} width={7} height={24} rx={2} fill="#5D4A36" />
        <Rect x={218} y={160} width={7} height={24} rx={2} fill="#5D4A36" />
        <Ellipse cx={184} cy={156} rx={54} ry={14} fill="#764B2F" />
        <Ellipse cx={184} cy={153} rx={48} ry={10} fill="#8D5D3D" />
        <Path d="M154 150 Q164 162 174 150 Z" fill="#FAF6F0" />
        <Path d="M192 149 Q204 162 216 149 Z" fill="#EFE7DA" />
      </G>
    </Svg>
  );
}

export function BrainJoyGames({
  games = BRAIN_JOY_GAMES,
  dailyCap = DAILY_GAME_SOFT_CAP,
  date,
  storage = defaultCheckinStorage,
  applySafeArea = false,
  onSessionComplete,
}: BrainJoyGamesProps) {
  const insets = useSafeInsetsOptional();
  const {fontScale} = useWindowDimensions();
  const isLargeFont = fontScale >= 1.4;
  const targetDate = useMemo(() => date ?? new Date(), [date]);
  const storageKey = `${DAILY_CAP_STORAGE_PREFIX}${formatDateKey(targetDate)}`;

  const [deckMode, setDeckMode] = useState<'default' | 'basket' | 'empathy'>('default');
  const [reduceMotion, setReduceMotion] = useState(false);

  const activeDeck = useMemo<readonly BrainJoyGameItem[]>(() => {
    if (deckMode === 'basket') {
      return MARKET_BASKET_COUNT_GAMES;
    }
    if (deckMode === 'empathy') {
      return buildDailyEmpathyBrainGames(targetDate);
    }
    return games;
  }, [deckMode, games, targetDate]);

  const sessionList = useMemo(
    () => activeDeck.slice(0, Math.max(1, dailyCap)),
    [activeDeck, dailyCap],
  );
  const [index, setIndex] = useState(0);
  const [solved, setSolved] = useState(false);
  const [showWarmHint, setShowWarmHint] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);
  const [sessionFinished, setSessionFinished] = useState(false);
  const [isPraisePlaying, setIsPraisePlaying] = useState(false);
  const [praiseProgress, setPraiseProgress] = useState(0);
  const [praiseBadge, setPraiseBadge] = useState<VoiceBadgeMeta | null>(null);
  const mountedRef = useRef(true);
  const praiseTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const bloomScale = useSharedValue(0.6);

  const clearPraiseTimer = useCallback(() => {
    if (praiseTimerRef.current) {
      clearInterval(praiseTimerRef.current);
      praiseTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then(enabled => {
        if (mountedRef.current) {
          setReduceMotion(Boolean(enabled));
        }
      })
      .catch(() => {});
    const reduceSub = AccessibilityInfo.addEventListener?.(
      'reduceMotionChanged',
      enabled => {
        if (mountedRef.current) {
          setReduceMotion(Boolean(enabled));
        }
      },
    );
    storage
      .getItem(storageKey)
      .then(raw => {
        if (!mountedRef.current || !raw) {
          return;
        }
        const savedCount = Number.parseInt(raw, 10);
        if (Number.isFinite(savedCount) && savedCount >= sessionList.length) {
          setCompletedCount(savedCount);
          setSessionFinished(true);
        } else if (Number.isFinite(savedCount) && savedCount > 0) {
          setCompletedCount(savedCount);
          setIndex(Math.min(sessionList.length - 1, savedCount));
        }
      })
      .catch(() => {});
    return () => {
      mountedRef.current = false;
      reduceSub?.remove?.();
      clearPraiseTimer();
    };
  }, [clearPraiseTimer, sessionList.length, storage, storageKey]);

  const animatedBloomStyle = useAnimatedStyle(() => ({
    transform: [{scale: bloomScale.value}],
  }));

  const current = sessionList[index];

  const playPraiseForGame = useCallback(
    (game: BrainJoyGameItem) => {
      const packClip = getVoicePackClipByEntryId('praise', game.id);
      const praiseAudioUri = packClip?.appAudioUri ?? game.praiseAudioUri;
      const payload = resolveVoicePlayback({
        bundledAssetUri: praiseAudioUri,
        text: game.praiseText,
      });
      setPraiseBadge(payload.voiceBadge);
      setIsPraisePlaying(true);
      setPraiseProgress(0.1);
      clearPraiseTimer();
      let step = 0;
      praiseTimerRef.current = setInterval(() => {
        step += 1;
        if (mountedRef.current) {
          setPraiseProgress(Math.min(0.95, 0.1 + step * 0.1));
        }
        if (step >= 9) {
          clearPraiseTimer();
        }
      }, 300);

      playResolvedVoice(payload)
        .then(res => {
          clearPraiseTimer();
          if (mountedRef.current) {
            if (res.voiceBadge) {
              setPraiseBadge(res.voiceBadge);
            }
            setPraiseProgress(1);
            setIsPraisePlaying(false);
          }
        })
        .catch(() => {
          clearPraiseTimer();
          if (mountedRef.current) {
            setIsPraisePlaying(false);
          }
        });
    },
    [clearPraiseTimer],
  );

  const handleListenWarmHint = useCallback(() => {
    if (!current) {
      return;
    }
    const payload = resolveDynamicSeniorVoice({
      text: `조금만 더 생각해 볼까요? ${current.warmHint}`,
    });
    playResolvedVoice(payload).catch(() => {});
  }, [current]);

  const handleSelectChoice = (choiceId: string) => {
    if (!current || solved) {
      return;
    }
    if (choiceId === current.correctChoiceId) {
      setShowWarmHint(false);
      setSolved(true);
      const nextCompleted = completedCount + 1;
      setCompletedCount(nextCompleted);
      storage.setItem(storageKey, String(nextCompleted)).catch(() => {});

      triggerTactileHaptic('heart');
      bloomScale.value = 0.6;
      bloomScale.value = withSpring(1, {damping: 14, stiffness: 160});
      playPraiseForGame(current);
    } else {
      // 오답 시 빨간 X / 감점 / 부정음 0% — 가벼운 촉각 + 다정한 힌트만 표시
      triggerTactileHaptic('tap');
      setShowWarmHint(true);
    }
  };

  const handleNext = () => {
    clearPraiseTimer();
    setIsPraisePlaying(false);
    setPraiseProgress(0);
    setPraiseBadge(null);
    if (index + 1 >= sessionList.length) {
      setSessionFinished(true);
      storage.setItem(storageKey, String(Math.max(completedCount, sessionList.length))).catch(() => {});
      onSessionComplete?.(completedCount);
      return;
    }
    setIndex(prev => prev + 1);
    setSolved(false);
    setShowWarmHint(false);
    bloomScale.value = 0.6;
  };

  const padStyle = applySafeArea
    ? {
        paddingTop: Math.max(GHDS_SPACING.s5, insets.top > 0 ? GHDS_SPACING.s4 : GHDS_SPACING.s5),
        paddingBottom: Math.max(GHDS_SPACING.s5, insets.bottom + GHDS_SPACING.s3),
      }
    : styles.cardDefaultPad;

  const handleSwitchDeck = (nextMode: 'default' | 'basket' | 'empathy') => {
    if (nextMode === deckMode) {
      return;
    }
    clearPraiseTimer();
    setDeckMode(nextMode);
    setIndex(0);
    setSolved(false);
    setShowWarmHint(false);
    setSessionFinished(false);
    setIsPraisePlaying(false);
    setPraiseProgress(0);
    setPraiseBadge(null);
    bloomScale.value = 0.6;
  };

  if (sessionFinished || !current) {
    return (
      <View testID="brain-game-daily-cap-banner" style={[styles.card, padStyle]}>
        <HanjiPetalCelebrationOverlay reduceMotion={reduceMotion} />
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
    <View testID="brain-joy-games-root" style={[styles.card, padStyle]}>
      <View testID="brain-game-deck-switcher" style={styles.deckRow}>
        {(
          [
            {id: 'default', label: '오늘의 놀이'},
            {id: 'basket', label: '장바구니 세기'},
            {id: 'empathy', label: '공감 64종'},
          ] as const
        ).map(tab => {
          const active = deckMode === tab.id;
          return (
            <Pressable
              key={tab.id}
              testID={`brain-game-deck-${tab.id}`}
              accessibilityRole="button"
              accessibilityState={{selected: active}}
              onPress={() => handleSwitchDeck(tab.id)}
              style={[styles.deckChip, active ? styles.deckChipActive : null]}>
              <Text
                style={[
                  styles.deckChipText,
                  active ? styles.deckChipTextActive : null,
                ]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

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

      {current.watercolorAssetId ? (
        <HanjiWatercolorGameFrame assetId={current.watercolorAssetId} />
      ) : current.kind === 'retro_hidden_object' ? (
        <View style={styles.sceneBox}>
          <RetroKitchenSceneSvg />
          {current.choices.map((choice, idx) => {
            if (!choice.hotspot) {
              return null;
            }
            const leftPct = Math.max(12, Math.min(82, choice.hotspot.xPct));
            const topPct = Math.max(18, Math.min(76, choice.hotspot.yPct));
            const isSolvedMarker = solved && choice.id === current.correctChoiceId;
            return (
              <Pressable
                key={`hs-${choice.id}`}
                testID={`brain-game-hotspot-${choice.id}`}
                accessibilityRole="button"
                accessibilityLabel={`그림 속 ${choice.label} 위치 누르기`}
                onPress={() => handleSelectChoice(choice.id)}
                style={[
                  styles.hotspotDot,
                  {left: `${leftPct}%`, top: `${topPct}%`},
                  isSolvedMarker ? styles.hotspotDotSolved : null,
                ]}>
                <Text style={styles.hotspotNum}>{idx + 1}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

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
          <Text
            testID="brain-game-warm-hint-title"
            style={[styles.hintTitle, isLargeFont ? styles.unclippedLine : null]}>
            조금만 더 생각해 볼까요?
          </Text>
          <Text style={[styles.hintText, isLargeFont ? styles.unclippedLine : null]}>
            {current.warmHint}
          </Text>
          <Pressable
            testID="brain-game-hint-voice-btn"
            accessibilityRole="button"
            accessibilityLabel="따뜻한 힌트 목소리로 듣기"
            onPress={handleListenWarmHint}
            style={styles.hintVoiceBtn}>
            <Text style={styles.hintVoiceBtnText}>힌트 목소리로 듣기</Text>
          </Pressable>
        </View>
      ) : null}

      {solved ? (
        <View testID="brain-game-success-box" style={styles.successBox}>
          <HanjiPetalCelebrationOverlay reduceMotion={reduceMotion} />
          <Animated.View style={[styles.bloomWrap, animatedBloomStyle]}>
            <BloomingFlowerSvg />
          </Animated.View>
          <Text style={[styles.praiseText, isLargeFont ? styles.unclippedLine : null]}>
            {current.praiseText}
          </Text>
          {praiseBadge ? <VoiceSourceBadge badge={praiseBadge} /> : null}
          {isPraisePlaying ? (
            <VoiceWaveform12Bar
              isPlaying={isPraisePlaying}
              progress={praiseProgress}
              height={36}
              width={200}
            />
          ) : null}
          <Pressable
            testID="brain-game-replay-praise-btn"
            accessibilityRole="button"
            accessibilityLabel="칭찬 목소리 다시 듣기"
            onPress={() => playPraiseForGame(current)}
            style={styles.replayPraiseBtn}>
            <Text style={styles.replayPraiseBtnText}>
              {isPraisePlaying ? '따뜻하게 칭찬해 드리는 중' : '칭찬 목소리 다시 듣기'}
            </Text>
          </Pressable>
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
    overflow: 'hidden',
  },
  cardDefaultPad: {
    paddingVertical: GHDS_SPACING.s5,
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
  sceneBox: {
    width: '100%',
    minHeight: 200,
    position: 'relative',
    borderRadius: GHDS_RADIUS.tile,
    overflow: 'hidden',
  },
  watercolorOverlayImg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  deckRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GHDS_SPACING.s2,
  },
  deckChip: {
    minHeight: 48,
    paddingHorizontal: GHDS_SPACING.s35,
    paddingVertical: GHDS_SPACING.s2,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deckChipActive: {
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
  },
  deckChipText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  deckChipTextActive: {
    color: GHDS_COLORS.hanji.textOnAccent,
  },
  hotspotDot: {
    position: 'absolute',
    minWidth: BRAIN_GAME_MARKER_DIAMETER,
    minHeight: BRAIN_GAME_MARKER_DIAMETER,
    borderRadius: GHDS_RADIUS.capsule,
    backgroundColor: GHDS_COLORS.hanji.accentPrimary,
    borderWidth: 2,
    borderColor: GHDS_COLORS.hanji.textOnAccent,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: -(BRAIN_GAME_MARKER_DIAMETER / 2),
    marginTop: -(BRAIN_GAME_MARKER_DIAMETER / 2),
  },
  hotspotDotSolved: {
    backgroundColor: BRAIN_GAME_SOLVED_MARKER_BG,
  },
  hotspotNum: {
    color: GHDS_COLORS.hanji.textOnAccent,
    fontSize: 20,
    fontWeight: '800',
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
  hintVoiceBtn: {
    minHeight: 56,
    width: '100%',
    marginTop: GHDS_SPACING.s2,
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hintVoiceBtnText: {
    color: GHDS_COLORS.hanji.textAccent,
    fontSize: 17,
    fontWeight: '700',
  },
  replayPraiseBtn: {
    minHeight: 56,
    width: '100%',
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.capsule,
    paddingHorizontal: GHDS_SPACING.s4,
    paddingVertical: GHDS_SPACING.s3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  replayPraiseBtnText: {
    color: GHDS_COLORS.hanji.textPrimary,
    fontSize: 17,
    fontWeight: '700',
  },
  unclippedLine: {
    lineHeight: undefined,
  },
  successBox: {
    position: 'relative',
    backgroundColor: GHDS_COLORS.hanji.surfaceRecording,
    borderRadius: GHDS_RADIUS.tile,
    padding: GHDS_SPACING.s4,
    gap: GHDS_SPACING.s3,
    alignItems: 'center',
    overflow: 'hidden',
  },
  celebrationOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    overflow: 'hidden',
  },
  goldenGlowWrap: {
    position: 'absolute',
    top: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  petalAnchor: {
    position: 'absolute',
    top: 0,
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
