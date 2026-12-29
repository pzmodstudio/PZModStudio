import type { TFunction } from 'i18next';
import type { ActiveTab, ModInfo } from '../../types';
import type { HealthTab } from '../health/HealthModule';
import type { FocusKind } from '../../services/pins';
import type { QsEntry } from '../../utils/quickSearch';
import { helpPlace } from '../common/helpPlaces';

/** What a result opens. Only `run` acts, and only for what is safe to do at once. */
export type QsTarget =
  | { t: 'tab'; tab: ActiveTab; healthTab?: HealthTab; spot?: string }
  | { t: 'setting'; spot: string }
  | { t: 'mod'; id: string }
  | { t: 'pin'; kind: FocusKind; id: string }
  | { t: 'list'; id: string }
  | { t: 'help'; page: string }
  | { t: 'run'; id: 'play' | 'recheck' | 'tour' | 'dev' };

export type QEntry = QsEntry<QsTarget>;

const kw = (t: TFunction, k: string): string[] => {
  const s = t(`quickSearch.kw.${k}`, { defaultValue: '' });
  return s ? s.split(',').map((x) => x.trim()) : [];
};

const MODULES: [ActiveTab, string, boolean][] = [
  ['HOME', 'simple.nav.home', false],
  ['PROFILES', 'nav.profiles', false],
  ['SAVES', 'nav.saves', true],
  ['MONITOR', 'nav.monitor', true],
  ['MOD_LIST', 'nav.modList', true],
  ['WHATS_NEW', 'nav.whatsNew', true],
  ['HEALTH', 'nav.health', true],
  ['BROWSE', 'nav.browse', true],
  ['DOWNLOADS', 'nav.downloads', true],
  ['MAPS', 'nav.maps', true],
  ['MERGER', 'nav.merger', true],
  ['DEVELOPER', 'nav.developer', true],
  ['SERVERS', 'nav.servers', true],
  ['SETTINGS', 'nav.settings', false],
];

/** Diagnostics' tabs; true: only in the Complete view. */
const HEALTH_TABS: [HealthTab, boolean][] = [
  ['problems', false],
  ['conflicts', true],
  ['security', true],
  ['audit', true],
  ['modtime', true],
  ['performance', false],
  ['memory', true],
  ['boot', true],
  ['frames', true],
  ['disk', true],
];

/** Settings: the `data-help` marker lit up, its label, its keywords; true: only in the Complete view. */
const SETTINGS: [string, string, string, boolean][] = [
  ['settings.mode', 'simple.mode.label', 'mode', false],
  ['settings.tab.paths', 'settings.tabPaths', 'paths', false],
  ['settings.tab.alerts', 'settings.tabAlerts', '', false],
  ['settings.tab.app', 'settings.tabApp', '', false],
  ['settings.tab.look', 'settings.tabLook', 'look', false],
  ['settings.tab.advanced', 'settings.tabAdvanced', '', true],
  ['settings.tab.shim', 'settings.tabShim', '', true],
  ['settings.paths.game', 'settings.gameDir', '', false],
  ['settings.paths.workshop', 'settings.workshopDir', '', false],
  ['settings.paths.user', 'settings.userDir', '', false],
  ['settings.paths.modlist', 'settings.modListFile', '', false],
  ['settings.paths.autodetect', 'settings.autoDetect', '', false],
  ['settings.alerts.notifications', 'settings.notifications', 'alerts', false],
  ['settings.app.start', 'settings.startup', 'start', false],
  ['settings.app.menuStyle', 'settings.menuStyle.title', 'menu', false],
  ['settings.app.language', 'settings.language.title', 'language', false],
  ['settings.app.remember', 'settings.rememberMode', '', false],
  ['settings.app.modsScreen', 'settings.modsScreen', '', false],
  ['settings.app.updates', 'settings.updateCheck', 'updates', false],
  ['settings.app.kept', 'settings.keptVersions.title', 'kept', false],
  ['settings.app.translate', 'settings.translate.title', '', false],
  ['settings.app.shortcuts', 'shortcuts.title', '', false],
  ['settings.look.theme', 'appearance.theme', 'theme', false],
  ['settings.look.textSize', 'appearance.textSize', 'textSize', false],
  ['settings.look.easyReading', 'appearance.easyTitle', 'easy', false],
  ['settings.look.text', 'appearance.text', 'text', false],
  ['settings.look.background', 'appearance.background', '', false],
  ['settings.look.media', 'media.title', '', false],
  ['settings.look.panels', 'appearance.panels', '', false],
  ['settings.look.effects', 'appearance.effects', 'effects', false],
];

interface Ctx {
  simple: boolean;
  developer: boolean;
  hasProfile: boolean;
}

/** Screens, settings, actions: the part that changes only with the language and the view. */
export const fixedEntries = (t: TFunction, { simple, developer, hasProfile }: Ctx): QEntry[] => {
  const out: QEntry[] = [];
  const screen = t('nav.pins.kind.module');
  for (const [tab, key, needsProfile] of MODULES) {
    if (tab === 'DEVELOPER' && !developer) continue;
    if (needsProfile && !hasProfile) continue;
    out.push({ key: `module:${tab}`, kind: 'module', label: t(key), sub: screen, terms: [tab.replace('_', ' ')], target: { t: 'tab', tab } });
  }
  if (hasProfile)
    for (const [tab, complete] of HEALTH_TABS) {
      if (complete && simple) continue;
      out.push({ key: `module:HEALTH.${tab}`, kind: 'module', label: t(`health.tabs.${tab}`), sub: t('nav.health'), target: { t: 'tab', tab: 'HEALTH', healthTab: tab } });
    }
  if (hasProfile) out.push({ key: 'module:MONITOR.live', kind: 'module', label: t('health.tabs.live'), sub: t('nav.monitor'), target: { t: 'setting', spot: 'health.tab.live' } });
  const settings = t('nav.settings');
  for (const [spot, key, k, complete] of SETTINGS) {
    if (complete && simple) continue;
    const tab = helpPlace(spot).subLabel;
    out.push({ key: `setting:${spot}`, kind: 'setting', label: t(key), sub: tab && !spot.startsWith('settings.tab.') ? `${settings} › ${t(tab)}` : settings, terms: kw(t, k), target: { t: 'setting', spot } });
  }
  // Dev, the sub-switch of Complete in the column (or the bar's "⋯" menu): found in both views, it opens Complete when needed.
  out.push({ key: 'action:dev', kind: 'setting', label: t('nav.dev.group'), sub: t('nav.dev.where'), terms: [t('nav.dev.label'), ...kw(t, 'developer'), 'developer', 'dev'], target: { t: 'run', id: 'dev' } });
  out.push({ key: 'action:play', kind: 'action', label: t('header.play'), sub: t('quickSearch.hint.play'), terms: kw(t, 'play'), target: { t: 'run', id: 'play' } });
  if (hasProfile) {
    out.push({ key: 'action:recheck', kind: 'action', label: t('health.checkAgain'), sub: t('quickSearch.hint.recheck'), terms: kw(t, 'recheck'), target: { t: 'run', id: 'recheck' } });
    out.push({ key: 'action:autosort', kind: 'action', label: simple ? t('simple.modList.autoSort') : t('modList.autoSort'), sub: t('quickSearch.hint.opensScreen', { place: t('nav.modList') }), terms: kw(t, 'autosort'), target: { t: 'tab', tab: 'MOD_LIST', spot: 'modlist.autosort' } });
    out.push({ key: 'action:doctor', kind: 'action', label: t('quickSearch.doctor'), sub: t('nav.health'), terms: kw(t, 'doctor'), target: { t: 'tab', tab: 'HEALTH', healthTab: 'home' } });
  }
  out.push({ key: 'action:tour', kind: 'action', label: t('welcome.again'), terms: kw(t, 'tour'), target: { t: 'run', id: 'tour' } });
  return out;
};

export const STARTERS = ['action:play', 'action:recheck', 'action:doctor', 'module:MOD_LIST', 'module:SETTINGS'];

/** Every installed mod, on or off in the active profile. */
export const modEntries = (mods: ModInfo[]): QEntry[] =>
  mods
    .filter((m) => !m.not_installed)
    .map((m) => ({
      key: `mod:${m.mod_id}`,
      kind: 'mod' as const,
      label: m.name || m.mod_id,
      sub: [m.mod_id, m.author].filter(Boolean).join(' · '),
      terms: [m.mod_id, m.workshop_id ?? '', m.author ?? ''].filter(Boolean),
      on: m.enabled,
      target: { t: 'mod' as const, id: m.mod_id },
    }));

export interface Loaded {
  saves: string[];
  servers: string[];
  joined: { name: string; address: string }[];
  lists: { id: string; name: string; count: number }[];
  collections: { kind: 'collection' | 'workshop'; id: string; name: string }[];
}

export const placeEntries = (t: TFunction, profiles: { id: string; name: string; is_active?: boolean }[], d: Loaded): QEntry[] => [
  ...profiles.map((p) => ({ key: `profile:${p.id}`, kind: 'profile' as const, label: p.name, sub: p.is_active ? t('quickSearch.active') : undefined, target: { t: 'pin' as const, kind: 'profile' as const, id: p.id } })),
  ...d.saves.map((id) => {
    const [mode, ...world] = id.split('/');
    return { key: `save:${id}`, kind: 'save' as const, label: world.join('/') || id, sub: mode, terms: [mode], target: { t: 'pin' as const, kind: 'save' as const, id } };
  }),
  ...d.servers.map((name) => ({ key: `server:${name}`, kind: 'server' as const, label: name, sub: t('nav.pins.kind.server'), target: { t: 'pin' as const, kind: 'server' as const, id: name } })),
  ...d.joined.map((s) => ({ key: `join:${s.address}`, kind: 'join' as const, label: s.name || s.address, sub: s.address, terms: [s.address], target: { t: 'pin' as const, kind: 'join' as const, id: s.address } })),
  ...d.lists.map((l) => ({ key: `list:${l.id}`, kind: 'list' as const, label: l.name, sub: t('quickSearch.items', { count: l.count }), target: { t: 'list' as const, id: l.id } })),
  ...d.collections.map((c) => ({ key: `collection:${c.id}`, kind: 'collection' as const, label: c.name, sub: t(`nav.pins.kind.${c.kind}`), terms: [c.id], target: { t: 'pin' as const, kind: c.kind, id: c.id } })),
];

export const helpEntries = (topics: { page: string; title: string; headings: string[]; aliases?: string[] }[]): QEntry[] =>
  topics.flatMap(({ page, title, headings, aliases }) => [
    { key: `help:${page}`, kind: 'help' as const, label: title, terms: [page, ...(aliases ?? [])], target: { t: 'help' as const, page } },
    ...headings.map((h) => ({ key: `help:${page}#${h}`, kind: 'help' as const, label: h, sub: title, target: { t: 'help' as const, page } })),
  ]);

export const settingSpots = (t: TFunction, simple: boolean): { id: string; label: string; where: string; terms: string[] }[] =>
  SETTINGS.filter(([, , , complete]) => !(complete && simple)).map(([id, key, k]) => {
    const tab = helpPlace(id).subLabel;
    return { id, label: t(key), where: tab ? `${t('nav.settings')} › ${t(tab)}` : t('nav.settings'), terms: kw(t, k) };
  });
