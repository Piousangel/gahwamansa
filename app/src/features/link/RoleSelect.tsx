import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Animated, Easing, LayoutChangeEvent, StyleSheet, useWindowDimensions, View} from 'react-native';
import {Screen} from '../../ui/Screen';
import {Text20} from '../../ui/Text20';
import {color, space} from '../../ui/tokens';
import {BrandSymbol} from '../../ui/assets/brandSymbol';
import {Icon, IconName} from '../../ui/assets/icons';
import {copy} from '../../copy/copy';
import {RoleChoiceButton} from './RoleChoiceButton';
import {stackLayout} from './polaroidLayout';
import {PolaroidStack} from './PolaroidStack';
import {MotionMode, useMotionMode} from './useReduceMotion';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {flightPending, setSplashTarget, useFirstScreenMotionReady, useSplashLanded} from '../../app/splash';
import {isBigText, roundScale} from '../../ui/bigText';
import {useFoldGap} from '../../ui/ds/useFoldGap';
import {keepTail} from '../../lib/keepTail';

const f = copy.first;
// N52: 320dp·150% 에서 "하루 한 장, 우리 집 / 앨범" → 뜻 단위 셋을 붙여 "하루 한 장, / 우리 집 앨범"(NBSP 는 빈칸으로 읽혀 읽는 말은 같다)
const INTRO_TITLE = keepTail(f.intro_title, 3);
// 소개 순서 = 코스 순서(사진 → 고르기 → 자판). copy 11절 WR-01
const ICONS: IconName[] = ['icon-photo', 'icon-family', 'icon-pencil'];
// 아이콘 원(장식, 색만으로 정보를 전하지 않음): 사진 노랑, 연필 하늘(한글 쓰기 단계와 같은 색), 가족 복숭아
const CIRCLE = [color.accentSun, color.sky, color.accentPeach];
const STD = Easing.bezier(0.4, 0, 0.2, 1);
const POP = Easing.bezier(0.2, 0.8, 0.2, 1);

// 첫 화면(FS_D "앨범 펼침"). 위 심볼+워드마크, 소개(제목 + 색 원 아이콘 항목 3줄), 가운데 사진 3장 묶음(캡션·AI 표시 없음),
// 아래 고정 영역에 질문과 버튼 2개(첫 화면은 하단 40% 규칙 예외). 해님 말 없음. 이전 바 없음.
// 본문은 스크롤하지 않는 한 화면. 사진 묶음은 남은 영역(onLayout, 묶음이 영역을 밀지 않게 띄움) 안에 전체가 들어가게 계산하고,
// 안 들어가면 숨긴다. 글자 130%면 사진을 숨기고 하단 높이 상한을 없애며, 150%면 소개(제목·항목)도 숨기고,
// 그래도 하단이 넘치면 고정을 풀고 화면 전체 스크롤.
// 모션은 영역을 잰 뒤 앱 실행당 한 번(RN Animated, 네이티브 드라이버). 버튼은 처음부터 누를 수 있다.
// 동작 줄이기면 300ms 페이드만, 스크린리더가 켜져 있거나 두 번째부터는 끝 상태로 바로.
// 첫 화면 모션은 앱 실행당 한 번만. 다른 화면에 갔다가 돌아오면 끝 상태로 보여 준다.
let firstScreenPlayed = false;
export const resetFirstScreenMotion = () => {
  firstScreenPlayed = false;
};

// codeFound: 링크·설치 경로로 번호가 들어왔을 때만 질문 위 띠(시안 FS_link, ease-and-joy A③). 질문은 건너뛰지 않는다(자녀 폰일 수 있음)
export function RoleSelect({onChoose, codeFound}: {onChoose: (role: 'parent' | 'child') => void; codeFound?: boolean}) {
  const {height: winH, fontScale: rawScale} = useWindowDimensions();
  const fontScale = roundScale(rawScale); // N54: Android 130% = 1.2999999523… → 1.3 문턱과 비교하려면 맞춘 값으로
  const insets = useSafeAreaInsets();
  const showPhoto = fontScale < 1.3;
  const askFirst = isBigText(fontScale);
  const fold = useFoldGap(2, ASK_GAP, 1);
  // 감사 M4·디자인 9절(리뷰 M1 리드 결정 11-19): 150% 이상이면 사진·기능 3줄을 숨기고 소개 한 줄('하루 한 장, 우리 집 앨범')은 남긴다.
  // 100%·130% 에서 높이가 모자라면(사진 영역이 남지 않으면) 기능 줄을 셋째 → 둘째 → 첫째 순으로 줄 단위로 숨긴다(반쯤 잘린 줄 금지, onLayout 측정)
  const [itemCount, setItemCount] = useState(fontScale < 1.5 ? 3 : 0);
  const showItems = itemCount > 0;
  const replay = useRef(firstScreenPlayed).current;
  // 스플래시 심볼이 날아와 앉을 자리: 도착 전에는 진짜 심볼을 숨기고, 워드마크 줄은 위로 떠오르지 않는다(위치가 어긋나지 않게)
  const fromSplash = useRef(flightPending()).current;
  const landed = useSplashLanded();
  const symbolRef = useRef<React.ComponentRef<typeof View>>(null);
  const detected = useMotionMode();
  const reduce: MotionMode | null = replay ? 'none' : detected;
  // 큰 글씨에서 하단 영역(질문+버튼)이 화면에 다 안 들어가면 고정을 풀고 화면 전체를 스크롤한다
  const [fullScroll, setFullScroll] = useState(false);
  // 배치(고정 ↔ 전체 스크롤)가 정해졌는지. 1.3배 이상은 아래 영역을 재 봐야 안다, 그 미만은 늘 고정.
  // 어느 글자 크기에서 쟀는지 둔다 — 마운트 뒤 글자 크기가 바뀌면 다시 재야 한다(리뷰 7·8차)
  const [dockCheckedAt, setDockCheckedAt] = useState<number | null>(null);
  const onDockContent = (e: LayoutChangeEvent) => {
    const avail = winH - insets.top - insets.bottom - 16 - 12 - 80; // 위 워드마크 줄·여백을 뺀 높이
    if (e.nativeEvent.layout.height > avail) {
      setFullScroll(true);
    }
    setDockCheckedAt(fontScale);
  };
  // 스플래시 심볼이 날아갈 목표. 배치가 정해진 뒤에만 보낸다(바뀌기 전 자리로 날아가지 않게).
  // 질문 먼저 배치(1.6배 이상 + 전체 스크롤)는 워드마크 줄이 질문·버튼 아래(대개 첫 화면 밖)라 날아가지 않고 제자리에서 흐려진다(D-55).
  // 잰 위치로 첫 화면 안팎을 가르면 접힘(R-15)이 나중에 미는 것·아래 흐림 띠를 놓쳤다(리뷰)
  // 배치가 정해졌는지는 지금 글자 크기로 본다(글자 크기가 마운트 뒤 바뀌어도, 리뷰 7차).
  // 전체 스크롤은 되돌아가지 않고 아래 영역도 사라져 다시 잴 수 없으므로 정해진 것(리뷰 9차)
  const dockReady = fontScale < 1.3 || fullScroll || dockCheckedAt === fontScale;
  // N54: 하단 영역(질문·두 버튼)은 이 화면의 목적이라 Dock 안에서 잘리지 않게 키운다. 내용이 크면 사진 영역이 줄고 기능 줄이 한 줄씩 숨는다(onArea).
  //   예전 1.3 미만 상한 0.6 은 320×640 115% 에서 '자녀 휴대폰이에요' 카드를 화면 끝에 잘랐다.
  //   1.3 미만은 넘침을 재 전체 스크롤로 바꾸지 않으므로(스플래시 심볼 목표가 그대로여야 함), 위 여백·워드마크 줄·소개 제목 자리(HEAD_KEEP)는 남긴다.
  //   그보다 짧은 창(높이 480 등)은 예전처럼 0.6 에서 Dock 안이 스크롤되고 '더 있음' 흐림이 보인다(리뷰 N54).
  //   1.3 이상은 예전대로 1 — 내용이 워드마크 줄 아래 남은 높이를 넘으면 onDockContent 가 전체 스크롤로 바꾼다.
  const topPad = Math.max(space.topSafeMin, insets.top + space.md);
  const dockMaxRatio = fontScale >= 1.3 ? 1 : Math.max(0.6, (winH - topPad - HEAD_KEEP) / winH);
  const offscreenLayout = askFirst && fullScroll;
  // 심볼 자리가 한 번 그려진 뒤에만 잰다(첫 그리기 직후 값은 인셋·배치가 덜 잡혀 뒤에 잰 값과 어긋남, 리뷰 5차).
  // 배치가 바뀌어 자리가 새로 마운트되면 새 자리가 그려질 때까지 다시 기다린다(리뷰 6차) — ref 콜백은 effect 보다 먼저 돈다
  const seatLaid = useRef(false);
  // 재기는 비동기라 가장 최근 요청의 답만 받는다(배치가 바뀐 뒤 늦게 온 옛 측정이 새 목표를 덮었다, 리뷰 7차)
  const targetSeq = useRef(0);
  const sendSplashTarget = useCallback(() => {
    if (!fromSplash || !dockReady) {
      return;
    }
    const seq = ++targetSeq.current;
    if (offscreenLayout) {
      setSplashTarget({x: 0, y: 0, size: 0, offscreen: true}); // 자리를 잴 필요 없음 — 새 자리가 그려지길 기다리지 않는다
      return;
    }
    if (seatLaid.current) {
      symbolRef.current?.measureInWindow((x, y, w) => seq === targetSeq.current && w > 0 && setSplashTarget({x, y, size: w}));
    }
  }, [fromSplash, dockReady, offscreenLayout]);
  // 같은 함수여야 다시 그릴 때마다 불리지 않는다(새 함수면 React 가 null → node 로 다시 불러 '그려짐'이 지워짐)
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
  // 목표는 모듈 전역이라 액티비티가 다시 만들어지면(글자 크기 변경) 옛 배치의 목표가 남는다 → 새로 마운트되면 비운다(리뷰 10차)
  useEffect(() => {
    if (fromSplash) {
      setSplashTarget(null);
    }
    // 떼어지면 아직 안 온 측정 답을 버린다(새 앱 루트가 비운 목표에 옛 자리를 다시 쓰지 않게, 리뷰 13차)
    const seq = targetSeq; // 노드가 아닌 번호 ref — 떼어질 때의 값을 올린다
    return () => {
      seq.current++;
    };
  }, [fromSplash]);
  useEffect(() => {
    sendSplashTarget(); // 배치가 정해지면(아래 영역을 잰 뒤) — 심볼 자리 onLayout 은 다시 안 올 수 있다
  }, [sendSplashTarget]);
  const [area, setArea] = useState<{w: number; h: number} | null>(null);
  const onArea = (e: LayoutChangeEvent) => {
    const {width, height} = e.nativeEvent.layout;
    if (height < AREA_MIN && itemCount > 0) {
      setItemCount(n => n - 1); // 기능 줄이 사진 영역을 다 먹고 질문 밑으로 밀림 → 한 줄 숨기고 다시 잰다
      return;
    }
    setArea(a => (a && a.w === width && a.h === height ? a : {w: width, h: height}));
  };
  const lay = showPhoto && area ? stackLayout(area.w, area.h) : null;
  const measured = area !== null || fullScroll; // 모션은 영역을 잰 뒤 시작(px 위치 계산 때문)
  // 네이티브 스플래시를 넘겨받고 시작 대기 덮개도 걷힌 뒤 시작(그 전에는 스플래시·덮개 밑에서 끝나 버려
  // 순서 '심볼 이동 → 소개·사진'이 뒤집혔다, D-22 리뷰)
  const ready = useFirstScreenMotionReady();
  const mode: MotionMode | null = measured && ready ? reduce : null;

  // 등장 모션 값(0→1). 심볼 1개 + 항목 3줄 + 아이콘 원 3개
  const symbol = useRef(new Animated.Value(0)).current;
  const items = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  const circles = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  const started = useRef(false);
  useEffect(() => {
    if (mode === null || started.current) {
      return;
    }
    started.current = true;
    firstScreenPlayed = true;
    if (mode === 'none') {
      [symbol, ...items, ...circles].forEach(v => v.setValue(1));
      return;
    }
    const t = (v: Animated.Value, duration: number, delay: number, easing = STD) =>
      Animated.timing(v, {toValue: 1, duration, delay, easing, useNativeDriver: true});
    if (mode === 'reduce') {
      Animated.parallel([symbol, ...items, ...circles].map(v => t(v, 300, 0))).start();
      return;
    }
    Animated.parallel([
      t(symbol, 450, 0),
      ...items.map((v, i) => t(v, 300, [150, 270, 390][i])),
      ...circles.map((v, i) => t(v, 300, [150, 230, 310][i], POP)),
    ]).start();
  }, [mode, symbol, items, circles]);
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
      <Text20 size={28} weight="bold" accessibilityRole="header" style={styles.question}>{keepTail(f.question)}</Text20>
      {/* D2-C: 두 버튼 동등한 양자택일(부모님 노랑·자녀 하늘), 사이 14 */}
      <View style={styles.choices}>
        <RoleChoiceButton tone="parent" title={f.parent} sub={f.parent_sub} onPress={() => onChoose('parent')} />
        <RoleChoiceButton tone="child" title={f.child} sub={f.child_sub} onPress={() => onChoose('child')} />
      </View>
    </>
  );
  const brand = (
    <Animated.View style={[styles.brand, {opacity: brandOpacity, transform: [{translateY: brandRise}]}]}>
      <View testID="brand-symbol-seat" ref={seatRef} collapsable={false} onLayout={onSeatLayout} style={fromSplash && !landed ? styles.seatHidden : null}>
        <BrandSymbol size={40} />
      </View>
      <Text20 size={28} weight="bold" style={styles.wordmark}>{f.wordmark}</Text20>
    </Animated.View>
  );

  if (fullScroll) {
    // 큰 글씨: 하단 고정을 풀고 한 번에 스크롤. 글자 1.6배 이상이면 질문 → 두 버튼을 먼저, 워드마크·소개는 그 아래로(대기열 44 M1).
    //   V4-INDEX 장식 범위 ④ 'FS 200%는 숨기지 말고 순서만 바꾼다'·FS-5 '질문과 두 버튼이 먼저'. 워드마크 먼저면 320×640 200%에서 '자녀 휴대폰이에요'가 반쯤 잘렸다(#272 fs-1)
    const intro = <Text20 testID="intro-title" size={24} weight="bold">{INTRO_TITLE}</Text20>;
    return (
      <Screen scrollEnabled onViewport={askFirst ? fold.onViewport : undefined}>
        {askFirst ? (
          // R-15: 워드마크·소개 묶음이 첫 화면 끝에 걸치면 통째로 접힘 아래로(에뮬레이터 320×640 200%에서 워드마크가 흐림 밑에 반쯤 걸쳤다)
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
      {/* 워드마크~소개는 한 덩어리(시안 FS_D: 제목 위 10, 줄 간격 6). 남는 높이는 사진 영역으로 */}
      <View style={styles.head}>
      {brand}
      {showItems ? (
        <View accessible accessibilityLabel={[f.intro_title, ...f.intro.slice(0, itemCount)].join('. ')} style={styles.intro}>
          <Text20 testID="intro-title" size={24} weight="bold">{INTRO_TITLE}</Text20>
          {f.intro.slice(0, itemCount).map((t, i) => (
            <Animated.View key={ICONS[i]} style={[styles.item, {opacity: items[i], transform: [{translateX: rise(items[i], -8)}]}]}>
              <Animated.View
                testID={`intro-icon-circle-${i}`}
                style={[
                  styles.circle,
                  {backgroundColor: CIRCLE[i]},
                  {opacity: circles[i], transform: [{scale: still ? 1 : circles[i].interpolate({inputRange: [0, 1], outputRange: [0.6, 1]})}]},
                ]}>
                <Icon name={ICONS[i]} size={24} color={color.inkTitle} />
              </Animated.View>
              {/* 항목은 보통 굵기, 두 줄 허용(꺾이는 곳은 keepTail — 뜻 단위) */}
              <Text20 style={styles.itemText}>{keepTail(t)}</Text20>
            </Animated.View>
          ))}
        </View>
      ) : (
        <Text20 testID="intro-title" size={24} weight="bold">{INTRO_TITLE}</Text20>
      )}
      </View>
      <View testID="polaroid-area" style={styles.area} onLayout={onArea}>
        {/* 사진 묶음은 영역 위에 띄워 둔다(영역 크기를 밀어 올리지 않게: 재는 값 = 실제 남은 공간) */}
        <View testID="polaroid-pinned" style={styles.pinned} pointerEvents="none">
          {lay ? <PolaroidStack lay={lay} mode={mode} /> : null}
        </View>
      </View>
    </Screen>
  );
}

// 1.3 미만에서 Dock 위에 남기는 높이: 워드마크 줄(위 4 + 40~49) + 간격 10 + 소개 제목(34~44) + 사진 영역 최소 + 여유. 1.29배에서 약 119
const HEAD_KEEP = 120;
// 사진 영역이 이보다 작으면 기능 줄이 넘친 것으로 본다(질문·버튼 하단 영역 밑으로 반쯤 잘림 방지)
const AREA_MIN = 8;
// 큰 글씨 질문·버튼 묶음과 그 뒤 워드마크·소개 사이
const ASK_GAP = 28;

const styles = StyleSheet.create({
  seatHidden: {opacity: 0},
  after: {gap: 10}, // 질문·버튼 뒤 워드마크·소개(큰 글씨)
  askBlock: {gap: ASK_GAP},
  head: {gap: 10},
  question: {color: color.inkBody, marginBottom: 10},
  band: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12, paddingVertical: 10, paddingHorizontal: 14,
    borderRadius: 16, backgroundColor: color.card, borderWidth: 2, borderColor: color.action,
  },
  bandText: {flex: 1, color: color.inkTitle},
  choices: {gap: 14},
  brand: {flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4},
  wordmark: {color: color.inkTitle},
  intro: {gap: 6},
  item: {flexDirection: 'row', alignItems: 'center', gap: 10},
  circle: {width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center'},
  itemText: {flexShrink: 1},
  // 남은 높이를 차지(사진 크기와 무관하게 재어짐). 묶음은 pinned 안 가운데
  area: {flex: 1, minHeight: 0},
  pinned: {position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center'},
});
