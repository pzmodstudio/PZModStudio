import React, { useEffect, useRef, useState } from 'react';
import { Move } from 'lucide-react';
import { MeetingFrom, MeetingRoom, MeetingSizes, meetingKey, meetingSizes } from '../../utils/meetingGrip';

interface Props {
  from: () => MeetingFrom;
  room: () => MeetingRoom;
  apply: (sizes: MeetingSizes) => void;
  onReset: () => void;
  label: string;
  title: string;
  className?: string;
}

interface Drag {
  id: number;
  x: number;
  y: number;
  from: MeetingFrom;
}

export const MeetingGrip: React.FC<Props> = ({ from, room, apply, onReset, label, title, className = '' }) => {
  const latest = useRef({ room, apply });
  latest.current = { room, apply };
  const [drag, setDrag] = useState<Drag | null>(null);
  const move = (dx: number, dy: number, start: MeetingFrom) => latest.current.apply(meetingSizes(start, dx, dy, latest.current.room()));

  useEffect(() => {
    if (!drag) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== drag.id) return;
      e.preventDefault();
      move(e.clientX - drag.x, e.clientY - drag.y, drag.from);
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId === drag.id) setDrag(null);
    };
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = 'move';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag]);

  const active = drag !== null;
  return (
    <div
      role="slider"
      aria-label={label}
      aria-valuetext={label}
      title={title}
      tabIndex={0}
      data-part="meeting-grip"
      data-dragging={active || undefined}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.focus();
        setDrag({ id: e.pointerId, x: e.clientX, y: e.clientY, from: from() });
      }}
      onLostPointerCapture={(e) => drag && e.pointerId === drag.id && setDrag(null)}
      onDragStart={(e) => e.preventDefault()}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        const step = meetingKey(e.key, e.shiftKey ? 72 : 24);
        if (step) {
          e.preventDefault();
          move(step[0], step[1], from());
        } else if (e.key === 'Enter' || e.key === 'Home') {
          e.preventDefault();
          onReset();
        }
      }}
      className={`pz-meeting-grip z-30 w-6 h-6 rounded-full grid place-items-center cursor-move touch-none select-none outline-none border-2 shadow-md shadow-black/50 transition-colors before:absolute before:-inset-2 before:content-[''] focus-visible:ring-2 focus-visible:ring-emerald-400 ${
        active ? 'bg-emerald-500 border-emerald-200 text-white scale-110' : 'bg-slate-800 border-slate-500 text-slate-200 hover:bg-emerald-600 hover:text-white'
      } ${className}`}
    >
      <Move className="w-3.5 h-3.5 pointer-events-none" aria-hidden="true" />
    </div>
  );
};
