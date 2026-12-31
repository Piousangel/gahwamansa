import React from 'react';
import {Share, StyleSheet, View} from 'react-native';
import {GHDS_SPACING} from '../design-system';
import {Card, DsScreen, Heading, Text} from '../ui/ds';
import {copy} from '../copy/copy';
import {useFoldGap} from '../ui/ds/useFoldGap';
import {formatCode} from '../ui/codeInputLogic';

// 번호 보여 주기(역할에 묶이지 않음): 큰 숫자 3자리씩 + 보내기(시스템 공유: 카톡·문자 등).
type Props = {
  code: string;
  title: string;
  lines: string[];
  shareMessage: string; // {번호} 자리에 3자리씩 띄운 번호가 들어간다
  sendLabel: string;
  primaryLabel: string;
  onPrimary: () => void;
  top?: React.ReactNode; // 이전 바 등
  afterLines?: React.ReactNode; // 안내 줄 아래 추가 영역(초대 인사말 고르기 등 — 기존 접힘 묶음 0..N 인덱스를 유지)
  onShare?: () => void; // 보내기를 눌렀을 때(계측, 공유 창을 열기 전)
};

export function CodeShow({code, title, lines, shareMessage, sendLabel, primaryLabel, onPrimary, top, afterLines, onShare}: Props) {
  const shown = formatCode(code);
  const fold = useFoldGap(1 + lines.length, BLOCK_GAP, 1);
  const send = () => {
    onShare?.();
    Share.share({message: shareMessage.split('{번호}').join(shown)}).catch(() => {});
  };
  const a11y = copy.code.show_a11y.split('{앞}').join(code.slice(0, 3).split('').join(' ')).split('{뒤}').join(code.slice(3).split('').join(' '));
  return (
    <DsScreen
      variant="form"
      header={
        <>
          {top}
          <Heading level={1}>{title}</Heading>
        </>
      }
      onViewport={fold.onViewport}
      dock={{primary: {label: sendLabel, onPress: send}, secondary: {label: primaryLabel, onPress: onPrimary}}}>
      <View style={styles.block} onLayout={fold.onBlock} testID="code-show-block">
      <View onLayout={fold.onItem(0)} style={fold.gapStyle(0)} testID="code-show-card">
      <Card tone="outlined" testID="code-show">
        <View accessible accessibilityLabel={a11y} style={styles.center}>
          <Text role="display">{shown}</Text>
        </View>
      </Card>
      </View>
      {lines.map((l, i) => (
        <View key={l} onLayout={fold.onItem(i + 1)} style={fold.gapStyle(i + 1)} testID={`code-show-line-${i + 1}`}>
          <Text role="bodyLg">{l}</Text>
        </View>
      ))}
      </View>
      {afterLines}
    </DsScreen>
  );
}

const BLOCK_GAP = GHDS_SPACING.bodyGap;

const styles = StyleSheet.create({
  block: {gap: BLOCK_GAP, alignSelf: 'stretch'},
  center: {alignItems: 'center', alignSelf: 'stretch'},
});
