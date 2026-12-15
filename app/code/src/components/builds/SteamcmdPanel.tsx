import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Terminal, FolderOpen } from 'lucide-react';
import { Button } from '../../theme/ui';
import { TauriService } from '../../services/tauri';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { BuildsApi, errText } from './buildsApi';
import { GameBuildsView, problemText } from './gameBuilds';

/** Advanced: the pre-release by SteamCMD into its own folder, Steam's install untouched. The
 * player signs in inside SteamCMD's own window; the Studio never sees the account. */
export const SteamcmdPanel: React.FC<{ paths: StudioPathsUI; view: GameBuildsView; onChanged: () => void }> = ({ paths, view, onChanged }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [dir, setDir] = useState(() => view.steamcmd_builds[0]?.dir ?? `${view.freeze_root}${view.freeze_root.includes('/') ? '/' : '\\'}pre-release-steamcmd`);
  const [lines, setLines] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [askDownload, setAskDownload] = useState(false);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setError(null);
    try {
      setLines(await BuildsApi.steamcmdOpen(paths, dir));
      onChanged();
    } catch (e) {
      setError(problemText(errText(e), t));
    }
  };
  const download = async () => {
    setBusy(true);
    setError(null);
    try {
      await BuildsApi.steamcmdDownload();
      setAskDownload(false);
      onChanged();
    } catch (e) {
      setError(problemText(errText(e), t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="flex flex-col gap-2">
      <button type="button" onClick={() => setOpen((o) => !o)} className="text-left text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer" aria-expanded={open}>
        <Terminal className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" /> {t('builds.steamcmd.title')}
      </button>
      {open && (
        <div className="pz-body flex flex-col gap-2 text-[11px] text-slate-300 leading-relaxed">
          <p>{t('builds.steamcmd.what')}</p>
          <p className="text-slate-400">{t('builds.steamcmd.account')}</p>
          {view.steamcmd_builds.map((b) => (
            <p key={b.dir} className="font-mono text-[10px] text-slate-400 break-all">
              {b.dir}: {b.state ? (b.state.ready ? t('builds.steamcmd.ready', { version: b.version ?? '?' }) : t('builds.steamcmd.notReady')) : t('builds.steamcmd.empty')}
            </p>
          ))}
          {!view.steamcmd && !askDownload && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-amber-300">{t('builds.steamcmd.missing')}</span>
              <Button size="sm" onClick={() => setAskDownload(true)}>{t('builds.steamcmd.getIt')}</Button>
            </div>
          )}
          {askDownload && (
            <div className="pz-card border border-amber-700/60 bg-amber-950/30 p-2.5 flex flex-col gap-2">
              <p>{t('builds.steamcmd.downloadAsk')}</p>
              <div className="flex gap-2">
                <Button size="sm" kind="primary" onClick={() => void download()} disabled={busy}>{busy ? t('builds.steamcmd.downloading') : t('builds.steamcmd.downloadYes')}</Button>
                <Button size="sm" kind="quiet" onClick={() => setAskDownload(false)}>{t('builds.freeze.notNow')}</Button>
              </div>
            </div>
          )}
          {view.steamcmd && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-slate-400">{t('builds.steamcmd.folder')}</span>
                <span className="font-mono text-slate-100 break-all">{dir}</span>
                <Button size="sm" onClick={() => void TauriService.pickFolder(dir).then((d) => d && setDir(d))}><FolderOpen className="w-3.5 h-3.5" aria-hidden="true" /> {t('builds.freeze.pick')}</Button>
              </div>
              <p className="text-slate-400">{t('builds.steamcmd.size')}</p>
              <div><Button size="sm" onClick={() => void start()} disabled={view.game_running}>{t('builds.steamcmd.open')}</Button></div>
            </>
          )}
          {lines && (
            <div className="pz-card border border-slate-700 bg-slate-950 p-2.5">
              <p className="mb-1">{t('builds.steamcmd.type')}</p>
              <ol className="list-decimal pl-5 font-mono text-[11px] text-sky-200">
                {lines.map((l) => <li key={l} className="select-all">{l}</li>)}
              </ol>
              <p className="mt-1 text-slate-400">{t('builds.steamcmd.after')}</p>
            </div>
          )}
          {error && <p className="text-red-300">{error}</p>}
        </div>
      )}
    </section>
  );
};
