/**
 * 가화만사성 v5.0 한글 어절 단위 줄바꿈 Text 래퍼 (P2-1).
 * - Android: U+2060 WORD JOINER(keepAllChildren) + textBreakStrategy="balanced"로 외톨이 음절 깨짐 차단.
 * - iOS: lineBreakStrategyIOS="hangul-word" 적용.
 */
import React from 'react';
import {Text, type TextProps} from 'react-native';
import {keepAllChildren} from '../../ui/koreanText';

export function KoText({children, ...rest}: TextProps) {
  return (
    <Text
      lineBreakStrategyIOS="hangul-word"
      textBreakStrategy="balanced"
      {...rest}>
      {keepAllChildren(children)}
    </Text>
  );
}
