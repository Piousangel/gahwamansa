import {useContext} from 'react';
import {NavigationContext} from '@react-navigation/native';

export type NavRoute = {name: string; state?: NavState};
export type NavState = {index?: number; routes: NavRoute[]};

const registry = new Map<string, string>();

export function registerBackDestinations(entries: Record<string, string>): void {
  for (const [k, v] of Object.entries(entries)) {
    registry.set(k, v);
  }
}

export function resolveBackDestination(
  state: NavState | undefined,
  extraTable?: Record<string, string>,
): string | null {
  if (!state || state.routes.length < 2) {
    return null;
  }
  const index = state.index ?? state.routes.length - 1;
  let prev: NavRoute | undefined = state.routes[index - 1];
  while (prev?.state && prev.state.routes.length > 0) {
    prev = prev.state.routes[prev.state.index ?? 0];
  }
  const name = prev?.name === 'Tabs' ? 'Send' : prev?.name;
  if (!name) {
    return null;
  }
  return extraTable?.[name] ?? registry.get(name) ?? null;
}

/**
 * 현재 네비게이션 스택의 직전 화면 목적지 문구를 안전하게 조회한다.
 * NavigationContainer 밖(단위 검증 등)에서도 예외 없이 null을 반환한다.
 */
export function useBackDestination(): string | null {
  const navigation = useContext(NavigationContext);
  if (!navigation) {
    return null;
  }
  return resolveBackDestination(navigation.getState() as unknown as NavState);
}
