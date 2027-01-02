import React, {useEffect, useRef, useState} from 'react';
import {LayoutChangeEvent, StyleSheet, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import type {ChildParams} from '../../navigation/childParams';
import {useSession} from '../../state/session';
import {GhdsBackBar} from '../../ui/ghds/GhdsBackBar';
import {GhdsPressable, type GhdsPressableRef} from '../../ui/ghds/GhdsPressable';
import {GhdsText} from '../../ui/ghds/GhdsText';
import {Dialog} from '../../ui/Dialog';
import {AudienceProvider, Button, Choice, DsScreen, Heading, Sheet, StateView, Text} from '../../ui/ds';
import {useToast} from '../../ui/Toast';
import {Icon} from '../../ui/assets/icons';
import {appCopy, copy, withTitle} from '../../copy/copy';
import {APP_VERSION} from '../../lib/appInfo';
import {ChildParent, isOffline, LoginMethod, PARENT_TITLES} from '../types';
import {useChildSummary} from '../../shared/useChildData';
import {FamilyPushRow} from './FamilyPushRow';
import {clearAccountKeys} from '../../lib/accountStore';
import {clearMediaOutbox} from '../../lib/mediaOutbox';
import {defaultStore} from '../../lib/kvStore';
import {useBusyLatch} from '../../ui/useBusyLatch';
import {track} from '../track';
import {useFoldGap} from '../../ui/ds/useFoldGap';

const s = copy.child.settings;
const rel = copy.relation;
type Target = {parentId: string; title: string}; // parentId '' = 가족 기본 호칭(연결 전·옛 서버)

// C7 자녀 설정 v2: 어르신별(부르는 이름·새 폰 연결 번호) / 계정(로그인 수단·로그아웃·내 계정 지우기) / 앱(앱 정보).
// v4(V4-INDEX '시안 없음, 토큰 효과만'): 배치는 v2 그대로, 부품만 ui/ds(DsScreen·Text 역할·StateView·Sheet+Choice). 로그아웃 확인은 어르신과 함께 쓰는 Dialog 그대로.
// 묶음 사이 = 옛 Screen 본문 간격 16(묶음으로 감싸도 배치가 같게) = 자녀 요소 간격 토큰
const BLOCK_GAP = GHDS_SPACING.bodyGap;

type CardRow = {key: string; node: React.ReactNode; hidden?: boolean};
type CardGroup = {key: string; title: string; rows: CardRow[]};
/** 접힘 단위 = 카드 행 하나. first = 묶음의 첫 보이는 행(제목을 함께 그림), last = 끝 보이는 행 */
type CardUnit = {key: string; title: string; node: React.ReactNode; hidden: boolean; first: boolean; last: boolean};

/** 묶음(제목 + 카드 행들)을 행 하나씩의 접힘 단위로 편다. 숨은 행(안 그리는 행)은 첫·끝 판정에서 뺀다 */
export function cardUnits(groups: readonly CardGroup[]): CardUnit[] {
  return groups.flatMap(g => {
    const seen = g.rows.filter(r => !r.hidden);
    return g.rows.map(r => ({
      key: `${g.key}-${r.key}`,
      title: g.title,
      node: r.node,
      hidden: !!r.hidden,
      first: !r.hidden && seen[0] === r,
      last: !r.hidden && seen[seen.length - 1] === r,
    }));
  });
}

export function ChildSettings() {
  const navigation = useNavigation<NativeStackNavigationProp<ChildParams>>();
  const {api, resetRole, switchRole} = useSession();
  const {info, error, load} = useChildSummary();
  const [method, setMethod] = useState<LoginMethod | null>(null);
  const [editing, setEditing] = useState<Target | null>(null);
  const [picked, setPicked] = useState('부모님');
  const fold = useFoldGap(0, 0, 1); // 단위 사이 간격은 단위 위 안쪽 여백(groupTop)으로 — 같은 카드 행 사이는 0
  const [pushShown, setPushShown] = useState(false);
  const {busy: saving, isBusy: isSaving, begin: beginSaving, end: endSaving} = useBusyLatch(); // 같은 틱 두 번 누름 차단(AP-14)
  const [logout, setLogout] = useState(false);
  const {busy, isBusy, begin: beginBusy, end: endBusy} = useBusyLatch(); // 같은 틱 두 번 누름도 막는다(AP-14)
  const [modalError, setModalError] = useState<string | null>(null); // 리뷰 M2: 시트·대화상자 안 오류 줄
  const {show} = useToast();
  // 부르는 이름 시트·로그아웃 대화상자가 닫히면 연 행으로 포커스(R12, PR #93 M1)
  const nameRows = useRef<Record<string, GhdsPressableRef | null>>({});
  const opener = useRef<GhdsPressableRef | null>(null);
  const logoutRow = useRef<GhdsPressableRef | null>(null);
  const failText = (e: unknown) => (isOffline(e) ? copy.errors.offline.title : copy.errors.server.title);

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    api
      .getLoginMethod()
      .then(m => active && setMethod(m))
      .catch(() => {}); // 모르면 행 보조 글만 숨긴다
    return () => {
      active = false;
    };
  }, [api]);

  const targets: (Target & {linked: boolean})[] = info
    ? info.parents.length
      ? info.parents.map((p: ChildParent) => ({parentId: p.parentId, title: p.title, linked: true}))
      : [{parentId: '', title: info.parentTitle, linked: false}]
    : [];

  const openName = (t: Target) => {
    opener.current = nameRows.current[t.parentId || 'family'] ?? null;
    setPicked(t.title);
    setModalError(null);
    setEditing(t);
  };
  // 리뷰 L4(리드 결정): 다른 어르신이 쓰는 호칭은 고를 수 없다(머리글·토스트로 구분이 안 되므로)
  const taken = new Set(targets.filter(t => editing && t.parentId !== editing.parentId).map(t => t.title));
  const pickedTaken = taken.has(picked);
  const saveName = async () => {
    if (!editing || pickedTaken || !beginSaving()) {
      return;
    }
    setModalError(null);
    try {
      // 어르신이 있으면 set_parent_title_for(가족 기본 호칭 set_parent_title 은 폐기 예정, 연결 전에만)
      const r = editing.parentId ? await api.setParentTitleFor(editing.parentId, picked) : await api.setParentTitle(picked);
      if (!alive.current) {
        return;
      }
      if (!r.ok) {
        // 서버도 같은 호칭을 막는다(0028 duplicate_title). 앱이 먼저 막지만 다른 기기에서 바뀐 경우 시트 안에 알린다
        setModalError(r.reason === 'duplicate_title' ? copy.relation.name_taken : copy.errors.server.title);
        load();
        return;
      }
      setEditing(null);
      show({text: s.name_changed});
      load();
    } catch (e) {
      if (alive.current) {
        setModalError(failText(e)); // 시트가 열린 채라 시트 안에 알린다
      }
    } finally {
      if (alive.current) {
        endSaving();
      }
    }
  };
  const newPhoneCode = async (t: Target) => {
    if (!beginBusy()) {
      return;
    }
    try {
      const code = await api.issueInviteCode(t.parentId);
      track(api, 'invite_code_issued', {purpose: 'reconnect'}); // AC-05: 어르신 새 폰 번호
      navigation.navigate('Code', {code, title: t.title});
    } catch (e) {
      show({text: failText(e), kind: 'error', action: {label: copy.errors.offline.button, onPress: () => newPhoneCode(t)}});
    } finally {
      endBusy();
    }
  };
  const doLogout = async () => {
    if (!beginBusy()) {
      return;
    }
    setModalError(null);
    const tag = await api.accountTag().catch(() => null); // 로그아웃 뒤에는 세션이 없어 먼저 받아 둔다
    try {
      await api.signOut();
      if (!alive.current) {
        return;
      }
      setLogout(false);
      resetRole(); // 첫 화면(역할 선택)으로
    } catch (e) {
      if (alive.current) {
        endBusy();
        setModalError(failText(e)); // 대화상자 안에 알린다
      }
    } finally {
      await clearMediaOutbox(tag); // B3 M-3: 로그아웃 시 대기 중 로컬 임시 미디어 파일 즉시 파기(실패해도 계속)
      await clearAccountKeys(defaultStore(), tag); // 리뷰 M4·재검토 R2: signOut 이 실패해도 이 계정의 기기 기억값은 정리
    }
  };
  const logoutBody = method
    ? s.logout_body.split('{수단}').join(s.method[method])
    : s.logout_body.replace('({수단})', '');

  // '가족 연결' 알림: 앱 안 토글(켬·끔 = set_push_enabled, 리드 결정 11-18), 휴대폰에서 꺼져 있으면 켜는 길.
  // 상태를 모르거나 연결 전이면 행을 안 그린다 → 접힘 단위에서 뺀다(빈 카드 조각이 단위가 되지 않게)
  const groups: CardGroup[] = [
    ...targets.map(t => ({
      key: `parent-${t.parentId || 'family'}`,
      title: t.title,
      rows: [
        {
          key: 'name',
          node: (
            <Row
              label={s.name_row}
              value={t.title}
              onPress={() => openName(t)}
              pressRef={r => {
                nameRows.current[t.parentId || 'family'] = r;
              }}
            />
          ),
        },
        ...(t.linked ? [{key: 'newphone', node: <Row label={s.newphone_row} sub={withTitle(s.newphone_sub, t.title)} onPress={() => newPhoneCode(t)} />}] : []),
      ],
    })),
    {
      key: 'account',
      title: s.account,
      rows: [
        {key: 'push', node: <FamilyPushRow api={api} onShown={setPushShown} />, hidden: !pushShown},
        ...(method ? [{key: 'login', node: <Row label={s.login_row} sub={s.login_via.split('{수단}').join(s.via[method])} />}] : []),
        {
          key: 'subscription',
          node: (
            <Row
              testID="child-settings-subscription"
              label="가족 추억록 패스"
              sub="월 ₩2,900 · 최대 5명 공유 · 구매 복원"
              onPress={() => navigation.navigate('Subscription')}
            />
          ),
        },
        {
          key: 'logout',
          node: (
            <Row
              label={s.logout}
              pressRef={r => {
                logoutRow.current = r;
              }}
              onPress={() => {
                setModalError(null);
                setLogout(true);
              }}
            />
          ),
        },
        {key: 'delete', node: <Row label={copy.child.delete_link} danger onPress={() => navigation.navigate('DeleteAccount')} />},
        {
          key: 'withdrawal',
          node: (
            <Row
              testID="child-settings-account-deletion"
              label="계정 탈퇴"
              sub="계정 정보·가족방 연결·개인 설정 삭제 안내"
              danger
              onPress={() => navigation.navigate('AccountDeletion')}
            />
          ),
        },
      ],
    },
    {
      key: 'app',
      title: s.app,
      rows: [
        {key: 'info', node: <Row label={s.app_info} sub={s.version.split('{버전}').join(APP_VERSION)} onPress={() => navigation.navigate('AppInfo')} />},
        {
          key: 'policy',
          node: (
            <Row
              testID="child-settings-pg-policy"
              label="환불·배송·사업자 정책 안내"
              sub="교환·환불, 제작·배송, 사업자 정보"
              onPress={() => navigation.navigate('PgPolicy', {initialTab: 'refund'})}
            />
          ),
        },
      ],
    },
    {
      key: 'role',
      title: '가족 화면',
      rows: [
        {
          key: 'create-room',
          hidden: !switchRole,
          node: (
            <Row
              testID="child-settings-create-room"
              label="내 가족 방 만들기"
              sub="어르신 성함·배송지 설정과 6자리 초대 번호 발급"
              onPress={() => navigation.navigate('FamilyRoomSetup')}
            />
          ),
        },
        {
          key: 'switch-parent',
          hidden: !switchRole,
          node: (
            <Row
              testID="child-settings-switch-parent"
              label="부모님 화면으로 바꾸기"
              sub="어르신 거실 액자로 바로 이동해요"
              onPress={() => switchRole?.('parent', {directHome: true})}
            />
          ),
        },
        {
          key: 'reset-role',
          node: (
            <Row
              testID="child-settings-reset-role"
              label="처음 화면으로"
              sub="역할을 다시 고를 수 있어요"
              onPress={resetRole}
            />
          ),
        },
      ],
    },
  ];
  const foot = (
    <GhdsText role="childCaption" tone="secondary" align="center" style={styles.foot}>
      {s.not_safety}
    </GhdsText>
  );
  const units = cardUnits(groups);
  const shown = units.filter(u => !u.hidden);
  const itemKeys = [...shown.map(u => u.key), 'foot'].join('|');
  const [heights, setHeights] = useState<Record<string, number>>({});
  const onItem = (key: string) => (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    setHeights(cur => (cur[key] === h ? cur : {...cur, [key]: h}));
  };
  const onFoldHeights = fold.onHeights;
  useEffect(() => {
    const list = itemKeys.split('|').map(k => heights[k]);
    if (list.every(h => h !== undefined)) {
      onFoldHeights(list as number[]);
    }
    // onHeights 는 같은 값이면 상태를 바꾸지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemKeys, heights]);
  // 민 단위가 카드 중간 행이면 카드가 그 자리에서 갈린다 → 위 조각 아래·민 조각 위 모서리를 둥글게(모서리만: 높이를 바꾸면 판정이 흔들린다)
  const pushedAt = fold.push ? fold.push.index : -1;
  const cutBelow = pushedAt > 0 && shown[pushedAt] && !shown[pushedAt].first ? shown[pushedAt - 1].key : null;
  const cutAbove = cutBelow ? shown[pushedAt].key : null;

  return (
    <AudienceProvider value="child">
      <DsScreen
        variant="step"
        // 모든 배율에서 행 하나씩 접힘 맞춤(N57). Dock 이 없는 화면은 본문 아래 여백(space.bottom + insets.bottom)이 넘침 판정에 들어가
        // 접힘 창(영역 − 띠 − insets.bottom) = 넘치지 않는 한계다(띠 24 = 여백 28 − 여유 4, childSettingsFold '불변' 시험) → 들어맞는 화면에서는 밀지 않아 fitBottom 이 필요 없다
        onViewport={fold.onViewport}
        header={
          <>
            <GhdsBackBar />
            <Heading level={1}>{s.title}</Heading>
          </>
        }>
        {!info && !error ? <StateView kind="loading" title={appCopy.loading} /> : null}
        {error && !info ? <StateView kind="error" title={error.title} action={{label: error.button, onPress: load}} /> : null}
        {/* R-15(대기열 44 M4 → N57): 접힘 단위 = 카드 행 하나씩. 묶음 제목은 그 묶음 첫 행 단위 안이라 제목만 첫 화면 끝에 남지 않는다.
            예전 묶음 단위는 계정 묶음을 통째로 밀어 첫 화면 절반이 비어 큰 글자에서만 켰다 → 100~150%에서 '앱' 제목만 남거나 행이 띠에 잘렸다(N57 실측).
            첫 단위는 밀지 않는다(from 1) */}
        <View testID="c7-block" onLayout={fold.onBlock}>
          {units.map(u => {
            // 숨은 행도 같은 모양(단위 View > 제목 자리 > 조각 View > 행)으로 그린다 — 모양이 바뀌면 행이 새로 그려져
            // FamilyPushRow 가 상태를 잃고 다시 숨는 것을 되풀이한다(N57 시험에서 잡음)
            const i = u.hidden ? -1 : shown.indexOf(u);
            return (
              <View
                key={u.key}
                testID={u.hidden ? `c7-hidden-${u.key}` : `c7-unit-${u.key}`}
                onLayout={u.hidden ? undefined : onItem(u.key)}
                style={u.hidden ? undefined : [i > 0 && u.first ? styles.groupTop : null, u.first ? styles.group : null, fold.gapStyle(i)]}>
                {u.first ? <GroupTitle>{u.title}</GroupTitle> : null}
                <View
                  testID={u.hidden ? undefined : `c7-seg-${u.key}`}
                  style={
                    u.hidden
                      ? undefined
                      : [styles.seg, u.first ? styles.segFirst : null, u.last ? styles.segLast : null, u.key === cutAbove ? styles.roundTop : null, u.key === cutBelow ? styles.roundBottom : null]
                  }>
                  {u.node}
                </View>
              </View>
            );
          })}
          <View testID="c7-unit-foot" onLayout={onItem('foot')} style={[styles.groupTop, fold.gapStyle(shown.length)]}>
            {foot}
          </View>
        </View>
      </DsScreen>
      <Sheet
        testID="sheet"
        visible={!!editing}
        onClose={() => {
          if (!isSaving()) {
            setEditing(null);
          }
        }}
        title={rel.title}
        sub={rel.hint}
        returnFocusRef={opener}
        footer={
          <>
            {/* 시트 안 오류 한 줄(모달 위 토스트는 보이지 않는다, 리뷰 M2) */}
            <View accessibilityLiveRegion="polite">
              {modalError ? (
                <Text role="body" tone="danger" testID="sheet-error">
                  {modalError}
                </Text>
              ) : null}
            </View>
            <Button
              kind="primary"
              size="dock"
              label={s.name_save}
              onPress={saveName}
              disabled={saving || pickedTaken}
              disabledReason={pickedTaken ? copy.relation.name_taken : undefined}
            />
          </>
        }>
        <Choice
          mode="radio"
          columns={2}
          testID="title-group"
          accessibilityLabel={rel.title}
          items={PARENT_TITLES.map(p => ({key: p, label: p}))}
          value={picked}
          onSelect={v => {
            if (!isSaving()) {
              setPicked(v);
            }
          }}
        />
        <Text role="sub" tone="muted">
          {rel.fallback}
        </Text>
      </Sheet>
      <Dialog
        testID="dialog"
        visible={logout}
        title={s.logout_title}
        body={logoutBody}
        error={modalError}
        returnFocusRef={logoutRow}
        onBack={() => {
          if (!isBusy()) {
            setLogout(false);
          }
        }}
        actions={[
          {label: s.logout, onPress: doLogout, kind: 'primary', loading: busy},
          {
            label: s.logout_cancel,
            onPress: () => {
              if (!isBusy()) {
                setLogout(false);
              }
            },
            kind: 'secondary',
            disabled: busy,
          },
        ]}
      />
    </AudienceProvider>
  );
}

/** 묶음 이름(머리글): 보조색 — 각 묶음 시작을 화면 읽기에 알린다 */
function GroupTitle({children}: {children: string}) {
  return (
    <GhdsText role="childMetaLabel" tone="secondary" accessibilityRole="header">
      {children}
    </GhdsText>
  );
}

// 설정 행: 이름 + 보조 글/값, 누를 수 있으면 오른쪽 화살표. 터치 자녀 최소 이상(GHDS_SPACING.touchChildPrimary)
function Row({
  label,
  sub,
  value,
  onPress,
  danger,
  testID,
  pressRef,
}: {
  label: string;
  sub?: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  testID?: string;
  pressRef?: (r: GhdsPressableRef | null) => void;
}) {
  const inner = (
    <>
      <View style={styles.rowMain}>
        <View style={styles.rowLabel}>
          <GhdsText role="childTitle" tone={danger ? 'error' : 'primary'}>
            {label}
          </GhdsText>
          {sub ? (
            <GhdsText role="childCaption" tone="secondary">
              {sub}
            </GhdsText>
          ) : null}
        </View>
        {value ? (
          <GhdsText role="childBody" tone="secondary">
            {value}
          </GhdsText>
        ) : null}
      </View>
      {onPress ? <Icon name="icon-chevron-right" size={22} color={GHDS_COLORS.hanji.textSecondary} /> : null}
    </>
  );
  if (!onPress) {
    return (
      <View testID={testID} style={styles.row} accessible accessibilityLabel={sub ? `${label}, ${sub}` : label}>
        {inner}
      </View>
    );
  }
  return (
    <GhdsPressable
      ref={pressRef}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={[label, value, sub].filter(Boolean).join(', ')}
      pressedFeedback="surface"
      onPress={onPress}
      style={styles.row}>
      {inner}
    </GhdsPressable>
  );
}

const styles = StyleSheet.create({
  rowMain: {flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: GHDS_SPACING.s2, rowGap: 2},
  rowLabel: {flexGrow: 1, flexShrink: 1, flexBasis: 120},
  group: {gap: 6, alignSelf: 'stretch'},
  groupTop: {paddingTop: BLOCK_GAP}, // 묶음 사이 간격(예전 묶음 View gap)을 단위 높이에 넣는다 — 쌓기 계산이 맞게
  // 카드 = 행 조각을 이어 붙인 것(행 사이 구분선이 없어 평소엔 예전 한 장 카드와 같다). 위아래 안쪽 4 는 첫·끝 조각에만
  seg: {backgroundColor: GHDS_COLORS.hanji.surfaceElevated, paddingHorizontal: GHDS_SPACING.s4},
  segFirst: {paddingTop: GHDS_SPACING.s1, borderTopLeftRadius: GHDS_RADIUS.row, borderTopRightRadius: GHDS_RADIUS.row},
  segLast: {paddingBottom: GHDS_SPACING.s1, borderBottomLeftRadius: GHDS_RADIUS.row, borderBottomRightRadius: GHDS_RADIUS.row},
  roundTop: {borderTopLeftRadius: GHDS_RADIUS.row, borderTopRightRadius: GHDS_RADIUS.row},
  roundBottom: {borderBottomLeftRadius: GHDS_RADIUS.row, borderBottomRightRadius: GHDS_RADIUS.row},
  row: {flexDirection: 'row', alignItems: 'center', gap: GHDS_SPACING.s2, minHeight: GHDS_SPACING.touchChildPrimary, paddingVertical: 10},
  foot: {textAlign: 'center', marginTop: GHDS_SPACING.s2},
});
