import React from 'react';
import {StyleSheet, Text as RNText, View} from 'react-native';
import {keepAllChildren, koreanTextProps} from './koreanText';
import {ds, roleText} from './ds/roles';

// AI 고지 한 줄(디자인 #95 최종, 법무 체크리스트): 사진 바로 아래 'AI가 만든 그림·실제 장소가 아니에요'.
// v3: 투박한 회색 테두리 상자 제거 → 사진 바로 아래 조용한 갤러리 캡션 1줄(inkSub #554638 AAA 7.98:1, 최소 20px, 확대 상한 1.5 보존).
export function AiNotice({text, testID = 'ai-notice'}: {text: string; testID?: string}) {
  const r = roleText('sub', 'elder', 'muted');
  return (
    <View style={styles.caption}>
      <RNText {...koreanTextProps} testID={testID} maxFontSizeMultiplier={ds.fontScaleCap.fixed} style={r.style}>
        {keepAllChildren(text)}
      </RNText>
    </View>
  );
}

const styles = StyleSheet.create({
  caption: {
    alignSelf: 'flex-start',
    marginTop: 2,
  },
});
