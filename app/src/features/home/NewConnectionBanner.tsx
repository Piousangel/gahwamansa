import React, {useCallback, useEffect, useRef, useState} from 'react';
import {AppState, StyleSheet, useWindowDimensions, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {
  GHDS_COLORS,
  GHDS_DURATIONS,
  GHDS_RADIUS,
  GHDS_SPACING,
  GHDS_TYPOGRAPHY,
} from '../../design-system';
import {GhdsPressable} from '../../ui/ghds/GhdsPressable';
import {GhdsText} from '../../ui/ghds/GhdsText';
import {announce, useScreenReader} from '../../ui/a11y';
import {copy, withTitle} from '../../copy/copy';
import type {Api, ChildParent} from '../types';
import {defaultStore, type KeyValueStore} from '../../lib/kvStore';
import {newConnection, parseSeen} from './newConnection';
import {takeSkipBanner} from './pushOpen';
import {accountKey, SEEN_PARENTS_KEY} from '../../lib/accountStore';

const n = copy.child.n3;
export const BANNER_MS = GHDS_DURATIONS.connectionBannerMs;

// N3 앱 안 배너(시안 common/N3_connected): 위쪽 상태 표시줄 아래 12, 흰 바탕·초록 테두리, 6초(화면 읽기 켜짐 시 12초), '보기'.
// 토스트가 아니라 탭·하단 고정과 겹치지 않는다. 나타날 때 화면 읽기 1회(announce). 앱을 열 때·앞으로 돌아올 때 확인한다.
export function NewConnectionBanner({api, onView, store: given}: {api: Api; onView: () => void; store?: KeyValueStore}) {
  const store = useRef(given ?? defaultStore()).current;
  const insets = useSafeAreaInsets();
  const {fontScale, width} = useWindowDimensions();
  const reader = useScreenReader();
  const [banner, setBanner] = useState<ChildParent | null>(null);
  const busy = useRef(false);
  const viewed = useRef(false); // 같은 틱 중복 탭으로 onView 가 두 번 불리는 것 차단
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const check = useCallback(async () => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    try {
      const tag = await api.accountTag();
      if (!tag) {
        return; // 계정을 모르면 기억할 곳이 없다 → 배너 없음
      }
      const key = accountKey(SEEN_PARENTS_KEY, tag);
      const sum = await api.fetchChildSummary();
      const seen = parseSeen(await store.getItem(key));
      if (!alive.current) {
        return; // 언마운트 중이면 seen 기록·배너 소비 없이 종료(다음 마운트에서 다시 알릴 수 있게)
      }
      const r = newConnection(seen, sum.parents);
      await store.setItem(key, JSON.stringify(r.nextSeen));
      if (!alive.current) {
        return;
      }
      if (takeSkipBanner()) {
        return; // 연결 알림을 눌러 들어옴: 알림으로 이미 알렸다(AC-03)
      }
      if (r.banner) {
        viewed.current = false;
        setBanner(r.banner);
      }
    } catch {
      // 배너는 보조 알림: 실패해도 화면은 그대로
    } finally {
      busy.current = false;
    }
  }, [api, store]);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') {
        check();
      }
    });
    return () => sub.remove();
  }, [check]);
  useEffect(() => {
    if (!banner) {
      return;
    }
    // 새로 마운트되는 뷰의 liveRegion 은 Android TalkBack 에서 누락되거나 중복될 수 있어 announce 1회로 일원화(ds Banner 와 동일).
    // reader 비동기 전환·토글 시 중복 발화를 막기 위해 자동 닫힘 타이머 effect 와 분리한다.
    announce(`${withTitle(n.title, banner.title)}. ${withTitle(n.body, banner.title)}`);
  }, [banner]);
  useEffect(() => {
    if (!banner) {
      return;
    }
    const t = setTimeout(() => setBanner(null), reader ? BANNER_MS * 2 : BANNER_MS);
    return () => clearTimeout(t);
  }, [banner, reader]);

  if (!banner) {
    return null;
  }
  const title = withTitle(n.title, banner.title);
  const body = withTitle(n.body, banner.title);
  const stack = fontScale >= GHDS_TYPOGRAPHY.invariants.childMaxFontScale || width < 360;
  const onPressView = () => {
    if (viewed.current) {
      return;
    }
    viewed.current = true;
    setBanner(null);
    onView();
  };
  return (
    <View pointerEvents="box-none" style={[styles.layer, {top: insets.top + GHDS_SPACING.s3}]}>
      <View testID="n3-banner" style={[styles.box, stack ? styles.boxStack : null]}>
        <View style={stack ? styles.textStack : styles.flex} accessible accessibilityLabel={`${title}, ${body}`}>
          <GhdsText role="elderHeading" tone="primary">
            {title}
          </GhdsText>
          <GhdsText role="elderBody" tone="primary">
            {body}
          </GhdsText>
        </View>
        <GhdsPressable
          accessibilityRole="button"
          accessibilityLabel={n.view}
          accessibilityHint={title}
          onPress={onPressView}
          style={[styles.view, stack ? styles.viewStack : null]}>
          <GhdsText role="childTitle" tone="accent" style={styles.viewText}>
            {n.view}
          </GhdsText>
        </GhdsPressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {position: 'absolute', left: GHDS_SPACING.s5, right: GHDS_SPACING.s5},
  box: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: GHDS_SPACING.s2,
    padding: GHDS_SPACING.s35,
    borderRadius: GHDS_RADIUS.surface,
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderWidth: 2,
    borderColor: GHDS_COLORS.hanji.accentSecondary,
  },
  boxStack: {flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch'},
  flex: {flexGrow: 1, flexShrink: 1, flexBasis: GHDS_SPACING.textColMinWidthDp},
  textStack: {alignSelf: 'stretch'},
  view: {
    minHeight: GHDS_SPACING.touchChildMin,
    minWidth: GHDS_SPACING.touchChildMin,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: GHDS_SPACING.s2,
  },
  viewStack: {alignSelf: 'flex-end'},
  viewText: {textDecorationLine: 'underline'},
});
