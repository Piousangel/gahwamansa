import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Animated, Easing, Image, LayoutChangeEvent, StyleSheet, useWindowDimensions, View} from 'react-native';
import {Screen} from '../../ui/Screen';
import {Text20} from '../../ui/Text20';
import {color, space} from '../../ui/tokens';
import {StageAButton} from '../../ui/stageA/Primitives';
import {stageAColors, stageAFonts} from '../../ui/stageA/stageATokens';
import {BrandSymbol} from '../../ui/assets/brandSymbol';
import {Icon} from '../../ui/assets/icons';
import {copy} from '../../copy/copy';
import {RoleChoiceButton} from './RoleChoiceButton';
import {MotionMode, useMotionMode} from './useReduceMotion';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {flightPending, setSplashTarget, useFirstScreenMotionReady, useSplashLanded} from '../../app/splash';
import {isBigText, roundScale} from '../../ui/bigText';
import {useFoldGap} from '../../ui/ds/useFoldGap';
import {keepTail} from '../../lib/keepTail';

const WELCOME_HERO = require('../../ui/assets/welcome-family-hero.jpg');

const f = copy.first;
// N52: 320dp·150% 에서 "하루 한 장, 우리 집 / 앨범" → 뜻 단위 셋을 붙여 "하루 한 장, / 우리 집 앨범"(NBSP 는 빈칸으로 읽혀 읽는 말은 같다)
const INTRO_TITLE = keepTail(f.intro_title, 3);
const STD = Easing.bezier(0.4, 0, 0.2, 1);

// 첫 화면(v2 Aura Zero-Touch 에디토리얼 가족 사진첩 표지):
// 위 심볼+워드마크+표지 라벨, 세리프 소개 제목, 16:9 따뜻한 가족 사진 프리뷰(사진 위 오버레이 0건),
// 하단 고정 영역에 대형 부모님/자녀 카드 + 1탭 오프라인 가족 액자 먼저 둘러보기 동선.
let firstScreenPlayed = false;
export const resetFirstScreenMotion = () => {
  firstScreenPlayed = false;
};

// codeFound: 링크·설치 경로로 번호가 들어왔을 때만 질문 위 띠(시안 FS_link, ease-and-joy A③). 질문은 건너뛰지 않는다(자녀 폰일 수 있음)
export function RoleSelect({
  onChoose,
  onPreviewDemo,
  codeFound,
}: {
  onChoose: (role: 'parent' | 'child') => void;
  onPreviewDemo?: () => void;
  codeFound?: boolean;
}) {
  const {height: winH, fontScale: rawScale} = useWindowDimensions();
  const fontScale = roundScale(rawScale); // N54: Android 130% = 1.2999999523… → 1.3 문턱과 비교하려면 맞춘 값으로
  const insets = useSafeAreaInsets();
  const showPhoto = fontScale < 1.3;
  const showSub = fontScale < 1.5;
  const askFirst = isBigText(fontScale);
  const fold = useFoldGap(2, ASK_GAP, 1);
  const replay = useRef(firstScreenPlayed).current;
  // 스플래시 심볼이 날아와 앉을 자리: 도착 전에는 진짜 심볼을 숨기고, 워드마크 줄은 위로 떠오르지 않는다(위치가 어긋나지 않게)
  const fromSplash = useRef(flightPending()).current;
  const landed = useSplashLanded();
  const symbolRef = useRef<React.ComponentRef<typeof View>>(null);
  const detected = useMotionMode();
  const reduce: MotionMode | null = replay ? 'none' : detected;
  // 큰 글씨에서 하단 영역(질문+버튼)이 화면에 다 안 들어가면 고정을 풀고 화면 전체를 스크롤한다
  const [fullScroll, setFullScroll] = useState(false);
  const [dockCheckedAt, setDockCheckedAt] = useState<number | null>(null);
  const onDockContent = (e: LayoutChangeEvent) => {
    const avail = winH - insets.top - insets.bottom - 16 - 12 - 80; // 위 워드마크 줄·여백을 뺀 높이
    if (e.nativeEvent.layout.height > avail) {
      setFullScroll(true);
    }
    setDockCheckedAt(fontScale);
  };
  const dockReady = fontScale < 1.3 || fullScroll || dockCheckedAt === fontScale;
  const topPad = Math.max(space.topSafeMin, insets.top + space.md);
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

  // 등장 모션 값(0→1). 심볼 + 웰컴 히어로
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
    const t = (v: Animated.Value, duration: number, delay: number) =>
      Animated.timing(v, {toValue: 1, duration, delay, easing: STD, useNativeDriver: true});
    if (mode === 'reduce') {
      Animated.parallel([t(symbol, 300, 0), t(hero, 300, 0)]).start();
      return;
    }
    Animated.parallel([t(symbol, 450, 0), t(hero, 420, 120)]).start();
  }, [mode, symbol, hero]);
  const still = mode !== 'full';
  const rise = (v: Animated.Value, from: number) => (still ? 0 : v.interpolate({inputRange: [0, 1], outputRange: [from, 0]}));
  const brandRise = fromSplash ? 0 : rise(symbol, 8);
  const brandOpacity = fromSplash ? 1 : symbol;

  const ask = (
    <>
      {codeFound ? (
        <View testID="code-found-band" accessibilityRole="text" accessibilityLiveRegion="polite" style={styles.band}>
          <Icon name="icon-mail" size={24} color={color.action} />
          <Text20 weight="bold" style={styles.bandText}>{f.code_found}</Text20>
        </View>
      ) : null}
      {/* D-45: 질문도 keepTail — 320dp·200% 에서 "이 휴대폰은 누구 / 거예요?"가 아니라 "이 휴대폰은 / 누구 거예요?" */}
      <Text20 size={24} weight="bold" accessibilityRole="header" style={styles.question}>{keepTail(f.question)}</Text20>
      <View style={styles.choices}>
        <RoleChoiceButton tone="parent" title={f.parent} sub={f.parent_sub} onPress={() => onChoose('parent')} />
        <RoleChoiceButton tone="child" title={f.child} sub={f.child_sub} onPress={() => onChoose('child')} />
      </View>
      {onPreviewDemo ? (
        <StageAButton
          testID="first-preview-demo-btn"
          label={f.preview_demo}
          icon="frame"
          trailingIcon="chevronRight"
          variant="sage"
          minHeight={54}
          elder
          onPress={onPreviewDemo}
          style={styles.previewBtn}
        />
      ) : null}
    </>
  );
  const brand = (
    <Animated.View style={[styles.brand, {opacity: brandOpacity, transform: [{translateY: brandRise}]}]}>
      <View testID="brand-symbol-seat" ref={seatRef} collapsable={false} onLayout={onSeatLayout} style={fromSplash && !landed ? styles.seatHidden : null}>
        <BrandSymbol size={40} />
      </View>
      <View style={styles.brandTextCol}>
        <Text20 size={28} weight="bold" style={styles.wordmark}>{f.wordmark}</Text20>
        {showSub ? (
          <Text20 testID="cover-eyebrow" weight="bold" oneLine style={styles.eyebrow}>
            {f.cover_eyebrow}
          </Text20>
        ) : null}
      </View>
    </Animated.View>
  );

  if (fullScroll) {
    const intro = <Text20 testID="intro-title" size={24} weight="bold" style={styles.introTitle}>{INTRO_TITLE}</Text20>;
    return (
      <Screen scrollEnabled onViewport={askFirst ? fold.onViewport : undefined}>
        {askFirst ? (
          <View onLayout={fold.onBlock} style={styles.askBlock}>
            <View testID="first-ask" onLayout={fold.onItem(0)}>
              {ask}
            </View>
            <View testID="first-brand-after" onLayout={fold.onItem(1)} style={[styles.after, fold.gapStyle(1)]}>
              {brand}
              {intro}
            </View>
          </View>
        ) : (
          <>
            {brand}
            {intro}
            {ask}
          </>
        )}
      </Screen>
    );
  }
  return (
    <Screen
      fill
      dockMaxRatio={dockMaxRatio}
      bottom={
        <View testID="first-dock-content" onLayout={fontScale >= 1.3 ? onDockContent : undefined}>
          {ask}
        </View>
      }>
      <View style={styles.head}>
        {brand}
        <View style={styles.intro}>
          <Text20 testID="intro-title" size={22} weight="bold" style={styles.introTitle}>
            {INTRO_TITLE}
          </Text20>
          {showSub ? (
            <Text20 testID="intro-subtitle" style={styles.introSub}>
              {keepTail(f.intro[0])}
            </Text20>
          ) : null}
        </View>
      </View>
      <View testID="polaroid-area" style={styles.area} onLayout={onArea}>
        {showHero ? (
          <View style={styles.heroWrap}>
            <Animated.View
              testID="welcome-hero-frame"
              style={[styles.heroFrame, {opacity: hero, transform: [{translateY: rise(hero, 10)}]}]}>
              <Image
                testID="welcome-hero-photo"
                source={WELCOME_HERO}
                resizeMode="cover"
                accessible
                accessibilityRole="image"
                accessibilityLabel={f.polaroid_a11y}
                style={styles.heroImage}
              />
            </Animated.View>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

// 1.3 미만에서 Dock 위에 남기는 높이: 워드마크 줄 + 소개 제목 + 히어로 최소 공간
const HEAD_KEEP = 120;
const HERO_MIN_H = 96;
// 큰 글씨 질문·버튼 묶음과 그 뒤 워드마크·소개 사이
const ASK_GAP = 28;

const styles = StyleSheet.create({
  seatHidden: {opacity: 0},
  after: {gap: 10},
  askBlock: {gap: ASK_GAP},
  head: {gap: 8},
  question: {color: stageAColors.inkPrimary, marginBottom: 8, fontFamily: stageAFonts.serif, letterSpacing: 0.2},
  band: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10, paddingVertical: 10, paddingHorizontal: 14,
    borderRadius: 16, backgroundColor: color.card, borderWidth: 1.5, borderColor: color.action,
  },
  bandText: {flex: 1, color: stageAColors.inkPrimary},
  choices: {gap: 10},
  previewBtn: {
    marginTop: 10,
    paddingHorizontal: 14,
  },
  brand: {flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 0},
  brandTextCol: {gap: 1},
  wordmark: {color: stageAColors.inkPrimary, fontFamily: stageAFonts.serif},
  eyebrow: {color: stageAColors.pine, letterSpacing: 0.2},
  intro: {gap: 4},
  introTitle: {color: stageAColors.inkPrimary, fontFamily: stageAFonts.serif, letterSpacing: 0.2},
  introSub: {color: stageAColors.inkMuted, letterSpacing: 0.25},
  area: {flex: 1, minHeight: 0, paddingVertical: 6, justifyContent: 'center', alignItems: 'center'},
  heroWrap: {width: '100%', alignItems: 'center'},
  heroFrame: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: stageAColors.paperSoft,
    borderWidth: 1,
    borderColor: stageAColors.border,
    boxShadow: '0px 8px 24px rgba(31, 28, 24, 0.10)',
  },
  heroImage: {width: '100%', height: '100%'},
});
