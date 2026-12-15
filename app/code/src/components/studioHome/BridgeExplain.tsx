import React from 'react';
import { useModeText } from '../../hooks/useModeText';
import { BRIDGE_QUESTIONS } from '../../services/zomboidBridge';
import { MoreDetails } from '../common/MoreDetails';

export const BridgeExplain: React.FC<{ from?: string | null; to?: string | null; open?: boolean }> = ({ from, to, open }) => {
  const { tm, mode, dev } = useModeText();
  return (
    <details className="pz-card border border-slate-800 bg-slate-950/40 px-3 py-2" open={open ?? mode !== 'simple'}>
      <summary className="text-[11px] font-bold text-sky-300 cursor-pointer select-none">{tm('bridge.explainTitle')}</summary>
      <dl className="mt-2 flex flex-col gap-2 text-[11px]">
        {BRIDGE_QUESTIONS.map((q) => (
          <div key={q}>
            <dt className="font-bold text-slate-200">{tm(`bridge.q.${q}`)}</dt>
            <dd className="text-slate-300 leading-relaxed">{tm(`bridge.a.${q}`)}</dd>
          </div>
        ))}
      </dl>
      {from && to && (
        <MoreDetails label={tm('bridge.pathsTitle')}>
          {dev ? tm('bridge.junction', { from, to }) : `${from}  →  ${to}`}
        </MoreDetails>
      )}
    </details>
  );
};
