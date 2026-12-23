import i18next from 'i18next';
import type { VfsConflict } from '../../types';
import { needsChoice } from '../../utils/publishPlan';
import type { Choice } from './EditorPanel';

export const hasGameBase = (c: Pick<VfsConflict, 'base_content'>): boolean =>
  !c.base_content.startsWith('-- vanilla file not present') && !c.base_content.startsWith('-- vanilla file unreadable');

export function choicesFor(c: VfsConflict, dev: boolean): Choice[] {
  const merged = c.auto_ast_output || c.merged_output || '';
  const isDefinition = c.file_type === 'SCRIPT_DEFINITION' || c.file_type === 'TRANSLATION';
  const choices: Choice[] = [];
  const askFirst = needsChoice(c);
  if (merged && !askFirst) {
    choices.push({
      key: 'merged',
      label: isDefinition ? i18next.t('merger.choices.mergeThem') : i18next.t('merger.choices.keepBoth'),
      help: isDefinition ? i18next.t('merger.choices.mergeThemHelp') : i18next.t('merger.choices.keepBothHelp'),
      content: merged,
    });
  }
  for (const mod of c.competing_mods) {
    choices.push({
      key: `mod:${mod.mod_id}`,
      label: i18next.t('merger.choices.only', { mod: mod.mod_name }),
      help: isDefinition ? i18next.t('merger.choices.onlyDefinitionHelp', { mod: mod.mod_name }) : i18next.t('merger.choices.onlyFileHelp', { mod: mod.mod_name }),
      content: mod.content,
    });
  }
  if (merged && askFirst) {
    choices.push({ key: 'merged', label: i18next.t('merger.choices.mergeAnyway'), help: i18next.t('merger.choices.mergeAnywayHelp'), content: merged });
  }
  if (dev && hasGameBase(c)) {
    choices.push({ key: 'vanilla', label: i18next.t('merger.choices.vanilla'), help: i18next.t('merger.choices.vanillaHelp'), content: c.base_content });
  }
  return choices;
}
