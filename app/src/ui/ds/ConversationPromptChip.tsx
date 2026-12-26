// v5.1 자녀 홈 맞춤 대화 소재 칩 ('복사' + '목소리에 넣기').
// - ui/ 레이어 규칙 준수(copy·features·app import 0건).
import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {useReduceMotion} from '../motion';
import {ds} from './roles';
import {Text} from './Text';

export type ConversationPromptChipProps = {
  promptText: string;
  followUpHint?: string;
  copyLabel: string;
  useInVoiceLabel: string;
  onCopy: () => void;
  onUseInVoice: () => void;
  testID?: string;
};

export function ConversationPromptChip({
  promptText,
  followUpHint,
  copyLabel,
  useInVoiceLabel,
  onCopy,
  onUseInVoice,
  testID = 'conversation-prompt-chip',
}: ConversationPromptChipProps) {
  const reduceMotion = useReduceMotion();
  return (
    <View testID={testID} style={styles.card}>
      <Text role="body" testID={`${testID}-text`}>
        {`“${promptText}”`}
      </Text>
      {followUpHint ? (
        <Text role="sub" tone="muted">
          {followUpHint}
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Pressable
          testID={`${testID}-copy`}
          accessibilityRole="button"
          accessibilityLabel={`${copyLabel}, ${promptText}`}
          onPress={onCopy}
          style={({pressed}) => [
            styles.tonalBtn,
            styles.copyBtn,
            pressed ? [styles.pressed, !reduceMotion ? styles.sink : null] : null,
          ]}>
          <Text role="sub" tone="default">
            {copyLabel}
          </Text>
        </Pressable>
        <Pressable
          testID={`${testID}-voice`}
          accessibilityRole="button"
          accessibilityLabel={`${useInVoiceLabel}, ${promptText}`}
          onPress={onUseInVoice}
          style={({pressed}) => [
            styles.tonalBtn,
            styles.voiceBtn,
            pressed ? [styles.pressed, !reduceMotion ? styles.sink : null] : null,
          ]}>
          <Text role="sub" tone="done">
            {useInVoiceLabel}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'stretch',
    backgroundColor: ds.color.card,
    borderRadius: 16,
    borderWidth: 1.5,
    borderBottomWidth: 3.5,
    borderColor: ds.color.paperEdge,
    borderBottomColor: ds.color.cardLip,
    padding: 14,
    gap: 8,
    boxShadow: ds.tactile.surfaceElevation.e1,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 2,
  },
  tonalBtn: {
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyBtn: {
    backgroundColor: ds.color.actionBlueSoft,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    borderColor: ds.color.actionBlue,
    borderBottomColor: ds.color.actionBlueLip,
  },
  voiceBtn: {
    backgroundColor: ds.color.doneSoft,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    borderColor: ds.color.doneInk,
    borderBottomColor: ds.color.doneLip,
  },
  pressed: {
    borderBottomWidth: 1.5,
  },
  sink: {
    transform: [{translateY: 1.5}],
  },
});
