import { beforeAll, describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import i18next from 'i18next';
import en from '../locales/en.json';
import { CRASH_ACTION, crashCause, installCrashGuard } from './crashGuard';
import { RootErrorBoundary, CrashFallback } from '../components/common/RootErrorBoundary';

const MAIN = import.meta.glob('/src/main.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const LOCALES = import.meta.glob('../locales/*.json', { eager: true, import: 'default' }) as Record<string, { crash?: Record<string, string>; backend: { actions: Record<string, string> } }>;

const rejection = (reason: unknown) => Object.assign(new Event('unhandledrejection'), { reason });
const failure = (error: unknown, message = '') => Object.assign(new Event('error'), { error, message });

describe('nothing uncaught goes unseen', () => {
  const setup = () => {
    const target = new EventTarget();
    const reported: Array<[string, unknown]> = [];
    let clock = 1000;
    const stop = installCrashGuard(target, (action, err) => reported.push([action, err]), () => clock);
    return { target, reported, stop, tick: (ms: number) => (clock += ms) };
  };

  it('reports a rejected promise nobody caught', () => {
    const { target, reported } = setup();
    target.dispatchEvent(rejection(new Error('boom')));
    expect(reported).toHaveLength(1);
    expect(reported[0][0]).toBe(CRASH_ACTION);
    expect((reported[0][1] as Error).message).toBe('boom');
  });

  it('reports a throw nobody caught', () => {
    const { target, reported } = setup();
    target.dispatchEvent(failure(new Error('thrown')));
    expect(reported).toHaveLength(1);
  });

  it('says a text once within a few seconds and again after', () => {
    const { target, reported, tick } = setup();
    target.dispatchEvent(rejection('same'));
    target.dispatchEvent(rejection('same'));
    target.dispatchEvent(rejection('other'));
    expect(reported).toHaveLength(2);
    tick(6000);
    target.dispatchEvent(rejection('same'));
    expect(reported).toHaveLength(3);
  });

  it('leaves the browser’s harmless resize notice alone', () => {
    expect(crashCause(failure(undefined, 'ResizeObserver loop completed with undelivered notifications.'))).toBeNull();
  });

  it('stops listening when told', () => {
    const { target, reported, stop } = setup();
    stop();
    target.dispatchEvent(rejection('late'));
    expect(reported).toEqual([]);
  });
});

describe('the root error boundary', () => {
  beforeAll(async () => {
    await i18next.init({ lng: 'en', resources: { en: { translation: en } } });
  });

  it('turns a failed draw into the failed state', () => {
    expect(RootErrorBoundary.getDerivedStateFromError()).toEqual({ failed: true });
  });

  it('draws its children until something fails, then the calm message with a way to reload', () => {
    const boundary = new RootErrorBoundary({ children: 'the app' });
    expect(boundary.render()).toBe('the app');
    boundary.state = { failed: true };
    const shown = boundary.render() as React.ReactElement;
    expect(shown.type).toBe(CrashFallback);
    const html = renderToStaticMarkup(React.createElement(CrashFallback, { onReload: () => undefined }));
    expect(html).toContain(en.crash.title);
    expect(html).toContain(en.crash.reload);
    expect(html).toContain('role="alert"');
  });

  it('wraps the whole app and installs the guard in main.tsx', () => {
    const main = MAIN['/src/main.tsx'];
    expect(main).toMatch(/<RootErrorBoundary>[\s\S]*<App \/>[\s\S]*<\/RootErrorBoundary>/);
    expect(main).toMatch(/installCrashGuard\(window,\s*reportBackendError\)/);
  });

  for (const [file, locale] of Object.entries(LOCALES)) {
    it(`has its words in ${file.replace(/^.*\//, '')}`, () => {
      expect(Object.keys(locale.crash ?? {}).sort()).toEqual(['body', 'reload', 'title']);
      expect(locale.backend.actions[CRASH_ACTION]).toBeTruthy();
      expect(locale.backend.actions['Showing the app']).toBeTruthy();
    });
  }
});
