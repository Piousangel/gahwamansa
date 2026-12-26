import React from 'react';
import {StyleSheet, Text as RNText, View} from 'react-native';
import {keepAllChildren, koreanTextProps} from './koreanText';
import {ds, roleText} from './ds/roles';

// AI 고지 한 줄(디자인 #95 최종, 법무 체크리스트): 사진 바로 아래 'AI가 만든 그림·실제 장소가 아니에요'.
// v7 시각 위계 분리: paperSoft(#EFE8DC) 라운드 띠 + inkSub(#594533, 7.42:1 AAA, 최소 20px, 확대 상한 1.5)로
// 본문 회상 질문(22px #2B2118)과 뚜렷하게 구분하면서도 법적 고지 가독성 100% 보존.
export function AiNotice({text, testID = 'ai-notice'}: {text: string; testID?: string}) {
  const r = roleText('sub', 'elder', 'muted');
  return (
    <View style={styles.pill}>
      <RNText {...koreanTextProps} testID={testID} maxFontSizeMultiplier={ds.fontScaleCap.fixed} style={r.style}>
        {keepAllChildren(text)}
      </RNText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    backgroundColor: ds.color.paperSoft,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ds.color.paperEdge,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
});
