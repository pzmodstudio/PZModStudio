import React, { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import { HelpRef, shownOnScreen } from './HelpSpotlight';
import { ScreenThing, isMatchableTerm, labelsOf, matchTerm, normalizeTerm } from './helpTerms';

/** The help pages' `[text](ui:id)` links in the language shown: normalised text -> id. */
export const HelpLinksContext = createContext<Map<string, string>>(new Map());

/**
 * What the bold words of the help can point at on screen, read again while the help shows (the
 * screen changes under it). Only elements whose label is one of the bold words shown are kept.
 */
const wanted = new Map<string, number>();
let things: ScreenThing<HTMLElement>[] = [];
const subs = new Set<() => void>();
let timer = 0;
let queued = 0;
const RESCAN_MS = 2000;
const CANDIDATES = '[data-help], button, a, [role="tab"], [role="button"], [role="menuitem"], [role="radio"], th, summary, label, input[placeholder]';

const scan = () => {
  queued = 0;
  if (typeof document === 'undefined') return;
  const next: ScreenThing<HTMLElement>[] = [];
  if (wanted.size > 0) {
    for (const el of document.querySelectorAll<HTMLElement>(CANDIDATES)) {
      const labels = labelsOf(el).filter((l) => wanted.has(l));
      if (labels.length === 0 || !shownOnScreen(el)) continue;
      next.push({ id: el.getAttribute('data-help') ?? undefined, el, labels });
    }
  }
  const same = next.length === things.length && next.every((n, i) => n.el === things[i].el && n.id === things[i].id && n.labels.join() === things[i].labels.join());
  if (same) return;
  things = next;
  subs.forEach((f) => f());
};
const queueScan = () => {
  if (queued) return;
  queued = window.setTimeout(scan, 30);
};

const subscribe = (f: () => void) => {
  subs.add(f);
  if (subs.size === 1) timer = window.setInterval(scan, RESCAN_MS);
  return () => {
    subs.delete(f);
    if (subs.size === 0) {
      window.clearInterval(timer);
      things = [];
    }
  };
};

/** A bold word: plain bold, or (when it names something on screen) a reference that points at it. */
export const HelpTerm: React.FC<{ text: string }> = ({ text }) => {
  const links = useContext(HelpLinksContext);
  const norm = normalizeTerm(text);
  const screen = useSyncExternalStore(subscribe, () => things);
  useEffect(() => {
    if (!isMatchableTerm(norm)) return;
    wanted.set(norm, (wanted.get(norm) ?? 0) + 1);
    queueScan();
    return () => {
      const n = (wanted.get(norm) ?? 1) - 1;
      if (n > 0) wanted.set(norm, n);
      else wanted.delete(norm);
    };
  }, [norm]);
  const hit = matchTerm(text, links, screen);
  if (!hit) return <b className="text-slate-100">{text}</b>;
  if (hit.id !== undefined)
    return (
      <HelpRef id={hit.id} auto>
        {text}
      </HelpRef>
    );
  const el = hit.el;
  // The element found, while it is still there; else another with the same label.
  const find = () => (shownOnScreen(el) ? el : (things.find((t) => t.labels.includes(norm) && shownOnScreen(t.el))?.el ?? null));
  return (
    <HelpRef id={`term:${norm}`} find={find} auto>
      {text}
    </HelpRef>
  );
};
