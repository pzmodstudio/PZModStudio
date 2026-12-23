import type { TFunction } from 'i18next';

export interface NewsItem {
  gid: string;
  title: string;
  url: string;
  date: number;
  author: string;
  excerpt: string;
  article?: string;
  media?: string[];
  patch_notes: boolean;
}

export interface BranchSeen {
  name: string;
  build_id: string | null;
  time_updated: number | null;
  version: string | null;
  active: boolean;
}

export interface InstalledSeen {
  version: string | null;
  build_id: string | null;
  branch: string | null;
  up_to_date: boolean | null;
}

export interface BuildEvent {
  at: number;
  kind: 'pre_release_new' | 'stable_new' | 'game_updated';
  version: string | null;
  branch: string;
  installed_version: string | null;
  installed_branch: string | null;
  will_update: boolean;
  text: string;
}

export interface GameNews {
  news: NewsItem[];
  news_fetched_at: number | null;
  news_error: string | null;
  stable: BranchSeen | null;
  pre_release: BranchSeen | null;
  builds_source: string;
  builds_checked_at: number | null;
  steamcmd_found: boolean;
  installed: InstalledSeen | null;
  events: BuildEvent[];
}

const WEEK = 7 * 86400;

/** "stable" for Steam's public branch, else the branch's own name. */
export const branchWord = (name: string | null | undefined, t: TFunction): string =>
  !name || name === 'public' || name === 'stable' ? t('hub.news.stable') : name;

const known = (v: string | null | undefined, t: TFunction) => v || t('hub.news.unknown');

/** One build change in a line, in the app's language. */
export const eventLine = (e: Pick<BuildEvent, 'kind' | 'version' | 'branch' | 'installed_version' | 'installed_branch' | 'will_update'>, t: TFunction): string => {
  const version = known(e.version, t);
  if (e.kind === 'pre_release_new')
    return t('hub.news.event.pre', { version, branch: e.branch || t('hub.news.preRelease'), installed: known(e.installed_version, t), installedBranch: branchWord(e.installed_branch, t) });
  if (e.kind === 'stable_new') return t(e.will_update ? 'hub.news.event.stableUpdate' : 'hub.news.event.stable', { version });
  return t('hub.news.event.updated', { version: known(e.installed_version ?? e.version, t) });
};

/** The changes worth a line on the card: the last week's, newest first, at most `max`. */
export const recentEvents = (events: BuildEvent[], now: number, max = 2): BuildEvent[] =>
  events.filter((e) => now - e.at <= WEEK).sort((a, b) => b.at - a.at).slice(0, max);

/** A branch's build in a few words: its version, else its build id, else unknown. */
export const branchText = (b: BranchSeen | null, t: TFunction): string => {
  if (!b) return t('hub.news.unknown');
  if (!b.active) return t('hub.news.noPre');
  if (b.version) return b.version;
  return b.build_id ? t('hub.news.build', { id: b.build_id }) : t('hub.news.unknown');
};

/** The installed game: version, branch, and whether Steam has a newer build for it. */
export const installedText = (i: InstalledSeen | null, t: TFunction): string => {
  if (!i) return t('hub.news.unknown');
  const state = i.up_to_date === true ? t('hub.news.upToDate') : i.up_to_date === false ? t('hub.news.behind') : '';
  return [`${known(i.version, t)} (${branchWord(i.branch, t)})`, state].filter(Boolean).join(' · ');
};

/** Offline (the last try failed) with what is shown and since when. */
export const freshness = (g: GameNews): { offline: boolean; at: number | null } => ({ offline: !!g.news_error, at: g.news_fetched_at });
