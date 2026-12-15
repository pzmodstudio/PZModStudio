import { GROUPS, SHORTCUTS, comboText } from '../../utils/shortcuts';

/** The help page made from the shortcut list (one source: utils/shortcuts.ts). */
export const SHORTCUTS_PAGE = 'shortcuts';

type T = (key: string) => string;

/** Markdown the help column shows; without the title for Settings. */
export const shortcutsMarkdown = (t: T, title = true): string => {
  const out: string[] = title ? [`# ${t('shortcuts.title')}`, '', t('shortcuts.intro')] : [t('shortcuts.intro')];
  for (const group of GROUPS) {
    const items = SHORTCUTS.filter((s) => s.group === group);
    if (items.length === 0) continue;
    out.push('', `## ${t(`shortcuts.group.${group}`)}`, '');
    for (const s of items) out.push(`- ${s.keys.map((c) => `\`${comboText(t, c)}\``).join(' / ')}: ${t(`shortcuts.item.${s.id}`)}`);
  }
  return out.join('\n');
};
