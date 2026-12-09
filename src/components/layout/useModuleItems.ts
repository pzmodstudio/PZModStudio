import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Activity, Archive, Code2, Download, GitCompare, Globe, HeartPulse, Home, Layers, ListOrdered, Map as MapIcon, Newspaper, Server } from 'lucide-react';
import type { ActiveTab } from '../../types';
import { useDownloads } from '../../services/downloads';
import { isPending } from '../../utils/downloads';

export interface ModuleItem {
  id: ActiveTab;
  label: string;
  icon: React.ElementType;
  badge: number | null;
  badgeColor: string;
  dot: string;
  requiresProfile: boolean;
}

export interface ModuleCounts {
  errorCardCount: number;
  healthErrorCount: number;
  whatsNewCount: number;
}

const RED = { badgeColor: 'bg-red-500/20 text-red-300 border-red-500/40', dot: 'bg-red-400' };
const SKY = { badgeColor: 'bg-sky-500/20 text-sky-300 border-sky-500/40', dot: 'bg-sky-400' };
const NONE = { badgeColor: '', dot: '' };

/** Every screen the modules column can show, with its count; Developer only with "Developer features" on. */
export function useModuleItems({ errorCardCount, healthErrorCount, whatsNewCount }: ModuleCounts): ModuleItem[] {
  const { t } = useTranslation();
  // Items Steam still has to fetch, on the Downloads entry.
  const { view: downloads } = useDownloads();
  const downloadsCount = (downloads?.rows ?? []).filter(isPending).length;
  const [developer, setDeveloper] = useState(() => localStorage.getItem('pz_show_advanced') === 'true');
  useEffect(() => {
    const onChange = (e: Event) => setDeveloper(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener('pzms-advanced-changed', onChange);
    return () => window.removeEventListener('pzms-advanced-changed', onChange);
  }, []);
  const n = (count: number) => (count > 0 ? count : null);
  const row = (id: ActiveTab, label: string, icon: React.ElementType, requiresProfile: boolean, badge: number | null = null, tone = NONE): ModuleItem => ({
    id,
    label,
    icon,
    badge,
    requiresProfile,
    ...tone,
  });
  return [
    row('HOME', t('simple.nav.home'), Home, false),
    row('PROFILES', t('nav.profiles'), Layers, false),
    row('SAVES', t('nav.saves'), Archive, true),
    row('MONITOR', t('nav.monitor'), Activity, true, n(errorCardCount), RED),
    row('MOD_LIST', t('nav.modList'), ListOrdered, true),
    row('WHATS_NEW', t('nav.whatsNew'), Newspaper, true, n(whatsNewCount), SKY),
    row('HEALTH', t('nav.health'), HeartPulse, true, n(healthErrorCount), RED),
    row('BROWSE', t('nav.browse'), Globe, true),
    row('DOWNLOADS', t('nav.downloads'), Download, true, n(downloadsCount), SKY),
    row('MAPS', t('nav.maps'), MapIcon, true),
    row('MERGER', t('nav.merger'), GitCompare, true),
    ...(developer ? [row('DEVELOPER', t('nav.developer'), Code2, true)] : []),
    row('SERVERS', t('nav.servers'), Server, true),
  ];
}
