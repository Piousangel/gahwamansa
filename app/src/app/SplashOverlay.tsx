import React, {useEffect, useRef} from 'react';
import {Animated, Easing, StyleSheet, View} from 'react-native';
import {BrandSymbol} from '../ui/assets/brandSymbol';
import type {MotionMode} from '../features/link/useReduceMotion';
import type {SplashTarget} from './splash';
import {color} from '../ui/tokens';

// 네이티브 스플래시(splash_icon: 288dp 캔버스에 심볼 64상자를 164dp, 상자 중심이 캔버스 중심보다 2dp 위)와 같은 크기·자리
export const SPLASH_SYMBOL = 164;
export const SPLASH_LIFT = 2;
const STD = Easing.bezier(0.4, 0, 0.2, 1);
const SAFETY_MS = 1000; // 목표 위치를 못 받으면 1초 뒤 그냥 걷는다
const SAFETY_PAD_MS = 500; // 애니메이션 끝 알림이 안 오면 길이 + 0.5초 뒤 걷는다

// 스플래시 심볼을 이어받아(같은 자리·같은 크기) 들고 있다가 첫 화면으로 넘긴다. 한 컴포넌트가 두 단계를 맡는다:
// - hold(시작 대기, 복원 중): 종이색 덮개 위 심볼만. 2초가 넘으면 아래 24에 "잠시만요"(slowText).
// - 날아가기(hold 가 끝난 뒤): 덮개 없이 full = 워드마크 옆 자리로 translate+scale 450ms(자리가 첫 화면 밖 = 질문 먼저 배치면 reduce 처럼, D-55)
//   / reduce = 300ms 페이드아웃 / none = 바로 걷음.
// 심볼 그림(Image)은 두 단계 내내 같은 것을 붙여 둔다. 대기 → 날아가기에서 새 Image 로 바꾸면 그 그림이 디코딩되는 동안
// 심볼 없는 프레임이 생길 수 있고, 어느 그림이 불러와졌는지 가를 수 없었다(D-22 리뷰).
// active: 네이티브 스플래시가 걷힌 뒤 켜진다. 그 전에는 날아가지 않고 안전 타이머도 돌지 않는다(스플래시 밑에서 날아가 버리지 않게)
export function SplashOverlay({
  win,
  hold = false,
  slowText = null,
  target,
  mode,
  active = true,
  onDone,
  onSymbolLoad,
}: {
  win: {width: number; height: number};
  hold?: boolean;
  slowText?: React.ReactNode | null;
  target: SplashTarget | null;
  mode: MotionMode | null;
  active?: boolean;
  onDone: () => void;
  onSymbolLoad?: () => void;
}) {
  const move = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  // 시작한 일: 날아가기(move) → 내려앉음(landed) / 흐려짐(fade). 날아가기는 시작한 목표로 끝까지 간다
  // (리뷰 3차: 날아가는 중 목표가 다시 오면 끝점이 바뀌어 튀었다)
  const started = useRef<null | 'move' | 'landed' | 'fade'>(null);
  const flightTarget = useRef<SplashTarget | null>(null);
  // 끝 알림은 한 번만(애니메이션 끝·안전 타이머·언마운트 중 먼저 온 것)
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const sent = useRef(false);
  const done = useRef(() => {
    if (!sent.current) {
      sent.current = true;
      onDoneRef.current();
    }
  });
  const flying = !hold && active;

  // 안전 타이머: 날기 시작하면 1초. 애니메이션을 시작할 때마다 그 길이 + 여유로 다시 건다
  // (리뷰 5차: 목표가 늦게 와 늦게 멈추고 흐려지면 1초 타이머가 흐려지는 중에 걷어 한 프레임에 사라졌다)
  const safety = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!flying) {
      return;
    }
    // 목표를 못 받아 아직 아무것도 안 했으면 한 프레임에 사라지지 않게 300ms 흐려지며 걷는다(리뷰 10차)
    safety.current = setTimeout(() => {
      if (started.current !== null) {
        done.current();
        return;
      }
      started.current = 'fade';
      safety.current = setTimeout(() => done.current(), 300 + SAFETY_PAD_MS);
      Animated.timing(fade, {toValue: 0, duration: 300, easing: STD, useNativeDriver: true}).start(() => done.current());
    }, SAFETY_MS);
    return () => {
      if (safety.current) {
        clearTimeout(safety.current);
      }
    };
  }, [flying, fade]);

  useEffect(() => {
    if (started.current === 'fade' || started.current === 'landed' || mode === null || !flying) {
      return;
    }
    const rearm = (ms: number) => {
      if (safety.current) {
        clearTimeout(safety.current);
      }
      safety.current = setTimeout(() => done.current(), ms + SAFETY_PAD_MS);
    };
    const fadeOut = () => {
      started.current = 'fade';
      rearm(300);
      Animated.timing(fade, {toValue: 0, duration: 300, easing: STD, useNativeDriver: true}).start(() => done.current());
    };
    if (started.current === 'move') {
      // 날아가는 중 배치가 바뀌어 목표가 달라지면(다른 자리·첫 화면 밖, D-55) 그 자리에서 멈추고 흐려진다.
      // 다른 곳으로 다시 날리지 않는다(꺾여 보임). 같은 자리를 다시 잰 것은 그대로. 끝 알림은 흐려짐이 한 번
      const f = flightTarget.current;
      const moved = (a: number, b: number) => Math.abs(a - b) > 1;
      if (target && f && (target.offscreen || moved(target.x, f.x) || moved(target.y, f.y) || moved(target.size, f.size))) {
        fadeOut(); // 먼저 'fade' 로 — 멈춘 날아가기의 끝 알림이 섞이지 않게
        move.stopAnimation();
      }
      return;
    }
    if (mode === 'none') {
      started.current = 'fade';
      done.current();
      return;
    }
    // 목표 자리가 첫 화면 밖이면(질문 먼저 배치, D-55) 날아가지 않고 동작 줄이기처럼 제자리에서 흐려진다
    if (mode === 'reduce' || (mode === 'full' && target?.offscreen)) {
      fadeOut();
      return;
    }
    if (!target) {
      return; // 목표를 기다린다(안전장치가 있음)
    }
    started.current = 'move';
    flightTarget.current = target;
    rearm(450);
    // 끝 알림은 아직 날아가는 중일 때만(흐려짐으로 넘어간 뒤 늦게 온 알림은 무시, 리뷰 8차).
    // 날던 중 떼어져 멈춘 것(finished 아님)도 내려앉음으로 친다 — 첫 화면 심볼 자리가 계속 숨지 않게
    Animated.timing(move, {toValue: 1, duration: 450, easing: STD, useNativeDriver: true}).start(() => {
      if (started.current === 'move') {
        started.current = 'landed';
        done.current();
      }
    });
  }, [mode, target, move, fade, flying]);
  // 날던 중·흐려지는 중 사라지면(언마운트) 끝 알림을 보낸다 — 멈춘 애니메이션 알림이 안 올 수 있고 안전 타이머도 지워진다(리뷰 8·11차)
  useEffect(
    () => () => {
      if (started.current === 'move' || started.current === 'fade') {
        started.current = 'landed';
        done.current();
      }
    },
    [],
  );

  const left = (win.width - SPLASH_SYMBOL) / 2;
  const top = (win.height - SPLASH_SYMBOL) / 2 - SPLASH_LIFT;
  // 날아가기를 시작했으면 그 목표(멈추고 흐려지는 중에도 — 다시 그려도 멈춘 자리에 있게, 리뷰 4차),
  // 시작 전이면 지금 목표(이번 그리기가 시작을 부르면 같은 목표다). 처음부터 흐려짐이면 자리 이동 없음
  const aim = started.current ? flightTarget.current : target?.offscreen ? null : target;
  const k = aim ? aim.size / SPLASH_SYMBOL : 1;
  // scale 은 가운데 기준이라 목표 중심으로 옮긴다
  const dx = aim ? aim.x + aim.size / 2 - (left + SPLASH_SYMBOL / 2) : 0;
  const dy = aim ? aim.y + aim.size / 2 - (top + SPLASH_SYMBOL / 2) : 0;
  const lerp = (to: number) => move.interpolate({inputRange: [0, 1], outputRange: [0, to]});
  // 대기 중에는 덮개가 화면을 막고 "잠시만요"를 읽힌다. 날아가는 동안은 터치·화면 읽기에서 빠진다.
  // 단, 넘겨받기 전(active 전)에는 네이티브 스플래시가 아직 덮고 있으므로 터치를 막는다 — 보이지 않는 첫 화면 버튼이 눌리지 않게(리뷰)
  const a11y = hold ? null : ({accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants'} as const);
  return (
    <View
      testID={hold ? 'splash-hold' : 'splash-flight'}
      pointerEvents={hold || !active ? 'auto' : 'none'}
      style={StyleSheet.absoluteFill}
      {...a11y}>
      {/* 넘겨받기 전(!active)에도 종이로 덮는다 — 시스템이 스플래시 복사본을 붙이기 전 앱 프레임이 스플래시와 같게(D-56) */}
      {hold || !active ? <View style={[StyleSheet.absoluteFill, styles.paper]} /> : null}
      <Animated.View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          ...styles.abs,
          left,
          top,
          opacity: fade,
          transform: [{translateX: lerp(dx)}, {translateY: lerp(dy)}, {scale: move.interpolate({inputRange: [0, 1], outputRange: [1, k]})}],
        }}>
        <BrandSymbol size={SPLASH_SYMBOL} onLoad={onSymbolLoad} />
      </Animated.View>
      {hold && slowText ? (
        <View style={[styles.slow, {top: (win.height + SPLASH_SYMBOL) / 2 - SPLASH_LIFT + 24}]}>{slowText}</View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  abs: {position: 'absolute'},
  paper: {backgroundColor: color.paper},
  slow: {position: 'absolute', left: 16, right: 16, alignItems: 'center'},
});
