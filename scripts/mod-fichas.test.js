// node --test scripts/mod-fichas.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  parseModInfo,
  idList,
  compareVersions,
  effectiveDirs,
  readScripts,
  buildsIn,
  errorSignature,
  extractSignals,
  descriptionSignals,
  scrub,
  personalData,
  registryOf,
  fichaText,
} from './mod-fichas.js';
import { fichaProblems } from './community-index.js';

test('mod.info: lists lose the B42 backslash; tiledef and pack lines add up', () => {
  const info = parseModInfo('name=X\nid=X\nrequire=\\ZombieBuddy,\\Viewpoint\ntiledef=kcb 6417\npack=KCBCane\nversionMax=42.22\n');
  assert.deepEqual(idList(info.require), ['ZombieBuddy', 'Viewpoint']);
  assert.deepEqual(info.tiledef, ['kcb 6417']);
  assert.equal(info.versionMax, '42.22');
});

test('the folder the game reads: common/ and the highest version folder up to the build, never the B41 root beside them', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fichas-'));
  for (const d of ['common', '42', '42.13', '42.23']) fs.mkdirSync(path.join(root, d));
  fs.writeFileSync(path.join(root, 'mod.info'), 'id=X');
  const e = effectiveDirs(root, '42.22.2');
  assert.equal(e.folder, '42.13');
  assert.deepEqual(e.dirs.map((d) => path.basename(d)), ['common', '42.13']);
  assert.ok(compareVersions('42.13', '42.22.2') < 0 && compareVersions('42.23', '42.22.2') > 0);
  fs.rmSync(root, { recursive: true, force: true });
});

test('scripts: items by module, recipes, vehicles, nested blocks ignored', () => {
  const s = readScripts(`module KCB { imports { Base }
    item Cane { DisplayName = Cane, /* item Fake { } */ }
    craftRecipe MakeCane { inputs { item 1 [Base.Twigs] } }
    vehicle Truck { part Door { } }
  }
  module Base { item Hammer { } }`);
  assert.deepEqual(s.items, ['KCB.Cane', 'Base.Hammer']);
  assert.equal(s.recipes, 1);
  assert.equal(s.vehicles, 1);
});

test('what players say: builds, error words, nothing more', () => {
  assert.deepEqual(buildsIn('works in B42.20.4 MP, broke on build 42.13 and b41'), ['42.20', '42.13', '41']);
  assert.equal(errorSignature('I get attempted index: getId of non-table: null at RadioVoices.lua:1463'), 'attempted index: getId of non-table');
  assert.equal(errorSignature('it crashed: C:\\Users\\someone\\Zomboid\\x.lua:3 failed'), 'x.lua:3');
  assert.equal(errorSignature('it does not work, sad'), null);
});

test('signals count different players, keep the author apart and never a name or a text', () => {
  const day = (d) => Date.parse(`${d}T12:00:00Z`) / 1000;
  const comments = [
    { account: '1', when: day('2026-11-01'), text: 'Not working on 42.13, red errors everywhere' },
    { account: '2', when: day('2026-11-02'), text: 'same, broken on b42.13' },
    { account: '2', when: day('2026-11-03'), text: 'still broken on 42.13' },
    { account: '3', when: day('2026-11-02'), text: 'only one says this: crash on 42.12' },
    { account: '9', when: day('2026-11-05'), text: 'Fixed in the update for 42.13, thanks for the reports' },
    { account: '4', when: day('2026-11-06'), text: 'conflicts with Tomb\'s Player Body here' },
    { account: '5', when: day('2026-11-06'), text: 'breaks with its library Core Lib Thing' },
  ];
  const known = { ids: new Set(['TombBody', 'CoreLib']), names: new Map([["tomb's player body", ['TombBody', "Tomb's Player Body"]], ['core lib thing', ['CoreLib', 'Core Lib Thing']]]) };
  const s = extractSignals(comments, { authorAccount: '9', lastUpdate: day('2026-11-04'), known, threadUrl: 'https://steamcommunity.com/sharedfiles/filedetails/comments/1', selfIds: { workshop: ['1'], mods: ['M'], requires: ['CoreLib'] } });
  const broken = s.find((x) => x.kind === 'build_broken' && x.build === '42.13');
  assert.equal(broken.reporters, 2, 'two different players, one of them twice');
  assert.equal(broken.author_says, 'fixed, in a reply of 2026-11-05');
  assert.equal(broken.prov.by, 'reported_by_users');
  assert.ok(!s.some((x) => x.build === '42.12'), "one player's word on a build is not kept");
  assert.ok(s.find((x) => x.kind === 'build_fixed' && x.build === '42.13').by_author);
  assert.deepEqual(s.find((x) => x.kind === 'conflict' && x.with?.length)?.with, ["named:Tomb's Player Body"]);
  assert.ok(!s.some((x) => (x.with ?? []).some((w) => /Core Lib|CoreLib/.test(w))), 'what it requires is no conflict');
  const text = JSON.stringify(s);
  assert.ok(!/everywhere|thanks|same, broken/.test(text), 'no comment text kept');
});

test('a description ends a mod only when it says so of the mod itself', () => {
  const self = { workshop: ['1'], mods: ['M'] };
  assert.ok(!descriptionSignals('If files appear outdated, resubscribe.', self).ended);
  assert.ok(descriptionSignals('This mod is no longer updated. New version: https://steamcommunity.com/sharedfiles/filedetails/?id=2222222', self).successor === '2222222');
  assert.ok(descriptionSignals('x', self, '[DEPRECATED] Old thing').ended);
  assert.equal(descriptionSignals('Works in SP/MP', self).mp, 'ok');
});

test('nothing personal leaves: paths are scrubbed and a ficha that still has one is caught', () => {
  assert.equal(scrub('ERROR at E:\\Zomboid\\mods\\X\\a.lua line 3'), 'ERROR at <path> line 3');
  assert.equal(scrub('/home/someone/.steam/x and /Users/me/Zomboid'), '<path> and <path>');
  assert.equal(personalData({ a: ['fine', { b: 'C:/Users/x' }] }), 'C:/Users/x');
  assert.equal(personalData({ a: 'https://steamcommunity.com/x', b: 'media/lua/client/a.lua:3' }), null);
});

test('a ficha lives in a registry the old readers still read', () => {
  const entry = { id: 'M', workshopId: '5', info: { name: 'Mod', require: '\\Lib' } };
  const ficha = { schema: 1, name: { value: 'Mod', prov: { by: 'author' } }, builds: [{ min: '42.13', status: 'declared', prov: { by: 'author' } }], adds: { value: { items: 2, translations: [] }, prov: { by: 'measured' } } };
  const r = registryOf(entry, ficha);
  assert.deepEqual([r.id, r.workshop_id, r.requires, r.builds], ['M', '5', ['Lib'], ['42']]);
  assert.deepEqual([r.incompatible, r.load_after, r.issues], [[], [], []]);
  assert.match(fichaText(r), /2 items \[measured\]/);
  assert.deepEqual(fichaProblems(r.ficha), [], "the index's check takes it");
});

test("the index's check refuses a ficha without provenance, a signal that is not players' word, an import without licence, a path", () => {
  const thread = 'https://steamcommunity.com/sharedfiles/filedetails/comments/1';
  assert.match(fichaProblems({ name: { value: 'x' } }).join(), /prov.by/);
  assert.match(fichaProblems({ signals: [{ kind: 'error', reporters: 1, prov: { by: 'measured' } }] }).join(), /reported_by_users/);
  assert.match(fichaProblems({ signals: [{ kind: 'error', reporters: 1, prov: { by: 'reported_by_users' } }] }).join(), /thread/);
  assert.deepEqual(fichaProblems({ signals: [{ kind: 'error', reporters: 1, prov: { by: 'reported_by_users', source: thread } }] }), []);
  assert.match(fichaProblems({ issues: [{ title: 't', prov: { by: 'imported', source: 'x' } }] }).join(), /licence/);
  assert.match(fichaProblems({ issues: [{ title: 't', prov: { by: 'seen_in_sessions' } }] }).join(), /sessions/);
  assert.match(fichaProblems({ name: { value: 'C:\\Users\\me', prov: { by: 'author' } } }).join(), /personal/);
});
