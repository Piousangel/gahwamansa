import React, {useCallback, useEffect, useRef, useState} from 'react';
import {AppState, StyleSheet, Switch, View} from 'react-native';
import {GHDS_SPACING} from '../../design-system';
import {SWITCH_COLORS} from '../../ui/ds';
import {GhdsPressable} from '../../ui/ghds/GhdsPressable';
import {GhdsText} from '../../ui/ghds/GhdsText';
import {useToast} from '../../ui/Toast';
import {copy} from '../../copy/copy';
import {channelEnabled, openNotifySettings} from '../../push/notifyNative';
import {registerToken} from '../../push/pushClient';
import {pushDeps} from '../../push/runtime';
import {isOffline, type Api} from '../types';
import {useNotifyPermission} from './useNotifyPermission';
import {useBusyLatch} from '../../ui/useBusyLatch';
import {ElderPermissionGuideCard} from '../../ui/stageA/ElderPermissionGuideCard';

const p = copy.push;

// C7 '가족 연결' 알림(자녀가 받는 알림은 연결·재연결뿐, DECISIONS U11). 리드 결정 11-18(법률 규칙 ③, 리뷰 M1·L2):
// - 켬 = set_push_enabled(true): 앱 안에서 직접 켤 때만 받기 동의를 남긴다(권한 허용만으로는 기록하지 않음). 켜면 토큰도 등록
// - 끔 = set_push_enabled(false): 앱 안에서 알림을 끌 수 있어야 한다
// - 상태 = my_push_settings(서버 받기 상태) + 휴대폰의 'family' 채널 꺼짐 표시. 휴대폰 권한이 꺼져 있으면 켜는 길(시스템 창·설정)
// onShown: 행을 그리는지(상태를 모르거나 연결 전이면 안 그림). C7 은 접힘 단위(행 하나씩)에서 안 그린 행을 빼려고 받는다(N57)
export function FamilyPushRow({api, onShown}: {api: Api; onShown?: (shown: boolean) => void}) {
  const notify = useNotifyPermission();
  const {show} = useToast();
  const [enabled, setEnabled] = useState<boolean | null | undefined>(undefined); // undefined 읽는 중, null 연결 전(프로필 없음)
  const [channelOff, setChannelOff] = useState(false);
  const {busy, isBusy, begin, end} = useBusyLatch(); // 같은 틱 두 번 누름·복귀 재조회 덮어쓰기 차단(NotifyRows 와 같은 패턴)
  const toggles = useRef(0);

  const load = useCallback(() => {
    const at = toggles.current;
    api
      .myPushSettings()
      .then(r => {
        if (!isBusy() && at === toggles.current) {
          setEnabled(r.enabled);
        }
      })
      .catch(() => {
        if (!isBusy() && at === toggles.current) {
          setEnabled(undefined);
        }
      });
    channelEnabled('family').then(v => setChannelOff(v === false));
  }, [api, isBusy]);
  useEffect(() => {
    load();
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') {
        load(); // 휴대폰 설정에서 돌아오면 채널 상태를 다시 본다
      }
    });
    return () => sub.remove();
  }, [load]);

  const shown = !(notify.state === 'unknown' || enabled === undefined || enabled === null);
  useEffect(() => {
    onShown?.(shown);
  }, [onShown, shown]);
  if (!shown) {
    return null;
  }
  if (notify.state === 'denied' || channelOff) {
    // 휴대폰 쪽에서 꺼짐: 앱 토글로는 켤 수 없으니 켜는 길 + G-E06 큰 글씨 권한 안내 카드 노출
    const open = notify.state === 'denied' ? notify.open : () => openNotifySettings('family');
    return (
      <View style={styles.deniedWrap}>
        <GhdsPressable
          testID="child-notify-row"
          accessibilityRole="button"
          accessibilityLabel={`${p.channel.family}, ${p.system_off.open_child}, ${p.system_off.body}`}
          pressedFeedback="surface"
          onPress={open}
          style={styles.deniedRow}>
          <View style={styles.deniedText}>
            <GhdsText role="childTitle" tone="primary">
              {p.channel.family}
            </GhdsText>
            <GhdsText role="childCaption" tone="secondary">
              {p.system_off.body}
            </GhdsText>
          </View>
          <GhdsText role="childBody" tone="secondary">
            {p.system_off.open_child}
          </GhdsText>
        </GhdsPressable>
        <ElderPermissionGuideCard permission="notifications" />
      </View>
    );
  }

  const toggle = async () => {
    if (!begin()) {
      return;
    }
    toggles.current += 1;
    const next = !enabled;
    setEnabled(next); // 바로 바뀐 것처럼(실패하면 되돌림)
    try {
      const r = await api.setPushEnabled(next);
      if (!r.ok) {
        throw new Error(r.reason);
      }
      setEnabled(r.enabled);
      const d = pushDeps();
      if (next && d) {
        registerToken(d, r.enabled).catch(() => {}); // 받기 동의가 막 생겼을 때만 토큰(대기열 38)
      }
      if (!r.enabled && d) {
        d.source.stopAutoInit().catch(() => {}); // 끄면 SDK 자동 초기화도 끔(리드 결정 11-25)
      }
    } catch (e) {
      setEnabled(!next);
      show({text: isOffline(e) ? copy.errors.offline.title : copy.errors.server.title});
    } finally {
      toggles.current += 1;
      end();
    }
  };

  return (
    <GhdsPressable
      testID="child-notify-row"
      accessibilityRole="switch"
      // L2(대기열 44): 이름에 무엇을 켜는지까지(보이는 글 두 줄과 같게). 힌트만으로는 힌트를 끈 화면 읽기에서 '가족 연결'만 들렸다
      accessibilityLabel={`${p.channel.family}, ${p.channel.family_desc}`}
      accessibilityState={{checked: enabled, disabled: busy}}
      pressedFeedback="surface"
      onPress={toggle}
      style={styles.row}>
      <View style={styles.text}>
        <GhdsText role="childTitle" tone="primary">
          {p.channel.family}
        </GhdsText>
        <GhdsText role="childCaption" tone="secondary">
          {p.channel.family_desc}
        </GhdsText>
      </View>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Switch value={enabled} onValueChange={toggle} disabled={busy} {...SWITCH_COLORS} />
      </View>
    </GhdsPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
    minHeight: GHDS_SPACING.touchChildPrimary,
    paddingVertical: 10,
  },
  deniedWrap: {
    gap: GHDS_SPACING.s2,
  },
  deniedRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
    minHeight: GHDS_SPACING.touchChildPrimary,
    paddingVertical: 10,
  },
  text: {flex: 1, minWidth: 0},
  deniedText: {flexGrow: 1, flexShrink: 1, flexBasis: 140},
});
