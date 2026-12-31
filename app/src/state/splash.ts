import {createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {DeviceEventEmitter, NativeModules, Platform} from 'react-native';

// 스플래시 이어가기(SPL_A, docs/design/v3/splash/NOTES-splash.md).
// 1) 네이티브 스플래시: 화면 틀(AppRoot)이 마운트될 때마다 한 번 걷는다 — 루트가 그려지고, 가운데 164 심볼이 떠 있으면 그 그림까지
//    불러와진 뒤(useNativeSplashHandOff). 네이티브는 액티비티 onCreate 마다 대기를 다시 걸므로(글자 크기 변경 등으로 재생성)
//    프로세스에 한 번이 아니라 마운트마다(D-22 후속). 3초 안전장치는 네이티브(MainActivity)와 JS 양쪽.
// 2) 첫 화면 심볼 이동: 실행당 한 번, 가운데 164 심볼(네이티브 스플래시와 같은 크기)이 첫 화면 워드마크 옆 40 자리로 날아간다.
// offscreen: 목표 자리가 첫 화면 밖(글자 1.6배 이상 '질문 먼저' 배치에서 워드마크 줄이 질문·버튼 아래, D-55)
// — 날아가지 않고 제자리에서 흐려진다. 위치(x·y·size)는 쓰지 않는다
export type SplashTarget = {x: number; y: number; size: number; offscreen?: boolean};

// 시작 대기(boot): 앱이 켜진 뒤 첫 "진짜 화면"이 나올 때까지 어느 경로든(첫 실행·어르신·자녀 세션·오프라인)
// 스플래시와 같은 심볼 대기 화면 하나만 보인다. 첫 로딩 중인 화면은 useBootLoading(true) 로 알린다.
// 대기 중인 화면이 하나도 없는 상태가 잠깐(BOOT_GRACE_MS) 이어지면 시작 대기를 끝낸다(화면 교체 사이 틈은 무시).
export const BOOT_GRACE_MS = 150;
let bootDone = false;
let loaders = 0;
let endTimer: ReturnType<typeof setTimeout> | null = null;
let flightDone = false;
let target: SplashTarget | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(l => l());

// 언제 부를지는 useNativeSplashHandOff 가 정한다. 네이티브 hide 는 몇 번 불러도 같다(ready = true)
type SplashNative = {hide?: (id: number) => void; waitId?: unknown; safetyLeftMs?: unknown; removedId?: unknown};
const splashNative = () => (NativeModules as {SplashModule?: SplashNative}).SplashModule;

// 지금 화면 틀의 대기 번호(마운트 때 한 번). 옛 틀 JS 의 늦은 hide 가 새 틀의 대기를 풀지 않게 hide 에 함께 보낸다(리뷰 5차).
// 메서드가 없으면(시험·다른 환경) -1
function readWaitId() {
  const ask = splashNative()?.waitId;
  const id = typeof ask === 'function' ? (ask as () => unknown)() : undefined;
  return typeof id === 'number' && Number.isFinite(id) ? id : -1;
}

// 이 화면 틀의 스플래시 복사본을 네이티브가 이미 뗐는지(같은 틀에서 다시 마운트). null = 뗌 추적을 쓰지 않음:
// 메서드가 없거나(옛 빌드·다른 환경), Android 11 이하(라이브러리가 스플래시 뷰를 앱 창 안에 그려 '복사본이 붙기 전 앱 프레임' 경합이
// 없다 — 덮개·심볼 대기를 붙이면 다시 만든 틀이 늦게 걷힐 뿐이라 이 PR 전 동작, 리뷰 4차)
function readRemovedId(): number | null {
  const ask = splashNative()?.removedId;
  if (typeof ask !== 'function' || (Platform.OS === 'android' && Number(Platform.Version) < 31)) {
    return null;
  }
  const id = (ask as () => unknown)();
  return typeof id === 'number' && Number.isFinite(id) ? id : -1;
}
// 걷기를 부른 뒤 뗌 알림(SplashRemoved)을 기다리는 상한 — 안전망. 알림은 에뮬레이터에서 걷기 뒤 약 0.1초지만 느린 기기·높은 부하에서는
// 수백 ms 일 수 있다(리뷰 high 1차: 짧으면 같은 화면 튐이 다시 난다). 스플래시가 없는 틀(글자 크기 변경으로 다시 만듦)은
// 네이티브가 onCreate 에서 바로 '뗌' 으로 적어 기다리지 않는다. 기다리는 동안 덮개는 스플래시와 같은 그림이다
export const SPLASH_REMOVE_WAIT_MS = 1500;

export function hideNativeSplash(waitId: number) {
  splashNative()?.hide?.(waitId);
}

export const JS_SPLASH_SAFETY_MS = 3000; // 네이티브 SplashState.SAFETY_MS 와 같다
// 루트가 그려진 뒤 심볼 그림 이벤트를 기다리는 상한. 캐시된 그림을 다시 그릴 때 등 이벤트가 오지 않아도 3초씩 남지 않게(리뷰 10차).
// 첫 디코딩은 실측 수십 ms(에뮬레이터 재부팅 직후 첫 실행에서도 마운트 → 걷기 17ms)라 넉넉하다
export const SYMBOL_LOAD_CAP_MS = 500;
const JS_SAFETY_LEAD_MS = 100;
// JS 안전장치 시간: 네이티브 3초는 화면 틀 onCreate 부터 세므로, 마운트할 때 네이티브에 물은 남은 시간보다 100ms 먼저.
// 마운트부터 3초를 세면 네이티브가 먼저 떼고 심볼이 멈춘 채 남았다(리뷰 3차). 화면 틀마다 다르므로 마운트마다 묻는다(4차).
// 메서드가 없거나 값이 이상하면(시험·다른 환경) 3초
function jsSafetyMs() {
  const ask = splashNative()?.safetyLeftMs;
  const left = typeof ask === 'function' ? (ask as () => unknown)() : undefined;
  return typeof left === 'number' && Number.isFinite(left)
    ? Math.max(0, Math.min(JS_SPLASH_SAFETY_MS, left - JS_SAFETY_LEAD_MS))
    : JS_SPLASH_SAFETY_MS;
}

// 이 화면 틀(AppRoot 마운트)이 네이티브 스플래시를 넘겨받았는지. AppRoot 가 useNativeSplashHandOff 의 hidden 을 내려 준다.
// 프로세스에 하나로 두면 글자 크기 변경으로 다시 만든 틀이 넘겨받기 전인데도 '넘겨받음'으로 읽혔다(리뷰 8차).
// AppRoot 밖(화면 단위 시험 등)에는 네이티브 스플래시가 없으므로 기본값 true
export const SplashHandOffContext = createContext(true);

// 네이티브 스플래시 넘겨주기(화면 틀 마운트마다 한 번): 루트가 처음 그려지고, 164 심볼이 떠 있으면 지금 떠 있는 그 그림까지
// 불러와진 뒤에 걷는다. 네이티브는 퇴장 애니메이션 없이 바로 떼므로(MainActivity) 아래 화면에 같은 심볼이 이미 그려져 있어야 한다.
// 루트 onLayout 에 바로 걷으면 그림이 디코딩 전이라 빈 종이색이 비쳤다(D-22 staging release 녹화 12-17).
// - 심볼 그림은 대기 → 날아가기 내내 같은 Image 다(SplashOverlay). 심볼이 없어지면(오프라인 화면) 그때 걷는다.
// - 그림을 못 불러와도(onError) 걷는다. 루트가 그려진 뒤 그림 이벤트는 SYMBOL_LOAD_CAP_MS 까지만 기다린다.
//   루트도 안 그려지면 네이티브 안전장치보다 조금 먼저 걷는다(jsSafetyMs, hidden 이 켜져 날아가기·첫 화면 모션이 멈춘 채 남지 않게).
// hidden: 걷었는지. 날아가는 심볼과 첫 화면 등장 모션은 걷은 뒤에 움직인다(스플래시 밑에서 먼저 움직이지 않게).
// 네이티브 스플래시 모듈이 없으면(iOS 는 시스템 LaunchScreen 이 첫 프레임에 걷힘, 다른 화면 시험) 처음부터 걷힌 것으로 본다
export function useNativeSplashHandOff(symbolUp: boolean) {
  const [waitId] = useState(readWaitId); // 이 마운트(화면 틀)의 대기 번호
  const noNative = typeof splashNative()?.hide !== 'function';
  // 이 틀이 이미 '뗌' 이면(스플래시 없이 다시 만든 틀·네이티브 안전장치가 먼저 걷음) 처음부터 걷힘 — 덮개를 한 프레임도 그리지 않는다.
  // 그래도 걷기(hide)는 부른다(done 은 따로): 대기 조건이 그리기를 막고 있다(D-50)
  const [hidden, setHidden] = useState(() => noNative || readRemovedId() === waitId);
  const [tracking] = useState(() => !noNative && readRemovedId() !== null); // 뗌 추적(걷힘 = 복사본 뗌 뒤)
  // 걷힘 전 덮개: 뗌 추적 중에만 앱이 스플래시와 같은 종이·심볼로 화면을 덮는다(AppRoot cover)
  const covering = tracking && !hidden;
  const done = useRef(noNative);
  const laid = useRef(false);
  const loaded = useRef(false);
  // 걷힘 전 덮개는 시작 대기·날아가기가 아니어도 164 심볼을 그린다(AppRoot cover — 다시 만든 틀·오프라인). 그 그림이 불러와지기 전에
  // 걷으면 D-22 의 심볼 없는 빈 종이 프레임이 다시 나므로, 덮개가 있는 동안은 심볼이 떠 있는 것으로 본다(D-56 리뷰 2차)
  const up = symbolUp || covering;
  const shown = useRef(up); // 커밋된 값(그리는 중에는 쓰지 않는다)
  // 걷힘(hidden) = 네이티브가 스플래시 복사본까지 뗀 뒤(D-56). 바로 떼기라도 시스템이 복사본을 앱 창에 붙이기 전에 앱 프레임이
  // 한 번 보일 수 있어, 그때까지 종이 덮개를 유지하고 날아가기·첫 화면 모션도 미룬다(스플래시 밑에서 끝나 버리지 않게).
  // 뗌 알림을 쓰지 않는 네이티브(removedId 없음 — 옛 빌드·시험)는 걷기를 부르면 바로 걷힌 것으로 본다
  const removeWait = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tryHide = useCallback((force = false) => {
    if (done.current) {
      return;
    }
    if (!force && (!laid.current || (shown.current && !loaded.current))) {
      return;
    }
    done.current = true;
    hideNativeSplash(waitId);
    const removed = readRemovedId();
    if (removed === null || removed === waitId) {
      setHidden(true);
      return;
    }
    removeWait.current = setTimeout(() => setHidden(true), SPLASH_REMOVE_WAIT_MS);
  }, [waitId]);
  // 뗌 알림: 이 틀의 번호만. 네이티브 안전장치가 JS 보다 먼저 걷은 경우도 여기로 온다
  useEffect(() => {
    if (readRemovedId() === null) {
      return;
    }
    // 걷힘만 켠다. 걷기(hide)는 그래도 부른다(done 은 그대로) — 스플래시 없는 틀은 '뗌' 이어도 대기 조건이 그리기를 막고 있다(D-50)
    const removedNow = () => {
      if (removeWait.current) {
        clearTimeout(removeWait.current); // 알림이 왔으면 상한 타이머는 필요 없다
        removeWait.current = null;
      }
      setHidden(true);
    };
    const sub = DeviceEventEmitter.addListener('SplashRemoved', (id: unknown) => {
      if (id === waitId) {
        removedNow();
      }
    });
    // 리스너 등록은 그린 뒤에 걸린다 — 그 사이에 지나간 알림은 버려졌으므로 뗀 번호를 한 번 더 본다(네이티브는 번호를 적은 뒤 알림, 리뷰 3차)
    if (readRemovedId() === waitId) {
      removedNow();
    }
    return () => {
      sub.remove();
      if (removeWait.current) {
        clearTimeout(removeWait.current);
      }
    };
  }, [waitId]);
  useLayoutEffect(() => {
    if (shown.current !== up) {
      shown.current = up;
      if (up) {
        loaded.current = false; // 심볼이 새로 붙으면(새 Image) 다시 기다린다
      }
    }
    tryHide();
  }, [up, tryHide]);
  useEffect(() => {
    const t = setTimeout(() => tryHide(true), jsSafetyMs());
    return () => clearTimeout(t);
  }, [tryHide]);
  const capTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (capTimer.current) {
      clearTimeout(capTimer.current);
    }
  }, []);
  const onRootLayout = useCallback(() => {
    if (!laid.current) {
      capTimer.current = setTimeout(() => tryHide(true), SYMBOL_LOAD_CAP_MS);
    }
    laid.current = true;
    tryHide();
  }, [tryHide]);
  const onSymbolLoad = useCallback(() => {
    loaded.current = true;
    tryHide();
  }, [tryHide]);
  return {hidden, covering, onRootLayout, onSymbolLoad};
}

export function flightPending() {
  return !flightDone;
}
export function finishFlight() {
  flightDone = true;
  emit();
}
// 첫 화면이 워드마크 옆 심볼의 창 기준 위치를 알려 준다. null = 새 첫 화면이 마운트되어 옛 배치의 목표를 비움
export function setSplashTarget(t: SplashTarget | null) {
  target = t;
  emit();
}

function useSplashStore<T>(read: () => T): T {
  const [v, setV] = useState(read);
  useEffect(() => {
    const l = () => setV(read);
    listeners.add(l);
    l();
    return () => {
      listeners.delete(l);
    };
  }, [read]);
  return v;
}
const readTarget = () => target;
const readLanded = () => flightDone;
export const useSplashTarget = () => useSplashStore(readTarget);
export const useBootActive = () => useSplashStore(readBoot);
// 날아오는 심볼이 도착했는지(도착 전에는 첫 화면의 진짜 심볼을 숨겨 두 개가 겹쳐 보이지 않게)
export const useSplashLanded = () => useSplashStore(readLanded);
// 첫 화면 등장 모션을 시작해도 되는지: 이 화면 틀이 네이티브를 넘겨받았고 시작 대기 덮개도 걷혔다(= 심볼이 날아가기 시작).
// 복원이 끝나도 덮개는 BOOT_GRACE_MS 동안 남아, 넘겨받음만 보면 그동안 덮개 밑에서 모션이 돌았다(리뷰 7차)
export function useFirstScreenMotionReady() {
  const handedOff = useContext(SplashHandOffContext);
  const boot = useBootActive();
  return handedOff && !boot;
}

function scheduleBootEnd() {
  if (bootDone || loaders > 0 || endTimer) {
    return;
  }
  endTimer = setTimeout(() => {
    endTimer = null;
    if (loaders === 0 && !bootDone) {
      bootDone = true;
      emit();
    }
  }, BOOT_GRACE_MS);
}

// 첫 로딩 중인 화면이 부른다(같은 커밋 안에서 등록되도록 layout effect). 시작 대기가 끝난 뒤에는 아무 일도 하지 않는다.
export function useBootLoading(active: boolean) {
  useLayoutEffect(() => {
    if (!active || bootDone) {
      return;
    }
    loaders += 1;
    if (endTimer) {
      clearTimeout(endTimer);
      endTimer = null;
    }
    return () => {
      loaders -= 1;
      scheduleBootEnd();
    };
  }, [active]);
}
// 루트가 처음 그려질 때: 대기 중인 화면이 없으면(바로 첫 화면) 곧 끝낸다
export function kickBoot() {
  scheduleBootEnd();
}
const readBoot = () => !bootDone;
// 시작 대기를 바로 끝낸다(화면 단위 검증이 대기 화면 없이 시작하도록)
export function finishBoot() {
  if (endTimer) {
    clearTimeout(endTimer);
    endTimer = null;
  }
  bootDone = true;
  emit();
}

// 단위 검증용 초기화
export function resetSplash() {
  bootDone = false;
  loaders = 0;
  if (endTimer) {
    clearTimeout(endTimer);
    endTimer = null;
  }
  flightDone = false;
  target = null;
  emit();
}
