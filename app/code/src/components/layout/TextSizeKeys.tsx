import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Type } from 'lucide-react';
import { readAppearance, saveAppearance } from '../../theme/appearance';
import { TEXT_LIMITS, defaultText } from '../../theme/text';
import { focusKind } from '../../utils/shortcuts';
import { nextTextSize, textSizeKey } from '../../utils/textSizeKeys';

const SHOWN_MS = 1400;

export const TextSizeKeys: React.FC = () => {
  const { t } = useTranslation();
  const [shown, setShown] = useState<number | null>(null);
  const timer = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const key = textSizeKey(e);
      if (!key || focusKind(document.activeElement) === 'editor') return;
      e.preventDefault();
      const look = readAppearance();
      const size = nextTextSize(look.text.size, key, TEXT_LIMITS.size, defaultText().size);
      if (size !== look.text.size) saveAppearance({ ...look, text: { ...look.text, size } });
      setShown(size);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setShown(null), SHOWN_MS);
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.clearTimeout(timer.current);
    };
  }, []);

  if (shown === null) return null;
  return (
    <div role="status" aria-live="polite" className="pz-toast pz-toast-s fixed left-1/2 -translate-x-1/2 top-16 z-[110] flex items-center gap-2 px-3 py-1.5 border border-slate-700 bg-slate-900/95 text-slate-100 text-xs font-semibold shadow-lg pointer-events-none">
      <Type className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
      {t('textSizeKeys.toast', { pct: shown })}
    </div>
  );
};
