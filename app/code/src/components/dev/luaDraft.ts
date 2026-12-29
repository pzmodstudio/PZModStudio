import type { Proposal } from './projectDraft';
export const limit = 16000;

export function blocks(reply: string): string[] {
  const out: string[] = [];
  let open: { char: string; width: number; lua: boolean } | undefined;
  let lines: string[] = [];
  for (const line of reply.replace(/\r\n?/g, '\n').split('\n')) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (!open) {
      if (marker) {
        open = { char: marker[1][0], width: marker[1].length, lua: marker[2].trim().toLowerCase() === 'lua' };
        lines = [];
      }
    } else if (marker && marker[1][0] === open.char && marker[1].length >= open.width && !marker[2].trim()) {
      const text = lines.join('\n');
      if (open.lua && text.trim()) out.push(text);
      open = undefined;
    } else if (open.lua) lines.push(line);
  }
  return out;
}

export const eligible = (code: string) => !!code.trim() && !code.includes('\0') && code.length <= limit;
export type DraftForm = { lua: string; also41: boolean };
export function needsConfirmation(form: DraftForm) {
  return !!form.lua || form.also41;
}
export function acceptDraft<T extends DraftForm>(form: T, code: string, confirmed: boolean): T {
  return eligible(code) && (confirmed || !needsConfirmation(form)) ? { ...form, lua: code, also41: false } : form;
}
export type Check = { code: string; valid: boolean; error?: string };
export const permitted = (lua: string, check?: Check) => !lua.trim() || (eligible(lua) && check?.code === lua && check.valid);

export const draftEditors = new WeakMap<HTMLElement, (code: Proposal) => void>();
