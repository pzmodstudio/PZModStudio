import { describe, expect, it } from 'vitest';
import { MUSIC_DEFAULT, currentTrack, loopWindow, musicGain, musicWanted, parseMusic, parseMusicSettings, playlist, stepTrack } from './musicPick';

const manifest = {
  tracks: [
    { id: 'wasteland-dawn', name: 'Grey Morning', file: 'wasteland-dawn.ogg', loop: true, seconds: 30, for: ['menu', 'idle'] },
    { id: 'wasteland-ruins', file: 'wasteland-ruins.ogg', loop: true, seconds: 33.103, for: ['menu', 'loading'] },
    { id: 'wasteland-ashes', file: 'wasteland-ashes.ogg', loop: true, seconds: 48, for: ['background', 'loading'] },
  ],
};

describe('music.json', () => {
  it('reads tracks and drops unsafe ones', () => {
    const got = parseMusic({ tracks: [...manifest.tracks, { id: 'x', file: '../x.ogg', loop: true }, { id: 'y', file: 'y.wav' }, 7] });
    expect(got.map((t) => t.id)).toEqual(['wasteland-dawn', 'wasteland-ruins', 'wasteland-ashes']);
    expect(parseMusic(null)).toEqual([]);
    expect(parseMusic({ tracks: 'no' })).toEqual([]);
  });
});

describe('the soundtrack', () => {
  const tracks = parseMusic(manifest);
  it('every piece has a name, the id when the manifest has none', () => {
    expect(tracks.map((t) => t.name)).toEqual(['Grey Morning', 'wasteland-ruins', 'wasteland-ashes']);
  });
  it('the chosen piece stays; none chosen or gone means the first', () => {
    expect(currentTrack(tracks, null)?.id).toBe('wasteland-dawn');
    expect(currentTrack(tracks, 'wasteland-ashes')?.id).toBe('wasteland-ashes');
    expect(currentTrack(tracks, 'gone')?.id).toBe('wasteland-dawn');
  });
  it('previous and next go round the list', () => {
    expect(stepTrack(tracks, 'wasteland-dawn', 1)).toBe('wasteland-ruins');
    expect(stepTrack(tracks, 'wasteland-ashes', 1)).toBe('wasteland-dawn');
    expect(stepTrack(tracks, 'wasteland-dawn', -1)).toBe('wasteland-ashes');
    expect(stepTrack(tracks, null, 1)).toBe('wasteland-ruins');
  });
  it('only loops play; nothing when there are none', () => {
    const plain = parseMusic({ tracks: [{ id: 'a', file: 'a.ogg', loop: true, seconds: 10 }, { id: 'b', file: 'b.ogg', loop: false }] });
    expect(playlist(plain).map((t) => t.id)).toEqual(['a']);
    expect(currentTrack(parseMusic({ tracks: [{ id: 'b', file: 'b.ogg', loop: false }] }), null)).toBeNull();
    expect(stepTrack([], null, 1)).toBeNull();
  });
});

describe('loop', () => {
  it('ends at the manifest length so codec padding is never heard', () => {
    expect(loopWindow(48.0131, 48)).toEqual({ start: 0, end: 48 });
    expect(loopWindow(30, 0)).toEqual({ start: 0, end: 30 });
    expect(loopWindow(29.9, 30)).toEqual({ start: 0, end: 29.9 });
  });
});

describe('when it plays', () => {
  const on = { on: true, volume: 30, track: null };
  it('off by default', () => {
    expect(parseMusicSettings(null)).toEqual(MUSIC_DEFAULT);
    expect(MUSIC_DEFAULT.on).toBe(false);
    expect(parseMusicSettings('{"on":true,"volume":250}')).toEqual({ on: true, volume: 100, track: null });
    expect(parseMusicSettings('{"track":"porch-light"}').track).toBe('porch-light');
    expect(parseMusicSettings('{"track":"../x"}').track).toBeNull();
    expect(parseMusicSettings('nope')).toEqual(MUSIC_DEFAULT);
  });
  it('only in front and never while the game runs', () => {
    expect(musicWanted(on, true, 'closed')).toBe(true);
    expect(musicWanted(on, true, null)).toBe(true);
    expect(musicWanted(on, false, 'closed')).toBe(false);
    for (const g of ['starting', 'menu', 'ingame']) expect(musicWanted(on, true, g)).toBe(false);
    expect(musicWanted({ on: true, volume: 0, track: null }, true, 'closed')).toBe(false);
    expect(musicWanted(MUSIC_DEFAULT, true, 'closed')).toBe(false);
  });
  it('volume is a curve, silent at zero', () => {
    expect(musicGain(0)).toBe(0);
    expect(musicGain(100)).toBeCloseTo(0.6);
    expect(musicGain(50)).toBeLessThan(0.3);
  });
});
