import { describe, expect, it } from 'vitest';
// @ts-expect-error node's fs, in a test that runs on node (the app itself has no @types/node)
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { KIT_BACKDROP_MAX_BYTES, KIT_ROLES, KIT_SOUND_MAX_BYTES, parseKitManifest } from './kits';
import { BTN_TONES } from './btnTone';

/**
 * The role classes (theme/roles.css): the app's elements say what they are, so a kit look can
 * reshape them. These checks keep the contract with PZ Kit Forge whole: every role is defined, the
 * main screens use them, Survival's own restyles stay on their `-s` markers, and the screens already
 * moved to roles do not gain hand-written corners again.
 */

/** A source file's text, read from disk (Vitest empties CSS imports). */
const src = (rel: string): string => (readFileSync as (p: URL, enc: 'utf8') => string)(new URL(`../${rel}`, import.meta.url), 'utf8');
const tsx = src;
const rawRounded = (text: string) => (text.match(/\brounded-[a-z0-9[]+/g) ?? []).length;

/**
 * The screens moved to role classes and how many hand-written `rounded-*` each may still have: the
 * corners that differ from their role's default and one-off decorations (dots, bars, pictures,
 * swatches). A number may go down, never up: a new box, button or chip there takes its role class.
 * (Settings and the first-run screens are left out: another piece of work is changing them.)
 */
const ROUNDED_BUDGET: Record<string, number> = {
  'App.tsx': 6,
  'components/browse/BrowseModule.tsx': 6,
  'components/browse/ListsTab.tsx': 2,
  'components/browse/ModDetail.tsx': 4,
  'components/browse/SubscribeRequirements.tsx': 3,
  'components/browse/common.tsx': 6,
  'components/builds/DataFolderPanel.tsx': 0,
  'components/builds/FreezePanel.tsx': 0,
  'components/builds/FrozenRow.tsx': 0,
  'components/builds/GameBuildsDialog.tsx': 0,
  'components/builds/ReadinessPanel.tsx': 0,
  'components/builds/SteamcmdPanel.tsx': 0,
  'components/common/ChangePreview.tsx': 2,
  'components/common/ChooseDialog.tsx': 1,
  'components/common/ContextMenu.tsx': 0,
  'components/common/HelpPanel.tsx': 3,
  'components/common/MpCheckPanel.tsx': 2,
  'components/common/ResourceMeter.tsx': 1,
  'components/common/Tip.tsx': 1,
  'components/common/WhereThingsLive.tsx': 0,
  'components/common/ZbExcludedNotice.tsx': 0,
  'components/common/ask.tsx': 3,
  'components/common/keep.tsx': 1,
  'components/copies/StudioCopiesPanel.tsx': 1,
  'components/dev/DeveloperModule.tsx': 13,
  'components/diagnosis/BeforeInstallDiagnosis.tsx': 0,
  'components/doctor/AnswerCard.tsx': 0,
  'components/doctor/AskDoctor.tsx': 0,
  'components/doctor/Doctor.tsx': 2,
  'components/doctor/DoctorFollowUp.tsx': 0,
  'components/doctor/ModPicker.tsx': 0,
  'components/downloads/DownloadsModule.tsx': 4,
  'components/downloads/JobRows.tsx': 1,
  'components/health/AuditPanel.tsx': 1,
  'components/health/CleanupCard.tsx': 3,
  'components/health/DiagnosticsPanels.tsx': 3,
  'components/health/DiskPanel.tsx': 9,
  'components/health/GameTimePanel.tsx': 1,
  'components/health/HealthModule.tsx': 9,
  'components/health/MemoryPanel.tsx': 2,
  'components/health/PerformancePanel.tsx': 2,
  'components/health/ProfilePhotos.tsx': 0,
  'components/home/SimpleHome.tsx': 0,
  'components/hub/HubCard.tsx': 0,
  'components/hub/NoProfileGate.tsx': 0,
  'components/hub/StartNote.tsx': 0,
  'components/hub/widgets/PlayerWidgets.tsx': 0,
  'components/instances/InstanceModule.tsx': 21,
  'components/layout/BackendErrorToasts.tsx': 0,
  'components/layout/CustomLaunchDialog.tsx': 5,
  'components/layout/KeptVersionsOffer.tsx': 2,
  'components/layout/ScreenLookFields.tsx': 6,
  'components/layout/SidebarCustomize.tsx': 7,
  'components/layout/SidebarPins.tsx': 2,
  'components/layout/SidebarRail.tsx': 0,
  'components/layout/SimpleOffer.tsx': 1,
  'components/layout/SplashScreen.tsx': 6,
  'components/layout/SteamDownloadsBar.tsx': 0,
  'components/layout/StudioHeader.tsx': 15,
  'components/layout/StudioSidebar.tsx': 9,
  'components/layout/taskbar/TaskbarModules.tsx': 7,
  'components/layout/taskbar/TaskbarTray.tsx': 4,
  'components/layout/taskbar/TrayNotices.tsx': 1,
  'components/layout/taskbar/useBarTip.tsx': 0,
  'components/load_order/GroupPanel.tsx': 7,
  'components/load_order/KeptVersions.tsx': 1,
  'components/load_order/LoadOrderModule.tsx': 18,
  'components/load_order/LoadRules.tsx': 2,
  'components/load_order/ModInspector.tsx': 14,
  'components/load_order/ModListFold.tsx': 4,
  'components/load_order/ModListHistory.tsx': 1,
  'components/load_order/ModMetaDialog.tsx': 7,
  'components/load_order/ModPresets.tsx': 7,
  'components/load_order/ModRow.tsx': 1,
  'components/load_order/ModWorkshopPage.tsx': 2,
  'components/load_order/RowHealth.tsx': 4,
  'components/maps/MapsModule.tsx': 8,
  'components/merger/CodeView.tsx': 2,
  'components/merger/EditorPanel.tsx': 2,
  'components/merger/ImportCheck.tsx': 3,
  'components/merger/MergerModule.tsx': 13,
  'components/merger/PackageList.tsx': 11,
  'components/merger/PackageModals.tsx': 2,
  'components/merger/PatchFilePicker.tsx': 2,
  'components/sandbox/BisectPanel.tsx': 1,
  'components/sandbox/DiagnosticsPanel.tsx': 2,
  'components/sandbox/LivePanel.tsx': 1,
  'components/sandbox/SandboxModule.tsx': 7,
  'components/saves/SavesModule.tsx': 6,
  'components/server/DedicatedServerPanel.tsx': 2,
  'components/server/DiscordPanel.tsx': 3,
  'components/server/GameBotPanel.tsx': 1,
  'components/server/JoinServers.tsx': 16,
  'components/server/MpTestPanel.tsx': 2,
  'components/server/Player2Card.tsx': 0,
  'components/server/RestartsPanel.tsx': 2,
  'components/server/ServerModule.tsx': 34,
  'components/server/ServerOptionsEditor.tsx': 2,
  'components/studioHome/StudioHomeDialog.tsx': 0,
  'components/whatsnew/WhatsNewModule.tsx': 4,
  'components/whatsnew/cycle/GameCycles.tsx': 3,
  'components/windows/ProfileViewer.tsx': 1,
  'components/windows/WinLookMenu.tsx': 2,
  'components/windows/WindowPeek.tsx': 4,
  'theme/ui.tsx': 0,
};

/** The roles of the contract, as class names (theme/roles.css's header lists the same). */
const ROLE_CLASSES = [
  'pz-panel', 'pz-card', 'pz-card-flat', 'pz-row', 'pz-group-head', 'pz-btn', 'pz-btn-primary', 'pz-btn-quiet', 'pz-btn-danger', 'pz-btn-icon',
  'pz-chip', 'pz-badge', 'pz-tag', 'pz-input', 'pz-select', 'pz-seg', 'pz-tab', 'pz-toggle', 'pz-dialog', 'pz-menu', 'pz-menu-item',
  'pz-radial-ring', 'pz-radial-sector', 'pz-radial-centre', 'pz-radial-label', 'pz-toast', 'pz-tooltip', 'pz-side', 'pz-nav-item', 'pz-bar', 'pz-top',
  'pz-page-title', 'pz-heading', 'pz-banner', 'pz-font-display', 'pz-backdrop', 'pz-mode-switch', 'pz-mode-option', 'pz-list-row', 'pz-taskbar',
  'pz-row-pos', 'pz-row-name', 'pz-row-id', 'pz-row-note', 'pz-row-chip', 'pz-nav-icon',
];

/** Every screen's source (not tests), by its path under src/. */
const SCREENS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob(['../**/*.tsx', '!../**/*.test.tsx'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>).map(([k, v]) => [k.replace('../', ''), v]),
);

const hasClass = (text: string, cls: string) => new RegExp(`["'\`\\s]${cls}(?=["'\`\\s])`).test(text);

describe('role classes (theme/roles.css)', () => {
  it('names every role of the contract in roles.css', () => {
    const roles = src('theme/roles.css');
    for (const c of ROLE_CLASSES) expect(roles, c).toContain(`.${c}`);
  });

  it('gives each shape role a corner variable with the corner it replaced as default', () => {
    const roles = src('theme/roles.css');
    for (const [cls, v] of [
      ['pz-row', '--pz-row-radius'],
      ['pz-card', '--pz-card-radius'],
      ['pz-card-flat', '--pz-card-flat-radius'],
      ['pz-btn', '--pz-btn-radius'],
      ['pz-chip', '--pz-chip-radius'],
      ['pz-input', '--pz-input-radius'],
      ['pz-dialog', '--pz-dialog-radius'],
      ['pz-menu', '--pz-menu-radius'],
      ['pz-toast', '--pz-toast-radius'],
    ]) {
      expect(roles, cls).toMatch(new RegExp(`\\.${cls}[\\s,{][^}]*border-radius: var\\(${v}, `));
    }
    // Defaults only: no colours, borders or shapes in the base layer (those stay the markup's own).
    const base = roles.slice(roles.indexOf('@layer components'));
    expect(base).not.toMatch(/background|border-color|border-width|clip-path|box-shadow/);
  });

  it('keeps Survival glass restyles on their -s markers, so a role never brings them along', () => {
    const css = src('theme/components.css');
    for (const r of ['pz-card', 'pz-card-flat', 'pz-seg', 'pz-dialog', 'pz-toast', 'pz-bar', 'pz-chip']) {
      expect(css, r).not.toMatch(new RegExp(`\\.${r}(?![-\\w])`));
      expect(css, r).toContain(`.${r}-s`);
    }
    // The styled field and button are their own classes; the roles stay neutral.
    expect(css).not.toMatch(/\.pz-input(?![-\w])/);
    expect(css).not.toMatch(/\.pz-btn(?![-\w])/);
    expect(css).toContain('.pz-field');
    expect(css).toContain('.pz-button');
  });

  it('is loaded after the tokens and before the components', () => {
    const index = src('index.css');
    const at = (f: string) => index.indexOf(f);
    expect(at('theme/roles.css')).toBeGreaterThan(at('theme/tokens.css'));
    expect(at('theme/roles.css')).toBeLessThan(at('theme/components.css'));
  });
});

describe('the main screens use the role classes', () => {
  const uses: [string, string[]][] = [
    ['components/load_order/LoadOrderModule.tsx', ['pz-row', 'pz-group-head', 'pz-btn', 'pz-dialog']],
    ['components/load_order/ModRow.tsx', ['pz-toggle', 'pz-row-chip', 'pz-row-name']],
    ['components/load_order/RowMoves.tsx', ['pz-btn-icon', 'pz-input']],
    ['components/load_order/ModInspector.tsx', ['pz-card-flat', 'pz-btn', 'pz-btn-primary', 'pz-chip']],
    ['components/load_order/ModListFold.tsx', ['pz-btn', 'pz-chip', 'pz-menu']],
    ['components/health/HealthModule.tsx', ['pz-card', 'pz-btn-primary', 'pz-seg']],
    ['components/common/ask.tsx', ['pz-dialog', 'pz-input', 'pz-btn-primary', 'pz-btn-danger', 'pz-btn-quiet']],
    ['components/common/ContextMenu.tsx', ['pz-menu', 'pz-menu-item']],
    ['components/common/RadialMenu.tsx', ['pz-radial-sector', 'pz-radial-centre']],
    ['components/common/Tip.tsx', ['pz-tooltip']],
    ['components/layout/BackendErrorToasts.tsx', ['pz-toast']],
    ['components/layout/StudioSidebar.tsx', ['pz-nav-item']],
    ['components/hub/HubCard.tsx', ['pz-menu', 'pz-btn-icon']],
  ];
  for (const [file, classes] of uses) {
    it(file, () => {
      const text = tsx(file);
      for (const c of classes) expect(hasClass(text, c), `${file}: ${c}`).toBe(true);
    });
  }

  it('the Button component carries the button role', () => {
    expect(tsx('theme/ui.tsx')).toContain('pz-btn pz-button pz-btn-${kind}');
  });
});

describe('no new hand-written corners on the screens moved to roles', () => {
  for (const [file, budget] of Object.entries(ROUNDED_BUDGET)) {
    it(file, () => {
      expect(rawRounded(tsx(file)), `${file}: a new rounded-* (give the element its role class instead)`).toBeLessThanOrEqual(budget);
    });
  }
});

describe('kits reshape the roles (theme/kits.css)', () => {
  const css = src('theme/kits.css');

  it('maps every shape role, and leaves a role to the kit when its roles.json says it draws it', () => {
    for (const role of ['panel', 'card', 'card-flat', 'row', 'list-row', 'taskbar', 'group-head', 'btn', 'btn-primary', 'btn-icon', 'chip', 'input', 'select', 'seg', 'toggle', 'dialog', 'menu', 'menu-item', 'radial', 'toast', 'tooltip', 'nav-item', 'backdrop']) {
      expect(css, role).toContain(`:not([data-kit-roles~="${role}"])`);
    }
  });

  it('draws frames at a width that shows (6-16px), never a hairline', () => {
    expect(css).toMatch(/--kit-edge: clamp\(8px, var\(--kit-frame-width, 12px\), 16px\)/);
    expect(css).toMatch(/--kit-edge-card: clamp\(6px, /);
    expect(css).toMatch(/--kit-edge-menu: clamp\(6px, /);
  });

  it('gives each kit a silhouette of its own', () => {
    for (const k of ['survival', 'lab', 'country', 'military', 'occult']) expect(css, k).toContain(`html[data-kit="${k}"][data-kit-ready] {`);
  });

  it('keeps rows light: no filters, pictures or shadows on a row', () => {
    const rowRules = [...css.matchAll(/[^}]*\.pz-row[^{]*\{([^}]*)\}/g)].map((m) => m[1]);
    expect(rowRules.length).toBeGreaterThan(0);
    for (const r of rowRules) expect(r).not.toMatch(/filter|border-image|url\(|box-shadow|backdrop/);
  });

  it('moves nothing under reduced motion', () => {
    expect(css).toMatch(/\[data-motion="reduced"\] \.pz-btn:active:not\(:disabled\) \{\s*transform: none;/);
    expect(src('theme/roles.css')).toMatch(/\[data-motion="reduced"\] :is\([^)]*\.pz-btn[^)]*\) \{\s*transition: none;\s*animation: none;/);
  });

  it('reads the optional roles.json, backdrop and title font from the manifest', () => {
    const m = parseKitManifest({
      forge: { commit: null, dirty: false, cli: true },
      themes: [
        {
          key: 'lab',
          accent: '--a',
          roles: ['card', 'btn', 'not-a-role', 'card'],
          backdrop: 'backdrop.webp',
          backdropLite: 'backdrop-lite.jpg',
          font: 'display.woff2',
        },
        { key: 'occult', accent: '--a', backdrop: '../../evil.webp', font: 'x.exe' },
      ],
    });
    expect(m.themes[0].roles).toEqual(['card', 'btn']);
    expect(m.themes[0].backdrop).toBe('backdrop.webp');
    expect(m.themes[0].backdropLite).toBe('backdrop-lite.jpg');
    expect(m.themes[0].font).toBe('display.woff2');
    expect(m.themes[1].roles).toEqual([]);
    expect(m.themes[1].backdrop).toBeNull();
    expect(m.themes[1].font).toBeNull();
    for (const r of ['card', 'row', 'btn', 'chip', 'dialog', 'menu', 'backdrop', 'mode-switch'] as const) expect(KIT_ROLES).toContain(r);
  });
});

/**
 * The hooks PZ Kit Forge draws its world objects by (private/forge-brief/RESPUESTAS-ROLES.md): a
 * menu item's and a notice's tone, the ring's states, the way out, the dialog's parts, the module on
 * screen, where the game is, and the pseudo-elements the Studio leaves free. Each may grow, none may go.
 */
describe('the hooks a kit draws by', () => {
  const ROLE_PSEUDO_FREE = [
    'pz-dialog', 'pz-dialog-s', 'pz-menu', 'pz-ctx-menu', 'pz-menu-item', 'pz-ctx-row', 'pz-toast', 'pz-toast-s', 'pz-tooltip', 'pz-float', 'pz-taskbar-tip',
    'pz-nav-item', 'pz-nav', 'pz-nav-on', 'pz-bar', 'pz-bar-s', 'pz-top', 'pz-side', 'pz-heading', 'pz-page-title', 'pz-banner',
  ];
  const CSS_FILES = [
    'theme/roles.css', 'theme/kits.css', 'theme/components.css', 'theme/tokens.css', 'index.css', 'components/common/menuFx.css', 'components/common/radial.css',
    'components/layout/tiles.css', 'components/layout/taskbar/taskbar.css', 'components/layout/pins.css', 'components/hub/hub.css',
  ];

  it("leaves ::before and ::after of the roles to the kits", () => {
    for (const file of CSS_FILES) {
      const css = src(file).replace(/\/\*[\s\S]*?\*\//g, '');
      for (const cls of ROLE_PSEUDO_FREE) {
        expect(css, `${file}: .${cls}`).not.toMatch(new RegExp(`\\.${cls}(?![-\\w])[^\\s,{]*::?(before|after)`));
      }
    }
  });

  it('menus: tone, separator, icon, label, the way out', () => {
    const menu = tsx('components/common/ContextMenu.tsx');
    for (const c of ['pz-menu-sep', 'pz-menu-icon', 'pz-menu-label', 'pz-ctx-bar']) expect(hasClass(menu, c), c).toBe(true);
    expect(menu).toContain('data-tone={tone}');
    expect(menu).toContain("data-leaving={menu ? undefined : 'true'}");
    expect(src('components/common/menuTone.ts')).toContain("export const MENU_TONES: MenuTone[] = ['danger', 'good', 'go', 'look', 'fav', 'neutral'];");
  });

  it('the ring: tone on every place, its state, the way out', () => {
    const ring = tsx('components/common/RadialMenu.tsx');
    expect(ring).toContain("data-tone={item ? toneOf(item) : 'neutral'}");
    expect(ring.match(/data-state=\{stateOf\(s\)\}/g)?.length).toBeGreaterThanOrEqual(4);
    expect(ring).toMatch(/'hover' \| 'press' \| 'chosen'/);
    expect(ring).toContain("data-leaving={closing ? 'true' : undefined}");
  });

  it('notices: error / done, and the way out under a kit', () => {
    const toasts = tsx('components/layout/BackendErrorToasts.tsx');
    expect(toasts).toContain('data-tone="error"');
    expect(toasts).toContain('data-leaving=');
    expect(tsx('components/common/keep.tsx')).toMatch(/data-tone="done" className="pz-toast/);
    expect(tsx('components/layout/NoticeStrip.tsx')).toContain('data-object="notice-strip"');
    expect(src('theme/leaving.ts')).toContain('export const LEAVE_MS = 180;');
  });

  it("dialogs: tone, backdrop, title, body, actions", () => {
    const ask = tsx('components/common/ask.tsx');
    for (const c of ['pz-dialog-backdrop', 'pz-dialog-title', 'pz-dialog-body', 'pz-dialog-actions']) expect(hasClass(ask, c), c).toBe(true);
    expect(ask).toContain("data-tone={danger ? 'danger' : error ? 'error' : 'neutral'}");
    expect(ask).toContain('data-leaving=');
    const choose = tsx('components/common/ChooseDialog.tsx');
    for (const c of ['pz-dialog-backdrop', 'pz-dialog-title', 'pz-dialog-body']) expect(hasClass(choose, c), c).toBe(true);
    // Every dialog box says its tone and sits on a named backdrop.
    for (const file of Object.keys(ROUNDED_BUDGET)) {
      const text = tsx(file);
      const boxes = (text.match(/className=["{`]+pz-dialog /g) ?? []).length;
      if (!boxes) continue;
      expect((text.match(/data-tone=/g) ?? []).length, `${file}: data-tone`).toBeGreaterThanOrEqual(boxes);
      expect((text.match(/pz-dialog-backdrop/g) ?? []).length, `${file}: pz-dialog-backdrop`).toBeGreaterThanOrEqual(boxes);
    }
    // The Workshop page's box does not clip (its head and body keep the corners).
    const detail = tsx('components/browse/ModDetail.tsx');
    expect(detail).not.toMatch(/pz-dialog pz-dialog-s[^"]*overflow-hidden/);
    expect(hasClass(detail, 'pz-dialog-head')).toBe(true);
    expect(src('theme/roles.css')).toMatch(/\.pz-dialog > \.pz-dialog-head \{\s*border-top-left-radius: inherit;/);
  });

  it('the module on screen and where the column is', () => {
    const side = tsx('components/layout/StudioSidebar.tsx');
    expect(side).toContain('data-view={view}');
    expect(side.match(/data-place="column"/g)?.length).toBeGreaterThanOrEqual(3);
    expect(side).toContain("aria-current={isActive ? 'page' : undefined}");
    const bar = tsx('components/layout/taskbar/TaskbarModules.tsx');
    expect(bar.match(/data-place="bar"/g)?.length).toBeGreaterThanOrEqual(2);
    expect(tsx('components/layout/ModuleTiles.tsx')).toContain('data-view={view}');
  });

  it("where the game and the server are, and the top bar's place for it", () => {
    expect(tsx('App.tsx')).toContain('useRunStateAttrs(paths);');
    const run = src('utils/runState.ts');
    expect(run).toContain("export type GameRun = 'closed' | 'starting' | 'menu' | 'ingame';");
    expect(run).toContain("export type ServerRun = 'off' | 'starting' | 'on';");
    expect(run).toContain("root.setAttribute('data-game', game)");
    expect(run).toContain("root.setAttribute('data-server', server)");
    expect(hasClass(tsx('components/layout/StudioHeader.tsx'), 'pz-bar-status')).toBe(true);
    expect(src('theme/roles.css')).toMatch(/\.pz-bar-status \{\s*position: absolute;\s*pointer-events: none;/);
  });

  it("a heading's text has its own box", () => {
    expect(tsx('theme/ui.tsx')).toContain('className="pz-heading-text ');
  });

  it('kits: PNG backdrops up to 3 MB, WAV/OGG sounds up to 300 KB, fonts from the app itself', () => {
    expect(KIT_BACKDROP_MAX_BYTES).toBe(3 * 1024 * 1024);
    expect(KIT_SOUND_MAX_BYTES).toBe(300 * 1024);
    const m = parseKitManifest({
      themes: [
        {
          key: 'survival',
          accent: '--a',
          backdrop: 'backdrop.png',
          backdropLite: 'backdrop-lite.png',
          sounds: { click: 'sounds/click.wav', subIn: 'sounds/sub-in.ogg', hover: 'sounds/hover.wav', boom: 'sounds/boom.wav', danger: '../x.wav', open: 'sounds/open.mp3' },
          files: { 'backdrop.png': 2_000_000, 'backdrop-lite.png': 4_000_000, 'sounds/click.wav': 120_000, 'sounds/sub-in.ogg': 20_000, 'sounds/hover.wav': 400_000 },
        },
      ],
    });
    expect(m.themes[0].backdrop).toBe('backdrop.png');
    expect(m.themes[0].backdropLite).toBeNull();
    expect(m.themes[0].sounds).toEqual({ click: 'sounds/click.wav', 'sub-in': 'sounds/sub-in.ogg' });
    const sync = src('../scripts/kits-sync.cjs');
    expect(sync).toContain('const BACKDROP_MAX_BYTES = 3 * 1024 * 1024;');
    expect(sync).toContain('const SOUND_MAX_BYTES = 300 * 1024;');
    expect(src('../src-tauri/tauri.conf.json')).toMatch(/font-src 'self'/);
  });
});

describe('the view switch as a role (mode-switch)', () => {
  it('is in the contract: options per mode with aria-pressed, html[data-mode] and html[data-dev]', () => {
    expect(KIT_ROLES).toContain('mode-switch');
    const roles = src('theme/roles.css');
    expect(roles).toContain('.pz-mode-option[data-mode="simple|complete|dev"][aria-pressed]');
    expect(roles).toContain('html[data-mode]');
    expect(roles).toContain('html[data-dev="true"]');
    const side = tsx('components/layout/StudioSidebar.tsx');
    for (const c of ['pz-mode-switch', 'pz-mode-option', 'pz-mode-lamp']) expect(hasClass(side, c), c).toBe(true);
  });

  it('is lit per mode unless a kit draws it, and changes at once under reduced motion', () => {
    const lit = src('theme/lit.css');
    expect(src('index.css').indexOf('theme/lit.css')).toBeGreaterThan(src('index.css').indexOf('theme/kits.css'));
    expect(lit).toContain('html:not([data-kit-ready][data-kit-roles~="mode-switch"]) .pz-mode-option');
    for (const m of ['complete', 'dev']) expect(lit).toContain(`.pz-mode-option[data-mode="${m}"]`);
    expect(lit).toContain('html[data-motion="reduced"] :is(.pz-mode-option, .pz-mode-lamp, .pz-toggle[role="switch"])');
    expect(lit).toContain('html:not([data-kit-ready][data-kit-roles~="toggle"]) .pz-toggle[role="switch"][aria-checked="true"]');
    // Only light: no size of the switch changes with its state.
    expect(lit).not.toMatch(/aria-(pressed|checked)="(true|false)"\][^{]*\{[^}]*(width|height|padding|margin|border-width)/);
  });
});

describe('the Mod List row, the other lists and the module icons', () => {
  it("a mod row's parts: its place, name, id line and note", () => {
    const row = tsx('components/load_order/ModRow.tsx');
    for (const c of ['pz-row-pos', 'pz-row-name', 'pz-row-id', 'pz-row-note', 'pz-row-chip']) expect(hasClass(row, c), c).toBe(true);
  });

  it('only the Mod List has mod rows; every other list row is a list-row', () => {
    const withRow = Object.entries(SCREENS).filter(([, text]) => hasClass(text, 'pz-row')).map(([f]) => f);
    expect(withRow).toEqual(['components/load_order/LoadOrderModule.tsx']);
    for (const f of ['components/browse/ModDetail.tsx', 'components/browse/SubscribeRequirements.tsx', 'components/copies/StudioCopiesPanel.tsx', 'components/downloads/JobRows.tsx', 'components/server/ServerModule.tsx']) {
      expect(hasClass(tsx(f), 'pz-list-row'), f).toBe(true);
    }
    expect(src('theme/roles.css')).toMatch(/\.pz-list-row \{\s*border-radius: var\(--pz-list-row-radius, /);
  });

  it('every module icon sits in a .pz-nav-icon box and takes the kit icon, in the column, its tiles and the bar', () => {
    const side = tsx('components/layout/StudioSidebar.tsx');
    expect(side.match(/pz-nav-icon/g)?.length).toBeGreaterThanOrEqual(2);
    const tiles = tsx('components/layout/ModuleTiles.tsx');
    expect(tiles.match(/pz-nav-icon/g)?.length).toBeGreaterThanOrEqual(2);
    expect(tiles.match(/<KitIcon /g)?.length).toBeGreaterThanOrEqual(2);
    const bar = tsx('components/layout/taskbar/TaskbarModules.tsx');
    expect(bar.match(/pz-nav-icon/g)?.length).toBeGreaterThanOrEqual(2);
    expect(bar.match(/<KitIcon /g)?.length).toBeGreaterThanOrEqual(2);
  });
});

describe('the taskbar as a role', () => {
  it('is in the contract, on the bar itself, and a kit drawing it gets Glass out of its way', () => {
    expect(KIT_ROLES).toContain('taskbar');
    expect(KIT_ROLES).toContain('list-row');
    expect(tsx('components/layout/taskbar/Taskbar.tsx')).toMatch(/className=\{`pz-taskbar /);
    expect(src('theme/kits.css')).toContain('html[data-kit-ready]:not([data-kit-roles~="taskbar"]) .pz-taskbar {');
    const bar = src('components/layout/taskbar/taskbar.css');
    expect(bar).toContain('[data-theme="survival"]:not([data-kit-ready][data-kit-roles~="taskbar"]) .pz-taskbar {');
    // Glass's own picture of the bar (corners, glass, shadow) is only on the scoped rule.
    const plain = bar.match(/\[data-theme="survival"\] \.pz-taskbar \{([^}]*)\}/)?.[1] ?? '';
    expect(plain).not.toMatch(/background|border|shadow|backdrop/);
    const css = src('components/layout/taskbar/taskbar.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/\.pz-taskbar(?![-\w])[^\s,{]*::?(before|after)/);
  });
});

/** Every JSX element whose class list has the pz-btn role, with the tone it says (or null). */
const buttonsOf = (file: string, text: string) => {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: { line: number; tag: string; tone: string | null; cls: string }[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) {
      const attr = (name: string) => n.attributes.properties.find((a): a is ts.JsxAttribute => ts.isJsxAttribute(a) && a.name.getText(sf) === name);
      const cls = attr('className')?.initializer?.getText(sf) ?? '';
      const tag = n.tagName.getText(sf);
      if (/["'`\s]pz-btn(?=["'`\s])/.test(cls) || tag === 'Button') {
        const tone = attr('data-tone') ?? attr('tone');
        out.push({ line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, tag, tone: tone?.initializer?.getText(sf) ?? null, cls });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
};

describe('buttons say what they do (data-tone on .pz-btn)', () => {
  it('the Button component reads its tone from its variant, a tone given winning', () => {
    const ui = tsx('theme/ui.tsx');
    expect(ui).toContain('data-tone={btnTone({ tone, kind, className })} {...rest}');
  });

  it('every button of every screen says its tone', () => {
    const missing: string[] = [];
    for (const [file, text] of Object.entries(SCREENS)) {
      if (!text.includes('pz-btn') && !text.includes('<Button')) continue;
      for (const b of buttonsOf(file, text)) if (b.tag !== 'Button' && b.tone === null) missing.push(`${file}:${b.line}`);
    }
    expect(missing).toEqual([]);
  });

  it('a literal tone is one of the six, and the danger and primary variants keep their meaning', () => {
    const wrong: string[] = [];
    for (const [file, text] of Object.entries(SCREENS)) {
      for (const b of buttonsOf(file, text)) {
        const lit = b.tone?.match(/^"([a-z]+)"$/)?.[1];
        if (lit && !(BTN_TONES as readonly string[]).includes(lit)) wrong.push(`${file}:${b.line} ${lit}`);
        // A button always drawn as the danger variant says danger.
        if (lit && lit !== 'danger' && /^["'`]pz-btn pz-btn-danger /.test(b.cls.replace(/^\{/, ''))) wrong.push(`${file}:${b.line} ${lit} on pz-btn-danger`);
      }
    }
    expect(wrong).toEqual([]);
    expect(tsx('components/common/ask.tsx')).toContain("data-tone={danger ? 'danger' : 'go'}");
  });
});

describe('the view switch and the column head never cut a word', () => {
  it('Simple | Complete wrap instead of truncating, and so do Dev and the column head', () => {
    const side = tsx('components/layout/StudioSidebar.tsx');
    expect(side).toContain('pz-mode-row flex flex-wrap gap-1');
    expect(side.match(/pz-mode-text [^"]*break-normal/g)?.length).toBe(2);
    expect(side).not.toMatch(/pz-mode-text[^"]*truncate/);
    expect(side).toMatch(/pz-side-head [^"]*break-normal[^"]*">\{t\('nav\.modules'\)\}/);
    expect(side).not.toMatch(/truncate">\{t\('nav\.modules'\)\}/);
  });
});
