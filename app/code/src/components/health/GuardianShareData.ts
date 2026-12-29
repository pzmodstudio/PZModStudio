import type { GuardianReview } from './GuardianPanel';

const tag = 'PZMS-Guardian/1';
const maxEntries = 1024;
export const maxShareBytes = 524288;
type Entry = [string, string, string];
type Report = [typeof tag, boolean, Entry[]];
export type Difference = { id: string; file: string; state: 'local' | 'other' | 'changed' };
const safeName = (s: string) => s.length > 0 && s.length <= 128 && s.trim() === s
  && /^[\p{L}\p{N} _+().\[\]-]+$/u.test(s) && !s.startsWith('.') && !s.endsWith('.')
  && !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s);
const safeFile = (file: string) => file.length <= 320
  && /^(?:(?:common|\d+(?:\.\d+)*)\/)?(?:media\/java\/(?:client\/|server\/|shared\/)?)?[^/]+\.(?:jar|dll|so|dylib|exe|com|scr|msi)$/i.test(file)
  && file.split('/').every(safeName);
const valid = (v: unknown): v is Entry => Array.isArray(v) && v.length === 3
  && v.every(s => typeof s === 'string') && safeName(v[0]) && safeFile(v[1]) && /^[a-f0-9]{64}$/.test(v[2]);
const key = ([id,file]: Entry) => id + '/' + file;

export function shareInventory(review: GuardianReview): Report {
  const rows: Entry[] = [];
  const seen = new Set<string>();
  let complete = review.complete;
  for (const row of review.rows) {
    if (row.state === 'removed' || row.kind === 'loader') continue;
    const item = [row.id, row.file, row.hash];
    if ((row.kind !== 'jar' && row.kind !== 'native') || row.state === 'unreadable' ||
        !valid(item) || seen.has(key(item)) || rows.length >= maxEntries) {
      complete = false;
      continue;
    }
    seen.add(key(item));
    rows.push(item);
  }
  return [tag, complete, rows];
}

const withinLimit = (s: string) => s.length <= maxShareBytes && new TextEncoder().encode(s).length <= maxShareBytes;
export function shareText(report: Report) {
  const text = JSON.stringify(report);
  return withinLimit(text) ? text : null;
}

function parseShare(text: string): Report | null {
  if (!withinLimit(text)) return null;
  let data: unknown;
  try { data = JSON.parse(text); } catch { return null; }
  if (!Array.isArray(data) || data.length !== 3 || data[0] !== tag || typeof data[1] !== 'boolean'
    || !Array.isArray(data[2]) || data[2].length > maxEntries || !data[2].every(valid)) return null;
  const entries: Entry[] = data[2];
  if (new Set(entries.map(key)).size !== entries.length) return null;
  return [tag,data[1],entries];
}

export function compareShare(report: Report, text: string) {
  const other = parseShare(text);
  if (!other) return null;
  const differences: Difference[] = [];
  const theirs = new Map(other[2].map(e => [key(e),e]));
  for (const item of report[2]) {
    const [id,file,hash] = item;
    const compared = theirs.get(key(item));
    if (compared?.[2] !== hash) differences.push({id,file,state:compared ? 'changed' : 'local'});
    theirs.delete(key(item));
  }
  for (const [id,file] of theirs.values()) differences.push({id,file,state:'other'});
  return { complete: report[1] && other[1], differences, empty: report[2].length === 0 && other[2].length === 0 };
}
