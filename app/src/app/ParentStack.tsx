import React, {createContext, useContext, useEffect, useState} from 'react';
import {AppState, Platform} from 'react-native';
import {createNativeStackNavigator, type NativeStackScreenProps} from '@react-navigation/native-stack';
import type {LivingFrameEntry} from '../data/stageADemoData';
import {getSharedFamilySyncAdapter} from '../lib/syncConfig';
import {consumeWidgetOpenTarget} from '../native/familyWidget';
import {navRef} from '../navigation/navRef';
import {useSession} from './session';
import {ConnectScreen} from '../features/link/ConnectScreen';
import {ConsentScreen} from '../features/link/ConsentScreen';
import {ParentLivingFrameScreen} from '../features/frame/ParentLivingFrameScreen';
import {StandByDeskFrameView} from '../features/frame/StandByDeskFrameView';
import {SafeVoiceReplyScreen} from '../features/frame/SafeVoiceReplyScreen';
import {SundayInterviewScreen} from '../features/interview/SundayInterviewScreen';
import {SundayArchiveScreen} from '../features/interview/SundayArchiveScreen';
import {ParentFamilyScreen} from '../features/family/ParentFamilyScreen';
import {DeleteAccountScreen} from '../features/account/DeleteAccountScreen';
import {ParentSettings} from '../features/account/ParentSettings';
import {DeleteDoneScreen} from '../features/account/DeleteDoneScreen';
import {FamilyPreviewScreen} from '../features/account/FamilyPreview';
import type {Prefill} from '../features/link/useConnectFlow';
import {WebScreen, type WebParams} from './WebScreen';
import {OssScreen} from './OssScreen';
import {stackScreenOptions} from '../navigation/stackOptions';

export type ParentParams = {
  Connect: {from?: 'course'; prefill?: Prefill} | undefined;
  Consent: {justConnected?: boolean} | undefined;
  LivingFrame: undefined;
  CourseHome: undefined;
  StandByFrame: {initialIndex?: number} | undefined;
  VoiceReply: {entry?: LivingFrameEntry} | undefined;
  SundayInterview: {week?: number; focusNonce?: number} | undefined;
  SundayArchive: undefined;
  Settings: {expand?: 'resume'} | undefined;
  Family: undefined;
  DeleteAccount: undefined;
  DeleteDone: undefined;
  Web: WebParams;
  Oss: undefined;
  FamilyPreview: {from?: 'month'} | undefined;
};

const Stack = createNativeStackNavigator<ParentParams>();
const ParentRouteContext = createContext<{prefill?: Prefill; restoredLinked: boolean}>({
  prefill: undefined,
  restoredLinked: false,
});

let sundayFocusSeq = 0;
function nextSundayFocusNonce(): number {
  sundayFocusSeq += 1;
  return sundayFocusSeq;
}

function LivingFrameRoute({navigation}: NativeStackScreenProps<ParentParams, 'LivingFrame' | 'CourseHome'>) {
  const {content, startToday, switchRole, resetRole} = useSession();
  const {prefill, restoredLinked} = useContext(ParentRouteContext);
  const adapter = getSharedFamilySyncAdapter();
  const [letters, setLetters] = useState<readonly LivingFrameEntry[]>(() => adapter.getSnapshot().letters);

  useEffect(() => {
    setLetters(adapter.getSnapshot().letters);
    return adapter.subscribe(snap => setLetters(snap.letters));
  }, [adapter]);

  useEffect(() => {
    if (content === undefined) {
      startToday().catch(() => {});
    }
  }, [content, startToday]);

  const isLinked = content !== undefined ? !!content?.linked : restoredLinked;
  return (
    <ParentLivingFrameScreen
      entries={letters}
      isLinked={isLinked}
      onOpenConnect={() => navigation.push('Connect', {from: 'course', ...(prefill ? {prefill} : {})})}
      onOpenStandBy={(_entry, index) => navigation.navigate('StandByFrame', {initialIndex: index})}
      onOpenVoiceReply={entry => navigation.navigate('VoiceReply', {entry})}
      onOpenSundayInterview={week =>
        navigation.navigate(
          'SundayInterview',
          week !== undefined ? {week, focusNonce: nextSundayFocusNonce()} : undefined,
        )
      }
      onOpenSettings={() => navigation.navigate('Settings')}
      onSwitchToChild={switchRole ? () => switchRole('child', {directHome: true}) : undefined}
      onResetRole={resetRole}
    />
  );
}

function StandByFrameRoute({navigation, route}: NativeStackScreenProps<ParentParams, 'StandByFrame'>) {
  const adapter = getSharedFamilySyncAdapter();
  const [letters, setLetters] = useState<readonly LivingFrameEntry[]>(() => adapter.getSnapshot().letters);

  useEffect(() => {
    setLetters(adapter.getSnapshot().letters);
    return adapter.subscribe(snap => setLetters(snap.letters));
  }, [adapter]);

  return (
    <StandByDeskFrameView
      entries={letters}
      initialIndex={route.params?.initialIndex ?? 0}
      onExitStandBy={() => navigation.goBack()}
    />
  );
}

function VoiceReplyRoute({navigation, route}: NativeStackScreenProps<ParentParams, 'VoiceReply'>) {
  return (
    <SafeVoiceReplyScreen
      entry={route.params?.entry}
      onBack={() => navigation.goBack()}
      onSent={() => {
        // 전송 완료 배너를 화면에 유지하며 사용자가 원할 때 액자로 돌아간다
      }}
    />
  );
}

function SundayInterviewRoute({navigation, route}: NativeStackScreenProps<ParentParams, 'SundayInterview'>) {
  return (
    <SundayInterviewScreen
      initialWeek={route.params?.week}
      focusNonce={route.params?.focusNonce}
      onBack={() => navigation.goBack()}
      onOpenArchive={() => navigation.navigate('SundayArchive')}
    />
  );
}

function SundayArchiveRoute({navigation}: NativeStackScreenProps<ParentParams, 'SundayArchive'>) {
  return (
    <SundayArchiveScreen
      onBack={() => navigation.goBack()}
      onOpenWeek={week => navigation.navigate('SundayInterview', {week, focusNonce: nextSundayFocusNonce()})}
    />
  );
}

export function ParentStack({
  initialRouteName = 'Connect',
  prefill,
  restoredLinked = false,
  onWidgetOpenLivingFrame,
}: {
  initialRouteName?: keyof ParentParams;
  prefill?: Prefill;
  restoredLinked?: boolean;
  onWidgetOpenLivingFrame?: () => void;
}) {
  useEffect(() => {
    let active = true;
    const consumeTarget = () => {
      consumeWidgetOpenTarget()
        .then(target => {
          if (!active || target !== 'living_frame') {
            return;
          }
          if (onWidgetOpenLivingFrame) {
            onWidgetOpenLivingFrame();
            return;
          }
          if (navRef.isReady()) {
            navRef.navigate('LivingFrame' as never);
          }
        })
        .catch(() => {});
    };

    consumeTarget();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        consumeTarget();
      }
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [onWidgetOpenLivingFrame]);

  return (
    <ParentRouteContext.Provider value={{prefill, restoredLinked}}>
      <Stack.Navigator initialRouteName={initialRouteName} screenOptions={stackScreenOptions(Platform.OS)}>
        <Stack.Screen name="Connect" component={ConnectScreen} initialParams={prefill ? {prefill} : undefined} />
        <Stack.Screen name="Consent" component={ConsentScreen} />
        <Stack.Screen name="LivingFrame" component={LivingFrameRoute} />
        <Stack.Screen name="CourseHome" component={LivingFrameRoute} />
        <Stack.Screen name="StandByFrame" component={StandByFrameRoute} />
        <Stack.Screen name="VoiceReply" component={VoiceReplyRoute} />
        <Stack.Screen name="SundayInterview" component={SundayInterviewRoute} />
        <Stack.Screen name="SundayArchive" component={SundayArchiveRoute} />
        <Stack.Screen name="Settings" component={ParentSettings} />
        <Stack.Screen name="Family" component={ParentFamilyScreen} />
        <Stack.Screen name="DeleteAccount">{() => <DeleteAccountScreen role="parent" />}</Stack.Screen>
        <Stack.Screen name="DeleteDone" component={DeleteDoneScreen} />
        <Stack.Screen name="Web" component={WebScreen} />
        <Stack.Screen name="Oss" component={OssScreen} />
        <Stack.Screen name="FamilyPreview" component={FamilyPreviewScreen} />
      </Stack.Navigator>
    </ParentRouteContext.Provider>
  );
}
