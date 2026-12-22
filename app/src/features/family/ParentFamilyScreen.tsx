import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import type {ParentParams} from '../../app/ParentStack';
import {useSession} from '../../app/session';
import {BackBar} from '../../app/BackBar';
import {Screen} from '../../ui/Screen';
import {MoreBand} from '../../ui/ds';
import {useKeyedFold} from '../../ui/useKeyedFold';
import {Text20} from '../../ui/Text20';
import {BigButton} from '../../ui/BigButton';
import {Banner} from '../../ui/Banner';
import {BottomSheet} from '../../ui/BottomSheet';
import {Icon} from '../../ui/assets/icons';
import {appCopy, copy, Message} from '../../copy/copy';
import {color, layout, radius, size} from '../../ui/tokens';
import type {ParentFamily} from '../../api/contract/family';
import {childErrorMessage} from '../../shared/childError';
import {familyDateText} from './familyLogic';
import {useBusyLatch} from '../../ui/useBusyLatch';
import {stopSharing} from '../stopSharing';

const f = copy.family;
const s = f.stop_sheet;

// P16 연결된 가족(시안 parent/P16_family, 문구 copy-v3 11-8, 서버 0030 parent_family_list).
// 자녀 이름은 없다: 행마다 "가족 휴대폰 / {월}월 {일}일에 연결했어요". 그만두기는 두 갈래(DECISIONS 11-17):
//   그만 보여 주기 = withdraw_consent(연결 유지, 확인 상자 없이 바로 + 되돌리는 길 안내) / 모두 지우기 = P9 두 단계 확인으로.
// TODO(U0): 어르신 화면은 대화상자가 원칙이지만 동결 시안이 두 갈래 시트라 BottomSheet 를 쓴다(갈래마다 보조 글이 있어서).
export function ParentFamilyScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ParentParams>>();
  const {api, consented, setConsented} = useSession();
  const [data, setData] = useState<ParentFamily | null>(null);
  const [error, setError] = useState<Message | null>(null);
  const [sheet, setSheet] = useState(false);
  const {busy, isBusy, begin: beginBusy, end: endBusy} = useBusyLatch(); // 같은 틱 두 번 누름도 막는다(AP-14)
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const seq = useRef(0);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  // R12: 시트가 닫히면 연 그만두기 행으로 포커스(D-15, 12-17 TalkBack — 없을 땐 맨 위 '‹ 설정으로'로 갔다).
  // P9 로 넘어갈 때·그만 보여 주기가 된 때는 비운다: P9 제목 포커스(R2)·알림 띠 안내와 다투지 않게(돌려줄 때 읽는 값이라 비우면 아무 데도 안 보낸다).
  const stopRow = useRef<React.ComponentRef<typeof Pressable> | null>(null);
  const returnTo = useRef<React.ComponentRef<typeof Pressable> | null>(null);
  // N61 접힘 단위(R-15): 요약(+ 알림 띠) · 가족 행 하나씩 · 더하기 안내 · 그만두기. 첫 가족 행은 밀지 않는다(from 2 — 밀면 요약 줄만 남는다).
  // 예전 흐림은 360×780 200%에서 '그만두기' 설명 끝 "있어요"를 첫 화면 끝에서 갈랐다(D-63). 목록이 있을 때만 단위가 있다
  const rows = data && data.family.length ? data.family : [];
  const {fold, onUnit, onBodyArea} = useKeyedFold(rows.length ? ['summary', ...rows.map(m => `row-${m.seq}`), 'hint', 'stop'] : [], 2, false);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    setError(null);
    try {
      const r = await api.parentFamilyList();
      if (alive.current && mine === seq.current) {
        setData(r);
      }
    } catch (e) {
      if (alive.current && mine === seq.current) {
        setError(childErrorMessage(e, copy.errors.server));
      }
    }
  }, [api]);
  useEffect(() => {
    load();
  }, [load]);

  // 철회는 설정 P13·Q13 미리보기와 같은 공용 함수(서버가 인정한 뒤에만 consent_revoked, #309 QA-3 L2)
  const stopShare = async () => {
    if (!beginBusy()) {
      return;
    }
    setSheetError(null);
    try {
      await stopSharing(api);
      if (!alive.current) {
        return;
      }
      setConsented(false);
      returnTo.current = null; // 알림 띠가 읽는 안내(되돌리는 길)를 포커스 이동이 끊지 않게(TalkBack 은 포커스가 옮기면 읽던 말을 끊음, 리뷰 I1)
      setSheet(false);
      setNotice(copy.settings.stopped); // 바로 실행 + 되돌리는 길 한 줄(11-8)
    } catch (e) {
      if (alive.current) {
        setSheetError(childErrorMessage(e, copy.errors.server).title); // 시트 안 오류 줄
      }
    } finally {
      if (alive.current) {
        endBusy();
      }
    }
  };
  const closeSheet = () => {
    if (isBusy()) {
      return;
    }
    setSheet(false);
  };
  const toDelete = () => {
    if (isBusy()) {
      return;
    }
    returnTo.current = null;
    setSheet(false);
    navigation.navigate('DeleteAccount'); // P9 두 단계 확인(여기서 지우지 않음)
  };

  const top = (
    <>
      <BackBar />
      <Text20 size={32} weight="bold" accessibilityRole="header" style={styles.title}>{f.title}</Text20>
    </>
  );

  if (error && !data) {
    return (
      <Screen top={top}>
        <Text20 size={24} weight="bold">{error.title}</Text20>
        <Text20>{error.body}</Text20>
        <BigButton variant="secondary" label={error.button} onPress={load} />
      </Screen>
    );
  }
  if (!data) {
    return (
      <Screen top={top}>
        <Text20>{appCopy.loading}</Text20>
      </Screen>
    );
  }
  if (data.family.length === 0) {
    return (
      <Screen top={top} bottom={<BigButton label={f.empty_button} onPress={() => navigation.push('Connect', {from: 'course'})} />}>
        <Text20 size={24} weight="bold">{f.empty}</Text20>
        <Text20>{f.empty_hint}</Text20>
      </Screen>
    );
  }

  return (
    <View style={styles.flex}>
      {/* N61: 흐림 대신 공용 '더 있음' 띠(R-19) + 첫 화면 끝 단위 통째로 밀기(R-15) */}
      <Screen top={top} moreBand={<MoreBand />} onBodyArea={onBodyArea}>
        <View testID="family-fold" onLayout={fold.onBlock}>
          <View testID="family-unit-summary" onLayout={onUnit('summary')} style={[styles.unitStack, fold.gapStyle(0)]}>
            {notice ? <Banner kind="success" text={notice} onHidden={() => setNotice(null)} /> : null}
            <Text20 size={22} style={styles.title}>{f.summary.split('{n}').join(String(data.family.length))}</Text20>
          </View>
          {data.family.map((m, i) => {
            const date = familyDateText(f.row_date, m.connectedDate);
            // 예전 목록 간격(첫 행 위 본문 16, 행 사이 8)을 단위 위 안쪽 여백으로(높이에 들어가 쌓기 계산이 맞다)
            return (
              <View key={m.seq} testID={`family-unit-row-${m.seq}`} onLayout={onUnit(`row-${m.seq}`)} style={[i === 0 ? styles.unitGap : styles.rowGap, fold.gapStyle(i + 1)]}>
                <View testID="family-row" style={styles.row} accessible accessibilityLabel={`${f.row}, ${date}`}>
                  <View style={styles.rowIcon}>
                    <Icon name="icon-family" size={26} color={color.inkTitle} /* 누를 수 없는 행의 장식 아이콘 — 파랑은 누를 것에만(#179 M1) */ />
                  </View>
                  <View style={styles.flex}>
                    <Text20 size={24} weight="bold" style={styles.title}>{f.row}</Text20>
                    <Text20 style={styles.sub}>{date}</Text20>
                  </View>
                </View>
              </View>
            );
          })}
          <View testID="family-unit-hint" onLayout={onUnit('hint')} style={[styles.unitGap, fold.gapStyle(data.family.length + 1)]}>
            <Text20 style={styles.sub}>{f.add_hint}</Text20>
          </View>
          {/* 시안: 위 구분선 + 아래 구분선 사이 한 줄, 앞 X 아이콘·뒤 화살표 */}
          <View testID="family-unit-stop" onLayout={onUnit('stop')} style={[styles.unitGap, fold.gapStyle(data.family.length + 2)]}>
            <View style={styles.stopWrap}>
              <Pressable
                ref={stopRow}
                accessibilityRole="button"
                accessibilityLabel={`${f.stop_row}, ${f.stop_sub}`}
                onPress={() => {
                  returnTo.current = stopRow.current;
                  setSheetError(null);
                  setSheet(true);
                }}
                style={({pressed}) => [styles.stop, pressed ? styles.pressed : null]}>
                <Icon name="icon-close" size={24} color={color.inkTitle} />
                <View style={styles.flex}>
                  <Text20 weight="bold" style={styles.title}>{f.stop_row}</Text20>
                  <Text20 style={styles.sub}>{f.stop_sub}</Text20>
                </View>
                <Icon name="icon-chevron-right" size={22} color={color.inkSub} />
              </Pressable>
            </View>
          </View>
        </View>
      </Screen>
      <BottomSheet
        testID="family-stop-sheet"
        visible={sheet}
        busy={busy}
        title={s.title}
        body={consented ? s.hint : s.hint_one}
        closeLabel={s.close}
        onClose={closeSheet}
        returnFocusRef={returnTo}
        error={sheetError}
        secondary={{label: s.cancel, disabled: busy, onPress: closeSheet}}>
        <View style={styles.options}>
          {consented ? <Option label={s.share} sub={busy ? appCopy.loading : s.share_sub} onPress={stopShare} disabled={busy} loading={busy} /> : null}
          <Option label={s.delete} sub={s.delete_sub} onPress={toDelete} disabled={busy} danger />
        </View>
      </BottomSheet>
    </View>
  );
}

// 갈래 카드(시안): 흰 면·테두리 2(line)·반경 22, 제목 24(모두 지우기만 위험색)·보조 20, 뒤 화살표
function Option({label, sub, onPress, disabled, loading, danger}: {label: string; sub: string; onPress: () => void; disabled?: boolean; loading?: boolean; danger?: boolean}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${sub}`}
      accessibilityState={{disabled: !!disabled, busy: !!loading}}
      disabled={disabled}
      onPress={onPress}
      style={({pressed}) => [styles.option, pressed ? styles.pressed : null, disabled ? styles.optionDisabled : null]}>
      <View style={styles.flex}>
        <Text20 size={24} weight="bold" style={danger ? styles.danger : styles.title}>{label}</Text20>
        <Text20>{sub}</Text20>
      </View>
      <Icon name="icon-chevron-right" size={22} color={color.inkSub} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: {flex: 1},
  title: {color: color.inkTitle},
  sub: {color: color.inkSub},
  // 시안 P16: 목록 간격 8, 행 최소 80·패딩 12/16·반경 22·흰 면, 아이콘 원 48(actionSoft)
  unitStack: {gap: layout.bodyPadding.gap}, // 알림 띠와 요약 사이(예전 본문 간격 16)
  unitGap: {paddingTop: layout.bodyPadding.gap},
  rowGap: {paddingTop: 8}, // 예전 목록 간격 8
  row: {flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 80, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: color.card, borderRadius: radius.card},
  rowIcon: {width: 48, height: 48, borderRadius: 24, backgroundColor: color.actionSoft, alignItems: 'center', justifyContent: 'center'},
  stopWrap: {marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: color.lineSoft},
  stop: {flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: size.touchMin, paddingVertical: 10, paddingHorizontal: 4, borderBottomWidth: 1, borderBottomColor: color.lineSoft},
  pressed: {opacity: 0.7},
  options: {gap: 14, paddingVertical: 4},
  option: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: size.touchMin, paddingVertical: 16, paddingRight: 16, paddingLeft: 20,
    borderRadius: radius.card, borderWidth: 2, borderColor: color.line, backgroundColor: color.card,
  },
  optionDisabled: {opacity: 0.55},
  danger: {color: color.dangerInk},
});
