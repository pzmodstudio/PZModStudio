import { describe, expect, it, vi } from 'vitest';
import { GOTO_STEP, GOTO_TIMEOUT, GoToEnv, openFolds, runGoTo } from './goToCore';

type Fake = HTMLElement & { attrs: Map<string, string> };

const node = (over: Partial<Record<string, unknown>> = {}): Fake => {
  const attrs = new Map<string, string>();
  return {
    tagName: 'DIV',
    tabIndex: -1,
    parentElement: null,
    attrs,
    hasAttribute: (k: string) => attrs.has(k),
    setAttribute: (k: string, v: string) => void attrs.set(k, v),
    scrollIntoView: vi.fn(),
    focus: vi.fn(),
    ...over,
  } as unknown as Fake;
};

const envWith = (over: Partial<GoToEnv> = {}) => {
  const env = {
    switchTo: vi.fn(),
    find: vi.fn(() => null),
    findHidden: vi.fn(() => null),
    flash: vi.fn(),
    notFound: vi.fn(),
    reduced: () => false,
    wait: vi.fn(() => Promise.resolve()),
    ...over,
  };
  return env as typeof env & GoToEnv;
};

describe('goTo', () => {
  it('switches the screen and its tab first', async () => {
    const env = envWith();
    await runGoTo({ screen: 'SETTINGS', sub: 'LOOK' }, env);
    expect(env.switchTo).toHaveBeenCalledWith('SETTINGS', 'LOOK');
    expect(env.notFound).not.toHaveBeenCalled();
  });

  it('waits for the target to mount, then centres, lights and focuses it', async () => {
    const row = node();
    let calls = 0;
    const env = envWith({ find: vi.fn(() => (++calls < 4 ? null : row)) });
    const got = await runGoTo({ screen: 'MOD_LIST', target: 'mod:A' }, env);
    expect(got).toBe(row);
    expect(env.wait).toHaveBeenCalledTimes(3);
    expect(row.scrollIntoView).toHaveBeenCalledWith({ block: 'center', inline: 'nearest', behavior: 'smooth' });
    expect(env.flash).toHaveBeenCalledWith(row);
    expect(row.attrs.get('tabindex')).toBe('-1');
    expect(row.focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('keeps a focusable target as it is and scrolls without motion when asked', async () => {
    const button = node({ tabIndex: 0 });
    const env = envWith({ find: () => button, reduced: () => true });
    await runGoTo({ target: 'x' }, env);
    expect(button.attrs.has('tabindex')).toBe(false);
    expect(button.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'auto' }));
  });

  it('accepts a finder for targets without an id', async () => {
    const card = node();
    const env = envWith();
    expect(await runGoTo({ target: () => card }, env)).toBe(card);
    expect(env.find).not.toHaveBeenCalled();
  });

  it('opens what folds the target: the caller once, and closed <details> around it', async () => {
    const details = node({ tagName: 'DETAILS', open: false });
    const hidden = node({ parentElement: details });
    let opened = false;
    const open = vi.fn(() => void (opened = true));
    const env = envWith({ findHidden: () => hidden, find: () => (opened && (details as unknown as HTMLDetailsElement).open ? hidden : null) });
    expect(await runGoTo({ target: 'health.x', open }, env)).toBe(hidden);
    expect(open).toHaveBeenCalledTimes(1);
    expect((details as unknown as HTMLDetailsElement).open).toBe(true);
  });

  it('asks a list to draw an undrawn target until it shows', async () => {
    const row = node();
    let drawn = false;
    const mount = vi.fn(() => void (drawn = true));
    const env = envWith({ mount, find: () => (drawn ? row : null) });
    expect(await runGoTo({ target: 'mod:A' }, env)).toBe(row);
    expect(mount).toHaveBeenCalledWith('mod:A');
    expect(env.notFound).not.toHaveBeenCalled();
  });

  it('says where the target is when it never shows', async () => {
    const env = envWith();
    const req = { screen: 'HEALTH' as const, target: 'gone' };
    expect(await runGoTo(req, env)).toBeNull();
    expect(env.wait).toHaveBeenCalledTimes(GOTO_TIMEOUT / GOTO_STEP);
    expect(env.notFound).toHaveBeenCalledWith(req);
  });

  it('stays silent when quiet, and gives up early with a short timeout', async () => {
    const env = envWith();
    await runGoTo({ target: 'gone', quiet: true, timeoutMs: 100 }, env);
    expect(env.wait).toHaveBeenCalledTimes(2);
    expect(env.notFound).not.toHaveBeenCalled();
  });

  it('drops an older request when a newer one starts', async () => {
    let release: () => void = () => undefined;
    const slow = envWith({ wait: vi.fn(() => new Promise<void>((r) => (release = r))) });
    const first = runGoTo({ target: 'a' }, slow);
    const b = node();
    await runGoTo({ target: 'b' }, envWith({ find: () => b }));
    release();
    expect(await first).toBeNull();
    expect(slow.notFound).not.toHaveBeenCalled();
  });
});

describe('openFolds', () => {
  it('opens every closed <details> up the tree and says so', () => {
    const outer = node({ tagName: 'DETAILS', open: false });
    const inner = node({ tagName: 'DETAILS', open: true, parentElement: outer });
    const el = node({ parentElement: inner });
    expect(openFolds(el)).toBe(true);
    expect((outer as unknown as HTMLDetailsElement).open).toBe(true);
    expect(openFolds(el)).toBe(false);
  });
});
