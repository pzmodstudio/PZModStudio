import React from 'react';
import { useTranslation } from 'react-i18next';
import { AppWin } from '../../utils/windows';
import { WinCard } from './WinCard';

/** Ctrl+Tab: the windows, latest first; Tab moves on, letting go of Ctrl picks (Esc keeps things as they were). */
export const WindowSwitcher: React.FC<{ wins: AppWin[]; index: number; z: number; onPick: (index: number) => void }> = ({ wins, index, z, onPick }) => {
  const { t } = useTranslation();
  return (
    <div data-window-keep className="fixed inset-0 flex items-center justify-center pointer-events-none" style={{ zIndex: z }}>
      <div role="listbox" aria-label={t('windows.switcher')} aria-activedescendant={wins[index] ? `pz-switch-${wins[index].id}` : undefined} className="pz-win-switcher pointer-events-auto flex flex-wrap justify-center gap-2 p-3 rounded-2xl max-w-[min(90vw,900px)]">
        {wins.map((w, n) => (
          <div
            key={w.id}
            id={`pz-switch-${w.id}`}
            role="option"
            aria-selected={n === index}
            onPointerDown={(e) => {
              e.preventDefault();
              onPick(n);
            }}
            className="pz-win-card w-44 rounded-lg cursor-pointer"
          >
            <WinCard win={w} compact />
          </div>
        ))}
      </div>
    </div>
  );
};
