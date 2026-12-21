import React, {useEffect, useRef} from 'react';
import {Animated, Image, Modal, Pressable, ScrollView, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Text20} from '../../ui/Text20';
import {color, FONT_SCALE_MAX, size, space} from '../../ui/tokens';
import {useMotionMode} from '../../ui/motion';
import {focusLater} from '../../ui/screenTitle';
import {appCopy, copy} from '../../copy/copy';

const p = copy.photo;

// B1 사진 크게 보기(시안 P4_zoom_review, 디자인 W0 DZ-06). 한 장을 크게 보는 것만(핀치·확대 없음).
// - 닫기: 위 왼쪽 '닫기'(64)와 안드로이드 뒤로(Modal onRequestClose)만. 사진을 다시 눌러 닫지 않는다(실수 방지).
// - AI 표기는 크게 보기에서도 늘 보임(캡션 아래).
// - 모션: 300ms 페이드 + 살짝 커짐(.96→1), 동작 줄이기·화면 읽기면 페이드만.
// - 읽기: 열리면 포커스 '사진 크게 보기, {caption}, AI가 만든 그림'(11절 2c) → '닫기'. 닫히면 사진(폴라로이드)으로 복귀(호출부).
// - 320×640·200% 장문 캡션도 잘리거나 상단 닫기 버튼을 밀어내지 않도록 상단 닫기 고정 + 본문/캡션 세로 스크롤 가능 구조.
// TODO(디자인 P4_zoom_landscape): 크게 보기만 가로 허용은 화면 방향 고정을 푸는 네이티브 작업이 필요해 빌드 1 세로만.
export function PhotoZoom({visible, uri, caption, onClose}: {visible: boolean; uri: string; caption: string; onClose: () => void}) {
  const insets = useSafeAreaInsets();
  const mode = useMotionMode();
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.96)).current;
  const titleRef = useRef<React.ComponentRef<typeof View>>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (!visible) {
      opacity.setValue(0);
      scale.setValue(0.96);
      return undefined;
    }
    scrollRef.current?.scrollTo?.({y: 0, animated: false});
    const full = mode === 'full';
    const a = Animated.parallel([
      Animated.timing(opacity, {toValue: 1, duration: 300, useNativeDriver: true}),
      Animated.timing(scale, {toValue: 1, duration: full ? 300 : 0, useNativeDriver: true}),
    ]);
    a.start();
    const cancel = focusLater(() => titleRef.current);
    return () => {
      a.stop();
      cancel();
    };
  }, [visible, mode, opacity, scale]);
  const label = p.zoom_a11y.split('{caption}').join(caption);
  return (
    <Modal testID="zoom-modal" visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View testID="zoom-view" style={[styles.root, {opacity, paddingTop: insets.top + space.sm + size.touchMin}]}>
        {/* 사진·캡션 본문: 상단 닫기 영역 아래에서 스크롤(짧으면 세로 가운데, 200% 장문 캡션은 세로 스크롤) */}
        <ScrollView
          ref={scrollRef}
          testID="zoom-scroll"
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, {paddingBottom: insets.bottom + space.lg}]}
          bounces={false}>
          {/* 사진: 누르는 요소가 아니다(다시 눌러 닫기 없음). 읽기는 한 덩어리 라벨 */}
          <Animated.View testID="zoom-photo" ref={titleRef} accessible accessibilityRole="image" accessibilityLabel={label} style={[styles.photoWrap, {transform: [{scale}]}]}>
            <Image source={{uri}} style={styles.photo} resizeMode="contain" />
            <Text20 size={28} weight="bold" style={styles.caption} accessibilityElementsHidden importantForAccessibility="no">
              {caption}
            </Text20>
            <Text20 style={styles.ai} accessibilityElementsHidden importantForAccessibility="no">
              {appCopy.ai_photo_label}
            </Text20>
          </Animated.View>
        </ScrollView>
        {/* 읽기 순서: 사진 → 닫기(시안 11절 2c). 닫기는 뒤에 두고 위 왼쪽에 절대 위치(리뷰 L1) */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={p.zoom_close}
          onPress={onClose}
          hitSlop={8}
          style={({pressed}) => [styles.close, {top: insets.top + space.sm}, pressed ? styles.pressed : null]}>
          <Text20 size={22} weight="bold" maxFontSizeMultiplier={FONT_SCALE_MAX} style={styles.closeText}>
            {p.zoom_close}
          </Text20>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: color.paper},
  scroll: {flex: 1},
  scrollContent: {flexGrow: 1, justifyContent: 'center', paddingHorizontal: space.screenX, paddingTop: space.xs},
  close: {position: 'absolute', left: space.screenX, minHeight: size.touchMin, minWidth: size.touchMin, justifyContent: 'center', paddingHorizontal: space.sm},
  pressed: {opacity: 0.6},
  closeText: {color: color.ink, textDecorationLine: 'underline'}, // 누르는 파랑 글자 = 밑줄(R-08)
  photoWrap: {gap: space.sm},
  photo: {width: '100%', aspectRatio: 272 / 236, backgroundColor: color.paperSoft},
  caption: {textAlign: 'center', color: color.inkTitle},
  ai: {textAlign: 'center', color: color.inkBody},
});
