import React, { useEffect, useRef, useState } from 'react';
import type { ModInfo } from '../../types';

export const useRowPicking = (filteredMods: ModInfo[], selectedModId: string | null, setSelectedModId: (id: string) => void, activeProfileId: string | null) => {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const anchor = useRef<string | null>(null);
  const pickRow = (e: React.MouseEvent, id: string) => {
    if (e.ctrlKey || e.metaKey) {
      setPicked((prev) => {
        const next = new Set(prev.size > 0 ? prev : selectedModId ? [selectedModId] : []);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      anchor.current = id;
    } else if (e.shiftKey && anchor.current) {
      const ids = filteredMods.map((m) => m.mod_id);
      const a = ids.indexOf(anchor.current);
      const b = ids.indexOf(id);
      if (a >= 0 && b >= 0) setPicked(new Set(ids.slice(Math.min(a, b), Math.max(a, b) + 1)));
    } else {
      setPicked(new Set());
      anchor.current = id;
    }
    setSelectedModId(id);
  };
  useEffect(() => setPicked(new Set()), [activeProfileId]);
  return { picked, setPicked, pickRow };
};
