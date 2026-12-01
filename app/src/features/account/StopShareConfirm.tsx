import React from 'react';
import {StyleSheet, View, type LayoutChangeEvent} from 'react-native';
import {Text20} from '../../ui/Text20';
import {BigButton} from '../../ui/BigButton';
import {color, radius} from '../../ui/tokens';
import {copy, type Message} from '../../copy/copy';
import type {Api} from '../types';
import {track} from '../track';

const t = copy.settings;

/** 답 나누기 멈추기(철회): 서버가 철회를 인정한 뒤에만 consent_revoked(AC-05). 설정 P13 과 P7 그달 한 줄 미리보기(Q13)가 같은 길을 쓴다 */
export async function stopSharing(api: Api): Promise<void> {
  await api.withdrawConsent();
  track(api, 'consent_revoked');
}

/**
 * '그만 보여 주기' 확인 한 단계(설정 P13 칸 그대로): 제목 · 지난 답이 지워진다는 사실 · [닫기] · [그만 보여 주기].
 * 기획 v2.1 Q13 미리보기도 이 칸을 그대로 쓴다(확인 단계가 설정과 달라지지 않게).
 */
export function StopShareConfirm({busy, onKeep, onStop, onLayout}: {busy: boolean; onKeep: () => void; onStop: () => void; onLayout?: (e: LayoutChangeEvent) => void}) {
  return (
    <View testID="settings-confirm" style={styles.confirm} onLayout={onLayout}>
      <Text20 size={26} weight="bold">{t.stop_title}</Text20>
      <Text20>{t.stop_body}</Text20>
      <BigButton label={t.keep} onPress={onKeep} />
      <BigButton variant="secondary" label={t.stop} loading={busy} onPress={onStop} />
    </View>
  );
}

/** 철회 실패 줄(설정 P13 과 같은 모양) */
export function StopShareError({error}: {error: Message}) {
  return (
    <View style={styles.error} accessibilityLiveRegion="polite">
      <Text20 size={24} weight="bold" style={styles.errorTitle}>{error.title}</Text20>
      <Text20>{error.body}</Text20>
    </View>
  );
}

const styles = StyleSheet.create({
  confirm: {backgroundColor: color.noticeSoft, borderRadius: radius.card, borderWidth: 4, borderColor: color.action, padding: 14, gap: 12},
  error: {backgroundColor: color.dangerSoft, borderRadius: radius.card, borderWidth: 3, borderColor: color.dangerInk, paddingVertical: 10, paddingHorizontal: 16, gap: 4},
  errorTitle: {color: color.dangerInk},
});
