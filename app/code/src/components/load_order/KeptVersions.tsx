import React, { useEffect, useState } from 'react';
import { KeptVersion, ModInfo } from '../../types';
import { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService } from '../../services/tauri';
import { Archive, Undo2, X } from 'lucide-react';
import { useModeText } from '../../hooks/useModeText';
import { useChangeRevision } from '../../services/changes';
import { useUiMode } from '../../hooks/useUiMode';
import { CopyExplainer } from '../copies/CopyExplainer';
import { ask } from '../common/ask';
import { formatBytes } from '../../utils/bytes';

interface KeptVersionsProps {
  paths: StudioPathsUI;
  /** The mod whose kept versions are shown; null = closed. */
  mod: ModInfo | null;
  onClose: () => void;
  /** A kept version was put back or a copy removed: the list on disk changed. */
  onModsChanged: () => void;
  toast: (message: string, ms?: number) => void;
}


/**
 * The versions of one mod the Studio kept: by itself (the installed version of every mod a profile
 * uses, so the one before an update stays), by hand, or as a plain copy from before. Putting one
 * back makes it a local copy the game reads instead of the Workshop one; the kept version stays.
 */
export const KeptVersions: React.FC<KeptVersionsProps> = ({ paths, mod, onClose, onModsChanged, toast }) => {
  const { t, tm } = useModeText();
  const simple = useUiMode()[0] === 'simple';
  const changeRev = useChangeRevision();
  const [all, setAll] = useState<KeptVersion[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const reload = async () => setAll(await TauriService.listKeptVersions(paths));
  useEffect(() => {
    if (!mod) return;
    setAll(null);
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mod?.mod_id, changeRev]);

  if (!mod) return null;
  const versions = (all ?? []).filter((v) => v.mod_id === mod.mod_id);
  const inUse = versions.find((v) => v.in_use);
  const versionText = (v: string | null) => (v ? t('dialogs.kept.modversion', { version: v }) : '');

  const keepNow = async () => {
    setBusy('keep');
    try {
      const kept = await TauriService.keepModVersion(paths, mod.mod_id);
      toast(t('dialogs.kept.keptNow', { name: kept.mod_name, when: kept.kept_at }));
      await reload();
    } catch {
      // Already shown by TauriService.
    } finally {
      setBusy(null);
    }
  };

  const restore = async (v: KeptVersion) => {
    if (!(await ask(tm('dialogs.kept.confirmUse', { name: v.mod_name, when: v.kept_at, version: versionText(v.version) })))) return;
    setBusy(v.path);
    try {
      const back = await TauriService.restoreKeptVersion(paths, v.path);
      toast(t('dialogs.kept.restored', { name: back.mod_name, when: back.kept_at }), 6000);
      onModsChanged();
    } catch {
      // Already shown by TauriService.
    } finally {
      setBusy(null);
    }
  };

  const backToWorkshop = async () => {
    if (!(await ask(tm('dialogs.kept.confirmBack', { name: mod.name })))) return;
    setBusy('back');
    try {
      await TauriService.backToWorkshopVersion(paths, mod.mod_id);
      toast(t('dialogs.kept.backDone', { name: mod.name }), 6000);
      onModsChanged();
    } catch {
      // Already shown by TauriService.
    } finally {
      setBusy(null);
    }
  };

  const remove = async (v: KeptVersion) => {
    if (!(await ask({ body: t('dialogs.kept.confirmDelete', { name: v.mod_name, when: v.kept_at }), danger: true }))) return;
    setBusy(v.path);
    try {
      await TauriService.deleteKeptVersion(paths, v.path);
      await reload();
    } catch {
      // Already shown by TauriService.
    } finally {
      setBusy(null);
    }
  };

  const tag = (text: string, cls: string) => <span className={`px-1.5 py-px rounded border text-[10px] ${cls}`}>{text}</span>;

  return (
    <div className="pz-dialog-backdrop fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-6" onClick={onClose}>
      <div data-tone="neutral" className="pz-dialog pz-dialog-s bg-surface-base border border-line-strong shadow-2xl w-full max-w-xl p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="pz-dialog-title text-sm font-bold text-ink-1 flex items-center gap-2">
              <Archive className="w-4 h-4 text-cyan-400" />
              <span>{t('dialogs.kept.title', { name: mod.name })}</span>
            </h3>
            <p className="pz-quiet text-[11px] text-ink-4 mt-0.5">{tm('dialogs.kept.blurb')}</p>
          </div>
          <button onClick={onClose} aria-label={t('dialogs.kept.close')} className="text-ink-5 hover:text-ink-3 p-1 cursor-pointer">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <CopyExplainer paths={paths} kind="versions" />

        {inUse && (
          <div className="pz-card-flat border border-warn-800/70 bg-warn-950/30 px-3 py-2 flex items-center justify-between gap-3">
            <span className="text-[11px] text-warn-100">{tm('dialogs.kept.inUseLine', { when: inUse.kept_at, version: versionText(inUse.version) })}</span>
            <button data-tone="neutral"
              onClick={() => void backToWorkshop()}
              disabled={busy !== null}
              className="pz-btn shrink-0 flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold bg-warn-900/60 hover:bg-warn-800/70 border border-warn-700 text-warn-100 cursor-pointer transition disabled:opacity-50"
            >
              <Undo2 className="w-3 h-3" aria-hidden="true" />
              {busy === 'back' ? t('dialogs.kept.working') : t('dialogs.kept.back')}
            </button>
          </div>
        )}

        <button data-tone="neutral"
          onClick={() => void keepNow()}
          disabled={busy !== null}
          className="pz-btn w-full py-1.5 bg-cyan-950/70 hover:bg-cyan-900/70 border border-cyan-800 text-cyan-200 text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
          title={t('dialogs.kept.keepTitle')}
        >
          {busy === 'keep' ? t('dialogs.kept.keeping') : t('dialogs.kept.keepToday', { version: mod.version ? t('dialogs.kept.modversion', { version: mod.version }) : '' })}
        </button>

        {all === null ? (
          <p className="pz-quiet text-xs text-ink-4 py-4 text-center">{t('dialogs.kept.reading')}</p>
        ) : versions.length === 0 ? (
          <p className="pz-quiet text-xs text-ink-4 py-4 text-center">{t('dialogs.kept.none')}</p>
        ) : (
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-800 rounded-xl border border-line-soft">
            {versions.map((v) => (
              <div key={v.path} className="p-3 flex items-start justify-between gap-3 hover:bg-surface-deep/60 transition">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-mono text-ink-2">{v.kept_at}</span>
                    {v.in_use && tag(t('dialogs.kept.tagInUse'), 'border-warn-700 text-warn-200 bg-warn-950/40')}
                    {v.current && tag(t('dialogs.kept.tagCurrent'), 'border-good-800 text-good-300 bg-good-950/30')}
                    {tag(t(v.kind === 'auto' ? 'dialogs.kept.tagAuto' : v.kind === 'kept' ? 'dialogs.kept.tagKept' : 'dialogs.kept.tagCopy'), 'border-line-strong text-ink-4')}
                  </div>
                  <div className="pz-quiet text-[11px] text-ink-4">
                    {v.version ? `modversion ${v.version} · ` : ''}
                    {v.published ? `${t('dialogs.kept.published', { date: v.published })} · ` : ''}
                    {formatBytes(v.bytes)}
                  </div>
                  {!simple && (
                    <div className="text-[10px] text-ink-5 font-mono truncate" title={v.path}>
                      {v.path.split('::')[0]}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!v.in_use && (
                    <button data-tone="neutral"
                      onClick={() => void restore(v)}
                      disabled={busy !== null}
                      title={v.current ? t('dialogs.kept.useCurrentTitle') : undefined}
                      className="pz-btn px-2.5 py-1.5 text-[11px] font-bold bg-surface-up hover:bg-surface-hi border border-line-strong text-ink-2 cursor-pointer transition disabled:opacity-50"
                    >
                      {busy === v.path ? t('dialogs.kept.working') : t('dialogs.kept.use')}
                    </button>
                  )}
                  {!simple && !v.in_use && (
                    <button data-tone="danger"
                      onClick={() => void remove(v)}
                      disabled={busy !== null}
                      className="pz-btn px-2 py-1.5 text-[11px] text-ink-4 hover:text-bad-300 border border-line-soft hover:border-bad-900 cursor-pointer transition disabled:opacity-50"
                      title={t('dialogs.kept.deleteTitle')}
                    >
                      {t('dialogs.kept.delete')}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * One line in the mod panel when an earlier version of the mod is kept, or one is in use:
 * what there is, and the button that opens the versions.
 */
export const ModVersionsLine: React.FC<{ paths: StudioPathsUI; modId: string; onOpen: () => void }> = ({ paths, modId, onOpen }) => {
  const { t, tm } = useModeText();
  const changeRev = useChangeRevision();
  const [versions, setVersions] = useState<KeptVersion[]>([]);
  useEffect(() => {
    let live = true;
    void TauriService.listKeptVersions(paths).then((all) => live && setVersions(all.filter((v) => v.mod_id === modId)));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modId, changeRev]);
  const inUse = versions.find((v) => v.in_use);
  const earlier = versions.filter((v) => !v.current && !v.in_use);
  if (!inUse && earlier.length === 0) return null;
  const versionText = (v: string | null) => (v ? t('dialogs.kept.modversion', { version: v }) : '');
  return (
    <div className={`pz-card border px-3 py-2 flex items-center justify-between gap-3 ${inUse ? 'border-warn-800/70 bg-warn-950/30' : 'border-line-soft bg-surface-deep/40'}`}>
      <span className={`text-[11.5px] ${inUse ? 'text-warn-100' : 'text-ink-3'} flex items-center gap-1.5`}>
        <Archive className="w-3.5 h-3.5 shrink-0 text-cyan-400" aria-hidden="true" />
        {inUse
          ? tm('dialogs.kept.inUseLine', { when: inUse.kept_at, version: versionText(inUse.version) })
          : t('dialogs.kept.earlierLine', { count: earlier.length, when: earlier[0].kept_at, version: versionText(earlier[0].version) })}
      </span>
      <button data-tone="neutral" onClick={onOpen} className="pz-btn shrink-0 px-2.5 py-1 text-[11px] font-bold bg-surface-up hover:bg-surface-hi border border-line-strong text-ink-2 cursor-pointer transition">
        {t('dialogs.kept.open')}
      </button>
    </div>
  );
};
