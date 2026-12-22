import React, {useEffect, useRef, useState, type RefObject} from 'react';
import {Animated, Modal, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {color, font, radius} from './tokens';
import {Text20} from './Text20';
import {BigButton} from './BigButton';
import {Icon} from './assets/icons';
import {MoreBand} from './ds/MoreBand';
import {useModalFocus} from './a11y';
import {useToastModalGuard} from './toastPlacement';
import {useFadeIn} from './useFadeIn';

/** 카드 위아래 최소 여백 */
const SCRIM_Y = 32;
/** 상태 표시줄·내비게이션 막대 끝에서 카드까지 띄우는 간격 */
const SAFE_GAP = 12;

export type DialogAction = {
  label: string;
  onPress: () => void;
  /** 맨 위(첫 번째)가 안전한 주 버튼. 기본: 첫 번째 primary, 나머지 secondary. */
  kind?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  /** TalkBack R8: 비활성이면 이유를 버튼 위 글자 + 힌트로 */
  disabled?: boolean;
  disabledReason?: string;
};

type Props = {
  visible: boolean;
  title: string;
  body?: string;
  /** 제목 아래·본문 위에 넣을 내용(예: P6 음절 칸). 본문과 같은 스크롤 안이라 150%에서도 버튼은 아래에 남는다. */
  children?: React.ReactNode;
  /** 1~3개, 세로로 쌓는다. 선택지가 곧 닫는 길(X 없음, 밖 눌러도 안 닫힘). */
  actions: DialogAction[];
  /** 되돌릴 수 없는 행동(P9 2단계·C8 지우기)일 때만 준다: 경고 칩 글자(예: "조심하세요") + 경고 아이콘.
   *  로그아웃·그만 보여 주기 같은 확인에는 주지 않는다(impl-drift #6). 위험 버튼 자체는 actions 의 kind:'danger'.
   *  ui/ 는 문구를 모르므로 글자는 호출부가 copy 에서 넘긴다(ARCHITECTURE §2). */
  warningLabel?: string;
  /** 안드로이드 뒤로. 없으면 맨 위(안전한) 선택지를 누른 것과 같다(그 선택지가 비활성·로딩이면 무시). */
  onBack?: () => void;
  /** TalkBack R12: 닫히면 포커스를 돌려줄 요소(이 대화상자를 연 버튼) */
  returnFocusRef?: RefObject<unknown>;
  /** 여는 그리기에서 연 버튼이 사라지고 returnFocusRef 가 다른 요소를 가리킬 때 true(200% 자판 '다 썼어요' → Dock 버튼).
   *  TalkBack 은 돌아갈 요소가 없으니 Android 도 닫힌 뒤 앱이 보낸다(useModalFocus). 닫히는 그리기의 값으로 본다 */
  returnFocusReplaced?: boolean;
  /** 모달 안 오류 한 줄(리뷰 M2: 모달 위 토스트는 Modal 창 밑에 그려져 안 보인다). 버튼 바로 위, 화면 읽기 polite */
  error?: string | null;
  testID?: string;
};

/**
 * 어르신 대화상자(README §12): 지금 하던 일을 멈추고 꼭 답할 때만, 하루 한 번 이하. 단순 안내는 Banner, 오류는 오류 패널.
 * 접근성: alertdialog + accessibilityViewIsModal(iOS), Android 는 Modal 이 별도 창이라 TalkBack 포커스가 안에 갇힌다.
 * 열리면 300ms 뒤 포커스가 제목으로, 닫히면 연 버튼으로(TalkBack R2·R12). 열기 모션은 불투명도만 300ms(동작 줄이기면 바로).
 */
export function Dialog({visible, title, body, children, actions, warningLabel, onBack, returnFocusRef, returnFocusReplaced, error, testID}: Props) {
  const titleRef = useRef<React.ComponentRef<typeof View>>(null);
  const openFocus = useModalFocus(visible, titleRef, returnFocusRef, returnFocusReplaced);
  useToastModalGuard(visible); // 열려 있는 동안 토스트를 띄우지 않는다(UX U2)
  const {opacity, start} = useFadeIn(visible);
  // Modal 이 statusBarTranslucent·navigationBarTranslucent 라 200%로 카드가 커져도 상태 표시줄·내비게이션 막대와 겹치지 않게(ui/ds/Dialog 와 같은 기준)
  const insets = useSafeAreaInsets();
  const edge = {paddingTop: Math.max(SCRIM_Y, insets.top + SAFE_GAP), paddingBottom: Math.max(SCRIM_Y, insets.bottom + SAFE_GAP)};

  // 리뷰 M1: 이중 요청 방지. 한 번 실행하면 호출부가 다시 그려 줄 때(로딩 표시·오류 등 actions 새로 받음)까지 무시
  const fired = useRef(false);
  useEffect(() => {
    fired.current = false;
  }, [actions, visible, error]);
  const anyLoading = actions.some(a => a.loading);
  const fire = (a: DialogAction | undefined) => {
    if (!a || a.disabled || a.loading || anyLoading || fired.current) {
      return;
    }
    fired.current = true;
    a.onPress();
  };

  // 본문 넘침(R-19): 200%·좁은 폭에서 제목·본문이 넘치면 아래에 '더 있음' 띠, 끝까지 내리면 숨김
  const m = useRef({view: 0, content: 0, y: 0});
  const [more, setMore] = useState(false);
  const measure = (next: Partial<{view: number; content: number; y: number}>) => {
    m.current = {...m.current, ...next};
    const {view, content, y} = m.current;
    setMore(view > 0 && content > view + 1 && y + view < content - 4);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const {contentOffset, contentSize, layoutMeasurement} = e.nativeEvent;
    measure({view: layoutMeasurement.height, content: contentSize.height, y: contentOffset.y});
  };
  useEffect(() => {
    if (!visible) {
      m.current = {view: 0, content: 0, y: 0};
      setMore(false);
    }
  }, [visible]);

  const onShow = () => {
    start();
    openFocus();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={onShow}
      onRequestClose={() => {
        if (anyLoading || fired.current) {
          return;
        }
        if (onBack) {
          fired.current = true;
          onBack();
        } else {
          fire(actions[0]);
        }
      }}>
      {/* 어두운 배경: 누를 곳 없음(실수로 닫히지 않게) */}
      <Animated.View testID="dialog-scrim" style={[styles.scrim, edge, {opacity}]}>
        <View testID={testID ?? 'dialog-card'} role="alertdialog" accessibilityViewIsModal style={styles.card}>
          {/* 200%·좁은 폭에서 넘치면 띠·제목·본문이 함께 스크롤되고 오류·버튼 묶음만 아래에 남는다(ui/ds/Dialog 와 같은 기준) */}
          <ScrollView
            testID="dialog-scroll"
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            scrollEventThrottle={64}
            onLayout={e => measure({view: e.nativeEvent.layout.height})}
            onContentSizeChange={(_w, h) => measure({content: h})}
            onScroll={onScroll}
            onScrollEndDrag={onScroll}
            onMomentumScrollEnd={onScroll}>
            {warningLabel ? (
              <View testID="dialog-warning" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.chip}>
                <Icon name="icon-warning" size={24} color={color.onAction} />
                <Text20 testID="dialog-warning-text" weight="bold" style={styles.chipText}>
                  {warningLabel}
                </Text20>
              </View>
            ) : null}
            {/* warningLabel 이 있으면 열릴 때 포커스(제목)에서 경고 띠를 먼저 읽는다(칩은 화면 읽기에서 숨김) */}
            <View
              ref={titleRef}
              accessible
              accessibilityRole="header"
              accessibilityLabel={warningLabel ? `${warningLabel}. ${title}` : undefined}>
              <Text20 size={32} weight="bold" style={styles.title}>
                {title}
              </Text20>
            </View>
            {children}
            {body ? <Text20 size={22}>{body}</Text20> : null}
          </ScrollView>
          {more ? <MoreBand /> : null}
          {/* 알림 영역(live region)은 항상 마운트해 두어 오류가 새로 나타날 때 화면 읽기가 놓치지 않게 한다 */}
          <View testID="dialog-error-region" accessibilityLiveRegion="polite" style={error ? null : styles.none}>
            {error ? (
              <Text20 testID="dialog-error" weight="bold" style={styles.error}>
                {error}
              </Text20>
            ) : null}
          </View>
          <View testID="dialog-actions" style={styles.actions}>
            {actions.map((a, i) => (
              <BigButton
                key={a.label}
                label={a.label}
                onPress={() => fire(a)}
                loading={a.loading}
                disabled={a.disabled || (anyLoading && !a.loading)}
                disabledReason={a.disabled ? a.disabledReason : undefined}
                variant={a.kind ?? (i === 0 ? 'primary' : 'secondary')}
              />
            ))}
          </View>
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {flex: 1, backgroundColor: color.scrim, justifyContent: 'center', paddingHorizontal: 24},
  card: {backgroundColor: color.card, borderRadius: radius.sheet, paddingHorizontal: 20, paddingVertical: 24, gap: 12, maxHeight: '100%'},
  // 200%(#194 p9-confirm2): 띠가 글자 폭만큼 늘어 카드 안쪽 여백을 넘었다 — 띠는 카드 폭 안(maxWidth 100%), 글자는 줄어 줄바꿈(flexShrink)
  chip: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%', gap: 6,
    backgroundColor: color.dangerInk, borderRadius: radius.chip, paddingHorizontal: 12, paddingVertical: 4,
  },
  chipText: {color: color.onAction, flexShrink: 1},
  title: {color: color.inkTitle, fontFamily: font.title},
  // 200%에서 화면을 넘으면 띠·제목·본문이 함께 스크롤되고 버튼은 아래에 남는다
  bodyScroll: {flexGrow: 0, flexShrink: 1},
  bodyContent: {paddingBottom: 4, gap: 12},
  none: {display: 'none'},
  actions: {marginTop: 4},
  error: {color: color.dangerInk},
});
