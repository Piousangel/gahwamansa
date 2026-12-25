import React from 'react';
import {StyleSheet, View} from 'react-native';
import {Card, Choice, Text} from '../ui/ds';
import {copy} from '../copy/copy';
import {
  formatInviteGreeting,
  INVITE_GREETING_ITEMS,
  isInviteGreetingKey,
  titleKeyFromLabel,
  type InviteGreetingKey,
} from './inviteGreeting';

type Props = {
  value: InviteGreetingKey;
  onChange: (key: InviteGreetingKey) => void;
  titleLabel?: string | null;
  testID?: string;
};

// B안 Phase B2: 자녀가 초대 번호를 보내기 전 1탭으로 고르는 닫힌 6종 인사말 카드.
// - 기본값이 이미 골라져 있어 선택하지 않고 바로 '번호 보내기'를 눌러도 된다.
// - R-04 자녀 굵기 상한(3 이하) 준수: 카드 안 문구는 body·sub·bodyLg(400)만 사용해 굵기 역할 증가 0.
// - 48dp+ 터치(child Choice minHeight 56dp)·200% 줄바꿈(numberOfLines·고정 height 0) 100% 준수.
export function InviteGreetingPicker({value, onChange, titleLabel, testID = 'invite-greeting-picker'}: Props) {
  const tKey = titleKeyFromLabel(titleLabel);
  const items = INVITE_GREETING_ITEMS.map(item => ({
    key: item.key,
    label: formatInviteGreeting(item.key, tKey),
  }));
  return (
    <Card tone="outlined" testID={testID}>
      <View style={styles.head}>
        <Text role="body" testID={`${testID}-title`}>
          {copy.code.greeting_title}
        </Text>
        <Text role="sub" tone="muted" testID={`${testID}-hint`}>
          {copy.code.greeting_hint}
        </Text>
      </View>
      <Choice
        mode="radio"
        testID={`${testID}-choice`}
        accessibilityLabel={copy.code.greeting_title}
        items={items}
        value={value}
        onSelect={k => {
          if (isInviteGreetingKey(k)) {
            onChange(k);
          }
        }}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  head: {gap: 4, alignSelf: 'stretch'},
});
