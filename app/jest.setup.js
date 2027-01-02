/* eslint-env jest */
jest.mock("react-native-safe-area-context", () =>
  require("react-native-safe-area-context/jest/mock").default,
);

// gorhom 바텀시트(11-25): worklets 는 공식 jest 목, 시트 자체는 공식 목을 바탕으로 손잡이·배경·밖 누르기까지 그리는 목(testUtils/gorhomMock.js).
// 손가락 끌기·스크롤 동시 인식은 네이티브(UI 스레드)라 jest 가 아니라 에뮬레이터 증거로 확인한다(docs/team/qa/evidence/2026-11-25-gorhom)
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('@gorhom/bottom-sheet', () => require('./testUtils/gorhomMock'));

// 환경 설정: 빌드가 만든 env.generated.ts·개인 config.local.ts 가 맥에 있든 없든 테스트는 같은 값(fake + 공개 키 형식)으로 돈다
jest.mock('./src/lib/env.generated', () => ({
  default: {
    APP_ENV: 'local',
    API_MODE: 'fake',
    KAKAO_NATIVE_APP_KEY: '00000000000000000000000000000000',
    GOOGLE_WEB_CLIENT_ID: 'test-web-client.apps.googleusercontent.com',
  },
}), {virtual: true});
jest.mock('./src/lib/config.local', () => ({default: {}}), {virtual: true});

// 복사(src/ui/clipboard.ts)는 공개 API TurboModuleRegistry.get('Clipboard') 로 네이티브 모듈을 부른다(대기열 51 — 깊은 import 경고 제거).
// jest 에는 네이티브가 없어 null 이 되므로, 예전 깊은 import 가 받던 preset 의 Clipboard 목(setString = jest.fn)을 같은 이름으로 돌려준다
{
  const {TurboModuleRegistry} = require('react-native');
  const realGet = TurboModuleRegistry.get;
  // eslint-disable-next-line @react-native/no-deep-imports
  TurboModuleRegistry.get = name => (name === 'Clipboard' ? require('react-native/Libraries/Components/Clipboard/Clipboard').default : realGet(name));
}

// 오디오 네이티브 모듈 모킹(AU-03, 실기기 확인은 QA-04). speech 는 라이브러리가 주는 jest 모의
jest.mock('@mhpdev/react-native-speech', () => require('@mhpdev/react-native-speech/jest'));
jest.mock('react-native-sound', () => {
  const instances = [];
  class Sound {
    constructor(asset, basePath, cb) {
      // 0.13.0 처럼 엄격하게: 첫 줄에서 filename.startsWith 를 부르므로 숫자 자산은 TypeError(리뷰 H1)
      if (typeof asset !== 'string') {
        throw new TypeError('react-native-sound 0.13.0: filename must be a string');
      }
      this.asset = asset;
      this.basePath = typeof basePath === 'function' ? 'FUNCTION' : basePath;
      this.play = jest.fn();
      this.stop = jest.fn();
      this.setVolume = jest.fn();
      this.setSpeed = jest.fn();
      this.setNumberOfLoops = jest.fn();
      this.release = jest.fn();
      instances.push(this);
      (typeof basePath === 'function' ? basePath : cb)?.(null);
    }
  }
  Sound.MAIN_BUNDLE = 'main';
  Sound.setCategory = jest.fn();
  Sound.setMode = jest.fn();
  Sound.enableInSilenceMode = jest.fn();
  Sound.__instances = instances;
  return {__esModule: true, default: Sound};
});
jest.mock('react-native-volume-manager', () => ({
  getRingerMode: jest.fn(() => Promise.resolve(2)),
  getVolume: jest.fn(() => Promise.resolve({volume: 0.5})), // 미디어 소리 크기(읽어 주기 '소리 0' 안내)
  addRingerListener: jest.fn(() => ({remove: jest.fn()})),
  removeRingerListener: jest.fn(),
}));

// 앱 안 웹 화면(AU-07): 네이티브 뷰 대신 받은 설정을 그대로 가진 View(테스트가 보안 설정·주소를 확인)
jest.mock('react-native-webview', () => {
  const React = require('react');
  const {View} = require('react-native');
  const WebView = React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({stopLoading: jest.fn()}));
    return React.createElement(View, {...props, testID: 'webview'});
  });
  return {__esModule: true, WebView, default: WebView};
});

// Firebase 메시징(AU-04): 테스트에는 Firebase 앱이 없다 → getMessaging 이 실패하는 실제 상황과 같게(공급자는 null, 토큰 없음)
jest.mock('@react-native-firebase/messaging', () => ({
  getMessaging: () => {
    throw new Error('No Firebase App (jest)');
  },
}));

// Firebase Crashlytics(O-13): 테스트에는 네이티브 모듈이 없다 → 아무것도 보내지 않는 목. 수집은 firebase.json 에서 기본 끔.
// setUserId·setAttribute(s)·log 는 개인정보 금지 규칙(crashlyticsPrivacy 테스트)이 지킨다 — 목에도 두지 않는다(쓰면 테스트가 바로 깨지게)
jest.mock('@react-native-firebase/crashlytics', () => ({
  getCrashlytics: jest.fn(() => ({})),
  setCrashlyticsCollectionEnabled: jest.fn(() => Promise.resolve()),
  recordError: jest.fn(),
  checkForUnsentReports: jest.fn(() => Promise.resolve(false)),
  sendUnsentReports: jest.fn(),
  deleteUnsentReports: jest.fn(() => Promise.resolve()),
}));

// 네이티브 소셜 로그인 모듈 모킹(실기기 로그인은 리드가 확인)
jest.mock('@react-native-kakao/core', () => ({initializeKakaoSDK: jest.fn(() => Promise.resolve())}));
jest.mock('@react-native-kakao/user', () => ({
  login: jest.fn(() => Promise.resolve({idToken: 'kakao-id-token'})),
  logout: jest.fn(() => Promise.resolve()),
  unlink: jest.fn(() => Promise.resolve()),
}));
jest.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: {
    configure: jest.fn(),
    hasPlayServices: jest.fn(() => Promise.resolve(true)),
    signIn: jest.fn(() => Promise.resolve({type: 'success', data: {idToken: 'google-id-token'}})),
    signOut: jest.fn(() => Promise.resolve(null)),
  },
  isCancelledResponse: r => r && r.type === 'cancelled',
  isErrorWithCode: e => !!e && typeof e.code === 'string',
  statusCodes: {SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED', IN_PROGRESS: 'IN_PROGRESS', PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE'},
}));

// 회귀 방지: 훅 호출 순서가 바뀌었다는 React 경고는 테스트를 실패시킨다(실기기에서 크래시로 이어질 수 있음)
const origError = console.error;
console.error = (...args) => {
  const msg = args.map(a => (typeof a === 'string' ? a : '')).join(' ');
  if (/change in the order of Hooks|Rendered (more|fewer) hooks than/.test(msg)) {
    throw new Error(`[훅 순서] ${msg}`);
  }
  origError(...args);
};
