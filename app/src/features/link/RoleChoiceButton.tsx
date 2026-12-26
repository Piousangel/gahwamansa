import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {color, FONT_SCALE_MAX} from '../../ui/tokens';
import {keepAllChildren, koreanTextProps} from '../../ui/koreanText';
import {Icon} from '../../ui/assets/icons';
import {keepTail} from '../../lib/keepTail';

// 첫 화면 역할 선택 버튼(Toss 시니어·Apple Health 톤):
// 플라스틱 3D 하단 립(borderBottomWidth) 폐기 → 단일 라운드 서피스 + 소프트 그림자 + 균일 1.5px 보더 + 눌림 scale(0.98).
type Props = {tone: 'parent' | 'child'; title: string; sub: string; onPress: () => void};

export function RoleChoiceButton({tone, title, sub, onPress}: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      onPress={onPress}
      style={({pressed}) => roleChoiceStyle(tone, pressed)}>
      <View style={styles.row}>
        <Text {...koreanTextProps} maxFontSizeMultiplier={FONT_SCALE_MAX} style={styles.title}>
          {keepAllChildren(title)}
        </Text>
        <Icon name="icon-chevron-right" size={26} color={color.ink} />
      </View>
      {/* N52: 320dp·150% 에서 "가족에게 받은 번호를 / 써요" → 끝 두 어절을 붙인다(읽기 이름은 위 accessibilityLabel 그대로) */}
      <Text {...koreanTextProps} maxFontSizeMultiplier={FONT_SCALE_MAX} style={styles.sub}>
        {keepAllChildren(keepTail(sub))}
      </Text>
    </Pressable>
  );
}

// 눌림 여부에 따른 버튼 모양(테스트에서 직접 확인)
export const roleChoiceStyle = (tone: Props['tone'], pressed: boolean) => [
  styles.base,
  {backgroundColor: pressed ? color.actionSoft : tone === 'parent' ? color.accentSun : color.sky},
  pressed ? styles.pressed : null,
];

const styles = StyleSheet.create({
  base: {
    minHeight: 88,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: color.ink,
    paddingTop: 14,
    paddingBottom: 14,
    paddingLeft: 18,
    paddingRight: 14,
    justifyContent: 'center',
    boxShadow: '0px 4px 14px rgba(45, 34, 24, 0.10)',
  },
  // 눌림: 부드러운 표면 톤 전환 + scale(0.98) (플라스틱 3D 립·수직 점프 없음)
  pressed: {transform: [{scale: 0.98}]},
  row: {flexDirection: 'row', alignItems: 'center', gap: 6},
  title: {flex: 1, minWidth: 0, fontSize: 26, lineHeight: 33, fontWeight: 'bold', color: color.inkTitle},
  sub: {fontSize: 20, lineHeight: 27, marginTop: 2, color: color.inkBody},
});
