import { describe, expect, it } from 'vitest';
import { createInstance } from 'i18next';

const FILES = import.meta.glob('../locales/*.json', { eager: true, import: 'default' }) as Record<string, Record<string, unknown>>;
const SOURCES = import.meta.glob(['../**/*.ts', '../**/*.tsx', '!../**/*.test.ts', '!../**/*.test.tsx'], { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const bundles = Object.fromEntries(Object.entries(FILES).map(([path, data]) => [path.replace(/^.*\/([^/]+)\.json$/, '$1'), data]));

const BACKEND = [
  'backendText.health.security_executable',
  'backendText.health.security_script',
  'backendText.health.java_link_broken',
  'backendText.health.java_link_broken_failed',
  'backendText.health.java_link_broken_fixed',
  'backendText.health.java_link_broken_failed_before',
  'backendText.health.game_folder_changed',
  'backendText.monitor.option_text_one.explanation',
  'backendText.monitor.option_text_many.title',
  'backendText.monitor.option_text_many.explanation',
  'backendText.monitor.option_text_unnamed.title',
  'backendText.monitor.option_text_unnamed.explanation',
  'backendText.monitor.option_text_none.title',
  'backendText.monitor.option_text_none.explanation',
];
const COUNTED = [
  ...BACKEND,
  'hub.hello.profile',
  'profiles.modsCount',
  'profiles.activeOf',
  'profiles.saved',
  'modList.picked.switchOn',
  'modList.picked.switchOff',
  'dialogs.history.mods',
  'join.found',
  'app.init.loaded',
  'browse.card.missing',
  'browse.card.modsUpdated',
  'browse.workshop.collectionLine',
  'browse.workshop.notInstalled',
  'browse.workshop.itemsNotInstalled',
  'browse.workshop.collectionToProfileMissing',
  'browse.nexus.adultHidden',
  'browse.mine.loadingSteam',
  'browse.detail.missingCount',
  'browse.detail.modsInstalled',
  'browse.detail.missingChip',
  'browse.detail.subscribeMissing',
  'browse.detail.missingSection',
  'browse.lists.notInstalled',
  'browse.index.incompatible',
  'browse.index.fixable',
  'browse.requirements.retrying',
  'browse.requirements.subscribeAll',
  'header.resolved',
  'settings.photos.clearConfirm',
  'profiles.wizard.modsOn',
  'profiles.notInstalled',
  'profiles.savedWithFixes',
  'profiles.deleteDialog.onlyHere',
  'profiles.deleteDialog.shared',
  'modList.sortMoved',
  'modList.rowMenu.starMany',
  'modList.rowMenu.unstarMany',
  'modList.rowMenu.starred',
  'modList.rowMenu.unstarred',
  'modList.row.warn',
  'modList.picked.count',
  'modList.picked.addToProfile',
  'modList.picked.removeFromProfile',
  'modList.picked.removed',
  'modList.picked.unsubscribe',
  'modList.picked.unsubscribeConfirm',
  'modList.picked.unsubscribed',
  'modList.picked.unsubscribedPartly',
  'health.activeCount',
  'health.mergeAll',
  'health.list.written',
  'health.noProblems',
  'dialogs.history.backOn',
  'dialogs.history.off',
  'dialogs.history.willOn',
  'dialogs.history.willOff',
  'dialogs.keep.profileHint',
  'merger.panels.lines',
  'presets.savedCount',
  'presets.loadTitle',
  'presets.activeMods',
  'presets.saveBlurb',
  'presets.subscribeFailed',
  'inspector.sections.javaShared',
  'servers.list.found',
  'servers.mods.activeMods',
  'servers.mods.workshopIds',
  'servers.mods.registeredMods',
  'servers.restarts.gaveUp',
  'servers.restarts.onCrashHelp',
  'developer.publish.descriptionNote',
  'developer.publish.ignored',
  'developer.drafts.source',
  'mpCheck.list.partial',
  'mpCheck.list.ok',
  'monitor.bisect.showTrial',
  'monitor.bisect.hideTrial',
  'monitor.bisect.logNamesTimes',
  'saves.session.added',
  'saves.session.removed',
  'saves.session.updated',
  'maps.cells',
  'join.modsKnown',
  'join.modsFull',
  'join.makeProfile',
  'join.profileConfirm',
  'join.makeProfileAnnounced',
  'join.profileConfirmAnnounced',
  'frames.ownFrames',
  'downloads.jobShared',
  'brain.brief.ok',
  'simple.modList.orphans',
  'simple.profiles.everythingChosen',
  'hub.week.tape',
  'builds.data.list',
  'builds.data.kept',
  'builds.freeze.fallbacks',
  'builds.frozen.checkChanged',
  'modDiagnosis.itemMods',
  'modDiagnosis.head.apiMissing',
  'studioHome.movesTitle',
  'studioHome.cardLeft',
  'strip.settings.restoreBlurb',
  'bridge.size',
  'bridge.links',
  'bridge.back.links',
  'studioBack.size',
  'studioBack.leftAfter',
  'pathsMissing.found',
];
const NUMBER_FREE = [
  'health.list.serverNote',
  'health.variants.confirm',
  'health.firstCheck.body',
  'dialogs.history.confirm',
  'presets.applyConfirm',
  'app.collection.noneInstalled',
  'app.collection.resume',
  'app.collection.missingNew',
  'monitor.fixes.copyRemoved',
];
const DYNAMIC: string[] = BACKEND;
const params = { name: 'Base', total: 9, missing: 1, installed: 1, date: 'today', title: 'Pack', size: '1 MB', profile: 'Base' };

const say = async (language: string, key: string, count: number) => {
  const i18n = createInstance();
  await i18n.init({ lng: language, fallbackLng: 'en', resources: { [language]: { translation: bundles[language] }, en: { translation: bundles.en } }, interpolation: { escapeValue: false } });
  return i18n.t(key, { ...params, count });
};

const sourceText = Object.values(SOURCES).join('\n');
const callsOf = (key: string) => [...sourceText.matchAll(new RegExp(`['"\`]${key.replace(/\./g, '\\.')}['"\`]`, 'g'))].map((m) => sourceText.slice(m.index, m.index! + 260));

describe('a counted line reads right at one', () => {
  for (const language of Object.keys(bundles)) {
    it.each(COUNTED)(`${language}: %s answers every count`, async (key) => {
      for (const count of [0, 1, 2, 5, 21]) {
        const text = await say(language, key, count);
        expect(text).not.toBe(key);
        expect(text).toContain(String(count));
      }
    });
  }

  it.each(COUNTED)('%s says one differently from many in at least one language', async (key) => {
    let differs = false;
    for (const language of ['en', 'es', 'de', 'fr', 'pt-BR']) {
      if ((await say(language, key, 1)) !== (await say(language, key, 2)).replace('2', '1')) differs = true;
    }
    expect(differs).toBe(true);
  });

  for (const language of Object.keys(bundles)) {
    it.each(NUMBER_FREE)(`${language}: %s puts the number where no word depends on it`, async (key) => {
      const one = await say(language, key, 1);
      expect(one).toContain('1');
      expect(one).toBe((await say(language, key, 7)).replace('7', '1'));
    });
  }

  it.each(COUNTED.filter((key) => !DYNAMIC.includes(key)))('%s is asked for with a numeric count', (key) => {
    const calls = callsOf(key);
    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) {
      expect(call).toMatch(/\bcount\b/);
      expect(call).not.toMatch(/count:\s*(String\(|`|'|")/);
      expect(call).not.toMatch(/count:\s*[^,}]*(toLocaleString|toFixed|\.join\()/);
    }
  });

  it('the Spanish Hub says one mod, not "1 mods"', async () => {
    expect(await say('es', 'hub.hello.profile', 1)).toBe('Perfil activo "Base" · 1 mod prendido');
    expect(await say('es', 'hub.hello.profile', 3)).toBe('Perfil activo "Base" · 3 mods prendidos');
  });

  it('the missing counts agree with their number in Spanish, German and French', async () => {
    expect(await say('es', 'browse.card.missing', 1)).toBe('1 faltante');
    expect(await say('es', 'browse.card.missing', 4)).toBe('4 faltantes');
    expect(await say('de', 'browse.card.missing', 1)).toBe('1 fehlt');
    expect(await say('de', 'browse.card.missing', 4)).toBe('4 fehlen');
    expect(await say('fr', 'browse.card.missing', 1)).toBe('1 manquant');
    expect(await say('fr', 'browse.card.missing', 4)).toBe('4 manquants');
    expect(await say('en', 'browse.requirements.retrying', 1)).toBe("Reading 1 page at Steam's pace…");
    expect(await say('en', 'browse.requirements.retrying', 3)).toBe("Reading 3 pages at Steam's pace…");
  });
});
