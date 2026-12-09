import React from 'react';
import type { DeviceFrame } from '../../theme/deviceFrames';
import '../../theme/devices.css';

/** The forged-iron corner scroll of the Occult mirror (from the kit's oc ornaments, simplified). */
const Scroll: React.FC<{ className: string }> = ({ className }) => (
  <svg className={className} width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
    <path d="M6 40C6 22 14 10 30 6c8-2 12 4 8 8-3 3-8 1-7-3" fill="none" stroke="#0d0a12" strokeWidth="6" strokeLinecap="round" />
    <path d="M6 40C6 22 14 10 30 6c8-2 12 4 8 8-3 3-8 1-7-3" fill="none" stroke="#6b6378" strokeWidth="3.4" strokeLinecap="round" />
    <path d="M7 38C8 24 15 13 29 8" fill="none" stroke="#b9a9d6" strokeOpacity=".35" strokeWidth="1" />
    <circle cx="6" cy="40" r="4" fill="#3a3346" stroke="#0d0a12" strokeWidth="2" />
  </svg>
);

/** The Doctor's quill, writing by itself on the parchment. */
const Quill: React.FC = () => (
  <svg className="dv-p-quill" viewBox="0 0 34 54" aria-hidden="true">
    <path d="M30 2C18 8 10 22 8 40l3 1C15 26 22 14 30 2Z" fill="#efe6d2" stroke="#3b2412" strokeWidth="1.2" />
    <path d="M30 2C22 14 15 26 11 41" fill="none" stroke="#7a6a52" strokeWidth=".8" />
    <path d="M8 40l-2 10 4-8" fill="#2b1a0c" stroke="#2b1a0c" strokeWidth="1" strokeLinejoin="round" />
  </svg>
);

/**
 * The pieces a device frame carries beyond its case: knobs, rivets, nails, a dial, a strap, an
 * antenna, iron scrolls, a quill. Decoration only: hidden from screen readers, no pointer events.
 */
export const DeviceDeco: React.FC<{ frame: DeviceFrame }> = ({ frame }) => {
  let parts: React.ReactNode = null;
  switch (frame) {
    case 'tv':
      parts = (
        <>
          <span className="dv-tv-grille" />
          <span className="dv-tv-plate">KNOX·TV</span>
          <span className="dv-knob dv-tv-k1" />
          <span className="dv-knob dv-tv-k2" />
        </>
      );
      break;
    case 'crate':
      parts = (
        <>
          <span className="dv-crate-antenna" />
          <span className="dv-crate-stencil">FIELD SET · 7</span>
          <span className="dv-nail dv-crate-n1" />
          <span className="dv-nail dv-crate-n2" />
          <span className="dv-nail dv-crate-n3" />
          <span className="dv-nail dv-crate-n4" />
          <span className="dv-crate-dial" />
          <span className="dv-knob dv-crate-knob" />
        </>
      );
      break;
    case 'metal':
      parts = (
        <>
          {[1, 2, 3, 4, 5].map((n) => (
            <span key={n} className={`dv-rivet dv-m-r${n}`} />
          ))}
          <span className="dv-m-plate">LAB-04</span>
          <span className="dv-m-led" />
        </>
      );
      break;
    case 'tableradio':
      parts = (
        <>
          <span className="dv-tr-dial" />
          <span className="dv-knob dv-tr-k1" />
          <span className="dv-knob dv-tr-k2" />
        </>
      );
      break;
    case 'terminal':
      parts = (
        <>
          <span className="dv-t-strap" />
          <span className="dv-t-buckle" />
          <span className="dv-t-stencil">TERM-7</span>
          <span className="dv-rivet dv-t-s1" />
          <span className="dv-rivet dv-t-s2" />
        </>
      );
      break;
    case 'mirror':
      parts = (
        <>
          <Scroll className="dv-o-c1" />
          <Scroll className="dv-o-c2" />
          <Scroll className="dv-o-c3" />
          <Scroll className="dv-o-c4" />
          <span className="dv-o-gem" />
        </>
      );
      break;
    case 'parchment':
      parts = (
        <>
          <Quill />
          <span className="dv-p-ink" />
        </>
      );
      break;
  }
  return (
    <span className="pz-dv" aria-hidden="true">
      {parts}
    </span>
  );
};
