import { expect, it } from 'vitest';
import { readerMedia, steamItemId } from './steamReader';

it('accepts Workshop IDs and unambiguous public Steam links', () => {
  expect(steamItemId(' 42 ')).toBe('42');
  const link = 'https://steamcommunity.com/sharedfiles/filedetails/?id=42';
  expect(steamItemId(link + '&l=english')).toBe('42');
  for (const bad of [link + '&id=7',link.replace('.com','.com.invalid'),link.replace('https','http'),link.replace('42','file:///test'), '0', 'javascript:void(0)']) expect(steamItemId(bad)).toBeNull();
});

it('only embeds trusted media and validates video ids', () => {
  const picture = 'https://clan.akamai.steamstatic.com/images/123/name.png';
  const youtube = 'https://www.youtube.com/watch?v=';
  expect(readerMedia([picture, picture.replace('.com','.com.invalid'), youtube+'short', youtube+'a12345678_B','file:///tmp','https://127.0.0.1/'])).toEqual({images:[picture], videos:['a12345678_B']});
});
