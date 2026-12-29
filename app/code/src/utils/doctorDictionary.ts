import glossary from './symptomGlossary.json';
import { fold } from './searchFold';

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

export const synonymsOf = (word: string, lang: string): string[] => {
  const terms = (id: string) => {
    const list = SYNONYMS[id]?.[word];
    return Array.isArray(list) ? list : [];
  };
  return lang === 'en' ? terms('en') : [...terms(lang), ...terms('en')];
};

const topic = (id: string, destination: string, aliases: string, codes: string[] = []) => ({
  id, destination, terms: aliases.split('|').map(fold), codes,
});

export const topics = [
  topic('frozen-workflow', 'HEALTH', 'frozen|volver a la estable|congelar el juego|back to stable|freeze the game|voltar para a estavel|retour a la stable|zur stabilen version|вернуться на стабильную|返回稳定版|冻结游戏'),
  topic('java-permissions', 'HEALTH.security', 'zombiebuddy|java permissions|permisos java|aprobar java|permitir mods java|permissoes java|autorisations java|java berechtigungen|разрешения java|java权限', ['zb_excluded', 'zb_method_missing', 'zb_lua_class_skipped', 'java_patch_failed', 'java_link_broken', 'java_patch_overlap', 'security_java']),
  topic('load-order', 'MOD_LIST', 'load order|orden de carga|dependencia|dependencies|missing dependency|dependencias|ordem de carregamento|ordre de chargement|ladereihenfolge|порядок загрузки|加载顺序|缺少依赖', ['missing_dependency', 'require_cycle', 'require_spaced']),
  topic('merger', 'MERGER', 'merger|merge patch|fusionar mods|merge mods|mesclar mods|fusionner des mods|mods zusammenfuhren|объединить моды|合并模组', ['package_file_stale', 'package_file_orphan', 'package_built_for_other_list', 'package_file_differs', 'file_conflict']),
  topic('fixed-copies', 'HEALTH.problems', 'fixed copy|copia corregida|copia local|local copy|copia corrigida|copie locale|lokale kopie|локальная копия|本地副本', ['workshop_copy_stale', 'workshop_copy_renamed', 'compatible_copy_unneeded', 'compatible_copy', 'shadowed_copy', 'workshop_copy_kept']),
  topic('recover-world', 'SAVES', 'lost my save|recover my save|perdi mi partida|recuperar partida|recuperar mi mundo|perdi meu save|recuperer ma sauvegarde|spielstand verloren|пропало сохранение|找回存档'),
  topic('field-map', 'DEVELOPER', 'tilezed|worlded|crear un mapa|hago un mapa|hacer mapas|make a map|map editor|criar um mapa|creer une carte|karte erstellen|создать карту|制作地图'),
  topic('make-a-mod', 'DEVELOPER', 'mi primer mod|crear un mod|make a mod|first mod|criar um mod|creer un mod|mod erstellen|создать мод|制作模组'),
  topic('profiles', 'PROFILES', 'aislar perfil|perfil independiente|independent profile|isolate profile|perfil isolado|profil isole|profil isolieren|изолировать профиль|独立配置'),
  topic('doctor-guides', 'HEALTH', 'guided checks|guided workflows|comprobaciones guiadas|guias paso a paso|verificacoes guiadas|verifications guidees|gefuhrte prufungen|пошаговые проверки|分步检查'),
  topic('servers-mods-sync', 'SERVERS', 'server mods|sync mods|mods del servidor|sincronizar mods|mods do servidor|mods du serveur|server mods synchronisieren|моды сервера|服务器模组'),
  topic('monitor', 'MONITOR', 'crash log|registro de errores|ver errores|log de erros|journal des erreurs|fehlerprotokoll|журнал ошибок|错误日志', ['java_shader_failed', 'java_mod_error', 'java_mod_warn', 'java_patch_failed', 'door_npc', 'translator_text', 'lua_failure', 'learned_issue']),
  topic('health-problems', 'HEALTH.problems', 'problem codes|codigos de problemas|codigos dos problemas|codes des problemes|problemcodes|коды ошибок|问题代码', ['api_missing', 'mod_storage_name', 'security_script', 'missing_mod']),
  topic('whats-new', 'WHATS_NEW', 'what s new|novedades|novidades|nouveautes|neuigkeiten|новости|最新消息', ['updated_since_last_play']),
];

type Symptom = keyof typeof glossary.kinds;
const symptomPages: Record<Symptom, [string, string]> = {
  crash: ['monitor', 'MONITOR'], failed_to_start: ['health-game', 'HEALTH.boot'],
  load: ['health-game', 'HEALTH.boot'], slow: ['health-game', 'HEALTH.performance'],
  freeze: ['monitor', 'MONITOR'], oom: ['health-game', 'HEALTH.memory'], error: ['monitor', 'MONITOR'],
};

const symptoms = (Object.keys(glossary.kinds) as Symptom[]).map(kind => ({
  kind, id: symptomPages[kind][0], destination: symptomPages[kind][1], codes: [] as string[],
  terms: Object.values(glossary.kinds[kind].words).flat().map(fold),
}));

const matches = (q: string, term: string) => /\p{Script=Han}/u.test(term) ? q.includes(term) : (' ' + q + ' ').includes(' ' + term + ' ');

export function matchTopics(q: string) {
  const exact = topics.filter(p => p.codes.some(c => fold(c) === q));
  const selected = exact.length ? exact : topics.filter(p => p.terms.some(term => matches(q, term)));
  const signs = exact.length || q === 'frozen' ? [] : symptoms.filter(p => p.terms.some(term => matches(q, term)));
  return { exact, selected: [...selected, ...signs], signs };
}
