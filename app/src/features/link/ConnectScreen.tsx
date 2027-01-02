import React, {useEffect, useRef, useState} from 'react';
import {LayoutChangeEvent, StyleSheet, useWindowDimensions, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Icon} from '../../ui/assets/icons';
import {focusLater} from '../../ui/screenTitle';
import {CommonActions} from '@react-navigation/native';
import {GHDS_COLORS, GHDS_RADIUS, GHDS_SPACING} from '../../design-system';
import {useSession} from '../../state/session';
import {prefs} from '../../lib/prefs';
import {getSharedFamilySyncAdapter} from '../../lib/syncConfig';
import {
  validateInviteCodeForJoin,
  type InviteJoinActionType,
  type InviteJoinValidationResult,
} from '../../shared/v43EdgeCaseGuards';
import {MORE_SLACK, Screen, useMoreBandInset, type ScreenScroll} from '../../ui/Screen';
import {Button, Card, Text} from '../../ui/ds';
import {BigButton} from '../../ui/BigButton';
import {GhdsText} from '../../ui/ghds/GhdsText';
import {GhdsBackBar} from '../../ui/ghds/GhdsBackBar';
import {CodeEntry} from './CodeEntry';
import {TextLink} from './TextLink';
import {formatCode} from '../../ui/codeInputLogic';
import {firstBlockGuess, keyFor, pickStage, type Stage} from './p1Stage';
import {KEY_MIN, KEYS_GAP_MAX} from './keypadFit';
import {copy, offlineMessage, reasonToMessage, withTitle, Message} from '../../copy/copy';
import {useConnectFlow} from './useConnectFlow';
import {LegalText} from '../../ui/LegalText';
import {Banner} from '../../ui/Banner';
import {useFoldGap} from '../../ui/ds/useFoldGap';
import {isBigText, roundScale} from '../../ui/bigText';
import {legalLinks, useLegalOpen} from '../../shared/legalLinks';
import {consumeInvite, subscribeInvite} from '../../lib/linkSources';
import {formatInviteGreeting, titleKeyFromLabel, type InviteGreetingKey, type InviteTitleKey} from '../../shared/inviteGreeting';
import {ReadAloudNotice, ttsText, useReadAloudAction} from '../../shared/ReadAloud';
import {
  HybridCapsule,
  HybridText,
  HybridTextInput,
  HybridToneSurface,
} from '../../ui/hybrid/HybridPrimitives';
import {
  formatInviteErrorGuide,
  formatSeniorInviteCode,
  mapConnectFailToInviteError,
  parseSeniorInviteInput,
  type InviteRecoveryAction,
  type InviteRecoveryActionType,
} from './inviteCodeFlow';
import {CheckingAmberDot, ElderCalmArrivalCue, ElderCalmArrivalFrame} from '../../ui/tactile/ElderCalmArrivalCue';
import {SeniorFirstVoiceGreetingBanner} from '../../v5/components/SeniorFirstVoiceGreetingBanner';
import type {Prefill} from './useConnectFlow';
import type {ConnectState, FailKind} from './connectMachine';

export interface ConnectNavigation {
  goBack(): void;
  canGoBack(): boolean;
  dispatch(action: ReturnType<typeof CommonActions.reset>): void;
}

export interface ConnectScreenProps {
  readonly navigation: ConnectNavigation;
  readonly route: {
    readonly params?: {
      readonly from?: 'course';
      readonly prefill?: Prefill;
    };
  };
}

// 안내 패널 문구: 번호 문제는 기존 확정 문구(5절, copy-v3 11-3 "P1c 만료·사용됨" 재사용), 잠김은 rate_limited, 인터넷·서버는 공통
function failMessage(reason: FailKind): Message {
  if (reason === 'offline') {
    return offlineMessage;
  }
  if (reason === 'server') {
    return copy.errors.server;
  }
  return reasonToMessage(reason === 'locked' ? 'rate_limited' : reason);
}

// P1c 큰 글자(1.6 이상) Dock 짧은 고지(#274 QA-2 M1 리드 결정): 긴 약관 줄(200%에서 191dp)이 Dock 상한 40%(256dp)를 넘쳐
// [이 번호로 연결하기]가 Dock 스크롤 뒤로 밀렸다(에뮬레이터 실측). 누르는 순간 보이는 짧은 고지 + '약관' 링크, 긴 문장은 본문에 그대로
function LegalShort() {
  const legal = useLegalOpen();
  const terms = legalLinks()[0];
  return (
    <>
      <LegalText testID="legal-short" style={styles.legal} text={copy.legal.agree_parent_short} links={[{...terms, label: SHORT_TERMS_WORD, a11yLabel: terms.label}]} onOpen={legal.open} />
      {legal.busy ? (
        <GhdsText testID="legal-busy" role="elderBody" style={styles.legal} accessibilityLiveRegion="polite">
          {copy.app.loading}
        </GhdsText>
      ) : null}
      {legal.offline ? <Banner testID="legal-offline" kind="offline" text={copy.app_info.link_offline} /> : null}
    </>
  );
}
const CONNECT_SAFE_GUIDE = '가족이 보내 준 숫자 6자리를 눌러 주세요';

const SHORT_TERMS_WORD = '약관';
// D-46: 이 폭보다 좁으면 글자 배율과 상관없이 한 줄 번호(320 폭 100%에서 '123 / 456' 두 줄 → 카드가 첫 화면 끝에 걸쳐 뒷줄이 가려졌다). 360 은 100%·130% 한 줄(실측)
const CODE_ONE_LINE_BELOW_W = 360;

// 번호 칸 묶음 읽기(라이터 확정 11-2 #12)
// D-08: 맞지 않음이면 오류 문장을 앞에 붙인다. 이때 포커스가 이 묶음으로 오므로(talkback-spec P1) 오류는 여기서 읽힌다.
// 칸 아래 polite 줄에만 맡기면 TalkBack 15 에서 300ms 뒤 포커스 이동에 밀려 한 번도 읽히지 않았다(12-17 에뮬레이터).
// 줄 알림은 끄지 않는다(리뷰 12-17): 포커스가 이미 묶음에 있거나 옮겨지지 않으면 그 줄이 대신 읽는다. 옮겨지면 TalkBack 이 줄 알림을 밀어내 한 번만 읽힌다(에뮬레이터 확인)
function groupA11y(code: string, invalid: boolean): string {
  const g = copy.connect.code_group_a11y;
  const count = code.length === 0 ? g.empty : code.length >= 6 ? g.full : g.partial.split('{n}').join(String(code.length));
  return invalid ? `${copy.connect.invalid_inline}. ${count}` : count;
}

// 약관 한 줄(11-1 #1). 감사 M7: 두 낱말은 링크 모양(주소가 정해지면, ⑥a 방침 호스팅)
// legal 을 넘기면(번호 화면) 확인 중 줄·오프라인 Banner 는 호출부가 본문에 둔다(재확인 6 L27: 하단 고정을 키워 키패드 판정을 흔들지 않게)
function LegalLine({legal: given}: {legal?: ReturnType<typeof useLegalOpen>}) {
  const own = useLegalOpen(); // 앱 안 웹 화면(재확인 3 M5), 안 닿으면 Banner(재확인 4 M7, 앱 정보 행과 같은 모양)
  const legal = given ?? own;
  return (
    <>
      <LegalText testID="legal-line" style={styles.legal} text={copy.legal.agree_parent} links={legalLinks()} onOpen={legal.open} />
      {/* 재확인 6 L23: 연결 확인(최대 4초) 동안 진행 한 줄 */}
      {!given && legal.busy ? (
        <GhdsText testID="legal-busy" role="elderBody" style={styles.legal} accessibilityLiveRegion="polite">
          {copy.app.loading}
        </GhdsText>
      ) : null}
      {!given && legal.offline ? <Banner testID="legal-offline" kind="offline" text={copy.app_info.link_offline} /> : null}
    </>
  );
}

// P1 번호 쓰기 v4 + P1c 연결 확인(시안 P1_connect_v4·P1c_confirm, ease-and-joy A④⑤). 문구는 copy-v3 11절 우선.
// 6자리를 다 쓰면 300ms 뒤 저절로 확인("다음" 없음), 맞으면 누가 보낸 번호인지 보여 주고 [이 번호로 연결하기]를 눌러야 연결(자동 연결 금지).
// 맞지 않으면 숫자는 그대로 두고 칸 아래 한 줄. 상태 전이는 connectMachine·useConnectFlow.
export function ConnectScreen({navigation, route}: ConnectScreenProps) {
  const {api, resetRole} = useSession();
  // 코스 홈·설정에서 "번호 쓰기"로 왔으면 이전은 그 화면으로, 처음 화면에서 왔으면 역할 선택으로(QA B2)
  const fromCourse = route.params?.from === 'course';
  const back = fromCourse ? () => navigation.goBack() : resetRole;
  // 뒤로 바 목적지(W-09): 코스 홈에서 왔으면 코스 홈, 아니면 역할 고르기(첫 화면)
  const backTo = fromCourse ? copy.nav.to.CourseHome : copy.login.back;
  // 번호가 맞으면 스택을 [동의] 하나로 정리한다(코스 홈에서 왔어도 미리보기 코스 홈·번호 화면이 뒤에 남지 않게, 리뷰 ③).
  // 연결된 어르신에게 동의 → 코스 홈은 뿌리 화면: 뒤로는 앱을 나간다. 번호 화면을 뒤에 남기면 뒤로 두 번에 resetRole 이
  // 기기 도장을 지웠다(네이버 패널 r1/4 재현, 리드 결정 11-20)
  const toConsent = (justConnected = false) =>
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{name: 'Consent', ...(justConnected ? {params: {justConnected: true}} : {})}],
      }),
    );
  // 밖에서 들어온 번호: 처음엔 경로 값, 화면이 떠 있는 동안 새 링크가 오면 그 번호(AP-09, 리뷰 H1).
  // initialParams 는 경로를 처음 만들 때만 쓰이므로 링크 저장소 변경을 직접 수신한다. 지금 값(초기 1회)·지움(visible false)은 무시
  const [prefill, setPrefill] = useState<Prefill | undefined>(route.params?.prefill);
  useEffect(() => {
    let first = true;
    const off = subscribeInvite(b => {
      if (!first && b.visible && b.code && b.source) {
        const next: Prefill = {
          code: b.code,
          source: b.source,
          ...(b.greetingKey ? {greetingKey: b.greetingKey} : {}),
          ...(b.titleKey ? {titleKey: b.titleKey} : {}),
        };
        setPrefill(prev =>
          prev &&
          prev.code === next.code &&
          prev.source === next.source &&
          prev.greetingKey === next.greetingKey &&
          prev.titleKey === next.titleKey
            ? prev
            : next,
        );
      }
    });
    first = false;
    return off;
  }, []);
  const flow = useConnectFlow(api, prefill);
  const {state, edit, redeem, retry} = flow;
  // 미리 채운 번호는 한 번 쓰면 기기에서 지운다(연결됨·쓸 수 없는 번호·다른 번호 쓰기). 띠도 함께 사라진다.
  // 실패는 그 번호의 결과일 때만(연결 중 새 링크가 와 있으면 그 새 번호는 지우지 않고 실패 뒤에 적용, 리뷰 M1)
  const prefillDone =
    !!prefill &&
    (state.kind === 'ok' ||
      (state.kind === 'failed' && state.code === prefill.code && (state.reason === 'expired' || state.reason === 'used' || state.reason === 'not_parent_device' || state.reason === 'already_linked')) ||
      (state.kind === 'idle' && state.inline === 'invalid' && state.code === prefill.code));
  useEffect(() => {
    if (prefillDone) {
      consumeInvite().catch(() => {});
    }
  }, [prefillDone]);
  const resetPaste = () => {
    setPasteRaw('');
    setPasteFormatted(null);
    setPasteError(null);
  };
  const other = () => {
    if (prefill && state.kind !== 'redeeming') {
      consumeInvite().catch(() => {});
    }
    resetPaste();
    setRequestHelpVisible(false);
    flow.other();
  };

  // 공간 단계(디자인 9절 H3, b2cc65d): 0 그대로 → 1 제목 28→22 → 2 약관 줄 본문 끝 → 3 링크 줄도 키패드 아래(하단 고정 없음)
  //   → 4 키 64 + 보통 배치·묶음 간격 12. 판정은 순수 함수 pickStage(창·글자 배율·inset·문구, 표 __tests__/p1Stage.test.ts).
  //   실측 기대(에뮬레이터 p1-fit 11-19, dev-app-notes 표): 411×914 0단계, 360×740 3단계, 360×640·320×640 4단계, 글자 2.0 은 4단계.
  //   9절 적용 범위(리드 결정 11-19): '칸 + 키 1~9 첫 화면'은 글자 150%까지, 200%는 '모든 키를 스크롤로 누를 수 있음'.
  // 안전망(리드 결정 11-19): 본문은 단계와 상관없이 늘 스크롤할 수 있다. 0·1단계도 내용이 창보다 크면 저절로 스크롤되고, 맞으면 스크롤이 없다.
  //   키패드는 띄워 두지 않고(overflow hidden 없음) 보통 배치라 어림이 틀려도 키가 잘리지 않는다(최악이어도 '0' 줄을 스크롤로 누른다).
  // 사후 검증(재확인 4 H5): 그린 뒤 첫 화면 묶음이 예정 높이보다 크면(넘침) ① 잰 넘침만큼 키 높이를 줄이고(64 이상이면 그 단계 유지)
  //   ② 64로도 안 되면 한 단계 올리고 ③ 그래도 넘치면 4단계. 올리기만 하고 최대 2회라 진동이 없다. 이벤트가 안 와도 지금 단계 그대로(안전망이 받친다).
  const {height: winH, width: winW, fontScale} = useWindowDimensions();
  const isLargeFont = roundScale(fontScale) >= 1.5;
  const insets = useSafeAreaInsets();
  const input = {
    windowH: winH,
    windowW: winW,
    fontScale,
    insets: {top: insets.top, bottom: insets.bottom},
    text: {
      title: copy.connect.title,
      safe: CONNECT_SAFE_GUIDE,
      below: copy.connect.auto_hint,
      legal: copy.legal.agree_parent,
      links: [copy.connect.no_code_link, copy.connect.view_course] as [string, string],
    },
  };
  const picked = pickStage(input);
  const inputKey = `${winH}|${winW}|${fontScale}|${insets.top}|${insets.bottom}`;
  // 사후 검증 결과(판정 입력이 바뀌면 무효): bumps 0~2, key = 그 단계에서 줄인 키 높이
  const [adj, setAdj] = useState<{for: string; bumps: number; key?: {level: number; k: number}} | null>(null);
  const a = adj?.for === inputKey ? adj : null;
  const bumps = a?.bumps ?? 0;
  const level = (bumps === 0 ? picked.level : bumps === 1 ? Math.min(4, picked.level + 1) : 4) as Stage['level'];
  const baseKey = level === picked.level ? picked.keyH : keyFor(level, input);
  const keyH = level >= 4 ? KEY_MIN : a?.key && a.key.level === level ? a.key.k : baseKey;
  const [help, setHelp] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteRaw, setPasteRaw] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [pasteFormatted, setPasteFormatted] = useState<string | null>(null);
  const [requestHelpVisible, setRequestHelpVisible] = useState(false);
  const [pairedFamilyCode, setPairedFamilyCode] = useState<string | null>(null);
  const [joinGuardResult, setJoinGuardResult] = useState<
    Extract<InviteJoinValidationResult, {ok: false}> | null
  >(null);
  const [reissuedNotice, setReissuedNotice] = useState<string | null>(null);
  const legal = useLegalOpen(); // 약관 줄 링크(앱 안 웹 화면), 오프라인 Banner 는 본문에(L27)

  useEffect(() => {
    let alive = true;
    prefs()
      .parentPairedFamilyId()
      .then(v => {
        if (alive) {
          setPairedFamilyCode(v);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const goPreview = () =>
    fromCourse && navigation.canGoBack()
      ? navigation.goBack()
      : navigation.dispatch(CommonActions.reset({index: 0, routes: [{name: 'LivingFrame'}]}));

  const runJoinGuard = (raw: string): boolean => {
    const adapter = getSharedFamilySyncAdapter();
    const snap = adapter.getSnapshot();
    const profile = snap.familyProfile;
    const isPairedLive =
      Boolean(pairedFamilyCode) &&
      (snap.familyMode === 'family_live' || profile?.inviteCode === pairedFamilyCode);
    const alreadyJoinedCodes = isPairedLive && pairedFamilyCode ? [pairedFamilyCode] : [];
    const checked = validateInviteCodeForJoin({
      rawInput: raw,
      expectedCode: profile?.inviteCode,
      alreadyJoinedCodes,
      expiresAtMs: profile?.inviteExpiresAtMs,
    });
    if (!checked.ok) {
      setJoinGuardResult(checked);
      setReissuedNotice(null);
      return false;
    }
    setJoinGuardResult(null);
    return true;
  };

  const handleJoinGuardAction = (actionType: InviteJoinActionType) => {
    if (actionType === 'reissue_code') {
      const adapter = getSharedFamilySyncAdapter();
      const nextCode = adapter.reissueInviteCode?.();
      setReissuedNotice(
        nextCode
          ? `새 6자리 초대 번호(${formatSeniorInviteCode(nextCode)})를 바로 발급했어요`
          : '자녀에게 새 6자리 번호를 보내 달라고 요청해 주세요',
      );
      return;
    }
    if (actionType === 'open_living_frame') {
      setJoinGuardResult(null);
      resetPaste();
      navigation.dispatch(CommonActions.reset({index: 0, routes: [{name: 'LivingFrame'}]}));
      return;
    }
    if (actionType === 'return_preview') {
      setJoinGuardResult(null);
      resetPaste();
      goPreview();
      return;
    }
    setJoinGuardResult(null);
    setReissuedNotice(null);
    resetPaste();
    edit('');
  };

  const onPasteText = (raw: string) => {
    setPasteRaw(raw);
    setReissuedNotice(null);
    if (!raw.trim()) {
      setPasteError(null);
      setPasteFormatted(null);
      setJoinGuardResult(null);
      return;
    }
    const parsed = parseSeniorInviteInput(raw);
    if (parsed.ok) {
      const guardOk = runJoinGuard(raw);
      if (!guardOk) {
        setPasteFormatted(null);
        setPasteError(null);
        return;
      }
      setPasteError(null);
      setPasteFormatted(parsed.formatted);
      edit(parsed.code);
      return;
    }
    const guide = formatInviteErrorGuide(parsed.error);
    setPasteFormatted(null);
    setPasteError(`${guide.title}. ${guide.body}`);
    runJoinGuard(raw);
  };
  const legalInBody = level >= 2;
  const noDock = level >= 3;
  const overflow = level >= 4;
  const scroll = level >= 2;
  const scrollRef = useRef<ScreenScroll>(null);
  // 첫 화면 창(접힘·사후 검증 기준)은 늘 본문 영역(스크롤 창 + 띠 자리)에서 잰다 — D-42(12-16).
  //   옛 흐림(28)은 글자 위에 겹쳤지만 ds 띠(R-19)는 스크롤 창 밖에 자리를 차지해, 띠가 나오고 사라질 때마다 스크롤 창이 줄고 늘어난다.
  //   스크롤 창으로 재면 그때마다 기준이 흔들린다(DsScreen 의 onBodyArea 와 같은 이유, PR #83 재확인 H1).
  //   · 2~4단계: 본문 영역 − 띠 24 − 띠 아래 여백(하단 고정이 없으면 inset). 띠는 첫 화면 아래에 늘 보이는 자리라 미리 뺀다
  //   · 0·1단계: 본문 영역 그대로. 맞으면 띠가 없고, 넘쳐서 띠가 나와도 그건 넘쳤다는 표시일 뿐 기준 창은 띠 없는 크기다(리뷰: 띠만큼 더 넘친 것으로 재 키를 줄이지 않게)
  // 첫 화면 묶음의 예정 높이: 0·1단계 = 창 − 위 여백 − 아래 여백, 2·3단계 = 창 − 위 여백(띠는 창 밖이라 묶음이 창 아래 끝까지 채운다).
  // 잰 창이 있으면 그것, 없으면 같은 식의 어림(그리기용. 판정은 pickStage)
  const dockConfig = noDock ? 2 : legalInBody ? 1 : 0;
  const bandInset = useMoreBandInset(!noDock); // Screen 이 띠 아래에 붙이는 여백과 같은 값(하단 고정이 있으면 0)
  const [bodyArea, setBodyArea] = useState<{h: number; dock: number; for: string} | null>(null);
  const bodyH = bodyArea && bodyArea.dock === dockConfig && bodyArea.for === inputKey ? bodyArea.h : 0; // 다른 구성·다른 판정 입력에서 잰 값은 쓰지 않는다
  const viewH = bodyH > 0 ? (scroll ? Math.max(0, bodyH - bandInset) : bodyH) : 0;
  const firstH = viewH > 0 ? Math.max(0, viewH - FIRST_PAD) : firstBlockGuess(level, input);
  const fillExpected = viewH > 0 ? viewH - FIRST_PAD - BODY_BOTTOM : 0;
  // 대기열 53(R-15): 2·3단계 묶음 아래 요소(약관 줄·링크)는 첫 화면 밖에서 시작한다 — 묶음이 창 아래 끝까지 채우고 그 뒤 본문 간격이라 저절로 유지된다
  const onBodyArea = (h: number) => setBodyArea(v => (v && v.h === h && v.dock === dockConfig && v.for === inputKey ? v : {h, dock: dockConfig, for: inputKey}));

  // 재확인 5 M9: 넘침은 묶음 컨테이너 높이(minHeight·flexGrow 로 늘어난 값)가 아니라 **내용 높이**로 잰다.
  //   내용 아래 끝 = 키패드 영역의 위치 y(제목·안전 안내 줄 높이로만 정해짐) + 키패드 실제 높이(키 높이로만 정해짐).
  //   둘 다 창 높이·어림 minHeight·하단 고정(오프라인 Banner 등)과 무관하므로, 창이 바뀌어도 옛 컨테이너 높이로 잘못 판정하지 않는다.
  // 재확인 6 L26: 영역 y 는 제목 크기(0단계 28 / 1단계 이상 22)·묶음 간격(4단계 12)에만 달려 있다 → 단계 대신 그 '모양'을 기록한다
  const areaShape = level === 0 ? 0 : level >= 4 ? 2 : 1;
  const [areaAt, setAreaAt] = useState<{y: number; shape: number; for: string} | null>(null);
  const [pad, setPad] = useState<{h: number; keyH: number; for: string} | null>(null);
  useEffect(() => {
    if (overflow || viewH === 0 || !areaAt || !pad) {
      return;
    }
    if (areaAt.for !== inputKey || areaAt.shape !== areaShape || pad.for !== inputKey || pad.keyH !== keyH) {
      return; // 지금 판정 입력·단계·키 높이로 그린 내용일 때만
    }
    const expected = scroll ? firstH : fillExpected; // 첫 화면 묶음이 차지할 수 있는 높이(이 구성의 창 기준)
    const over = areaAt.y + pad.h - expected;
    if (over <= 1) {
      return;
    }
    const k = Math.floor(keyH - over / 4); // 넘친 만큼 키 4줄에서 덜어 낸다(키패드 나머지 높이는 실제 그대로)
    if (k >= KEY_MIN && k < keyH) {
      setAdj({for: inputKey, bumps, key: {level, k}});
    } else {
      setAdj({for: inputKey, bumps: Math.min(2, bumps + 1)});
    }
  }, [areaAt, pad, level, areaShape, keyH, viewH, overflow, scroll, firstH, fillExpected, inputKey, bumps]);
  // 디자인 결정(11-19, 키패드 남는 높이): 키는 늘리지 않는다(64~68, 모든 줄 같은 높이). 키패드 영역에 남는 높이는
  //   ① 칸(과 칸 아래 줄)과 키 사이 여백에 최대 24 → ② 그래도 남으면 키패드 묶음 위·아래로 반씩(영역 가운데 정렬).
  //   키패드 내용 높이(pad)는 여백을 뺀 값으로 기록해 여백이 넘침 판정·여백 계산을 흔들지 않는다.
  const [areaH, setAreaH] = useState<{h: number; for: string} | null>(null);
  const spare = !overflow && areaH?.for === inputKey && pad && pad.for === inputKey && pad.keyH === keyH ? areaH.h - pad.h : 0;
  const keysGap = Math.floor(Math.min(KEYS_GAP_MAX, Math.max(0, spare))); // 재확인 8 L31: 반올림하면 0.5 넘쳐 스크롤이 생길 수 있다
  const onArea = (e: LayoutChangeEvent) => {
    const y = e.nativeEvent.layout.y;
    const h = e.nativeEvent.layout.height;
    setAreaAt(cur => (cur && cur.y === y && cur.shape === areaShape && cur.for === inputKey ? cur : {y, shape: areaShape, for: inputKey}));
    setAreaH(cur => (cur && cur.h === h && cur.for === inputKey ? cur : {h, for: inputKey}));
  };
  const onPad = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height - keysGap;
    setPad(v => (v && v.h === h && v.keyH === keyH && v.for === inputKey ? v : {h, keyH, for: inputKey}));
  };

  // 4단계 접힘 경계(리드 결정 L25·디자인 #54, RULES-V4 R-15 '모든 배율에서 접힘 경계는 줄·요소 경계'):
  //   첫 화면 끝(스크롤 창 아래 끝)이 키 줄을 반쯤 가르면, 그 줄 앞에 여백을 넣어 줄 전체를 접힘 밖으로 민다. 키 높이 64 는 그대로.
  //   '더 있음' 띠와 시스템 버튼(3버튼 내비)은 첫 화면 창 밖(아래)이라 창 안의 줄은 가려지지 않는다(D-42). 줄 위치는 여백을 뺀 값으로 기록해 여백이 판정을 흔들지 않는다.
  const [rows, setRows] = useState<{for: string; key: number; y: Record<number, {y: number; h: number}>} | null>(null);
  const [fold, setFold] = useState<{for: string; before: number; h: number} | null>(null);
  const foldGap = overflow && fold?.for === inputKey ? {before: fold.before, h: fold.h} : undefined;
  const onRowLayout = (row: number, y: number, h: number) => {
    const base = y - (foldGap && row >= foldGap.before ? foldGap.h : 0);
    setRows(cur => {
      const same = cur && cur.for === inputKey && cur.key === keyH;
      const prev = same ? cur.y[row] : undefined;
      if (prev && prev.y === base && prev.h === h) {
        return cur;
      }
      return {for: inputKey, key: keyH, y: {...(same ? cur.y : {}), [row]: {y: base, h}}};
    });
  };
  useEffect(() => {
    if (!overflow || viewH === 0 || !areaAt || areaAt.for !== inputKey || areaAt.shape !== areaShape || !rows || rows.for !== inputKey || rows.key !== keyH) {
      return;
    }
    const top = FIRST_PAD + areaAt.y; // 키패드 위 끝(본문 안 y)
    // 첫 화면 끝 = 첫 화면 창 아래 끝 = 띠 위 끝. 3버튼 내비(inset 48)의 불투명 버튼(재확인 7 M10)은 띠 아래 여백 자리라 창 안을 덮지 않는다
    const foldAt = viewH;
    let next: {before: number; h: number} | null = null;
    for (const r of [1, 2, 3, 4]) {
      const at = rows.y[r];
      if (!at) {
        return; // 네 줄을 다 잰 뒤에
      }
      const rowTop = top + at.y;
      if (rowTop + at.h > foldAt) {
        next = rowTop >= foldAt ? null : {before: r, h: Math.ceil(foldAt - rowTop)}; // 반쯤 걸린 줄 → 접힘 밖으로
        break;
      }
    }
    const cur = fold?.for === inputKey ? fold : null;
    if ((next?.before ?? 0) !== (cur?.before ?? 0) || Math.abs((next?.h ?? 0) - (cur?.h ?? 0)) > 1) {
      setFold(next ? {for: inputKey, ...next} : null);
    }
  }, [overflow, viewH, areaAt, areaShape, rows, keyH, inputKey, fold]);

  const ok = state.kind === 'ok';
  const groupRef = useRef<React.ComponentRef<typeof View>>(null);
  const isInvalid = state.kind === 'idle' && state.inline === 'invalid';
  useEffect(() => (isInvalid ? focusLater(() => groupRef.current) : undefined), [isInvalid]);
  useEffect(() => {
    if (ok) {
      prefs().setParentPairedFamilyId(state.code || 'paired-parent').catch(() => {});
      toConsent(true);
    }
    // 연결되면 한 번만 넘어간다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok]);

  if (state.kind === 'confirm' || state.kind === 'redeeming') {
    const prefillMatches = !!prefill && prefill.code === state.code;
    // key: 같은 화면 안 분기라도 새 Screen 으로 마운트해 제목에 포커스(talkback R2, 리뷰 M2)
    return (
      <ConfirmView
        key="confirm"
        state={state}
        typed={!prefillMatches}
        greetingKey={prefillMatches ? prefill.greetingKey : undefined}
        titleKey={prefillMatches ? prefill.titleKey : undefined}
        onYes={redeem}
        onOther={other}
      />
    );
  }
  if (state.kind === 'failed') {
    const m = failMessage(state.reason);
    const guide = formatInviteErrorGuide(mapConnectFailToInviteError(state.reason));
    const onFailButton = () => {
      setRequestHelpVisible(false);
      resetPaste();
      if (state.reason === 'already_linked') {
        toConsent();
      } else if (state.reason === 'not_parent_device') {
        resetRole(); // "처음 화면에서 다시 골라 주세요"
      } else {
        retry(); // 인터넷·서버면 같은 단계 다시, 번호 문제면 비우고 번호 쓰기로
      }
    };
    const runRecoveryAction = (actionType: InviteRecoveryActionType) => {
      switch (actionType) {
        case 'retry_input':
        case 'retry_connection':
          setRequestHelpVisible(false);
          resetPaste();
          retry();
          break;
        case 'request_new_code':
          setRequestHelpVisible(true);
          break;
        case 'open_living_frame':
          setRequestHelpVisible(false);
          resetPaste();
          navigation.dispatch(CommonActions.reset({index: 0, routes: [{name: 'LivingFrame'}]}));
          break;
        case 'return_preview':
          setRequestHelpVisible(false);
          resetPaste();
          goPreview();
          break;
      }
    };
    const recoveryTestId = (actionType: InviteRecoveryActionType): string => {
      switch (actionType) {
        case 'retry_input':
        case 'retry_connection':
          return 'connect-recovery-retry';
        case 'request_new_code':
          return 'connect-recovery-request-new';
        case 'open_living_frame':
          return 'connect-recovery-open-frame';
        case 'return_preview':
          return 'connect-recovery-preview';
      }
    };
    const renderRecoveryButton = (action: InviteRecoveryAction, isPrimary: boolean) => (
      <HybridCapsule
        key={`${action.type}-${isPrimary ? 'p' : 's'}`}
        testID={recoveryTestId(action.type)}
        variant={isPrimary ? 'espresso' : 'pressed'}
        label={action.label}
        onPress={() => runRecoveryAction(action.type)}
        style={isPrimary ? undefined : styles.recoverySecondaryCap}
      />
    );
    return (
      <Screen
        key="failed"
        backgroundColor={GHDS_COLORS.hanji.bgPrimary}
        top={
          <GhdsBackBar
            onBack={state.step === 'redeem' ? other : back}
            to={state.step === 'redeem' ? copy.nav.to.Connect : backTo}
          />
        }
        bottom={<BigButton variant="secondary" label={m.button} onPress={onFailButton} />}>
        <View testID="connect-failed" accessibilityLiveRegion="polite" style={styles.failed}>
          <GhdsText role="elderTitleCompact" accessibilityRole="header" style={styles.title}>
            {m.title}
          </GhdsText>
        </View>
        <HybridToneSurface
          testID="connect-recovery-guide"
          tone="pressed"
          padding={GHDS_SPACING.s45}
          gap={GHDS_SPACING.touchGapMin}>
          <HybridText testID="connect-recovery-title" variant="sectionHeading">
            {guide.title}
          </HybridText>
          <HybridText testID="connect-recovery-body" variant="b2Body">
            {guide.body}
          </HybridText>
          <View style={styles.recoveryActions}>
            {renderRecoveryButton(guide.primaryAction, true)}
            {renderRecoveryButton(guide.secondaryAction, false)}
          </View>
          {requestHelpVisible ? (
            <HybridText testID="connect-recovery-request-help" variant="b2Body" accessibilityLiveRegion="polite">
              자녀에게 전화나 문자로 가화만사성 새 번호를 보내 달라고 말씀해 주세요
            </HybridText>
          ) : null}
        </HybridToneSurface>
      </Screen>
    );
  }

  const checking = state.kind === 'peeking' || ok;
  const invalid = state.kind === 'idle' && state.inline === 'invalid';
  // 칸 바로 아래 한 줄: 기본 안내 / 확인 중 / 맞지 않음(숫자는 그대로).
  // 항상 마운트된 live region 하나에 글만 바꾼다(새로 붙은 노드는 기기에 따라 안 읽힘, 리뷰 M2·R11)
  const below = (
    <View testID="connect-below" accessibilityLiveRegion="polite" style={styles.belowRow}>
      {invalid ? (
        <Icon name="icon-warning" size={24} color={GHDS_COLORS.hanji.statusError} />
      ) : checking ? (
        <CheckingAmberDot testID="connect-checking-amber-dot" />
      ) : null}
      <GhdsText
        testID={checking ? 'connect-checking' : invalid ? 'connect-invalid' : 'connect-hint'}
        role="elderBody"
        emphasis={checking || invalid ? 'bold' : undefined}
        tone={checking ? 'primary' : invalid ? 'error' : 'secondary'}
        style={[styles.flex, checking ? styles.title : invalid ? styles.invalid : styles.sub]}>
        {checking ? copy.connect.checking : invalid ? copy.connect.invalid_inline : copy.connect.auto_hint}
      </GhdsText>
    </View>
  );
  // 링크 두 개: 가운데 정렬, 간격 24, 64 터치(G3-S1: 밑줄 과장 제거)
  const links = (
    <View testID="connect-links" style={styles.links}>
      <TextLink
        label={copy.connect.no_code_link}
        touch={GHDS_SPACING.touchElderRecord}
        noUnderline
        onPress={() => setHelp(h => !h)}
      />
      <View accessible={false} importantForAccessibility="no-hide-descendants">
        <GhdsText testID="connect-links-sep" role="elderBody" tone="secondary">
          ·
        </GhdsText>
      </View>
      {/* 미연결 '코스 보기'도 거실 액자로 자연스럽게 복귀 */}
      <TextLink
        label={copy.connect.view_course}
        touch={GHDS_SPACING.touchElderRecord}
        noUnderline
        onPress={goPreview}
      />
    </View>
  );

  return (
    <Screen
      key="entry"
      backgroundColor={GHDS_COLORS.hanji.bgPrimary}
      fill={!scroll}
      scrollEnabled
      fillScrollable // 안전망: 0·1단계(fill)도 내용이 창보다 크면 스크롤(맞으면 스크롤이 생기지 않는다)
      dense={overflow}
      onBodyArea={onBodyArea}
      scrollRef={scrollRef}
      top={<GhdsBackBar onBack={back} to={backTo} />}
      bottom={
        noDock ? undefined : (
          <>
            {links}
            {legalInBody ? null : <LegalLine legal={legal} />}
          </>
        )
      }>
      {/* 첫 화면 묶음: 0·1단계는 본문(fill)을 채우고, 2·3단계는 잰 창 높이로 고정(그 아래 약관·링크는 스크롤 밖), 4단계는 보통 배치 */}
      <View
        testID="connect-first"
        style={[styles.first, overflow ? styles.firstDense : null, scroll && !overflow ? {minHeight: firstH} : null, !scroll ? styles.fillFirst : null]}>
        <GhdsText
          role={level >= 1 ? 'elderTitle' : 'elderTitleCompact'}
          accessibilityRole="header"
          textBreakStrategy="balanced"
          style={styles.title}>
          {TITLE}
        </GhdsText>
        {/* 간결한 숫자 입력 안내 (방어 문구 0%) */}
        <GhdsText testID="connect-safe" role="elderBody">
          {CONNECT_SAFE_GUIDE}
        </GhdsText>
        {/* 키패드는 보통 배치(띄우지 않음, 잘라 내지 않음): 남는 높이를 차지하되 키패드보다 작아지지 않는다 → 넘치면 본문이 스크롤된다(안전망) */}
        <View testID="keypad-area" style={overflow ? null : styles.area} onLayout={onArea}>
          {/* 키패드 내용 높이(늘어나지 않는 감싸개)에 붙여넣기 슬롯까지 합산해 넘침·MoreFade를 0px로 차단 */}
          <View testID="keypad-content" onLayout={onPad}>
            <CodeEntry
              value={state.code}
              onChange={next => {
                resetPaste();
                setJoinGuardResult(null);
                setReissuedNotice(null);
                if (next.length === 6 && !runJoinGuard(next)) {
                  return;
                }
                edit(next);
              }}
              keyHeight={keyH}
              groupLabel={groupA11y(state.code, invalid)}
              belowCells={below}
              groupRef={groupRef}
              foldGap={foldGap}
              onRowLayout={onRowLayout}
              keysGap={keysGap}
            />
            <View testID="connect-paste-section" style={styles.pasteSection}>
              <HybridCapsule
                testID="connect-paste-toggle"
                variant="elderTopPill"
                label="받은 문자·카톡 번호 붙여넣기"
                accessibilityLabel="받은 문자나 카톡 번호 붙여넣기"
                onPress={() => setPasteOpen(o => !o)}
                style={isLargeFont ? styles.pasteToggleLargeFont : undefined}
              />
              {pasteOpen ? (
                <HybridToneSurface tone="pressed" padding={GHDS_SPACING.s4} gap={GHDS_SPACING.touchGapMin}>
                  <HybridTextInput
                    testID="connect-paste-input"
                    value={pasteRaw}
                    onChangeText={onPasteText}
                    hintText="카톡이나 문자 문구를 그대로 붙여 넣으세요"
                    accessibilityLabel="받은 초대 번호 붙여넣기 칸"
                  />
                  {pasteFormatted || state.code.length > 0 ? (
                    <HybridText testID="connect-paste-formatted" variant="sectionHeading">
                      {`확인된 번호 · ${pasteFormatted ?? formatSeniorInviteCode(state.code)}`}
                    </HybridText>
                  ) : null}
                  {pasteError ? (
                    <HybridText
                      testID="connect-paste-error"
                      variant="b2Body"
                      colorOverride={GHDS_COLORS.hanji.textAccent}
                      accessibilityLiveRegion="polite">
                      {pasteError}
                    </HybridText>
                  ) : null}
                  {joinGuardResult ? (
                    <View testID="connect-v43-guard-card" style={styles.recoveryActions}>
                      <HybridText variant="sectionHeading">{joinGuardResult.title}</HybridText>
                      <HybridText variant="b2Body">{joinGuardResult.body}</HybridText>
                      <HybridCapsule
                        testID={
                          joinGuardResult.primaryAction.type === 'reissue_code'
                            ? 'connect-recovery-reissue-code'
                            : joinGuardResult.primaryAction.type === 'open_living_frame'
                              ? 'connect-recovery-open-frame'
                              : 'connect-recovery-retry'
                        }
                        variant="espresso"
                        label={joinGuardResult.primaryAction.label}
                        onPress={() => handleJoinGuardAction(joinGuardResult.primaryAction.type)}
                      />
                      <HybridCapsule
                        testID="connect-v43-guard-secondary"
                        variant="pressed"
                        label={joinGuardResult.secondaryAction.label}
                        onPress={() => handleJoinGuardAction(joinGuardResult.secondaryAction.type)}
                      />
                      {reissuedNotice ? (
                        <HybridText
                          testID="connect-reissued-code-notice"
                          variant="b2Body"
                          colorOverride={GHDS_COLORS.hanji.textAccent}
                          accessibilityLiveRegion="polite">
                          {reissuedNotice}
                        </HybridText>
                      ) : null}
                    </View>
                  ) : null}
                </HybridToneSurface>
              ) : null}
            </View>
          </View>
        </View>
      </View>
      {!pasteOpen && joinGuardResult ? (
        <HybridToneSurface
          testID="connect-v43-guard-card"
          tone="pressed"
          padding={GHDS_SPACING.s45}
          gap={GHDS_SPACING.touchGapMin}>
          <HybridText variant="sectionHeading">{joinGuardResult.title}</HybridText>
          <HybridText variant="b2Body">{joinGuardResult.body}</HybridText>
          <View style={styles.recoveryActions}>
            <HybridCapsule
              testID={
                joinGuardResult.primaryAction.type === 'reissue_code'
                  ? 'connect-recovery-reissue-code'
                  : joinGuardResult.primaryAction.type === 'open_living_frame'
                    ? 'connect-recovery-open-frame'
                    : 'connect-recovery-retry'
              }
              variant="espresso"
              label={joinGuardResult.primaryAction.label}
              onPress={() => handleJoinGuardAction(joinGuardResult.primaryAction.type)}
            />
            {reissuedNotice ? (
              <HybridText
                testID="connect-reissued-code-notice"
                variant="b2Body"
                colorOverride={GHDS_COLORS.hanji.textAccent}
                accessibilityLiveRegion="polite">
                {reissuedNotice}
              </HybridText>
            ) : null}
          </View>
        </HybridToneSurface>
      ) : null}
      {/* 스크롤 단계: 읽기·시선 순서 제목 → 안전 안내 줄 → 칸 → 키 → 링크 → 약관(talkback 기준표 P1) */}
      {noDock ? links : null}
      {/* 재리뷰 L2·재확인 4 M6: '번호가 없어요' 안내는 어느 단계에서도 묶음 밖(키패드 아래)에 두고, 열면 보이게 스크롤한다(키 공간을 줄이지 않음) */}
      {help ? (
        // showRange 의 y 는 본문 contentContainer 기준 — 이 줄은 본문 바로 아래 자식이어야 한다(재확인 2 L9)
        <GhdsText
          testID="connect-help"
          role="elderBody"
          accessibilityLiveRegion="polite"
          onLayout={e => scrollRef.current?.showRange(e.nativeEvent.layout.y, e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
          {copy.connect.no_code_help}
        </GhdsText>
      ) : null}
      {invalid ? (
        <HybridToneSurface
          testID="connect-inline-recovery"
          tone="pressed"
          padding={GHDS_SPACING.s45}
          gap={GHDS_SPACING.touchGapMin}>
          <HybridText variant="sectionHeading">
            {formatInviteErrorGuide('invalid_code').title}
          </HybridText>
          <HybridText variant="b2Body">
            {formatInviteErrorGuide('invalid_code').body}
          </HybridText>
          <View style={styles.recoveryActions}>
            <HybridCapsule
              testID="connect-inline-retry"
              variant="espresso"
              label="번호 다시 입력하기"
              onPress={other}
            />
          </View>
        </HybridToneSurface>
      ) : null}
      {legalInBody ? <LegalLine legal={legal} /> : null}
      {/* 재확인 6 L27·L23: 약관 링크 확인 중 줄·오프라인 Banner 는 늘 본문(하단 고정을 키우지 않아 키패드 판정을 흔들지 않음) */}
      {legal.busy ? (
        <GhdsText testID="legal-busy" role="elderBody" style={styles.legal} accessibilityLiveRegion="polite">
          {copy.app.loading}
        </GhdsText>
      ) : null}
      {legal.offline ? (
        <View onLayout={e => scrollRef.current?.showRange(e.nativeEvent.layout.y, e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
          <Banner testID="legal-offline" kind="offline" text={copy.app_info.link_offline} />
        </View>
      ) : null}
    </Screen>
  );
}

// P1c 연결 확인(시안 P1c_confirm + B2 프리필 편지 카드):
// 제목 · (프리필 인사말이 있으면 따뜻한 편지 카드 + 64dp 크게 듣기) · 카드({호칭} 폰으로 보낸 번호예요 + 큰 번호) · 안전 안내 줄 / 주 CTA · 약관 줄 · 다른 번호 쓰기
// typed: 손으로 쓴 번호(링크로 받은 번호가 아님) → 제목 '이 번호가 맞나요?', 단서 줄은 '{호칭} 폰으로 만든 번호예요'(copy 11-19, 감사 L6)
function ConfirmView({
  state,
  typed,
  greetingKey,
  titleKey,
  onYes,
  onOther,
}: {
  state: Extract<ConnectState, {kind: 'confirm' | 'redeeming'}>;
  typed: boolean;
  greetingKey?: InviteGreetingKey;
  titleKey?: InviteTitleKey;
  onYes: () => void;
  onOther: () => void;
}) {
  const c = copy.connect_confirm;
  const busy = state.kind === 'redeeming';
  // 글자 1.5배 이상(대기열 44 H1·M2): Dock 에는 주 버튼만 두고 약관 줄·'다른 번호 쓰기'는 본문 끝으로.
  //   Dock 이 40%(상한)를 채워 본문 창이 41%뿐이라 확인할 번호가 첫 화면에 없었고, 약관 줄이 잘리고 '다른 번호 쓰기'는 Dock 을 밀어야 보였다(#272 p1c-1)
  // P1c 만 150%부터: 320×640 150%에서도 번호 둘째 줄이 첫 화면 끝에 걸쳤다(에뮬레이터 실측, 대기열 44). 공용 문턱(1.6)보다 낮다
  const {fontScale, width, height} = useWindowDimensions();
  // D-48: 1.5배 아래라도 Dock 이 실제로 넘치면(320×640 130%: 약관 3줄 + 연결하기 2줄 + 다른 번호 쓰기 > 상한 40%) 큰 글자 배치로.
  //   한 번 바꾸면 같은 창 크기·배율 동안 유지한다 — 다른 번호 쓰기가 빠진 Dock 은 넘치지 않으므로, 되돌리면 다시 넘쳐 오간다
  const fitKey = `${width}x${height}@${fontScale}`;
  const [dockFull, setDockFull] = useState<string | null>(null);
  const big = fontScale >= P1C_BIG_SCALE || dockFull === fitKey;
  const shortLegal = isBigText(fontScale);
  const oneLine = shortLegal || width < CODE_ONE_LINE_BELOW_W; // 한 줄 번호(D-46: 좁은 폭도). 약관 짧은 고지는 글자 배율로만
  const compact = fontScale >= 1.5 || width <= 320;
  const resolvedTitleKey = titleKey ?? titleKeyFromLabel(state.title);
  const greetingText = !typed && greetingKey ? formatInviteGreeting(greetingKey, resolvedTitleKey) : null;
  const read = useReadAloudAction(greetingText ? ttsText.invite(greetingText) : '', undefined, copy.letter.listen);
  const primaryLabel = greetingText ? c.yes_letter : c.yes;
  // 약관 고지는 누르는 순간 보여야 한다(리드 결정 #274 QA-2 M1): 모든 배율에서 Dock 안 주 버튼 바로 위. 본문 스크롤 아래 금지
  const other = (
    <View style={styles.links}>
      <TextLink label={c.other} touch={GHDS_SPACING.touchElderRecord} disabled={busy} onPress={onOther} />
    </View>
  );
  const a11y = copy.code.show_a11y.split('{앞}').join(state.code.slice(0, 3).split('').join(' ')).split('{뒤}').join(state.code.slice(3).split('').join(' '));
  const title = (
    <GhdsText role="elderTitleLarge" accessibilityRole="header" style={styles.title}>
      {typed ? c.title_typed : c.title}
    </GhdsText>
  );
  const oneTapLinkBadge = !typed ? (
    <HybridToneSurface
      testID="confirm-one-tap-link-badge"
      tone="pressed"
      padding={GHDS_SPACING.s35}
      gap={GHDS_SPACING.s1}>
      <HybridText variant="cardMeta" colorOverride={GHDS_COLORS.hanji.textAccent}>
        초대 링크로 바로 열렸어요 · 가입 없이 한 번만 누르면 연결돼요
      </HybridText>
    </HybridToneSurface>
  ) : null;
  const firstVoiceGreetingCard = (
    <SeniorFirstVoiceGreetingBanner
      testID="confirm-first-voice-greeting"
      familySpeakerName={state.title}
      greetingScript={greetingText}
      autoPlayOnMount={!typed}
    />
  );
  const greetingCard = greetingText ? (
    <Card tone="outlined" testID="confirm-greeting-card">
      <View style={compact ? styles.greetingHeadCol : styles.greetingHeadRow}>
        {compact ? null : (
          <View style={styles.greetingBadge} testID="confirm-greeting-icon">
            <Icon name="icon-mail" size={24} color={GHDS_COLORS.hanji.accentPrimary} />
          </View>
        )}
        <Text role="sub" tone="muted" testID="confirm-greeting-title">
          {c.greeting_title}
        </Text>
      </View>
      <Text role="bodyLg" testID="confirm-greeting-body">
        {`“${greetingText}”`}
      </Text>
      {read.allowed ? (
        <View style={styles.greetingListenWrap} testID="confirm-greeting-listen-wrap">
          <Button
            kind="secondary"
            size="inline"
            icon="icon-speaker"
            label={read.label}
            loading={read.busy}
            onPress={read.onPress}
            testID="confirm-greeting-listen"
          />
          <ReadAloudNotice notice={read.notice} />
        </View>
      ) : null}
    </Card>
  ) : null;
  const from = state.title ? (
    <GhdsText testID="confirm-from" role="elderTitle" align="center" style={styles.center}>
      {withTitle(typed ? c.from_typed : c.from, state.title)}
    </GhdsText>
  ) : null;
  const code = (
    <View testID="confirm-code" accessible accessibilityLabel={a11y}>
      {/* 짧은 고지(1.6 이상)로 Dock 이 커진 만큼 본문 창이 줄어(280dp) 두 줄 번호 카드(190)가 걸쳤다(실측) → 번호를 한 줄로(확대 상한 1.2 = 62dp, 100%의 52보다 크다) */}
      <GhdsText
        role={oneLine ? 'elderCodeDisplayOneLine' : 'elderCodeDisplay'}
        align="center"
        style={styles.code}>
        {formatCode(state.code)}
      </GhdsText>
    </View>
  );
  const safe = <GhdsText role="elderBody">{CONNECT_SAFE_GUIDE}</GhdsText>;
  // 큰 글자 본문(대기열 44 H1): 제목 → 번호 카드(번호만) → (편지 카드) → 단서 줄 → 안전 안내 줄 → 약관 줄·다른 번호 쓰기.
  //   320×640 200%에서 단서 줄(3줄)이 카드 안 번호 위에 있으면 번호 둘째 줄이 첫 화면 끝에 걸렸다(에뮬레이터 실측). 번호를 카드 첫 자리로 두고
  //   단서 줄은 카드 바로 아래로. 첫 화면 끝에 걸친 요소는 R-15 로 통째로 민다(제목·카드는 밀지 않음)
  const items: {key: string; node: React.ReactNode}[] = [
    {key: 'title', node: title},
    ...(oneTapLinkBadge ? [{key: 'linkBadge', node: oneTapLinkBadge}] : []),
    {
      key: 'card',
      node: (
        <ElderCalmArrivalFrame testID="confirm-hanji-spread" transitionKey={state.code}>
          <View testID="confirm-card" style={[styles.card, oneLine ? styles.cardOneLine : null]}>
            {code}
          </View>
        </ElderCalmArrivalFrame>
      ),
    },
    ...(greetingCard ? [{key: 'greeting', node: greetingCard}] : []),
    {key: 'firstVoice', node: firstVoiceGreetingCard},
    ...(from ? [{key: 'from', node: from}] : []),
    {
      key: 'safe',
      node: (
        <View style={styles.safeStack}>
          {safe}
          <ElderCalmArrivalCue
            testID="connect-confirm-calm-arrival"
            stage={busy ? 'connecting' : 'confirming'}
            compact
          />
        </View>
      ),
    },
    {
      key: 'rest',
      node: (
        <View testID="confirm-rest-body" style={styles.restBody}>
          {/* 짧은 고지를 쓸 때 긴 약관 문장(두 문서 이름·링크)은 본문에 그대로 */}
          {shortLegal ? <LegalLine /> : null}
          {other}
        </View>
      ),
    },
  ];
  const fold = useFoldGap(items.length, GHDS_SPACING.bodyGap, 2);
  return (
    <Screen
      top={<GhdsBackBar onBack={busy ? noop : onOther} to={copy.nav.to.Connect} />}
      // 작은 글자 배치에서도 창 높이를 받아 둔다(쓰지는 않음): 넘침으로 큰 글자 배치가 된 뒤 Dock 이 상한 그대로면 본문 창이 다시 재지지 않는다(D-48 리뷰 I2)
      // D-05 후속(12-17): 큰 글자 배치는 옛 흐림 대신 ds '더 있음' 띠(D-42 의 P1 과 같이). 320×640·200% 첫 화면은 번호 카드 아래가 민 빈칸이라 흐림이 보이지 않았다.
      //   접힘 기준은 본문 영역 − 띠(Dock 이 있어 띠 아래 여백 0). 스크롤 창으로 재면 띠가 나오고 사라질 때 기준이 흔들린다.
      //   접힘은 큰 글자 배치에서만 쓰므로 늘 띠 자리를 뺀다(D-48 로 배치가 바뀌어도 본문 영역은 다시 재지지 않는다 — 리뷰 I2).
      //   작은 글자 배치는 예전 흐림: 접힘 규칙이 없어 띠(24)만큼 창이 줄면 320×640 100%에서 번호 카드 아래 끝이 띠에 걸렸다(에뮬레이터 실측)
      //   묶음이 본문 영역에 들어가면(내용 = 묶음 끝 + 아래 여백이 넘침 판정 안) 띠가 안 나오므로 밀지 않는다(리뷰 high I1)
      onBodyArea={h => fold.onViewport(Math.max(0, h), undefined, h - GHDS_SPACING.s6 + MORE_SLACK)}
      dockMoreBand={false}
      onDockOverflow={over => {
        // 연결 중(로딩 문구)에 잠깐 넘친 값으로는 바꾸지 않는다 — 고정되면 확인 화면으로 돌아와도 풀리지 않는다(D-48 리뷰 I3)
        if (over && !big && !busy) {
          setDockFull(fitKey);
        }
      }}
      bottom={
        <>
          <View testID="confirm-legal-dock">{shortLegal ? <LegalShort /> : <LegalLine />}</View>
          <BigButton label={primaryLabel} loading={busy} loadingLabel={c.busy} onPress={onYes} />
          {big ? null : other}
        </>
      }>
      {big ? (
        <View testID="confirm-block" onLayout={fold.onBlock} style={styles.bigBlock}>
          {items.map((it, i) => (
            <View key={it.key} testID={`confirm-item-${it.key}`} onLayout={fold.onItem(i)} style={fold.gapStyle(i)}>
              {it.node}
            </View>
          ))}
        </View>
      ) : (
        <>
          {title}
          {oneTapLinkBadge}
          {greetingCard}
          <ElderCalmArrivalFrame testID="confirm-hanji-spread" transitionKey={state.code}>
            <View testID="confirm-card" style={[styles.card, oneLine ? styles.cardOneLine : null]}>
              {from}
              {code}
            </View>
          </ElderCalmArrivalFrame>
          {firstVoiceGreetingCard}
          {safe}
          <ElderCalmArrivalCue
            testID="connect-confirm-calm-arrival"
            stage={busy ? 'connecting' : 'confirming'}
            compact
          />
        </>
      )}
    </Screen>
  );
}

// "써 주세요"가 갈라져 "주세요"만 다음 줄에 남지 않게 붙인다(QA P1#5)
const TITLE = copy.connect.title.replace('써 주세요', '써\u00A0주세요');
// 연결 중 이전(리뷰 M1): 화면을 바꾸지 않고 하드웨어 뒤로도 삼킨다
const noop = () => {};
// 본문 위 여백(GHDS_SPACING.bodyTopInset = 4). 첫 화면 묶음 = 창 높이 − 이 여백
const FIRST_PAD = GHDS_SPACING.bodyTopInset;
// 0·1단계(Screen fill) 본문 아래 여백 8(GHDS_SPACING.bodyBottomInset). 묶음 예정 높이 = 창 − 위 여백 − 이것
const BODY_BOTTOM = GHDS_SPACING.bodyBottomInset;
/** P1c 큰 글자 배치(번호 먼저·Dock 은 주 버튼만) 문턱 */
export const P1C_BIG_SCALE = 1.5;

const styles = StyleSheet.create({
  area: {flexGrow: 1, justifyContent: 'center'}, // 남는 높이를 차지하되 키패드보다 작아지지 않는다(줄어들지 않음). 칸·키 사이 여백 뒤 남는 높이는 위·아래 반씩
  first: {gap: GHDS_SPACING.s4},
  firstDense: {gap: GHDS_SPACING.touchGapMin},
  fillFirst: {flexGrow: 1}, // 0·1단계: 창을 채우되 내용보다 작아지지 않는다(넘치면 본문 스크롤)
  links: {flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: GHDS_SPACING.s6, rowGap: GHDS_SPACING.s2},
  title: {color: GHDS_COLORS.hanji.textPrimary},
  sub: {color: GHDS_COLORS.hanji.textSecondary},
  invalid: {color: GHDS_COLORS.hanji.textError},
  legal: {textAlign: 'center', color: GHDS_COLORS.hanji.textPrimary, marginBottom: GHDS_SPACING.s1},
  belowRow: {flexDirection: 'row', alignItems: 'center', gap: GHDS_SPACING.s2},
  flex: {flex: 1},
  failed: {gap: GHDS_SPACING.s2},
  restBody: {gap: GHDS_SPACING.s2},
  safeStack: {gap: GHDS_SPACING.touchGapMin},
  bigBlock: {gap: GHDS_SPACING.bodyGap},
  card: {
    backgroundColor: GHDS_COLORS.hanji.surfaceElevated,
    borderWidth: 3,
    borderColor: GHDS_COLORS.hanji.accentPrimary,
    borderRadius: GHDS_RADIUS.surface,
    padding: GHDS_SPACING.s5,
    gap: 10,
  },
  center: {textAlign: 'center', color: GHDS_COLORS.hanji.textPrimary, flexShrink: 1},
  code: {textAlign: 'center', color: GHDS_COLORS.hanji.textPrimary, flexShrink: 1},
  cardOneLine: {paddingHorizontal: GHDS_SPACING.s3}, // 한 줄 번호 칸 폭(320 폭에서 '123 456' 이 한 줄에 들게)
  greetingHeadRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 6},
  greetingHeadCol: {flexDirection: 'column', alignItems: 'flex-start', rowGap: 6},
  greetingBadge: {
    backgroundColor: GHDS_COLORS.hanji.bgSecondary,
    borderRadius: GHDS_RADIUS.row,
    padding: GHDS_SPACING.s2,
  },
  greetingListenWrap: {gap: GHDS_SPACING.s2, marginTop: GHDS_SPACING.s1},
  recoveryActions: {gap: GHDS_SPACING.touchGapMin},
  recoverySecondaryCap: {backgroundColor: GHDS_COLORS.hanji.bgPrimary},
  pasteSection: {gap: GHDS_SPACING.touchGapMin, marginTop: GHDS_SPACING.s2},
  pasteToggleLargeFont: {minHeight: GHDS_SPACING.touchElderPrimary, paddingVertical: GHDS_SPACING.s3},
});
