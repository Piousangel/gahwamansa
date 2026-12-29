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
