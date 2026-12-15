import { describe, expect, it } from 'vitest';
import { GALLERY_KINDS, MEDIA_KINDS, canRemoveMedia, mediaSize, mediaUse, type MediaFile } from './media';
import { OWN_SOUND_MAX_MS, UI_SOUNDS, dataUrlBytes, ownSounds, setOwnSounds } from './uiSound';
import en from '../locales/en.json';

const file = (over: Partial<MediaFile>): MediaFile => ({ name: 'a.png', path: 'x', bytes: 1, studio_made: true, original: '', added_at: 0, used_by: [], ...over });

describe('the media folder in the settings', () => {
  it('only the Studio’s own unused copies can be removed', () => {
    expect(canRemoveMedia(file({}))).toBe(true);
    expect(canRemoveMedia(file({ used_by: ['background'] }))).toBe(false);
    expect(canRemoveMedia(file({ used_by: ['group:?'] }))).toBe(false);
    expect(canRemoveMedia(file({ studio_made: false }))).toBe(false);
  });
  it('says what uses a file in the player’s words', () => {
    expect(mediaUse('background')).toEqual({ what: 'background', name: '' });
    expect(mediaUse('modules/MOD_LIST')).toEqual({ what: 'module', name: 'MOD_LIST' });
    expect(mediaUse('windows/kind-mod')).toEqual({ what: 'window', name: 'kind-mod' });
    expect(mediaUse('group:My Cars')).toEqual({ what: 'group', name: 'My Cars' });
    expect(mediaUse('group:?')).toEqual({ what: 'group', name: '' });
    expect(mediaUse('sounds/click').what).toBe('sound');
    expect(mediaUse('nope/x').what).toBe('unknown');
  });
  it('sizes read plainly', () => {
    expect(mediaSize(0)).toBe('0 KB');
    expect(mediaSize(10)).toBe('1 KB');
    expect(mediaSize(3 * 1024 * 1024 + 300 * 1024)).toBe('3.3 MB');
    expect(mediaSize(250 * 1024 * 1024)).toBe('250 MB');
    expect(mediaSize(3 * 1024 * 1024 * 1024)).toBe('3.0 GB');
  });
  it('every kind and every sound has its words', () => {
    const m = (en as unknown as { media: Record<string, string> }).media;
    for (const k of MEDIA_KINDS) expect(m[`kind_${k}`] && m[`what_${k}`]).toBeTruthy();
    for (const s of UI_SOUNDS) expect(m[`sound_${s}`]).toBeTruthy();
    expect(GALLERY_KINDS.every((k) => MEDIA_KINDS.includes(k))).toBe(true);
  });
});

describe('the player’s own interface sounds', () => {
  it('reads the bytes of a base64 data URL only', () => {
    expect(Array.from(dataUrlBytes('data:audio/wav;base64,UklGRg==') ?? [])).toEqual([82, 73, 70, 70]);
    expect(dataUrlBytes('data:audio/wav,RIFF')).toBeNull();
    expect(dataUrlBytes('https://example.com/a.wav')).toBeNull();
    expect(dataUrlBytes('data:audio/wav;base64,%%%')).toBeNull();
  });
  it('keeps only known kinds; a kind not listed is the Studio’s again', () => {
    setOwnSounds([
      { kind: 'click', name: 'a.wav', data_url: 'data:audio/wav;base64,UklGRg==' },
      { kind: 'boom', name: 'b.wav', data_url: 'data:audio/wav;base64,UklGRg==' },
    ]);
    expect(ownSounds()).toEqual({ click: 'a.wav' });
    setOwnSounds([]);
    expect(ownSounds()).toEqual({});
  });
  it('plays short', () => {
    expect(OWN_SOUND_MAX_MS).toBeLessThanOrEqual(2000);
  });
});
