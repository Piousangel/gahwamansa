import React from 'react';
import {Pressable, StyleSheet, Text as RNText} from 'react-native';
import {Icon} from '../assets/icons';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {useAudience} from './audience';
import {type ButtonProps} from './Button';
import {ds, roleMark, roleText} from './roles';

/**
 * 설정 들어가기(톱니 아이콘 + 글자, 소프트 한지 필 — HTML 기본 밑줄 0%).
 * 어르신·자녀 공용(audience 별 아이콘 24/20 · 터치 48dp+ · 면 + 아이콘 동시 제공으로 R-08 충족).
 */
export function SettingsLink({label, onPress, buttonRef, testID}: Pick<ButtonProps, 'label' | 'onPress' | 'buttonRef' | 'testID'>) {
  const a = useAudience();
  const r = roleText('link', a, 'action');
  const iconSize = a === 'elder' ? 24 : 20;
  return (
    <Pressable
      ref={buttonRef}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({pressed}) => [
        styles.pill,
        a === 'elder' ? styles.pillElder : styles.pillChild,
        pressed ? styles.pillPressed : null,
      ]}>
      {({pressed}) => (
        <>
          <Icon name="icon-settings" size={iconSize} color={pressed ? ds.color.actionPressed : ds.color.action} />
          <RNText
            {...koreanTextProps}
            {...roleMark('link')}
            maxFontSizeMultiplier={r.maxFontSizeMultiplier}
            style={[r.style, styles.label, pressed ? styles.labelPressed : null]}>
            {keepAllChildren(label)}
          </RNText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: ds.color.paperSoft,
    borderWidth: 1,
    borderColor: ds.color.paperEdge,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  pillElder: {
    minHeight: ds.touch.elder.link,
  },
  pillChild: {
    minHeight: ds.touch.child.min,
  },
  pillPressed: {
    backgroundColor: ds.color.actionSoft,
    borderColor: ds.color.action,
  },
  label: {
    color: ds.color.action,
    textDecorationLine: 'none',
  },
  labelPressed: {
    color: ds.color.actionPressed,
  },
});
