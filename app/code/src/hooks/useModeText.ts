import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { modeContext } from '../utils/modeText';
import { useDeveloper } from './useDeveloper';
import { useUiMode } from './useUiMode';

export function useModeText() {
  const { t } = useTranslation();
  const [mode] = useUiMode();
  const dev = useDeveloper();
  const context = modeContext(mode, dev);
  const tm = useCallback(
    (key: string, options: Record<string, unknown> = {}): string => String(t(key, { ...options, context })),
    [t, context],
  );
  return { tm, t, mode, dev, context };
}
