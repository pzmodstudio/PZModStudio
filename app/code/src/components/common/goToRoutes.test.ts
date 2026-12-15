import { describe, expect, it } from 'vitest';

const RAW = import.meta.glob<string>(['/src/**/*.ts', '/src/**/*.tsx', '!/src/**/*.test.ts'], { query: '?raw', import: 'default', eager: true });

const ALL = Object.entries(RAW).map(([p, text]) => ({ path: p.replace(/^\/src\//, ''), text }));

const usersOf = (pattern: RegExp) => ALL.filter((f) => pattern.test(f.text)).map((f) => f.path).sort();

describe('every in-app redirect goes through goTo', () => {
  it('only the reveal listener and the view switch set the screen in App', () => {
    const app = ALL.find((f) => f.path === 'App.tsx')!;
    const lines = app.text.split(/\r?\n/).filter((l) => /setActiveTab\(/.test(l)).map((l) => l.trim());
    expect(lines).toEqual(['if (screen) setActiveTab(screen);', 'setActiveTab((tab) => tabAfterSwitch(tab, uiMode));']);
  });

  it('no screen is switched by hand outside the modules column', () => {
    expect(usersOf(/\bsetActiveTab\(/).filter((p) => p !== 'App.tsx')).toEqual(['components/layout/StudioSidebar.tsx']);
  });

  it('screens and tabs are revealed only by goTo', () => {
    expect(usersOf(/\brevealHelp\(/)).toEqual(['components/common/goTo.ts']);
  });

  it('nothing scrolls to a target of another place by itself', () => {
    expect(usersOf(/\.scrollIntoView\(/)).toEqual([
      'components/builds/GameBuildsDialog.tsx',
      'components/common/HelpPanel.tsx',
      'components/common/HelpSpotlight.tsx',
      'components/common/goToCore.ts',
      'components/dev/DeveloperModule.tsx',
      'components/hub/HubCardPicker.tsx',
      'components/merger/CodeView.tsx',
      'components/quick/QuickSearch.tsx',
    ]);
  });

  it('the help spotlight is pinned only by the help itself', () => {
    expect(usersOf(/spotlight\.pin\(/)).toEqual(['components/common/HelpPanel.tsx', 'components/common/HelpSpotlight.tsx']);
  });

  it('the Mod List and Diagnostics light their targets through goTo', () => {
    const text = (p: string) => ALL.find((f) => f.path === p)!.text;
    expect(text('components/load_order/LoadOrderModule.tsx')).toMatch(/data-goto=\{`mod:\$\{mod\.mod_id\}`\}/);
    expect(text('components/load_order/LoadOrderModule.tsx')).toMatch(/goTo\(\{ target: `mod:\$\{finalId\}`/);
    expect(text('components/health/HealthModule.tsx')).toMatch(/revealNow\(el\)/);
    expect(text('components/merger/MergerModule.tsx')).toMatch(/goTo\(\{ target: `conflict:/);
  });
});
