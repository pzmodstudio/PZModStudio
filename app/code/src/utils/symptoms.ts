import { matchTopics } from './doctorDictionary';
import { editDistance, fold } from './quickSearch';

export type SymptomId = 'crash' | 'noStart' | 'slow' | 'modBroken';
export const SYMPTOMS: SymptomId[] = ['modBroken', 'noStart', 'crash', 'slow'];

const NOT = '!';
const NEGATIONS = new Set(['not', 'no', 'wont', 'doesnt', 'dont', 'cant', 'didnt', 'isnt', 'never', 'nao', 'ne', 'pas', 'nicht', 'kein', 'keine', 'не', 'нет']);

const WORDS: Record<SymptomId, string[]> = {
  modBroken: [
    'mod ! work', 'mod ! load', 'mod broke', 'mod ! anda', 'mod ! funcion', 'mod ! carga', 'mod roto', 'mod ! va',
    'mod funktion', 'mod ! geht', 'mod kaputt', 'mod ! marche', 'mod ! fonction', 'mod cass',
    'mod quebr', 'mod ! pega', 'мод ! работ', 'мод слома',
  ],
  noStart: [
    '! start', '! launch', '! open', '! load', 'stuck load', '! arranc', '! inici', '! abre', '! carga', '! empiez', '! prend',
    'start !', 'starte !', 'offnet !', 'ladt !', 'geht ! an', '! demarr', '! lance', '! ouvr', '! charg',
    '! liga', '! carreg', '! запуск', '! старт', '! открыв', '! груз',
  ],
  crash: [
    'crash', 'se cierr', 'se cerr', 'cierr solo', 'cuelg', 'colg', 'congel', 'tild', 'closes', 'closed', 'freez', 'froze',
    'absturz', 'abgesturz', 'sturzt', 'friert', 'jeu plant', 'se ferm', 'fige', 'gele', 'fechou', 'fecha sozinh', 'travou', 'travand', 'jogo trava', 'caiu',
    'вылет', 'краш', 'крэш', 'завис', 'закрыва',
  ],
  slow: [
    'slow', 'lag', 'lagg', 'stutter', 'fps', 'lento', 'lenta', 'laguea', 'tirone', 'langsam', 'ruckel', 'lent', 'rame', 'saccad',
    'тормоз', 'лаг', 'медлен', 'фпс',
  ],
};

const HAN: Record<SymptomId, string[]> = {
  modBroken: ['模组不工作', '模组没用', '模组失效', '模组无效', 'mod不工作', 'mod失效', '模组不能用'],
  noStart: ['无法启动', '打不开', '启动不了', '进不去', '不能启动', '无法打开'],
  crash: ['崩溃', '闪退', '卡死', '死机', '崩了'],
  slow: ['卡顿', '很卡', '太卡', '慢', '掉帧', '帧数低'],
};

const tokensOf = (query: string): string[] =>
  fold(query.toLowerCase().replace(/n['’]t\b/g, 'nt'))
    .split(' ')
    .filter(Boolean)
    .map((w) => (NEGATIONS.has(w) ? NOT : w));

const stemFits = (stem: string, tok: string): boolean => {
  if (stem === NOT) return tok === NOT;
  if (tok === NOT) return false;
  if (stem.length <= 3) return tok.startsWith(stem) && tok.length <= stem.length + 2;
  if (tok.startsWith(stem)) return true;
  return stem.length >= 5 && tok.length >= 5 && tok[0] === stem[0] && editDistance(stem, tok.slice(0, stem.length), 1) <= 1;
};

const fits = (phrase: string, toks: string[]): boolean => phrase.split(' ').every((stem) => toks.some((tok) => stemFits(stem, tok)));

export const symptomOf = (query: string): SymptomId | null => {
  const raw = query.trim();
  const { signs } = matchTopics(fold(raw));
  const sign = signs[0]?.kind;
  if (sign === 'failed_to_start') return 'noStart';
  if (sign === 'slow' || sign === 'load') return 'slow';
  if (sign === 'freeze' || sign === 'crash') return 'crash';
  if (raw.length < 3 || fold(raw) === 'frozen') return null;
  const toks = tokensOf(raw);
  const plain = raw.toLowerCase().replace(/\s+/g, '');
  for (const id of SYMPTOMS) {
    if (HAN[id].some((w) => plain.includes(w))) return id;
    if (WORDS[id].some((p) => fits(p, toks))) return id;
  }
  return null;
};

export type StepTag = 'act' | 'optional' | 'nothing';

export const SYMPTOM_STEPS: Record<SymptomId, StepTag[]> = {
  crash: ['act', 'act', 'optional', 'nothing'],
  noStart: ['act', 'act', 'optional', 'nothing'],
  slow: ['act', 'optional', 'optional', 'nothing'],
  modBroken: ['act', 'act', 'optional', 'nothing'],
};

export const SYMPTOM_TAB: Record<SymptomId, 'home' | 'problems' | 'performance'> = {
  crash: 'home',
  noStart: 'problems',
  slow: 'performance',
  modBroken: 'problems',
};
