import React, {useEffect, useRef, useState, type RefObject} from 'react';
import {Animated, Modal, Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {FONT_SCALE_MAX, color, font, radius, shadow, size, touch} from './tokens';
import {Text20} from './Text20';
import {Icon} from './assets/icons';
import {MoreBand} from './ds/MoreBand';
import {useAudience} from './ds/audience';
import {useModalFocus} from './a11y';
import {useToastModalGuard} from './toastPlacement';
import {useFadeIn} from './useFadeIn';

/** 상태 표시줄 끝에서 시트까지 띄우는 최소 여백 */
const TOP_SAFE_GAP = 12;

type SheetAction = {
  label: string;
  onPress: () => void;
  /** TalkBack R8: 비활성이면 이유를 힌트로 읽는다(보이는 이유 줄은 중복 읽기 막음) */
  disabled?: boolean;
  disabledReason?: string;
};
type Props = {
  visible: boolean;
  title: string;
  body?: string;
  /** 본문 대신(또는 아래) 넣을 내용 */
  children?: React.ReactNode;
  primary?: SheetAction;
  /** 보조 버튼(예: "다음에 볼게요"). 누르면 그 함수만 부른다(닫기는 호출부가 결정). */
  secondary?: SheetAction;
  /** X·밖 누르기·안드로이드 뒤로 */
  onClose: () => void;
  /** X 버튼 읽는 이름(예: "닫기"). ui/ 는 문구를 모르므로 호출부가 copy 에서 넘긴다 */
  closeLabel: string;
  /** TalkBack R12: 닫히면 포커스를 돌려줄 요소(이 시트를 연 버튼) */
  returnFocusRef?: RefObject<unknown>;
  /** 모달 안 오류 한 줄(리뷰 M2: 모달 위 토스트는 Modal 창 밑에 그려져 안 보인다). 버튼 바로 위, 화면 읽기 polite */
  error?: string | null;
  /** 진행 중(요청 처리 중)에는 X·밖 누르기·안드로이드 뒤로·버튼을 막아 취소 오인을 방지한다 */
  busy?: boolean;
  testID?: string;
};

/**
 * 아래 시트(README §12). 겹쳐 열지 않는다. audience 에 따라 터치 최솟값을 맞춘다(어르신 64 · 자녀 56).
 * 닫는 길: X · 보조 버튼 · 밖 누르기 · 안드로이드 뒤로(busy 중에는 차단). 열리면 포커스가 제목으로, 닫히면 연 버튼으로(R12).
 * Android 는 Modal 이 별도 창이라 바깥 화면을 읽지 않는다(iOS 는 accessibilityViewIsModal).
 * 모션: 불투명도만 300ms(위치 이동 없음, 동작 줄이기면 바로).
 */
export function BottomSheet({visible, title, body, children, primary, secondary, onClose, closeLabel, returnFocusRef, error, busy = false, testID}: Props) {
  const titleRef = useRef<React.ComponentRef<typeof View>>(null);
  const openFocus = useModalFocus(visible, titleRef, returnFocusRef);
  useToastModalGuard(visible); // 열려 있는 동안 토스트를 띄우지 않는다(UX U2)
  const insets = useSafeAreaInsets();
  const {opacity, start} = useFadeIn(visible);
  const elder = useAudience() === 'elder';
  const closeMin = elder ? size.touchMin : touch.childRecommended;
  const buttonMin = elder ? size.touchMin : touch.childButton;
  const handleClose = () => {
    if (!busy) {
      onClose();
    }
  };

  // 본문 넘침(R-19): 200%에서 선택 카드·안내가 넘치면 아래에 '더 있음' 띠, 끝까지 내리면 숨김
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

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onShow={() => {
        start();
        openFocus();
      }}
      onRequestClose={handleClose}>
      <Animated.View testID="sheet-root" style={[styles.root, {opacity, paddingTop: Math.max(TOP_SAFE_GAP, insets.top + TOP_SAFE_GAP)}]}>
        {/* 밖 누르기 = 닫기. 화면 읽기에서는 X 버튼이 같은 일을 하므로 숨긴다 */}
        <Pressable testID="sheet-scrim" style={styles.scrim} onPress={handleClose} accessible={false} importantForAccessibility="no" />
        <View
          testID={testID ?? 'sheet-panel'}
          accessibilityViewIsModal
          style={[styles.panel, {paddingBottom: Math.max(28, 16 + insets.bottom)}]}>
          <View testID="sheet-handle" style={styles.handle} importantForAccessibility="no" accessibilityElementsHidden />
          <View style={styles.head}>
            <View ref={titleRef} accessible accessibilityRole="header" style={styles.titleWrap}>
              <Text20 size={24} weight="bold" maxFontSizeMultiplier={FONT_SCALE_MAX} style={styles.title}>
                {title}
              </Text20>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={closeLabel}
              accessibilityState={{disabled: busy}}
              disabled={busy}
              onPress={handleClose}
              style={({pressed}) => [
                styles.close,
                {minWidth: closeMin, minHeight: closeMin},
                pressed ? styles.pressedSoft : null,
                busy ? styles.closeDisabled : null,
              ]}>
              <Icon name="icon-close" size={28} color={busy ? color.disabledInk : color.inkTitle} />
            </Pressable>
          </View>
          <ScrollView
            testID="sheet-scroll"
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            scrollEventThrottle={64}
            onLayout={e => measure({view: e.nativeEvent.layout.height})}
            onContentSizeChange={(_w, h) => measure({content: h})}
            onScroll={onScroll}
            onScrollEndDrag={onScroll}
            onMomentumScrollEnd={onScroll}>
            {body ? <Text20 size={20}>{body}</Text20> : null}
            {children}
          </ScrollView>
          {more ? <MoreBand /> : null}
          {/* 알림 영역(live region)은 항상 마운트해 두어 오류가 새로 나타날 때 화면 읽기가 놓치지 않게 한다 */}
          <View testID="sheet-error-region" accessibilityLiveRegion="polite" style={error ? null : styles.none}>
            {error ? (
              <Text20 testID="sheet-error" size={20} weight="bold" accessibilityLiveRegion="polite" style={styles.error}>
                {error}
              </Text20>
            ) : null}
          </View>
          {primary ? <SheetButton action={primary} kind="primary" minHeight={buttonMin} forceDisabled={busy} /> : null}
          {secondary ? <SheetButton action={secondary} kind="secondary" minHeight={buttonMin} forceDisabled={busy} /> : null}
        </View>
      </Animated.View>
    </Modal>
  );
}

function SheetButton({
  action,
  kind,
  minHeight,
  forceDisabled,
}: {
  action: SheetAction;
  kind: 'primary' | 'secondary';
  minHeight: number;
  forceDisabled: boolean;
}) {
  const {label, onPress, disabled, disabledReason} = action;
  const blocked = !!disabled || forceDisabled;
  const primary = kind === 'primary';
  return (
    <View>
      {disabled && disabledReason ? (
        <Text20 size={20} style={styles.reason} importantForAccessibility="no" accessibilityElementsHidden>
          {disabledReason}
        </Text20>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={disabled ? disabledReason : undefined}
        accessibilityState={{disabled: blocked}}
        disabled={blocked}
        onPress={onPress}
        style={({pressed}) => [
          styles.button,
          {minHeight},
          primary ? (pressed ? styles.primaryPressed : styles.primary) : pressed ? styles.pressedSoft : null,
          blocked ? styles.disabled : null,
        ]}>
        <Text20
          size={20}
          weight="bold"
          maxFontSizeMultiplier={FONT_SCALE_MAX}
          style={[primary ? styles.primaryText : styles.secondaryText, blocked ? styles.disabledText : null]}>
          {label}
        </Text20>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, justifyContent: 'flex-end'},
  scrim: {...StyleSheet.absoluteFill, backgroundColor: color.scrim},
  panel: {
    backgroundColor: color.card, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet,
    paddingHorizontal: 20, paddingTop: 10, gap: 12, maxHeight: '90%', boxShadow: shadow.lifted,
  },
  handle: {alignSelf: 'center', width: 48, height: 5, borderRadius: 3, backgroundColor: color.lineGhost},
  head: {flexDirection: 'row', alignItems: 'flex-start', gap: 8},
  titleWrap: {flex: 1, paddingTop: 12},
  title: {fontFamily: font.title, color: color.inkTitle},
  close: {alignItems: 'center', justifyContent: 'center', borderRadius: 32},
  closeDisabled: {opacity: 0.45},
  bodyScroll: {flexGrow: 0, flexShrink: 1},
  bodyContent: {paddingBottom: 4},
  none: {display: 'none'},
  button: {borderRadius: radius.childCard, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16},
  primary: {backgroundColor: color.action},
  primaryPressed: {backgroundColor: color.actionPressed},
  primaryText: {color: color.onAction, textAlign: 'center'},
  secondaryText: {color: color.action, textAlign: 'center', textDecorationLine: 'underline'},
  pressedSoft: {backgroundColor: color.actionSoft},
  disabled: {backgroundColor: color.disabledBg},
  disabledText: {color: color.disabledInk, textDecorationLine: 'none'},
  reason: {textAlign: 'center', marginBottom: 6, color: color.inkSub},
  error: {color: color.dangerInk},
});
