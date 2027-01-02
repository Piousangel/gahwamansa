import React, {useContext, useEffect, useMemo, useRef, useState} from 'react';
import {Platform} from 'react-native';
import {useNavigation, useRoute, type RouteProp} from '@react-navigation/native';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {createNativeStackNavigator, type NativeStackNavigationProp, type NativeStackScreenProps} from '@react-navigation/native-stack';
import {GHDS_SPACING} from '../design-system';
import type {ChildParams} from '../navigation/childParams';
import type {FamilyCalendarSelection} from '../shared/familySeasonalCalendar';
import {ChildHome} from '../features/home/ChildHome';
import {ChildAlbumScreen, type ChildAlbumSegment} from '../features/home/ChildAlbumScreen';
import {ChildPrintStoreScreen} from '../features/home/ChildPrintStoreScreen';
import {DeleteAccountScreen} from '../features/account/DeleteAccountScreen';
import {AccountDeletionFlow} from '../features/account/AccountDeletionFlow';
import {DeleteDoneScreen} from '../features/account/DeleteDoneScreen';
import {ChildGate} from '../features/child/ChildGate';
import {ChildLogin, ChildLoginCode, ChildLoginEmail} from '../features/child/ChildLogin';
import {RelationScreen} from '../features/child/RelationScreen';
import {ChildCodeScreen} from '../features/child/ChildCodeScreen';
import {ChildWaitScreen} from '../features/child/ChildWaitScreen';
import {ChildSettings} from '../features/child/ChildSettings';
import {ChildAppInfo} from '../features/child/ChildAppInfo';
import {ChildPgPolicyScreen} from '../features/child/ChildPgPolicyScreen';
import {ChildSubscriptionScreen} from '../features/subscription/ChildSubscriptionScreen';
import {ChildDay0RoomSetupScreen} from '../features/child/ChildDay0RoomSetupScreen';
import {ChildSundayInboxScreen} from '../features/home/ChildSundayInboxScreen';
import {FamilyMemoryBookScreen} from '../v5/child/FamilyMemoryBookScreen';
import {createV5FamilySyncBridge} from '../v5/sync/familySyncBridge';
import {getSharedFamilySyncAdapter} from '../lib/syncConfig';
import {selectFamilyTruthSummary} from '../shared/familyTruthSelectors';
import {ChildTabBar} from './ChildChrome';
import {ToastProvider} from '../ui/Toast';
import {AudienceProvider} from '../ui/ds';
import {NewConnectionBanner} from '../features/home/NewConnectionBanner';
import {SessionContext, useSession} from '../state/session';
import {stackScreenOptions} from '../navigation/stackOptions';
import {WebScreen} from './WebScreen';
import {OssScreen} from './OssScreen';
import './childBackDestination';

export type {ChildParams} from '../navigation/childParams';

type ChildTabParams = {
  Send: undefined;
  Album: {initialSegment?: ChildAlbumSegment} | undefined;
  Print: {selection?: FamilyCalendarSelection} | undefined;
};
const Tab = createBottomTabNavigator<ChildTabParams>();
const Stack = createNativeStackNavigator<ChildParams>();

const renderTabBar = (props: React.ComponentProps<typeof ChildTabBar>) => <ChildTabBar {...props} />;
const TAB_BAR_H = GHDS_SPACING.tabBarHeight;

function SendTab() {
  const navigation = useNavigation<NativeStackNavigationProp<ChildParams>>();
  const {api, switchRole} = useSession();
  const [inviteInfo, setInviteInfo] = useState<{code?: string; title?: string}>({});
  const issuingRef = useRef(false);

  useEffect(() => {
    let alive = true;
    api
      .getChildState()
      .then(st => {
        if (!alive || st.kind !== 'family') {
          return;
        }
        setInviteInfo({
          code: st.code?.code,
          title: st.parentTitle,
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [api]);

  const handleInviteFamily = () => {
    if (issuingRef.current) {
      return;
    }
    if (inviteInfo.code) {
      navigation.navigate('Code', {
        code: inviteInfo.code,
        title: inviteInfo.title ?? '부모님',
      });
      return;
    }
    issuingRef.current = true;
    api
      .getChildState()
      .then(async st => {
        if (st.kind === 'no_family') {
          navigation.navigate('Relation');
          return;
        }
        const title = st.parentTitle;
        if (st.code?.code) {
          setInviteInfo({code: st.code.code, title});
          navigation.navigate('Code', {
            code: st.code.code,
            title,
            expiresAt: st.code.expiresAt,
          });
          return;
        }
        const issued = await api.issueInviteCode();
        setInviteInfo({code: issued, title});
        navigation.navigate('Code', {code: issued, title});
      })
      .catch(() => {
        navigation.navigate('Wait');
      })
      .finally(() => {
        issuingRef.current = false;
      });
  };

  return (
    <ChildHome
      inviteCode={inviteInfo.code}
      parentTitle={inviteInfo.title}
      onInviteFamily={handleInviteFamily}
      onOpenRoomSetup={() => navigation.navigate('FamilyRoomSetup')}
      onOpenSundayInbox={week => navigation.navigate('SundayInbox', {initialWeek: week})}
      onOpenFamilyMemoryBook={() => navigation.navigate('FamilyMemoryBook')}
      onOpenSettings={() => navigation.navigate('Settings')}
      onSwitchToParent={switchRole ? () => switchRole('parent', {directHome: true}) : undefined}
    />
  );
}

function FamilyRoomSetupRoute({
  navigation,
  route,
}: NativeStackScreenProps<ChildParams, 'FamilyRoomSetup'>) {
  return (
    <ChildDay0RoomSetupScreen
      signedInProvider={route.params?.signedInProvider}
      quickSetup={route.params?.quickSetup}
      onCompleteFirstPhoto={() => navigation.navigate('Tabs', {screen: 'Send'} as never)}
      onEnterDemoTour={() => navigation.navigate('Tabs', {screen: 'Send'} as never)}
      onBack={() => navigation.goBack()}
    />
  );
}

function SundayInboxRoute({
  navigation,
  route,
}: NativeStackScreenProps<ChildParams, 'SundayInbox'>) {
  return (
    <ChildSundayInboxScreen
      initialWeek={route.params?.initialWeek}
      onBack={() => navigation.goBack()}
    />
  );
}

function FamilyMemoryBookRoute({
  navigation,
}: NativeStackScreenProps<ChildParams, 'FamilyMemoryBook'>) {
  const session = useContext(SessionContext);
  const adapter = getSharedFamilySyncAdapter();
  const [postcardCount, setPostcardCount] = useState(() => {
    const summary = selectFamilyTruthSummary(adapter.getSnapshot());
    return summary.voiceLetterCount + summary.sundayStoryCount;
  });

  const syncBridge = useMemo(
    () =>
      createV5FamilySyncBridge({
        api: session?.api ?? null,
        syncAdapter: adapter,
        connectedFamilyId: adapter.getSnapshot().familyProfile?.familyId ?? null,
      }),
    [adapter, session?.api],
  );

  useEffect(() => {
    return adapter.subscribe(snap => {
      const summary = selectFamilyTruthSummary(snap);
      setPostcardCount(summary.voiceLetterCount + summary.sundayStoryCount);
    });
  }, [adapter]);

  return (
    <FamilyMemoryBookScreen
      postcardCount={postcardCount}
      syncBridge={syncBridge}
      onOpenTerms={() => navigation.navigate('Web', {target: 'terms'})}
      onOpenPrivacy={() => navigation.navigate('Web', {target: 'privacy'})}
      onBack={() => navigation.goBack()}
    />
  );
}

function ChildSubscriptionRoute({
  navigation,
}: NativeStackScreenProps<ChildParams, 'Subscription'>) {
  return (
    <ChildSubscriptionScreen
      onBack={() => navigation.goBack()}
      onOpenTerms={() => navigation.navigate('Web', {target: 'terms'})}
      onOpenPrivacy={() => navigation.navigate('Web', {target: 'privacy'})}
    />
  );
}

function ChildAccountDeletionRoute({
  navigation,
}: NativeStackScreenProps<ChildParams, 'AccountDeletion'>) {
  const {api, resetRole} = useSession();
  return (
    <AccountDeletionFlow
      visible
      api={api}
      onClose={() => navigation.goBack()}
      onCompleted={() => resetRole()}
    />
  );
}

function AlbumTab() {
  const navigation = useNavigation<NativeStackNavigationProp<ChildParams>>();
  const route = useRoute<RouteProp<ChildTabParams, 'Album'>>();
  return (
    <ChildAlbumScreen
      initialSegment={route.params?.initialSegment ?? 'photos'}
      onSelectTab={tab => {
        const screenMap = {send: 'Send', album: 'Album', print: 'Print'} as const;
        navigation.navigate('Tabs', {screen: screenMap[tab]} as never);
      }}
      onOpenPrintWithSelection={selection =>
        navigation.navigate('Tabs', {screen: 'Print', params: {selection}} as never)
      }
      onOpenSundayInbox={week => navigation.navigate('SundayInbox', {initialWeek: week})}
      onOpenSettings={() => navigation.navigate('Settings')}
      onOpenTerms={() => navigation.navigate('Web', {target: 'terms'})}
      onOpenPrivacy={() => navigation.navigate('Web', {target: 'privacy'})}
    />
  );
}

function PrintTab() {
  const navigation = useNavigation<NativeStackNavigationProp<ChildParams>>();
  const route = useRoute<RouteProp<ChildTabParams, 'Print'>>();
  return (
    <ChildPrintStoreScreen
      initialCalendarSelection={route.params?.selection}
      onBackToAlbum={() => navigation.navigate('Tabs', {screen: 'Album'} as never)}
      onOpenSeasonalCalendar={() =>
        navigation.navigate('Tabs', {screen: 'Album', params: {initialSegment: 'calendar'}} as never)
      }
      onSelectTab={tab => {
        const screenMap = {send: 'Send', album: 'Album', print: 'Print'} as const;
        navigation.navigate('Tabs', {screen: screenMap[tab]} as never);
      }}
      onOpenSettings={() => navigation.navigate('Settings')}
      onOpenPgPolicy={tab => navigation.navigate('PgPolicy', {initialTab: tab})}
    />
  );
}

// 3탭 구조(보내기 · 가족 앨범 · 종이 소식지): Apple 3.1.1 디지털 패스(가족 앨범)와 3.1.3(e) 실물 우편 출판(종이 소식지) 100% 물리 분리.
function Tabs({navigation}: NativeStackScreenProps<ChildParams, 'Tabs'>) {
  const {api} = useSession();
  return (
    <ToastProvider bottomOffset={TAB_BAR_H}>
      <Tab.Navigator screenOptions={{headerShown: false}} tabBar={renderTabBar}>
        <Tab.Screen name="Send" options={{title: '보내기'}} component={SendTab} />
        <Tab.Screen name="Album" options={{title: '가족 앨범'}} component={AlbumTab} />
        <Tab.Screen name="Print" options={{title: '종이 소식지'}} component={PrintTab} />
      </Tab.Navigator>
      <NewConnectionBanner api={api} onView={() => navigation.navigate('Tabs', {screen: 'Album'} as never)} />
    </ToastProvider>
  );
}

export function ChildStack({initialRouteName = 'Gate'}: {initialRouteName?: keyof ChildParams}) {
  return (
    <AudienceProvider value="child">
      <ToastProvider>
        <Stack.Navigator initialRouteName={initialRouteName} screenOptions={stackScreenOptions(Platform.OS)}>
          <Stack.Screen name="Gate" component={ChildGate} />
          <Stack.Screen name="Login" component={ChildLogin} />
          <Stack.Screen name="LoginEmail" component={ChildLoginEmail} />
          <Stack.Screen name="LoginCode" component={ChildLoginCode} />
          <Stack.Screen name="Relation" component={RelationScreen} />
          <Stack.Screen name="FamilyRoomSetup" component={FamilyRoomSetupRoute} />
          <Stack.Screen name="SundayInbox" component={SundayInboxRoute} />
          <Stack.Screen name="FamilyMemoryBook" component={FamilyMemoryBookRoute} />
          <Stack.Screen name="Subscription" component={ChildSubscriptionRoute} />
          <Stack.Screen name="Code" component={ChildCodeScreen} />
          <Stack.Screen name="Wait" component={ChildWaitScreen} />
          <Stack.Screen name="Tabs" component={Tabs} />
          <Stack.Screen name="Settings" component={ChildSettings} />
          <Stack.Screen name="AppInfo" component={ChildAppInfo} />
          <Stack.Screen name="PgPolicy" component={ChildPgPolicyScreen} />
          <Stack.Screen name="DeleteAccount">{() => <DeleteAccountScreen role="child" />}</Stack.Screen>
          <Stack.Screen name="AccountDeletion" component={ChildAccountDeletionRoute} />
          <Stack.Screen name="DeleteDone" component={DeleteDoneScreen} />
          <Stack.Screen name="Web" component={WebScreen} />
          <Stack.Screen name="Oss" component={OssScreen} />
        </Stack.Navigator>
      </ToastProvider>
    </AudienceProvider>
  );
}
