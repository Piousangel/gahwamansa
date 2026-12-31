import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Screen} from '../../ui/Screen';
import {BrandSymbol} from '../../ui/assets/brandSymbol';
import {PhotoBook} from '../../components/icons/HybridEditorialIcons';
import {HYBRID_ASSETS} from '../../data/stageADemoData';
import {copy} from '../../copy/copy';
import {MotionMode, useMotionMode} from './useReduceMotion';
import {flightPending, setSplashTarget, useFirstScreenMotionReady, useSplashLanded} from '../../state/splash';
import {isBigText, roundScale} from '../../ui/bigText';
import {useFoldGap} from '../../ui/ds/useFoldGap';
import {keepTail} from '../../lib/keepTail';
import {
  GHDS_COLORS,
  GHDS_DURATIONS,
  GHDS_SPACING,
  resolveGhdsEasing,
} from '../../design-system';
import {
  HybridCapsule,
  HybridEmblemBox,
  HybridHairline,
  HybridSpotFrame,
  HybridText,
  HybridToneSurface,
} from '../../ui/hybrid/HybridPrimitives';

const f = copy.first;
const TOP_SAFE_MIN = 52;
const ROLE_SYMBOL_MS = GHDS_DURATIONS.sealSettleMs + GHDS_DURATIONS.pageTurnAnticipationMs / 2;
const ROLE_HERO_MS = GHDS_DURATIONS.sealSettleMs;
const ROLE_HERO_DELAY_MS = GHDS_DURATIONS.sealAnticipationMs;
const ROLE_REDUCE_FADE_MS = GHDS_DURATIONS.pageTurnOpenGlideMs + GHDS_DURATIONS.pageTurnSettleMs;

let firstScreenPlayed = false;
export const resetFirstScreenMotion = () => {
  firstScreenPlayed = false;
};

export interface RoleSelectProps {
  readonly onChoose: (role: 'parent' | 'child') => void;
  readonly onExplore?: () => void;
  readonly onExploreChild?: () => void;
  readonly codeFound?: boolean;
}

export function RoleSelect({onChoose, onExplore, onExploreChild, codeFound}: RoleSelectProps) {
  const {height: winH, fontScale: rawScale} = useWindowDimensions();
  const fontScale = roundScale(rawScale);
  const insets = useSafeAreaInsets();
  const showPhoto = fontScale < 1.3;
  const showSub = fontScale < 1.5;
  const isLargeFont = fontScale >= 1.5;
  const askFirst = isBigText(fontScale);
  const fold = useFoldGap(2, ASK_GAP, 1);
  const replay = useRef(firstScreenPlayed).current;
  const fromSplash = useRef(flightPending()).current;
  const landed = useSplashLanded();
  const symbolRef = useRef<React.ComponentRef<typeof View>>(null);
  const detected = useMotionMode();
  const reduce: MotionMode | null = replay ? 'none' : detected;
  const [fullScroll, setFullScroll] = useState(false);
  const [dockCheckedAt, setDockCheckedAt] = useState<number | null>(null);
  const onDockContent = (e: LayoutChangeEvent) => {
    const avail = winH - insets.top - insets.bottom - 16 - 12 - 80;
    if (e.nativeEvent.layout.height > avail) {
      setFullScroll(true);
    }
    setDockCheckedAt(fontScale);
  };
  const dockReady = fontScale < 1.3 || fullScroll || dockCheckedAt === fontScale;
  const topPad = Math.max(TOP_SAFE_MIN, insets.top + GHDS_SPACING.s3);
  const dockMaxRatio = fontScale >= 1.3 ? 1 : Math.max(0.6, (winH - topPad - HEAD_KEEP) / winH);
  const offscreenLayout = askFirst && fullScroll;
  const seatLaid = useRef(false);
  const targetSeq = useRef(0);
  const sendSplashTarget = useCallback(() => {
    if (!fromSplash || !dockReady) {
      return;
    }
    const seq = ++targetSeq.current;
    if (offscreenLayout) {
      setSplashTarget({x: 0, y: 0, size: 0, offscreen: true});
      return;
    }
    if (seatLaid.current) {
      symbolRef.current?.measureInWindow((x, y, w) => seq === targetSeq.current && w > 0 && setSplashTarget({x, y, size: w}));
    }
  }, [fromSplash, dockReady, offscreenLayout]);
  const seatRef = useCallback((node: React.ComponentRef<typeof View> | null) => {
    if (node !== symbolRef.current) {
      seatLaid.current = false;
    }
    symbolRef.current = node;
  }, []);
  const onSeatLayout = () => {
    seatLaid.current = true;
    sendSplashTarget();
  };
  useEffect(() => {
    if (fromSplash) {
      setSplashTarget(null);
    }
    const seq = targetSeq;
    return () => {
      seq.current++;
    };
  }, [fromSplash]);
  useEffect(() => {
    sendSplashTarget();
  }, [sendSplashTarget]);

  const [area, setArea] = useState<{w: number; h: number} | null>(null);
  const onArea = (e: LayoutChangeEvent) => {
    const {width, height} = e.nativeEvent.layout;
    setArea(a => (a && a.w === width && a.h === height ? a : {w: width, h: height}));
  };
  const showHero = showPhoto && (area === null || area.h >= HERO_MIN_H);
  const measured = area !== null || fullScroll;
  const ready = useFirstScreenMotionReady();
  const mode: MotionMode | null = measured && ready ? reduce : null;

  const symbol = useRef(new Animated.Value(0)).current;
  const hero = useRef(new Animated.Value(0)).current;
  const started = useRef(false);
  useEffect(() => {
    if (mode === null || started.current) {
      return;
    }
    started.current = true;
    firstScreenPlayed = true;
    if (mode === 'none') {
      symbol.setValue(1);
      hero.setValue(1);
      return;
    }
    const curve = resolveGhdsEasing(Easing, 'hanjiUnfold');
    const reduceCurve = resolveGhdsEasing(Easing, 'reduceFade');
    const t = (v: Animated.Value, duration: number, delay: number, reduceEasing = false) =>
      Animated.timing(v, {
        toValue: 1,
        duration,
        delay,
        easing: reduceEasing ? reduceCurve : curve,
        useNativeDriver: true,
      });
    if (mode === 'reduce') {
      Animated.parallel([
        t(symbol, ROLE_REDUCE_FADE_MS, 0, true),
        t(hero, ROLE_REDUCE_FADE_MS, 0, true),
      ]).start();
      return;
    }
    Animated.parallel([
      t(symbol, ROLE_SYMBOL_MS, 0),
      t(hero, ROLE_HERO_MS, ROLE_HERO_DELAY_MS),
    ]).start();
  }, [mode, symbol, hero]);

  const still = mode !== 'full';
  const rise = (v: Animated.Value, from: number) => (still ? 0 : v.interpolate({inputRange: [0, 1], outputRange: [from, 0]}));
  const brandRise = fromSplash ? 0 : rise(symbol, 8);
  const brandOpacity = fromSplash ? 1 : symbol;

  const brand = (
    <Animated.View style={[styles.brandRow, {opacity: brandOpacity, transform: [{translateY: brandRise}]}]}>
      <View style={styles.brandLeft}>
        <View
          testID="brand-symbol-seat"
          ref={seatRef}
          collapsable={false}
          onLayout={onSeatLayout}
          style={fromSplash && !landed ? styles.seatHidden : null}>
          <HybridEmblemBox>
            <BrandSymbol size={46} />
          </HybridEmblemBox>
        </View>
        <View style={styles.brandTextCol}>
          <HybridText variant="b1BrandName">{f.wordmark}</HybridText>
          <HybridText variant="b1BrandSub">우리 집 계절 사진책</HybridText>
        </View>
      </View>
      <HybridText variant="b1Volume">제 1 권</HybridText>
    </Animated.View>
  );

  const actions = (
    <View style={styles.actionsWrap}>
      {codeFound ? (
        <HybridToneSurface testID="code-found-band" padding={GHDS_SPACING.s3} gap={10} style={styles.codeFoundBand}>
          <PhotoBook size={22} color={GHDS_COLORS.hanji.textAccent} accentColor={GHDS_COLORS.hanji.accentPrimary} />
          <View style={styles.flexOne}>
            <HybridText variant="cardMeta" colorOverride={GHDS_COLORS.hanji.textAccent}>
              {f.code_found}
            </HybridText>
          </View>
        </HybridToneSurface>
      ) : null}

      <View style={styles.capsuleStack}>
        <HybridCapsule
          testID="onboarding-start-parent"
          variant="espresso"
          icon="book"
          label="어르신으로 시작"
          onPress={() => onChoose('parent')}
        />
        <HybridCapsule
          testID="onboarding-start-child"
          variant="pressed"
          icon="family"
          label="자녀로 시작"
          onPress={() => onChoose('child')}
        />
      </View>

      <HybridHairline />

      <View style={styles.bottomArea}>
        <View style={[styles.exploreRow, isLargeFont ? styles.exploreRowLargeFont : null]}>
          <HybridCapsule
            testID="onboarding-explore-btn"
            variant="ghost"
            label="먼저 펼쳐보기"
            trailingIcon="next"
            onPress={() => (onExplore ? onExplore() : onChoose('parent'))}
            style={isLargeFont ? styles.exploreBtnLargeFont : styles.exploreBtn}
          />
          {onExploreChild ? (
            <HybridCapsule
              testID="onboarding-explore-child-btn"
              variant="ghost"
              label="자녀 화면 둘러보기"
              trailingIcon="next"
              onPress={onExploreChild}
              style={isLargeFont ? styles.exploreBtnLargeFont : styles.exploreBtn}
            />
          ) : null}
        </View>
        <HybridText testID="role-select-trust-line" variant="b1Trust">
          가족의 사진과 목소리만 단정하게 담깁니다
        </HybridText>
      </View>
    </View>
  );

  const headline = (
    <HybridText testID="intro-title" variant="b1Headline" accessibilityRole="header">
      {'가족의 계절을\n한 권의 책으로'}
    </HybridText>
  );

  if (fullScroll) {
    return (
      <Screen scrollEnabled backgroundColor={GHDS_COLORS.hanji.bgPrimary} onViewport={askFirst ? fold.onViewport : undefined}>
        {askFirst ? (
          <View onLayout={fold.onBlock} style={styles.askBlock}>
            <View testID="first-ask" onLayout={fold.onItem(0)}>
              {actions}
            </View>
            <View testID="first-brand-after" onLayout={fold.onItem(1)} style={[styles.after, fold.gapStyle(1)]}>
              {brand}
              {headline}
            </View>
          </View>
        ) : (
          <>
            {brand}
            {headline}
            {actions}
          </>
        )}
      </Screen>
    );
  }

  const spotHeight = Math.max(260, Math.min(340, Math.round(winH * 0.34)));

  return (
    <Screen
      fill
      backgroundColor={GHDS_COLORS.hanji.bgPrimary}
      dockMaxRatio={dockMaxRatio}
      bottom={
        <View testID="first-dock-content" onLayout={fontScale >= 1.3 ? onDockContent : undefined}>
          {actions}
        </View>
      }>
      <View style={styles.head}>
        {brand}
        <View testID="role-select-arrival-frame" style={styles.intro}>
          {headline}
          {showSub ? (
            <HybridText testID="intro-subtitle" variant="b1Lead" style={styles.leadGap}>
              {keepTail('멀리 살아도 가족의 사진과 목소리를 한 권에 엮어 둡니다')}
            </HybridText>
          ) : null}
        </View>
      </View>

      <View testID="polaroid-area" style={styles.spotWrap} onLayout={onArea}>
        {showHero ? (
          <Animated.View style={[styles.spotAnim, {opacity: hero, transform: [{translateY: rise(hero, 10)}]}]}>
            <HybridSpotFrame
              testID="welcome-hero-frame"
              photoTestID="welcome-hero-photo"
              source={HYBRID_ASSETS.spotBotanicalAlpha}
              height={spotHeight}
              accessibilityLabel="코튼 한지 위에 그려진 펼친 책과 찻잔과 매화 가지 수채 일러스트"
            />
          </Animated.View>
        ) : null}
      </View>
    </Screen>
  );
}

export const OnboardingRoleScreen = RoleSelect;

const HEAD_KEEP = 120;
const HERO_MIN_H = 96;
const ASK_GAP = 28;

const styles = StyleSheet.create({
  seatHidden: {opacity: 0},
  after: {gap: 10},
  askBlock: {gap: ASK_GAP},
  head: {gap: 0},
  flexOne: {flex: 1},
  brandRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: GHDS_SPACING.s2,
  },
  brandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexShrink: 1,
  },
  brandTextCol: {gap: 2, flexShrink: 1},
  intro: {marginTop: 16},
  leadGap: {marginTop: 8},
  spotWrap: {
    flex: 1,
    minHeight: 0,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 4,
  },
  spotAnim: {width: '100%'},
  actionsWrap: {gap: 12},
  codeFoundBand: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  capsuleStack: {gap: 14},
  bottomArea: {marginTop: 2, gap: 4},
  exploreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  exploreRowLargeFont: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  exploreBtn: {
    flexGrow: 1,
    minWidth: 140,
  },
  exploreBtnLargeFont: {
    width: '100%',
    minHeight: GHDS_SPACING.touchElderSecondary,
  },
});
