// v5.1 자녀 홈 맞춤 대화 소재 칩 ('복사' + '목소리에 넣기') + 2.2초 인라인 복사 완료 피드백 + WCAG AAA 대비(7.56:1).
// - ui/ 레이어 규칙 준수(copy·features·app import 0건).
import React, {useEffect, useRef, useState} from 'react';
import {Pressable, StyleSheet, Text as RNText, useWindowDimensions, View} from 'react-native';
import Animated, {useAnimatedStyle, useSharedValue, withSpring} from 'react-native-reanimated';
import {announce} from '../a11y';
import {Icon} from '../assets/icons';
import {hapticConfirm} from '../haptic';
import {keepAllChildren, koreanTextProps} from '../koreanText';
import {useReduceMotion} from '../motion';
import {ds, roleText} from './roles';
import {Text} from './Text';

const COPIED_RESET_MS = 2200;

export type ConversationPromptChipProps = {
  promptText: string;
  followUpHint?: string;
  copyLabel: string;
  copiedLabel?: string;
  copiedInlineText?: string;
  copiedAnnouncement?: string;
  useInVoiceLabel: string;
  onCopy: () => void;
  onUseInVoice: () => void;
  testID?: string;
};

export function ConversationPromptChip({
  promptText,
  followUpHint,
  copyLabel,
  copiedLabel = copyLabel,
  copiedInlineText,
  copiedAnnouncement,
  useInVoiceLabel,
  onCopy,
  onUseInVoice,
  testID = 'conversation-prompt-chip',
}: ConversationPromptChipProps) {
  const reduceMotion = useReduceMotion();
  const {fontScale} = useWindowDimensions();
  const compact = fontScale >= 1.5;
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popScale = useSharedValue(1);

  useEffect(
    () => () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    },
    [],
  );

  const popStyle = useAnimatedStyle(() => ({
    transform: [{scale: popScale.value}],
  }));

  const handleCopy = () => {
    onCopy();
    hapticConfirm();
    setCopied(true);
    if (!reduceMotion) {
      popScale.value = 0.96;
      popScale.value = withSpring(1, {mass: 0.7, stiffness: 420, damping: 20});
    }
    if (copiedAnnouncement) {
      announce(copiedAnnouncement);
    }
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, COPIED_RESET_MS);
  };

  const subRole = roleText('sub', 'child');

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
        <Animated.View style={[compact ? styles.btnWrapCompact : styles.copyWrap, popStyle]}>
          <Pressable
            testID={`${testID}-copy`}
            accessibilityRole="button"
            accessibilityLabel={`${copied ? copiedLabel : copyLabel}, ${promptText}`}
            accessibilityState={{selected: copied}}
            onPress={handleCopy}
            style={({pressed}) => [
              styles.tonalBtn,
              copied ? styles.copiedBtn : styles.copyBtn,
              pressed ? [styles.pressed, !reduceMotion ? styles.sink : null] : null,
            ]}>
            {copied ? <Icon name="icon-check" size={16} color={ds.color.doneInk} /> : null}
            <RNText
              {...koreanTextProps}
              maxFontSizeMultiplier={subRole.maxFontSizeMultiplier}
              style={[subRole.style, styles.btnText, copied ? styles.copiedText : styles.copyText]}>
              {keepAllChildren(copied ? copiedLabel : copyLabel)}
            </RNText>
          </Pressable>
        </Animated.View>
        <View style={compact ? styles.btnWrapCompact : styles.voiceWrap}>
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
            <RNText
              {...koreanTextProps}
              maxFontSizeMultiplier={subRole.maxFontSizeMultiplier}
              style={[subRole.style, styles.btnText, styles.voiceText]}>
              {keepAllChildren(useInVoiceLabel)}
            </RNText>
          </Pressable>
        </View>
      </View>
      {copied && copiedInlineText ? (
        <View testID={`${testID}-copied-banner`} style={styles.copiedBanner}>
          <Icon name="icon-check" size={15} color={ds.color.doneInk} />
          <View style={styles.copiedBannerText}>
            <Text role="sub" tone="done">
              {copiedInlineText}
            </Text>
          </View>
        </View>
      ) : null}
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
  copyWrap: {
    flex: 0.9,
    minWidth: 96,
  },
  voiceWrap: {
    flex: 1.3,
    minWidth: 128,
  },
  btnWrapCompact: {
    flexGrow: 1,
    minWidth: 120,
  },
  tonalBtn: {
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  copyBtn: {
    backgroundColor: ds.color.actionBlueSoft,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    borderColor: ds.color.actionBlue,
    borderBottomColor: ds.color.actionBlueLip,
  },
  copiedBtn: {
    backgroundColor: ds.color.doneSoft,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    borderColor: ds.color.doneInk,
    borderBottomColor: ds.color.doneLip,
  },
  voiceBtn: {
    backgroundColor: ds.color.doneSoft,
    borderWidth: 1.5,
    borderBottomWidth: 3,
    borderColor: ds.color.doneInk,
    borderBottomColor: ds.color.doneLip,
  },
  btnText: {
    fontWeight: '700',
    textAlign: 'center',
  },
  copyText: {
    color: ds.color.actionBlue,
  },
  copiedText: {
    color: ds.color.doneInk,
  },
  voiceText: {
    color: ds.color.doneInk,
  },
  pressed: {
    borderBottomWidth: 1.5,
  },
  sink: {
    transform: [{translateY: 1.5}],
  },
  copiedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: ds.color.doneSoft,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  copiedBannerText: {
    flex: 1,
    minWidth: 0,
  },
});
