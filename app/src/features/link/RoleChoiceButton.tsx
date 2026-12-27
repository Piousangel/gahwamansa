import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {ds} from '../../ui/ds/roles';
import {color, FONT_SCALE_MAX} from '../../ui/tokens';
import {keepAllChildren, koreanTextProps} from '../../ui/koreanText';
import {Icon} from '../../ui/assets/icons';
import {keepTail} from '../../lib/keepTail';

// 첫 화면 역할 선택 버튼(v3 FamilyAlbum·Kinfolk 단일 팔레트):
// 노랑·연파랑 박스 잡탕 폐기 → 순백 인화지(#FFFDF9) + 좌측 호두/솔숲 원형 메달리온 + 균일 1.5px 보더 + 소프트 그림자.
type Props = {tone: 'parent' | 'child'; title: string; sub: string; onPress: () => void};

export function RoleChoiceButton({tone, title, sub, onPress}: Props) {
  const isParent = tone === 'parent';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${sub}`}
      onPress={onPress}
      style={({pressed}) => roleChoiceStyle(tone, pressed)}>
      <View style={styles.row}>
        <View
          testID={`role-medallion-${tone}`}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.medallion, isParent ? styles.medallionParent : styles.medallionChild]}>
          <Icon name={isParent ? 'icon-sun' : 'icon-family'} size={18} color={isParent ? ds.color.action : ds.color.done} />
        </View>
        <Text {...koreanTextProps} maxFontSizeMultiplier={FONT_SCALE_MAX} style={styles.title}>
          {keepAllChildren(title)}
        </Text>
        <Icon name="icon-chevron-right" size={20} color={isParent ? ds.color.action : ds.color.done} />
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
  {
    backgroundColor: pressed ? ds.color.actionSoft : ds.color.card,
    borderColor: tone === 'parent' ? ds.color.action : ds.color.paperEdge,
  },
  pressed ? styles.pressed : null,
];

const styles = StyleSheet.create({
  base: {
    minHeight: 88,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: ds.color.action,
    paddingTop: 12,
    paddingBottom: 12,
    paddingLeft: 12,
    paddingRight: 10,
    justifyContent: 'center',
    boxShadow: '0px 4px 16px rgba(38, 28, 20, 0.07)',
  },
  pressed: {transform: [{scale: 0.98}]},
  medallion: {padding: 5, borderRadius: 999, alignItems: 'center', justifyContent: 'center', flexShrink: 0},
  medallionParent: {backgroundColor: ds.color.actionSoft},
  medallionChild: {backgroundColor: ds.color.doneSoft},
  row: {flexDirection: 'row', alignItems: 'center', gap: 6},
  title: {flex: 1, minWidth: 0, fontSize: 26, lineHeight: 32, letterSpacing: -0.6, fontWeight: 'bold', color: color.inkTitle},
  sub: {fontSize: 20, lineHeight: 26, marginTop: 4, color: color.inkBody},
});
