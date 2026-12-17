import React, {useEffect, useRef} from 'react';
import {announce} from '../a11y';
import {StyleSheet, TextInput, View, type KeyboardTypeOptions, type TextInputProps} from 'react-native';
import {Text} from './Text';
import {ds, minTouch, roleText, roleMark} from './roles';
import {useAudience} from './audience';

export type FieldKind = 'text' | 'email' | 'otp' | 'word';
// placeholder 금지(SUMMARY 2-8·Q6): prop 자체가 없다. 안내는 칸 위 label + hint(여러 줄, 예시 포함)로, 자판이 열려도 보인다.
export type FieldProps = {
  label: string;
  hint?: string;
  error?: string;
  kind?: FieldKind;
  value: string;
  onChangeText: (v: string) => void;
  onSubmitEditing?: () => void;
  /** 칸을 탭했을 때(손가락이 거의 움직이지 않고 뗌). 끌어 스크롤하면 부르지 않는다. 이미 포커스가 있어도 온다(onFocus 는 다시 오지 않음) —
   *  지우기 화면이 자판이 열린 채 다시 누르면 칸을 다시 맞춘다(D-06) */
  onTap?: () => void;
  autoFocus?: boolean;
  editable?: boolean;
  maxLength?: number;
  testID?: string;
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>;
  /** 읽기 이름이 보이는 라벨보다 길 때(보이는 라벨을 앞에 담아야 함, 예: '인증번호' → '인증번호 6자리') */
  accessibilityLabel?: string;
};

const KIND: Record<FieldKind, {keyboardType: KeyboardTypeOptions; multiline: boolean; extra: Partial<TextInputProps>}> = {
  // 자유 글은 여러 줄로 늘어난다(한 줄 칸이 자르지 않게)
  text: {keyboardType: 'default', multiline: true, extra: {}},
  email: {keyboardType: 'email-address', multiline: false, extra: {autoCapitalize: 'none', autoCorrect: false, autoComplete: 'email', textContentType: 'emailAddress'}},
  otp: {keyboardType: 'number-pad', multiline: false, extra: {autoComplete: 'one-time-code', textContentType: 'oneTimeCode'}},
  word: {keyboardType: 'default', multiline: false, extra: {autoCorrect: false}},
};

const c = ds.color;
/** 탭으로 보는 손가락 움직임 한도(dp). 안드로이드 터치 슬롭(8dp)보다 조금 넉넉하게 */
const TAP_SLOP = 10;

export function Field({label, hint, error, kind = 'text', value, onChangeText, onSubmitEditing, onTap, autoFocus, editable = true, maxLength, testID = 'field', inputRef, accessibilityLabel}: FieldProps) {
  const a = useAudience();
  const pressY = useRef<number | null>(null);
  const k = KIND[kind];
  // 입력 글자는 fieldInput 역할(상한 1.5, 자판 열림과 상관없이). label·hint 는 각 역할 상한(2.0)
  const r = roleText('fieldInput', a);
  // 오류는 나타나거나 바뀔 때 한 번만 알린다(R11: announce 한 경로, liveRegion 과 겹치지 않게). 탐색 때는 칸 아래 오류 글이 한 번 읽힌다.
  // 칸의 accessibilityHint 에는 넣지 않는다(#221 리뷰 L: 힌트·아래 글로 두 번 읽히던 것)
  useEffect(() => {
    if (error) {
      announce(error);
    }
  }, [error]);
  return (
    <View style={styles.wrap}>
      {/* D-18 B4(7: 표 B): 보이는 라벨은 입력 칸이 읽기 이름(accessibilityLabel)으로 읽는다 → 라벨만 읽기에서 숨긴다(두 번 듣지 않게).
          안내(hint) 글은 숨기지 않는다: 형식 예시·해야 할 일이 들어가는 자리라, 끌 수 있는 accessibilityHint 에만 두면 못 듣는 사용자가 생긴다(#221 리뷰 M, WCAG 3.3.2) */}
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden testID={`${testID}-visible-label`}>
        <Text role="label">
          {label}
        </Text>
      </View>
      {hint ? (
        <Text role="sub" tone="muted" testID={`${testID}-hint`}>
          {hint}
        </Text>
      ) : null}
      <TextInput
        {...roleMark('fieldInput')}
        ref={inputRef}
        testID={testID}
        // 읽기 이름 = 보이는 라벨(또는 따로 받은 이름). 보이는 라벨은 위에서 읽기에서 숨겼으므로 labelledBy 대신 이 이름 하나로 읽는다
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{disabled: !editable}}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmitEditing}
        // 탭 판정: 누른 자리와 뗀 자리가 TAP_SLOP 안. 스크롤이 누름을 가져가면 onPressOut 이 움직인 자리로 와 탭이 아니다
        onPressIn={
          onTap
            ? e => {
                pressY.current = e.nativeEvent.pageY;
              }
            : undefined
        }
        onPressOut={
          onTap
            ? e => {
                const from = pressY.current;
                pressY.current = null;
                if (from !== null && Math.abs(e.nativeEvent.pageY - from) < TAP_SLOP) {
                  onTap();
                }
              }
            : undefined
        }
        autoFocus={autoFocus}
        editable={editable}
        maxLength={maxLength}
        keyboardType={k.keyboardType}
        multiline={k.multiline}
        {...k.extra}
        maxFontSizeMultiplier={r.maxFontSizeMultiplier}
        style={[r.style, styles.input, {minHeight: minTouch('primary', a)}, error ? styles.inputError : null]}
      />
      {error ? (
        <Text role="body" tone="danger" testID={`${testID}-error`}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {gap: ds.space.group, alignSelf: 'stretch'},
  input: {
    backgroundColor: c.card, borderWidth: 2, borderColor: c.line, borderRadius: ds.radius.input,
    paddingHorizontal: 16, paddingVertical: 12, textAlignVertical: 'center',
  },
  inputError: {borderColor: c.dangerInk, borderWidth: 3},
});
