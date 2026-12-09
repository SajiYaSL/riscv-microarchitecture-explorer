import {useEffect, useMemo, useSyncExternalStore} from 'react';
import {settingsStore} from '../state/settingsStore';
import {visualizationTabs, type VisualizationTab} from '../state/uiStore';

export type ViewState = {cycle?: number; tab?: VisualizationTab; ins?: number | null};
export type Route = {
  view: 'explorer' | 'performance' | 'learn' | 'components' | 'missing';
  path: string;
  lessonId?: string;
  share?: string;
} & ViewState;
function integer(value: string | null) {
  if (!value || !/^\d+$/.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}
export function parseRoute(hash: string): Route {
  const [raw, query = ''] = hash.replace(/^#/, '').split('?');
  const path = raw || '/explorer';
  const params = new URLSearchParams(query);
  const share = params.get('share') ?? undefined;
  const requestedCycle = params.get('cycle'),
    requestedTab = params.get('tab'),
    requestedIns = params.get('ins');
  const cycle = requestedCycle === null ? undefined : (integer(requestedCycle) ?? 0);
  const tab =
    requestedTab === null
      ? undefined
      : visualizationTabs.includes(requestedTab as VisualizationTab)
        ? (requestedTab as VisualizationTab)
        : visualizationTabs[0];
  const ins = requestedIns === null ? undefined : (integer(requestedIns) ?? 0);
  const viewState = {cycle, tab, ins};
  if (path === '/explorer' || path === '/performance')
    return {view: path.slice(1) as 'explorer' | 'performance', path, share, ...viewState};
  if (path === '/learn' || /^\/learn\/[-a-z0-9]+$/.test(path))
    return {view: 'learn', path, lessonId: path.split('/')[2], share, ...viewState};
  if (path === '/dev/components' && import.meta.env.DEV) return {view: 'components', path, ...viewState};
  return {view: 'missing', path, ...viewState};
}
export function formatViewHash(path: string, view: ViewState) {
  const params = new URLSearchParams();
  if (view.cycle !== undefined && view.cycle > 0) params.set('cycle', String(Math.floor(view.cycle)));
  if (view.tab && view.tab !== visualizationTabs[0]) params.set('tab', view.tab);
  if (view.ins !== undefined && view.ins !== null) params.set('ins', String(Math.floor(view.ins)));
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}
export function navigate(path: string) {
  window.location.hash = path;
}
let currentHash = typeof window === 'undefined' ? '#/explorer' : window.location.hash;
const subscribe = (listener: () => void) => {
  const onChange = () => {
    currentHash = window.location.hash;
    listener();
  };
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
};
export function useRoute() {
  const hash = useSyncExternalStore(
    subscribe,
    () => currentHash,
    () => '#/explorer',
  );
  const route = useMemo(() => parseRoute(hash), [hash]);
  useEffect(() => {
    if (!hash) {
      navigate(settingsStore.get().lastRoute);
      return;
    }
    if (route.view !== 'missing' && route.view !== 'components') settingsStore.set({lastRoute: route.path});
  }, [hash, route]);
  return route;
}
