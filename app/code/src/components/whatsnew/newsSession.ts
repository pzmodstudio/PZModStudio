import type { WhatsNew, WorkshopItem } from '../../types';

type Mode = 'local' | 'read' | 'retry';

export function newsSession() {
  const views = new Map<string, WhatsNew>();
  const latest = new Map<string, symbol>();
  const save = (key: string, data: WhatsNew) => {
    views.delete(key);
    views.set(key, data);
    const oldest = views.keys().next();
    if (views.size > 3 && !oldest.done) views.delete(oldest.value);
  };
  let details: { key: string; value: Promise<WorkshopItem[]> } | undefined;
  const pending = new Map<string, Promise<WhatsNew | null>>();
  return {
    details(key: string, fetch: (ids: string[]) => Promise<WorkshopItem[]>) {
      if (details?.key === key) return details.value;
      const value = fetch(key.split(',').map(pair => pair.split(':')[0])).catch(error => {
        if (details?.value === value) details = undefined;
        throw error;
      });
      details = { key, value };
      return value;
    },
    peek: (key: string) => views.get(key) ?? null,
    removeLocal(keys: string[], id: string) {
      for (const key of keys) {
        const data = views.get(key);
        if (!data) continue;
        views.set(key, { ...data, items: data.items.filter(item => !item.local || item.workshop_id !== id) });
      }
    },
    async read(key: string, mode: Mode, fetch: (network: boolean) => Promise<WhatsNew | null>) {
      const running = pending.get(key);
      if (running) return running;
      const ticket = Symbol();
      latest.set(key, ticket);
      const call = fetch(mode !== 'local');
      if (mode !== 'local') pending.set(key, call);
      try {
        const data = await call;
        if (latest.get(key) === ticket && data) save(key, data);
        return data;
      } finally {
        if (latest.get(key) === ticket) latest.delete(key);
        if (pending.get(key) === call) pending.delete(key);
      }
    },
  };
}

export const news = newsSession();
