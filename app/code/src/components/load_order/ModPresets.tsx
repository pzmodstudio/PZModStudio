import React, { useState } from 'react';
import { FixOutcome, ModInfo, ModPreset, MissingModsReport } from '../../types';
import { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService, explainError } from '../../services/tauri';
import {
  AlertTriangle,
  Bookmark,
  Check,
  Download,
  ExternalLink,
  Plus,
  Save,
  ShieldCheck,
  Wrench,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { tHtml } from '../../i18n/html';
import { ask, askText, inform, tell } from '../common/ask';

const STORAGE_KEY = 'pz_mod_studio_saved_presets';

interface ModPresetsProps {
  paths: StudioPathsUI;
  mods: ModInfo[];
  /** Applies a preset's order and switches; without it the list is rebuilt here and handed to onReorder. */
  onApplyPresetLoadOrder?: (presetLoadOrder: string[], activeIds: string[]) => void;
  onReorder: (newOrder: ModInfo[]) => void;
  /** Opens this Workshop item's page in Browse Mods, for a mod the pack needs and you do not have. */
  onOpenInBrowser?: (workshopId: string) => void;
  toast: (message: string, ms?: number) => void;
}

/**
 * Presets: a named copy of the list -- which mods are on and in what order -- kept in the
 * browser store, and the `.pzpack` files they travel in. The dropdown button, its menu and the
 * two dialogs (save, import) live here; the dialogs are fixed overlays, so where this sits in the
 * page makes no difference.
 */
export const ModPresets: React.FC<ModPresetsProps> = ({
  paths,
  mods,
  onApplyPresetLoadOrder,
  onReorder,
  onOpenInBrowser,
  toast,
}) => {
  const { t } = useTranslation();
  const [savedPresets, setSavedPresets] = useState<ModPreset[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const [activePresetName, setActivePresetName] = useState<string | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState<boolean>(false);
  const [newPresetName, setNewPresetName] = useState<string>('');
  const [newPresetDesc, setNewPresetDesc] = useState<string>('');
  const [importedPreset, setImportedPreset] = useState<ModPreset | null>(null);
  // The fixes of the imported pack, once applied here: what happened to each.
  const [fixOutcomes, setFixOutcomes] = useState<FixOutcome[] | null>(null);
  const [fixesBusy, setFixesBusy] = useState(false);
  const [missingReport, setMissingReport] = useState<MissingModsReport | null>(null);

  const activeCount = mods.filter((m) => m.enabled).length;

  const persist = (updated: ModPreset[]) => {
    setSavedPresets(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  };

  /** The list as it is now, as a preset: only the mods switched on, in their order. */
  const currentAsPreset = (name: string, description?: string): ModPreset => ({
    id: `preset_${Date.now()}`,
    name,
    description,
    author: undefined,
    created_at: new Date().toISOString(),
    mods: mods.filter((m) => m.enabled).map((m) => ({
      mod_id: m.mod_id,
      name: m.name,
      workshop_id: m.workshop_id,
      enabled: true,
    })),
    // Only the mods this preset is about: the full list would hand the other player every
    // mod the exporter happens to own, plus packages that exist on no other machine.
    load_order: mods.filter((m) => m.enabled).map((m) => m.mod_id),
  });

  const handleSaveCurrentAsPreset = () => {
    if (!newPresetName.trim()) {
      void inform(t('presets.needName'));
      return;
    }
    const newPreset = currentAsPreset(newPresetName.trim(), newPresetDesc.trim() || undefined);
    persist([newPreset, ...savedPresets.filter((p) => p.name !== newPreset.name)]);
    setActivePresetName(newPreset.name);
    setIsSaveModalOpen(false);
    setNewPresetName('');
    setNewPresetDesc('');
    toast(t('presets.saved', { name: newPreset.name }));
  };

  const handleApplyPreset = (preset: ModPreset) => {
    const activeIds = preset.mods.filter((m) => m.enabled).map((m) => m.mod_id);
    if (onApplyPresetLoadOrder) {
      onApplyPresetLoadOrder(preset.load_order, activeIds);
    } else {
      const activeSet = new Set(activeIds);
      const modMap = new Map(mods.map((m) => [m.mod_id, m]));
      const reordered: ModInfo[] = [];

      preset.load_order.forEach((id) => {
        const found = modMap.get(id);
        if (found) {
          reordered.push({ ...found, enabled: activeSet.has(id) });
          modMap.delete(id);
        }
      });

      modMap.forEach((m) => {
        reordered.push({ ...m, enabled: activeSet.has(m.mod_id) });
      });

      onReorder(reordered);
    }
    setActivePresetName(preset.name);
    setIsDropdownOpen(false);
    setIsImportModalOpen(false);
    toast(t('presets.applied', { name: preset.name }));
  };

  const handleDeletePreset = async (presetId: string) => {
    const target = savedPresets.find((p) => p.id === presetId);
    if ((await ask({ body: t('presets.deleteConfirm', { name: target?.name || '' }), danger: true }))) {
      persist(savedPresets.filter((p) => p.id !== presetId));
      if (activePresetName === target?.name) {
        setActivePresetName(null);
      }
      toast(t('presets.deleted'), 2500);
    }
  };

  const handleExportPresetFile = async (targetPreset?: ModPreset) => {
    const presetToExport: ModPreset =
      targetPreset || currentAsPreset(activePresetName || 'ModList_Preset', t('presets.exportedFrom'));

    // The same list under different sandbox settings is a different game, so they can travel
    // with it. Asked for before the save dialog, and only when there is something to offer.
    let sandboxName: string | null = null;
    const mine = await TauriService.sandboxPresets(paths.user_zomboid_dir);
    if (mine.length === 1) {
      const only = mine[0];
      if (
        (await ask(t('presets.includeOne', { name: only.name, settings: only.settings, mod: only.mod_settings })))
      ) {
        sandboxName = only.name;
      }
    } else if (mine.length > 1) {
      const answer = (await askText(t('presets.includeWhich', { list: mine.map((p) => t('presets.sandboxLine', { name: p.name, settings: p.settings, mod: p.mod_settings })).join('\n') })));
      const match = mine.find((p) => p.name.toLowerCase() === (answer ?? '').trim().toLowerCase());
      if (answer && answer.trim() && !match) {
        void inform(t('presets.noSuchSandbox', { name: answer.trim() }));
      }
      sandboxName = match?.name ?? null;
    }

    try {
      const defaultFileName = `${presetToExport.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}.pzpack`;
      const includeFixes = await ask({ body: t('rights.share'), confirm: t('rights.include'), cancel: t('rights.omit'), danger: true });
      const filePath = await TauriService.pickSaveFile(defaultFileName, t('presets.filter'), 'pzpack');
      if (filePath) {
        const written = await TauriService.exportPresetFile(paths, presetToExport, filePath, sandboxName, includeFixes);
        const fixes = (written?.fixes ?? []).length;
        toast(t('presets.exported', { path: filePath }) + (fixes > 0 ? t('profiles.savedWithFixes', { count: fixes }) : ''), 6000);
      }
    } catch (err: any) {
      void tell(t('presets.exportError', { error: explainError(err) }));
    }
  };

  const handleImportPresetFile = async () => {
    try {
      const filePath = await TauriService.pickOpenFile(t('presets.filter'), 'pzpack');
      if (filePath) {
        const preset: ModPreset = await TauriService.importPresetFile(filePath);
        setImportedPreset(preset);

        const report: MissingModsReport = await TauriService.checkMissingPresetMods(
          preset,
          paths.user_zomboid_dir,
          paths.workshop_dir
        );
        setMissingReport(report);
        setIsImportModalOpen(true);
        setIsDropdownOpen(false);
      }
    } catch (err: any) {
      void tell(t('presets.importError', { error: explainError(err) }));
    }
  };

  const [receiving, setReceiving] = useState(false);
  const receive = async () => {
    if (!importedPreset || receiving) return;
    const attached = importedPreset.packages?.length ?? 0;
    setReceiving(true);
    try {
      if (attached && !(await ask({body:t('bundle.trust'), danger:true}))) return;
      const profile = await TauriService.receiveProfile(paths.user_zomboid_dir, importedPreset, attached > 0);
      closeImport();
      try {
        const {report} = await TauriService.getModHealth(paths, profile.active_mod_ids);
        await inform(t('bundle.done',{name:profile.name,errors:report.errors,warnings:report.warnings}));
      } catch { await inform(t('bundle.pending',{name:profile.name})); }
    } catch (e) {
      void tell(String(e).includes('bundle.invalid') ? t('bundle.invalid') : explainError(e));
    } finally { setReceiving(false); }
  };

  const handleApplyImportedPreset = () => {
    if (!importedPreset) return;
    handleApplyPreset(importedPreset);
    if (!savedPresets.some((p) => p.name === importedPreset.name)) {
      persist([importedPreset, ...savedPresets]);
    }
    setImportedPreset(null);
    setMissingReport(null);
  };

  const applyFixes = async () => {
    if (!importedPreset?.fixes?.length) return;
    const confirmed = await ask({ body: t('rights.apply'), danger: true });
    if (!confirmed) return;
    setFixesBusy(true);
    try {
      setFixOutcomes(await TauriService.applySharedFixes(paths, importedPreset.fixes, confirmed));
    } catch (err) {
      void tell(t('presets.fixesError', { error: explainError(err) }));
    } finally {
      setFixesBusy(false);
    }
  };

  const closeImport = () => {
    setFixOutcomes(null);
    setIsImportModalOpen(false);
    setImportedPreset(null);
    setMissingReport(null);
    setSubscribeState({ kind: 'idle' });
  };

  /**
   * Every missing mod that comes from the Workshop, subscribed in one go through the Steam client
   * (no key). Several mods can share one Workshop item, so each item is asked for once. Steam
   * downloads in the background; "Check again" reads the disk once it has.
   */
  const [subscribeState, setSubscribeState] = useState<
    | { kind: 'idle' }
    | { kind: 'working' }
    | { kind: 'done'; done: number; failed: [string, string][] }
  >({ kind: 'idle' });
  const missingWorkshopIds = [
    ...new Set((missingReport?.missing_mods ?? []).map((m) => m.workshop_id).filter((id): id is string => !!id)),
  ];
  const subscribeToMissing = async () => {
    setSubscribeState({ kind: 'working' });
    try {
      const outcome = await TauriService.workshopSubscribe(paths, missingWorkshopIds, true, { kind: 'list', list: importedPreset?.name ?? '' });
      setSubscribeState({ kind: 'done', done: outcome.done.length, failed: outcome.failed });
    } catch (err) {
      setSubscribeState({ kind: 'done', done: 0, failed: [['', explainError(err)]] });
    }
  };
  const checkAgain = async () => {
    if (!importedPreset) return;
    try {
      setMissingReport(await TauriService.checkMissingPresetMods(importedPreset, paths.user_zomboid_dir, paths.workshop_dir));
      setSubscribeState({ kind: 'idle' });
    } catch (err) {
      toast(explainError(err));
    }
  };

  return (
    <>
      <div className="relative">
        <button data-tone="neutral"
          onClick={() => setIsDropdownOpen(!isDropdownOpen)}
          className="pz-btn flex items-center gap-1.5 px-3 py-2 bg-surface-base hover:bg-surface-up text-ink-2 border border-line-soft text-xs font-medium transition cursor-pointer shrink-0"
          title={t('presets.buttonTitle')}
        >
          <Bookmark className="w-3.5 h-3.5 text-cyan-400" />
          <span>{activePresetName ? t('presets.buttonActive', { name: activePresetName }) : t('presets.buttonCount', { count: savedPresets.length })}</span>
        </button>

        {isDropdownOpen && (
          <div className="absolute right-0 top-full mt-2 w-72 bg-surface-base border border-line-soft rounded-xl shadow-2xl z-50 p-2 space-y-2">
            <div className="pz-label text-[11px] font-bold text-ink-4 px-2 py-1 uppercase tracking-wider border-b border-line-soft flex items-center justify-between">
              <span>{t('presets.menuTitle')}</span>
              <span className="text-cyan-400 font-mono text-[10px]">{t('presets.savedCount', { count: savedPresets.length })}</span>
            </div>

            <div className="space-y-1">
              <button
                onClick={() => {
                  setIsSaveModalOpen(true);
                  setIsDropdownOpen(false);
                }}
                className="pz-list-row w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-good-300 hover:bg-good-950/40 transition text-left cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-good" />
                <span>{t('presets.saveCurrent')}</span>
              </button>

              <button
                onClick={handleImportPresetFile}
                className="pz-list-row w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-cyan-300 hover:bg-cyan-950/40 transition text-left cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-cyan-400" />
                <span>{t('presets.importFile')}</span>
              </button>

              <button
                onClick={() => {
                  handleExportPresetFile();
                  setIsDropdownOpen(false);
                }}
                className="pz-list-row w-full flex items-center gap-2 px-2.5 py-1.5 text-xs text-ink-3 hover:bg-surface-up transition text-left cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-ink-4" />
                <span>{t('presets.exportCurrent')}</span>
              </button>
            </div>

            {savedPresets.length > 0 && (
              <>
                <div className="pz-quiet text-[10px] font-bold text-ink-5 px-2 pt-1 uppercase border-t border-line-soft">
                  {t('presets.loadSaved')}
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
                  {savedPresets.map((p) => (
                    <div
                      key={p.id}
                      className="pz-list-row flex items-center justify-between p-1.5 bg-surface-deep hover:bg-surface-up/80 border border-line-soft/80 text-xs group"
                    >
                      <button
                        onClick={async () => { if (await ask({ body: t('presets.applyConfirm', { name: p.name, count: p.mods.filter((m) => m.enabled).length }) })) handleApplyPreset(p); }}
                        className="flex-1 text-left truncate pr-2 text-ink-2 hover:text-cyan-300 font-medium text-xs cursor-pointer"
                        title={t('presets.loadTitle', { name: p.name, count: p.mods.length })}
                      >
                        <div className="truncate font-semibold" title={p.name}>{p.name}</div>
                        <div className="text-[10px] text-ink-5 font-mono">{t('presets.activeMods', { count: p.mods.filter((m) => m.enabled).length })}</div>
                      </button>
                      <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100">
                        <button
                          onClick={() => handleExportPresetFile(p)}
                          className="p-1 hover:text-cyan-400 transition cursor-pointer"
                          title={t('presets.exportAs')}
                        >
                          <Download className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => handleDeletePreset(p.id)}
                          className="p-1 hover:text-bad transition cursor-pointer"
                          title={t('presets.delete')}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Save Preset Dialog Modal */}
      {isSaveModalOpen && (
        <div className="pz-dialog-backdrop fixed inset-0 bg-surface-deep/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div data-tone="neutral" className="pz-dialog pz-dialog-s bg-surface-base border border-good-500/40 p-6 max-w-md w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-line-soft pb-3">
              <div className="flex items-center gap-2.5">
                <Bookmark className="w-5 h-5 text-good" />
                <h3 className="pz-dialog-title text-base font-bold text-ink-1">{t('presets.saveCurrent')}</h3>
              </div>
              <button onClick={() => setIsSaveModalOpen(false)} className="text-ink-5 hover:text-ink-3 p-1">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <p className="pz-body text-xs text-ink-3 leading-relaxed" dangerouslySetInnerHTML={{ __html: tHtml('presets.saveBlurb', { count: activeCount }) }} />

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-ink-3 block mb-1">{t('presets.nameLabel')}</label>
                <input
                  type="text"
                  placeholder={t('presets.namePlaceholder')}
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  className="pz-input w-full bg-surface-deep border border-line-soft focus:border-good-500 px-3 py-2 text-xs text-ink-2 outline-none"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-xs font-bold text-ink-3 block mb-1">{t('presets.descLabel')}</label>
                <input
                  type="text"
                  placeholder={t('presets.descPlaceholder')}
                  value={newPresetDesc}
                  onChange={(e) => setNewPresetDesc(e.target.value)}
                  className="pz-input w-full bg-surface-deep border border-line-soft focus:border-good-500 px-3 py-2 text-xs text-ink-2 outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-line-soft">
              <button data-tone="neutral"
                onClick={() => setIsSaveModalOpen(false)}
                className="pz-btn px-4 py-2 bg-surface-up hover:bg-surface-hi text-ink-3 text-xs font-medium transition cursor-pointer"
              >
                {t('presets.cancel')}
              </button>
              <button data-tone="go"
                onClick={handleSaveCurrentAsPreset}
                disabled={!newPresetName.trim()}
                className="pz-btn pz-btn-primary px-5 py-2 bg-gradient-to-r from-good-600 to-teal-600 hover:from-good-500 hover:to-teal-500 disabled:opacity-40 text-white text-xs font-bold shadow transition cursor-pointer flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{t('presets.save')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Imported Preset & Missing Mods Diagnostic Modal */}
      {isImportModalOpen && importedPreset && (
        <div className="pz-dialog-backdrop fixed inset-0 bg-surface-deep/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div data-tone="neutral" className="pz-dialog pz-dialog-s bg-surface-base border border-cyan-500/40 p-6 max-w-lg max-h-[90vh] overflow-auto w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-line-soft pb-3">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-cyan-400" />
                <div>
                  <h3 className="pz-dialog-title text-base font-bold text-ink-1">{t('presets.collection', { name: importedPreset.name })}</h3>
                  <p className="pz-quiet text-[11px] text-ink-4">{importedPreset.description || t('presets.importedFrom')}</p>
                </div>
              </div>
              <button onClick={closeImport} className="text-ink-5 hover:text-ink-3 p-1">
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {!!importedPreset.packages?.length && <div className="text-xs space-y-1 p-3 bg-surface-up">
              {importedPreset.packages.map(pkg=><div key={pkg.id} className="break-all">Merger · {pkg.id} ({pkg.files.length})</div>)}
              <p>{t('bundle.trust')}</p>
            </div>}
            {/* Diagnostic Report */}
            {missingReport && (
              <div className="space-y-2">
                {missingReport.missing_mods.length > 0 ? (
                  <div className="pz-card-flat p-3.5 bg-warn-950/70 border-2 border-warn-500/80 rounded-xl space-y-2 text-xs shadow-md">
                    <div className="flex items-center justify-between font-bold text-warn-300">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-warn shrink-0" />
                        <span>{t('presets.missingTitle', { count: missingReport.missing_mods.length })}</span>
                      </div>
                    </div>
                    <p className="pz-body text-[11px] text-ink-3 leading-relaxed">
                      {t('presets.missingBlurb')}
                    </p>
                    <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                      {missingReport.missing_mods.map((m, idx) => (
                        <div key={idx} className="flex items-center justify-between p-1.5 bg-surface-deep/80 rounded border border-line-soft text-[11px] font-mono">
                          <span className="text-ink-2 truncate max-w-[240px]">{m.name}</span>
                          {m.workshop_id ? (
                            <button
                              onClick={() => (onOpenInBrowser ? onOpenInBrowser(m.workshop_id!) : TauriService.openExternalUrl(`https://steamcommunity.com/sharedfiles/filedetails/?id=${m.workshop_id}`))}
                              className="text-cyan-400 hover:underline flex items-center gap-1 text-[10px]"
                            >
                              <span>{t('presets.steamLink', { id: m.workshop_id })}</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          ) : (
                            <span className="pz-quiet text-ink-5 text-[10px]">{t('presets.localMod')}</span>
                          )}
                        </div>
                      ))}
                    </div>
                    {missingWorkshopIds.length > 0 && (
                      <div className="pt-1 space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button data-tone="neutral"
                            onClick={subscribeToMissing}
                            disabled={subscribeState.kind === 'working'}
                            className="pz-btn flex items-center gap-1.5 px-3 py-1.5 bg-cyan-700 hover:bg-cyan-600 disabled:opacity-50 text-white text-[11px] font-bold shadow transition cursor-pointer"
                            title={t('presets.subscribeAllTitle')}
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>
                              {subscribeState.kind === 'working'
                                ? t('presets.subscribing')
                                : t('presets.subscribeAll', { count: missingWorkshopIds.length })}
                            </span>
                          </button>
                          {subscribeState.kind === 'done' && (
                            <button data-tone="good"
                              onClick={checkAgain}
                              className="pz-btn flex items-center gap-1.5 px-3 py-1.5 bg-surface-up hover:bg-surface-hi text-ink-2 border border-line-strong text-[11px] font-bold transition cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5 text-good" />
                              <span>{t('presets.checkAgain')}</span>
                            </button>
                          )}
                        </div>
                        {subscribeState.kind === 'done' && (
                          <div className="text-[11px] leading-relaxed space-y-0.5">
                            {subscribeState.done > 0 && (
                              <div className="text-good-300">{t('presets.subscribed', { count: subscribeState.done })}</div>
                            )}
                            {subscribeState.failed.length > 0 && (
                              <div className="text-rose-300">
                                {t('presets.subscribeFailed', { count: subscribeState.failed.length, reason: subscribeState.failed[0][1] })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="pz-card-flat p-3.5 bg-good-950/60 border border-good-700/80 rounded-xl flex items-center gap-3 text-xs text-good-300">
                    <ShieldCheck className="w-5 h-5 text-good shrink-0" />
                    <div>
                      <div className="font-bold">{t('presets.allInstalled')}</div>
                      <div className="pz-body text-[11px] text-ink-3">{t('presets.allInstalledBlurb')}</div>
                    </div>
                  </div>
                )}

                {/* Settings that came with the pack: saved only if the player wants them. */}
                {importedPreset?.sandbox && (
                  <div className="pz-card-flat p-3 bg-surface-base border border-line-strong rounded-xl space-y-2">
                    <div className="pz-body text-[11px] text-ink-2" dangerouslySetInnerHTML={{ __html: tHtml('presets.sandboxCarried', { name: importedPreset.sandbox.name, settings: importedPreset.sandbox.settings, mod: importedPreset.sandbox.mod_settings }) }} />
                    <button data-tone="neutral"
                      onClick={async () => {
                        if (!importedPreset?.sandbox) return;
                        try {
                          const name = await TauriService.writeSandboxPreset(paths.user_zomboid_dir, importedPreset.sandbox);
                          toast(t('presets.sandboxSaved', { name }), 5000);
                        } catch (err) {
                          void tell(explainError(err));
                        }
                      }}
                      className="pz-btn px-2.5 py-1.5 text-[11px] font-bold bg-surface-up hover:bg-surface-hi border border-line-strong text-ink-2 cursor-pointer transition"
                      title={t('presets.sandboxSaveTitle')}
                    >
                      {t('presets.sandboxSave')}
                    </button>
                  </div>
                )}

                {/* What the sender's PC did to some mods so they work: repeated here on your copies. */}
                {importedPreset?.fixes && importedPreset.fixes.length > 0 && (
                  <div className="pz-card-flat p-3 bg-surface-base border border-info-800/60 rounded-xl space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink-2">
                      <Wrench className="w-3.5 h-3.5 text-info" aria-hidden="true" />
                      {t('presets.fixesTitle', { count: importedPreset.fixes.length })}
                    </div>
                    <p className="pz-quiet text-[10px] text-ink-4 leading-relaxed">{t('presets.fixesBlurb')}</p>
                    <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                      {importedPreset.fixes.map((f) => {
                        const done = fixOutcomes?.find((o) => o.mod_id === f.mod_id && o.kind === f.kind);
                        const name = mods.find((m) => m.mod_id === f.mod_id)?.name ?? importedPreset.mods.find((m) => m.mod_id === f.mod_id)?.name ?? f.mod_id;
                        return (
                          <div key={f.kind + f.mod_id} className="p-1.5 bg-surface-deep/80 rounded border border-line-soft text-[11px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-ink-2 truncate">{name}</span>
                              <span className="pz-quiet text-[10px] text-ink-4 shrink-0">{f.kind === 'jar_patch' ? t('presets.fixJar') : t('presets.fixCopy')}</span>
                            </div>
                            <div className="pz-quiet text-[10px] text-ink-5 leading-snug">{f.kind === 'jar_patch' ? f.note : f.changes.join(' ')}</div>
                            {done && (
                              <div className={`text-[10px] mt-0.5 ${done.status === 'applied' || done.status === 'already' ? 'text-good-300' : done.status === 'skipped' ? 'text-warn-300' : 'text-bad-300'}`}>
                                {t(`presets.fixStatus.${done.status}`)} {done.detail}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    {!fixOutcomes && (
                      <button data-tone="neutral"
                        type="button"
                        onClick={() => void applyFixes()}
                        disabled={fixesBusy}
                        className="pz-btn px-3 py-1.5 text-[11px] font-bold bg-info-600 hover:bg-info-500 text-white cursor-pointer disabled:opacity-60"
                      >
                        {fixesBusy ? t('presets.fixesApplying') : t('presets.fixesApply')}
                      </button>
                    )}
                  </div>
                )}

                {/* The same list on a different build is a different game. */}
                {missingReport.pack_game_version &&
                  missingReport.your_game_version &&
                  missingReport.pack_game_version !== missingReport.your_game_version && (
                    <div className="pz-body pz-card-flat p-3 bg-surface-base border border-line-strong rounded-xl text-[11px] text-ink-3" dangerouslySetInnerHTML={{ __html: tHtml('presets.buildDiffers', { pack: missingReport.pack_game_version, yours: missingReport.your_game_version }) }} />
                  )}

                {/* Installed, but not the copy the pack was made with. */}
                {missingReport.drift && missingReport.drift.length > 0 && (
                  <div className="pz-card-flat p-3 bg-surface-base border border-line-strong rounded-xl space-y-2">
                    <div className="text-[11px] font-bold text-ink-2">
                      {t('presets.driftTitle', { count: missingReport.drift.length })}
                    </div>
                    <p className="pz-quiet text-[10px] text-ink-4 leading-relaxed">
                      {t('presets.driftBlurb')}
                    </p>
                    <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                      {missingReport.drift.map((d) => (
                        <div key={d.mod_id} className="flex items-center justify-between gap-2 p-1.5 bg-surface-deep/80 rounded border border-line-soft text-[11px]">
                          <span className="text-ink-2 truncate">{d.name}</span>
                          <span className="font-mono text-[10px] text-ink-4 shrink-0">
                            {d.direction === 'older'
                              ? t('presets.older')
                              : d.direction === 'newer'
                              ? t('presets.newer')
                              : t('presets.differs')}
                            {d.pack_version || d.your_version ? ` (${d.pack_version ?? '?'} → ${d.your_version ?? '?'})` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-line-soft">
              <button data-tone="neutral"
                onClick={closeImport}
                className="pz-btn px-4 py-2 bg-surface-up hover:bg-surface-hi text-ink-3 text-xs font-medium transition cursor-pointer"
              >
                {t('presets.cancel')}
              </button>
              <button data-tone="good" className="pz-btn pz-btn-primary px-3 py-2 text-xs" disabled={receiving} onClick={receive}>{receiving ? '…' : t('bundle.create')}</button>
              {!importedPreset.packages?.length && <button data-tone="good"
                disabled={receiving} onClick={handleApplyImportedPreset}
                className="pz-btn pz-btn-primary px-5 py-2 bg-gradient-to-r from-good-600 to-teal-600 hover:from-good-500 hover:to-teal-500 text-white text-xs font-bold shadow transition cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>{t('presets.apply')}</span>
              </button>}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
