import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const CALL = /invoke\s*<\s*([^()'"]+?)\s*>\s*\(\s*['"]([\w:|-]+)['"]/g;
const METHOD = /\)\s*:\s*Promise<([^{};]+?)>\s*(?:=>\s*)?\{?[^}]{0,400}?invoke\s*\(\s*['"]([\w:|-]+)['"]/g;

export const emptyForType = (type) => {
  const t = type.replace(/\s+/g, ' ').trim();
  if (/\[\]$/.test(t) || /^Array</.test(t)) return [];
  if (/^(string)( \| null)?$/.test(t)) return '';
  if (/^(number)( \| null)?$/.test(t)) return 0;
  if (/^(boolean)( \| null)?$/.test(t)) return false;
  if (/^Record</.test(t)) return {};
  return null;
};

export const defaultsFromSource = (text, into = {}) => {
  for (const m of [...text.matchAll(CALL), ...text.matchAll(METHOD)]) {
    const [, type, cmd] = m;
    const value = emptyForType(type);
    if (!(cmd in into) || (into[cmd] === null && value !== null)) into[cmd] = value;
  }
  return into;
};

const walk = (dir, out) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name)) out.push(p);
  }
  return out;
};

export const scanDefaults = (srcDir) => {
  const into = {};
  for (const file of walk(srcDir, [])) defaultsFromSource(readFileSync(file, 'utf8'), into);
  return into;
};
