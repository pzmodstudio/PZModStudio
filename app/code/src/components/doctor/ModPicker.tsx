import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Search } from 'lucide-react';
import { ModInfo } from '../../types';
import { pickMods, plain, rememberAlias } from '../../utils/doctorPick';

export const ModPicker: React.FC<{ mods: ModInfo[]; label: string; onPick: (m: ModInfo) => void }> = ({ mods, label, onPick }) => {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const [sel, setSel] = useState(0);
  const found = useMemo(() => pickMods(typed, mods), [typed, mods]);

  const pick = (m: ModInfo) => {
    if (found.length > 1 && plain(m.name) !== plain(typed)) rememberAlias(typed, m.mod_id);
    setTyped('');
    setSel(0);
    onPick(m);
  };

  const key = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') setSel((s) => Math.min(s + 1, found.length - 1));
    else if (e.key === 'ArrowUp') setSel((s) => Math.max(s - 1, 0));
    else if (e.key === 'Enter' && found[sel]) pick(found[sel]);
    else if (e.key === 'Escape') setTyped('');
    else return;
    e.preventDefault();
  };

  return (
    <div className="relative flex-1 min-w-[200px]">
      <label className="pz-label block text-[11px] text-slate-400 mb-1">{label}</label>
      <div className="flex items-center gap-1.5">
        <Search className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
        <input
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setSel(0);
          }}
          onKeyDown={key}
          placeholder={t('doctorAsk.modPlaceholder')}
          aria-label={label}
          role="combobox"
          aria-expanded={found.length > 0}
          className="pz-input pz-input-s flex-1 min-w-0 border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[12px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-600"
        />
      </div>
      {typed.trim().length >= 2 && (
        <div role="listbox" className="pz-menu absolute z-20 left-0 right-0 mt-1 max-h-60 overflow-y-auto border border-slate-700 bg-slate-950 py-1 shadow-lg">
          {found.length === 0 && <div className="pz-quiet px-3 py-1.5 text-[11.5px] text-slate-400">{t('doctorChat.modNotFound')}</div>}
          {found.map((m, i) => (
            <button
              key={m.mod_id}
              type="button"
              role="option"
              aria-selected={i === sel}
              onMouseEnter={() => setSel(i)}
              onClick={() => pick(m)}
              className={`pz-menu-item w-full text-left px-3 py-1.5 text-[12px] cursor-pointer ${i === sel ? 'bg-slate-800 text-slate-100' : 'text-slate-300'}`}
            >
              {m.name}
              <span className="pz-quiet ml-2 text-[10.5px] text-slate-500">{m.enabled ? t('quickSearch.on') : t('quickSearch.off')}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
