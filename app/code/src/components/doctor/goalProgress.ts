import type { HealthReport, ModInfo } from '../../types';
import { wikiPage } from '../../wiki/wikiPages';
import { issueStateOf } from '../../utils/issueState';
import { branchKind } from '../builds/gameBuilds';

const labels: Record<string, string[]> = {
  "en": [
    "Choose a goal",
    "I checked this",
    "Check now",
    "Review blockers",
    "Confirmed by you",
    "Start over",
    "Waiting for a complete check of this profile. A clean report alone cannot verify gameplay.",
    "Open",
    "The selected build must be stable on Steam.",
    "The build or mod list changed. Check again before confirming.",
    "Progress could not be saved."
  ],
  "es": [
    "Elegí un objetivo",
    "Ya lo comprobé",
    "Comprobar ahora",
    "Revisar bloqueos",
    "Confirmado por vos",
    "Empezar de nuevo",
    "Falta una revisión completa del perfil. Un informe sin errores por sí solo no confirma que se pueda jugar.",
    "Abrir",
    "Elegí la versión estable de Steam para el diagnóstico.",
    "Cambió la versión o la lista de mods. Volvé a comprobar antes de confirmar.",
    "No se pudo guardar el progreso."
  ],
  "pt-BR": [
    "Escolha um objetivo",
    "Já conferi",
    "Verificar agora",
    "Rever bloqueios",
    "Confirmado por você",
    "Recomeçar",
    "Falta uma análise completa do perfil. Um relatório sem erros não garante que o jogo funcione.",
    "Abrir",
    "Selecione a versão estável do Steam.",
    "A versão ou a lista mudou. Verifique de novo antes de confirmar.",
    "Não foi possível salvar o progresso."
  ],
  "fr": [
    "Choisir un objectif",
    "J’ai vérifié",
    "Vérifier maintenant",
    "Voir les blocages",
    "Confirmé par vous",
    "Recommencer",
    "Une analyse complète du profil est nécessaire. Un rapport sans erreur ne garantit pas le bon fonctionnement en jeu.",
    "Ouvrir",
    "Sélectionnez la version stable de Steam.",
    "La version ou la liste a changé. Vérifiez à nouveau avant de confirmer.",
    "Progression non enregistrée."
  ],
  "de": [
    "Ziel wählen",
    "Habe ich geprüft",
    "Jetzt prüfen",
    "Blockaden ansehen",
    "Von dir bestätigt",
    "Neu beginnen",
    "Eine vollständige Profilprüfung fehlt. Ein fehlerfreier Bericht garantiert keinen erfolgreichen Spielstart.",
    "Öffnen",
    "Wähle die stabile Steam-Version.",
    "Version oder Liste geändert. Vor der Bestätigung erneut prüfen.",
    "Fortschritt konnte nicht gespeichert werden."
  ],
  "ru": [
    "Выберите цель",
    "Проверено мной",
    "Проверить сейчас",
    "Посмотреть препятствия",
    "Вы подтвердили результат",
    "Начать заново",
    "Нужна полная проверка профиля. Отчёт без ошибок ещё не гарантирует работу в игре.",
    "Открыть",
    "Выберите стабильную версию Steam.",
    "Версия или список изменились. Повторите проверку перед подтверждением.",
    "Не удалось сохранить прогресс."
  ],
  "zh-CN": [
    "选择目标",
    "我已核实",
    "立即检查",
    "查看阻塞问题",
    "已由你确认",
    "重新开始",
    "需要完整检查当前配置。报告没有错误也不能保证游戏正常运行。",
    "打开",
    "请选择 Steam 稳定版。",
    "版本或模组列表已变更，请重新检查后再确认。",
    "无法保存进度。"
  ]
};
const links = ['profiles', 'servers', 'monitor', 'monitor', 'mod-list', 'whats-new', 'saves'];

export function goalBook(language: string) {
  const page = wikiPage('doctor-guides', language)!;
  const goals = page.body.split(/^## /m).slice(1).map((s, i) => {
    const [name, ...steps] = s.trim().split(/\n+[123]\. /);
    return { name, steps, link: links[i] };
  });
  return { title: page.title, labels: labels[page.lang] ?? labels.en, goals };
}

export interface Progress {
  goal: number;
  step: number;
  signature: string;
  after: number;
}

export function restoreGoal(value: string | null): Progress | null {
  try {
    const p = JSON.parse(value ?? 'null');
    return p && Number.isInteger(p.goal) && p.goal >= 0 && p.goal < links.length &&
      [0,1,2,3].includes(p.step) && typeof p.signature === 'string' && Number.isSafeInteger(p.after) && p.after >= 0 ? p : null;
  } catch { return null; }
}

export function goalCheck(p: Progress, mods: ModInfo[], report: HealthReport | null, checked: number | null, busy: boolean) {
  const build = report?.judged?.build;
  const signature = JSON.stringify([build?.key, build?.version, report?.game_version,
    mods.filter(m => m.enabled).map(m => [m.mod_id, m.version, m.installed_at, m.load_order_index])]);
  const stable = p.goal !== 0 || (!!build && build.kind === 'steam' && !build.pre_release && branchKind(build.branch) === 'stable' && !!build.version);
  const fresh = !!report && !!report.game_version && !busy && !report.partial && !report.incomplete?.length && !!checked && checked > p.after;
  const blockers = fresh ? report.issues.filter(i => issueStateOf(i) === 'act') : [];
  const changed = signature !== p.signature;
  const step = p.step > 1 && (changed || !fresh || !stable || blockers.length) ? 1 : p.step;
  return { step, changed, blockers, signature, stable, fresh, ready: stable && fresh && !changed && !blockers.length };
}
