import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TranslatedErrorCard, ModInfo, RequireAnswer, PackageFileState, ErrorHistoryView, KeyHistory, PZServerConfig } from '../../types';
import { fixReach, reachLines, ServerList } from '../../utils/fixReach';
import i18next from 'i18next';
import { BisectPanel } from './BisectPanel';
import { StudioPathsUI } from '../settings/SettingsModule';
import { TauriService, explainError, reportBackendError } from '../../services/tauri';
import { applyRequireFix, packageForPatch } from '../../utils/requireFix';
import { rememberFixes } from '../../utils/fixMemory';
import { errorShape } from '../../utils/errorShape';
import { WasItRight } from '../doctor/WasItRight';
import { MoreDetails } from '../common/MoreDetails';
import { knownRequireFix, pickCandidate, requireVerdict, type RequireVerdict } from '../../utils/requireVerdict';
import { AlertCircle, AlertTriangle, Check, CheckCircle, Code2, Copy, Download, MessageSquare, Search, Trash2, Wrench, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cardText } from '../../i18n/backendText';
import { saysNothingToDo } from './cardActions';
import { packageDisplayOf } from '../../utils/studioMods';
import { ask } from '../common/ask';
import { MenuItem, menuSubjectProps } from '../common/ContextMenu';

/** The game names a Studio package when it read the package's patched copy of a mod's file. */
/** A card the game wrote for a Studio package ("PZ Mod Studio - Merged Package - X", or the older "PZ Mod Studio Patch: X"). */
const isPackageCard = (name: string | null | undefined) => packageDisplayOf(name) !== null;
/** Cards about a Java mod (its jar): nothing the Merger can patch. */
const JAVA_MOD_CODES = new Set(['java_patch_failed', 'java_mod_turned_off', 'java_shader_failed', 'java_addon_incompatible', 'java_mod_error']);

interface DiagnosticsPanelProps {
  paths: StudioPathsUI;
  /** The installed mods: to find a mod the log named, and for the hunt. */
  mods: ModInfo[];
  errorCards: TranslatedErrorCard[];
  /** The lines of the log in front of the user, for counts and for the stack under an error. */
  logLines: string[];
  /** The live console's lines, which go into a report as the context around the error. */
  reportLines: string[];
  /** Re-reads the Mod List after a fix has written to disk. */
  onRefreshMods: () => void;
  /** The Build 42 shim travels inside a merge package, so repairs start in the Merger. */
  onOpenMerger: () => void;
  /** Switches a mod off by name, for when the game blames it for an error. */
  onSwitchOffMod?: (modName: string) => void;
  /** Opens the Merger on this mod's files to patch one; with a file name from the log, that file. */
  onPatchMod?: (modId: string, fileHint?: string | null, fix?: { from: string; to: string } | null) => void;
  onClearErrorCards?: () => void;
  /** Removes one card, once what it reported has been fixed. */
  onDismissErrorCard?: (cardId: string) => void;
  /** Puts a term in the console search on the left. */
  onInspect: (term: string) => void;
  /** A short note for the console's status badge ("Saved to ..."). */
  onStatus: (message: string) => void;
  /** The active profile's name: the list a fix reaches in single player. */
  profileName?: string | null;
  /** The title of the log in front when it is not the game's own (the server's, player 2's): the cards are still the game's. */
  viewingOther?: string | null;
  /** The cards are a server's or player 2's (that log's tab title): its list is not the profile's. */
  cardsFrom?: string | null;
  /** The card of the error the game's notice showed: scrolled to, lit up, with one line above the cards. */
  focus?: { cardId: string; token: number; count: number } | null;
  /** The line about the notice's card closed. */
  onFocusClose?: () => void;
  /** Shown above the cards: what the whole log says (a Java mod ZombieBuddy left out, and what it took down). */
  above?: React.ReactNode;
}

/**
 * The right column of the Monitor: what the game threw and what it warned about, one card each,
 * with what can be done from here -- a known require fix published into the package, a copy taken
 * out of it, a file opened in the Merger, a mod switched off -- and the hunt for what the log
 * cannot name.
 */
export const DiagnosticsPanel: React.FC<DiagnosticsPanelProps> = ({
  paths,
  mods,
  errorCards,
  reportLines,
  onRefreshMods,
  onOpenMerger,
  onSwitchOffMod,
  onPatchMod,
  onClearErrorCards,
  onDismissErrorCard,
  onInspect,
  onStatus,
  profileName = null,
  viewingOther = null,
  cardsFrom = null,
  focus = null,
  onFocusClose,
  above = null,
}) => {
  const { t } = useTranslation();
  const [copiedCardId, setCopiedCardId] = useState<string | null>(null);

  /**
   * Gathers everything about one error into a file. The log the Monitor already holds goes in as
   * context, so whoever reads it can see what led up to the error.
   */
  const buildReportFor = async (card: TranslatedErrorCard): Promise<string | null> => {
    const lines = reportLines;
    const at = lines.findIndex((l) => l === card.raw_error);
    const from = at >= 0 ? Math.max(0, at - 15) : Math.max(0, lines.length - 20);
    const to = at >= 0 ? Math.min(lines.length, at + 10) : lines.length;
    try {
      return await TauriService.buildErrorReport(paths, {
        rawError: card.raw_error,
        title: card.title,
        explanation: card.explanation,
        modName: card.mod_name ?? null,
        sourceFile: card.source_file ?? null,
        logContext: lines.slice(from, to),
        code: card.code ?? null,
        params: card.params ?? {},
      });
    } catch (err) {
      reportBackendError(t('monitor.errors.writingReport'), err);
      return null;
    }
  };

  const handleSaveReport = async (card: TranslatedErrorCard) => {
    const report = await buildReportFor(card);
    if (!report) return;
    const slug = (card.mod_name ?? 'error').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const path = await TauriService.pickSaveFile(`pz-error-${slug || 'report'}.md`, t('monitor.cards.mdFilter'), 'md');
    if (!path) return;
    try {
      await TauriService.saveTextFile(path, report);
      onStatus(t('monitor.cards.savedTo', { path }));
    } catch (err) {
      reportBackendError(t('monitor.errors.savingReport'), err);
    }
  };

  const handleCopyReport = async (card: TranslatedErrorCard) => {
    const report = await buildReportFor(card);
    if (!report) return;
    await navigator.clipboard.writeText(report);
    onStatus(t('monitor.cards.reportCopied'));
  };

  /** The report with what to ask first: pasted into any chat assistant, no key needed. */
  const handleCopyForAssistant = async (card: TranslatedErrorCard) => {
    const report = await buildReportFor(card);
    if (!report) return;
    await navigator.clipboard.writeText(`${t('assistant.monitorAsk', { mod: card.mod_name ?? t('assistant.unknownMod') })}

${report}`);
    onStatus(t('assistant.copied'));
  };

  const handleInspectInConsole = (card: TranslatedErrorCard) => {
    let term = '';
    if (card.source_file) {
      term = card.source_file.split(/[/|\\]/).pop() || '';
    } else if (card.raw_error) {
      const match = card.raw_error.match(/([a-zA-Z0-9_]+\.lua|[a-zA-Z0-9_]+Exception|[a-zA-Z0-9_]+State|isLocalPlayer|ToggleDoor|BWORoomPrograms)/);
      term = match ? match[1] : card.raw_error.slice(0, 25);
    }
    onInspect(term);
  };

  const handleCopyCardSnippet = (cardId: string, snippet: string) => {
    navigator.clipboard.writeText(snippet);
    setCopiedCardId(cardId);
    setTimeout(() => setCopiedCardId(null), 2000);
  };

  /**
   * How many error lines of each shape the log in front of you holds, so a card can say whether
   * it happened once or six hundred times. Counted from the log itself rather than remembered as
   * cards arrive, so it is the same for a live session and a log loaded from disk.
   */
  const errorCounts = useMemo(() => {
    const counts = new Map<string, number>();
    let total = 0;
    for (const line of reportLines) {
      if (!line.startsWith('ERROR')) continue;
      total += 1;
      const shape = errorShape(line);
      counts.set(shape, (counts.get(shape) ?? 0) + 1);
    }
    return { counts, total, distinct: counts.size };
  }, [reportLines]);

  const timesSeen = (card: TranslatedErrorCard) => Math.max(errorCounts.counts.get(errorShape(card.raw_error)) ?? 0, Number(card.params?.times) || 0);

  /**
   * What threw and what merely complained, kept apart: seven `require` warnings under a red
   * "Action Required" made a list that played fine look broken. The level the game wrote the
   * line at is the measure, and the cards that threw come first.
   */
  const isWarning = (card: TranslatedErrorCard) => card.severity === 'WARNING';

  /** The log names a mod by its display name; the Merger needs its id. */
  const modIdNamed = (name: string | null | undefined): string | null => {
    if (!name) return null;
    const hit = mods.find((m) => m.name === name || m.mod_id === name);
    return hit ? hit.mod_id : null;
  };
  /** `ZombiesAmputation.lua` from a card's source file, for the Merger to find in the mod. */
  const fileNamed = (card: TranslatedErrorCard): string | null =>
    card.source_file ? card.source_file.split(/[/\\]/).pop() || null : null;
  const exceptionCards = useMemo(() => errorCards.filter((c) => !isWarning(c)), [errorCards]);
  const warningCards = useMemo(() => errorCards.filter(isWarning), [errorCards]);
  const orderedCards = useMemo(() => [...exceptionCards, ...warningCards], [exceptionCards, warningCards]);

  /**
   * `require("X") failed` is the commonest complaint in a Build 42 log and says nothing you can
   * act on by itself. The module is usually still there under another path, sometimes in another
   * mod, sometimes nowhere at all -- and which of the three it is decides what to do about it.
   * Looked up for every such card at once, since the index costs the same for one or twenty.
   */
  const [requireAnswers, setRequireAnswers] = useState<Record<string, RequireAnswer>>({});

  const moduleWanted = (card: TranslatedErrorCard): string | null => {
    const found = card.raw_error.match(/require\(\s*["']([^"']+)["']\s*\)/);
    return found ? found[1] : null;
  };
  /**
   * "Fix the path" from the card, with no trip to the Merger: the file is read from the mod, the
   * require rewritten, and the result published into the package in place -- the package stays
   * packaged, nothing is unpacked. What the card then says is what happened, and what is left
   * (relaunch the game) is the only step the Studio cannot take.
   */
  const [fixNotes, setFixNotes] = useState<Record<string, string>>({});
  /** Whether each card's error was seen in earlier sessions, from the Studio's error history. */
  const [history, setHistory] = useState<{ view: ErrorHistoryView; byId: Map<string, KeyHistory> } | null>(null);
  const [onlyNew, setOnlyNew] = useState(false);
  const cardsKey = errorCards.map((c) => c.id).join('|');
  useEffect(() => {
    if (errorCards.length === 0 || !paths.user_zomboid_dir) {
      setHistory(null);
      return;
    }
    let live = true;
    const timer = window.setTimeout(() => {
      void TauriService.errorHistory(paths, errorCards.map((c) => c.raw_error)).then((view) => {
        if (!live || !view) return;
        const byId = new Map<string, KeyHistory>();
        errorCards.forEach((c, i) => {
          if (view.keys[i]) byId.set(c.id, view.keys[i]);
        });
        setHistory({ view, byId });
      });
    }, 400);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardsKey, paths.user_zomboid_dir]);
  const historyOf = (card: TranslatedErrorCard): KeyHistory | undefined => history?.byId.get(card.id);
  const newCount = errorCards.filter((c) => historyOf(c)?.new).length;
  const dayOf = (secs: number | null) => (secs ? new Date(secs * 1000).toLocaleDateString(i18next.language) : '');
  const shownCards = onlyNew && history ? orderedCards.filter((c) => historyOf(c)?.new) : orderedCards;
  /**
   * The game's notice sent its error here: its card is scrolled to and lit up for a few seconds
   * (as the Mod List lights a row it was sent to), with "Only the new ones" off when that hid it.
   */
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const listRef = useRef<HTMLDivElement>(null);
  const [litCardId, setLitCardId] = useState<string | null>(null);
  const focusCard = focus ? errorCards.find((c) => c.id === focus.cardId) ?? null : null;
  useEffect(() => {
    if (!focus) return;
    setOnlyNew(false);
    setLitCardId(focus.cardId);
    // The card's top to the top of the list, so all of it shows (scrollIntoView would also move the
    // page's own hidden-overflow boxes). Late enough for the Live details to have folded.
    const scroll = window.setTimeout(() => {
      const list = listRef.current;
      const card = cardRefs.current[focus.cardId];
      if (!list || !card) return;
      const top = list.scrollTop + card.getBoundingClientRect().top - list.getBoundingClientRect().top - 4;
      const calm = document.documentElement.dataset.effects === 'reduced' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      list.scrollTo({ top: Math.max(0, top), behavior: calm ? 'auto' : 'smooth' });
    }, 120);
    const unlight = window.setTimeout(() => setLitCardId(null), 4000);
    return () => {
      window.clearTimeout(scroll);
      window.clearTimeout(unlight);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.token]);
  /** The package's copies beside the mods' own files, read once a card names a package. */
  const [packageFiles, setPackageFiles] = useState<PackageFileState[] | null>(null);
  const anyPackageCard = errorCards.some((c) => isPackageCard(c.mod_name));
  useEffect(() => {
    if (!anyPackageCard || !paths.user_zomboid_dir) return;
    let live = true;
    void TauriService.packageFileStates(paths, mods.filter((m) => m.enabled).map((m) => m.mod_id)).then((states) => {
      if (live) setPackageFiles(states);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anyPackageCard, paths.user_zomboid_dir, mods]);
  /** The package's copy a card is about, when the package holds a file of that name. */
  const packageStateOf = (card: TranslatedErrorCard): PackageFileState | undefined => {
    const file = card.source_file?.split(/[/\\]/).pop()?.toLowerCase();
    if (!file || !packageFiles) return undefined;
    return packageFiles.find((f) => f.relative_path.toLowerCase().endsWith('/' + file));
  };
  const [fixing, setFixing] = useState<string | null>(null);
  const [fixedBanner, setFixedBanner] = useState<string | null>(null);
  /**
   * Whether the game is running, asked while a card offers a path fix: the fix publishes into the
   * package, and the game holds the package's folder while it runs. The button says so before it
   * is pressed instead of failing after.
   */
  const [gameRunning, setGameRunning] = useState(false);
  const anyRequireCard = errorCards.some((c) => /require\(/.test(c.raw_error));
  useEffect(() => {
    if (!anyRequireCard) return;
    let live = true;
    const ask = () => void TauriService.gameStatus().then((pid) => live && setGameRunning(pid !== null));
    ask();
    const timer = window.setInterval(ask, 5000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [anyRequireCard]);
  /** Every server's Mods=, read when a fix needs to say who it reaches. */
  const serverLists = async (): Promise<ServerList[]> =>
    ((await TauriService.listServerConfigs(paths.user_zomboid_dir || '').catch(() => [])) as PZServerConfig[]).map((s) => ({ name: s.name, mods: s.mods }));
  /** "Fixed" plus where: the package in Zomboid/mods, the profile, the servers that load it and those that do not. */
  const withReach = async (said: string, packageFolder: string) => {
    const reach = fixReach('package', packageFolder, profileName, await serverLists());
    return [said, ...reachLines(reach).map((l) => t(l.key, l.values))].join('\n');
  };

  const handleFixPath = async (card: TranslatedErrorCard, fix: { from: string; to: string }) => {
    // Asked again at the press: the game may have started since the last look.
    if ((await TauriService.gameStatus()) !== null) {
      setGameRunning(true);
      setFixNotes((prev) => ({ ...prev, [card.id]: t('monitor.fixes.closeGameFirst') }));
      return;
    }
    setFixing(card.id);
    try {
      // The files that ask for the module, in every active mod. The log names the file on some
      // lines and on others (`KahluaThread.call > require(...)`) nobody -- and then the mod the
      // card names is a guess from the lines above, which is wrong when two mods' files load one
      // after the other. The module is the one thing the line says for certain.
      const asking = await TauriService.activeModsFilesRequiring(paths, fix.from);
      if (asking.length === 0) {
        setFixNotes((prev) => ({
          ...prev,
          [card.id]: t('monitor.fixes.noFileAsks', { module: fix.from }),
        }));
        return;
      }
      const packages = await TauriService.listMergedPackages(paths.user_zomboid_dir || '', paths.mod_list_ini_path || '');
      // The backend keeps a package built for another profile out of it: the first publish says
      // which package took the file, and the rest go there too.
      let folder = packageForPatch(packages);
      const done: string[] = [];
      const fixedMods: string[] = [];
      for (const { mod_id, mod_name, file } of asking) {
        const opened = await TauriService.modFileToPatch(paths, mod_id, file.relative_path);
        const fixed = applyRequireFix(opened.merged_output || opened.base_content, fix);
        if (!fixed) continue;
        folder = (await TauriService.publishFileIntoPackage(paths, folder, opened.relative_path, fixed.content)).package_folder || folder;
        done.push(t('monitor.fixes.doneItem', { file: file.relative_path.split('/').pop(), mod: mod_name, line: fixed.line }));
        fixedMods.push(mod_id);
      }
      // The fix memory: each mod whose file was published fixed, so later sessions say whether its error stopped.
      rememberFixes(paths, fixedMods.map((modId) => ({ modId, action: 'fix_require_path', code: card.code ?? 'require_failed', key: null })));
      if (done.length === 0) {
        setFixNotes((prev) => ({ ...prev, [card.id]: t('monitor.fixes.nothingToRewrite', { module: fix.from }) }));
        return;
      }
      // Done: the card goes, and one line above the list says what happened and what is left.
      const display = packages.find((p) => p.folder_name === folder)?.display_name ?? folder;
      setFixedBanner(
        await withReach(
          t(done.length === 1 ? 'monitor.fixes.pathFixedOne' : 'monitor.fixes.pathFixedMany', {
            files: done.join(', '),
            to: fix.to,
            package: display,
          }),
          folder
        )
      );
      onDismissErrorCard?.(card.id);
      onRefreshMods();
    } catch (err) {
      setFixNotes((prev) => ({ ...prev, [card.id]: explainError(err) }));
    } finally {
      setFixing(null);
    }
  };

  /**
   * Takes the package's copy of a mod file out, from the card. A copy that changed nothing only
   * freezes the file and gets the package blamed for the mod's own lines; a copy that did change
   * something is the player's, so they are asked first.
   */
  const handleRemoveCopy = async (card: TranslatedErrorCard) => {
    const file = fileNamed(card);
    const display = packageDisplayOf(card.mod_name) ?? '';
    if (!file || !display) return;
    if (
      !(await ask(t('monitor.fixes.removeCopyConfirm', { file, package: display })))
    )
      return;
    setFixing(card.id);
    try {
      const packages = await TauriService.listMergedPackages(paths.user_zomboid_dir || '', paths.mod_list_ini_path || '');
      const folder = packages.find((p) => p.display_name === display)?.folder_name ?? `Z_PZModStudio_${display.replace(/ /g, '_')}`;
      const result = await TauriService.removeFileFromPackage(paths, folder, file);
      rememberFixes(paths, [{ modId: folder, action: 'remove_from_package', code: card.code ?? 'package_file', key: null }]);
      setFixedBanner(await withReach(t('monitor.fixes.copyRemoved', { file, package: display, count: result.files_written }), folder));
      onDismissErrorCard?.(card.id);
      onRefreshMods();
    } catch (err) {
      setFixNotes((prev) => ({ ...prev, [card.id]: explainError(err) }));
    } finally {
      setFixing(null);
    }
  };

  /**
   * A card the Build 42 shim answers. The shim rides in every published package, so what to do
   * depends on the packages: one published and on means the shim is already in the game (the
   * line is from a session without it, or the shim does not cover it); one open as a draft means
   * the game is without it until it is published; none means one has to be made in the Merger.
   */
  const [shimNotes, setShimNotes] = useState<Record<string, string>>({});
  const handleShimCard = async (card: TranslatedErrorCard) => {
    let packages: Awaited<ReturnType<typeof TauriService.listMergedPackages>> = [];
    try {
      packages = await TauriService.listMergedPackages(paths.user_zomboid_dir || '', paths.mod_list_ini_path || '');
    } catch {
      // Without the list, the Merger is still the place to look.
    }
    const own = packages.filter((p) => !p.is_companion_bridge);
    const live = own.find((p) => p.is_packaged && p.is_active_in_modlist);
    const draft = own.find((p) => !p.is_packaged);
    if (live) {
      setShimNotes((prev) => ({ ...prev, [card.id]: t('monitor.fixes.shimLive', { package: live.display_name }) }));
      return;
    }
    if (draft) {
      setShimNotes((prev) => ({ ...prev, [card.id]: t('monitor.fixes.shimDraft', { package: draft.display_name }) }));
    }
    onOpenMerger();
  };

  /** Whether a line after this card's names the same file with an error: the require did cost something. */
  const fileFailedLater = (card: TranslatedErrorCard): boolean => {
    const file = fileNamed(card);
    if (!file) return false;
    const at = reportLines.findIndex((l) => l.includes(card.raw_error.trim()));
    return reportLines.slice(at + 1).some((l) => l.includes(file) && !l.includes('require(') && /ERROR|Exception|attempted|non-table|nil value/.test(l));
  };

  /** The mod a card is about, as the Mod List has it. */
  const modOf = (card: TranslatedErrorCard): ModInfo | undefined => {
    const name = card.mod_name ?? modFromStack(card);
    return name ? mods.find((m) => m.name === name || m.mod_id === name) : undefined;
  };
  /**
   * The module found for a card's failed require: the game's, or one in a mod that has to do with
   * the one that asked. The lookup goes by file name, so a module in a mod with no tie to it may
   * be another one called the same, and then nothing is fixed from it.
   */
  const pickedFor = (card: TranslatedErrorCard) => {
    const wanted = moduleWanted(card);
    return pickCandidate(wanted ? requireAnswers[wanted] : undefined, modOf(card), mods);
  };
  /** What the failed require came to, from what the log and the installed mods show. */
  const verdictOf = (card: TranslatedErrorCard): RequireVerdict | null => {
    const wanted = moduleWanted(card);
    const answer = wanted ? requireAnswers[wanted] : undefined;
    if (!answer) return null;
    return requireVerdict({
      answer,
      picked: pickedFor(card),
      carriedOn: isWarning(card),
      // "No error from that file follows" is only said of a file the line names, in the log in front.
      fileInLog: !!fileNamed(card) && reportLines.some((l) => l.includes(card.raw_error.trim())),
      fileFailedLater: fileFailedLater(card),
    });
  };
  /**
   * A module the game itself has under its Build 42 path: the game runs its own Lua before any
   * mod's, so the module is there anyway, and unless the file failed afterwards the line is noise.
   */
  const requireOnlyNoise = (card: TranslatedErrorCard): boolean => verdictOf(card) === 'gameMovedNoise';
  /** The module is in no mod that is on, the game carried on and the file did not fail: nothing to do. */
  const requireOptional = (card: TranslatedErrorCard): boolean => ['optional', 'optionalOff'].includes(verdictOf(card) ?? '');

  /** What became of the require, in the app's language. */
  const requireText = (card: TranslatedErrorCard, answer: RequireAnswer): string => {
    const verdict = verdictOf(card);
    const picked = pickedFor(card);
    const mod = card.mod_name ?? modFromStack(card) ?? t('monitor.require.aMod');
    const off = answer.installed_off?.[0];
    if (verdict === 'optional') return t('monitor.require.optional', { mod, wanted: answer.wanted, file: fileNamed(card) ?? '' });
    if (verdict === 'optionalOff' && off) return t('monitor.require.optionalOff', { mod, wanted: answer.wanted, owner: off.owner, file: fileNamed(card) ?? '' });
    if (!picked) return off ? t('monitor.require.nowhereOff', { wanted: answer.wanted, owner: off.owner }) : t('monitor.require.nowhere', { wanted: answer.wanted });
    const best = picked.best;
    const owner = best.owner === 'the game' ? t('monitor.require.theGame') : best.owner;
    if (verdict === 'samePath') return t('monitor.require.samePath', { owner, path: best.module_path, phase: best.phase });
    if (verdict === 'gameMovedNoise') return t('monitor.require.gameMovedNoise', { path: best.module_path, phase: best.phase, wanted: answer.wanted });
    if (verdict === 'gameMovedFailed') return t('monitor.require.gameMovedFailed', { path: best.module_path, phase: best.phase, wanted: answer.wanted, file: fileNamed(card) ?? '' });
    return t(verdict === 'movedUnrelated' ? 'monitor.require.movedUnrelated' : 'monitor.require.moved', { owner, path: best.module_path, phase: best.phase, wanted: answer.wanted });
  };

  /** A `require` the Studio found at another path: the fix is known before the file is opened. */
  const knownFix = (card: TranslatedErrorCard): { from: string; to: string } | null => knownRequireFix(moduleWanted(card), pickedFor(card));

  /** Opens the player's own file at the line the game's stack gave, in their editor. */
  const handleOpenOwnFile = async (card: TranslatedErrorCard) => {
    if (!card.own_file) return;
    try {
      const where = await TauriService.openInEditor(paths, card.own_file, card.line_number ?? null, null);
      onStatus(t('monitor.fixes.openedOwnFile', { where }));
    } catch {
      // Already shown by TauriService.
    }
  };

  useEffect(() => {
    const wanted = Array.from(
      new Set(errorCards.map(moduleWanted).filter((w): w is string => !!w))
    ).filter((w) => !(w in requireAnswers));
    if (wanted.length === 0 || !paths.is_valid) return;
    let alive = true;
    void (async () => {
      const answers = await TauriService.resolveFailedRequires(paths, wanted);
      if (!alive) return;
      setRequireAnswers((current) => {
        const next = { ...current };
        for (const a of answers) next[a.wanted] = a;
        return next;
      });
    })();
    return () => {
      alive = false;
    };
  }, [errorCards, paths.is_valid]);

  /**
   * The mod a card belongs to when the error line itself does not say.
   *
   * The game writes `ERROR ... Exception thrown` first and the stack trace after it, and it is
   * the frames that carry `Lua((MOD:Name))`. The backend only sees one line at a time, so it
   * cannot look ahead; here the whole log is in front of us, so the frames just below the error
   * are read for the name.
   */
  const modFromStack = (card: TranslatedErrorCard): string | null => {
    // A mod's translated text, or a line in one of the game's own files, says whose it is (or
    // that it is nobody's): a mod named on a line nearby is someone else.
    // A mod option label's card names its mod only when its labels match the errors one for one.
    if (card.code === 'translator_text' || card.code === 'option_text' || card.code === 'save_item_missing' || card.code === 'connection_lost' || card.code === 'windows_low_memory' || card.raw_error.includes('Lua(Vanilla)')) return null;
    const at = reportLines.findIndex((l) => l.includes(card.raw_error.trim()));
    if (at < 0) return null;
    for (const line of reportLines.slice(at, at + 30)) {
      const found = line.match(/Lua\(\(MOD:(.+?)\)\)/);
      // The Studio's profiler wraps every handler to time it: on every such stack, never the cause.
      if (found && !found[1].startsWith('PZ Mod Studio')) return found[1];
    }
    return null;
  };

  return (
    <div data-help="monitor.cards" className="pz-panel pz-surface-glass flex flex-col overflow-hidden p-3 space-y-2.5 min-h-0">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <div>
          <h3 className="pz-section-title text-xs font-bold text-slate-200 flex items-center gap-2">
            <span>{t('monitor.cards.heading')}</span>
            {exceptionCards.length > 0 && (
              <span
                className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 border border-red-500/30 font-mono"
                title={t('monitor.cards.exceptionsBadgeTitle')}
              >
                {t('monitor.cards.exceptionsBadge', { count: exceptionCards.length })}
              </span>
            )}
            {warningCards.length > 0 && (
              <span
                className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono"
                title={t('monitor.cards.warningsBadgeTitle')}
              >
                {t('monitor.cards.warningsBadge', { count: warningCards.length })}
              </span>
            )}
          </h3>
          <p className="pz-quiet text-[11px] text-slate-400 mt-0.5">
            {exceptionCards.length > 0
              ? t('monitor.cards.summaryExceptions', {
                  total: errorCounts.total.toLocaleString(),
                  distinct: errorCounts.distinct,
                })
              : warningCards.length > 0
              ? t('monitor.cards.summaryNothingThrew') +
                (errorCounts.total > 0
                  ? t('monitor.cards.summaryAlsoErrorLines', {
                      total: errorCounts.total.toLocaleString(),
                      distinct: errorCounts.distinct,
                    })
                  : '')
              : errorCounts.total > 0
              ? t('monitor.cards.summaryErrorLinesOnly', {
                  total: errorCounts.total.toLocaleString(),
                  distinct: errorCounts.distinct,
                })
              : t('monitor.cards.summaryIdle')}
          </p>
          {history && history.view.earlier_sessions > 0 && errorCards.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
              <span className={newCount > 0 ? 'text-emerald-300' : 'text-slate-500'}>
                {t('monitor.cards.newSummary', { count: newCount, sessions: history.view.earlier_sessions })}
              </span>
              <label className="flex items-center gap-1 text-slate-400 cursor-pointer">
                <input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} className="accent-emerald-500" />
                {t('monitor.cards.onlyNew')}
              </label>
            </div>
          )}
        </div>

        {errorCards.length > 0 ? (
          <button
            onClick={onClearErrorCards}
            className="text-[10px] text-slate-400 hover:text-slate-200 font-mono bg-slate-900 hover:bg-slate-800 border border-slate-800 px-2 py-1 rounded transition cursor-pointer flex items-center gap-1"
            title={t('monitor.cards.discardTitle')}
          >
            <Trash2 className="w-3 h-3 text-slate-400" />
            <span>{t('monitor.cards.discard')}</span>
          </button>
        ) : (
          <span className="text-[10px] text-emerald-400 flex items-center gap-1 font-mono">
            <CheckCircle className="w-3.5 h-3.5" /> {t('monitor.cards.nothingThrew')}
          </span>
        )}
      </div>

      {above}
      {cardsFrom && (
        <div className="pz-quiet pz-card-flat px-3 py-1.5 bg-slate-950/60 border border-slate-800 text-[11px] text-slate-400 shrink-0">
          {t('monitor.cards.fromOtherLog', { log: cardsFrom })}
        </div>
      )}
      {viewingOther && errorCards.length > 0 && (
        <div className="pz-quiet pz-card-flat px-3 py-1.5 bg-slate-950/60 border border-slate-800 text-[11px] text-slate-400 shrink-0">
          {t('monitor.cards.fromGameLog', { log: viewingOther })}
        </div>
      )}

      {focus && focusCard && (
        <div className="pz-card-flat flex items-start gap-2 px-3 py-2 bg-cyan-950/50 border border-cyan-700/60 text-[11px] text-cyan-100 leading-relaxed shrink-0">
          <span className="flex-1">
            {focus.count > 1 ? t('monitor.cards.noticeFoundMany', { count: focus.count }) : t('monitor.cards.noticeFound')}
          </span>
          <button type="button" onClick={onFocusClose} className="text-cyan-400 hover:text-cyan-200 cursor-pointer" title={t('monitor.cards.dismiss')}>
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {fixedBanner && (
        <div className="pz-card-flat flex items-start gap-2 px-3 py-2 bg-emerald-950/50 border border-emerald-700/60 text-[11px] text-emerald-200 leading-relaxed shrink-0">
          <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span className="flex-1 whitespace-pre-line">{fixedBanner}</span>
          <button
            type="button"
            onClick={() => setFixedBanner(null)}
            className="text-emerald-400 hover:text-emerald-200 cursor-pointer"
            title={t('monitor.cards.dismiss')}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* For what the log cannot name: halve the list until one mod is left. */}
      <BisectPanel
        paths={paths}
        mods={mods}
        onRefreshMods={onRefreshMods}
        cards={errorCards}
        onInspect={onInspect}
        onPatchMod={onPatchMod}
      />

      <div ref={listRef} className="flex-1 overflow-y-auto space-y-3 pr-1 min-h-0">
        {errorCards.length === 0 ? (
          <p className="pz-quiet flex items-center gap-1.5 text-[11px] text-slate-400" title={t('monitor.cards.emptyBody')}>
            <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
            {t('monitor.cards.emptyTitle')}
          </p>
        ) : (
          shownCards.map((card) => (
            <div
              key={card.id}
              ref={(el) => {
                cardRefs.current[card.id] = el;
              }}
              {...menuSubjectProps('card', cardText(card, 'title'), (): MenuItem[] => [
                { label: t('monitor.cards.copyLine'), icon: Copy, onSelect: () => handleCopyCardSnippet(card.id, card.raw_error) },
                { label: t('monitor.cards.inspect').replace(/^\P{L}+/u, ''), title: t('monitor.cards.inspectTitle'), icon: Search, tone: 'go', onSelect: () => handleInspectInConsole(card) },
                { label: t('monitor.cards.copyReport'), icon: Copy, onSelect: () => handleCopyReport(card) },
                { label: t('assistant.copy'), icon: MessageSquare, onSelect: () => handleCopyForAssistant(card) },
                ...(!card.own_mod ? [{ label: t('monitor.cards.saveReport'), icon: Download, onSelect: () => handleSaveReport(card) }] : []),
              ])}
              className={
                (litCardId === card.id ? 'ring-2 ring-cyan-400/60 shadow-lg shadow-cyan-900/50 animate-pulse ' : '') +
                (isWarning(card)
                  ? 'bg-slate-950 border border-amber-500/30 rounded-xl p-4 space-y-3 shadow-md hover:border-amber-500/60 transition'
                  : 'bg-slate-950 border border-red-500/40 rounded-xl p-4 space-y-3 shadow-md hover:border-red-500/70 transition')
              }
            >
              <div className="flex items-start gap-2.5">
                {isWarning(card) ? (
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-bold text-slate-100">
                      {cardText(card, 'title')}
                      {isWarning(card) && (
                        <span
                          className="ml-2 align-middle text-[11px] font-mono font-normal px-1.5 py-0.5 rounded border border-amber-700/60 bg-amber-950/40 text-amber-300"
                          title={t('monitor.cards.warningChipTitle')}
                        >
                          {t('monitor.cards.warningChip')}
                        </span>
                      )}
                    </h4>
                    {timesSeen(card) > 1 && (
                      <span
                        className="shrink-0 text-[11px] font-mono px-1.5 py-0.5 rounded border border-red-800/70 bg-red-950/50 text-red-300"
                        title={t('monitor.cards.timesSeenTitle', {
                          count: timesSeen(card),
                          share:
                            errorCounts.total > 0
                              ? t('monitor.cards.timesSeenShare', {
                                  pct: Math.min(100, Math.round((timesSeen(card) / errorCounts.total) * 100)),
                                })
                              : '',
                        })}
                      >
                        {timesSeen(card).toLocaleString()}×
                      </span>
                    )}
                  </div>
                  {(() => {
                    const h = historyOf(card);
                    if (!h || !history || history.view.earlier_sessions === 0) return null;
                    return h.new ? (
                      <span className="ml-1.5 text-[11px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono" title={t('monitor.cards.newTitle', { sessions: history.view.earlier_sessions })}>
                        {t('monitor.cards.newChip')}
                      </span>
                    ) : (
                      <span className="ml-1.5 text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 font-mono" title={t('monitor.cards.seenTitle', { count: h.sessions_seen, sessions: history.view.earlier_sessions, first: dayOf(h.first_seen), last: dayOf(h.last_seen) })}>
                        {t('monitor.cards.seenChip', { count: h.sessions_seen, first: dayOf(h.first_seen) })}
                      </span>
                    );
                  })()}
                  {(card.mod_name ?? modFromStack(card)) && (
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span
                        className="text-[11px] font-mono px-1.5 py-0.5 rounded border border-amber-700/60 text-amber-300"
                        title={
                          card.mod_name ? t('monitor.cards.modOnLine') : t('monitor.cards.modInStack')
                        }
                      >
                        {card.mod_name ?? modFromStack(card)}
                      </span>
                      {card.own_mod && (
                        <span className="text-[11px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border border-emerald-700/70 text-emerald-300" title={t('monitor.cards.ownChipTitle')}>
                          {t('monitor.cards.ownChip')}
                        </span>
                      )}
                      {card.own_mod && card.own_file && card.line_number != null && (
                        <button
                          type="button"
                          onClick={() => void handleOpenOwnFile(card)}
                          className="text-[11px] px-1.5 py-0.5 rounded border border-emerald-700/60 text-emerald-200 hover:bg-emerald-950/40 cursor-pointer flex items-center gap-1"
                          title={card.own_file}
                        >
                          <Code2 className="w-3 h-3" aria-hidden="true" />
                          {t('monitor.fixes.openOwnFile', { file: fileNamed(card), line: card.line_number })}
                        </button>
                      )}
                      {(card.called_from?.length ?? 0) > 0 && (
                        /* The stack the game printed before the error: who called into it. */
                        <span
                          className="text-[11px] font-mono px-1.5 py-0.5 rounded border border-slate-700 text-slate-300"
                          title={t('monitor.cards.calledFromTitle', { mod: card.mod_name ?? '', mods: card.called_from!.join(', ') })}
                        >
                          {t('monitor.cards.calledFrom', { mods: card.called_from!.join(', ') })}
                        </span>
                      )}
                      {isPackageCard(card.mod_name) ? (
                        /* The package's patched copy of a mod file. Taking it out is done from
                           here; the game then reads the mod's own file again. */
                        fileNamed(card) && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveCopy(card)}
                            disabled={fixing === card.id}
                            className="text-[11px] px-1.5 py-0.5 rounded border border-amber-700/60 text-amber-200 hover:bg-amber-950/40 cursor-pointer flex items-center gap-1 disabled:opacity-50"
                            title={t('monitor.fixes.removeCopyTitle', {
                              file: fileNamed(card),
                              package: packageDisplayOf(card.mod_name),
                            })}
                          >
                            <Wrench className="w-3 h-3" aria-hidden="true" />
                            {fixing === card.id
                              ? t('monitor.fixes.removing')
                              : t('monitor.fixes.removeCopy', { file: fileNamed(card) })}
                          </button>
                        )
                      ) : onPatchMod &&
                        /* A mod of the player's own is mended in its own file, not through a package. */
                        !card.own_mod &&
                        modIdNamed(card.mod_name ?? modFromStack(card)) &&
                        /* A warning the Studio has no fix for gets no button: pressing one
                           led to saving an unchanged copy, which fixes nothing. */
                        (!isWarning(card) || knownFix(card)) &&
                        /* A Java mod's card (a patch not applied, a mod that switched itself off,
                           its shaders): its jar is nothing the Merger can patch. */
                        !JAVA_MOD_CODES.has(card.code ?? '') && (
                        <button
                          type="button"
                          onClick={() => {
                            const modId = modIdNamed(card.mod_name ?? modFromStack(card))!;
                            const fix = knownFix(card);
                            // A known fix is done from here, whether or not the log named the
                            // file; only an exception with no known fix goes to the Merger.
                            if (fix) void handleFixPath(card, fix);
                            else onPatchMod(modId, fileNamed(card), null);
                          }}
                          disabled={fixing === card.id || (!!knownFix(card) && gameRunning)}
                          className="text-[11px] px-1.5 py-0.5 rounded border border-amber-700/60 text-amber-200 hover:bg-amber-950/40 cursor-pointer flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
                          title={
                            knownFix(card) && gameRunning
                              ? t('monitor.fixes.closeGameFirst')
                              : knownFix(card)
                              ? t('monitor.fixes.rewriteTitle', { module: knownFix(card)!.from })
                              : fileNamed(card)
                              ? t('monitor.fixes.patchFileTitle', { file: fileNamed(card) })
                              : t('monitor.fixes.patchAnyTitle')
                          }
                        >
                          <Wrench className="w-3 h-3" aria-hidden="true" />
                          {fixing === card.id
                            ? t('monitor.fixes.fixing')
                            : knownFix(card)
                            ? requireOnlyNoise(card)
                              ? t('monitor.fixes.fixPathQuiet')
                              : fileNamed(card)
                              ? t('monitor.fixes.fixPathIn', { file: fileNamed(card) })
                              : t('monitor.fixes.fixPath')
                            : fileNamed(card)
                            ? t('monitor.fixes.patchFile', { file: fileNamed(card) })
                            : t('monitor.fixes.patchAFile')}
                        </button>
                      )}
                      {(() => {
                        /* Why the copy failed, when the package can tell: the mod changed the file after the copy. */
                        const state = packageStateOf(card);
                        const text = state?.stale
                          ? t('monitor.fixes.packageCopyStale', { mod: state.mod_name ?? '', modDate: state.mod_date ?? '', copyDate: state.copy_date })
                          : state?.orphan
                          ? t('monitor.fixes.packageCopyOrphan', { copyDate: state.copy_date })
                          : null;
                        return text ? (
                          <div className="basis-full text-xs text-amber-200 bg-amber-950/30 border border-amber-800/40 rounded px-2 py-1 leading-relaxed">
                            {text}
                          </div>
                        ) : null;
                      })()}
                      {fixNotes[card.id] && (
                        <div className="basis-full text-xs text-amber-200 bg-amber-950/40 border border-amber-800/50 rounded px-2 py-1 leading-relaxed">
                          {fixNotes[card.id]}
                        </div>
                      )}
                      {/* Not for the player's own mod, nor for a require that came to nothing: there is nothing to switch off for. */}
                      {/* A server's mod goes off in its own list, in Servers: not in the profile. */}
                      {card.log && !card.own_mod && !requireOptional(card) && !isPackageCard(card.mod_name) && (
                        <span className="pz-body text-[11px] text-slate-300">{t('monitor.fixes.serverListElsewhere', { server: card.log_name ?? cardsFrom ?? '-' })}</span>
                      )}
                      {onSwitchOffMod && !isWarning(card) && !saysNothingToDo(card) && !card.log && !card.own_mod && !requireOptional(card) && !isPackageCard(card.mod_name) && card.code !== 'ui_draw_reload' && card.code !== 'option_text' && (
                        <button
                          type="button"
                          onClick={() => onSwitchOffMod((card.mod_name ?? modFromStack(card))!)}
                          className="text-[11px] px-1.5 py-0.5 rounded border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"
                          title={t('monitor.fixes.switchOffTitle', { mod: card.mod_name ?? modFromStack(card) })}
                        >
                          {t('monitor.fixes.switchOff')}
                        </button>
                      )}
                    </div>
                  )}
                  <p className="pz-body text-[13px] text-slate-300 mt-1 leading-relaxed">
                    {cardText(card, 'explanation')}
                  </p>
                  <WasItRight paths={paths} target={{ kind: 'card', code: card.code ?? '', mod_id: modIdNamed(card.mod_name ?? modFromStack(card)) ?? card.mod_name ?? '', key: errorShape(card.raw_error), title: card.title }} className="mt-1" />
                </div>
              </div>

              <MoreDetails label={t('monitor.cards.logSnippet')} className="select-text">{card.raw_error}</MoreDetails>

              {/* Where the module it asked for actually is. */}
              {(() => {
                const wanted = moduleWanted(card);
                const answer = wanted ? requireAnswers[wanted] : undefined;
                if (!answer) return null;
                const picked = pickedFor(card);
                return (
                  <div className="pz-body pz-card-flat px-2.5 py-2 bg-slate-900/80 border border-slate-800 text-[13px] text-slate-200 leading-relaxed space-y-1">
                    <div>{requireText(card, answer)}</div>
                    {picked && picked.tied && !picked.best.same_path && (
                      <div className="font-mono text-[11px] text-emerald-300">
                        {answer.wanted} &rarr; {picked.best.module_path}
                      </div>
                    )}
                  </div>
                );
              })()}

              {card.polyfill_rule_id_suggestion ? (
                <div className="space-y-1.5">
                  <button data-tone="neutral"
                    onClick={() => void handleShimCard(card)}
                    className="pz-btn w-full flex items-center justify-center gap-2 py-2 px-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer"
                    title={t('monitor.fixes.openMergerTitle')}
                  >
                    <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('monitor.fixes.openMerger')}</span>
                  </button>
                  {shimNotes[card.id] && (
                    <div className="pz-card-flat text-[12.5px] text-sky-200 bg-sky-950/40 border border-sky-800/50 px-2.5 py-1.5 leading-relaxed">
                      {shimNotes[card.id]}
                    </div>
                  )}
                </div>
              ) : card.mod_name || card.recommended_action ? (
                /* What the card itself says to do. "The shim covers this" only when it says nothing:
                   it used to be the default, and the game's own door code (no Lua on its path) got it. */
                <div className={`pz-body pz-card-flat px-2.5 py-1.5 bg-slate-900 border text-[12.5px] text-slate-300 ${focus?.cardId === card.id ? 'border-cyan-500/70' : 'border-slate-800'}`}>
                  {/* "Switch it off to see" and "its author" are not said of a mod the player is making. */}
                  {card.own_mod && (card.code ?? '').startsWith('mod_named')
                    ? card.source_file && card.line_number != null
                      ? t('monitor.cards.ownActionAt', { file: fileNamed(card), line: card.line_number })
                      : t('monitor.cards.ownAction')
                    : cardText(card, 'action')}
                </div>
              ) : (
                <div className="pz-list-row flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-950/40 border border-emerald-800/40 text-[12.5px] text-emerald-300">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>{t('monitor.fixes.shimCovers')}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {/* A report is for handing to someone else; a mod of one's own has nobody to hand it to. Copy stays. */}
                {!card.own_mod && (
                  <button data-tone="neutral"
                    onClick={() => handleSaveReport(card)}
                    className="pz-btn flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white text-[11px] font-medium transition cursor-pointer"
                    title={t('monitor.cards.saveReportTitle')}
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t('monitor.cards.saveReport')}</span>
                  </button>
                )}
                <button data-tone="neutral"
                  onClick={() => handleCopyReport(card)}
                  className="pz-btn flex items-center justify-center gap-1.5 py-1.5 px-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white text-[11px] font-medium transition cursor-pointer"
                  title={t('monitor.cards.copyReportTitle')}
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('monitor.cards.copyReport')}</span>
                </button>
                <button data-tone="neutral"
                  onClick={() => handleCopyForAssistant(card)}
                  className="pz-btn flex items-center justify-center gap-1.5 py-1.5 px-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white text-[11px] font-medium transition cursor-pointer"
                  title={t('assistant.copyTitle')}
                >
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t('assistant.copy')}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button data-tone="go"
                  onClick={() => handleInspectInConsole(card)}
                  className="pz-btn flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white text-[11px] font-medium transition cursor-pointer"
                  title={t('monitor.cards.inspectTitle')}
                >
                  <Search className="w-3 h-3 text-cyan-400" />
                  <span>{t('monitor.cards.inspect')}</span>
                </button>
                <button data-tone="good"
                  onClick={() => handleCopyCardSnippet(card.id, card.raw_error)}
                  className="pz-btn flex items-center justify-center gap-1.5 py-1.5 px-3 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-400 hover:text-slate-200 text-[11px] font-medium transition cursor-pointer"
                  title={t('monitor.cards.copyLineTitle')}
                >
                  {copiedCardId === card.id ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-400">{t('monitor.cards.copied')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-slate-400" />
                      <span>{t('monitor.cards.copyLine')}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
