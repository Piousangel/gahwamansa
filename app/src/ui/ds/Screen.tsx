import React, {useEffect, useRef, useState} from 'react';
import {Keyboard, StyleSheet, useWindowDimensions, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Screen as BaseScreen, useMoreBandInset, type ScreenScroll} from '../Screen';
import {BackLink, type BackLinkProps} from './BackLink';
import {Dock, DockSpill, isSocialGroup, type DockProps, type DockSpillLevel} from './Dock';
import {DOCK_PAD_TOP, dockBottomPad, dockCap, nextSpill} from './dockLayout';
import {ds} from './roles';
import {MoreBand, MORE_BAND_H} from './MoreBand';
import {Button} from './Button';
import {isBigText} from '../bigText';

/** 빌드 1 구현 틀(SUMMARY Q8): step·form·intro. list·done·state 는 빌드 1 끝에(60h 안이면) */
export type ScreenVariant = 'step' | 'form' | 'intro';

/** 첫 화면(intro)은 버튼이 주인공이라 40% 예외(지금 첫 화면 RoleSelect 와 같은 0.6). 화면 파일은 비율을 고르지 못한다.
 *  단 SocialGroup 이 든 Dock 은 variant 와 상관없이 0.4(R-12 단서, PR #29 리뷰 M4) — dockRatioFor */
export const INTRO_DOCK_RATIO = 0.6;
/** variant 별 정책 한 곳(SUMMARY 2-6 'variant 가 정하는 것') */
export const VARIANT = {
  step: {dockRatio: ds.dock.maxHeightRatio, collapseOnKeyboard: true, fill: false},
  form: {dockRatio: ds.dock.maxHeightRatio, collapseOnKeyboard: true, fill: false},
  intro: {dockRatio: INTRO_DOCK_RATIO, collapseOnKeyboard: false, fill: true},
} as const;

/** Dock 상한 비율: SocialGroup 이면 0.4, 아니면 variant 값 */
export function dockRatioFor(variant: ScreenVariant, dock?: DockProps): number {
  return dock && isSocialGroup(dock.primary) ? ds.dock.maxHeightRatio : VARIANT[variant].dockRatio;
}

export type DsScreenProps = {
  variant: ScreenVariant;
  /** 왼쪽 위 뒤로(스택 화면). 자판이 열려도 남는 한 줄 */
  back?: BackLinkProps;
  /** BackLink 줄 오른쪽(접혀도 남는 한 줄). 예: P6 자판 열림 100% '넘어갈게요'(시안 ds4b, 자판이 열려도 보이게). 줄이 모자라면 아래 줄로 */
  backAside?: React.ReactNode;
  /** 위 영역(단계 머리·화면 제목). form·step 은 자판이 열리면 접힌다 */
  header?: React.ReactNode;
  /** 접혔을 때 BackLink 가 읽어 주는 단계 정보 */
  stepInfo?: string;
  dock?: DockProps;
  children: React.ReactNode;
  /** 본문 맨 끝(Dock 에서 넘친 슬롯 뒤). 예: C3 큰 글자 '복사하기'(넘친 Dock 보조 뒤) */
  tail?: React.ReactNode;
  /** R-12 예외(디자인 #74)를 켠다: 자판이 열린 채 주 버튼 하나만으로도 보이는 창 40%를 넘으면 Dock 을 풀고 주 버튼을 본문(children 뒤·tail 앞)에.
   *  입력 화면(C0-b 등)만 켠다. 끈 화면(기본)은 Dock 유지 — 예: P6 는 200% 자판 열림에서도 '다 썼어요'를 Dock 에(V4-INDEX, PR #82 리뷰 L2) */
  dockReleaseOnKeyboard?: boolean;
  /** 접힘 기준 창 높이(R-15) = 본문 영역 − '더 있음' 띠. 띠 유무와 무관해 스크롤 끝에서 흔들리지 않는다(PR #83 재확인 H1) */
  onViewport?: (h: number) => void;
  scrollRef?: React.Ref<ScreenScroll>;
  /**
   * 글자 1.6배 이상(ui/bigText)에서 머리(header)와 Dock note 를 본문으로 보낸다(BackLink·주 버튼은 그대로 고정).
   * 고정 머리 + Dock 이 본문 창을 줄여 고를 것이 첫 화면에 안 보이던 화면만 켠다(C1: 머리 45%·Dock 34% → 본문 15%, 대기열 44 M3). 기본 꺼짐
   */
  bigTextBody?: boolean;
};

/** 자판 높이(dp, 닫혀 있으면 0). 열림 여부는 > 0 */
function useKeyboardHeight(enabled: boolean) {
  const [h, setH] = useState(0);
  useEffect(() => {
    if (!enabled) {
      return;
    }
    const show = Keyboard.addListener('keyboardDidShow', e => setH(Math.max(1, Math.round(e?.endCoordinates?.height ?? 1))));
    const hide = Keyboard.addListener('keyboardDidHide', () => setH(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [enabled]);
  return enabled ? h : 0;
}

/**
 * v4 화면 틀. 옛 ui/Screen(KAV·첫 포커스·본문 페이드·토스트 자리)을 감싸고, variant 가 Dock 상한·자판 정책을 정한다.
 * Dock 이 상한을 넘으면 note → 보조 순으로 본문 끝(DockSpill)으로 보낸다. 2단계에서도 넘치면 개발 경고(테스트는 dsDockBudget 이 실패시킨다).
 */
export function DsScreen({variant, back, backAside, header, stepInfo, dock, children, tail, scrollRef, dockReleaseOnKeyboard = false, onViewport, bigTextBody = false}: DsScreenProps) {
  const v = VARIANT[variant];
  const {width, height, fontScale} = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const kb = useKeyboardHeight(v.collapseOnKeyboard);
  const collapsed = kb > 0;
  const [spill, setSpillState] = useState<DockSpillLevel>(0);
  // PR #82 리뷰 L4: 한 번 그리는 사이 onLayout 이 두 번 와도 오래된 값으로 판단하지 않게 지금 값을 ref 로도 든다
  const spillRef = useRef<DockSpillLevel>(0);
  const setSpill = (n: DockSpillLevel) => {
    spillRef.current = n;
    setSpillState(n);
  };
  const bigBody = bigTextBody && isBigText(fontScale);
  // 큰 글자 본문 모드: note 는 처음부터 본문 끝(DockSpill 1단계)에서 시작한다. 넘치면 기존대로 보조까지(2단계)
  const spillFloor: DockSpillLevel = bigBody && dock?.note ? 1 : 0;
  const ratio = dockRatioFor(variant, dock);
  // R-15(PR #29 리뷰 M3): 자판이 열리면 상한은 실제로 보이는 창(창 높이 - 자판) 기준
  const visible = Math.max(0, height - kb);
  const cap = dockCap(visible, ratio);

  // 창 크기·글자 배율·자판·Dock 문구가 바뀌면 다시 Dock 에 다 넣고 재본다(리뷰 L1).
  const dockKey = dock
    ? [isSocialGroup(dock.primary) ? dock.primary.social.map(x => x.label).join('|') : `${dock.primary.label}|${dock.primary.disabled ? dock.primary.disabledReason ?? '' : ''}|${dock.primary.loading ? 'L' : ''}|${dock.primary.kind ?? ''}|${dock.primary.icon ?? ''}`, `${dock.secondary?.label ?? ''}|${dock.secondary?.kind ?? ''}|${dock.secondary?.icon ?? ''}`, dock.note?.text ?? ''].join('/') // PR #83 리뷰 L3: Dock 높이를 바꾸는 kind·icon 도
    : '';
  // R-12 예외(디자인 결정 11-19, PR #74): 자판이 열린 채 주 버튼 하나만으로도 보이는 창의 40%를 넘으면 Dock 을 풀고
  //   주 버튼을 본문(입력 바로 아래, children 뒤·tail 앞)에 둔다. 자판이 닫히면 다시 Dock. 소셜 묶음은 해당 없음(자판 없는 화면)
  //   PR #82 리뷰 L3: 같은 조건(창·배율·자판·문구)에서 한 번 풀렸으면 기억해, 다시 그 조건이 되면 Dock 을 그렸다 지우는 프레임 없이 바로 푼다
  const [undock, setUndock] = useState(false);
  const releasedFor = useRef(new Set<string>());
  const condKey = `${width}|${height}|${fontScale}|${kb}|${dockKey}`;
  useEffect(() => {
    const known = releasedFor.current.has(condKey);
    const start: DockSpillLevel = known ? 2 : spillFloor;
    spillRef.current = start;
    setSpillState(start);
    setUndock(known);
  }, [condKey, spillFloor]);

  const onDockHeight = (content: number, rendered: DockSpillLevel = spillRef.current) => {
    if (!dock) {
      return;
    }
    // PR #83 리뷰 L4: 지금 단계로 그린 Dock 의 측정만 쓴다(한 번 그리기 전에 온 두 번째 측정은 옛 배치라 버린다, P1 M9 와 같은 원칙)
    if (rendered !== spillRef.current) {
      return;
    }
    // 자판이 열리면 아래 내비 inset 은 자판이 덮는다 → 재는 높이에서 뺀다(리드 지시 11-19, R-12 예외 측정)
    const total = content + DOCK_PAD_TOP + dockBottomPad(kb > 0 ? 0 : insets.bottom);
    const level = spillRef.current;
    const next = nextSpill(level, total, cap, {secondary: !!dock.secondary, note: !!dock.note});
    // even(대등한 두 답, #190 리뷰 L1): 보조만 본문으로 내리면 두 답이 갈라져 한쪽이 먼저 손에 닿는다 → 둘을 함께 본문 끝으로
    if (dock.even && next >= 2 && !isSocialGroup(dock.primary)) {
      releasedFor.current.add(condKey);
      setSpill(2);
      setUndock(true);
      return;
    }
    if (next !== level) {
      setSpill(next);
      return;
    }
    if (total > cap) {
      if (kb > 0) {
        // 소셜 묶음 화면에는 입력이 없다: 자판은 스택 위 다른 화면 것(C0-a 가 C0-b 밑에 남아 있을 때) → 풀지도 경고하지도 않는다
        if (dockReleaseOnKeyboard && !isSocialGroup(dock.primary)) {
          releasedFor.current.add(condKey);
          setUndock(true);
        }
      } else if (__DEV__) {
        console.warn(`[DS] Dock 이 상한(${cap})을 넘어요(${total}). 슬롯 문구를 줄이거나 행동을 본문으로 옮기세요.`);
      }
    }
  };
  const primary = dock && !isSocialGroup(dock.primary) ? dock.primary : null;
  const bandInset = useMoreBandInset(!!dock && !undock, kb > 0); // #315 QA-2 r2 L3: 자판이 열려 Dock 이 풀려도 여백 0

  const top =
    back || (header && !bigBody) ? (
      <View style={styles.top} testID="ds-screen-top">
        {back ? (
          backAside ? (
            <View style={styles.backRow}>
              <BackLink {...back} context={collapsed ? stepInfo ?? back.context : back.context} />
              {backAside}
            </View>
          ) : (
            <BackLink {...back} context={collapsed ? stepInfo ?? back.context : back.context} />
          )
        ) : null}
        {collapsed || bigBody ? null : header}
      </View>
    ) : undefined;

  return (
    <BaseScreen
      top={top}
      fill={v.fill}
      // 안전망(#190): fill(intro)이어도 본문이 창보다 길면 스크롤한다. 들어가면 스크롤이 생기지 않는다 — 200%에서 본문 끝 버튼에 닿지 못하던 P2 결함의 재발 방지
      fillScrollable
      // 옛 Screen 은 창 높이 × 비율로 자른다 → 보이는 창 기준 상한과 같아지게 비율을 환산
      dockMaxRatio={height > 0 ? cap / height : ratio}
      scrollRef={scrollRef}
      // #315 QA-2 M1: Dock 이 없으면 띠 아래에 내비게이션 여백(useMoreBandInset)이 붙는다 → 접힘 창에서도 함께 뺀다
      onBodyArea={onViewport ? h => onViewport(h - MORE_BAND_H - bandInset) : undefined}
      moreBand={<MoreBand />}
      moreBandInset={bandInset}
      bottom={dock && !undock ? <Dock {...dock} spill={spill} onContentHeight={onDockHeight} /> : undefined}>
      {bigBody && header && !collapsed ? <View testID="ds-header-in-body" style={styles.headerInBody}>{header}</View> : null}
      {children}
      {undock && primary ? (
        <View testID="dock-undocked">
          <Button
            kind={primary.kind ?? 'primary'}
            size="dock"
            label={primary.label}
            onPress={primary.onPress}
            disabled={primary.disabled}
            loading={primary.loading}
            loadingLabel={primary.loadingLabel}
            disabledReason={primary.disabledReason}
            icon={primary.icon}
            accessibilityHint={primary.accessibilityHint}
            testID={primary.testID}
          />
        </View>
      ) : null}
      {dock ? <DockSpill secondary={dock.secondary} note={dock.note} even={dock.even} spill={undock ? 2 : spill} /> : null}
      {tail}
    </BaseScreen>
  );
}

const styles = StyleSheet.create({
  top: {gap: ds.space.group, paddingBottom: ds.space.group},
  headerInBody: {gap: ds.space.group},
  backRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: ds.space.group},
});
