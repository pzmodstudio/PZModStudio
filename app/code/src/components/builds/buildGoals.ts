const labels = {
  en: ['Overview', 'Keep playing while Steam updates', 'Try a pre-release', 'Freeze game files', 'Sessions and return', 'Check mods', 'Switch branch', 'Separate saves', 'Versions and folders', 'How it works', 'Manage frozen copies', 'Freeze the stable game before switching branches.'],
  es: ['Resumen', 'Seguir jugando mientras Steam actualiza', 'Probar una versión preliminar', 'Congelar el juego', 'Sesiones y regreso', 'Revisar mods', 'Cambiar de rama', 'Separar partidas', 'Versiones y carpetas', 'Cómo funciona', 'Gestionar copias congeladas', 'Congelá primero el juego estable antes de cambiar de rama.'],
  pt: ['Resumo', 'Continuar jogando enquanto o Steam atualiza', 'Testar uma versão preliminar', 'Congelar o jogo', 'Sessões e retorno', 'Verificar mods', 'Mudar de ramo', 'Separar partidas', 'Versões e pastas', 'Como funciona', 'Gerenciar cópias congeladas', 'Congele a versão estável antes de mudar de ramo.'],
  fr: ['Résumé', 'Continuer à jouer pendant la mise à jour Steam', 'Tester une préversion', 'Figer le jeu', 'Sessions et retour', 'Vérifier les mods', 'Changer de branche', 'Séparer les parties', 'Versions et dossiers', 'Fonctionnement', 'Gérer les copies figées', 'Figez la version stable avant de changer de branche.'],
  de: ['Übersicht', 'Während des Steam-Updates weiterspielen', 'Vorabversion testen', 'Spielversion sichern', 'Sitzungen und Rückkehr', 'Mods prüfen', 'Zweig wechseln', 'Spielstände trennen', 'Versionen und Ordner', 'So funktioniert es', 'Gesicherte Versionen verwalten', 'Sichere vor dem Zweigwechsel die stabile Version.'],
  ru: ['Обзор', 'Играть во время обновления Steam', 'Проверить предварительную версию', 'Заморозить игру', 'Сеансы и возврат', 'Проверить моды', 'Сменить ветку', 'Разделить сохранения', 'Версии и папки', 'Как это работает', 'Управление замороженными копиями', 'Заморозьте стабильную версию перед сменой ветки.'],
  zh: ['概览', 'Steam 更新期间继续游戏', '测试预发布版', '冻结游戏', '会话与回归稳定版', '检查模组', '切换分支', '隔离存档', '版本与文件夹', '工作原理', '管理冻结副本', '请在切换分支前冻结稳定版。'],
} satisfies Record<string, [string, string, string, string, string, string, string, string, string, string, string, string]>;

export const buildGoals = (lang: string) => {
  const [overview, preserve, preview, freeze, sessions, ready, change, data, versions, help, copies, first] = labels[lang.split('-')[0] as keyof typeof labels] ?? labels.en;
  return { overview, preserve, preview, freeze, sessions, ready, switch: change, data, versions, help, copies, first };
};

export const keepSteps = ['freeze', 'sessions'] as const;
export const testSteps = ['ready', 'switch', 'data'] as const;
export type BuildStep = typeof keepSteps[number] | typeof testSteps[number];
export type BuildPage = 'overview' | 'space' | 'steamcmd' | BuildStep;
const pages: BuildPage[] = ['overview', 'space', ...keepSteps, ...testSteps];
export const buildPage = (requested: string, developer: boolean): BuildPage =>
  requested === 'steamcmd' && developer ? 'steamcmd' : pages.find((p) => p === requested) ?? 'overview';
