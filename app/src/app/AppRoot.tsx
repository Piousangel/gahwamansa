import React, {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {AppState, StatusBar, StyleSheet, useWindowDimensions, View} from 'react-native';
import {NavigationContainer} from '@react-navigation/native';
import {initialWindowMetrics, SafeAreaProvider} from 'react-native-safe-area-context';
import type {Api, StepName, TodayContent} from '../features/types';
import {SessionContext} from './session';
import {ParentStack} from './ParentStack';
import {ChildStack} from './ChildStack';
import {RoleSelect} from '../features/link/RoleSelect';
import {BigButton} from '../ui/BigButton';
import {Screen} from '../ui/Screen';
import {GHDS_COLORS} from '../design-system';
import {GhdsText} from '../ui/ghds/GhdsText';
import {appCopy, offlineMessage, Message} from '../copy/copy';
import {errorMessage} from '../lib/errorMessage';
import {useMotionMode} from '../features/link/useReduceMotion';
import {
  SplashHandOffContext,
  finishFlight,
  flightPending,
  kickBoot,
  useBootActive,
  useBootLoading,
  useNativeSplashHandOff,
  useSplashLanded,
  setSplashTarget,
  useSplashTarget,
} from './splash';
import {SplashOverlay} from './SplashOverlay';
import {clearDevSessions} from '../dev/devGate';
import {startInviteSources, subscribeInvite, type InviteBanner} from '../lib/linkSources';
import {emitRouteChange, navRef} from '../navigation/navRef';
import {PushHost} from './PushHost';
import {trackOnce} from '../features/track';
import {configureCoverQueue} from '../ui/ds/coverQueue';
import {prefs} from '../lib/prefs';
import {isFeatureOn} from '../lib/features';
import {ensureAppDay0Adapter} from '../lib/syncConfig';
import {flushFamilyMediaOutbox} from '../shared/familyMediaOutbox';
import {useSilentOtaUpdater} from '../features/ota/otaUpdater';

// 덮개 하루 하나(A8): 마지막으로 보인 날을 이 기기에 남긴다(ui 는 저장소를 모르므로 조립 계층에서 붙인다)
configureCoverQueue({load: () => prefs().coverDay(), save: day => prefs().setCoverDay(day)});

export type Role = 'parent' | 'child';
type Start = 'loading' | 'Connect' | 'LivingFrame' | 'offline';
type ChildStart = 'Gate' | 'Tabs';
const FRAME_SUB_ROUTES = new Set(['StandByFrame', 'VoiceReply', 'SundayInterview']);

// 역할에 따라 어르신 스택 / 자녀 스택 분기. role 을 주지 않으면 첫 화면에서 역할을 고른다(P0·C0).
// restore: 시작 시 서버에서 이 기기 상태(연결된 어르신 / 로그인한 자녀 / 없음)를 확인해 첫 화면을 정한다(real 모드).
export function AppRoot({
  api,
  role,
  restore = false,
  initialChildRoute,
}: {
  api: Api;
  role?: Role;
  restore?: boolean;
  initialChildRoute?: ChildStart;
}) {
  // v4.3 신규 콜드부트: 저장된 가족 방이 없으면 emptyDay0 빈 가족으로 초기화(둘러보기 체험은 명시 탭 시에만 진입).
  useState(() => {
    ensureAppDay0Adapter();
    return true;
  });
  // v5 Phase 1.5: 100% 무음 백그라운드 OTA 부팅 확정 및 서명 번들 스테이징(UI·팝업 0건)
  useSilentOtaUpdater();
  const [content, setContent] = useState<TodayContent | null | undefined>(undefined);
  const [who, setWho] = useState<Role | null | 'loading'>(role ?? (restore ? 'loading' : null));
  const [start, setStart] = useState<Start>(restore && role !== 'child' ? 'loading' : 'Connect');
  const [childStart, setChildStart] = useState<ChildStart>(
    initialChildRoute ?? (role === 'child' ? 'Tabs' : 'Gate'),
  );
  const [stackNonce, setStackNonce] = useState(0);
  const [restoredLinked, setRestoredLinked] = useState(false);
  const [startError, setStartError] = useState<Message | null>(null);
  const [tick, setTick] = useState(0);
  const contentRef = useRef(content);
  contentRef.current = content;
  // loadSeqRef: 진행 중 조회보다 늦게 발생한 상태 변경(clear·resetRole·applyStep 등)을 옛 응답이 덮어쓰지 않게 하는 세대 번호
  const loadSeqRef = useRef(0);
  // syncingRef: 포그라운드 'active' 연속 이벤트에 의한 중복 sync() 재진입 차단
  const syncingRef = useRef<Promise<unknown> | null>(null);
  // startingRef: 코스 홈 진입·일일 알림 탭이 동시에 부르는 startToday() 중복 호출 병합 및 포그라운드 sync 경쟁 방지.
  // loadSeqRef 로 무효화된(stale) 이전 프로미스는 재사용하거나 AppState active 동기화를 막지 않도록 seq 를 함께 기록한다.
  const startingRef = useRef<{seq: number; promise: Promise<TodayContent | null | undefined>} | null>(null);

  // 서버에서 오늘 상태를 다시 불러오는 유일한 경로. 실패는 syncError 하나로 알리고(오프라인/서버 오류 구분),
  // 화면은 이전 값을 유지한다. 성공하면 새 값을, 실패하면 undefined 를 돌려준다.
  const [syncError, setSyncError] = useState<Message | null>(null);
  // PushHost 가 일일 알림 탭 뒤 새로 마운트된 코스 홈의 startToday 완료(성공·실패 포함)를 구 content 와 구분하기 위한 완료 세대 번호
  const [contentLoadSeq, setContentLoadSeq] = useState(0);
  // first=true 는 코스 홈 진입(start_today, 0024: 날짜가 바뀐 첫 호출에만 콘텐츠 커서 전진). 나머지 다시 받기는 읽기 전용.
  const load = useCallback(async (first: boolean, opts?: {resetOnDayChange?: boolean}): Promise<TodayContent | null | undefined> => {
    const seq = ++loadSeqRef.current;
    try {
      const next = await (first ? api.startToday() : api.getTodayContent());
      if (seq !== loadSeqRef.current) {
        return undefined;
      }
      const prev = contentRef.current;
      // 미연결 열람은 단계·넘김을 서버에 기록하지 않으므로, 같은 날 다시 불러와도 화면에서 한 단계·넘긴 표시를 지우지 않는다.
      setContent(cur =>
        next && !next.linked && cur && !cur.linked && cur.day_index === next.day_index
          ? {
              ...next,
              completed_steps: cur.completed_steps,
              ...(cur.skipped_steps ? {skipped_steps: cur.skipped_steps} : {}),
            }
          : next,
      );
      setSyncError(null);
      setContentLoadSeq(n => n + 1);
      if (opts?.resetOnDayChange && prev && next && prev.day_index !== next.day_index && navRef.isReady()) {
        const routeName = navRef.getCurrentRoute()?.name;
        if (routeName && FRAME_SUB_ROUTES.has(routeName)) {
          navRef.reset({index: 0, routes: [{name: 'LivingFrame'}]});
        }
      }
      return next;
    } catch (e) {
      if (seq !== loadSeqRef.current) {
        return undefined;
      }
      setSyncError(errorMessage(e));
      setContentLoadSeq(n => n + 1);
      return undefined;
    }
  }, [api]);
  const sync = useCallback(() => load(false), [load]);
  const startToday = useCallback(() => {
    const active = startingRef.current;
    if (active && active.seq === loadSeqRef.current) {
      return active.promise;
    }
    const pending = load(true);
    const entry = {seq: loadSeqRef.current, promise: pending};
    startingRef.current = entry;
    pending.finally(() => {
      if (startingRef.current === entry) {
        startingRef.current = null;
      }
    });
    return pending;
  }, [load]);
  useEffect(() => {
    if (!restore || role === 'child') {
      return;
    }
    let alive = true;
    api
      .whoAmI()
      .then(async w => {
        if (!alive) {
          return;
        }
        // Day 0 어르신 6자리/QR 페어링 영구 고정: 서버 세션이 없어도 로컬 페어링이 완료된 어르신 기기는
        // 재실행 시 역할 선택 화면을 영구 생략하고 거실 액자(LivingFrame)로 직행한다.
        if (w === 'none' && !role) {
          const pairedId = await prefs().parentPairedFamilyId();
          if (!alive) {
            return;
          }
          if (pairedId) {
            setStartError(null);
            setRestoredLinked(true);
            setWho('parent');
            setStart('LivingFrame');
            return;
          }
        }
        // 역할이 지정돼 있으면(어르신 전용 실행) 그 역할을 유지하고 첫 화면만 정한다
        setStartError(null);
        setRestoredLinked(w === 'parent');
        setWho(role ?? (w === 'none' ? null : w));
        setStart(w === 'parent' ? 'LivingFrame' : 'Connect');
      })
      .catch(e => {
        if (alive) {
          setStartError(errorMessage(e));
          setStart('offline');
        }
      });
    return () => {
      alive = false;
    };
  }, [api, restore, role, tick]);

  // 포그라운드 복귀: 코스 상태(날짜가 바뀌었을 수도 있음)를 서버 기준으로 다시 맞춘다.
  // role prop 은 개발자 메뉴·테스트에서만 주어지고 실제 실행(production/staging)은 who 상태가 결정한다.
  useEffect(() => {
    if (who !== 'parent') {
      return;
    }
    const sub = AppState.addEventListener('change', s => {
      const hasActiveStart = !!startingRef.current && startingRef.current.seq === loadSeqRef.current;
      if (s === 'active' && contentRef.current !== undefined && !syncingRef.current && !hasActiveStart) {
        const pending = load(false, {resetOnDayChange: true});
        syncingRef.current = pending;
        pending.finally(() => {
          if (syncingRef.current === pending) {
            syncingRef.current = null;
          }
        });
      }
    });
    return () => sub.remove();
  }, [who, load]);

  // B안 Phase B3-2: 앱 포그라운드('active') 복귀 시 오프라인 가족 미디어 아웃박스 자동 플러시
  // (voicePhotoLetters 스위치가 켜지고 로그인된 상태일 때만 동작 — 꺼져 있으면 호출 0)
  useEffect(() => {
    if (who !== 'parent' && who !== 'child') {
      return;
    }
    if (isFeatureOn('voicePhotoLetters')) {
      flushFamilyMediaOutbox(api).catch(() => {});
    }
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active' && isFeatureOn('voicePhotoLetters')) {
        flushFamilyMediaOutbox(api).catch(() => {});
      }
    });
    return () => sub.remove();
  }, [who, api]);

  const value = useMemo(
    () => ({
      api,
      content,
      consented: content?.consented ?? false,
      done: content?.completed_steps ?? [],
      streak: content?.streak ?? 0,
      sync,
      startToday,
      applyAnswer: (choice: 'A' | 'B') => {
        loadSeqRef.current += 1;
        setContent(c => (c ? {...c, answered_choice: choice} : c));
      },
      applyStep: (step: StepName, streak: number, skipped?: boolean) => {
        loadSeqRef.current += 1;
        setContent(c =>
          c
            ? {
                ...c,
                streak,
                completed_steps: c.completed_steps.includes(step) ? c.completed_steps : [...c.completed_steps, step],
                ...(skipped === undefined
                  ? {}
                  : {skipped_steps: [...(c.skipped_steps ?? []).filter(x => x !== step), ...(skipped ? [step] : [])]}),
              }
            : c,
        );
      },
      setConsented: (v: boolean) => {
        loadSeqRef.current += 1;
        if (contentRef.current) {
          setContent(c => (c ? {...c, consented: v, answered_choice: v ? c.answered_choice : null} : c));
        } else {
          sync();
        }
      },
      syncError,
      clear: () => {
        loadSeqRef.current += 1;
        syncingRef.current = null;
        startingRef.current = null;
        contentRef.current = undefined;
        setContent(undefined);
        clearDevSessions();
      },
      resetRole: () => {
        loadSeqRef.current += 1;
        syncingRef.current = null;
        startingRef.current = null;
        contentRef.current = undefined;
        clearDevSessions();
        prefs().setParentPairedFamilyId(null).catch(() => {});
        setContent(undefined);
        setRestoredLinked(false);
        setStart('Connect');
        setChildStart('Gate');
        setWho(null);
      },
      currentRole: who === 'parent' || who === 'child' ? who : null,
      switchRole: (target: Role, opts?: {directHome?: boolean}) => {
        loadSeqRef.current += 1;
        syncingRef.current = null;
        startingRef.current = null;
        contentRef.current = undefined;
        setContent(undefined);
        setRestoredLinked(false);
        setStackNonce(n => n + 1);
        if (target === 'parent') {
          setStart(opts?.directHome ? 'LivingFrame' : 'Connect');
          setChildStart('Gate');
          setWho('parent');
        } else {
          setChildStart(opts?.directHome ? 'Tabs' : 'Gate');
          setWho('child');
        }
      },
    }),
    [api, content, syncError, sync, startToday, who],
  );

  // 스플래시 이어가기: 시작 대기(어느 경로든 첫 로딩)는 이 한 곳의 심볼 대기 화면만 보인다.
  // 2초가 넘으면 심볼 아래에만 "잠시만요". 대기가 끝나면 심볼을 첫 화면으로 넘긴다(실행당 한 번).
  const win = useWindowDimensions();
  const waiting = start !== 'offline' && (start === 'loading' || who === 'loading'); // 오프라인 화면은 대기가 아님
  useBootLoading(waiting);
  useLayoutEffect(kickBoot, []);
  // 카톡 초대 링크·설치 경로 번호(ease-and-joy A②): 앱 수명에 한 번 시작, 첫 화면 띠·번호 화면 미리 채움에 쓴다.
  // 링크가 설치 경로보다 우선(linkSources.applyInvite). 연결은 사람이 확인 화면에서 누른다(자동 연결 금지)
  const [invite, setInvite] = useState<InviteBanner>({visible: false, code: null, source: null});
  useEffect(() => {
    startInviteSources().catch(() => {});
    return subscribeInvite(setInvite);
  }, []);
  const prefill =
    invite.visible && invite.code && invite.source
      ? {
          code: invite.code,
          source: invite.source,
          ...(invite.greetingKey ? {greetingKey: invite.greetingKey} : {}),
          ...(invite.titleKey ? {titleKey: invite.titleKey} : {}),
        }
      : undefined;
  const boot = useBootActive();
  const hold = boot || waiting;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!hold) {
      setSlow(false);
      return;
    }
    const t = setTimeout(() => setSlow(true), 2000);
    return () => clearTimeout(t);
  }, [hold]);
  const motion = useMotionMode();
  const target = useSplashTarget();
  const landed = useSplashLanded();
  const [flying] = useState(flightPending);
  // 목표는 모듈 전역이라 액티비티가 다시 만들어지면 옛 배치의 목표가 남는다 → 새 앱 루트가 마운트될 때 비운다.
  // 첫 화면 마운트 때만 비우면, 복원 대기 뒤 첫 화면이 덮개가 걷히는 커밋에 처음 나올 때 덮개가 옛 목표로 시작했다(리뷰 12차)
  useEffect(() => {
    if (flying) {
      setSplashTarget(null);
    }
  }, [flying]);
  const showFlight = flying && !landed && !hold && start !== 'offline';
  // 네이티브 스플래시 걷기: 이 마운트(= 액티비티 하나)에 한 번. 글자 크기 변경으로 액티비티가 다시 만들어지면
  //   네이티브가 대기를 다시 거는데, 모듈 전역으로 한 번만 보내면 새 액티비티가 3초 안전장치까지 그려지지 않았다(D-22 후속 에뮬레이터).
  //   가운데 164 심볼(대기·이동)이 떠 있으면 그 그림이 불러와진 뒤에(D-22 release 녹화). 날아가기는 걷은 뒤에 시작
  const {hidden: splashHidden, covering, onRootLayout, onSymbolLoad} = useNativeSplashHandOff(hold || showFlight);
  // 걷힘(복사본 뗌) 전에는 어떤 화면이든 스플래시와 같은 종이·심볼로 덮는다 — 오프라인 화면처럼 날아가기 덮개가 없는 화면이
  // 복사본이 붙기 전 앱 프레임에 비치지 않게(D-56 리뷰 high 2차). 대기 덮개 그대로라 심볼 그림도 이어 붙어 있다
  const cover = covering && !hold && !showFlight;
  // 첫 화면(역할 선택)으로 갈 때만 자리 이동, 바로 홈으로 가면 페이드(목표 없음 → 동작 줄이기와 같은 300ms)
  const flightMode = who === null ? motion : motion === null ? null : motion === 'none' ? 'none' : 'reduce';

  let body: React.ReactNode;
  if (start === 'offline') {
    const bootError = startError ?? offlineMessage;
    body = (
      <Screen>
        <GhdsText role="elderTitle" accessibilityRole="header">{bootError.title}</GhdsText>
        <GhdsText role="elderBody">{bootError.body}</GhdsText>
        <BigButton
          variant="secondary"
          label={bootError.button}
          onPress={() => {
            setStartError(null);
            setStart('loading');
            if (!role) {
              setWho('loading');
            }
            setTick(t => t + 1);
          }}
        />
      </Screen>
    );
  } else if (who === 'child') {
    body = <ChildStack key={`child-${childStart}-${stackNonce}`} initialRouteName={childStart} />;
  } else if (waiting) {
    body = null; // 아래 SplashHold 가 덮는다
  } else if (who === null) {
    body = (
      <RoleSelect
        codeFound={invite.visible}
        onChoose={r => {
          // AC-05 퍼널 1칸: 이 기기에서 역할을 처음 고른 때 한 번. 세션 전이면 realApi 가 들고 있다가 세션이 생기면 보낸다.
          // install_source 는 서버 형식(영문 소문자·숫자, 밑줄 없음)에 맞춰 번호가 들어온 경로만(모르면 뺀다). 번호 값은 싣지 않는다
          const via = invite.visible ? (invite.source === 'referrer' ? 'referrer' : invite.source === 'app_link' ? 'applink' : null) : null;
          trackOnce(api, 'app_first_open', via ? {role_guess: r, install_source: via} : {role_guess: r}).catch(() => {});
          setRestoredLinked(false);
          if (r === 'parent') {
            setStart(invite.visible ? 'Connect' : 'LivingFrame');
            setChildStart('Gate');
            setWho('parent');
          } else {
            setChildStart('Tabs');
            setWho('child');
          }
        }}
      />
    );
  } else {
    body = <ParentStack key={`parent-${start}-${stackNonce}`} initialRouteName={start} prefill={prefill} restoredLinked={restoredLinked} />;
  }

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      {/* 종이색 배경 위라 시계·배터리 아이콘을 어둡게(앱 전체 라이트) */}
      <StatusBar barStyle="dark-content" />
      <View testID="app-root" style={styles.root} onLayout={onRootLayout}>
        {/* 시작 대기 중에는 뒤 화면을 화면 읽기에서 숨긴다(덮개만 읽힘). 넘겨받기 전에도 숨긴다 — 네이티브 스플래시가 덮고 있는
            보이지 않는 버튼에 TalkBack 초점이 가 두 번 탭으로 눌리지 않게(리뷰) */}
        <View
          style={styles.root}
          importantForAccessibility={hold || !splashHidden ? 'no-hide-descendants' : 'auto'}
          accessibilityElementsHidden={hold || !splashHidden}>
          {/* 첫 화면 등장 모션은 이 화면 틀이 네이티브 스플래시를 넘겨받은 뒤에(마운트마다 따로) */}
          <SplashHandOffContext.Provider value={splashHidden}>
            <SessionContext.Provider value={value}>
              <NavigationContainer
                key={`nav-${who ?? 'role'}-${stackNonce}`}
                ref={navRef}
                onReady={emitRouteChange}
                onStateChange={emitRouteChange}>
                {body}
              </NavigationContainer>
              <PushHost role={who} contentLoadSeq={contentLoadSeq} />
            </SessionContext.Provider>
          </SplashHandOffContext.Provider>
        </View>
        {/* 시작 대기 → 날아가기를 한 자리·한 컴포넌트가 맡는다(심볼 그림이 그대로 붙어 있게, D-22 리뷰) */}
        {hold || showFlight || cover ? (
          <SplashOverlay
            win={win}
            hold={hold || cover}
            slowText={
              slow ? (
                <GhdsText role="elderBody" tone="secondary" align="center" accessibilityLiveRegion="polite">
                  {appCopy.loading}
                </GhdsText>
              ) : null
            }
            target={who === null ? target : null}
            mode={flightMode}
            active={splashHidden}
            onDone={finishFlight}
            onSymbolLoad={onSymbolLoad}
          />
        ) : null}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: GHDS_COLORS.hanji.bgPrimary},
});
