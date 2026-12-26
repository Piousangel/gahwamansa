// 9차 출시 품질 고도화 회귀 테스트:
// - ChildAppInfo 법적 행(약관·방침·오픈소스·AI·병원 아님·사업자·문의·버전), 48dp+ 터치, 200% wrap, 오프라인/중복탭 복구
// - KeyboardStep 보기 전용(review) 200%·320dp 다음절 셀 flexWrap
// - NewConnectionBanner 200%·소형 화면 스택/wrap, 48dp+ 터치, 스크린리더 announce 1회·타임아웃 연장, 같은 틱 중복 탭 차단, 언마운트 가드
// - 잔여 자녀 화면(ChildReport·FamilyPushRow·ChildSettings·TitleDupNotice) 200% wrap 및 저장 중 닫힘/언마운트 가드
import React from 'react';
import {AccessibilityInfo, Linking, PermissionsAndroid, Platform, StyleSheet, View} from 'react-native';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react-native';
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {ChildAppInfo} from '../src/features/child/ChildAppInfo';
import {ChildSettings} from '../src/features/child/ChildSettings';
import {FamilyPushRow} from '../src/features/child/FamilyPushRow';
import {ChildReport} from '../src/features/home/ChildReport';
import {BANNER_MS, NewConnectionBanner} from '../src/features/home/NewConnectionBanner';
import {TitleDupNotice} from '../src/features/home/TitleDupNotice';
import {KeyboardStep} from '../src/features/course/KeyboardStep';
import {WebScreen} from '../src/app/WebScreen';
import {OssScreen} from '../src/app/OssScreen';
import {SessionContext, type Session} from '../src/app/session';
import {EMPTY_PICKS} from '../src/features/course/fiveSteps';
import {OfflineError, type Api, type TodayContent} from '../src/features/types';
import {ToastProvider} from '../src/ui/Toast';
import {AudienceProvider} from '../src/ui/ds';
import {createFakeApi} from '../src/features/fakeApi';
import {memoryStore} from '../src/lib/kvStore';
import {setVoiceClipsForTest} from '../src/audio/voiceClips';
import * as envMod from '../src/lib/env';
import * as appLink from '../src/shared/appLink';
import * as a11y from '../src/ui/a11y';
import {boldRoles} from '../testUtils/designRules';

function makeSession(api: Api, content: TodayContent | null = null): Session {
  return {
    api,
    content,
    consented: content?.consented ?? false,
    done: content?.completed_steps ?? [],
    streak: content?.streak ?? 0,
    sync: async () => content,
    startToday: async () => content,
    syncError: null,
    applyStep: () => {},
    applyAnswer: () => {},
    setConsented: () => {},
    five: false,
    picks: EMPTY_PICKS,
    setPicks: () => {},
    applySaved: () => {},
    clear: () => {},
    resetRole: () => {},
  };
}

let mockWin = {width: 360, height: 780, scale: 2.75, fontScale: 1};
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWin,
}));

type Info = ReturnType<typeof import('../src/lib/appInfo').readAppInfo>;
let mockInfo: Partial<Info> = {};
jest.mock('../src/lib/appInfo', () => {
  const actual = jest.requireActual('../src/lib/appInfo');
  return {...actual, readAppInfo: () => ({...actual.readAppInfo(), ...mockInfo})};
});

afterEach(() => {
  mockWin = {width: 360, height: 780, scale: 2.75, fontScale: 1};
  mockInfo = {};
  setVoiceClipsForTest(null);
  jest.restoreAllMocks();
  jest.useRealTimers();
});

function SettingsStub({navigation}: {navigation: {navigate: (name: string) => void}}) {
  return (
    <View testID="settings-stub">
      <View testID="go-appinfo" onTouchEnd={() => navigation.navigate('AppInfo')} />
    </View>
  );
}

function renderChildAppInfo(opts?: {withBack?: boolean}) {
  const Stack = createNativeStackNavigator();
  const initial = opts?.withBack ? 'Settings' : 'AppInfo';
  return render(
    <NavigationContainer
      initialState={
        opts?.withBack
          ? {index: 1, routes: [{name: 'Settings'}, {name: 'AppInfo'}]}
          : undefined
      }>
      <Stack.Navigator initialRouteName={initial} screenOptions={{headerShown: false}}>
        <Stack.Screen name="Settings" component={SettingsStub as never} />
        <Stack.Screen name="AppInfo" component={ChildAppInfo} />
        <Stack.Screen name="Web" component={WebScreen} />
        <Stack.Screen name="Oss" component={OssScreen} />
      </Stack.Navigator>
    </NavigationContainer>,
  );
}

describe('1. ChildAppInfo 법적 행·200% wrap·접근성·오류 복구', () => {
  test('법률 §3 순서로 모든 법적 행과 고지가 보이고, 터치 48dp 이상·버전 줄 flexWrap·R-04 굵은 역할 2개 이내를 지킨다', () => {
    renderChildAppInfo();
    const ids = [
      'child-appinfo-terms',
      'child-appinfo-privacy',
      'child-appinfo-oss',
      'ai-notice',
      'child-not-medical',
      'child-appinfo-business',
      'child-appinfo-contact',
    ];
    const found = screen.UNSAFE_root
      .findAll(n => ids.includes(n.props?.testID))
      .map(n => n.props.testID as string);
    expect([...new Set(found)]).toEqual(ids);

    for (const id of ['child-appinfo-terms', 'child-appinfo-privacy', 'child-appinfo-oss', 'child-appinfo-business', 'child-appinfo-contact']) {
      expect(StyleSheet.flatten(screen.getByTestId(id).props.style).minHeight).toBeGreaterThanOrEqual(48);
    }
    const ver = screen.queryByTestId('version-tap') ?? screen.getByTestId('version-line');
    const verStyle = StyleSheet.flatten(ver.props.style);
    expect(verStyle.minHeight).toBeGreaterThanOrEqual(48);
    expect(verStyle.flexWrap).toBe('wrap');

    expect(screen.getByText('병원 앱이 아니고, 안부나 안전을 확인하는 서비스가 아니에요')).toBeTruthy();
    expect(within(screen.getByTestId('child-appinfo-terms')).getByText('[설정 필요]')).toBeTruthy();
    // R-04: 굵은 역할은 제목(title) + AI 고지 제목(heading) 둘뿐
    expect(boldRoles(screen.UNSAFE_root).length).toBeLessThanOrEqual(2);
  });

  test('이용약관·개인정보 처리방침: useInAppWeb 경유, 오프라인 배너 표시·복귀 시 제거, 확인 중 busy 및 같은 틱 중복 탭 차단', async () => {
    mockInfo = {
      termsUrl: 'https://example.test/terms.html',
      privacyUrl: 'https://example.test/privacy.html',
    };
    let releaseTerms!: (v: 'offline') => void;
    const openWeb = jest
      .spyOn(appLink, 'openInAppWeb')
      .mockImplementationOnce(() => new Promise(r => (releaseTerms = r)))
      .mockImplementationOnce(async (target, nav) => {
        nav(target);
        return 'opened';
      });
    const announceSpy = jest.spyOn(a11y, 'announce').mockImplementation(() => {});

    renderChildAppInfo();

    // 같은 틱 두 번 눌러도 1회만 호출·announce 1회
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-appinfo-terms'));
      fireEvent.press(screen.getByTestId('child-appinfo-terms'));
      fireEvent.press(screen.getByTestId('child-appinfo-privacy'));
    });
    expect(openWeb).toHaveBeenCalledTimes(1);
    expect(announceSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('child-appinfo-terms').props.accessibilityState).toMatchObject({busy: true});

    await act(async () => {
      releaseTerms('offline');
    });
    await waitFor(() => expect(screen.getByTestId('app-info-offline')).toBeTruthy());
    expect(screen.getByTestId('child-appinfo-terms').props.accessibilityState).toMatchObject({busy: false});

    // 두 번째 탭: 앱 안 웹 화면 열림 → 돌아오면 오프라인 배너 제거
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-appinfo-privacy'));
    });
    await waitFor(() => expect(screen.getByTestId('web-page')).toBeTruthy());
    await act(async () => {
      fireEvent.press(screen.getByRole('button', {name: /앱 정보로/}));
    });
    await waitFor(() => expect(screen.getByTestId('child-appinfo-terms')).toBeTruthy());
    expect(screen.queryByTestId('app-info-offline')).toBeNull();
  });

  test('오픈소스 라이선스 → Oss 화면 이동', async () => {
    renderChildAppInfo();
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-appinfo-oss'));
    });
    await waitFor(() => expect(screen.getByText('이 앱을 만드는 데 쓴 공개 소프트웨어예요')).toBeTruthy());
  });

  test('사업자 정보 펼침/접힘 + 문의하기 메일 제목/예외 안전 + AI 음성 고지(있을 때만)', async () => {
    mockInfo = {
      business: {name: '행복가게', ceo: '홍길동', regNo: '123-45-67890', address: '서울시 종로구 1'},
      contactEmail: 'help@example.test',
    };
    setVoiceClipsForTest({'늘 고마워요': 1});
    const openURL = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no mail app'));

    renderChildAppInfo();
    expect(within(screen.getByTestId('ai-notice')).getByText('읽어 주는 목소리는 AI가 만든 목소리예요. 사람이 읽은 게 아니에요')).toBeTruthy();

    const biz = screen.getByTestId('child-appinfo-business');
    expect(biz.props.accessibilityState).toMatchObject({expanded: false});
    expect(screen.queryByTestId('child-appinfo-business-detail')).toBeNull();
    await act(async () => {
      fireEvent.press(biz);
    });
    expect(screen.getByTestId('child-appinfo-business').props.accessibilityState).toMatchObject({expanded: true});
    expect(within(screen.getByTestId('child-appinfo-business-detail')).getByText('사업자등록번호 123-45-67890')).toBeTruthy();

    const contact = screen.getByTestId('child-appinfo-contact');
    expect(contact.props.accessibilityRole).toBe('link');
    await act(async () => {
      fireEvent.press(contact);
    });
    expect(openURL).toHaveBeenCalledWith(
      expect.stringContaining('mailto:help@example.test?subject=%5B%EA%B0%80%ED%99%94%EB%A7%8C%EC%82%AC%EC%84%B1%5D'),
    );
  });

  test('canGoBack=true(BackBar 포함)·production 환경에서는 [설정 필요] 미노출 및 R-04 자녀 상한(3개 이내) 유지', () => {
    jest.spyOn(envMod, 'getAppEnv').mockReturnValue({...envMod.DEFAULT_ENV, APP_ENV: 'production'});
    renderChildAppInfo({withBack: true});
    expect(screen.getByRole('button', {name: /설정으로/})).toBeTruthy();
    expect(screen.queryByText('[설정 필요]')).toBeNull();
    expect(screen.getByTestId('version-line')).toBeTruthy();
    // R-04 자녀 상한 3 이내: BackBar 레거시 굵기('24/') + 화면 자체 ds 굵은 역할 2개('title'·'heading')
    const roles = boldRoles(screen.UNSAFE_root);
    expect(roles.length).toBeLessThanOrEqual(3);
    expect(roles).toEqual(expect.arrayContaining(['title', 'heading']));
  });

  test('openWeb 대기 중 Oss 이동(비포커스) 또는 뒤로가기(언마운트) 시 늦게 도착한 응답이 Web 을 강제 push 하지 않는다', async () => {
    mockInfo = {termsUrl: 'https://example.test/terms.html'};

    // (1) Oss 로 이동해 비포커스 상태가 된 뒤 resolve
    let finishFirst!: () => void;
    jest.spyOn(appLink, 'openInAppWeb').mockImplementationOnce(
      (target, nav) =>
        new Promise(res => {
          finishFirst = () => {
            nav(target);
            res('opened');
          };
        }),
    );
    const view1 = renderChildAppInfo({withBack: true});
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-appinfo-terms'));
    });
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-appinfo-oss'));
    });
    await waitFor(() => expect(screen.getByText('이 앱을 만드는 데 쓴 공개 소프트웨어예요')).toBeTruthy());
    await act(async () => {
      finishFirst();
    });
    expect(screen.queryByTestId('web-page')).toBeNull();
    expect(screen.getByText('이 앱을 만드는 데 쓴 공개 소프트웨어예요')).toBeTruthy();
    view1.unmount();

    // (2) 뒤로가기로 언마운트된 뒤 resolve
    let finishSecond!: () => void;
    jest.spyOn(appLink, 'openInAppWeb').mockImplementationOnce(
      (target, nav) =>
        new Promise(res => {
          finishSecond = () => {
            nav(target);
            res('opened');
          };
        }),
    );
    renderChildAppInfo({withBack: true});
    await act(async () => {
      fireEvent.press(screen.getByTestId('child-appinfo-terms'));
    });
    await act(async () => {
      fireEvent.press(screen.getByRole('button', {name: /설정으로/}));
    });
    await waitFor(() => expect(screen.getByTestId('settings-stub')).toBeTruthy());
    await act(async () => {
      finishSecond();
    });
    expect(screen.queryByTestId('web-page')).toBeNull();
    expect(screen.getByTestId('settings-stub')).toBeTruthy();
  });
});

describe('2. KeyboardStep 보기 전용(review) 200%·320dp 셀 wrap', () => {
  test('200%·320×640 다음절(4글자) 낱말에서도 ReviewCells 가 flexWrap 으로 줄바꿈되고 칸 크기를 유지한다', async () => {
    mockWin = {width: 320, height: 640, scale: 2.75, fontScale: 2};
    const api = createFakeApi({linked: true, consented: true, completedSteps: ['photo', 'question', 'hangul']});
    const content = (await api.getTodayContent())!;
    const longWord: TodayContent = {...content, photo: {...content.photo!, keyword: '해바라기'}};
    const Stack = createNativeStackNavigator();
    render(
      <SessionContext.Provider value={makeSession(api, longWord)}>
        <NavigationContainer>
          <Stack.Navigator screenOptions={{headerShown: false}}>
            <Stack.Screen name="KeyboardStep" component={KeyboardStep as never} initialParams={{review: true}} />
          </Stack.Navigator>
        </NavigationContainer>
      </SessionContext.Provider>,
    );
    const group = await screen.findByLabelText('오늘의 낱말, 해바라기');
    const groupStyle = StyleSheet.flatten(group.props.style);
    expect(groupStyle.flexWrap).toBe('wrap');
    expect(groupStyle.gap).toBe(10);

    for (let i = 0; i < 4; i++) {
      const cell = StyleSheet.flatten(screen.getByTestId(`kb-review-cell-${i}`, {includeHiddenElements: true}).props.style);
      expect(cell.flexBasis).toBe(96);
      expect(cell.maxWidth).toBe(96);
      expect(cell.flexShrink).toBe(1);
      expect(cell.aspectRatio).toBe(1);
    }
  });
});

describe('3. NewConnectionBanner 200% wrap·접근성·중복 탭·언마운트', () => {
  async function setupBanner(parents = [{title: '엄마'}, {title: '할아버지'}]) {
    const store = memoryStore();
    await store.setItem('seen_parent_ids_v1:fake-account', JSON.stringify(['parent-1']));
    const api = createFakeApi({parents});
    const onView = jest.fn();
    return {store, api, onView};
  }

  test('일반(360dp·100%)은 가로 row + flexWrap, 200%·320dp 에서는 세로 column + flexWrap nowrap, 보기 버튼 48dp+·announce 1회', async () => {
    const announceSpy = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const normal = await setupBanner();
    const viewNormal = render(<NewConnectionBanner api={normal.api} onView={normal.onView} store={normal.store} />);
    const boxNormal = await screen.findByTestId('n3-banner');
    const normalStyle = StyleSheet.flatten(boxNormal.props.style);
    expect(normalStyle.flexDirection).toBe('row');
    expect(normalStyle.flexWrap).toBe('wrap');
    viewNormal.unmount();
    announceSpy.mockClear();

    mockWin = {width: 320, height: 640, scale: 2.75, fontScale: 2};
    const {store, api, onView} = await setupBanner();
    render(<NewConnectionBanner api={api} onView={onView} store={store} />);
    const box = await screen.findByTestId('n3-banner');
    const style = StyleSheet.flatten(box.props.style);
    expect(style.flexDirection).toBe('column');
    expect(style.flexWrap).toBe('nowrap');
    expect(box.props.accessibilityLiveRegion).toBeUndefined();

    expect(announceSpy).toHaveBeenCalledTimes(1);
    expect(announceSpy).toHaveBeenCalledWith('할아버지 폰과 연결됐어요. 고르신 답을 보여 줄지는 할아버지께서 정해요');

    const btn = screen.getByRole('button', {name: '보기'});
    expect(StyleSheet.flatten(btn.props.style).minHeight).toBeGreaterThanOrEqual(48);
    expect(btn.props.accessibilityHint).toBe('할아버지 폰과 연결됐어요');
  });

  test('보기 버튼을 같은 틱에 두 번 눌러도 onView 는 1회만 호출된다', async () => {
    const {store, api, onView} = await setupBanner();
    render(<NewConnectionBanner api={api} onView={onView} store={store} />);
    await screen.findByTestId('n3-banner');
    const btn = screen.getByRole('button', {name: '보기'});
    await act(async () => {
      fireEvent.press(btn);
      fireEvent.press(btn);
    });
    expect(onView).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('n3-banner')).toBeNull();
  });

  test('화면 읽기(TalkBack) 켜짐이면 자동 닫힘 시간이 2배로 연장되고, 표시 중 비동기 false→true 전환에도 announce 는 1회만 호출된다', async () => {
    jest.useFakeTimers();
    let readerOn = false;
    jest.spyOn(a11y, 'useScreenReader').mockImplementation(() => readerOn);
    const announceSpy = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    const {store, api, onView} = await setupBanner();
    const view = render(<NewConnectionBanner api={api} onView={onView} store={store} />);
    await waitFor(() => expect(screen.getByTestId('n3-banner')).toBeTruthy());
    expect(announceSpy).toHaveBeenCalledTimes(1);

    // 배너가 뜬 뒤 비동기로 TalkBack 활성화 감지(false → true)
    readerOn = true;
    view.rerender(<NewConnectionBanner api={api} onView={onView} store={store} />);
    expect(announceSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      jest.advanceTimersByTime(BANNER_MS + 100);
    });
    expect(screen.getByTestId('n3-banner')).toBeTruthy();

    await act(async () => {
      jest.advanceTimersByTime(BANNER_MS);
    });
    expect(screen.queryByTestId('n3-banner')).toBeNull();
  });

  test('조회 중 언마운트돼도 응답 도착 시 예외 없이 무시되고 seen 기록을 소실하지 않는다', async () => {
    const {store, api, onView} = await setupBanner();
    let release!: () => void;
    const orig = api.fetchChildSummary.bind(api);
    const fetchSpy = jest.spyOn(api, 'fetchChildSummary').mockImplementationOnce(
      () =>
        new Promise(res => {
          release = () => orig().then(res);
        }),
    );
    const view = render(<NewConnectionBanner api={api} onView={onView} store={store} />);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    view.unmount();
    await act(async () => {
      release();
    });
    expect(onView).not.toHaveBeenCalled();
    expect(await store.getItem('seen_parent_ids_v1:fake-account')).toBe(JSON.stringify(['parent-1']));
  });
});

describe('4. 잔여 자녀 화면 200% wrap 및 모달 저장 중 닫힘 차단', () => {
  test('ChildReport 가족 영구 보관함·월간 앨범 행은 200%·320dp 에서 flexWrap 으로 줄바꿈된다', async () => {
    mockWin = {width: 320, height: 640, scale: 2.75, fontScale: 2};
    const api = createFakeApi({
      consented: true,
      parentTitle: '엄마',
      history: [{answeredDate: '2026-12-20', promptShort: '봄과 가을 중', choiceLabel: '가을', optionA: '봄', optionB: '가을'}],
    });
    const Stack = createNativeStackNavigator();
    render(
      <SessionContext.Provider value={makeSession(api)}>
        <AudienceProvider value="child">
          <ToastProvider>
            <NavigationContainer>
              <Stack.Navigator screenOptions={{headerShown: false}}>
                <Stack.Screen name="Past" component={ChildReport} />
              </Stack.Navigator>
            </NavigationContainer>
          </ToastProvider>
        </AudienceProvider>
      </SessionContext.Provider>,
    );
    const topic = await screen.findByTestId('child-past-topic');
    const style = StyleSheet.flatten(topic.props.style);
    expect(style.flexWrap).toBe('wrap');
    expect(style.minHeight).toBeGreaterThanOrEqual(48);
  });

  test('FamilyPushRow 시스템 알림 꺼짐 행은 200%·320dp 에서 flexWrap·48dp+ 터치를 지킨다', async () => {
    mockWin = {width: 320, height: 640, scale: 2.75, fontScale: 2};
    const prevOS = Platform.OS;
    const prevVer = Platform.Version;
    Object.defineProperty(Platform, 'OS', {value: 'android', configurable: true, writable: true});
    Object.defineProperty(Platform, 'Version', {value: 34, configurable: true, writable: true});
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
    try {
      const api = createFakeApi({consented: true, parentTitle: '엄마', childFamily: true});
      render(
        <AudienceProvider value="child">
          <ToastProvider>
            <FamilyPushRow api={api} />
          </ToastProvider>
        </AudienceProvider>,
      );
      const row = await screen.findByTestId('child-notify-row');
      const style = StyleSheet.flatten(row.props.style);
      expect(style.flexWrap).toBe('wrap');
      expect(style.minHeight).toBeGreaterThanOrEqual(48);
    } finally {
      Object.defineProperty(Platform, 'OS', {value: prevOS, configurable: true, writable: true});
      Object.defineProperty(Platform, 'Version', {value: prevVer, configurable: true, writable: true});
    }
  });

  test('ChildSettings 부르는 이름 행은 값이 길어도 200%·320dp 에서 내부가 flexWrap 으로 줄바꿈된다', async () => {
    mockWin = {width: 320, height: 640, scale: 2.75, fontScale: 2};
    const api = createFakeApi({consented: true, parentTitle: '할아버지'});
    const Stack = createNativeStackNavigator();
    render(
      <SessionContext.Provider value={makeSession(api)}>
        <AudienceProvider value="child">
          <ToastProvider>
            <NavigationContainer>
              <Stack.Navigator screenOptions={{headerShown: false}}>
                <Stack.Screen name="Settings" component={ChildSettings} />
              </Stack.Navigator>
            </NavigationContainer>
          </ToastProvider>
        </AudienceProvider>
      </SessionContext.Provider>,
    );
    const row = await screen.findByRole('button', {name: '부르는 이름, 할아버지'});
    const main = row.findAllByType(View).find(v => StyleSheet.flatten(v.props.style)?.flexWrap === 'wrap');
    expect(main).toBeTruthy();
    expect(StyleSheet.flatten(row.props.style).minHeight).toBeGreaterThanOrEqual(48);
  });

  test('TitleDupNotice: 호칭 저장 중에는 시트 닫기·다음에·선택 변경이 차단되고, 언마운트 후 응답해도 콜백을 부르지 않는다', async () => {
    const parents = [
      {parentId: 'p1', title: '엄마', shared: true, connected: true, latest: null, starter: null},
      {parentId: 'p2', title: '엄마', shared: true, connected: true, latest: null, starter: null},
    ];
    const dup = {target: parents[1], taken: ['엄마']};
    const api = createFakeApi({parents: [{title: '엄마'}, {title: '엄마'}]});
    let resolveSave!: (r: {ok: true}) => void;
    const setTitle = jest.spyOn(api, 'setParentTitleFor').mockImplementationOnce(
      () => new Promise(res => (resolveSave = res)),
    );
    const onChanged = jest.fn();

    const view = render(
      <AudienceProvider value="child">
        <ToastProvider>
          <TitleDupNotice api={api} dup={dup} parents={parents} onChanged={onChanged} />
        </ToastProvider>
      </AudienceProvider>,
    );

    await act(async () => {
      fireEvent.press(screen.getByRole('button', {name: '이름 고르기'}));
    });
    const sheet = screen.getByTestId('title-dup-sheet');
    await act(async () => {
      fireEvent.press(within(sheet).getByText('어머니'));
    });
    await act(async () => {
      fireEvent.press(within(sheet).getByRole('button', {name: '이 이름으로 바꾸기'}));
    });
    expect(setTitle).toHaveBeenCalledWith('p2', '어머니');

    // 저장 중에는 '다음에' 비활성, onClose·선택 변경 모두 차단
    const later = within(screen.getByTestId('title-dup-sheet')).getByRole('button', {name: '다음에'});
    expect(later.props.accessibilityState?.disabled).toBe(true);
    await act(async () => {
      fireEvent.press(later);
      fireEvent.press(within(screen.getByTestId('title-dup-sheet')).getByText('아버지'));
    });
    expect(screen.getByTestId('title-dup-sheet')).toBeTruthy();

    // 언마운트 후 resolve 돼도 onChanged 호출 없음
    view.unmount();
    await act(async () => {
      resolveSave({ok: true});
    });
    expect(onChanged).not.toHaveBeenCalled();
  });

  test('TitleDupNotice: 저장 실패(!r.ok 및 예외) 시 잠금이 해제되어 오류 안내 후 재시도·닫기로 복구된다', async () => {
    const parents = [
      {parentId: 'p1', title: '엄마', shared: true, connected: true, latest: null, starter: null},
      {parentId: 'p2', title: '엄마', shared: true, connected: true, latest: null, starter: null},
    ];
    const dup = {target: parents[1], taken: ['엄마']};
    const api = createFakeApi({parents: [{title: '엄마'}, {title: '엄마'}]});
    const setTitle = jest
      .spyOn(api, 'setParentTitleFor')
      .mockResolvedValueOnce({ok: false, reason: 'duplicate_title'})
      .mockRejectedValueOnce(new OfflineError('offline'))
      .mockResolvedValueOnce({ok: true});
    const onChanged = jest.fn();

    render(
      <AudienceProvider value="child">
        <ToastProvider>
          <TitleDupNotice api={api} dup={dup} parents={parents} onChanged={onChanged} />
        </ToastProvider>
      </AudienceProvider>,
    );

    await act(async () => {
      fireEvent.press(screen.getByRole('button', {name: '이름 고르기'}));
    });
    await act(async () => {
      fireEvent.press(within(screen.getByTestId('title-dup-sheet')).getByText('어머니'));
    });

    // (1) !r.ok (duplicate_title) → 오류 표시 + 잠금 해제
    await act(async () => {
      fireEvent.press(within(screen.getByTestId('title-dup-sheet')).getByRole('button', {name: '이 이름으로 바꾸기'}));
    });
    expect(screen.getByTestId('title-dup-error')).toHaveTextContent(/같은 이름이 이미 있어요/);
    expect(within(screen.getByTestId('title-dup-sheet')).getByRole('button', {name: '다음에'}).props.accessibilityState?.disabled).toBeFalsy();

    // (2) 선택 변경 후 예외 throw (OfflineError) → 오프라인 오류 표시 + 잠금 해제
    await act(async () => {
      fireEvent.press(within(screen.getByTestId('title-dup-sheet')).getByText('아버지'));
    });
    await act(async () => {
      fireEvent.press(within(screen.getByTestId('title-dup-sheet')).getByRole('button', {name: '이 이름으로 바꾸기'}));
    });
    expect(screen.getByTestId('title-dup-error')).toHaveTextContent('인터넷이 잠깐 끊겼어요');
    expect(within(screen.getByTestId('title-dup-sheet')).getByRole('button', {name: '다음에'}).props.accessibilityState?.disabled).toBeFalsy();

    // (3) 재시도 성공 → 시트 닫힘 및 onChanged 1회 호출
    await act(async () => {
      fireEvent.press(within(screen.getByTestId('title-dup-sheet')).getByRole('button', {name: '이 이름으로 바꾸기'}));
    });
    expect(setTitle).toHaveBeenCalledTimes(3);
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('title-dup-sheet')).toBeNull();
  });
});
