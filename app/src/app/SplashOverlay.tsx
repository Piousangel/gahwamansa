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

// 스플래시 심볼을 이어받아(같은 자리·같은 크기) 들고 있다가 첫 화면으로 넘긴다. 한 컴포넌트가 두 단계를 맡는다:
// - hold(시작 대기, 복원 중): 종이색 덮개 위 심볼만. 2초가 넘으면 아래 24에 "잠시만요"(slowText).
// - 날아가기(hold 가 끝난 뒤): 덮개 없이 full = 워드마크 옆 자리로 translate+scale 450ms / reduce = 300ms 페이드아웃 / none = 바로 걷음.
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
  const started = useRef(false);
  const done = useRef(onDone);
  done.current = onDone;
  const flying = !hold && active;

  useEffect(() => {
    if (!flying) {
      return;
    }
    const t = setTimeout(() => done.current(), SAFETY_MS);
    return () => clearTimeout(t);
  }, [flying]);

  useEffect(() => {
    if (started.current || mode === null || !flying) {
      return;
    }
    if (mode === 'none') {
      started.current = true;
      done.current();
      return;
    }
    if (mode === 'reduce') {
      started.current = true;
      Animated.timing(fade, {toValue: 0, duration: 300, easing: STD, useNativeDriver: true}).start(() => done.current());
      return;
    }
    if (!target) {
      return; // 목표를 기다린다(안전장치가 있음)
    }
    started.current = true;
    Animated.timing(move, {toValue: 1, duration: 450, easing: STD, useNativeDriver: true}).start(() => done.current());
  }, [mode, target, move, fade, flying]);

  const left = (win.width - SPLASH_SYMBOL) / 2;
  const top = (win.height - SPLASH_SYMBOL) / 2 - SPLASH_LIFT;
  const k = target ? target.size / SPLASH_SYMBOL : 1;
  // scale 은 가운데 기준이라 목표 중심으로 옮긴다
  const dx = target ? target.x + target.size / 2 - (left + SPLASH_SYMBOL / 2) : 0;
  const dy = target ? target.y + target.size / 2 - (top + SPLASH_SYMBOL / 2) : 0;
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
      {hold ? <View style={[StyleSheet.absoluteFill, styles.paper]} /> : null}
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
