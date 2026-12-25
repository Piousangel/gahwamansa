// 개발자 메뉴(staging·local 개발 빌드 전용). production 번들에서는 Metro 가 DevMenuHost.stub.tsx 로 바꿔 이 파일·
// sessionSlots·testFamily 가 빠진다(metroDevMenu.js, scripts/check-dev-menu-bundle.sh 로 확인). 실행 중에도 관문(devGate)이 한 번 더 막는다.
// 문구는 내부 도구라 copy.ko.json 에 두지 않는다(사용자에게 보이지 않음). 비밀번호·토큰·번호는 화면·로그에 찍지 않는다.
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {Modal, ScrollView, StyleSheet, View} from 'react-native';
import type {Api} from '../features/types';
import {getAppEnv} from '../lib/env';
import {localStamps} from '../lib/localStamps';
import {Text20} from '../ui/Text20';
import {BigButton} from '../ui/BigButton';
import {color, radius} from '../ui/tokens';
import {DevMenuContext, isDevMenuAllowed, registerDevSessionCleaner} from './devGate';
import {ALL_DEV_KEYS, createSessionSlots, type DevRole} from './sessionSlots';
import {cleanupTestFamily, createTestFamily, supabaseDevAuth} from './testFamily';
import {DEV_RESET_REASON_TEXT, devResetTodayChecked} from './devResetToday';
import type {FakeDevHooks} from '../features/fakeApi';
import {bgmPreview, setBgmPreview} from '../lib/bgmAsset';
import {DEV_FEATURE_KEY, DEV_VOICE_PHOTO_LETTERS_KEY, isFeatureOn, setFeature} from '../lib/features';
import {defaultStore} from '../lib/kvStore';

// 번들 검사 표식(scripts/check-dev-menu-bundle.sh): production 번들에 이 글자가 있으면 실패
export const DEV_MENU_IMPL_MARKER = 'bumojasik-dev-menu-impl';

const T = {
  title: '개발자 메뉴',
  env: '환경',
  role: '역할 전환(세션은 역할별로 따로 보관)',
  toParent: '어르신으로',
  toChild: '자녀로',
  family: '테스트 가족 만들기',
  familyHint: '자녀(config.local 테스트 계정 또는 보관된 자녀 세션) → 번호 → 어르신 익명 연결',
  course: '오늘 코스',
  reset: '오늘 코스 초기화',
  nextDay: '하루 넘기기',
  serverReset: '오늘 코스 다시 하기(테스트 가족만)',
  serverResetHint: '어르신 본인의 오늘 기록만 지워요. 날짜 넘기기는 앱에서 못 해요(로컬 DB면 SQL, supabase/README)',
  serverResetKept: '첫 완료 화면처럼 이 기기에 한 번만 남는 기록(음악 권유 등)은 되돌리지 않아요',
  serverResetChild: '자녀 역할에서는 쓸 수 없어요. 어르신으로 전환해 주세요',
  stamps: '이 기기 도장(미연결) 지우기',
  bgmOn: '배경 음악 미리 듣기 켜기(이 실행 동안)',
  bgmOff: '배경 음악 미리 듣기 끄기',
  bgmHint: '코스 홈·마친 화면에 음악 버튼이 생겨요. 화면을 다시 열면 보여요(공개 전 실기기 청취 확인용)',
  close: '닫기',
  done: '했어요',
  noChild: '자녀 세션이 없어요. 자녀로 로그인한 뒤 다시 해 주세요',
  notTest: '테스트 계정은 테스트 도메인 이메일(@example.test 등)만 쓸 수 있어요',
  cleanup: '테스트 가족 정리(만든 어르신·테스트 자녀 계정 지우기)',
  nothing: '정리할 테스트 가족이 없어요',
  clearSlots: '보관 세션 모두 지우기',
  failed: '실패했어요',
  fiveOn: '오늘 코스 4단계 켜기(기능 스위치)',
  fiveOff: '오늘 코스 4단계 끄기(3단계로)',
  fiveHint: '기본은 켜짐(출시 빌드도 켜짐). 끄기는 3단계 폴백 시험용 — 이 기기에 남아 다시 열어도 유지돼요. 서버에 4단계 표지(0061·0067)가 없으면 켜져 있어도 3단계로 돌아요',
  voiceLettersOn: '가족 사진·음성 편지·음성 답장 켜기 (B3 Staging QA)',
  voiceLettersOff: '가족 사진·음성 편지·음성 답장 끄기 (B3 Staging QA)',
  voiceLettersHint: '기본은 꺼짐(출시 빌드도 꺼짐). B3 Staging 실기기 QA용 — 이 기기에 남아 다시 열어도 유지돼요',
};

type Role = 'parent' | 'child';
type Props = {api: Api; children: (p: {appKey: number; role?: Role}) => React.ReactNode};

// 개발 빌드 config.local.ts 의 테스트 자녀 계정(gitignore). release·없으면 undefined
function localTestChild(): {email: string; password: string} | undefined {
  if (typeof __DEV__ !== 'undefined' && !__DEV__) {
    return undefined;
  }
  try {
    const c = require('../lib/config.local').devTestChild;
    return c && typeof c.email === 'string' && typeof c.password === 'string' ? c : undefined;
  } catch {
    return undefined;
  }
}

function realDeps() {
  const {getSupabase} = require('../lib/supabase');
  const AsyncStorage = require('@react-native-async-storage/async-storage').default;
  return {auth: supabaseDevAuth(getSupabase().auth), store: AsyncStorage};
}

export function DevMenuHost({api, children}: Props) {
  const env = getAppEnv();
  const allowed = isDevMenuAllowed(env.APP_ENV, typeof __DEV__ === 'undefined' ? true : __DEV__);
  const [visible, setVisible] = useState(false);
  const [appKey, setAppKey] = useState(0);
  const [role, setRole] = useState<Role | undefined>(undefined);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fake = env.API_MODE === 'fake';
  const dev = (api as Api & {__dev?: FakeDevHooks}).__dev;
  const [five, setFive] = useState(isFeatureOn('fiveSteps'));
  const [voiceLetters, setVoiceLetters] = useState(isFeatureOn('voicePhotoLetters'));
  // 기능 스위치(4단계, 오너 승인 O-11): 기본 켬. 메뉴 스위치는 '끄기 시험용'(3단계 폴백 확인) — fake·실서버 모두.
  // 실서버에 0061·0067 표지가 없으면 스위치가 켜져 있어도 3단계로 돈다(fiveStepsActive). 예전 fake 전용 제한(#254 M1)은 0067 뒤 필요 없다.
  // B3 가족 사진·음성 편지·음성 답장(voicePhotoLetters): 기본 꺼짐(출시 빌드도 항상 꺼짐). staging·local 개발 빌드에서만 개발자 메뉴로 켠다.
  // 메뉴가 남긴 값은 앱을 그리기 전에 읽는다(QA-1 L3 — 다른 단계 수로 먼저 그렸다가 다시 그리면 알림으로 연 이동을 잃을 수 있다).
  // 읽는 동안은 아무것도 그리지 않아 시작 스플래시가 그대로 덮는다. 이 파일은 production 번들에 없다 — 출시 빌드는 늘 기본값
  const [flagsReady, setFlagsReady] = useState(!allowed);
  useEffect(() => {
    if (!allowed) {
      return;
    }
    let alive = true;
    const store = defaultStore();
    Promise.all([store.getItem(DEV_FEATURE_KEY), store.getItem(DEV_VOICE_PHOTO_LETTERS_KEY)])
      .then(([v, vVoice]) => {
        if (!alive) {
          return;
        }
        if (v === 'on' || v === 'off') {
          setFeature('fiveSteps', v === 'on');
          setFive(v === 'on');
        }
        if (vVoice === '1') {
          setFeature('voicePhotoLetters', true);
          setVoiceLetters(true);
        } else if (vVoice === '0') {
          setFeature('voicePhotoLetters', false);
          setVoiceLetters(false);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) {
          setFlagsReady(true);
        }
      });
    return () => {
      alive = false;
    };
  }, [allowed]);

  const restart = useCallback((r?: Role) => {
    setVisible(false);
    setMsg(null);
    setRole(r);
    setAppKey(k => k + 1); // 화면 스택을 처음부터(AppRoot 다시 마운트)
  }, []);

  const run = async (f: () => Promise<void>) => {
    if (busy) {
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await f();
    } catch {
      setMsg(T.failed); // 오류 내용에는 토큰·번호가 섞일 수 있어 그대로 보여 주지 않는다
    } finally {
      setBusy(false);
    }
  };

  const switchRole = (to: DevRole) =>
    run(async () => {
      if (fake) {
        restart(to); // fake 는 서버 세션이 없다: 역할만 바꿔 처음부터
        return;
      }
      const who = await api.whoAmI();
      await createSessionSlots(realDeps().auth, realDeps().store).switchTo(who, to);
      restart(undefined); // real: 복원된 세션 기준으로 시작 화면을 다시 정한다
    });

  const makeFamily = () =>
    run(async () => {
      const {auth, store} = realDeps();
      const r = await createTestFamily({api, auth, store, creds: localTestChild()});
      if (!r.ok) {
        setMsg(r.reason === 'no_child_session' ? T.noChild : r.reason === 'not_test_account' ? T.notTest : T.failed);
        return;
      }
      restart(undefined);
    });

  // M3: 내가 만든 테스트 가족 정리(기존 계정 지우기 경로). 실제 개인 자녀 계정은 지우지 않는다
  const cleanup = () =>
    run(async () => {
      const {auth, store} = realDeps();
      const r = await cleanupTestFamily({api, auth, store});
      if (!r.ok) {
        setMsg(T.nothing);
        return;
      }
      restart(undefined);
    });

  // S25: 실제 서버 오늘 코스 다시 하기(dev_reset_today 0051). 거절은 사유 한 줄, 성공하면 앱을 처음부터(코스 홈이 start_today 를 다시 부름)
  const resetServerToday = () =>
    run(async () => {
      const {getSupabase} = require('../lib/supabase');
      const sb = getSupabase();
      const r = await devResetTodayChecked({
        rpc: name => sb.rpc(name),
        hasSession: async () => !!(await sb.auth.getSession()).data.session,
        whoAmI: () => api.whoAmI(),
      });
      if (!r.ok) {
        setMsg(DEV_RESET_REASON_TEXT[r.reason]);
        return;
      }
      restart(role);
    });

  // M2: 보관 세션은 로그아웃·계정 지우기·처음으로 때 지운다(AppRoot → devGate.clearDevSessions). fake 는 보관하지 않는다
  useEffect(() => {
    if (!allowed || fake) {
      return;
    }
    registerDevSessionCleaner(async () => {
      const {store} = realDeps();
      await Promise.all(ALL_DEV_KEYS.map(k => store.removeItem(k)));
    });
    return () => registerDevSessionCleaner(null);
  }, [allowed, fake]);

  const ctx = useMemo(() => ({open: () => (allowed ? setVisible(true) : undefined)}), [allowed]);
  // PR #70 리뷰 L3: 자녀 역할이면 '오늘 코스 다시 하기'를 비활성으로(메뉴를 열 때 역할 확인, 실제 서버만)
  const [who, setWho] = useState<'parent' | 'child' | 'none' | null>(null);
  useEffect(() => {
    if (!visible || fake) {
      setWho(null); // PR #85 리뷰 L1: 닫을 때 비워, 역할을 바꾼 뒤 다시 열면 이전 역할 안내가 잠깐 보이지 않게
      return;
    }
    let alive = true;
    api
      .whoAmI()
      .then(w => alive && setWho(w))
      .catch(() => alive && setWho(null));
    return () => {
      alive = false;
    };
  }, [visible, fake, api]);

  return (
    <DevMenuContext.Provider value={ctx}>
      {flagsReady ? children({appKey, role}) : null}
      {allowed && visible ? (
        <Modal visible transparent animationType="none" onRequestClose={() => setVisible(false)}>
          <View style={styles.scrim}>
            <View style={styles.card} testID="dev-menu" accessibilityLabel={DEV_MENU_IMPL_MARKER}>
              <ScrollView contentContainerStyle={styles.body}>
                <Text20 size={28} weight="bold" accessibilityRole="header">{T.title}</Text20>
                <Text20 weight="bold">{T.env}</Text20>
                <Text20>{`APP_ENV ${env.APP_ENV} · API_MODE ${env.API_MODE}`}</Text20>
                <Text20>{`서버 ${env.SUPABASE_URL || '(없음)'}`}</Text20>
                <Text20>{`버전 ${env.VERSION_NAME || '(개발)'} (${env.VERSION_CODE ?? '-'}) ${env.GIT_SHA}`}</Text20>
                <Text20>{`링크 도메인 ${env.APP_LINK_HOST || '(없음)'}`}</Text20>

                <Text20 weight="bold">{T.role}</Text20>
                <BigButton variant="secondary" label={T.toParent} disabled={busy} onPress={() => switchRole('parent')} />
                <BigButton variant="secondary" label={T.toChild} disabled={busy} onPress={() => switchRole('child')} />

                {fake ? null : (
                  <>
                    <Text20 weight="bold">{T.family}</Text20>
                    <Text20>{T.familyHint}</Text20>
                    <BigButton variant="secondary" label={T.family} loading={busy} onPress={makeFamily} />
                    <BigButton variant="secondary" label={T.cleanup} disabled={busy} onPress={cleanup} />
                    <BigButton
                      variant="secondary"
                      label={T.clearSlots}
                      disabled={busy}
                      onPress={() =>
                        run(async () => {
                          await createSessionSlots(realDeps().auth, realDeps().store).clearAll();
                          setMsg(T.done);
                        })
                      }
                    />
                  </>
                )}

                <Text20 weight="bold">{T.course}</Text20>
                {dev ? (
                  <>
                    <BigButton variant="secondary" label={T.reset} onPress={() => {
                      dev.resetToday();
                      restart(role);
                    }} />
                    <BigButton variant="secondary" label={T.nextDay} onPress={() => {
                      dev.nextDay();
                      restart(role);
                    }} />
                  </>
                ) : (
                  <>
                    <Text20>{T.serverResetHint}</Text20>
                    <Text20>{T.serverResetKept}</Text20>
                    {who === 'child' ? <Text20 testID="dev-reset-child">{T.serverResetChild}</Text20> : null}
                    <BigButton variant="secondary" label={T.serverReset} disabled={busy || who === 'child'} onPress={resetServerToday} />
                  </>
                )}
                <BigButton variant="secondary" label={T.stamps} onPress={() => run(async () => {
                  await localStamps().clear();
                  setMsg(T.done);
                })} />

                {/* 기능 스위치: 오늘 코스 4단계(기본 켬, O-11). 끄기는 3단계 폴백 시험용. 켜고 끄면 앱을 처음부터 */}
                <BigButton
                  variant="secondary"
                  label={five ? T.fiveOff : T.fiveOn}
                  onPress={() => {
                    const next = !five;
                    setFeature('fiveSteps', next);
                    setFive(next);
                    defaultStore().setItem(DEV_FEATURE_KEY, next ? 'on' : 'off').catch(() => {});
                    restart(role);
                  }}
                />
                <Text20>{T.fiveHint}</Text20>

                {/* 기능 스위치: B3 가족 사진·음성 편지·음성 답장(기본 꺼짐, Staging QA용). 켜고 끄면 앱을 처음부터 */}
                <BigButton
                  variant="secondary"
                  label={voiceLetters ? T.voiceLettersOff : T.voiceLettersOn}
                  onPress={() => {
                    const next = !voiceLetters;
                    setFeature('voicePhotoLetters', next);
                    setVoiceLetters(next);
                    defaultStore().setItem(DEV_VOICE_PHOTO_LETTERS_KEY, next ? '1' : '0').catch(() => {});
                    restart(role);
                  }}
                />
                <Text20>{T.voiceLettersHint}</Text20>

                {/* AP-04: 음원 공개 전 실기기 스피커 청취 확인(lib/bgmAsset RELEASED 전에는 이 실행 동안만) */}
                <BigButton
                  variant="secondary"
                  label={bgmPreview() ? T.bgmOff : T.bgmOn}
                  onPress={() => {
                    setBgmPreview(!bgmPreview());
                    setMsg(T.bgmHint);
                  }}
                />
                {msg ? <Text20 weight="bold" accessibilityLiveRegion="polite">{msg}</Text20> : null}
                <BigButton label={T.close} onPress={() => setVisible(false)} />
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}
    </DevMenuContext.Provider>
  );
}

const styles = StyleSheet.create({
  scrim: {flex: 1, backgroundColor: color.scrim, justifyContent: 'center', padding: 16},
  card: {backgroundColor: color.paper, borderRadius: radius.sheet, maxHeight: '92%'},
  body: {padding: 20, gap: 8},
});
