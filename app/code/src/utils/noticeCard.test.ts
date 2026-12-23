import { describe, expect, it } from 'vitest';
import { cardForNotice, cardForPlayerNotice, parseNoticePayload, resolvedEntryOf, splitNoticePlayer } from './noticeCard';
import type { TranslatedErrorCard } from '../types';

const card = (over: Partial<TranslatedErrorCard>): TranslatedErrorCard => ({
  id: 'err_1',
  raw_error: '',
  title: '',
  explanation: '',
  recommended_action: '',
  severity: 'EXCEPTION',
  ...over,
});

describe('parseNoticePayload', () => {
  it('reads what the Link 1.21.3 notice sends', () => {
    expect(parseNoticePayload("monitor:error|11|MainOptions.lua:3020||Conversion = ')'")).toEqual({
      count: 11,
      at: 'MainOptions.lua:3020',
      mod: '',
      message: "Conversion = ')'",
    });
  });

  it('keeps a "|" inside the message', () => {
    expect(parseNoticePayload('monitor:error|1||Some Mod|a | b')?.message).toBe('a | b');
  });

  it('is null for the plain screen an older Link asks for, and for other screens', () => {
    expect(parseNoticePayload('monitor')).toBeNull();
    expect(parseNoticePayload('whats-new')).toBeNull();
    expect(parseNoticePayload('monitor:error|3')).toBeNull();
  });
});

describe('cardForNotice', () => {
  const conversion = card({
    id: 'err_2',
    code: 'translator_text',
    severity: 'WARNING',
    raw_error:
      "WARN : General      f:0> Translator.reportMissingArgumentsFromPastAbuse> Exception thrown java.util.UnknownFormatConversionException: Conversion = ')' at Formatter.parse(null:-1).",
  });
  const other = card({ id: 'err_1', raw_error: 'ERROR: General f:0> 20)).OnTick> Exception thrown', mod_name: 'Some Mod', source_file: 'Tick.lua', line_number: 12 });

  // The Monitor's card for the player's 11 errors of 2026-12-08 at MainOptions.lua:3020.
  const optionText = card({
    id: 'err_7',
    code: 'option_text',
    severity: 'WARNING',
    raw_error: "java.util.UnknownFormatConversionException: Conversion = ')' at Formatter.parse(null:-1).",
    source_file: 'MainOptions.lua',
    line_number: 3020,
    mod_name: 'Viewpoint Interaction Overhaul',
  });
  // The texts of other mods that have a % (the card the player landed on): the same words.
  const theirTexts = { ...conversion, id: 'err_3', mod_name: 'Neat Lockpicking' };

  it('lands on the mod option label card, never on the texts of other mods (the player, 2026-12-08)', () => {
    // Link 1.21.4: the mod of the label is sent.
    const named = parseNoticePayload("monitor:error|11|MainOptions.lua:3020|Viewpoint Interaction Overhaul|Conversion = ')' at Formatter.parse(null:-1).")!;
    expect(cardForNotice([theirTexts, conversion, other, optionText], named)?.id).toBe('err_7');
    // Link 1.21.3 sent no mod: still the label card, by its file and line.
    const bare = parseNoticePayload("monitor:error|11|MainOptions.lua:3020||Conversion = ')'")!;
    expect(cardForNotice([theirTexts, conversion, optionText], bare)?.id).toBe('err_7');
    // The label card naming no mod (its labels did not match one for one) still fits.
    expect(cardForNotice([theirTexts, { ...optionText, mod_name: undefined }], named)?.id).toBe('err_7');
  });

  it('never lands on the texts the game could not format, nor on a card of another mod', () => {
    const named = parseNoticePayload("monitor:error|11|MainOptions.lua:3020|Viewpoint Interaction Overhaul|Conversion = ')'")!;
    // No label card yet: the fallback (one line and the log searched), not someone else's card.
    expect(cardForNotice([theirTexts, conversion], named)).toBeNull();
    expect(cardForNotice([{ ...optionText, mod_name: 'Other Mod' }], named)).toBeNull();
    expect(cardForNotice([conversion], parseNoticePayload("monitor:error|11|MainOptions.lua:3020||Conversion = ')'")!)).toBeNull();
  });

  it('finds a mod error by its file and line, and by the words the card took from the exception', () => {
    expect(cardForNotice([conversion, other], parseNoticePayload('monitor:error|1|Tick.lua:12|Some Mod|attempted index')!)?.id).toBe('err_1');
    const words = card({ id: 'err_5', mod_name: 'Some Mod', explanation: 'attempted index: x of non-table: null' });
    expect(cardForNotice([words], parseNoticePayload('monitor:error|1||Some Mod|attempted index: x of non-table: null')!)?.id).toBe('err_5');
  });

  it('does not take another mod’s card for a file of the same name at another line', () => {
    const elsewhere = card({ id: 'err_9', mod_name: 'Other Mod', source_file: 'Tick.lua', line_number: 80 });
    expect(cardForNotice([elsewhere], parseNoticePayload('monitor:error|1|Tick.lua:12|Some Mod|boom')!)).toBeNull();
  });

  it('is null when nothing fits', () => {
    expect(cardForNotice([other], parseNoticePayload('monitor:error|1|||nothing like it')!)).toBeNull();
    expect(cardForNotice([], parseNoticePayload("monitor:error|1|||Conversion = ')'")!)).toBeNull();
  });
});

describe("player 2's notice", () => {
  const card = (id: string, log?: 'player2'): TranslatedErrorCard =>
    ({ id, severity: 'EXCEPTION', raw_error: 'attempted index: boom of non-table', explanation: '', mod_name: 'Mod', log } as unknown as TranslatedErrorCard);
  const error = { count: 1, at: '', mod: 'Mod', message: 'boom' };
  it('is told apart by its prefix', () => {
    expect(splitNoticePlayer('player2:monitor:error|1|X.lua:4|Mod|boom')).toEqual({ player2: true, payload: 'monitor:error|1|X.lua:4|Mod|boom' });
    expect(splitNoticePlayer('monitor')).toEqual({ player2: false, payload: 'monitor' });
  });
  it("lands on player 2's card, not player 1's same error", () => {
    const cards = [card('p1'), card('p2', 'player2')];
    expect(cardForPlayerNotice(cards, error, true)?.id).toBe('p2');
    expect(cardForPlayerNotice(cards, error, false)?.id).toBe('p1');
    expect(cardForPlayerNotice([card('p1')], error, true)).toBeNull();
  });
});

describe('resolvedEntryOf', () => {
  const tick = card({
    id: 'err_4',
    raw_error: 'ERROR: General f:0> Exception thrown java.lang.RuntimeException: attempted index: boom of non-table: null',
    mod_name: 'Some Mod',
    source_file: 'media/lua/client/Tick.lua',
    line_number: 12,
  });

  it('names the mod, the file and line, and the line the game wrote', () => {
    expect(resolvedEntryOf(tick)).toEqual({ mod: 'Some Mod', place: 'Tick.lua:12', message: tick.raw_error });
  });

  it('takes the place from the line when the card has no file, and leaves out what it lacks', () => {
    expect(resolvedEntryOf(card({ raw_error: ' boom at Other.lua:7 ' }))).toEqual({ mod: '', place: 'Other.lua:7', message: 'boom at Other.lua:7' });
    expect(resolvedEntryOf(card({ raw_error: 'boom', source_file: 'A.lua' })).place).toBe('');
    const fromRust = { ...card({ raw_error: 'boom at Other.lua:7', source_file: 'A.lua' }), line_number: null, mod_name: null } as unknown as TranslatedErrorCard;
    expect(resolvedEntryOf(fromRust)).toEqual({ mod: '', place: 'Other.lua:7', message: 'boom at Other.lua:7' });
  });

  it("round trips: the notice of the card's error lands on that card, and the entry holds the notice's message", () => {
    const entry = resolvedEntryOf(tick);
    const message = 'attempted index: boom of non-table: null';
    const other = card({ id: 'err_5', raw_error: 'ERROR: something else', mod_name: 'Other Mod', source_file: 'Tick.lua', line_number: 12 });
    expect(cardForNotice([other, tick], { count: 1, at: entry.place, mod: entry.mod, message })?.id).toBe('err_4');
    expect(entry.message.includes(message)).toBe(true);
  });
});
