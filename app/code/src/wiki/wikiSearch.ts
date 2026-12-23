import { fold } from '../utils/quickSearch';
import { meaningful } from '../utils/searchWords';
import type { Part, WikiPage } from './wikiPages';
import type { WikiLearn } from './wikiLearn';

export interface WikiSetting {
  id: string;
  label: string;
  where: string;
  terms: string[];
}

export type WikiGroup = 'settings' | Part;
export const WIKI_GROUPS: WikiGroup[] = ['settings', 'studio', 'game', 'modding'];

export interface WikiHit {
  group: WikiGroup;
  key: string;
  title: string;
  sub?: string;
  score: number;
  section?: number;
}

const SYNONYMS: Record<string, Record<string, string[]>> = {
  en: {
    font: ['text'],
    letter: ['text'],
    bigger: ['size', 'zoom'],
    big: ['size'],
    crash: ['error', 'log', 'crash'],
    crashed: ['crash', 'error'],
    backup: ['backups', 'copy'],
    folder: ['folders'],
    version: ['versions'],
    old: ['kept', 'versions'],
    colour: ['theme', 'color'],
    color: ['theme', 'colour'],
    order: ['load'],
  },
  es: {
    letra: ['texto', 'fuente'],
    fuente: ['texto', 'letra'],
    grande: ['tamano', 'agrandar'],
    agrandar: ['tamano', 'grande'],
    crasheo: ['error', 'crash'],
    cerro: ['crash', 'error'],
    respaldo: ['copia', 'backup'],
    backup: ['copia', 'copias'],
    carpeta: ['carpetas'],
    vieja: ['versiones', 'guardadas'],
    viejo: ['versiones', 'guardadas'],
    color: ['tema', 'colores'],
    orden: ['carga'],
    partida: ['partidas'],
  },
  'pt-BR': { letra: ['texto', 'fonte'], fonte: ['texto'], grande: ['tamanho'], pasta: ['pastas'] },
  fr: { police: ['texte', 'taille'], lettre: ['texte'], grand: ['taille'], dossier: ['dossiers'] },
  de: { schrift: ['text', 'große'], buchstaben: ['text'], groß: ['große'], ordner: ['ordner'] },
  ru: { шрифт: ['текст', 'размер'], буквы: ['текст'], крупнее: ['размер'], папка: ['папки'] },
  'zh-CN': { 字体: ['文字', '大小'], 字: ['文字'] },
};

const synonymsOf = (word: string, lang: string): string[] => {
  const own = SYNONYMS[lang] ?? {};
  const base = lang === 'en' ? {} : SYNONYMS.en;
  return [...(own[word] ?? []), ...(base[word] ?? [])].filter(Boolean);
};

const HAN = /\p{Script=Han}/u;
const words = (s: string) => fold(s).split(' ').filter(Boolean);
const hanPairs = (s: string) => [...s].flatMap((_, i, a) => (i + 1 < a.length ? [a[i] + a[i + 1]] : a.length === 1 ? [a[0]] : []));

const wordHit = (tok: string, ws: string[], text: string) => (HAN.test(tok) ? text.includes(tok) : ws.some((w) => w === tok || w.startsWith(tok)));

const queryTokens = (query: string, lang: string): string[][] => {
  const base = meaningful(words(query)).flatMap((w) => (HAN.test(w) && w.length > 2 ? hanPairs(w) : [w]));
  return base.map((w) => [w, ...synonymsOf(w, lang).map(fold)]);
};

interface Field {
  ws: string[];
  text: string;
  weight: number;
  section?: number;
}

const fieldsOf = (p: WikiPage): Field[] => {
  const out: Field[] = [];
  const add = (s: string, weight: number, section?: number) => {
    const text = fold(s);
    out.push({ ws: text.split(' '), text, weight, section });
  };
  add(p.title, 6);
  add(p.aliases.join(' '), 5);
  [...p.body.replace(/\r/g, '').matchAll(/^#{2,3}\s+(.+)$/gm)].forEach((m, i) => add(m[1], 3, i));
  add(p.body.replace(/^#.*$/gm, ''), 1);
  return out;
};

const scoreFields = (fields: Field[], toks: string[][]): { score: number; section?: number } => {
  let score = 0;
  let matched = 0;
  let section: number | undefined;
  let sectionWeight = 0;
  for (const alts of toks) {
    let best = 0;
    for (const f of fields) {
      const hit = alts.some((a, i) => wordHit(a, f.ws, f.text) && (i === 0 || f.weight > 1));
      if (!hit) continue;
      if (f.weight > best) best = f.weight;
      if (f.section !== undefined && f.weight >= sectionWeight) {
        section = f.section;
        sectionWeight = f.weight;
      }
    }
    if (best) matched++;
    score += best;
  }
  if (!matched || matched * 2 < toks.length) return { score: 0 };
  return { score: (score * matched) / toks.length, section };
};

export const searchWiki = (pages: WikiPage[], settings: WikiSetting[], query: string, lang: string, learn?: WikiLearn): WikiHit[] => {
  const q = fold(query);
  if (!q) return [];
  const toks = queryTokens(query, lang);
  const hits: WikiHit[] = [];
  const learnedPage = learn?.learned[query.trim().toLowerCase()];
  for (const s of settings) {
    const fields: Field[] = [
      { ws: words(s.label), text: fold(s.label), weight: 6 },
      { ws: s.terms.flatMap(words), text: fold(s.terms.join(' ')), weight: 4 },
    ];
    const { score } = scoreFields(fields, toks);
    if (score) hits.push({ group: 'settings', key: s.id, title: s.label, sub: s.where, score });
  }
  for (const p of pages) {
    const fields = fieldsOf(p);
    const r = scoreFields(fields, toks);
    const phrase = fields.slice(0, 2).some((f) => f.text.includes(q)) ? 10 : 0;
    const lift = Math.max(-2, Math.min(5, learn?.helped[p.id] ?? 0)) * 0.5 + (learnedPage === p.id ? 20 : 0);
    if (!r.score && learnedPage !== p.id) continue;
    hits.push({ group: p.part, key: p.id, title: p.title, score: r.score + phrase + lift, section: r.section });
  }
  return hits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
};

export const groupWikiHits = (hits: WikiHit[], perGroup = 6): { group: WikiGroup; hits: WikiHit[] }[] =>
  WIKI_GROUPS.map((group) => ({ group, hits: hits.filter((h) => h.group === group).slice(0, perGroup) })).filter((g) => g.hits.length > 0);
