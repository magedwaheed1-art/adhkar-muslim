import { AppRoute } from '../types';

export interface AppHistoryState {
  __majedNav: true;
  route: AppRoute;
  depth: number;
  adhkarCatId?: number | null;
  tafsirSurah?: number;
  subView?: string | null;
}

export function getNavHistoryState(): Partial<AppHistoryState> | null {
  try {
    const state = window.history.state as Partial<AppHistoryState> | null;
    return state && state.__majedNav ? state : null;
  } catch {
    return null;
  }
}

export function getCurrentNavDepth(): number {
  const state = getNavHistoryState();
  return state && typeof state.depth === 'number' ? state.depth : 0;
}

export function pushSubViewHistory(subView: string, fallbackRoute: AppRoute): void {
  try {
    const prev = getNavHistoryState();
    const nextDepth = getCurrentNavDepth() + 1;
    const nextState: AppHistoryState = {
      __majedNav: true,
      route: prev?.route || fallbackRoute,
      depth: nextDepth,
      adhkarCatId: prev?.adhkarCatId ?? null,
      tafsirSurah: prev?.tafsirSurah,
      subView,
    };
    window.history.pushState(nextState, '', window.location.href);
  } catch {
    // ignore in restricted contexts
  }
}
