const STOP_LISTS = [
  'a an the of to in on at for by with my me i is it its how where what which can do want change set make put find option options setting settings more please',
  'el la los las lo un una unos unas de del al en y o u para por con mi mis me se le es esta hay como donde que quiero queres cambiar cambio cambiarle poner hacer buscar opcion opciones ajuste ajustes mas porfa',
  'der die das den dem des ein eine einen einem und oder zu zum zur im in auf an fur mit mein meine ich ist es wie wo was will mochte andern einstellen option optionen einstellung einstellungen mehr bitte',
  'le la les l un une des de du d au aux et ou en a pour par avec mon ma mes je j est c ce comment quoi veux changer mettre option options reglage reglages plus',
  'o a os as um uma de do da dos das no na nos nas em e ou para por com meu minha eu e como onde que quero mudar alterar colocar opcao opcoes ajuste ajustes configurar mais',
  'в во на и или для с со мой моя мне я это как где что хочу изменить поменять сделать настройка настройки опция больше',
];

export const STOP_WORDS: ReadonlySet<string> = new Set(STOP_LISTS.flatMap((l) => l.split(' ')));

export const meaningful = (toks: string[]): string[] => {
  const kept = toks.filter((w) => !STOP_WORDS.has(w));
  return kept.length ? kept : toks;
};

const HAN = /\p{Script=Han}/u;

export const hanContains = (q: string, texts: string[]): boolean => HAN.test(q) && texts.some((t) => t.length >= 2 && q.includes(t));
