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
  const own = SYNONYMS[lang] ?? {};
  const base = lang === 'en' ? {} : SYNONYMS.en;
  return [...(own[word] ?? []), ...(base[word] ?? [])].filter(Boolean);
};
