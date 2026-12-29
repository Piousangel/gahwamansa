import React, {useCallback} from 'react';
import {BackHandler, Pressable, StyleSheet, Text} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {color, FONT_SCALE_MAX, size} from '../ui/tokens';
import {copy} from '../copy/copy';
import {resolveBackDestination} from './backRegistry';
import './parentBackDestination';

// 하드웨어 뒤로가기를 화면이 정한 동작으로 바꾼다(화면이 보일 때만). onBack 이 없으면 기본 동작(스택 뒤로).
export function useBackAction(onBack?: () => void) {
  useFocusEffect(
    useCallback(() => {
      if (!onBack) {
        return undefined;
      }
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        onBack();
        return true;
      });
      return () => sub.remove();
    }, [onBack]),
  );
}

/** 스택에서 뒤로 가면 닿는 화면의 목적지 문구('설정으로' 등). 없으면 null — 화면 안 '돌아가기' 버튼도 같은 말을 쓴다(W-09, #152 리뷰 L) */
export function useBackDestination(): string | null {
  return resolveBackDestination(useNavigation().getState() as never);
}

// 상단 뒤로 바(터치 64 이상). 보이는 글 = 목적지('‹ 설정으로'), 화면 읽기는 화살표 없이 같은 말(전문가 리뷰 W-09·R-14, '‹ 이전' 없앰).
// 목적지: to(onBack 이 스택 밖으로 갈 때 화면이 준다) → course(코스 홈) → 스택 바로 아래 화면(backDestination). 하드웨어 뒤로가기와 같은 동작.
// onBack 을 주지 않으면 스택에서 뒤로 갈 수 있을 때만 보인다(첫 화면에는 없음). 목적지를 모르면 숨는다('이전'으로 돌아가지 않음).
export function BackBar({onBack, course, to}: {onBack?: () => void; course?: boolean; to?: string}) {
  const navigation = useNavigation();
  useBackAction(onBack);
  const action = onBack ?? (navigation.canGoBack() ? () => navigation.goBack() : undefined);
  const dest = to ?? (course ? copy.nav.to.CourseHome : resolveBackDestination(navigation.getState() as never));
  if (!action || !dest) {
    return null;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={dest}
      onPress={action}
      hitSlop={8}
      style={({pressed}) => [styles.bar, pressed ? styles.pressed : null]}>
      <Text maxFontSizeMultiplier={FONT_SCALE_MAX} style={styles.text}>
        {`‹ ${dest}`}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // v3 단일 팔레트 알약 스타일(밑줄 제거): 누름 영역 64 이상 + 균일 1px 호두 테두리 + 소프트 그림자(R-08 테두리 단서 충족)
  bar: {
    minHeight: size.touchMin,
    minWidth: size.touchMin,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: color.card,
    borderWidth: 1,
    borderColor: color.action,
    boxShadow: '0px 2px 6px rgba(38, 28, 20, 0.06)',
  },
  pressed: {backgroundColor: color.actionSoft},
  text: {fontSize: 22, color: color.ink, fontWeight: 'bold'},
});
