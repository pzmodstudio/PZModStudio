import { getPins, savePins } from './pins';
import { getSidebarModules, saveSidebarModules } from '../hooks/useSidebarModules';
import { getWorkLayouts } from './layoutStore';
import { layoutIds } from '../utils/workLayouts';
import { migrateModulePins } from '../utils/moduleSplit';

/** Once per start: screens pinned before become modules moved to the bar. */
export const migrateModulePinsNow = () => {
  const out = migrateModulePins(getPins(), getSidebarModules(), layoutIds(getWorkLayouts()));
  if (!out) return;
  saveSidebarModules(out.modules);
  savePins(out.pins);
};
