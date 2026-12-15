import { describe, expect, it } from 'vitest';
import { symptomOf } from './symptoms';

const cases: [string, ReturnType<typeof symptomOf>][] = [
  ['se me crasheó el juego', 'crash'],
  ['se me crasheo el juego', 'crash'],
  ['crashea', 'crash'],
  ['se me crahseo', 'crash'],
  ['se cierra solo', 'crash'],
  ['se colgó', 'crash'],
  ['the game crashed', 'crash'],
  ['game keeps freezing', 'crash'],
  ['Spiel stürzt ab', 'crash'],
  ['le jeu plante', 'crash'],
  ['o jogo travou', 'crash'],
  ['игра вылетает', 'crash'],
  ['游戏闪退', 'crash'],
  ['no arranca', 'noStart'],
  ['el juego no inicia', 'noStart'],
  ["game won't start", 'noStart'],
  ['doesnt launch', 'noStart'],
  ['Spiel startet nicht', 'noStart'],
  ['le jeu ne se lance pas', 'noStart'],
  ['o jogo não abre', 'noStart'],
  ['игра не запускается', 'noStart'],
  ['游戏无法启动', 'noStart'],
  ['va lento', 'slow'],
  ['el juego va muy lentoo', 'slow'],
  ['low fps', 'slow'],
  ['game lags', 'slow'],
  ['Spiel ruckelt', 'slow'],
  ['le jeu rame', 'slow'],
  ['игра тормозит', 'slow'],
  ['游戏很卡', 'slow'],
  ['un mod no anda', 'modBroken'],
  ['mods no funcionan', 'modBroken'],
  ["mod doesn't work", 'modBroken'],
  ['Mod funktioniert nicht', 'modBroken'],
  ['mod ne marche pas', 'modBroken'],
  ['mod não funciona', 'modBroken'],
  ['мод не работает', 'modBroken'],
  ['模组不工作', 'modBroken'],
];

describe('symptoms typed in the search', () => {
  for (const [q, want] of cases) it(`"${q}" is ${want}`, () => expect(symptomOf(q)).toBe(want));

  it('leaves ordinary searches alone', () => {
    for (const q of ['text size', 'tierra', 'fecha', 'plane', 'Brita', 'letra más grande', 'start screen', 'how can I start', 'la', 'mod list']) expect(symptomOf(q), q).toBeNull();
  });
});
