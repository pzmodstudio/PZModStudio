import React from 'react';
import { useContextMenu } from '../common/ContextMenu';
import { screenMenu } from '../../services/screenMenu';

/**
 * The module screens' area. A right-click nothing inside claimed (rows, cards and fields have
 * their own menus, which stop it) opens the screen's background menu: its look first.
 */
export const ScreenMain: React.FC<{ tab: string; className: string; children: React.ReactNode }> = ({ tab, className, children }) => {
  const showMenu = useContextMenu();
  const backgroundMenu = (e: React.MouseEvent) => {
    // The code editor keeps its own menu.
    if ((e.target as Element).closest?.('.monaco-editor')) return;
    const m = screenMenu(tab, { x: e.clientX, y: e.clientY });
    showMenu(e, m.items, m.subject);
  };
  return (
    <main key={tab} data-menu-subject="background" data-look-tab={tab} className={`${className} pz-enter-fade`} onContextMenu={(e) => backgroundMenu(e)}>
      {children}
    </main>
  );
};
