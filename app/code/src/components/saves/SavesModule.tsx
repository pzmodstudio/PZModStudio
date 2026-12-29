import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useChangeRevision } from '../../services/changes';
import { Archive, Car, CirclePlus, CheckCircle2, ChevronDown, ChevronRight, FolderOpen, Globe, HardDrive, Loader2, Pencil, Pin, PinOff, RefreshCw, RotateCcw, ShieldAlert, Trash2, User } from 'lucide-react';
import { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService } from '../../services/tauri';
import { AppInstance, SaveBackupEntry, SaveMaps, SaveMissingMod, SaveProfileMods, SaveSummary, SavesOverview, SessionDiff, SaveInside } from '../../types';
import { formatBytes } from '../../utils/bytes';
import i18next from 'i18next';
import { Button, PageHeader, Panel } from '../../theme/ui';
import { useContextMenu } from '../common/ContextMenu';
import { flashPinTarget, pinMenuItem, usePinFocus } from '../../services/pins';
import { CopyExplainer } from '../copies/CopyExplainer';
import { ModItemList } from '../mods/ModItem';
import { ask } from '../common/ask';
import { keepListener } from '../../utils/keepListener';

interface SavesModuleProps {
  paths: StudioPathsUI;
  /** Explore Mods on one Workshop item / on a Workshop search. */
  onOpenWorkshopItem?: (workshopId: string) => void;
  onSearchWorkshop?: (text: string) => void;
}

const when = (secs: number) => (secs ? new Date(secs * 1000).toLocaleString(i18next.language) : '');
/** A mod list entry as a plain id (`<workshop id>/<Mod>` -> `Mod`). */
const plainId = (id: string) => id.split('/').pop() ?? id;
/** A multiplayer save's folder (`<ip>_<port>_<hash>`) as the server's address. */
const serverOf = (world: string) => {
  const m = world.match(/^(.+)_(\d+)_[0-9a-f]{16,}$/i);
  return m ? `${m[1]}:${m[2]}` : world;
};
const SHOW_ALL_KEY = 'pz_saves_show_all';

/**
 * The player's saves and their backups. The Studio backs a save up when the player leaves it,
 * before it loads with changed mods and before its mod list is changed (the Link mod asks); here
 * the player sees them, makes one, keeps one, or puts one back. Every backup listed was read back
 * after it was written, and the room on the disk is always in view.
 */
export const SavesModule: React.FC<SavesModuleProps> = ({ paths, onOpenWorkshopItem, onSearchWorkshop }) => {
  const { t } = useTranslation();
  const changeRev = useChangeRevision();
  const [overview, setOverview] = useState<SavesOverview | null>(null);
  const [diffs, setDiffs] = useState<Record<string, SessionDiff>>({});
  const [missing, setMissing] = useState<Record<string, SaveMissingMod[]>>({});
  const [maps, setMaps] = useState<Record<string, SaveMaps>>({});
  /** The active profile's mods each save's own list lacks (it loads with that list, not the profile). */
  const [profileMods, setProfileMods] = useState<Record<string, SaveProfileMods>>({});
  /** What each save holds (characters, vehicles), read when asked; 'loading' meanwhile. */
  const [inside, setInside] = useState<Record<string, SaveInside | 'loading' | { error: string }>>({});
  const [insideOpen, setInsideOpen] = useState<Record<string, boolean>>({});
  /** Saves whose own mod list is unfolded. */
  const [modsOpen, setModsOpen] = useState<Record<string, boolean>>({});
  const toggleInside = async (save: SaveSummary) => {
    const open = !insideOpen[save.id];
    setInsideOpen((prev) => ({ ...prev, [save.id]: open }));
    if (!open || (inside[save.id] && inside[save.id] !== 'loading')) return;
    setInside((prev) => ({ ...prev, [save.id]: 'loading' }));
    try {
      const r = await TauriService.saveInside(paths, save.id);
      setInside((prev) => ({ ...prev, [save.id]: r }));
    } catch (err) {
      setInside((prev) => ({ ...prev, [save.id]: { error: String(err) } }));
    }
  };
  /** "Base.CarNormal" -> "CarNormal"; "" -> the unknown label. */
  const scriptName = (script: string) => (script ? script.split('.').pop() ?? script : t('saves.inside.unknownVehicle'));
  const [profiles, setProfiles] = useState<AppInstance[]>([]);
  /** Every save, not only the active profile's (remembered). */
  const [showAll, setShowAll] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SHOW_ALL_KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggleShowAll = () => {
    const next = !showAll;
    setShowAll(next);
    try {
      localStorage.setItem(SHOW_ALL_KEY, next ? '1' : '0');
    } catch {
      // only a convenience
    }
  };
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const refresh = useCallback(async () => {
    if (!paths.user_zomboid_dir) return;
    setLoading(true);
    const [next, sessions, list, absent, unloaded, lacking] = await Promise.all([
      TauriService.savesOverview(paths),
      TauriService.saveSessionDiffs(paths),
      TauriService.listInstances(paths.user_zomboid_dir).catch(() => [] as AppInstance[]),
      TauriService.saveMissingMods(paths),
      TauriService.saveMissingMaps(paths),
      TauriService.saveProfileMods(paths),
    ]);
    if (next) setOverview(next);
    setDiffs(sessions);
    setMissing(absent);
    setMaps(unloaded);
    setProfileMods(lacking);
    setProfiles(list);
    setLoading(false);
  }, [paths]);

  useEffect(() => {
    void refresh();
    const stopBackups = keepListener(TauriService.listenSaveBackupsChanged(() => void refresh()));
    const stopLink = keepListener(TauriService.listenLinkGameState(() => void refresh()));
    return () => {
      stopBackups();
      stopLink();
    };
  }, [refresh, changeRev]);

  // A save made, deleted or renamed outside the Studio (the game's own Load screen deletes for
  // good and tells nobody): the names on disk are looked at every few seconds, and when the app
  // comes back to the front, and the page reads the saves again only when they differ.
  useEffect(() => {
    let last: string | null = null;
    let alive = true;
    const look = async () => {
      const names = await TauriService.saveNames(paths).catch(() => null);
      if (!alive || !names) return;
      const now = names.join('|');
      if (last !== null && now !== last) void refresh();
      last = now;
    };
    void look();
    const id = window.setInterval(() => void look(), 4000);
    const onFocus = () => void look();
    window.addEventListener('focus', onFocus);
    return () => {
      alive = false;
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
    };
  }, [paths, refresh]);

  /**
   * The profile a save was played with. The Studio notes the active profile each time a save is
   * played while it runs; a save played without it is matched only to a profile whose mods are
   * exactly the save's. Anything less than that names no profile.
   */
  const profileOf = (save: SaveSummary): { id: string; name: string } | null => {
    const noted = diffs[save.id];
    if (noted?.profile) {
      const name = profiles.find((p) => p.id === noted.profile)?.name ?? noted.profile_name ?? noted.profile;
      return { id: noted.profile, name };
    }
    // A server's world: the profile whose mods are, nearly all, the server's (a server made from a
    // profile differs from it by a mod or two at most). Less than four in five in common names none.
    if (save.kind === 'server_world' && save.server_mod_ids.length > 0) {
      const server = new Set(save.server_mod_ids.map((id) => plainId(id.replace(/^\\/, ''))));
      let best: { id: string; name: string; score: number } | null = null;
      for (const p of profiles) {
        const own = new Set(p.active_mod_ids.map(plainId));
        let both = 0;
        for (const id of own) if (server.has(id)) both++;
        const score = both / (own.size + server.size - both || 1);
        if (score >= 0.8 && (!best || score > best.score)) best = { id: p.id, name: p.name, score };
      }
      return best ? { id: best.id, name: best.name } : null;
    }
    const mods = new Set(save.mods.map(plainId));
    if (mods.size === 0) return null;
    const same = profiles.find((p) => p.active_mod_ids.length === mods.size && p.active_mod_ids.every((id) => mods.has(plainId(id))));
    return same ? { id: same.id, name: same.name } : null;
  };
  /**
   * Each profile has its own saves: the active profile's are shown, and "Show all" adds the
   * other profiles' and the saves no profile is known for. With no profile active, all are.
   */
  const activeProfile = profiles.find((p) => p.is_active) ?? null;
  const allSaves = useMemo(() => overview?.saves ?? [], [overview]);
  const shownSaves = !activeProfile || showAll ? allSaves : allSaves.filter((s) => profileOf(s)?.id === activeProfile.id);
  const hiddenCount = allSaves.length - shownSaves.length;

  const showMenu = useContextMenu();
  // A pin of the modules column: that save open and in view (shown even when another profile's).
  const [pinSave, pinSaveDone] = usePinFocus('save');
  useEffect(() => {
    if (!pinSave || !allSaves.some((s) => s.id === pinSave)) return;
    if (!shownSaves.some((s) => s.id === pinSave)) setShowAll(true);
    setOpen(pinSave);
    flashPinTarget(`save:${pinSave}`);
    pinSaveDone();
  }, [pinSave, allSaves, shownSaves, pinSaveDone]);

  const free = overview?.free_bytes ?? null;
  const biggest = useMemo(() => Math.max(0, ...(overview?.saves ?? []).map((s) => s.bytes)), [overview]);
  /** Short of room: the biggest save could not be backed up twice more. */
  const lowSpace = free !== null && biggest > 0 && free < biggest * 2 + 256 * 1024 * 1024;

  const run = async (key: string, job: () => Promise<string>) => {
    setWorking(key);
    setNotice(null);
    try {
      setNotice({ tone: 'ok', text: await job() });
    } catch (err) {
      setNotice({ tone: 'error', text: String(err) });
    }
    setWorking(null);
    void refresh();
  };

  /** The bin: saves taken out of the saves folder, until they are deleted for good. */
  const removed = overview?.removed ?? [];
  const removedBytes = removed.reduce((n, r) => n + r.bytes, 0);
  const [binOpen, setBinOpen] = useState(false);
  const emptyBin = async () => {
    if (!(await ask({ body: t('saves.bin.emptyConfirm', { count: removed.length, size: formatBytes(removedBytes) }), danger: true }))) return;
    void run('bin:empty', async () => t('saves.bin.emptied', { size: formatBytes(await TauriService.deleteRemovedSaves(paths)) }));
  };
  const deleteRemoved = async (r: { mode: string; folder: string; world: string; bytes: number }) => {
    if (!(await ask({ body: t('saves.bin.deleteConfirm', { world: r.world, size: formatBytes(r.bytes) }), danger: true }))) return;
    void run(`bin:delete:${r.folder}`, async () => t('saves.bin.deleted', { world: r.world, size: formatBytes(await TauriService.deleteRemovedSaves(paths, r.mode, r.folder)) }));
  };
  const restoreRemoved = (r: { mode: string; folder: string; world: string }) =>
    void run(`bin:restore:${r.folder}`, async () => {
      await TauriService.restoreRemovedSave(paths, r.mode, r.folder);
      return t('saves.bin.restored', { world: r.world });
    });

  /** Saves that are gone from disk and still have backups: the case a backup is for. */
  const lost = overview?.lost ?? [];
  const lostBytes = lost.reduce((n, l) => n + l.zip_bytes, 0);
  const [lostOpen, setLostOpen] = useState(false);
  const recoverLost = async (l: { id: string; world: string; backups: SaveBackupEntry[] }) => {
    const newest = l.backups[0];
    if (!newest || !(await ask(t('saves.lost.recoverConfirm', { world: l.world, when: when(newest.at) })))) return;
    void run(`lost:recover:${l.id}`, async () => {
      await TauriService.restoreSaveBackup(paths, l.id, newest.file);
      return t('saves.lost.recovered', { world: l.world, when: when(newest.at) });
    });
  };
  const deleteLost = async (l: { id: string; world: string; backups: SaveBackupEntry[]; zip_bytes: number }) => {
    if (!(await ask({ body: t('saves.lost.deleteConfirm', { world: l.world, count: l.backups.length, size: formatBytes(l.zip_bytes) }), danger: true }))) return;
    void run(`lost:delete:${l.id}`, async () => t('saves.lost.deleted', { world: l.world, size: formatBytes(await TauriService.deleteLostBackups(paths, l.id)) }));
  };
  const deleteAllLost = async () => {
    if (!(await ask({ body: t('saves.lost.deleteAllConfirm', { count: lost.length, size: formatBytes(lostBytes) }), danger: true }))) return;
    void run('lost:delete-all', async () => {
      let freed = 0;
      for (const l of lost) freed += await TauriService.deleteLostBackups(paths, l.id);
      return t('saves.lost.deletedAll', { size: formatBytes(freed) });
    });
  };

  /** The save whose name is being typed over, and what is typed. */
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  /** A multiplayer save the game or its server finds by name keeps its name; a copy by hand does not. */
  const canRename = (save: SaveSummary) => save.mode !== 'Multiplayer' || !!save.copy_of;
  const rename = (save: SaveSummary, name: string) => {
    setRenaming(null);
    if (!name.trim() || name.trim() === save.world) return;
    void run(`rename:${save.id}`, async () => {
      await TauriService.renameSave(paths, save.id, name);
      return t('saves.renamed', { world: save.world, name: name.trim() });
    });
  };
  const removeSave = async (save: SaveSummary) => {
    if (!(await ask(t('saves.removeConfirm', { world: save.world, size: formatBytes(save.bytes), backups: save.backups.length })))) return;
    void run(`remove:${save.id}`, async () => t('saves.removed', { world: save.world, to: await TauriService.removeSave(paths, save.id) }));
  };

  const backUp = (save: SaveSummary) =>
    run(`backup:${save.id}`, async () => {
      const out = await TauriService.backupSave(paths, save.id);
      return out.unchanged ? t('saves.unchangedKept', { world: save.world }) : t('saves.backedUp', { world: save.world, size: formatBytes(out.entry.zip_bytes) });
    });

  const restore = async (save: SaveSummary, b: SaveBackupEntry) => {
    if (!(await ask({ body: t('saves.restoreConfirm', { world: save.world, when: when(b.at) }), danger: true }))) return;
    void run(`restore:${save.id}:${b.file}`, async () => {
      await TauriService.restoreSaveBackup(paths, save.id, b.file);
      return t('saves.restored', { world: save.world, when: when(b.at) });
    });
  };

  const remove = async (save: SaveSummary, b: SaveBackupEntry) => {
    if (!(await ask({ body: t('saves.deleteConfirm', { when: when(b.at), world: save.world }), danger: true }))) return;
    void run(`delete:${save.id}:${b.file}`, async () => {
      await TauriService.deleteSaveBackup(paths, save.id, b.file);
      return t('saves.deleted', { when: when(b.at) });
    });
  };

  /** The maps the save's own mods bring, put in front of its list (the game never does it). */
  const addMaps = async (save: SaveSummary) => {
    const r = maps[save.id];
    if (!r) return;
    if (!(await ask(t('saves.maps.confirm', { count: r.missing.length, world: save.world, chunks: r.empty_chunks })))) return;
    void run(`maps:${save.id}`, async () => {
      const out = await TauriService.saveAddMaps(paths, save.id);
      return t('saves.maps.added', { world: save.world, count: out.added.length, chunks: out.moved_chunks, backup: out.backup });
    });
  };

  /** The profile's mods the save lacks, put in its own list in the profile's order (backup first). */
  const addProfileMods = async (save: SaveSummary) => {
    const r = profileMods[save.id];
    if (!r) return;
    const question = [
      t('saves.profileMods.confirm', { count: r.mods.length, world: save.world }),
      r.map_mods.length > 0 ? t('saves.profileMods.confirmMaps', { count: r.map_mods.length }) : '',
    ].filter(Boolean).join('\n\n');
    if (!(await ask(question))) return;
    void run(`profile-mods:${save.id}`, async () => {
      const out = await TauriService.saveAddProfileMods(paths, save.id);
      return out.maps
        ? t('saves.profileMods.addedMaps', { world: save.world, count: out.added.length, maps: out.maps.added.length, chunks: out.maps.moved_chunks, backup: out.backup })
        : t('saves.profileMods.added', { world: save.world, count: out.added.length, backup: out.backup });
    });
  };

  const toggleKept = (save: SaveSummary, b: SaveBackupEntry) =>
    run(`kept:${save.id}:${b.file}`, async () => {
      await TauriService.setSaveBackupKept(paths, save.id, b.file, !b.kept);
      return b.kept ? t('saves.unkept', { when: when(b.at) }) : t('saves.kept', { when: when(b.at) });
    });

  const status = (save: SaveSummary) => {
    if (save.busy || working === `backup:${save.id}`)
      return <span className="flex items-center gap-1 text-sky-300"><Loader2 className="w-3.5 h-3.5 animate-spin" />{t('saves.status.busy')}</span>;
    if (save.backed_up) return <span className="pz-stamp-s pz-stamp-pad flex items-center gap-1 text-emerald-300"><CheckCircle2 className="w-3.5 h-3.5" />{t('saves.status.backedUp')}</span>;
    if (save.backups.length > 0) return <span className="flex items-center gap-1 text-amber-300"><ShieldAlert className="w-3.5 h-3.5" />{t('saves.status.changed', { when: when(save.backups[0].at) })}</span>;
    return <span className="pz-stamp-s pz-stamp-pad flex items-center gap-1 text-red-300"><ShieldAlert className="w-3.5 h-3.5" />{t('saves.status.none')}</span>;
  };

  return (
    <div className="pz-renew flex-1 flex flex-col min-h-0 overflow-y-auto p-6 space-y-4">
      <PageHeader className="pz-workhead" icon={<Archive className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />} title={t('saves.title')}>
        {overview && <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-slate-700 text-slate-300">{t('saves.count', { count: allSaves.length })}</span>}
        <p className="pz-quiet flex-1 min-w-[260px] text-[11px] text-slate-400 leading-relaxed">{t('saves.blurb', { keep: overview?.keep_automatic ?? 5 })}</p>
        <div className="pz-actions">
          <Button tone="go" size="sm" onClick={() => void TauriService.openBackupsFolder(paths)} className="font-medium">
            <FolderOpen className="w-3.5 h-3.5" />{t('saves.openFolder')}
          </Button>
          <Button size="sm" onClick={() => void refresh()} className="px-2.5" aria-label={t('saves.refresh')}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </PageHeader>

      {/* Until the first answer: say it is reading, not "0 B" and "could not read". */}
      {!overview && (
        <Panel className="px-4 py-3 flex items-center gap-3 text-xs text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin text-slate-400 shrink-0" aria-hidden="true" />
          {t('saves.reading')}
        </Panel>
      )}

      {/* The room on the disk, always in view. */}
      {overview && <div className="pz-grid shrink-0"><Panel className={`pz-half self-stretch px-4 py-3 flex items-center gap-3 text-xs ${lowSpace ? 'border-amber-600/60 bg-amber-950/30 text-amber-200' : 'text-slate-300'}`}>
        <HardDrive className="w-4 h-4 shrink-0" />
        <div className="flex-1 min-w-0">
          {free !== null
            ? t('saves.space', { free: formatBytes(free), total: formatBytes(overview?.total_bytes ?? 0), used: formatBytes(overview?.backups_bytes ?? 0) })
            : t('saves.spaceUnknown', { used: formatBytes(overview?.backups_bytes ?? 0) })}
          {free !== null && overview.total_bytes != null && overview.total_bytes > 0 && (
            <div className="my-2 h-1.5 overflow-hidden bg-surface-deep" aria-hidden="true">
              <div className="h-full bg-current" style={{ width: Math.max(0, Math.min(100, 100 * (1 - free / overview.total_bytes))) + '%' }} />
            </div>
          )}
          {lowSpace && <div className="mt-0.5 font-semibold">{t('saves.lowSpace', { size: formatBytes(biggest) })}</div>}
          <div className="text-[10px] text-slate-500 font-mono truncate mt-0.5" title={overview?.backup_dir}>{overview?.backup_dir}</div>
        </div>
      </Panel>
        <div className="pz-half"><CopyExplainer paths={paths} kind="save_backups" /></div>
      </div>}

      {/* The bin: removed saves wait here; emptying it is the only thing that deletes a save. */}
      {removed.length > 0 && (
        <div className="pz-body pz-panel pz-surface-glass text-xs text-slate-300">
          <div className="px-4 py-2.5 flex items-center gap-3">
            <Trash2 className="w-4 h-4 shrink-0 text-slate-400" aria-hidden="true" />
            <button onClick={() => setBinOpen((v) => !v)} className="flex-1 min-w-0 text-left cursor-pointer hover:text-slate-100" aria-expanded={binOpen}>
              {t('saves.bin.line', { count: removed.length, size: formatBytes(removedBytes) })}
              <span className="ml-2 text-slate-500">{binOpen ? t('saves.bin.hide') : t('saves.bin.show')}</span>
            </button>
            <button data-tone="danger"
              onClick={emptyBin}
              disabled={working !== null}
              title={t('saves.bin.emptyTitle')}
              className="pz-btn pz-btn-danger shrink-0 px-2.5 py-1.5 rounded-md border border-red-800/70 text-red-200 hover:bg-red-950/50 font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {t('saves.bin.empty')}
            </button>
          </div>
          {binOpen && (
            <ul className="border-t border-slate-800 px-4 py-2 space-y-1">
              {removed.map((r) => (
                <li key={`${r.mode}/${r.folder}`} className="flex items-center gap-3">
                  <span className="flex-1 min-w-0 truncate">
                    <span className="text-slate-100">{r.mode === 'Multiplayer' ? serverOf(r.world) : r.world}</span>
                    <span className="ml-2 text-slate-500">{r.mode} · {formatBytes(r.bytes)} · {t('saves.bin.removedOn', { when: when(r.removed_at) })}</span>
                  </span>
                  <button onClick={() => restoreRemoved(r)} disabled={working !== null} className="shrink-0 px-2 py-1 rounded text-slate-300 hover:text-slate-100 hover:bg-slate-800 disabled:opacity-40 cursor-pointer">
                    {t('saves.bin.restore')}
                  </button>
                  <button onClick={() => deleteRemoved(r)} disabled={working !== null} className="shrink-0 px-2 py-1 rounded text-red-300 hover:bg-red-950/50 disabled:opacity-40 cursor-pointer">
                    {t('saves.bin.delete')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Backups of saves that are gone: where a save deleted by mistake comes back from. */}
      {lost.length > 0 && (
        <div className="pz-body pz-panel pz-surface-glass text-xs text-slate-300">
          <div className="px-4 py-2.5 flex items-center gap-3">
            <Archive className="w-4 h-4 shrink-0 text-slate-400" aria-hidden="true" />
            <button onClick={() => setLostOpen((v) => !v)} className="flex-1 min-w-0 text-left cursor-pointer hover:text-slate-100" aria-expanded={lostOpen}>
              {t('saves.lost.line', { count: lost.length, size: formatBytes(lostBytes) })}
              <span className="ml-2 text-slate-500">{lostOpen ? t('saves.bin.hide') : t('saves.bin.show')}</span>
            </button>
            <button data-tone="danger"
              onClick={deleteAllLost}
              disabled={working !== null}
              title={t('saves.lost.deleteAllTitle')}
              className="pz-btn pz-btn-danger shrink-0 px-2.5 py-1.5 rounded-md border border-red-800/70 text-red-200 hover:bg-red-950/50 font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {t('saves.lost.deleteAll')}
            </button>
          </div>
          {lostOpen && (
            <ul className="border-t border-slate-800 px-4 py-2 space-y-1">
              {lost.map((l) => (
                <li key={l.id} className="flex items-center gap-3">
                  <span className="flex-1 min-w-0 truncate">
                    <span className="text-slate-100">{l.mode === 'Multiplayer' ? serverOf(l.world) : l.world}</span>
                    <span className="ml-2 text-slate-500">
                      {t('saves.lost.row', { mode: l.mode, count: l.backups.length, size: formatBytes(l.zip_bytes), when: when(l.backups[0].at) })}
                    </span>
                  </span>
                  <button onClick={() => recoverLost(l)} disabled={working !== null} title={t('saves.lost.recoverTitle')} className="shrink-0 px-2 py-1 rounded text-emerald-300 hover:bg-emerald-950/50 disabled:opacity-40 cursor-pointer">
                    {t('saves.lost.recover')}
                  </button>
                  <button onClick={() => deleteLost(l)} disabled={working !== null} className="shrink-0 px-2 py-1 rounded text-red-300 hover:bg-red-950/50 disabled:opacity-40 cursor-pointer">
                    {t('saves.lost.delete')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {notice && (
        <div className={`pz-card rounded-md border px-3 py-2 text-xs ${notice.tone === 'ok' ? 'border-emerald-700/60 bg-emerald-950/40 text-emerald-200' : 'border-red-700/60 bg-red-950/40 text-red-200'}`}>{notice.text}</div>
      )}

      {activeProfile && allSaves.length > 0 && (
        <div className="pz-actions justify-between text-xs">
          <span className="text-slate-400">
            {showAll ? t('saves.showingAll', { count: allSaves.length }) : t('saves.showingProfile', { name: activeProfile.name, count: shownSaves.length })}
          </span>
          {(showAll || hiddenCount > 0) && (
            <button data-tone="neutral" onClick={toggleShowAll} className="pz-btn pz-button pz-btn-pill px-2.5 py-1.5 font-normal">
              {showAll ? t('saves.onlyProfile', { name: activeProfile.name }) : t('saves.showAll', { count: hiddenCount })}
            </button>
          )}
        </div>
      )}

      {overview && allSaves.length === 0 && (
        <div className="pz-empty pz-panel pz-surface-glass p-8 flex flex-col items-center gap-3 text-center">
          <div className="w-12 h-12 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center">
            <Archive className="w-6 h-6 text-slate-500" aria-hidden="true" />
          </div>
          <div className="text-sm font-bold text-slate-200">{t('saves.noSaves')}</div>
          <p className="pz-quiet max-w-lg text-xs text-slate-400 leading-relaxed">{t('saves.noSavesBody')}</p>
        </div>
      )}
      {allSaves.length > 0 && shownSaves.length === 0 && activeProfile && (
        <div className="pz-quiet p-8 text-center text-slate-500 text-xs">{t('saves.noneForProfile', { name: activeProfile.name })}</div>
      )}

      <div className="space-y-2">
        {shownSaves.map((save) => {
          const expanded = open === save.id;
          const roomFor = free === null || free > save.bytes + 256 * 1024 * 1024;
          return (
            <div
              key={save.id}
              data-pin-target={`save:${save.id}`}
              onContextMenu={(e) => {
                const name = save.mode === 'Multiplayer' ? serverOf(save.world) : save.world;
                const off = working !== null || save.busy;
                showMenu(e, [
                  // The card's own buttons, then its backups and pin.
                  { label: t('saves.backUpNow'), icon: Archive, tone: 'go', disabled: off || !roomFor, onSelect: () => void backUp(save) },
                  ...(canRename(save) ? [{ label: t('saves.rename'), icon: Pencil, disabled: off, onSelect: () => setRenaming({ id: save.id, name: save.world }) }] : []),
                  { label: expanded ? t('saves.hideBackups') : t('saves.showBackups'), icon: expanded ? ChevronDown : ChevronRight, onSelect: () => setOpen(expanded ? null : save.id) },
                  pinMenuItem({ kind: 'save', id: save.id, name }, false),
                  { label: t('saves.remove'), title: t('saves.removeTitle'), icon: Trash2, danger: true, separatorBefore: true, disabled: off, onSelect: () => removeSave(save) },
                ], { label: name, icon: save.mode === 'Multiplayer' ? Globe : HardDrive });
              }}
              className="pz-panel pz-surface-glass"
            >
              <div className="flex flex-wrap items-start gap-3 px-4 py-3">
                <button onClick={() => setOpen(expanded ? null : save.id)} className="text-slate-500 hover:text-slate-300 cursor-pointer" aria-expanded={expanded} aria-label={t(expanded ? 'saves.hideBackups' : 'saves.showBackups')}>
                  {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </button>
                <div className="flex-[1_1_min(30rem,85%)] min-w-0">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    {renaming?.id === save.id ? (
                      <input
                        autoFocus
                        value={renaming.name}
                        onChange={(e) => setRenaming({ id: save.id, name: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') rename(save, renaming.name);
                          if (e.key === 'Escape') setRenaming(null);
                        }}
                        onBlur={() => setRenaming(null)}
                        aria-label={t('saves.rename')}
                        className="pz-input pz-field min-w-0 flex-1 max-w-sm px-2 py-0.5 border-sky-700 text-sm text-slate-100"
                      />
                    ) : (
                      <span className="text-sm font-semibold text-slate-100 truncate">{save.mode === 'Multiplayer' ? serverOf(save.world) : save.world}</span>
                    )}
                    {save.mode === 'Multiplayer' && (
                      <span
                        className="shrink-0 text-[10px] px-1.5 py-0.5 rounded border border-violet-700/60 text-violet-300"
                        title={t(save.kind === 'server_world' ? 'saves.serverWorldTitle' : 'saves.joinedTitle')}
                      >
                        {t(save.kind === 'server_world' ? 'saves.serverWorld' : 'saves.online')}
                      </span>
                    )}
                    {save.copy_of && (
                      <span className="max-w-full [overflow-wrap:anywhere] text-[10px] px-1.5 py-0.5 rounded border border-amber-700/60 text-amber-300" title={t('saves.copyOfTitle')}>
                        {t('saves.copyOf', { name: save.mode === 'Multiplayer' ? serverOf(save.copy_of) : save.copy_of })}
                      </span>
                    )}
                    {save.files === 0 && (
                      <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded border border-slate-700 text-slate-400">{t('saves.empty')}</span>
                    )}
                    {save.made_on && (
                      <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded border border-slate-700 text-slate-400 font-mono" title={t('saves.madeOnTitle', { version: save.world_version })}>
                        {t('saves.madeOn', { build: save.made_on })}
                      </span>
                    )}
                    {(() => {
                      const profile = profileOf(save);
                      if (profile) {
                        return (
                          <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded border border-sky-700/60 text-sky-300" title={t('saves.profileTitle')}>
                            {t('saves.profile', { name: profile.name })}
                          </span>
                        );
                      }
                      // A multiplayer save follows its server's mods, not a profile: nothing to say.
                      return showAll && save.mode !== 'Multiplayer' ? (
                        <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded border border-slate-700 text-slate-400" title={t('saves.noProfileTitle')}>
                          {t('saves.noProfile')}
                        </span>
                      ) : null;
                    })()}
                  </div>
                  <div className="pz-quiet text-[11px] text-slate-500">
                    {t(save.kind === 'server_world' ? 'saves.lineServer' : save.kind === 'joined' ? 'saves.lineJoined' : 'saves.line', {
                      mode: save.mode, size: formatBytes(save.bytes), files: save.files.toLocaleString(), mods: save.kind === 'server_world' ? save.server_mods ?? 0 : save.mods.length, when: when(save.modified),
                    })}
                  </div>
                  {(() => {
                    const d = diffs[save.id];
                    if (!d || (d.added.length === 0 && d.removed.length === 0 && d.updated.length === 0 && !d.reordered)) return null;
                    const parts = [
                      d.added.length > 0 && t('saves.session.added', { count: d.added.length }),
                      d.removed.length > 0 && t('saves.session.removed', { count: d.removed.length }),
                      d.updated.length > 0 && t('saves.session.updated', { count: d.updated.length }),
                      d.reordered && t('saves.session.reordered'),
                    ].filter(Boolean).join(' · ');
                    const detail = [
                      d.removed.length > 0 && `${t('saves.session.removedList')}: ${d.removed.join(', ')}`,
                      d.added.length > 0 && `${t('saves.session.addedList')}: ${d.added.join(', ')}`,
                      d.updated.length > 0 && `${t('saves.session.updatedList')}: ${d.updated.join(', ')}`,
                    ].filter(Boolean).join('\n');
                    return (
                      <div className="text-[11px] text-amber-300 mt-0.5" title={detail}>
                        {t('saves.session.line', { when: when(d.at), what: parts })}
                      </div>
                    );
                  })()}
                  {(missing[save.id]?.length ?? 0) > 0 && (
                    <div className="mt-1 text-[11px] text-rose-300">
                      <span className="inline-flex items-center gap-1" title={t('saves.missing.title')}>
                        <ShieldAlert size={12} />
                        {t('saves.missing.line', { count: missing[save.id].length })}
                      </span>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {missing[save.id].map((m) => (
                          <button
                            key={`${m.workshop_id ?? ''}/${m.id}`}
                            onClick={() => (m.workshop_id ? onOpenWorkshopItem?.(m.workshop_id) : onSearchWorkshop?.(m.id))}
                            disabled={m.workshop_id ? !onOpenWorkshopItem : !onSearchWorkshop}
                            title={m.workshop_id ? t('saves.missing.openTitle', { id: m.workshop_id }) : t('saves.missing.searchTitle')}
                            className="px-1.5 py-0.5 rounded border border-rose-800/60 text-rose-200 hover:bg-rose-900/40 disabled:cursor-default cursor-pointer"
                          >
                            {m.id}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {(maps[save.id]?.missing.length ?? 0) > 0 && (() => {
                    const r = maps[save.id];
                    const over = r.missing.reduce((n, m) => n + m.over_listed, 0);
                    return (
                      <div className="mt-1 text-[11px] text-amber-300">
                        <span className="inline-flex items-center gap-1" title={t('saves.maps.title')}>
                          <Globe size={12} />
                          {t('saves.maps.line', { count: r.missing.length })}
                        </span>
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          {r.missing.map((m) => (
                            <span key={m.folder} title={t('saves.maps.chipTitle', { folder: m.folder, mod: m.mod_name, cells: m.cells, chunks: m.empty_chunks })} className="px-1.5 py-0.5 rounded border border-amber-800/60 text-amber-200">
                              {t('saves.maps.chip', { folder: m.folder, mod: m.mod_name })}
                            </span>
                          ))}
                          <button data-tone="neutral"
                            onClick={() => addMaps(save)}
                            disabled={working !== null || save.busy}
                            title={t('saves.maps.addTitle')}
                            className="pz-btn px-2 py-0.5 rounded-md bg-amber-700/60 hover:bg-amber-600/70 text-amber-50 font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            {t('saves.maps.add')}
                          </button>
                        </div>
                        {over > 0 && <div className="pz-quiet text-[10px] text-slate-500 mt-0.5">{t('saves.maps.overListed', { count: over })}</div>}
                      </div>
                    );
                  })()}
                  {(profileMods[save.id]?.mods.length ?? 0) > 0 && (() => {
                    const r = profileMods[save.id];
                    return (
                      <div className="mt-1 text-[11px] text-emerald-300">
                        <span className="inline-flex items-center gap-1" title={t('saves.profileMods.title')}>
                          <CirclePlus size={12} />
                          {t('saves.profileMods.line', { count: r.mods.length, profile: r.profile_name })}
                        </span>
                        <div className="flex flex-wrap items-center gap-1 mt-1">
                          {r.mods.map((id) => (
                            <span key={id} title={r.map_mods.includes(id) ? t('saves.profileMods.mapTitle') : undefined} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-emerald-800/60 text-emerald-200">
                              {r.map_mods.includes(id) && <Globe size={11} aria-hidden="true" />}
                              {id}
                            </span>
                          ))}
                          <button data-tone="go"
                            onClick={() => addProfileMods(save)}
                            disabled={working !== null || save.busy}
                            title={t('saves.profileMods.addTitle')}
                            className="pz-btn pz-btn-primary px-2 py-0.5 rounded-md bg-emerald-700/60 hover:bg-emerald-600/70 text-emerald-50 font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            {t('saves.profileMods.add')}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                  {(() => {
                    const list = save.kind === 'server_world' ? save.server_mod_ids : save.mods;
                    if (list.length === 0) return null;
                    return (
                      <div className="mt-1 text-[11px]">
                        <button
                          onClick={() => setModsOpen((o) => ({ ...o, [save.id]: !o[save.id] }))}
                          aria-expanded={!!modsOpen[save.id]}
                          className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                        >
                          {modsOpen[save.id] ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                          {t('modItem.saveMods', { count: list.length })}
                        </button>
                        {modsOpen[save.id] && (
                          <div className="mt-1">
                            <ModItemList kind="save" label={t('modItem.saveMods', { count: list.length })} numbered items={list.map((id) => ({ id, on: true }))} maxHeight="min(48vh, 420px)" />
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  <div className="mt-1 text-[11px]">
                    <button
                      onClick={() => void toggleInside(save)}
                      className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-200 cursor-pointer"
                      title={t('saves.inside.title')}
                    >
                      {insideOpen[save.id] ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                      <User size={12} />
                      {t('saves.inside.toggle')}
                    </button>
                    {insideOpen[save.id] && (() => {
                      const r = inside[save.id];
                      if (!r || r === 'loading') return <div className="flex items-center gap-1 text-slate-500 mt-1"><Loader2 size={12} className="animate-spin" />{t('saves.inside.reading')}</div>;
                      if ('error' in r) return <div className="text-red-300 mt-1">{r.error}</div>;
                      return (
                        <div className="mt-1 space-y-1.5 text-slate-300">
                          {r.players.length === 0 && <div className="text-slate-500">{t('saves.inside.noPlayers')}</div>}
                          {r.players.map((pl, i) => (
                            <div key={i}>
                              <span className="inline-flex items-center gap-1 text-slate-200"><User size={12} />{pl.name || t('saves.inside.noName')}</span>
                              <span className="ml-2 font-mono text-slate-400">{Math.round(pl.x)}, {Math.round(pl.y)}, {Math.round(pl.z)}</span>
                              {pl.dead && <span className="ml-2 text-red-300">{t('saves.inside.dead')}</span>}
                              {pl.items.length > 0 && (
                                <div className="pz-quiet text-[10px] text-slate-500 mt-0.5" title={pl.items.map((it) => `${it.item_type} ×${it.count}`).join('\n')}>
                                  {t('saves.inside.items', { count: pl.items.reduce((n, it) => n + it.count, 0), kinds: pl.items.length })}: {pl.items.slice(0, 12).map((it) => `${it.item_type.split('.').pop()}${it.count > 1 ? ` ×${it.count}` : ''}`).join(', ')}{pl.items.length > 12 ? ', …' : ''}
                                </div>
                              )}
                            </div>
                          ))}
                          {r.vehicles.length > 0 && (
                            <div>
                              <span className="inline-flex items-center gap-1 text-slate-200"><Car size={12} />{t('saves.inside.vehicles', { count: r.vehicles.length })}</span>
                              <div className="mt-0.5 space-y-0.5">
                                {r.vehicles.map((v) => (
                                  <div key={v.id} className="pz-quiet text-[10px] text-slate-400" title={v.items.map((it) => `${it.item_type} ×${it.count}`).join('\n') || undefined}>
                                    <span className="text-slate-300">{scriptName(v.script)}</span>
                                    <span className="font-mono ml-2">{Math.round(v.x)}, {Math.round(v.y)}</span>
                                    {v.distance !== null && <span className="ml-2">{t('saves.inside.away', { squares: Math.round(v.distance) })}</span>}
                                    {v.items.length > 0 && <span className="ml-2 text-slate-500">{t('saves.inside.vehicleItems', { count: v.items.reduce((n, it) => n + it.count, 0) })}</span>}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          <div className="text-[10px] text-slate-600">{t('saves.inside.note')}</div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
                <div className="pz-actions ml-auto justify-end">
                <div className="text-[11px]">{status(save)}</div>
                <button data-tone="go"
                  onClick={() => void backUp(save)}
                  disabled={working !== null || save.busy || !roomFor}
                  title={!roomFor ? t('saves.noRoom', { size: formatBytes(save.bytes) }) : undefined}
                  className="pz-btn pz-button pz-btn-primary shrink-0 px-2.5 py-1.5 text-xs"
                >
                  {t('saves.backUpNow')}
                </button>
                <button data-tone="neutral"
                  onClick={() => setRenaming({ id: save.id, name: save.world })}
                  disabled={working !== null || save.busy || !canRename(save)}
                  title={canRename(save) ? t('saves.renameTitle') : t('saves.renameNotThis')}
                  aria-label={t('saves.rename')}
                  className="pz-btn pz-btn-icon shrink-0 p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button data-tone="danger"
                  onClick={() => removeSave(save)}
                  disabled={working !== null || save.busy}
                  title={t('saves.removeTitle')}
                  aria-label={t('saves.remove')}
                  className="pz-btn pz-btn-icon shrink-0 p-1.5 text-slate-400 hover:text-red-300 hover:bg-red-950/40 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                </div>
              </div>
              {expanded && (
                <div data-help="saves.backups" className="border-t border-slate-800 px-4 py-2 space-y-1">
                  {save.backups.length === 0 && <div className="pz-quiet text-xs text-slate-500 py-2">{t('saves.noBackups')}</div>}
                  {save.backups.map((b) => (
                    <div key={b.file} className="pz-actions text-xs py-1.5">
                      <div className="flex-[1_1_14rem] min-w-0">
                        <span className="text-slate-200">{when(b.at)}</span>
                        <span className="ml-2 text-slate-400">{t(`saves.reason.${b.reason}`, { defaultValue: b.reason })}</span>
                        {b.kept && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded border border-sky-700/60 text-sky-300">{t('saves.keptChip')}</span>}
                        <div className="pz-quiet text-[10px] text-slate-500">
                          {t('saves.backupLine', { zip: formatBytes(b.zip_bytes), size: formatBytes(b.save_bytes), files: b.files.toLocaleString(), mods: b.mods.length })}
                          {b.verified && <span className="ml-2 text-emerald-400">✓ {t('saves.verified')}</span>}
                        </div>
                      </div>
                      <button onClick={() => void toggleKept(save, b)} disabled={working !== null} title={b.kept ? t('saves.unkeepTitle') : t('saves.keepTitle', { keep: overview?.keep_automatic ?? 5 })} className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-sky-300 disabled:opacity-40 cursor-pointer">
                        {b.kept ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                      </button>
                      <button data-tone="neutral" onClick={() => restore(save, b)} disabled={working !== null} className="pz-btn pz-button pz-btn-pill gap-1 px-2 py-1 font-normal">
                        <RotateCcw className="w-3.5 h-3.5" />{t('saves.restore')}
                      </button>
                      <button onClick={() => remove(save, b)} disabled={working !== null} className="p-1.5 rounded hover:bg-red-950/60 text-slate-500 hover:text-red-300 disabled:opacity-40 cursor-pointer" aria-label={t('saves.delete')} title={t('saves.delete')}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
