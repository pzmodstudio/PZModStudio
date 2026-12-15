import type { UiMode } from './uiMode';

export type ModeContext = 'simple' | 'dev' | undefined;

export const modeContext = (mode: UiMode, dev: boolean): ModeContext => {
  if (mode === 'simple') return 'simple';
  return dev ? 'dev' : undefined;
};

export const detailsOpenByDefault = (mode: UiMode, dev: boolean): boolean => modeContext(mode, dev) === 'dev';
