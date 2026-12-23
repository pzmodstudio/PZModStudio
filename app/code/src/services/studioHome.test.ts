import { describe, expect, it } from 'vitest';
import { GROUP_ORDER, MOVE_STEPS, newerMeasure, offerFor, stepState, planFolders, planGroups, problemOf, roomAfter, type StudioHomePlan, type StudioHomeStatus } from './studioHome';
import en from '../locales/en.json';
import es from '../locales/es.json';
import ptBR from '../locales/pt-BR.json';
import fr from '../locales/fr.json';
import de from '../locales/de.json';
import ru from '../locales/ru.json';
import zh from '../locales/zh-CN.json';

const status = (over: Partial<StudioHomeStatus>): StudioHomeStatus => ({
  mode: 'legacy',
  home: null,
  source: 'none',
  home_exists: false,
  declined: false,
  fresh_start: false,
  waiting_for_choice: false,
  legacy_data: false,
  moving_to: null,
  journal: null,
  restart_needed: false,
  game_running: false,
  server_running: false,
  ...over,
});

const plan = (over: Partial<StudioHomePlan> = {}): StudioHomePlan => ({
  home: 'D:\\PZModStudio',
  items: [
    { group: 'brain', zomboid: 'C:\\Z', from: [], to: '', bytes: 10, files: 1, later: false },
    { group: 'settings', zomboid: null, from: [], to: '', bytes: 5, files: 2, later: false },
    { group: 'profiles', zomboid: 'C:\\Z', from: [], to: '', bytes: 7, files: 3, later: false },
    { group: 'profiles', zomboid: 'C:\\Z2', from: [], to: '', bytes: 3, files: 1, later: false },
    { group: 'webview', zomboid: null, from: [], to: '', bytes: 100, files: 9, later: true },
  ],
  bytes: 125,
  files: 16,
  drive: 'D:',
  free_bytes: 1000,
  total_bytes: 5000,
  problem: null,
  stays: [],
  ...over,
});

describe('what the window says about the Studio folder', () => {
  it('says nothing to a player who has not used the Studio and is not on a first start, or who chose', () => {
    expect(offerFor(null)).toBeNull();
    expect(offerFor(status({}))).toBeNull();
    expect(offerFor(status({ mode: 'home', home: 'D:\\S', legacy_data: false }))).toBeNull();
  });
  it('asks on a first start, offers once to a player who already uses it, never after keeping', () => {
    expect(offerFor(status({ waiting_for_choice: true, fresh_start: true }))).toBe('welcome');
    expect(offerFor(status({ legacy_data: true }))).toBe('offer');
    expect(offerFor(status({ legacy_data: true, declined: true }))).toBeNull();
  });
  it('a move cut short comes first, a finished move asks to start again above all', () => {
    expect(offerFor(status({ legacy_data: true, declined: true, moving_to: 'D:\\S' }))).toBe('resume');
    expect(offerFor(status({ mode: 'home', home: 'D:\\S', restart_needed: true }))).toBe('restart');
  });
});

describe('the plan of a move', () => {
  it('sums each group over the Zomboid folders, the app’s own first', () => {
    const g = planGroups(plan());
    expect(g.map((x) => x.group)).toEqual(['settings', 'webview', 'profiles', 'brain']);
    expect(g.find((x) => x.group === 'profiles')).toEqual({ group: 'profiles', bytes: 10, files: 4, later: false });
    expect(g.find((x) => x.group === 'webview')?.later).toBe(true);
    expect(planGroups(null)).toEqual([]);
  });
  it('names the Zomboid folders it touches once each', () => {
    expect(planFolders(plan())).toEqual(['C:\\Z', 'C:\\Z2']);
  });
  it('says the room left, or nothing when the drive cannot tell', () => {
    expect(roomAfter(plan())).toBe(875);
    expect(roomAfter(plan({ free_bytes: 50 }))).toBe(0);
    expect(roomAfter(plan({ free_bytes: null }))).toBeNull();
  });
  it('reads the backend’s refusals as a code and its words', () => {
    expect(problemOf('game_running: Close the game first.')).toEqual({ code: 'game_running', detail: 'Close the game first.' });
    expect(problemOf('no_room: D: has 10 MB free;\nmore')).toEqual({ code: 'no_room', detail: 'D: has 10 MB free;\nmore' });
    expect(problemOf('Something else broke')).toEqual({ code: 'other', detail: 'Something else broke' });
    expect(problemOf(null)).toBeNull();
  });
});

describe('the move as it goes', () => {
  it('an older plan\'s last count never replaces the newer one', () => {
    const newer = { ticket: 2, files: 10, bytes: 100, done: false };
    expect(newerMeasure(newer, { ticket: 1, files: 900, bytes: 9000, done: true })).toBe(newer);
    expect(newerMeasure(null, newer)).toBe(newer);
    expect(newerMeasure(newer, { ...newer, files: 20 }).files).toBe(20);
  });
  it('each step is done, now or later against the job\'s current one', () => {
    expect(MOVE_STEPS.map((s) => stepState(s, 'copying'))).toEqual(['done', 'done', 'now', 'later']);
    expect(MOVE_STEPS.map((s) => stepState(s, ''))).toEqual(['now', 'later', 'later', 'later']);
    expect(stepState('copying', 'recheck')).toBe('now');
  });
});

describe('the Studio folder’s words', () => {
  const langs = { en, es, 'pt-BR': ptBR, fr, de, ru, 'zh-CN': zh } as unknown as Record<string, { studioHome: Record<string, string> }>;
  const keys = Object.keys(langs.en.studioHome).filter((k) => !/_(zero|one|two|few|many)$/.test(k));
  it('every language has every sentence, with the same blanks', () => {
    for (const [lang, file] of Object.entries(langs)) {
      for (const k of keys) {
        const text = file.studioHome[k];
        expect(text, `${lang}.${k}`).toBeTruthy();
        const blanks = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
        expect(blanks(text), `${lang}.${k}`).toEqual(blanks(langs.en.studioHome[k]));
      }
    }
  });
  it('every group, place and refusal the backend sends has its words', () => {
    for (const g of GROUP_ORDER) expect(langs.en.studioHome[`group_${g}`], g).toBeTruthy();
    for (const p of ['settings', 'media', 'webview', 'zomboid', 'data', 'stays']) expect(langs.en.studioHome[`place_${p}`], p).toBeTruthy();
    for (const c of ['game_running', 'server_running', 'bad_folder', 'no_room', 'same', 'already', 'stopped']) expect(langs.en.studioHome[`problem_${c}`], c).toBeTruthy();
  });
  it('the Spanish says Configuración and has no broken accents', () => {
    expect(JSON.stringify(langs.es.studioHome)).not.toContain('Ã');
    expect(langs.es.studioHome.group_settings).toBe('Configuración');
  });
});
