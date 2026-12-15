import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Layers, Loader2 } from 'lucide-react';
import { TauriService } from '../../services/tauri';
import { Button, Panel } from '../../theme/ui';

interface Props {
  /** Mods on in the game's own list (default.txt). */
  gameOn: number;
  profileCount: number;
  onCreate: (start: 'current' | 'none') => void;
  onCollection: (title: string, workshopIds: string[]) => void;
  onChoose: () => void;
}

/** No profile yet: the three ways to make one (the game's list, a Workshop collection, from scratch), or pick one. */
export const NoProfileGate: React.FC<Props> = ({ gameOn, profileCount, onCreate, onCollection, onChoose }) => {
  const { t } = useTranslation();
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fromLink = async () => {
    if (!link?.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const found = await TauriService.workshopLookup(link.trim());
      if (found.collection) onCollection(found.collection.title, found.collection.children);
      else setError(t('hub.gate.notCollection'));
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel className="hub-gate p-5 flex flex-col gap-3" style={{ gridColumn: '1 / -1' }}>
      <div className="flex flex-wrap items-start gap-4">
        <Layers className="w-6 h-6 text-amber-300 shrink-0 mt-1" aria-hidden="true" />
        <div className="flex-1 min-w-[240px]">
          <h2 className="pz-page-title text-lg font-bold text-slate-100">{t('hub.gate.title')}</h2>
          <p className="pz-body text-[13px] text-slate-300 mt-1 max-w-3xl">{t('hub.gate.text')}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button kind="primary" onClick={() => onCreate('current')}>
          {t('hub.gate.fromGame', { count: gameOn })}
        </Button>
        <Button onClick={() => setLink((l) => (l === null ? '' : null))} aria-expanded={link !== null}>
          {t('hub.gate.fromCollection')}
        </Button>
        <Button onClick={() => onCreate('none')}>{t('hub.gate.fromScratch')}</Button>
        {profileCount > 0 && <Button onClick={onChoose}>{t('hub.gate.choose', { count: profileCount })}</Button>}
      </div>
      {link !== null && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void fromLink();
          }}
        >
          <input
            autoFocus
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://steamcommunity.com/sharedfiles/filedetails/?id=…"
            aria-label={t('hub.gate.linkLabel')}
            className="pz-input pz-field flex-1 min-w-[260px] px-3 py-1.5 text-xs select-text"
          />
          <Button type="submit" disabled={busy || !link.trim()}>
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            {t('hub.gate.makeFromLink')}
          </Button>
          <span className="pz-quiet basis-full text-[11px] text-slate-400">{error ?? t('hub.gate.linkHint')}</span>
        </form>
      )}
    </Panel>
  );
};
