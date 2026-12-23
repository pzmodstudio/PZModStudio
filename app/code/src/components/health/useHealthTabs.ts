import { useEffect, useState } from 'react';
import type { DiagSection } from './DiagnosticsPanels';
import type { HealthTab } from './HealthModule';
import { useHelpReveal } from '../common/helpPlaces';

export const SECTION_TABS: Record<DiagSection, HealthTab[]> = {
  mods: ['problems', 'conflicts', 'security', 'audit', 'modtime'],
  game: ['live', 'performance', 'memory', 'boot', 'frames', 'disk'],
  server: ['server'],
};
export const SECTIONS: DiagSection[] = ['mods', 'game', 'server'];
export const sectionOf = (tab: HealthTab): DiagSection | 'home' => (tab === 'home' ? 'home' : SECTIONS.find((sec) => SECTION_TABS[sec].includes(tab)) ?? 'mods');
const LAST_TAB_KEY = 'pz_diag_last_';

interface HealthTabsInput {
  focusTab: HealthTab | null;
  onFocusTabHandled?: () => void;
  simple: boolean;
}

export const useHealthTabs = ({ focusTab, onFocusTabHandled, simple }: HealthTabsInput) => {
  const [tab, setTab] = useState<HealthTab>(() => focusTab ?? 'home');
  const section = sectionOf(tab);
  const pickTab = (next: HealthTab) => {
    setTab(next);
    const sec = sectionOf(next);
    if (sec === 'home') return;
    try {
      localStorage.setItem(LAST_TAB_KEY + sec, next);
    } catch {
      return;
    }
  };
  const openSection = (sec: DiagSection | 'home') => {
    if (sec === 'home') return pickTab('home');
    let last: HealthTab | null = null;
    try {
      last = localStorage.getItem(LAST_TAB_KEY + sec) as HealthTab | null;
    } catch {
      last = null;
    }
    pickTab(last && SECTION_TABS[sec].includes(last) ? last : SECTION_TABS[sec][0]);
  };
  useHelpReveal('HEALTH', (sub) => pickTab(sub as HealthTab));
  useEffect(() => {
    if (!focusTab) return;
    pickTab(focusTab);
    onFocusTabHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTab]);
  useEffect(() => {
    if (simple && sectionOf(tab) === 'mods' && tab !== 'problems') setTab('problems');
  }, [simple, tab]);

  return { tab, setTab, section, pickTab, openSection };
};
