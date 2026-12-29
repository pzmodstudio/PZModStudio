import { describe, expect, it } from 'vitest';

// The project has no Node types: fs comes in by a name the compiler does not follow.
const nodeFs = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ nodeFs)) as { readFileSync: (u: URL, enc: string) => string };

/**
 * The screens' search fields, filters, sorts and pagers say what they are to the right-click menu
 * (menuSubject): checked in the source, as the markers are plain attributes.
 */
const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const count = (s: string, needle: string | RegExp) => (typeof needle === 'string' ? s.split(needle).length - 1 : (s.match(needle) ?? []).length);

describe('Browse Mods', () => {
  const browse = src('browse/BrowseModule.tsx');
  const common = src('browse/common.tsx');
  it('its three search fields are searches named for their tab, with the clear button\'s own clear', () => {
    expect(count(browse, 'searchSubject(')).toBe(3);
    expect(browse).toContain("searchSubject(i18next.t('browse.tabs.workshop'), text || lookup || query.text ? clearWorkshopSearch : undefined)");
  });
  it('its sorts are sorts and its filters filters, with their defaults', () => {
    expect(count(browse, 'data-menu-subject="sort"')).toBe(3);
    expect(count(browse, /data-menu-subject="filter"/g)).toBeGreaterThanOrEqual(5);
    expect(count(browse, 'data-menu-default=')).toBeGreaterThanOrEqual(8);
  });
  it('each filter row resets all its filters', () => {
    expect(count(browse, /<StickyFilters\b[^>]*?\bfiltered=/g)).toBe(3);
    expect(common).toContain('filterRowProps(filtered, onReset)');
  });
  it('the pager and the category chips', () => {
    expect(common).toContain('pagerSubject(page, pageCount, go)');
    expect(common).toContain('data-menu-subject="filter"');
    expect(common).toContain("data-menu-default={c.name ? undefined : ''}");
  });
  it('the lists to choose from, and the gallery picture', () => {
    expect(src('browse/ListsTab.tsx')).toContain('data-menu-subject="choice"');
    expect(src('browse/ModDetail.tsx')).toContain("menuSubjectProps('image'");
  });
});

describe('Mod List', () => {
  const list = src('load_order/LoadOrderModule.tsx');
  it('its search, sort, group-by and filter lists, state tabs and filter rows', () => {
    expect(list).toContain("searchSubject(t('nav.modList')");
    expect(list).toContain('data-menu-subject="sort" data-menu-default="order"');
    expect(count(list, /data-menu-subject="filter"/g)).toBeGreaterThanOrEqual(4);
    expect(count(list, 'filterRowProps(anyFilter, clearFilters)')).toBe(2);
    expect(src('load_order/ModListFold.tsx')).toContain("menuSubjectProps('filter'");
  });
});

describe('Profiles', () => {
  const profiles = src('instances/InstanceModule.tsx');
  it("a profile card offers the card's own buttons; the mod picker's search is a search", () => {
    for (const k of ['profiles.activate', 'profiles.menuShare', 'profiles.renameTitle', 'profiles.deleteTitle']) expect(profiles).toContain(`t('${k}')`);
    expect(profiles).toContain("searchSubject(t('profiles.searchMods')");
  });
});

describe('Monitor', () => {
  const monitor = src('sandbox/SandboxModule.tsx');
  it('the console: its search, its severity chips, each line', () => {
    expect(monitor).toContain("searchSubject(t('monitor.console.title')");
    expect(monitor).toContain('role="group" data-menu-subject="filter"');
    expect(count(monitor, /aria-pressed=\{severityFilter === '/g)).toBe(5);
    expect(monitor).toContain('data-menu-subject="line"');
    expect(monitor).toContain('lineMenuItems(filteredLines, at, setSearchQuery)');
  });
  it('a log card offers its own buttons', () => {
    expect(src('sandbox/DiagnosticsPanel.tsx')).toContain("menuSubjectProps('card', cardText(card, 'title')");
  });
});

describe('Diagnostics, the Doctor, Downloads and Maps', () => {
  it("a finding offers the row's own fix buttons, the mod in the Mod List and the text for an assistant", () => {
    const health = src('health/HealthModule.tsx');
    expect(health).toContain("menuSubjectProps('card', issue.mod_id ? nameOf(issue.mod_id)");
    expect(health).toContain('handleFix(fix, issue)');
    expect(health).toContain('role="group" data-menu-subject="choice"');
  });
  it('a Doctor answer is a line: copy it whole with its details', () => {
    const chat = src('doctor/AnswerCard.tsx');
    expect(chat).toContain("menuSubjectProps('line'");
    expect(chat).toContain('data-menu-text={[card.text, card.advice');
  });
  it('a download row: take it next, remove or hide it, its page and id', () => {
    const dl = src('downloads/DownloadsModule.tsx');
    expect(dl).toContain("menuSubjectProps('row'");
    for (const k of ['downloads.next', 'downloads.remove', 'downloads.hide', 'browse.workshop.openPage', 'browse.workshop.copyId']) expect(dl).toMatch(new RegExp(`\\btm?\\('${k.replace(/\./g, '\\.')}'\\)`));
  });
  it('a map row: hide or show it on the map, show its mod', () => {
    const maps = src('maps/MapsModule.tsx');
    expect(maps).toContain("t('maps.menuHide')");
    expect(maps).toContain("t('maps.showInList')");
  });
});

describe('Mod Merger and Servers', () => {
  it('a conflict row opens and copies its path; the read-from choice is a choice', () => {
    const merger = src('merger/MergerModule.tsx');
    expect(merger).toContain("menuSubjectProps('row', c.relative_path.split('/').pop()");
    expect(src('merger/EditorPanel.tsx')).toContain('role="group" data-menu-subject="choice"');
  });
  it('join: its search, filters, sort, reset row, source choice and pager', () => {
    const join = src('server/JoinServers.tsx');
    expect(join).toContain("searchSubject(t('join.tabJoin')");
    expect(join).toContain('data-menu-subject="sort" data-menu-default="players"');
    expect(join).toContain('data-menu-subject="filter" data-menu-default="all"');
    expect(join).toContain('pagerSubject(shownPage + 1, pages');
    expect(join).toContain('filterRowProps(');
  });
  it("a server card opens, pins and deletes; the sub-tabs are tabs, the memory a choice; the options' search", () => {
    const server = src('server/ServerModule.tsx');
    expect(server).toContain('role="tablist" data-menu-subject="tab"');
    expect(server).toContain('role="tab" aria-selected={activeSubTab ===');
    expect(server).toContain('role="group" data-menu-subject="choice"');
    expect(server).toContain('handleDeleteServer(e, srv)');
    expect(src('server/ServerOptionsEditor.tsx')).toContain('searchSubject(t(`servers.options.kind.${kind}`)');
  });
});

describe('Saves and the Monitor tabs', () => {
  it("a save card offers its own buttons: back up, rename, backups, remove", () => {
    const saves = src('saves/SavesModule.tsx');
    for (const k of ['saves.backUpNow', 'saves.rename', 'saves.hideBackups', 'saves.remove']) expect(saves).toContain(`t('${k}')`);
  });
  it('a log tab opens, moves and closes', () => {
    const monitor = src('sandbox/SandboxModule.tsx');
    expect(monitor).toContain("menuSubjectProps('tab', tab.title");
    expect(monitor).toContain("t('contextMenu.tab.moveLeft')");
  });
});
