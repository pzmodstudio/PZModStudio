import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Volume2 } from 'lucide-react';
import { Button } from '../../theme/ui';
import { tryUiSound } from '../../services/uiSound';
import { SWAPPABLE, SWAP_CHOICES, type SwapPick, pickOf, swapKind, swapStore } from '../../services/soundSwap';

export const SoundSwapPicker: React.FC<{ volume: number }> = ({ volume }) => {
  const { t } = useTranslation();
  const swaps = swapStore.use();
  const [open, setOpen] = useState(false);
  const play = (kind: (typeof SWAPPABLE)[number]) => {
    const k = swapKind(kind, swaps);
    if (k) tryUiSound(k, volume || 40);
  };
  return (
    <div className="border-t border-slate-800/70 pt-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="text-[11px] font-bold text-slate-300 hover:text-slate-100 cursor-pointer">
        {open ? '▾' : '▸'} {t('media.swap.title')}
      </button>
      {open && (
        <div className="mt-2 space-y-1.5">
          <p className="pz-quiet text-[11px] text-slate-400 max-w-2xl">{t('media.swap.blurb')}</p>
          {SWAPPABLE.map((kind) => (
            <div key={kind} className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="w-44 text-slate-300">{t(`media.kind.${kind}`)}</span>
              <select
                value={pickOf(kind, swaps)}
                onChange={(e) => swapStore.set({ ...swaps, [kind]: e.target.value as SwapPick })}
                aria-label={t(`media.kind.${kind}`)}
                className="pz-input pz-field px-1.5 py-0.5 text-[11px] text-slate-200 cursor-pointer max-w-[14rem]"
              >
                <option value="own">{t('media.swap.own')}</option>
                {SWAP_CHOICES.filter((c) => c !== kind).map((c) => (
                  <option key={c} value={c}>
                    {t(`media.kind.${c}`)}
                  </option>
                ))}
                <option value="none">{t('media.swap.none')}</option>
              </select>
              <Button kind="quiet" size="sm" disabled={pickOf(kind, swaps) === 'none'} onClick={() => play(kind)} aria-label={t('appearance.soundsTry')}>
                <Volume2 className="w-3 h-3" aria-hidden="true" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
