import React, { useState } from 'react';

/**
 * Dragging modules to a new place: rows (`y`) drop above or below, tiles and bar icons (`x`) left or right.
 * `move` decides what a drop means (the column and the bar share one drag); a zone takes a drop on empty room.
 */
export function useModuleDnd(move: (id: string, target: string, after: boolean) => void, onStart?: () => void) {
  const [drag, setDrag] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ id: string; after: boolean } | null>(null);
  const [zone, setZone] = useState<string | null>(null);
  const clear = () => {
    setDrag(null);
    setDrop(null);
    setZone(null);
  };
  const after = (e: React.DragEvent<HTMLElement>, axis: 'x' | 'y') => {
    const r = e.currentTarget.getBoundingClientRect();
    return axis === 'x' ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
  };
  const props = (id: string, movable: boolean, axis: 'x' | 'y') => ({
    draggable: movable,
    onDragStart: (e: React.DragEvent<HTMLElement>) => {
      onStart?.();
      setDrag(id);
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', id);
    },
    onDragEnd: clear,
    onDragOver: (e: React.DragEvent<HTMLElement>) => {
      if (!movable || !drag || drag === id) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      const a = after(e, axis);
      if (zone) setZone(null);
      if (drop?.id !== id || drop.after !== a) setDrop({ id, after: a });
    },
    onDrop: (e: React.DragEvent<HTMLElement>) => {
      e.preventDefault();
      e.stopPropagation();
      if (movable && drag && drag !== id) move(drag, id, after(e, axis));
      clear();
    },
  });
  /** Empty room that takes a drop (`key` names it for its highlight). */
  const zoneProps = (key: string, onDropped: (id: string) => void) => ({
    onDragOver: (e: React.DragEvent<HTMLElement>) => {
      if (!drag) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (zone !== key) setZone(key);
      if (drop) setDrop(null);
    },
    onDragLeave: (e: React.DragEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) setZone(null);
    },
    onDrop: (e: React.DragEvent<HTMLElement>) => {
      e.preventDefault();
      if (drag) onDropped(drag);
      clear();
    },
  });
  /** Where the line goes on `id` while something is dragged over it: null, before (false) or after (true). */
  const edge = (id: string): boolean | null => (drop?.id === id ? drop.after : null);
  return { drag, props, edge, zone, zoneProps };
}
