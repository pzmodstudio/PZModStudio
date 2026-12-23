import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import i18next from './index';
import { backendText, cardText, issueText, plainIssueText } from './backendText';

describe('backendText', () => {
  beforeAll(async () => {
    await i18next.changeLanguage('es');
  });
  afterAll(async () => {
    await i18next.changeLanguage('en');
  });

  it('says a known code in the locale, with its values', () => {
    expect(issueText({ code: 'dependency_after', params: { mod: 'A', dep: 'B' }, message: 'A requires B, but B loads after it' })).toBe(
      'A requiere B, pero B carga después',
    );
  });

  it('says a finding learned on this PC with the Monitor card it came from, in the locale', () => {
    const params = {
      mod: 'Viewpoint - Light Fix', seen: '7', on: '11', last: '2026-11-16', what: 'Viewpoint - Light Fix switched itself off', evidence: '',
      cardCode: 'java_mod_turned_off', cardParams: JSON.stringify({ mod: 'Viewpoint - Light Fix', tag: 'ViewpointHeadlightPlacement', what: 'Disabled' }),
    };
    const text = issueText({ code: 'learned_issue', params, message: 'english' });
    expect(text).toContain('Aprendido en esta PC: Viewpoint - Light Fix dio el mismo error en 7 de 11 partidas tuyas');
    expect(text).not.toContain('switched itself off');
    // card values that do not parse leave the English title
    expect(issueText({ code: 'learned_issue', params: { ...params, cardParams: '{' }, message: 'english' })).toContain('Aprendido en esta PC');
  });

  it('picks the variant and fills phrases, including one inside another', () => {
    const params = {
      package: 'P', sep: '',
      missingN: '6', missingList: 'A, B, C, D', missingMoreN: '2', missingMoreKey: 'more_missing', missingKey: 'pkg_missing_other',
      extraN: '0', extraList: '', extraMoreN: '0', extraMoreKey: '', extraKey: '',
    };
    const text = issueText({ code: 'package_built_for_other_list', params, message: 'english' });
    expect(text).toContain('P se armó con otra lista: 6 mods están activados en este perfil y el paquete nunca los vio (A, B, C, D, y 2 más). Un paquete');
  });

  it('says the texts the game could not format as one card, with the keys, how many more and whose they are', () => {
    const card = {
      code: 'translator_text',
      params: { variant: 'many', count: '13', keys: 'Sandbox_A, Sandbox_B', more: '11', moreKey: 'and_more', mod: 'Neat Lockpicking', whoseKey: 'text_whose_mod_many' },
      title: 'english', explanation: 'english', recommended_action: 'english',
    };
    expect(cardText(card, 'title')).toBe('13 textos tienen un % que el juego no puede formatear');
    expect(cardText(card, 'explanation')).toContain('Los textos: Sandbox_A, Sandbox_B y 11 más. Están en los archivos de traducción de Neat Lockpicking.');
    const one = { ...card, params: { variant: '', count: '1', keys: 'Sandbox_A', more: '', moreKey: '', mod: '', whoseKey: 'text_whose_none_one' } };
    expect(cardText(one, 'explanation')).toContain('El texto: Sandbox_A. El Studio no lo encontró en los textos de los mods que tenés activados; puede ser del propio juego.');
  });

  it('says a Lua failure of a mod in plain words, with where and the words of the game', () => {
    const card = {
      code: 'mod_named_exception',
      params: { mod: 'Radio Voices', variant: 'lua', luaKey: 'lua_index', luaLongKey: 'lua_index_long', name: 'getId', place: 'RadioVoices.lua:1463', placeKey: 'lua_place', given: '', givenKey: 'lua_given_value', words: 'java.lang.RuntimeException: attempted index: getId of non-table: null' },
      title: 'english', explanation: 'english', recommended_action: 'english',
    };
    expect(cardText(card, 'title')).toBe('Radio Voices: usó getId de algo que no existe');
    expect(cardText(card, 'explanation')).toBe(
      'Radio Voices pidió getId de algo que no existe (nil), en RadioVoices.lua:1463. Lo que estaba haciendo en ese momento se cortó; el juego siguió. Lo que dijo el juego: java.lang.RuntimeException: attempted index: getId of non-table: null',
    );
    const call = { ...card, params: { ...card.params, luaKey: 'lua_no_impl', luaLongKey: 'lua_no_impl_long', name: 'getWeaponType', given: 'ComboItem', givenKey: 'lua_given', place: '', placeKey: '' } };
    expect(cardText(call, 'explanation')).toContain('Radio Voices llamó a getWeaponType del juego con un ComboItem, que esa función no acepta: o el mod le pasó algo equivocado, o la función cambió en una actualización del juego. Lo que');
  });

  it('says a call of nil as made inside the function the game names, with where', () => {
    const card = {
      code: 'mod_named_exception',
      params: { mod: 'Some Mod', variant: 'lua', luaKey: 'lua_call_in', luaLongKey: 'lua_call_in_long', name: 'tick', place: '', placeKey: '', at: 'SM_CarVolume.lua:54', atKey: 'lua_at', given: '', givenKey: 'lua_given_value', words: 'java.lang.RuntimeException: Object tried to call nil in tick' },
      title: 'english', explanation: 'english', recommended_action: 'english',
    };
    expect(cardText(card, 'title')).toBe('Some Mod: llamó a algo que no existe, dentro de tick');
    expect(cardText(card, 'explanation')).toBe(
      'Some Mod llamó a una función o método que no existe (nil) dentro de tick (SM_CarVolume.lua:54): la línea dice cuál llamada; lo usual es una función que una actualización cambió de nombre o quitó, o una de un mod que no está cargado. Lo que estaba haciendo en ese momento se cortó; el juego siguió. Lo que dijo el juego: java.lang.RuntimeException: Object tried to call nil in tick',
    );
    // A failure no mod is named for: one card with the count, and what the Vanilla label hides.
    const unnamed = {
      code: 'lua_failure',
      params: {
        luaKey: 'lua_call_in', luaLongKey: 'lua_call_in_long', name: 'pcall', place: '', placeKey: '', at: 'roomtones.lua:51', atKey: 'lua_at', given: '', givenKey: 'lua_given_value',
        words: 'java.lang.RuntimeException: Object tried to call nil in pcall', times: '1290', timesKey: 'lua_times', file: 'roomtones.lua', vanilla: '', vanillaKey: 'lua_vanilla_map', mislabelled: 'map',
      },
      title: 'english', explanation: 'english', recommended_action: 'english',
    };
    expect(cardText(unnamed, 'title')).toBe('Un script llamó a algo que no existe, dentro de pcall');
    expect(cardText(unnamed, 'explanation')).toContain('dentro de pcall (roomtones.lua:51): la línea dice cuál llamada;');
    expect(cardText(unnamed, 'explanation')).toContain(', 1290 veces en esta sesión. Ningún mod aparece nombrado en su línea ni en el marco donde falló: el juego lo marca como Vanilla con el nombre roomtones.lua, un archivo de mapa, pero con ese nombre muestra código que un mod corre o arma');
    expect(cardText({ ...unnamed, params: { ...unnamed.params, times: '1', timesKey: 'lua_once', vanillaKey: '' } }, 'explanation')).toContain(', una vez en esta sesión. Ningún mod aparece nombrado en su línea ni en el marco donde falló. Lo que');
    // A card learned before keeps its old key and reads right too.
    expect(cardText({ ...card, params: { ...card.params, luaKey: 'lua_call' } }, 'title')).toBe('Some Mod: llamó a algo que no existe, dentro de tick');
  });

  it('says an error labelled Vanilla under the mod that called it, and a Java object as not nil', () => {
    const stack = {
      code: 'mod_named_exception',
      params: { mod: 'Claude Agent', variant: 'stack', file: 'roomtones.lua', fileKey: 'stack_file', ownKey: 'stack_own', own: '', words: 'Expected a table', short: 'Expected a table' },
      title: 'english', explanation: 'english', recommended_action: 'english',
    };
    expect(cardText(stack, 'title')).toBe('Claude Agent: falló código que llamó (Expected a table)');
    expect(cardText(stack, 'explanation')).toContain('Vanilla (roomtones.lua), pero el primer mod de su pila es Claude Agent');
    expect(cardText(stack, 'explanation')).toContain('este código sea de Claude Agent.');
    const java = {
      code: 'lua_failure',
      params: { luaKey: 'lua_index_java', luaLongKey: 'lua_index_java_long', name: 'getClass', given: 'GenericDefaultState', givenKey: '', place: 'x.lua:4', placeKey: 'lua_place', words: 'w', times: '1', timesKey: 'lua_once', vanillaKey: '', file: '' },
      title: 'english', explanation: 'english', recommended_action: 'english',
    };
    expect(cardText(java, 'explanation')).toContain('pidió getClass de un objeto de Java (GenericDefaultState)');
    expect(cardText(java, 'explanation')).not.toContain('(nil)');
  });

  it('says the mod option labels with a % as the card of the player of 2026-12-08', () => {
    const card = {
      code: 'option_text',
      params: {
        variant: 'one', count: '11', seen: "9 x Conversion = ')', 2 x o != zombie.debug.LogSeverity", where: 'MainOptions.lua:3020',
        mod: 'Viewpoint Interaction Overhaul', labelCount: '11', labels: '"Look panel size (%)" (VIO_Options.lua:194)', more: '10', moreKey: 'and_more',
      },
      title: 'english', explanation: 'english', recommended_action: 'english',
    };
    expect(cardText(card, 'title')).toBe('Viewpoint Interaction Overhaul: etiquetas de opciones con un % que el juego no puede formatear');
    expect(cardText(card, 'explanation')).toContain('Viewpoint Interaction Overhaul da 11 etiquetas como texto plano con un % suelto ("Look panel size (%)" (VIO_Options.lua:194) y 10 más). Cada una hizo fallar al juego en MainOptions.lua:3020');
    expect(cardText(card, 'action')).toContain('escribir %% por cada signo de porcentaje');
    const none = { ...card, params: { ...card.params, variant: 'none', mod: '', labels: '', more: '', moreKey: '' } };
    expect(cardText(none, 'title')).toBe('11 errores de una etiqueta de opciones de un mod con un % (sin mod nombrado)');
  });

  it('says ZombieBuddy could not start a Java mod, naming the mod', () => {
    const card = { code: 'java_mod_error', params: { mod: 'Viewpoint', variant: 'zb_main' }, title: 'english', explanation: 'english', recommended_action: 'english' };
    expect(cardText(card, 'title')).toBe('ZombieBuddy no pudo correr el código de arranque de Viewpoint');
    expect(cardText(card, 'action')).toContain('En un servidor dedicado no hay nada que hacer.');
  });

  it('says a call the build does not have by name, with where, how many more and what the log adds', () => {
    const params = {
      mod: 'TV Remote', count: '2', names: ':Is(, getFoo(', moreNames: '', moreNamesKey: '', file: '42/media/lua/server/RemoteSpawn.lua', line: '353',
      more: '2', moreKey: 'and_more_places', variant: '', exceptions: '20', tailKey: 'api_tail_errors',
    };
    expect(issueText({ code: 'api_missing', params, message: 'english' })).toBe(
      'TV Remote llama a 2 cosas que esta versión del juego no tiene, por nombre: :Is(, getFoo( (42/media/lua/server/RemoteSpawn.lua:353 y 2 lugares más). Si ese código se ejecuta, falla ahí; un mod que falla en cada cuadro llena el log. La revisión va solo por nombre: un nombre armado mientras el juego corre no se ve. El log de la última sesión tiene 20 errores de este mod: el Monitor los muestra. No hay nada que apretar: lo tiene que actualizar su autor; el Studio no puede arreglarlo, y el Monitor te avisa si falla mientras jugás.',
    );
    const one = { ...params, count: '7', names: ':a(, :b(, :c(, :d(, :e(', moreNames: '2', moreNamesKey: 'api_more_names', more: '', moreKey: '', variant: 'one', tailKey: 'api_tail_java' };
    expect(issueText({ code: 'api_missing', params: one, message: 'english' })).toBe(
      'TV Remote llama a algo que esta versión del juego no tiene, por nombre: :a(, :b(, :c(, :d(, :e( y 2 más (42/media/lua/server/RemoteSpawn.lua:353). Si ese código se ejecuta, falla ahí; un mod que falla en cada cuadro llena el log. La revisión va solo por nombre: un nombre armado mientras el juego corre no se ve. Este mod trae Java, que puede darle a Lua nombres que esta revisión no ve: puede que no sea nada. No hay nada que hacer salvo que veas fallar este mod en el juego.',
    );
  });

  it('joins a list with the locale word and keeps a raw value when its phrase is empty', () => {
    const text = backendText('health', 'translation_conflict', {
      template: 'translation', losers: 'A', winner: 'B', lang: 'ES', category: 'ItemName',
      what: 'ItemName_Axe', whatKey: '', n: '1', named: 'ItemName_Axe', ellipsis: '',
      exName: 'ItemName_Axe', exValuesVs: '"Hacha" (A)\u001f"Hachuela" (B)', exampleKey: 'tr_example', settledKey: '',
    }, 'english');
    expect(text).toBe(
      'A y B nombran ItemName_Axe de forma distinta en ES (ItemName). ItemName_Axe es "Hacha" (A) contra "Hachuela" (B). El juego lee las traducciones de todos los mods y se queda con la última cargada, así que hoy se ven las palabras de B.',
    );
  });

  it('keeps the English text for a code the locale does not know, and in English', async () => {
    expect(issueText({ code: 'something_new', params: { mod: 'A' }, message: 'english' })).toBe('english');
    await i18next.changeLanguage('en');
    expect(issueText({ code: 'dependency_after', params: { mod: 'A', dep: 'B' }, message: 'rust words' })).toBe('rust words');
    await i18next.changeLanguage('es');
  });

  it('picks the plural form from a count Rust sends as text', () => {
    const programs = (count: string) => issueText({ code: 'security_executable', params: { mod: 'Gear', count, files: 'a.exe', more: '' }, message: 'english' });
    expect(programs('1')).toContain('Gear trae 1 archivo de programa: a.exe.');
    expect(programs('3')).toContain('Gear trae 3 archivos de programa: a.exe.');
    const errors = (count: string) => cardText({ code: 'option_text', params: { variant: 'none', count, seen: '', where: 'MainOptions.lua' }, title: 'english', explanation: 'english', recommended_action: 'english' }, 'title');
    expect(errors('1')).toBe('1 error de una etiqueta de opciones de un mod con un % (sin mod nombrado)');
    expect(errors('4')).toBe('4 errores de una etiqueta de opciones de un mod con un % (sin mod nombrado)');
  });

  it('follows the plural rules of the language, not only singular and plural', async () => {
    await i18next.changeLanguage('ru');
    const programs = (count: string) => issueText({ code: 'security_executable', params: { mod: 'Gear', count, files: 'a.exe', more: '' }, message: 'english' });
    expect(programs('21')).toContain('21 программный файл:');
    expect(programs('3')).toContain('3 программных файла:');
    expect(programs('11')).toContain('11 программных файлов:');
    await i18next.changeLanguage('es');
  });

  it('keeps a plain text with a count that is not a number, and the English of a plural text', () => {
    const params = { winner: 'A', count: 'a few', owner: 'B', examples: 'f', cut: 'C', how: '', variant: 'mod_many' };
    expect(issueText({ code: 'function_overridden', params, message: 'english' })).toContain('A reemplaza a few funciones de B');
    expect(issueText({ code: 'security_executable', params: { mod: 'Gear', count: 'a few', files: 'a.exe', more: '' }, message: 'english' })).toBe('english');
  });
});

describe('plainIssueText (Simple)', () => {
  const names: Record<string, string> = { Neat_Crafting: 'Neat Crafting', NeatUI_Framework: 'NeatUI Framework', EURY_CONTAINERS: 'Better Containers' };
  const nameOf = (id: string) => names[id] ?? id;
  afterAll(async () => {
    await i18next.changeLanguage('en');
  });

  it('says the mods by their names, never their ids, in Spanish', async () => {
    await i18next.changeLanguage('es');
    const text = plainIssueText({ code: 'dependency_not_enabled', params: { mod: 'Neat Crafting (Neat_Crafting)', dep: 'NeatUI_Framework' }, message: 'x' }, nameOf);
    expect(text).toBe('Neat Crafting necesita NeatUI Framework, que tenés instalado pero apagado.');
  });

  it('does so in English too, where the full view keeps the text as written', async () => {
    await i18next.changeLanguage('en');
    const issue = { code: 'incompatible', params: { mod: 'Smarter Storage (SmarterStorage)', other: 'EURY_CONTAINERS' }, message: 'Smarter Storage (SmarterStorage) is marked incompatible with EURY_CONTAINERS' };
    expect(issueText(issue)).toBe(issue.message);
    const plain = plainIssueText(issue, (id) => (id === 'SmarterStorage' ? 'Smarter Storage' : nameOf(id)));
    expect(plain).toContain('Smarter Storage and Better Containers');
    expect(plain).not.toContain('SmarterStorage');
    expect(plain).not.toContain('EURY_CONTAINERS');
  });

  it('keeps a value that is not a known mod as it is', async () => {
    await i18next.changeLanguage('es');
    const text = plainIssueText({ code: 'missing_dependency', params: { mod: 'Neat Crafting (Neat_Crafting)', dep: 'truemusic', variant: 'plain' }, message: 'x' }, nameOf);
    expect(text).toBe('Neat Crafting necesita truemusic, que no tenés instalado.');
  });
});
