const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { checkPublic, verifyAssets } = require('./public-check.cjs');
const root = path.resolve(__dirname, '../../..');

test('only a complete draft can go public and an existing release stays intact', async () => {
  const source = fs.readFileSync(path.join(__dirname, 'publish-release.cjs'), 'utf8');
  const program = source.slice(source.indexOf('(async () => {'));
  const crypto = require('node:crypto');
  const data = Buffer.from('fixture');
  for (const mode of ['ok', 'existing', 'actions', 'damaged']) {
    const writes = [];
    const api = async (method, url, body) => {
      if (method !== 'GET') writes.push(method);
      if (url.endsWith('/actions/permissions')) return {status:200, json:{enabled:mode === 'actions'}};
      if (url.endsWith('/commits/main')) return {status:200, json:{sha:'abc'}};
      if (url.includes('/contents/')) return {status:200, json:{content:(url.includes('package.json') ? Buffer.from('{"version":"1"}') : data).toString('base64')}};
      if (url.includes('/tags/')) return {status:mode === 'existing' ? 200 : 404};
      if (url.endsWith('/releases')) {
        assert.equal(JSON.parse(body).draft, true);
        return {status:201, json:{id:42, draft:true}};
      }
      if (url.includes('/assets?')) return {status:201};
      if (method === 'PATCH') return {status:200, json:{draft:false}};
      return {status:200, json:{draft:true, target_commitish:'abc', assets:[{name:'a.zip', size:data.length, state:'uploaded', digest:mode === 'damaged' ? 'bad' : 'sha256:' + crypto.createHash('sha256').update(data).digest('hex')}]}};
    };
    const run = () => require('node:vm').runInNewContext(program, {
      api, verifyAssets, path, crypto, Buffer, console:{log(){}}, repo:'sample/test', tag:'v1', version:'1', notes:'', stage:'stage', out:'out',
      fs:{readdirSync:()=>['a.zip'],readFileSync:()=>data}
    });
    if (mode === 'ok') await run();
    else await assert.rejects(run);
    assert.deepEqual(writes, mode === 'ok' ? ['POST','POST','PATCH'] : mode === 'damaged' ? ['POST','POST'] : []);
  }
});

test('public sources exclude credentials, workflows and game binaries', () => {
  checkPublic(root, ['LICENSE', 'README.md', 'PRIVACY.md', 'THIRD_PARTY.md', 'app/release/site/index.html']);
  for (const p of ['.github/workflows/run.yml', 'sub/.env.local', 'x.jar', 'Game.DLL', 'app/engine/file.rs', '../outside', 'sub/key.pem.key']) {
    assert.throws(() => checkPublic(root, [p]), /Review before publishing/);
  }
});

test('publication requires every digest, size and finished upload', () => {
  const expected = [{ name: 'Studio.zip', size: 50, hash: 'abc' }];
  const ok = { name: 'Studio.zip', state: 'uploaded', size: 50, digest: 'sha256:abc' };
  verifyAssets(expected, [ok]);
  for (const bad of [[], [ok, ok], [{ ...ok, size: 49 }], [{ ...ok, digest: 'sha256:bad' }], [{ ...ok, state: 'starting' }]]) {
    assert.throws(() => verifyAssets(expected, bad));
  }
});

test('all seven languages include publication, privacy and sharing controls', () => {
  const keys = ['apply','changed','confirm','data','include','local','omit','privacy','review','share','sync','unreadable','game','incomplete','prepared','serverKey','serverSaveError','webOnly','openOutside','readInside','summaryOnly'].sort();
  for (const lang of ['en','es','fr','de','ru','pt-BR','zh-CN']) {
    const {rights} = JSON.parse(fs.readFileSync(path.join(root, 'app/code/src/locales', lang + '.json'), 'utf8'));
    assert.deepEqual(Object.keys(rights).sort(), keys);
    assert.ok(keys.every(key => rights[key].trim().length > 0));
  }
});
