import { describe, expect, it } from 'vitest';

const RAW = import.meta.glob<string>(['/src/components/load_order/ModListRow.tsx', '/src/components/load_order/LoadOrderModule.tsx', '/src/hooks/useStableActions.ts'], { query: '?raw', import: 'default', eager: true });
const text = (file: string) => Object.entries(RAW).find(([p]) => p.endsWith(file))![1];

const rowElement = (source: string) => {
  const start = source.indexOf('<ModListRow');
  return source.slice(start, source.indexOf('/>', start));
};

describe('the Mod List row stays memoisable', () => {
  it('is a memo component', () => {
    expect(text('ModListRow.tsx')).toMatch(/export const ModListRow = memo\(/);
  });

  it('receives every handler through one stable actions object', () => {
    const element = rowElement(text('LoadOrderModule.tsx'));
    expect(element).toContain('actions={rowActions}');
    expect(element).toContain('shared={rowShared}');
    expect(element).not.toMatch(/=\{\s*\(/);
    expect(element).not.toMatch(/=\{\[/);
    expect(element).not.toMatch(/\.filter\(|\.map\(/);
  });

  it('builds that object once and reads the latest handlers through a ref', () => {
    expect(text('LoadOrderModule.tsx')).toMatch(/const rowActions = useStableActions<RowActions>\(/);
    const hook = text('useStableActions.ts');
    expect(hook).toContain('useMemo(');
    expect(hook).toContain('ref.current[k]');
  });
});
