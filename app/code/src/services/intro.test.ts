import { describe, expect, it } from 'vitest';
import { introSrc, parseIntro } from './intro';

describe('startup media',()=>{
  it('keeps film and music independent',()=>{
    expect(introSrc('audio','legacy')).toBeUndefined();
    expect(introSrc('video','legacy')).toBeUndefined();
    expect(introSrc('video','studio')).toBe('/splash/studio.webm');
    expect(introSrc('audio','run')).toBe('/splash/run.ogg');
    expect(introSrc('video','../test.mp4')).toBeUndefined();
    expect(introSrc('audio','https://example.com/test.mp3')).toBeUndefined();
  });
  it('clamps gain and preserves silence',()=>{
    expect(parseIntro('{"volume":125,"muted":true}')).toMatchObject({volume:100,muted:true});
    expect(parseIntro('{"volume":-5}').volume).toBe(0);
    expect(parseIntro('broken').video).toBe('legacy');
  });
  it('defaults to text and silence without replacing a saved choice', () => {
    expect(parseIntro(null)).toMatchObject({video:'legacy',audio:'legacy',muted:true});
    const custom = { video:'my-film.mp4', audio:'studio', volume:28, muted:false };
    expect(parseIntro(JSON.stringify(custom))).toEqual(custom);
    expect(parseIntro('{"video":"run","audio":"legacy"}')).toMatchObject({video:'run',audio:'legacy',muted:true});
  });
});
