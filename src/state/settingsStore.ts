import {createStore, readSaved} from './createStore';
import {initialTheme, type Theme} from '../theme/theme';

type Settings = {
  theme: Theme;
  explanations: boolean;
  welcomed: boolean;
  lastRoute: string;
  completedLessons: string[];
};
const defaults: Settings = {
  theme: initialTheme(),
  explanations: true,
  welcomed: false,
  lastRoute: '/explorer',
  completedLessons: [],
};
export function validateSettings(value: unknown): Settings | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Partial<Settings> & {experience?: unknown};
  return {
    theme: ['dark', 'light', 'contrast'].includes(v.theme ?? '') ? v.theme! : defaults.theme,
    explanations:
      typeof v.explanations === 'boolean' ? v.explanations : v.experience === 'expert' ? false : defaults.explanations,
    welcomed: v.welcomed === true,
    lastRoute:
      typeof v.lastRoute === 'string' && /^\/(explorer|performance|learn)(\/[-a-z0-9]+)?$/.test(v.lastRoute)
        ? v.lastRoute
        : '/explorer',
    completedLessons: Array.isArray(v.completedLessons)
      ? v.completedLessons.filter((s): s is string => typeof s === 'string').slice(0, 100)
      : [],
  };
}
export const settingsStore = createStore<Settings>(
  readSaved<Settings>('rvmx-settings-v2', defaults, validateSettings),
  'rvmx-settings-v2',
);
export const useSettings = settingsStore.useStore;
