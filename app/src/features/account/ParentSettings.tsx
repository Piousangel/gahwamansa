import {SWITCH_COLORS} from '../../ui/ds/switchColors';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Pressable, StyleSheet, Switch, useWindowDimensions, View, type LayoutChangeEvent} from 'react-native';
import {prefs} from '../../lib/prefs';
import {useNavigation, useRoute, type RouteProp} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import type {ParentParams} from '../../app/ParentStack';
import {useSession} from '../../app/session';
import {MORE_SLACK, Screen, type ScreenScroll} from '../../ui/Screen';
import {MoreBand, MORE_BAND_H} from '../../ui/ds';
import {useFoldGap} from '../../ui/ds/useFoldGap';
import {keepTail} from '../../lib/keepTail';
import {BackBar} from '../../app/BackBar';
import {Text20} from '../../ui/Text20';
import {BigButton} from '../../ui/BigButton';
import {SettingsGroup, SettingsRow} from '../../ui/SettingsRow';
import {color, layout, radius, size} from '../../ui/tokens';
import {CONSENT_VERSION, copy, Message} from '../../copy/copy';
import {errorMessage} from '../course/useFinishStep';
import {APP_VERSION} from '../../lib/appInfo';
import {useAppVersionTaps} from '../../dev/devGate';
import {useBusyLatch} from '../../ui/useBusyLatch';
import {NotifyRows} from './NotifyRows';
import {AppInfoRows} from './AppInfoRows';
import {bgmAsset} from '../../lib/bgmAsset';
import {stopSharing} from '../stopSharing';
import {focusLater} from '../../ui/screenTitle';

const t = copy.settings;
type Confirm = 'none' | 'stop' | 'resume';
// N55 D-60(R-15) 접힘 단위: key 는 testID(settings-unit-<key>)와 높이 기록에 쓴다.
//   glue = 다음 단위와 붙여 민다(묶음 제목), tight = 위 간격 없음(범위 글 둘째 문장부터), hidden = 그리지 않는 중(알림 행 읽기 전),
//   open = 눌러서 펼친 칸(확인·알림·오류 줄). 접힘은 펼친 것이 없는 화면(처음 열었을 때)으로 정하고, 펼친 동안은 그대로 둔다(리뷰 N55:
//   펼친 칸이 걸쳐 칸째 밀리면 행과 칸 사이가 비고, 끼어든 칸 때문에 민 자리 번호가 한 번 어긋나 스크롤이 튀었다)
type Unit = {key: string; node: React.ReactNode; glue?: boolean; tight?: boolean; hidden?: boolean; open?: boolean};
const UNIT_GAP = layout.bodyPadding.gap; // 예전 본문 간격(16)을 단위 위 안쪽 여백으로(높이에 들어가 쌓기 계산이 맞다)
// 보여 주는 범위 글은 문장마다 접힘 단위(보이는 줄은 문장마다 새 줄, 끝 두 어절 붙임). FamilyPreview 소개문(N53)과 같은 방식
const scopeLines = t.share_scope.replace(/\. /g, '.\n').split('\n');


/**
 * '그만 보여 주기' 확인 한 단계(설정 P13 칸 그대로): 제목 · 지난 답이 지워진다는 사실 · [닫기] · [그만 보여 주기].
 * 기획 v2.1 Q13 미리보기도 이 칸을 그대로 쓴다(확인 단계가 설정과 달라지지 않게).
 * 칸이 열리면 화면 읽기 초점을 칸 제목(머리글)으로 옮긴다(#309 QA-2 M2 — 누른 버튼이 사라지거나 칸이 아래에 열려 초점을 잃지 않게).
 */
export function StopShareConfirm({busy, onKeep, onStop, onLayout}: {busy: boolean; onKeep: () => void; onStop: () => void; onLayout?: (e: LayoutChangeEvent) => void}) {
  const titleRef = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => focusLater(() => titleRef.current), []);
  return (
    <View testID="settings-confirm" style={styles.confirm} onLayout={onLayout}>
      <View ref={titleRef} testID="settings-confirm-title" accessible accessibilityRole="header" accessibilityLabel={t.stop_title}>
        <Text20 size={26} weight="bold">{t.stop_title}</Text20>
      </View>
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
/** 철회 실패 문구(설정 P13 과 같은 변환). Q13 미리보기가 같은 글을 보이도록 함께 쓴다 */
export const stopErrorMessage = errorMessage;

// 어르신 설정(P13): 가족에게 답 보여 주기(그만 보여 주기 / 다시 보여 주기, 각각 확인 1단계), 모두 지우기.
export function ParentSettings() {
  const navigation = useNavigation<NativeStackNavigationProp<ParentParams>>();
  const route = useRoute<RouteProp<ParentParams, 'Settings'>>();
  const {api, consented, setConsented, content} = useSession();
  const linked = !!content?.linked; // 미연결 열람(번호 전)에는 보여 주기·지우기 대신 번호 쓰기 안내(QA B3)
  // 디자인 W0 ③: P3 띠 '다시 정하기'로 오면 '다시 보여 주기' 확인을 펼친 채로 연다(포커스는 확인 제목)
  const fromDeclined = route.params?.expand === 'resume' && !consented && linked;
  const [confirm, setConfirm] = useState<Confirm>(fromDeclined ? 'resume' : 'none');
  const resumeTitleRef = useRef<React.ComponentRef<typeof View>>(null);
  // StopShareConfirm 과 대칭: fromDeclined 첫 진입은 Screen initialFocusRef 가 처리하고, 그 외 모든 경로에서 confirm === 'resume' 으로 펼쳐질 때 제목으로 포커스 이동
  const prevConfirm = useRef<Confirm>(confirm);
  useEffect(() => {
    const prev = prevConfirm.current;
    prevConfirm.current = confirm;
    if (confirm === 'resume' && prev !== 'resume') {
      return focusLater(() => resumeTitleRef.current);
    }
    return undefined;
  }, [confirm]);
  // 감사 M3: 확인 패널이 열리면 패널 끝(실행 버튼)까지 보이게 본문을 스크롤한다(하단 고정 '돌아가기'에 가려지지 않게)
  const scroll = useRef<ScreenScroll>(null);
  const showPanel = (top: number, bottom: number) => {
    scroll.current?.showRange(top, bottom);
  };
  const {busy, begin: beginBusy, end: endBusy} = useBusyLatch(); // 같은 틱 두 번 누름도 막는다(AP-14)
  const [error, setError] = useState<Message | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const versionTap = useAppVersionTaps();

  const run = async (action: () => Promise<void>, next: boolean, done: string | null) => {
    if (!beginBusy()) {
      return;
    }
    setError(null);
    try {
      await action();
      setConsented(next);
      setConfirm('none');
      setNotice(done);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      endBusy();
    }
  };

  const [notifyShown, setNotifyShown] = useState(false);
  const units: Unit[] = [
    {key: 'group-family', node: <SettingsGroup title={t.group_family} />, glue: true},
    ...(linked
      ? [
          ...scopeLines.map((line, i): Unit => ({key: `scope-${i}`, tight: i > 0, node: <Text20 style={styles.sub}>{keepTail(line)}</Text20>})),
          {
            key: 'share',
            // 디자인 W0 ②: '›' 없음, 오른쪽 동사 버튼(64) → 행 아래 확인 펼침(expanded). 200%면 버튼이 다음 줄 전체 폭
            node: (
              <ShareRow
                consented={consented}
                expanded={confirm !== 'none'}
                onPress={() => setConfirm(confirm !== 'none' ? 'none' : consented ? 'stop' : 'resume')}
              />
            ),
          },
          ...(notice ? [{key: 'notice', open: true, node: <Text20 accessibilityLiveRegion="polite">{notice}</Text20>}] : []),
          ...(confirm === 'stop'
            ? [
                {
                  key: 'confirm',
                  open: true,
                  // 확인 한 단계는 P7 그달 한 줄 미리보기(Q13)와 같은 칸(StopShareConfirm)
                  node: <StopShareConfirm busy={busy} onKeep={() => setConfirm('none')} onStop={() => run(() => stopSharing(api), false, t.stopped)} />,
                },
              ]
            : confirm === 'resume'
              ? [
                  {
                    key: 'confirm',
                    open: true,
                    node: (
                      <View testID="settings-confirm" style={styles.confirm}>
                        <View ref={resumeTitleRef} testID="settings-confirm-title" accessible accessibilityRole="header" accessibilityLabel={t.resume_confirm}>
                          <Text20 size={26} weight="bold">{t.resume_confirm}</Text20>
                        </View>
                        {/* P2 v6 리뷰: '보여 줄게요'는 CONSENT_VERSION 으로 기록된다 → 그 버전 동의 화면과 같은 다섯 줄(같은 글자)을 버튼 앞에 보인다.
                            v5 로 동의했다가 멈춘 분이 여기서 v6 범위(모아 보기·여쭤볼 거리)를 보지 않고 동의되는 일을 막는다 */}
                        {/* #298 QA-3 L4: 동의 화면과 같은 제목·다섯 줄(같은 버전 글). 거절 안내는 이 칸 버튼(닫기)에 맞춘 settings.reshow_note(#298 QA-1 L3 —
                            decline_note 는 이 칸에 없는 '안 보여 줄게요'를 말함). L5: 점 '•'는 읽지 않게 감춘다(ConsentScreen 과 같은 방식) */}
                        <Text20 weight="bold">{copy.consent.title}</Text20>
                        {copy.consent.body.map(line => (
                          <View key={line} testID="resume-consent-point" accessible accessibilityLabel={line} style={styles.resumePoint}>
                            <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                              <Text20 testID="resume-consent-dot">•</Text20>
                            </View>
                            <Text20 style={styles.resumePointText}>{line}</Text20>
                          </View>
                        ))}
                        <Text20>{t.reshow_note}</Text20>
                        <BigButton label={t.resume_yes} loading={busy} onPress={() => run(() => api.giveConsent(CONSENT_VERSION), true, null)} />
                        <BigButton variant="secondary" label={t.keep} onPress={() => setConfirm('none')} />
                      </View>
                    ),
                  },
                ]
              : []),
          ...(error ? [{key: 'error', open: true, node: <StopShareError error={error} />}] : []),
          // P16 연결된 가족(copy 11-3 settings.family_row): 누구와 연결됐는지 확인·그만두기
          // AP-06 시안 P13_more: '답 보여 주기' 바로 아래 '가족에게 이렇게 보여요' › (펼친 확인·오류 줄이 있으면 그 아래)
          {
            key: 'preview',
            node: <SettingsRow testID="settings-row-preview" title={copy.settings.preview.title} onPress={() => navigation.navigate('FamilyPreview')} />,
          },
          {key: 'family', node: <SettingsRow testID="settings-row-family" title={t.family_row} onPress={() => navigation.navigate('Family')} />},
        ]
      : [
          {
            key: 'disconnected',
            node: (
              <View style={styles.section}>
                <Text20 size={24} weight="bold">{t.share_row}</Text20>
                <Text20>{copy.course.disconnected_banner}</Text20>
                <BigButton variant="secondary" label={copy.course.write_code} onPress={() => navigation.push('Connect', {from: 'course'})} />
              </View>
            ),
          },
        ]),
    {key: 'group-sound', node: <SettingsGroup title={t.group_sound} />, glue: true},
    // 알림 행(AU-04 뒤 법률 규칙 ③): 연결된 어르신만. 켬/끔 = set_push_enabled. 읽기 전에는 그리지 않아 단위에서 뺀다(빈 칸·간격 없음)
    ...(linked ? [{key: 'notify', node: <NotifyRows onShown={setNotifyShown} />, hidden: !notifyShown}] : []),
    ...(bgmAsset() !== null ? [{key: 'bgm', node: <BgmRow />}] : []),
    {key: 'sfx', node: <SfxRow />},
    {key: 'group-app', node: <SettingsGroup title={t.group_app} />, glue: true},
    // 앱 정보 한 목록(법률 in-app-notices §3, AP-06): 약관·방침(앱 안 웹)·오픈소스·AI·병원 아님·사업자·문의하기. 화면 아래쪽이라 한 단위
    {
      key: 'info',
      node: (
        <View style={styles.rows}>
          <AppInfoRows />
        </View>
      ),
    },
    // 버전 줄: staging·개발 빌드에서만 7번 탭 → 개발자 메뉴(devGate). production 은 누르지 않는 글 행(화면 읽기에 '사용 안 함'으로 읽히지 않게)
    {
      key: 'version',
      node: <SettingsRow testID={versionTap ? 'version-tap' : 'version-line'} title={t.version.split('{버전}').join(APP_VERSION)} onPress={versionTap} noChevron />,
    },
    ...(linked
      ? [
          {
            key: 'delete',
            node: <SettingsRow testID="settings-row-delete" danger title={t.delete_row} sub={t.delete_hint} onPress={() => navigation.navigate('DeleteAccount')} />,
          },
        ]
      : []),
  ];
  const opened = units.some(u => u.open);
  const rest = units.filter(u => !u.hidden && !u.open); // 접힘 단위(펼친 칸 제외)
  const restSig = rest.map(u => (u.glue ? `*${u.key}` : u.key)).join('|');
  const glue = useMemo(() => restSig.split('|').flatMap((k, i) => (k.startsWith('*') ? [i] : [])), [restSig]);
  const fold = useFoldGap(0, 0, 0, glue);
  const [heights, setHeights] = useState<Record<string, number>>({});
  const onFoldHeights = fold.onHeights;
  useEffect(() => {
    if (opened) {
      return; // 펼친 동안은 높이를 넘기지 않는다 — 쉬는 화면의 접힘(민 단위·여백)을 그대로 둔다
    }
    const list = restSig.split('|').map(k => heights[k.replace('*', '')]);
    if (list.every(h => h !== undefined)) {
      onFoldHeights(list as number[]); // 같은 값이면 상태를 바꾸지 않는다
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restSig, heights, opened]);
  // 민 자리는 번호가 아니라 단위 이름으로 붙인다(펼친 칸이 끼어들어도 같은 단위). 훅이 아는 목록은 늘 rest(펼친 칸을 넘기지 않음)
  const pushed = fold.push ? {key: rest[fold.push.index]?.key, space: fold.push.space} : null;
  const blockY = useRef(0);
  const unitView = (u: Unit) => {
    return (
      <View
        key={u.key}
        testID={u.hidden ? `settings-hidden-${u.key}` : `settings-unit-${u.key}`}
        style={[
          u.key !== units[0].key && !u.tight ? styles.unitGap : null,
          u.hidden ? styles.hidden : null,
          pushed && pushed.key === u.key ? {marginTop: pushed.space} : null,
        ]}
        onLayout={
          u.hidden
            ? undefined
            : e => {
                const {y, height} = e.nativeEvent.layout;
                setHeights(cur => (cur[u.key] === height ? cur : {...cur, [u.key]: height}));
                if (u.key === 'confirm') {
                  // 감사 M3: 확인 칸 = 단위 위 간격 아래. 스크롤 내용 좌표 = 묶음 위 끝 + 단위 위 끝(민 여백 포함)
                  showPanel(blockY.current + y + UNIT_GAP, blockY.current + y + height);
                }
              }
        }>
        {u.node}
      </View>
    );
  };

  // 표준 화면 틀: 설정 내용은 본문(스크롤), "돌아가기"만 하단 고정.
  // N55 D-60: '더 있음'은 공용 띠(R-19, 스크롤 밖 — 예전 흐림은 첫 화면 끝 카드 줄을 흐리게 비쳤다). 접힘 기준 = 본문 영역 − 띠(하단 고정이 있어 띠 아래 여백 0).
  //   내용이 다 들어가는 창(띠가 안 나옴)에서는 밀지 않는다(fitBottom, ConnectScreen 과 같은 셈)
  return (
    <Screen
      scrollRef={scroll}
      initialFocusRef={fromDeclined ? resumeTitleRef : undefined} // '다시 정하기'로 왔으면 첫 포커스는 확인 제목(화면 제목 대신, 순서 보장)
      moreBand={<MoreBand />}
      onBodyArea={h => fold.onViewport(Math.max(0, h - MORE_BAND_H), undefined, h - layout.bodyPadding.bottom + MORE_SLACK)}
      top={
        <>
          <BackBar />
          <Text20 size={32} weight="bold" accessibilityRole="header" style={styles.title}>
            {copy.settings.open}
          </Text20>
        </>
      }
      bottom={<BigButton variant="secondary" label={t.back} onPress={() => navigation.goBack()} />}>
      {/* 행 목록(시안 P13_more v2, UX U8): 구역 가족 → 알림과 소리 → 앱, 위험 행(모두 지우기)은 맨 아래.
          접힘 묶음은 본문의 바로 아래 자식, 단위 사이 간격은 단위 위 안쪽 여백 */}
      <View
        testID="settings-fold"
        onLayout={e => {
          blockY.current = e.nativeEvent.layout.y;
          fold.onBlock(e);
        }}>
        {units.map(u =>
          u.key === 'scope-0' ? (
            // 화면 읽기는 범위 글 한 덩어리(문장마다 나눈 것은 보이는 줄만)
            <View key="scope" accessible accessibilityLabel={t.share_scope}>
              {units.filter(x => x.key.startsWith('scope-')).map(unitView)}
            </View>
          ) : u.key.startsWith('scope-') ? null : (
            unitView(u)
          ),
        )}
      </View>
    </Screen>
  );
}

// 도장 소리 토글(시안 P7_motion·P13, DECISIONS: 효과음은 도장 소리 하나라 이름 '도장 소리', 기본 켜짐). 이 기기에만 저장.
// 행 전체가 스위치(터치 64 이상, talkback R10 "도장 소리, 스위치, 켜짐, 도장을 찍을 때 짧은 소리").
// 저장값을 읽기 전에는 스위치를 그리지 않는다(켜짐→꺼짐 깜빡임 방지).
// AP-04 '배경 음악' 행(시안 PX_music·P13_more): 기본 꺼짐. 음원(CT-04)이 없으면 행을 그리지 않는다(호출부)
function BgmRow() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    prefs()
      .bgmEnabled()
      .then(v => alive && setOn(v));
    return () => {
      alive = false;
    };
  }, []);
  const toggle = () => {
    if (on === null) {
      return;
    }
    setOn(!on);
    prefs().setBgmEnabled(!on);
  };
  return (
    <Pressable
      testID="bgm-row"
      accessibilityRole="switch"
      accessibilityLabel={copy.bgm.settings_row}
      accessibilityHint={copy.bgm.settings_sub}
      accessibilityState={{checked: !!on, disabled: on === null}}
      onPress={toggle}
      style={({pressed}) => [styles.section, styles.toggleRow, pressed ? styles.pressed : null]}>
      <View style={styles.toggleText}>
        <Text20 size={24} weight="bold">{copy.bgm.settings_row}</Text20>
        <Text20 style={styles.sub}>{copy.bgm.settings_sub}</Text20>
      </View>
      {on === null ? null : (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Switch value={on} onValueChange={toggle} {...SWITCH_COLORS} />
        </View>
      )}
    </Pressable>
  );
}

function SfxRow() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    prefs()
      .sfxEnabled()
      .then(v => alive && setOn(v));
    return () => {
      alive = false;
    };
  }, []);
  const toggle = () => {
    if (on === null) {
      return;
    }
    setOn(!on);
    prefs().setSfxEnabled(!on);
  };
  return (
    <Pressable
      testID="sfx-row"
      accessibilityRole="switch"
      accessibilityLabel={t.sfx}
      accessibilityHint={t.sfx_sub}
      accessibilityState={{checked: !!on, disabled: on === null}}
      onPress={toggle}
      style={({pressed}) => [styles.section, styles.toggleRow, pressed ? styles.pressed : null]}>
      <View style={styles.toggleText}>
        <Text20 size={24} weight="bold">{t.sfx}</Text20>
        <Text20 style={styles.sub}>{t.sfx_sub}</Text20>
      </View>
      {on === null ? null : (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Switch
            value={on}
            onValueChange={toggle}
            {...SWITCH_COLORS}
          />
        </View>
      )}
    </Pressable>
  );
}

// '가족에게 답 보여 주기' 행: 이름·상태(한 덩어리 글) + 오른쪽 동사 버튼. 보여 주는 중 '그만 보여 주기'(흰 바탕+테두리),
// 보여 주지 않는 중 '다시 보여 주기'(채움). 누르면 행 아래에 확인을 펼친다(expanded 로 읽힘).
function ShareRow({consented, expanded, onPress}: {consented: boolean; expanded: boolean; onPress: () => void}) {
  const {fontScale, width} = useWindowDimensions();
  const wide = fontScale >= 1.5 || width <= 360; // 감사 M3: 150% 이상 또는 폭 360 이하면 쌓기
  const status = consented ? t.shared_now : t.not_shared_now;
  const verb = consented ? t.stop : t.resume;
  return (
    <View testID="settings-row-share" style={[styles.shareRow, wide ? styles.shareRowWide : null]}>
      <View accessible accessibilityRole="text" accessibilityLabel={`${t.share_row}, ${status}`} style={styles.toggleText}>
        <Text20 size={24} weight="bold">{t.share_row}</Text20>
        <Text20 style={styles.sub}>{status}</Text20>
      </View>
      <Pressable
        testID="share-verb"
        accessibilityRole="button"
        accessibilityLabel={verb}
        accessibilityState={{expanded}}
        onPress={onPress}
        style={({pressed}) => [styles.verb, consented ? styles.verbOutline : styles.verbFill, wide ? styles.verbWide : null, pressed ? styles.verbPressed : null]}>
        <Text20 weight="bold" style={consented ? styles.verbOutlineText : styles.verbFillText}>{verb}</Text20>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  shareRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, minHeight: size.touchMin, backgroundColor: color.card, borderRadius: radius.card, paddingVertical: 14, paddingHorizontal: 16},
  shareRowWide: {flexDirection: 'column', alignItems: 'stretch'},
  verb: {minHeight: size.touchMin, borderRadius: radius.button, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center'},
  verbWide: {alignSelf: 'stretch'},
  verbOutline: {backgroundColor: color.card, borderWidth: 3, borderColor: color.action},
  verbFill: {backgroundColor: color.action},
  verbPressed: {opacity: 0.8},
  verbOutlineText: {color: color.action},
  verbFillText: {color: color.onAction},
  toggleRow: {flexDirection: 'row', alignItems: 'center', minHeight: size.touchMin},
  pressed: {backgroundColor: color.actionSoft},
  toggleText: {flex: 1, gap: 4},
  title: {paddingBottom: 8},
  unitGap: {paddingTop: UNIT_GAP},
  hidden: {display: 'none'},
  rows: {gap: UNIT_GAP},
  section: {backgroundColor: color.card, borderRadius: radius.card, paddingVertical: 16, paddingHorizontal: 16, gap: 12},
  resumePoint: {flexDirection: 'row', gap: 8},
  resumePointText: {flex: 1},
  error: {backgroundColor: color.dangerSoft, borderRadius: radius.card, borderWidth: 3, borderColor: color.dangerInk, paddingVertical: 10, paddingHorizontal: 16, gap: 4},
  errorTitle: {color: color.dangerInk},
  confirm: {backgroundColor: color.noticeSoft, borderRadius: radius.card, borderWidth: 4, borderColor: color.action, padding: 14, gap: 12},
  sub: {color: color.inkSub},
});

