import React from 'react';
import { useModeText } from '../../hooks/useModeText';
import { BridgeExplain } from './BridgeExplain';

export type Layout = 'standard' | 'one';

const Option: React.FC<{ on: boolean; pick: () => void; title: string; text: string }> = ({ on, pick, title, text }) => (
  <label className={`flex items-start gap-2 px-2 py-1.5 rounded border cursor-pointer ${on ? 'border-emerald-500 bg-emerald-500/10' : 'border-current/20 hover:bg-current/5'}`}>
    <input type="radio" name="studio-layout" className="mt-0.5" checked={on} onChange={pick} />
    <span>
      <span className="font-semibold">{title}</span>
      <span className="block pz-quiet opacity-80">{text}</span>
    </span>
  </label>
);

export const LayoutChoice: React.FC<{ layout: Layout; setLayout: (l: Layout) => void }> = ({ layout, setLayout }) => {
  const { tm } = useModeText();
  return (
    <section className="flex flex-col gap-1.5">
      <Option on={layout === 'standard'} pick={() => setLayout('standard')} title={tm('layout.standard')} text={tm('layout.standardText')} />
      <Option on={layout === 'one'} pick={() => setLayout('one')} title={tm('layout.oneFolder')} text={tm('layout.oneFolderText')} />
    </section>
  );
};

export const BridgeTick: React.FC<{ on: boolean; set: (on: boolean) => void }> = ({ on, set }) => {
  const { tm } = useModeText();
  return (
    <section className="flex flex-col gap-1.5 border-t border-current/10 pt-2">
      <label className="flex items-start gap-2 cursor-pointer">
        <input type="checkbox" className="mt-0.5" checked={on} onChange={(e) => set(e.target.checked)} />
        <span>
          <span className="font-semibold">{tm('bridge.tick')}</span>
          <span className="block pz-quiet opacity-80">{tm('bridge.tickHint')}</span>
        </span>
      </label>
      {on && <BridgeExplain open={false} />}
    </section>
  );
};
