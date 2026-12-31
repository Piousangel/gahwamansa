import React, {useEffect, useImperativeHandle, useLayoutEffect, useRef, useState} from 'react';
import {AccessibilityInfo, KeyboardAvoidingView, NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, useWindowDimensions, View} from 'react-native';
import Svg, {Defs, LinearGradient, Rect, Stop} from 'react-native-svg';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {BottomTabBarHeightContext} from '@react-navigation/bottom-tabs';
import {color, layout, space} from './tokens';
import {focusNode, registerScreenTitleGetter, ScreenTitleContext} from './screenTitle';
import {useReportDock} from './toastPlacement';
import {MORE_BAND_H} from './ds/MoreBand';
import {useKeyboardHeight} from './useKeyboardHeight';
import {useMoreBandInset} from './moreBandInset';

const FADE_H = 28; // §15: 본문이 넘치면 아래 28 높이 페이드로 "더 있음"
/** 아래 '더 있음' 흐림 높이(첫 화면에 꼭 보여야 할 묶음이 이 밑에 깔리지 않게 빼는 데 쓴다, P1) */
export const SCREEN_FADE_H = FADE_H;
const TITLE_FOCUS_MS = 300; // talkback-spec R2: 화면 진입 300ms 뒤 제목에 접근성 포커스

// useMoreBandInset 은 ui/moreBandInset 으로 옮겼다(N61: 접힘 훅 ui/useKeyedFold 가 옛 Screen 을 import 하지 않게, D-14 기준선). 예전 import 길은 그대로 둔다
export {useMoreBandInset};

type Props = {
  children: React.ReactNode;
  /** 상단 고정(제목·뒤로·한 줄 안내). 스크롤되지 않는다. */
  top?: React.ReactNode;
  /** 하단 고정(주 버튼 1 + 보조 최대 1). 본문과 겹치지 않는 형제라 가려질 수 없다. */
  bottom?: React.ReactNode;
  scrollEnabled?: boolean;
  /** 하단 고정 영역 최대 높이 비율(기본 40%). 첫 화면처럼 버튼이 주인공인 화면만 늘린다. */
  dockMaxRatio?: number;
  /** 본문이 남은 높이를 꽉 채운다(스크롤 없는 한 화면 구성, 예: 첫 화면). */
  fill?: boolean;
  /** 공간이 모자란 화면의 마지막 단계(감사 H3 4단계): 본문 묶음 간격 16 → 12 */
  dense?: boolean;
  /** fill 화면이어도 내용이 창보다 크면 스크롤(P1 안전망, 리드 결정 11-19). 맞으면 스크롤이 생기지 않는다 */
  fillScrollable?: boolean;
  /** 첫 포커스를 제목 대신 이 요소로(예: '다시 정하기'로 연 설정의 확인 제목). 시간 차 없이 한 번만 옮겨 순서가 뒤집히지 않는다(AP-11) */
  initialFocusRef?: React.RefObject<unknown>;
  /** 본문 스크롤 연결점(감사 M3): 펼친 확인 패널처럼 새로 나타난 영역을 보이게 한다. top·bottom 은 본문 안 y */
  scrollRef?: React.Ref<ScreenScroll>;
  /** 본문 보이는 높이(스크롤 창, dp)를 알린다 — 첫 화면 안에 꼭 들어가야 할 묶음 높이를 정할 때(감사 H3 P1) */
  onViewport?: (h: number) => void;
  /** 본문 영역(스크롤 창 + 더 있음 띠) 높이. 띠가 나오고 사라져도 바뀌지 않는다(접힘 기준, PR #83 재확인 H1) */
  onBodyArea?: (h: number) => void;
  /**
   * '더 있음' 표시(R-19, v4 DsScreen 이 넘긴다): 주면 글자 위에 겹치는 페이드 대신 스크롤 영역 밖(아래)에 이 띠를 둔다.
   * 본문과 Dock 각각 넘치고 아직 끝까지 내리지 않았을 때만 보인다. 없으면 예전 페이드(기존 화면 그대로).
   */
  moreBand?: React.ReactNode;
  /** 띠 아래 여백을 바깥에서 정한다(DsScreen: 자판 상태까지 아는 쪽). 없으면 useMoreBandInset(Dock 유무) */
  moreBandInset?: number;
  /** Dock 넘침 표시도 띠로(기본). false 면 Dock 은 예전 흐림 — 띠는 Dock 안 자리를 차지해 스크롤 창을 줄이므로,
   *  Dock 넘침에 따라 배치를 바꾸는 화면(P1c onDockOverflow)은 띠가 나오고 줄어든 창으로 다시 넘침이 되는 되먹임이 생긴다(D-05 후속 에뮬레이터 실측).
   *  띠·흐림 모두 버튼 내비 위에 그리고, 실제 내용이 가릴 때만 켠다(D-49 dockHidesContent) */
  dockMoreBand?: boolean;
  /**
   * Dock 내용이 상한에 걸려 **아래 여백을 빼고도** 창 밖으로 잘리는지(내용 − 아래 여백 − 창 > 4, 스크롤 위치와 상관없음).
   * Dock 창·내용 높이가 바뀔 때마다 지금 값을 알린다(스크롤로는 부르지 않음). 값이 바뀔 때만 알리면 회전·글자 크기 변경 뒤 넘침이 그대로일 때
   * 받는 쪽이 다시 판단할 기회가 없다(D-48 리뷰 I1).
   * 아래 여백만 넘치는 정도(마지막 요소는 다 보임)는 넘침으로 보지 않는다(D-48 실측: 320×640 100%는 여백 40 중 22만 넘쳐 그대로가 낫다).
   * 넘치면 배치를 바꾸고 싶은 화면용(D-48 P1c: 다른 번호 쓰기를 본문 끝으로)
   */
  onDockOverflow?: (over: boolean) => void;
  /** 배경색 오버라이드 (하이브리드 Gate 0 코튼 한지 #F5EFE6 등) */
  backgroundColor?: string;
};

export type ScreenScroll = {
  /** 본문의 [top, bottom] 구간이 보이도록 필요할 때만 스크롤한다(아래가 가려지면 아래 끝을, 위가 가려지면 위 끝을 맞춤) */
  showRange(top: number, bottom: number): void;
  /** 본문을 맨 위로. 마지막으로 받은 스크롤 위치와 상관없이 보낸다 — 덮인 동안 내린 화면은 onScroll 이 오지 않아 위치가 0으로 남을 수 있다(D-47 리뷰) */
  toTop(): void;
};

/** 본문·Dock '더 있음' 판정 여유: 내용이 창보다 이만큼 넘게 길 때만 넘침으로 본다(접힘 맞춤이 같은 기준을 쓴다 — P1c 리뷰 I1) */
export const MORE_SLACK = 4;

/**
 * D-49: Dock 안 실제 내용(아래 여백 padBottom 뺌)이 시스템 내비 위로 보이는 창 밖에 남았는가.
 * navCover = Dock 스크롤 창 아래쪽이 내비게이션에 가리는 높이(dockNavCover).
 * 아래 여백만 잘린 것은 넘침이 아니다(예전에는 여백까지 재서 흐림이 켜졌다). '더 있음' 흐림과 onDockOverflow(D-48)가 같은 기준을 쓴다(y 0).
 */
/** 이보다 큰 아래 inset 은 버튼 내비(3버튼 48·2버튼 48·작업 표시줄)로 본다. 제스처 막대는 16~24(에뮬레이터 24 실측) */
const OPAQUE_NAV_MIN = 40;

/**
 * D-49: Dock 스크롤 창 아래가 내비게이션에 '가리는' 높이.
 * 버튼 내비는 불투명하고 그 자리 터치를 가져가 가림 = inset. 제스처 막대는 비쳐 보이고 탭이 앱으로 와 가림 0(D-05: 제스처·3버튼 차이).
 * behind = Dock 과 내비 사이에 다른 것이 있음: 자판(내비는 자판 밑, DsScreen dockBottomPad 와 같은 규칙)·하단 탭 막대(useMoreBandInset 과 같은 규칙).
 * RN 은 tappableElement inset 을 주지 않아 높이로 가른다.
 */
export function dockNavCover(insetBottom: number, behind: boolean): number {
  return !behind && insetBottom >= OPAQUE_NAV_MIN ? insetBottom : 0;
}

export function dockHidesContent(box: {view: number; content: number; y: number}, padBottom: number, navCover: number): boolean {
  return box.view > 0 && box.content - padBottom - (box.y + box.view - navCover) > MORE_SLACK;
}

// 표준 화면 틀(design-system/components/README.md §15): TopSafe → Top(고정) → Body(스크롤, flex 1) → Dock(고정).
// 글자를 크게 하면 Body 만 스크롤되고 Dock 은 그대로 화면 안에 남는다. top·bottom 없이 쓰면 예전처럼 한 겹 스크롤.
export function Screen({children, top, bottom, scrollEnabled = true, dockMaxRatio, fill, dense, fillScrollable, initialFocusRef, scrollRef, onViewport, onBodyArea, moreBand, moreBandInset, dockMoreBand = true, onDockOverflow, backgroundColor}: Props) {
  const insets = useSafeAreaInsets();
  const {height} = useWindowDimensions();
  // TopSafe 52 이상(§15). 상태바 바로 아래에 붙지 않게 상태바 높이 + 12(QA B6)
  const topPad = Math.max(space.topSafeMin, insets.top + space.md);
  // 토스트 자리(UX U2): 하단 고정 높이를 알린다(없으면 0)
  const [dockH, setDockH] = useState(0);
  useReportDock(bottom ? dockH : 0);

  // 본문이 넘치고 아직 끝까지 내리지 않았으면 아래 페이드(QA B4). 측정값은 ref, 화면은 boolean 이 바뀔 때만 다시 그린다
  const box = useRef({view: 0, content: 0, y: 0});
  const [more, setMore] = useState(false);
  const measure = (next: Partial<typeof box.current>) => {
    const b = (box.current = {...box.current, ...next});
    const m = b.view > 0 && b.content - b.view - b.y > MORE_SLACK;
    setMore(prev => (prev === m ? prev : m));
  };
  const dockBox = useRef({view: 0, content: 0, y: 0});
  const [dockMore, setDockMore] = useState(false);
  const dockSeen = useRef({view: 0, content: 0, cover: -1}); // onDockOverflow 를 마지막으로 부른 Dock 창·내용 높이·내비 가림
  const dockPadBottom = Math.max(layout.dock.paddingBottomMin, 16 + insets.bottom); // Dock 내용 아래 여백(제스처 바 위)
  // D-49: Dock 스크롤 창 아래가 내비에 가리는 높이(버튼 내비만, 자판이 열렸거나 하단 탭 안이면 0 — 리뷰 I5)
  const inTabs = React.useContext(BottomTabBarHeightContext) !== undefined;
  const navCover = dockNavCover(insets.bottom, useKeyboardHeight(!!bottom) > 0 || inTabs);
  // 가림은 띠 유무와 무관하게 둔다(리뷰 I1: 띠가 뜨면 가림 0 으로 바꾸던 것은 낡은 창 높이로 다시 재며 띠가 끝없이 깜빡였다).
  //   띠가 떠 있는 동안 창은 내비 위라 가림만큼 더 센다 → 띠가 끝 무렵(남은 실제 내용 −44 이하)에 사라질 뿐 되먹임은 없다
  const measureDock = (next: Partial<typeof dockBox.current>, report = true) => {
    const b = (dockBox.current = {...dockBox.current, ...next});
    const m = dockHidesContent(b, dockPadBottom, navCover);
    setDockMore(prev => (prev === m ? prev : m));
    if (report && onDockOverflow && b.view > 0 && (b.view !== dockSeen.current.view || b.content !== dockSeen.current.content || navCover !== dockSeen.current.cover)) {
      dockSeen.current = {view: b.view, content: b.content, cover: navCover};
      onDockOverflow(dockHidesContent({...b, y: 0}, dockPadBottom, navCover));
    }
  };
  // 자판·내비 가림만 바뀌면(창·내용 측정이 새로 오지 않아도) '더 있음' 표시만 다시 판정한다.
  //   넘침(onDockOverflow)은 새 측정이 올 때만 알린다(리뷰 I3: 회전 직후 옛 창 높이로 넘침을 알리면 P1c 가 큰 글자 배치에 묶였다)
  useEffect(() => {
    measureDock({}, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 가림·여백이 바뀔 때만 다시 잰다(measureDock 은 그리기마다 새로 만든다)
  }, [navCover, dockPadBottom]);
  const dockBandUp = !!moreBand && dockMoreBand && dockMore;
  const bodyScroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const hasBand = useRef(false);
  hasBand.current = !!moreBand; // showRange 는 한 번 만든 손잡이라 ref 로 지금 값을 읽는다
  const showBand = more && (!fill || !!fillScrollable) && !!moreBand;
  // 화면에 실제로 그려 둔 띠(그리기가 끝난 뒤 반영). 넘침 state 가 바뀌었어도 다음 그리기 전이면 아직 false
  const bandDrawn = useRef(false);
  useLayoutEffect(() => {
    bandDrawn.current = showBand;
  }, [showBand]);
  // '더 있음' 띠(moreBand) 자리 높이(띠 + 아래 여백). 마지막으로 잰 값 — 띠가 숨은 동안 showRange 가 띠가 다시 나올 자리를 뺀다(#315 QA-2 L1)
  const bandH = useRef(0);
  const ownBandInset = useMoreBandInset(!!bottom);
  const bandInset = moreBandInset ?? ownBandInset;
  const bandInsetNow = useRef(bandInset);
  bandInsetNow.current = bandInset; // showRange 는 한 번 만든 손잡이라 ref 로 지금 값을 읽는다
  useImperativeHandle(
    scrollRef,
    () => ({
      showRange(from: number, to: number) {
        const {view: rawView, y} = box.current;
        if (rawView <= 0) {
          return;
        }
        // #315 QA-2 L1: 끝까지 내려 띠가 숨은 상태에서 끝에 칸이 생기면, 맞춘 뒤 아래가 남아 띠가 다시 나오고 창이 띠만큼 줄어 칸 끝이 가린다
        //   → 띠가 숨어 있으면 띠 자리만큼 줄인 창으로 맞춘다(띠가 보이는 중이면 이미 줄어든 창이라 그대로)
        // #315 QA-2 r2 M2: '넘침' 계산값이 아니라 띠를 실제로 그렸는지로 판정한다 — 기기에서는 내용 크기 변경이 칸 배치(showRange)보다 먼저 와
        //   넘침은 이미 참인데 띠는 다음 그리기에서야 나온다(그 사이 창은 띠 없는 크기)
        // D-06 리뷰 r2: 띠를 한 번도 그린 적이 없으면 잰 높이가 없다(0) — 띠 자리를 띠 높이 + 아래 여백으로 본다(DsScreen onViewport 와 같은 셈)
        const bandHidden = hasBand.current && !bandDrawn.current;
        const bandRoom = bandH.current > 0 ? bandH.current : MORE_BAND_H + bandInsetNow.current;
        const view = Math.max(1, rawView - (bandHidden ? bandRoom : 0));
        if (from >= y && to <= y + view) {
          return; // 이미 다 보이면 움직이지 않는다
        }
        if (to - from + space.md > view) {
          // #298 QA-3 M1: 범위가 창보다 크면 끝이 아니라 위쪽에 맞춘다(제목·첫 줄부터 읽고, 아래 버튼은 스크롤로 닿는다).
          // QA-1 L2: 간격(12)까지 더해 창을 넘으면 끝 맞춤이 위쪽을 최대 12 자르므로 이 구간도 위쪽에 맞춘다
          bodyScroll.current?.scrollTo({y: Math.max(0, from - space.md), animated: true});
        } else if (to > y + view) {
          bodyScroll.current?.scrollTo({y: Math.max(0, to - view + space.md), animated: true});
        } else if (from < y) {
          bodyScroll.current?.scrollTo({y: Math.max(0, from - space.md), animated: true});
        }
      },
      toTop() {
        bodyScroll.current?.scrollTo({y: 0, animated: true});
      },
    }),
    [],
  );
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const {contentOffset, contentSize, layoutMeasurement} = e.nativeEvent;
    measure({view: layoutMeasurement.height, content: contentSize.height, y: contentOffset.y});
  };
  // 접근성 패널 r1(2026-11-20): scrollEventThrottle 64 가 끝 무렵 이벤트를 버려(에뮬레이터 실측: 끝 y 55 인데 마지막 값 43, 설정 화면 1184 인데 1074)
  // 끝까지 내려도 '더 있음'이 남았다 — 옛 화면은 28 흐림이 마지막 줄 위에, v4 띠는 24 를 차지한 채. 손을 뗀 때·관성이 멈춘 때 마지막 위치로 다시 잰다.
  const onDockScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const {contentOffset, contentSize, layoutMeasurement} = e.nativeEvent;
    measureDock({view: layoutMeasurement.height, content: contentSize.height, y: contentOffset.y});
  };

  // 화면 제목에 접근성 포커스(R2): 위 고정 영역 → 본문 순서로 지금 마운트된 첫 머리글. 화면 읽기가 켜져 있을 때만, 화면당 한 번(마운트 때)
  const tops = useRef<unknown[]>([]);
  const bodies = useRef<unknown[]>([]);
  const registerIn = (list: React.RefObject<unknown[]>) => (node: unknown) => {
    list.current.push(node);
    return () => {
      list.current = list.current.filter(n => n !== node);
    };
  };
  const registerTop = useRef(registerIn(tops)).current;
  const registerBody = useRef(registerIn(bodies)).current;
  useEffect(() => registerScreenTitleGetter(() => initialFocusRef?.current ?? tops.current[0] ?? bodies.current[0]), [initialFocusRef]);
  useEffect(() => {
    let alive = true;
    let t: ReturnType<typeof setTimeout> | undefined;
    AccessibilityInfo.isScreenReaderEnabled()
      .then(on => {
        if (!on || !alive) {
          return;
        }
        t = setTimeout(() => {
          // 포커스는 보조 기능: 실패해도 화면은 그대로. 마지막 포커스로 기록된다(D-13 lastFocusSent)
          focusNode(initialFocusRef?.current ?? tops.current[0] ?? bodies.current[0]);
        }, TITLE_FOCUS_MS);
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (t) {
        clearTimeout(t);
      }
    };
    // 마운트 때 한 번(ref 객체는 바뀌지 않는다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // KAV: Android 도 padding. edgeToEdgeEnabled=true 라 adjustResize 로 창이 줄지 않을 수 있다.
  // (창이 실제로 줄면 KAV 가 겹친 높이를 0으로 계산해 두 번 밀리지 않는다.)
  return (
    <ScreenTitleContext.Provider value={registerBody}>
      <KeyboardAvoidingView style={[styles.bg, backgroundColor ? {backgroundColor} : null]} behavior="padding">
        <View testID="screen-top" style={[styles.top, {paddingTop: topPad}, backgroundColor ? {backgroundColor} : null]}>
          <ScreenTitleContext.Provider value={registerTop}>{top}</ScreenTitleContext.Provider>
        </View>
        <View testID="screen-body-area" style={styles.body} onLayout={onBodyArea ? e => onBodyArea(Math.round(e.nativeEvent.layout.height)) : undefined}>
          <ScrollView
            ref={bodyScroll}
            testID="screen-body"
            style={styles.body}
            showsVerticalScrollIndicator={false}
            scrollEnabled={fill ? !!fillScrollable : scrollEnabled}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={64}
            onScroll={onScroll}
            onScrollEndDrag={onScroll}
            onMomentumScrollEnd={onScroll}
            onLayout={e => {
              measure({view: e.nativeEvent.layout.height});
              onViewport?.(Math.round(e.nativeEvent.layout.height));
            }}
            onContentSizeChange={(_w, h) => measure({content: h})}
            contentContainerStyle={[styles.bodyPad, dense ? styles.dense : null, fill ? styles.fill : null, bottom ? null : {paddingBottom: space.bottom + insets.bottom}]}>
            {children}
          </ScrollView>
          {/* 재확인 5 L22: fill 이어도 안전망(fillScrollable)으로 넘치면 '더 있음'을 보인다. moreBand(v4 DsScreen)면 스크롤 밖 띠(R-19), 아니면 예전 흐림 */}
          {showBand ? (
            // #315 QA-2 M1: 띠가 시스템 내비게이션 밑에 깔리지 않게(useMoreBandInset — Dock·탭 막대가 있으면 0)
            <View
              testID="screen-more-band"
              style={bandInset ? {paddingBottom: bandInset} : undefined}
              onLayout={e => {
                bandH.current = Math.round(e.nativeEvent.layout.height);
              }}>
              {moreBand}
            </View>
          ) : more && (!fill || fillScrollable) ? (
            <MoreFade testID="screen-more" bgColor={backgroundColor ?? color.paper} />
          ) : null}
        </View>
        {bottom ? (
          // 하단 고정 영역은 화면의 40% 이하. 글자를 키워 넘치면 영역 안에서 스크롤(본문을 덮지 않음).
          <View
            testID="screen-dock"
            onLayout={e => setDockH(Math.round(e.nativeEvent.layout.height))}
            style={[styles.dock, backgroundColor ? [styles.dockFlat, {backgroundColor}] : null, {maxHeight: Math.floor(height * (dockMaxRatio ?? layout.dock.maxHeightRatio))}]}>
            <ScrollView
              bounces={false}
              testID="screen-dock-scroll"
              scrollEventThrottle={64}
              onLayout={e => measureDock({view: e.nativeEvent.layout.height})}
              onContentSizeChange={(_w, h) => measureDock({content: h})}
              onScroll={onDockScroll}
              onScrollEndDrag={onDockScroll}
              onMomentumScrollEnd={onDockScroll}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[styles.dockPad, {paddingBottom: dockPadBottom}]}>
              {bottom}
            </ScrollView>
            {/* D-49: 띠·흐림 모두 내비 위에(예전에는 Dock 맨 아래 = 3버튼 막대 밑이라 안 보였다) */}
            {dockBandUp ? <View testID="screen-dock-more-band" style={{marginBottom: navCover}}>{moreBand}</View> : null}
            {/* 접근성 패널 r1 A1(P1c 200% '다른 번호 쓰기'): 옛 화면 Dock 이 상한을 넘어 안에서 스크롤되면 마지막 줄이 화면 끝에 숨는데 표시가 없었다 → 본문과 같은 흐림 */}
            {(!moreBand || !dockMoreBand) && dockMore ? (
              <MoreFade
                testID="screen-dock-more"
                bottom={navCover}
                bgColor={backgroundColor ?? color.paper}
              />
            ) : null}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </ScreenTitleContext.Provider>
  );
}
// 아래 '더 있음' 28 흐림(§15). 장식이라 화면 읽기에서 숨긴다
function MoreFade({
  testID,
  bottom = 0,
  bgColor = color.paper,
}: {
  testID: string;
  /** 화면 아래에서 띄울 높이(D-49 Dock: 내비 위) */
  bottom?: number;
  bgColor?: string;
}) {
  return (
    <View testID={testID} pointerEvents="none" style={[styles.more, {bottom}]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height={FADE_H}>
        <Defs>
          <LinearGradient id={testID} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={bgColor} stopOpacity={0} />
            <Stop offset="1" stopColor={bgColor} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height={FADE_H} fill={'url(#' + testID + ')'} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: {flex: 1, backgroundColor: color.paper, overflow: 'hidden'},
  top: {paddingHorizontal: layout.bodyPadding.x, backgroundColor: color.paper, zIndex: 2},
  body: {flex: 1, minHeight: 0},
  more: {position: 'absolute', left: 0, right: 0, bottom: 0, height: FADE_H},
  fill: {flexGrow: 1, paddingBottom: 8}, // 한 화면 구성은 아래 여백을 줄여 본문 공간을 확보
  dense: {gap: 12},
  bodyPad: {
    paddingTop: layout.bodyPadding.top + 4,
    paddingHorizontal: layout.bodyPadding.x,
    paddingBottom: space.bottom,
    gap: layout.bodyPadding.gap,
  },
  dock: {
    backgroundColor: color.paper,
    boxShadow: '0px -4px 16px rgba(38, 28, 20, 0.04)',
  },
  dockFlat: {
    boxShadow: 'none',
  },
  // 버튼끼리는 BigButton 바깥 여백(위아래 6)으로 12 간격
  dockPad: {paddingTop: layout.dock.paddingTop - 6, paddingHorizontal: layout.dock.x},
});
