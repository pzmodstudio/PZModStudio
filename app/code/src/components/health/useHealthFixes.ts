import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AutoMergeResult, CompatResult, HealthFix, HealthIssue, HealthReport, ModInfo } from '../../types';
import type { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService, reportBackendError } from '../../services/tauri';
import { applyFix } from '../../utils/healthFix';
import { confirmCopyRewrites } from '../../utils/requireFix';
import { fixNoteOf, rememberFixes, runAndRemember } from '../../utils/fixMemory';
import { appCannotTell, fixTarget, settleChecks, staleChecking, trackFix } from '../../utils/fixCheck';
import { DidItWork as DidItWorkStore, Check } from '../../services/didItWork';
import { ask } from '../common/ask';
import { dispatchFix, issueKey, opensOnly } from './healthFixes';

interface HealthFixesInput {
  paths: StudioPathsUI;
  mods: ModInfo[];
  report: HealthReport | null;
  checking: boolean;
  checks: Check[];
  onServer: boolean;
  profileCheckedAt: number | null;
  nameOf: (id: string) => string;
  onRecheck: () => void;
  onModsChanged: () => void;
  onApplyModList: (mods: ModInfo[]) => void;
  onOpenMerger: (relativePath: string) => void;
  onUpdatePatch?: (packageFolderName: string) => Promise<string | false>;
  onOpenInBrowser?: (workshopId: string) => void;
  onSearchInBrowser?: (text: string) => void;
}

export const useHealthFixes = ({ paths, mods, report, checking, checks, onServer, profileCheckedAt, nameOf, onRecheck, onModsChanged, onApplyModList, onOpenMerger, onUpdatePatch, onOpenInBrowser, onSearchInBrowser }: HealthFixesInput) => {
  const { t } = useTranslation();
  const [doneAt, setDoneAt] = useState(0);
  const [compatBusy, setCompatBusy] = useState(false);
  const [compatResult, setCompatResult] = useState<CompatResult | null>(null);
  const [mergeBusy, setMergeBusy] = useState(false);
  const [mergeResult, setMergeResult] = useState<AutoMergeResult | null>(null);
  const pendingCount = useRef(0);
  useEffect(() => {
    const tick = window.setInterval(() => {
      if (pendingCount.current === 0) return;
      const now = Date.now();
      setPending((prev) => {
        const next = new Map(Array.from(prev).filter(([, v]) => (v.saw ? now - v.at < 60000 : now - v.at < 8000 || compatBusy || mergeBusy)));
        return next.size === prev.size ? prev : next;
      });
    }, 1000);
    return () => window.clearInterval(tick);
  }, [compatBusy, mergeBusy]);

  const mergeFiles = async (relativePaths: string[]): Promise<boolean> => {
    if (relativePaths.length === 0) return false;
    setMergeBusy(true);
    try {
      const result = await TauriService.autoMergeConflicts(paths, relativePaths);
      setMergeResult(result);
      onModsChanged();
      onRecheck();
      return true;
    } catch (err) {
      reportBackendError('Merging conflicting files', err);
      return false;
    } finally {
      setMergeBusy(false);
    }
  };

  const makeCompatibleCopy = async (modId: string, started?: () => void): Promise<boolean> => {
    setCompatBusy(true);
    try {
      const rewrites = await TauriService.compatRequirePreview(paths, modId);
      if (!(await confirmCopyRewrites(rewrites, (files) => ask(t('health.confirmRequireRewrite', { mod: nameOf(modId), files: files.join(', ') }))))) return false;
      started?.();
      let result: CompatResult;
      try {
        result = await TauriService.makeCompatibleCopy(paths, modId, false);
      } catch (err) {
        const text = String(err);
        if (text.includes('earlier fixed copy')) {
          if (!(await ask({ body: t('health.freshCopy', { mod: modId }), danger: true }))) return false;
        } else if (text.includes('as a copy of the same mod')) {
          if (!(await ask({ body: t('health.replaceSameModCopy', { mod: nameOf(modId) }), danger: true }))) return false;
        } else {
          throw err;
        }
        result = await TauriService.makeCompatibleCopy(paths, modId, true);
      }
      setCompatResult(result);
      onModsChanged();
      onRecheck();
      return true;
    } catch (err) {
      reportBackendError('Making a compatible copy', err);
      return false;
    } finally {
      setCompatBusy(false);
    }
  };

  const removeCompatibleCopy = async (folder: string, started?: () => void): Promise<boolean> => {
    if (!(await ask(t('health.removeCopyConfirm', { folder })))) return false;
    started?.();
    try {
      await TauriService.removeCompatibleCopy(paths, folder);
      setCompatResult(null);
      say(t('health.copyRemovedDone', { folder }));
      onModsChanged();
      onRecheck();
      return true;
    } catch (err) {
      reportBackendError('Removing the compatible copy', err);
      return false;
    }
  };

  const adoptCopies = async (folders: string[]): Promise<string[]> => {
    const kept: string[] = [];
    for (const folder of folders) {
      try {
        await TauriService.adoptWorkshopCopy(paths, folder);
        kept.push(folder);
      } catch (err) {
        reportBackendError('Keeping the copy', err);
      }
    }
    if (kept.length > 0) say(t('health.copiesAdoptedDone', { count: kept.length }));
    onRecheck();
    return kept;
  };

  const recopyAll = async (modIds: string[]): Promise<string[]> => {
    setCompatBusy(true);
    const copied: string[] = [];
    try {
      for (const id of modIds) {
        try {
          await TauriService.recopyWorkshop(paths, id);
          copied.push(id);
        } catch (err) {
          reportBackendError('Copying the mod again', err);
        }
      }
    } finally {
      setCompatBusy(false);
    }
    if (copied.length > 0) say(t('health.recopiedDone', { count: copied.length }));
    onModsChanged();
    onRecheck();
    return copied;
  };

  const removeCompatibleCopies = async (folders: string[], started?: () => void): Promise<string[] | null> => {
    if (!(await ask(t('health.removeCopiesConfirm', { count: folders.length, folders: folders.join(', ') })))) return null;
    started?.();
    const removed: string[] = [];
    for (const folder of folders) {
      try {
        await TauriService.removeCompatibleCopy(paths, folder);
        removed.push(folder);
      } catch (err) {
        reportBackendError('Removing the compatible copy', err);
      }
    }
    setCompatResult(null);
    if (removed.length > 0) say(t('health.copiesRemovedDone', { count: removed.length }));
    onModsChanged();
    onRecheck();
    return removed;
  };

  const removeFromPackage = async (pkg: string, relativePath: string, started?: () => void): Promise<boolean> => {
    if (!(await ask(t('health.removeFromPackageConfirm', { file: relativePath, package: pkg.replace(/^Z_PZModStudio_/, '') })))) return false;
    started?.();
    try {
      await TauriService.removeFileFromPackage(paths, pkg, relativePath);
      onModsChanged();
      onRecheck();
      return true;
    } catch (err) {
      reportBackendError('Removing the file from the package', err);
      return false;
    }
  };

  const [done, setDone] = useState<string | null>(null);
  const say = (what: string) => {
    setDone(what);
    setDoneAt(0);
  };
  const [pending, setPending] = useState<Map<string, { saw: boolean; at: number }>>(new Map());
  const markPending = (issues: HealthIssue[]) =>
    setPending((prev) => {
      const next = new Map(prev);
      issues.forEach((i) => next.set(issueKey(i), { saw: checking, at: Date.now() }));
      return next;
    });
  const unmarkPending = (issues: HealthIssue[]) =>
    setPending((prev) => {
      if (!issues.some((i) => prev.has(issueKey(i)))) return prev;
      const next = new Map(prev);
      issues.forEach((i) => next.delete(issueKey(i)));
      return next;
    });
  const isPending = (i: HealthIssue) => pending.has(issueKey(i));
  pendingCount.current = pending.size;
  useEffect(() => {
    if (!checking || pending.size === 0) return;
    setPending((prev) => new Map(Array.from(prev, ([k, v]) => [k, { ...v, saw: true }] as const)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checking]);
  useEffect(() => {
    if (pending.size === 0 || report?.partial) return;
    const seen = new Set(Array.from(pending).filter(([, v]) => v.saw).map(([k]) => k));
    if (seen.size > 0 && report) settle(seen);
    setPending((prev) => new Map(Array.from(prev).filter(([, v]) => !v.saw)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report]);
  const settle = (keys?: Set<string>, list: Check[] = checks) => {
    const present = new Set((report?.issues ?? []).map(issueKey));
    settleChecks(list, present, keys).forEach((r) => void DidItWorkStore.recheck(paths, r.id, r.result));
  };
  useEffect(() => {
    if (onServer || checking || !report || report.partial) return;
    const stale = staleChecking(checks, profileCheckedAt);
    if (stale.length > 0) settle(undefined, stale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checks, checking, report, profileCheckedAt]);
  const trackFixes = (pairs: { issue: HealthIssue; fix: HealthFix }[]) => {
    const at = Math.floor(Date.now() / 1000);
    setDoneAt(at);
    void trackFix(pairs.map(({ issue, fix }) => ({ target: fixTarget(issue, fix, issueKey(issue), at), ask: appCannotTell(issue) })), {
      add: (target, ask) => DidItWorkStore.add(paths, target, ask),
      gameOpen: () => TauriService.gameStatus().then((pid) => pid !== null),
      markOpen: (target) => DidItWorkStore.markGameOpen(paths, target),
    });
  };
  const noteFixes = (applied: HealthFix[], issues: HealthIssue[]) => {
    rememberFixes(paths, notesFor(applied, issues));
    trackFixes(issues.flatMap((issue) => {
      const fix = applied.find((f) => issue.fixes.includes(f)) ?? (applied.length === 1 ? applied[0] : undefined);
      return fix && fixNoteOf(fix, issue) ? [{ issue, fix }] : [];
    }));
  };
  const copyAuthorSuggestion = async (modId: string) => {
    try {
      await navigator.clipboard.writeText(await TauriService.compatAuthorSuggestion(paths, modId));
      setDone(t('health.authorNote.copied'));
    } catch (err) {
      setDone(t('health.authorNote.failed', { reason: String(err) }));
    }
  };

  const handleFix = (fix: HealthFix, issue?: HealthIssue) => {
    const opens = opensOnly(fix);
    const hooks = {
      started: () => {
        if (!opens && issue) markPending([issue]);
      },
      notApplied: () => {
        if (issue) unmarkPending([issue]);
      },
    };
    const run = (go: (started: () => void) => boolean | Promise<boolean>) =>
      void runAndRemember(paths, [fixNoteOf(fix, issue)], go, hooks).then((applied) => {
        if (applied && issue && fixNoteOf(fix, issue)) trackFixes([{ issue, fix }]);
      });
    dispatchFix(fix, issue, {
      paths, mods, t, run, say, nameOf, onRecheck, onApplyModList, onOpenMerger, onUpdatePatch, onOpenInBrowser, onSearchInBrowser,
      mergeFiles, makeCompatibleCopy, removeCompatibleCopy, removeFromPackage, adoptCopies, recopyAll,
    });
  };

  const notesFor = (list: HealthFix[], issues: HealthIssue[]) => list.map((f) => fixNoteOf(f, issues.find((i) => i.fixes.includes(f)) ?? (issues.length === 1 ? issues[0] : undefined)));

  const handleFixes = (list: HealthFix[], issues: HealthIssue[] = []) => {
    let next = mods;
    const applied: HealthFix[] = [];
    for (const fix of list) {
      const after = applyFix(next, fix);
      if (after) {
        next = after;
        applied.push(fix);
      }
    }
    if (next === mods) {
      say(t('health.nothingChanged'));
      return 0;
    }
    markPending(issues);
    onApplyModList(next);
    say(t('health.changesMade', { count: applied.length }));
    noteFixes(applied, issues);
    return applied.length;
  };

  const undoFix = (fix: HealthFix) => {
    const next = applyFix(mods, fix);
    if (!next) return;
    onApplyModList(next);
    say(t('diag.check.undone'));
  };

  return {
    doneAt, done, setDone, say,
    compatBusy, compatResult, setCompatResult, mergeBusy, mergeResult, setMergeResult,
    mergeFiles, removeCompatibleCopies, adoptCopies, recopyAll,
    markPending, unmarkPending, isPending, noteFixes, copyAuthorSuggestion,
    handleFix, handleFixes, undoFix,
  };
};
