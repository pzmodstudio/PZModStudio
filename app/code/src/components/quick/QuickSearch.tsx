import { describeTopic } from '../doctor/knowledge';
import { learnOpen, learnSearch, readLearn } from '../../wiki/wikiLearn';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';
import { Archive, BookOpen, Globe, History, Layers, Library, ListChecks, Network, Puzzle, Search, Server, SlidersHorizontal, Sparkles, SquareMousePointer, Zap } from 'lucide-react';
import type { ActiveTab, ModInfo, StudioPathsUI } from '../../types';
import type { HealthTab } from '../health/HealthModule';
import { TauriService } from '../../services/tauri';
import { getPins, requestPinFocus } from '../../services/pins';
import { installCtrlF, onQuickSearchOpen } from '../../services/quickSearch';
import { useUiMode } from '../../hooks/useUiMode';
import { QsGroup, QsHit, QsKind, RECENT_KEY, buildIndex, emptyGroups, flatHits, nextGroupStart, parseRecent, pushRecent, searchQuick } from '../../utils/quickSearch';
import { Loaded, QsTarget, STARTERS, fixedEntries, helpEntries, modEntries, placeEntries } from './quickEntries';
import { helpTopics, openHelpPage } from '../common/HelpPanel';
import { helpPlace } from '../common/helpPlaces';
import { goTo } from '../common/goTo';
import { SHOW_WELCOME_EVENT } from '../onboarding/tour';
import './quickSearch.css';
import { SymptomCard } from './SymptomCard';
import { SYMPTOM_TAB, symptomOf } from '../../utils/symptoms';
import { useDeveloper } from '../../hooks/useDeveloper';

const ICONS: Record<QsKind | 'recent' | 'suggested', React.ElementType> = {
  recent: History,
  suggested: Sparkles,
  action: Zap,
  module: SquareMousePointer,
  setting: SlidersHorizontal,
  mod: Puzzle,
  profile: Layers,
  save: Archive,
  server: Server,
  join: Network,
  list: ListChecks,
  collection: Library,
  help: BookOpen,
};
const ROW_ICON: Partial<Record<string, React.ElementType>> = { workshop: Globe };

const EMPTY: Loaded = { saves: [], servers: [], joined: [], lists: [], collections: [] };
const readRecent = () => parseRecent(typeof localStorage === 'undefined' ? null : localStorage.getItem(RECENT_KEY));

interface Props {
  paths: StudioPathsUI;
  mods: ModInfo[];
  profiles: { id: string; name: string; is_active?: boolean }[];
  hasActiveProfile: boolean;
  go: (tab: ActiveTab, healthTab?: HealthTab | null, spot?: string) => void;
  openMod: (modId: string) => void;
  openServers: (view: 'MINE' | 'HOST') => void;
  recheck: () => void;
}

/** Ctrl+F: one box over the app that finds a mod, a save, a setting, a screen or a help page. */
export const QuickSearch: React.FC<Props> = ({ paths, mods, profiles, hasActiveProfile, go, openMod, openServers, recheck }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [wanted, setWanted] = useState(false);
  const [bump, setBump] = useState(0);
  const [query, setQuery] = useState('');
  const [sel, setSel] = useState(0);
  const [moved, setMoved] = useState(false);
  const [recent, setRecent] = useState<string[]>(readRecent);
  const [loaded, setLoaded] = useState<Loaded>(EMPTY);
  const developer = useDeveloper();
  const [uiMode, setUiMode] = useUiMode();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const backTo = useRef<HTMLElement | null>(null);
  const lang = i18next.language;

  useEffect(() => installCtrlF(), []);
  useEffect(
    () =>
      onQuickSearchOpen((asked) => {
        if (!document.querySelector('.pz-qs')) backTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        // At once, so keys typed right after Ctrl+F land in the box.
        flushSync(() => {
          setWanted(true);
          setOpen(true);
          if (asked) setQuery(asked);
          setBump((n) => n + 1);
        });
        inputRef.current?.focus();
      }),
    [],
  );
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [open, bump]);

  // What lives on disk is read each time the box opens; the rest comes from the app.
  useEffect(() => {
    if (!open || !paths?.is_valid || !hasActiveProfile) return;
    let off = false;
    void (async () => {
      const dir = paths.user_zomboid_dir;
      const [saves, servers, joined, lists] = await Promise.all([
        TauriService.saveNames(paths).catch(() => [] as string[]),
        TauriService.listServerConfigs(dir).catch(() => [] as { name: string }[]),
        TauriService.savedServers(paths).catch(() => []),
        TauriService.modLists(dir).catch(() => []),
      ]);
      if (off) return;
      setLoaded({
        saves: saves.filter((s) => !s.startsWith('bin:')),
        servers: (servers as { name: string }[]).map((s) => s.name).filter(Boolean),
        joined: joined.map((s) => ({ name: s.name, address: s.address })),
        lists: lists.map((l) => ({ id: l.id, name: l.name, count: l.items.length })),
        collections: getPins()
          .pins.filter((p) => p.kind === 'collection' || p.kind === 'workshop')
          .map((p) => ({ kind: p.kind as 'collection' | 'workshop', id: p.id, name: p.name })),
      });
    })();
    return () => {
      off = true;
    };
  }, [open, paths, hasActiveProfile]);

  // Built once the box was wanted, again only when its part changes.
  const simple = uiMode === 'simple';
  const fixedIdx = useMemo(() => (wanted ? buildIndex(fixedEntries(t, { simple, developer, hasProfile: hasActiveProfile })) : []), [wanted, t, lang, simple, developer, hasActiveProfile]); // eslint-disable-line react-hooks/exhaustive-deps
  const modIdx = useMemo(() => (wanted && hasActiveProfile ? buildIndex(modEntries(mods)) : []), [wanted, mods, hasActiveProfile]);
  const placeIdx = useMemo(() => (wanted ? buildIndex(placeEntries(t, profiles, loaded)) : []), [wanted, t, lang, profiles, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const helpIdx = useMemo(() => (wanted ? buildIndex(helpEntries(helpTopics(lang))) : []), [wanted, lang]);
  const index = useMemo(() => [...fixedIdx, ...modIdx, ...placeIdx, ...helpIdx], [fixedIdx, modIdx, placeIdx, helpIdx]);

  // Not deferred: Enter right after typing must pick from what was typed (a search takes a few ms).
  const q = query;
  const learn = useMemo(() => open ? readLearn() : undefined, [open]);
  const groups: QsGroup<QsTarget>[] = useMemo(
    () => (q.trim() ? searchQuick(index, q, { lang, learn, perGroup: 5, limits: { mod: 8, setting: 6 }, recent }) : emptyGroups(index, recent, STARTERS)),
    [index, q, recent, lang, learn],
  );
  const flat = useMemo(() => flatHits(groups), [groups]);
  const symptom = useMemo(() => (hasActiveProfile ? symptomOf(q) : null), [q, hasActiveProfile]);
  useEffect(() => {
    if (!open || !q.trim() || groups.length || symptom) return;
    const timer = window.setTimeout(() => learnSearch(q, 0), 1500);
    return () => window.clearTimeout(timer);
  }, [open, q, groups.length, symptom]);
  const openSymptom = () => {
    if (!symptom) return;
    setOpen(false);
    setQuery('');
    requestAnimationFrame(() => go('HEALTH', SYMPTOM_TAB[symptom]));
  };
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-qs-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const close = () => {
    setOpen(false);
    setQuery('');
    const back = backTo.current;
    if (back?.isConnected) back.focus({ preventScroll: true });
  };

  const perform = (target: QsTarget) => {
    switch (target.t) {
      case 'tab':
        go(target.tab, target.healthTab, target.spot);
        return;
      case 'setting': {
        const place = helpPlace(target.spot);
        void goTo({ screen: place.screen ?? 'SETTINGS', sub: place.sub, target: target.spot });
        return;
      }
      case 'mod':
        return openMod(target.id);
      case 'pin':
        requestPinFocus(target.kind, target.id);
        if (target.kind === 'server' || target.kind === 'join') openServers(target.kind === 'server' ? 'HOST' : 'MINE');
        return go(({ profile: 'PROFILES', save: 'SAVES', server: 'SERVERS', join: 'SERVERS', collection: 'BROWSE', workshop: 'BROWSE' } as const)[target.kind]);
      case 'list':
        return void goTo({ screen: 'BROWSE', sub: `list:${target.id}` });
      case 'help':
        return openHelpPage(target.page);
      case 'run':
        if (target.id === 'play') {
          const play = document.querySelector<HTMLButtonElement>('.pz-play');
          if (play) play.click();
          else void goTo({ target: 'shell.play' });
        } else if (target.id === 'dev') {
          // Dev lives under Complete: open it there first, then light the switch (or the bar's "⋯").
          if (uiMode === 'simple') setUiMode('advanced');
          void goTo({ target: 'shell.dev' });
        } else if (target.id === 'recheck') {
          recheck();
          go('HEALTH');
        } else window.dispatchEvent(new Event(SHOW_WELCOME_EVENT));
    }
  };

  const pick = (hit: QsHit<QsTarget> | undefined) => {
    if (!hit) return;
    if (hit.item.target.t === 'setting' && hit.item.target.spot.startsWith('settings.')) learnOpen('setting:' + hit.item.target.spot);
    if (hit.item.target.t === 'help') learnOpen(hit.item.target.page);
    const next = pushRecent(recent, hit.item.key);
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // only a convenience
    }
    setOpen(false);
    setQuery('');
    requestAnimationFrame(() => perform(hit.item.target));
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Tab'].includes(e.key)) setMoved(true);
    const n = flat.length;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'ArrowDown' && n) {
      e.preventDefault();
      setSel((s) => (s + 1) % n);
    } else if (e.key === 'ArrowUp' && n) {
      e.preventDefault();
      setSel((s) => (s - 1 + n) % n);
    } else if (e.key === 'PageDown' || e.key === 'PageUp') {
      e.preventDefault();
      setSel((s) => Math.max(0, Math.min(n - 1, s + (e.key === 'PageDown' ? 6 : -6))));
    } else if (e.key === 'Tab') {
      e.preventDefault();
      setSel((s) => nextGroupStart(groups, s, e.shiftKey));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (symptom && (!moved || !flat.length)) openSymptom();
      else pick(flat[sel]);
    }
  };

  if (!open) return null;
  let i = -1;
  const active = flat[sel];
  return (
    <div className="pz-qs-backdrop" onMouseDown={close}>
      <div
        className="pz-qs"
        role="dialog"
        aria-modal="true"
        aria-label={t('quickSearch.title')}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={onKey}
      >
        <div className="pz-qs-field">
          <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSel(0);
              setMoved(false);
            }}
            placeholder={t('quickSearch.placeholder')}
            role="combobox"
            aria-expanded="true"
            aria-controls="pz-qs-list"
            aria-activedescendant={active ? `pz-qs-${sel}` : undefined}
            aria-autocomplete="list"
            spellCheck={false}
            autoComplete="off"
          />
          <kbd>Esc</kbd>
        </div>
        <div ref={listRef} id="pz-qs-list" role="listbox" className="pz-qs-list">
          {symptom && <SymptomCard id={symptom} paths={paths} onOpen={openSymptom} />}
          {flat.length === 0 && !symptom && <p className="pz-qs-empty">{q.trim() ? t('quickSearch.nothing', { q: q.trim() }) : t('quickSearch.typeToSearch')}</p>}
          {groups.map((g) => {
            const GroupIcon = ICONS[g.kind];
            return (
              <div key={g.kind} role="group" aria-label={t(`quickSearch.kind.${g.kind}`)}>
                <div className="pz-qs-group">
                  <GroupIcon className="w-3 h-3" aria-hidden="true" />
                  {t(`quickSearch.kind.${g.kind}`)}
                </div>
                {g.hits.map((h) => {
                  const at = ++i;
                  const lit = at === sel && (!symptom || moved);
                  const it = h.item;
                  const target = it.target;
                  const Icon = (target.t === 'pin' && ROW_ICON[target.kind]) || ICONS[it.kind];
                  return (
                    <div
                      key={it.key}
                      id={`pz-qs-${at}`}
                      data-qs-i={at}
                      role="option"
                      aria-selected={lit}
                      title={target.t === 'help' && !it.sub ? describeTopic(target.page, lang)?.meaning : undefined}
                      className={`pz-qs-row${lit ? ' is-sel' : ''}`}
                      onMouseMove={() => {
                        if (!moved) setMoved(true);
                        if (at !== sel) setSel(at);
                      }}
                      onClick={() => pick(h)}
                    >
                      <Icon className="pz-qs-icon" aria-hidden="true" />
                      <span className="pz-qs-text">
                        <span className="pz-qs-label">{it.label}</span>
                        {it.sub && <span className="pz-qs-sub">{it.sub}</span>}
                      </span>
                      {it.on !== undefined && <span className={`pz-qs-badge${it.on ? ' is-on' : ''}`}>{t(it.on ? 'quickSearch.on' : 'quickSearch.off')}</span>}
                      {lit && <kbd aria-hidden="true">↵</kbd>}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        <div className="pz-qs-foot" aria-hidden="true">
          <span><kbd>↑</kbd><kbd>↓</kbd> {t('quickSearch.keys.move')}</span>
          <span><kbd>↵</kbd> {t('quickSearch.keys.open')}</span>
          <span><kbd>Tab</kbd> {t('quickSearch.keys.group')}</span>
          <span><kbd>Esc</kbd> {t('quickSearch.keys.close')}</span>
        </div>
      </div>
    </div>
  );
};
