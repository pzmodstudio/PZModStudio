import type { HealthIssue, HealthReport, ModInfo } from '../../types';
import { issueStateOf } from '../../utils/issueState';
import { draftWords } from './draftWords';

export const cleanDraft = (text: string) => text
  .replace(/\b(?:[a-z]:[\\/](?:users|documents and settings)[\\/]|\/(?:home|Users)\/)[^\\/:\r\n]+(?=[\\/:\r\n]|$)/gi, '[~]')
  .replace(/(?:^|[\s"'])(?:\\\\[^\\\r\n]+\\[^\\\r\n]+|\/(?:home|Users)\/[^/\r\n]+)(?=[\\/]|$)/g, ' [~]')
  .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, '[…]')
  .replace(/\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{1,5})?\b/g, '[…]')
  .replace(/\b7656119\d{10}\b/g, '[…]')
  .replace(/((?:password|passwd|pwd|api[_-]?key|token|authorization|secret|contraseña|senha|пароль|密码)["']?\s*[:=]\s*)[^\r\n]+/gi, '$1[…]')
  .replace(/(https?:\/\/)[^/\s]+@/gi, '$1[…]@');

export const authorFailure = (error: unknown) => {
  const message = String(error);
  if (message.includes('changed after the copy was made')) return 'stale';
  if (message.includes('nothing to suggest')) return 'identical';
  return 'unavailable';
};

export function assistantDraft(
  issue: HealthIssue, report: HealthReport | null, mods: ModInfo[], server: boolean, language: string,
  status: string, evidence: string, description: string, choices: string[],
) {
  const words = draftWords(language);
  const state = issueStateOf(issue);
  const describe = (id: string) => {
    const mod = mods.find((m) => m.mod_id === id);
    if (!mod) return id;
    return [mod.name, id, mod.version && 'v' + mod.version, mod.workshop_id && 'Workshop ' + mod.workshop_id].filter(Boolean).join(' · ');
  };
  const game = report?.judged?.build.version || report?.game_version;
  const lines = [
    'Project Zomboid ' + (game || '?') + ' · PZ Mod Studio · ' + (server ? words.server : words.target),
    words.active + ' · ' + (report?.active_count ?? '?'),
    ...Array.from(new Set([issue.mod_id, ...issue.related])).flatMap((id) => id ? ['• ' + describe(id)] : []),
    '',
    [status, evidence, issue.code].join(' · '),
    description,
    '',
  ];
  if (state === 'handled') lines.push(words.handled);
  else if (state === 'info') lines.push(words.info);
  else if (choices.length) lines.push(words.choices, ...Array.from(new Set(choices)).map((label) => '• ' + label), '');
  lines.push(words.ask);
  return cleanDraft(lines.join('\n'));
}
