# Code tidy plan

The plan for bringing old files to the shared rules (250 lines at most, no comments in code). It is the first
pass of "Code tidy" in docs/ROADMAP.md. Counted on 2026-12-14: **165 source files over 250 lines** (106 Rust,
59 TS/TSX), listed at the end. Line ranges below are from commit c15c29c0; check them again before each pass.

## How every pass works

- One file (or one module) per pass, on its own branch, merged only when `cargo test --lib`, `npx vitest run`,
  `tsc --noEmit` pass and the app builds and works the same.
- A pure move: no renames of public names, no behaviour change. Callers do not change. Rust: the file becomes a
  folder (`x.rs` -> `x/mod.rs` + siblings) and `mod.rs` re-exports with `pub use`. TS: the old path stays as a
  barrel that re-exports.
- Tests first: where a piece has no test, write one (or list the manual check in the app) **before** moving it.
  Inline test modules over 250 lines are split into `*_tests.rs` files beside the code.
- Comments leave the code in the same pass: module docs, invariants and the "why" go to `docs/code/<name>.md`
  (a new folder, separate from the user docs in `docs/app/`); comments that only restate the code are dropped.
- Least risky first in every file: types and pure helpers, then tests, then code with statics or shared state,
  then entry points (Tauri commands, the big components' shells).

## Traps found while planning

- **Tauri commands:** `generate_handler!` needs the hidden `__cmd__*` items. Re-export moved commands with a glob
  (`pub use x::*`) or name them by full path; a named `pub use` of the function alone does not compile.
- **Catalog's code scan test** (catalog/mod.rs, `tests`, about line 4100) walks every `.rs` file and scans the
  text before `#[cfg(test)]` for `Severity::X, "code"`. A test file included as `#[cfg(test)] mod x_tests;` has
  no such line itself, so its fake codes get scanned: make that test skip `*_tests.rs`, or start each test file
  with a `#[cfg(test)]` line.
- **Source-text tests in TS** read files by path: `theme/roles.test.ts` (ROUNDED_BUDGET per file, `pz-row` only in
  LoadOrderModule, `useRunStateAttrs(paths);` in App.tsx), `theme/stateAttrs.test.ts`,
  `components/common/screenSubjects.test.ts`. They move with the code in the same commit (read the folder, or
  point at the new file; budgets are shared out, the total never grows).
- **Statics stay single:** every `static` (AtomicBool, Mutex caches, `OnceLock`) moves with the functions that
  use it, never duplicated.
- **Private items reached by tests through `use super::*`** become `pub(super)`.
- **`include_str!` and `#[path]`** are relative to the file: keep files in the same folder or fix the path.
- **Two `Severity` types** (catalog and sandbox): no glob re-exports of both in one module.
- **Branches at work:** `rules/`, `sandbox/`, `studio_home/`, `doctor_memory/` are being changed on other branches
  now; their passes wait until those are merged.

## Order across files

1. `types/index.ts` (types only), `mcp/tools.rs`, `services/tauri.ts` (mechanical, well guarded by a key snapshot).
2. Rust modules with strong inline tests: `api_lint.rs`, `java_patches.rs`, `load_order/mod_info.rs`,
   `overrides.rs` (its scan refactor last), `studio_link/mod.rs`, `server_manager/mod.rs`.
3. `rules/learned.rs`, `rules/brain.rs`, `sandbox/mod.rs` (after the open branches merge), `catalog/mod.rs`.
4. The big React screens: `MergerModule.tsx`, `HealthModule.tsx`, `LoadOrderModule.tsx`, then `App.tsx`.
5. `lib.rs` last (313 commands, `run()`, the handler list).
6. The other 147 files, biggest first, with the same steps; a file just over 250 often needs only its tests or
   one helper moved out.

## Plans for the biggest files

Each plan: the new files (in move order, least risky first), the tests that cover each piece, what has none,
and where the comments go. Paths under `app/code/`.

### 1. src-tauri/src/sandbox/mod.rs (4,747; tests 1,426 in 11 modules; ~576 comment lines)

Waits for the open `sandbox/` branch. Files in `sandbox/`:
1. `log_files.rs` (LogFileInfo, list/read log files), `bridge.rs` (game IPC, BRIDGE_* consts, bridge install),
   `error_stats.rs` (ModErrorStat, STATS_CACHE, error_stats_*), `process.rs` (find_running_pz_pid, kill/close,
   launch_pz_direct).
2. `types.rs` (SandboxLaunchConfig, TranslatedErrorPayload, Severity, LogLinePayload); test modules to
   `*_tests.rs` (one_card_tests, 426 lines, into 2 files).
3. `line_rules.rs`, `lua_failure.rs`, `blame_card.rs`, `own_mods.rs` (OWN_MODS, GAME_MODULES).
4. `blame.rs` + `blame_impl.rs` + `blame_impl_more.rs` (ModBlame in 2 impl blocks); `card_groups.rs`,
   `card_maker.rs` + `card_maker_more.rs` (CardMaker in 2 impl blocks).
5. `rule_table.rs` + `rule_table_more.rs`: translate_log_error_rule (300 lines) cut into ordered matchers chained
   with `.or_else`, the order kept exactly (it decides which card wins). The only logic change.
6. `watch_console.rs`, `watch_other.rs`, `launch.rs` last (watcher statics, AppHandle).

Tests: blame_tests, blame_window_tests (blame*); card_gate_tests, live_card_tests, one_card_tests,
grouped_and_own_tests (cards); error_stats_tests; other_log_tests (watch_other); require_cards (own_mods);
option_card_tests; card_tally.rs tests (rule table). Outside: error_report and mcp/tools use CardMaker/ModBlame.
No tests: process, launch, watch_console, bridge, log_files; write small ones first for close_targets,
configure_options_ini (temp folder) and list_available_log_files. Siblings card_tally, java_warn, stack_block use
private items through `super::`: keep them `pub(super)`.
Comments: `docs/code/sandbox.md` (card pipeline, blame window, rule order, watcher rules, bridge protocol).

### 2. src-tauri/src/catalog/mod.rs (4,734; tests 1,271; ~565 comment lines)

Files in `catalog/`:
1. `model.rs` (ModSource, Loadability, CatalogMod, ModCatalog), `issue_class.rs` (Severity, SuggestedFix,
   IssueState, IssueClass, scope/certainty), `issue.rs` (HealthIssue with its manual Serialize/Deserialize,
   IssueDetail, HealthReport).
2. `game_install.rs` + game_install_tests.
3. `graph.rs` (resolve_entry, mend_order, requires_reach, require_cycle, game_load_order), `renames.rs`,
   `sort.rs` (SortResult, sort_load_order*).
4. One at a time: `api_issues.rs`, `zb_flood.rs`, `conflict_issues.rs`, `script_state.rs`, `file_issues.rs`,
   `override_issues.rs`, `package_issues.rs`, `rule_issues.rs`, `index_issues.rs`.
5. `build.rs` (build_catalog, folders in game order), `health_entry.rs` (SLOW_FINDINGS, mod_health*),
   `health_checked.rs`.
6. `health_report.rs` + `health_report_steps.rs`: the 385-line function cut into steps, last.
`tests` (907 lines) into 4-5 files by theme.

Tests: user_rule_tests (rule_issues), game_install_tests, script_conflict_issue_tests and
live_script_issue_tests (conflict_issues, script_state), override_seen_tests (override_issues); `tests` covers
sort, graph, renames, health_report, api issues. Over 50 files use `catalog::`: re-export every name.
Thin or none: zb_flood, the security part of package_issues, health_entry, health_checked (only live_*): unit
tests first. Mind the Severity scan trap above.
Comments: `docs/code/catalog.md` (issue codes, scope and certainty, slow findings cache, graph rules, how the
report is assembled).

### 3. src-tauri/src/lib.rs (3,487; tests 78; ~394 comment lines; 313 commands)

lib.rs keeps the `pub mod` lines, the STEAM_* re-exports (main.rs uses them) and a call to `run()`. Commands go
to `commands/`: `shared.rs` (zomboid_dir_of, server_ini_of, ...), then leaf groups one at a time: `dialogs.rs`,
`appearance_media.rs`, `folders_logs.rs`, `paths_scan.rs`, `browse.rs`, `snapshots_copies.rs`, `mp_test.rs`,
`kept_versions.rs`, `meta_link.rs`, `disk_cleanup.rs`, `saves.rs`, `dev_tools.rs`, `discord_lists.rs`,
`game_live.rs`, `brain.rs`, `update_rules_files.rs`, `install_patch.rs`; then `steam.rs`, `servers.rs`
(SERVER_SEARCH), `studio_home.rs` (LEARNING_STARTED, waits for the studio_home branch); `app.rs` (run's setup)
and `handler.rs` (the generate_handler! list, ~380 lines: several names per line, or the one agreed exception).

Tests: tests (steam_answer -> steam.rs, validate_external_url -> folders_logs.rs), picker_start_tests
(dialogs.rs), fixture_dump (many commands). Most commands are thin wrappers with no tests: add first a test that
the handler list matches the set of `#[tauri::command]` functions. Command names never change (the frontend
invokes them by name).
Comments: `docs/code/commands.md` (command groups, why a dedicated server outlives the window).

### 4. src-tauri/src/mcp/tools.rs (3,331; tests 44; ~42 comment lines)

Folder `mcp/tools/`: 1. hardening_tests to `tests.rs`, `util.rs` (resolve_paths, checked_game_args,
confined_log/png, text/error/json_result, arg_str). 2. Handlers: `h_status.rs`, `h_mods.rs`, `h_game.rs`,
`h_agent.rs`, `h_profiles_logs.rs`, `h_versions.rs`, `h_checks.rs`, `h_index.rs` (DOCTOR_READ/CONFIRM_TOOLS).
3. `defs_*.rs`: available_tools (one 1,165-line `vec!`) in ~5 files concatenated in today's order.
4. `dispatch.rs`: execute_tool(_inner), the match as 2 functions returning Option; the `#[cfg(test)] "__panics"`
arm stays.

Tests: hardening_tests (dispatch panic catch, h_game second instance, util confinement). Add first a test that
snapshots the tool names in order and checks every name dispatches (not "unknown tool"). Users: mcp/server.rs,
server_tools.rs, brain_kit/tests.rs, brain_judge/cards.rs, lib.rs.
Comments: `docs/code/mcp-tools.md` (tool catalogue, confinement rules, Doctor read/confirm lists).

### 5. src/services/tauri.ts (2,899; no tests of its own; ~430 comment lines)

`services/tauri.ts` stays as a barrel (111 importers and 3 `vi.mock` paths unchanged): it spreads the parts into
`TauriService`, runs the WRITES/noteChange loop and re-exports. Files in `services/tauri/`: 1. `results.ts`,
`invoke.ts` (FileHolder, HOLDERS, the invoke wrapper). 2. `errors.ts` (backendSays, explainError,
reportBackendError, events). 3. `writes.ts`. 4. ~11 API objects of ~230 lines: `paths`, `browseInstall`,
`brainIndex`, `uploadDev`, `listsLive`, `linkKept`, `serverBrowser`, two middle files cut on inspection,
`presetsDialogs` (2), `serverManager`, `instances` (2).

Tests: backendSays.test.ts, fileHolders.test.ts (errors, invoke), changes.test.ts (noteChange). The 418 wrappers
have none: add first a snapshot of the sorted `Object.keys(TauriService)` and a check that every WRITES name
exists (today a missing one only warns). Self-references `TauriService.x` keep going through the barrel.
Comments: `docs/code/frontend-tauri-service.md` (error table, file-holder messages, the WRITES contract).

### 6. src/types/index.ts (2,600; no tests; ~376 comment lines)

`index.ts` becomes `export * from './x'` (203 importers unchanged). Files: `dedicated.ts`, `nexusDownloads.ts`,
`workshop.ts`, `bisectMpTest.ts`, `merger.ts`, `perf.ts`, `frames.ts`, `kept.ts`, `modList.ts`,
`presetsServers.ts`, `browserChangelog.ts`, `savesDisk.ts`, `devtools.ts`, `healthReport.ts`, then the ones
that refer to each other: `health.ts`, `brain.ts`, `community.ts`; `profiles.ts` (the only runtime code:
STUDIO_LINK_MOD_ID, profileMembers, profileBuildMajor) last.
Tests: `tsc --noEmit` and the full vitest run; add a unit test for profileMembers/profileBuildMajor first.
Cross-file references with `import type`; check duplicate names across `export *` with tsc.
Comments: `docs/code/frontend-types.md` (what each group models, the field docs).

### 7. src/components/load_order/LoadOrderModule.tsx (2,585; no tests; ~227 comment lines)

One component (41 useState, 13 useEffect). Files in `load_order/`: 1. `loadOrderUtils.ts` (swatches, palettes,
rowFrame, ORDER_CODES, SortBy, props type). 2. `useOrderHistory.ts` (undo/redo), `useJump.ts`,
`useModFilter.ts` (matchesFilter, chips), `rowMenu.ts` + `pickedMenu.ts`, `usePicked.ts`, `useGroups.ts`,
`useRefresh.ts` + `useMoveActions.ts`. 3. `LoadOrderRow.tsx` (renderRow, owns `pz-row`), `LoadOrderGrouped.tsx`,
`LoadOrderToolbar.tsx`, `LoadOrderSidePanels.tsx`; the shell last.
Tests: none of the logic. First: tests for matchesFilter, rowFrame, swatches. Manual check: drag/move, undo/redo,
group fold, filters, menus, multi-pick, jump to a dependency, auto-sort. Source-text tests (roles, stateAttrs,
screenSubjects) follow the code. Shared state: one `useLoadOrderState` object or a small context, not 20 props.
Comments: `docs/code/load-order.md` (undo history, filters, hidden mods and groups, sorting, menus).

### 8. src-tauri/src/api_lint.rs (2,235; tests 536, 5 live; ~260 comment lines)

Folder `api_lint/`: `names.rs` -> `classfile.rs` -> `lexer.rs` -> `defs.rs` + `definitions.rs` -> `guards.rs` +
`calls.rs` -> `mod_flags.rs` + `mod_read.rs` -> `game_index.rs` -> `check.rs` -> `health.rs` (WARMING) ->
`mod.rs` (GameApi, re-exports). Tests into `tests_classfile.rs`, `tests_lexer.rs`, `tests_check.rs`,
`tests_live.rs`.
Tests cover classfile, lexer, defs, calls, check, mod_read; game_index and health only by live tests: add a
test for reports_within with an empty cache first. Its class parser stays separate from java_patches'.
Comments: `docs/code/api-lint.md` (what it reads, name-only matching and blind spots, cache keys, guards and
version flags, the health time budget).

### 9. src/App.tsx (2,226; no tests; ~264 comment lines)

Files in `src/app/`: `appConsts.ts` -> `usePathsSettings.ts` -> `useProfileFromSources.ts` -> `useNotices.ts` ->
`useModToggles.ts` -> `usePatchActions.ts` -> `useLaunch.ts` -> `useModsSync.ts` -> `AppScreensA.tsx` +
`AppScreensB.tsx` (the tab switch) -> `AppShell.tsx` -> `useStartup.ts` + `useLinkEvents.ts` last (ordered
startup effects, kept in one hook each).
Tests: none; the helpers it calls (planner, playGate, startScreen, uiMode) keep theirs. Manual check: cold start
and splash, first-run tour, every tab, launch game and sandbox, toggle a mod, an error toast, patch update.
`useRunStateAttrs(paths);` and the rounded budget in roles.test.ts follow the code; `lazy()` stays at module scope.
Comments: `docs/code/app-shell.md` (startup phases, events listened to, launch gating, auto-save of profiles,
notices).

### 10. src-tauri/src/studio_link/mod.rs (1,974; tests 440; ~253 comment lines)

Siblings in `studio_link/`: `protocol.rs` -> `link_file.rs` -> `save_refs.rs` -> `sessions.rs` ->
`java_agents.rs` -> `install.rs` (include_str! paths valid only in this folder) -> `outbox.rs` (ACKS_LOCK) ->
`requests.rs` (+ drop_mods_tests) -> `watcher.rs` + `watcher_steps.rs` (WATCHER_STARTED) last. Tests into
`tests_protocol.rs`, `tests_saves.rs`.
Tests: `tests` covers almost every piece; none for start_copy/start_backup and watch_mod_list (manual: a copy
or backup from the game, change the list in the game and see the app follow); handle_requests partly.
LINK_MOD_ID is used ~30 times outside: keep the full re-export list.
Comments: `docs/code/studio-link.md` (the file protocol, request/ack renames, save references, session diffs,
Java agent sync, watcher polling).

### 11. src/components/health/HealthModule.tsx (1,892; no tests; ~184 comment lines)

Files in `health/`: `healthTabs.ts` (pure: tabs, sections, group codes, fixLabel, groupItems; re-export
HealthTab, App imports it) -> `usePending.ts` -> `useServerList.ts` -> `useCompatCopies.ts` -> `useHealthNav.ts`
-> `useHealthFixes.ts` (+ `healthFixDispatch.ts`) -> `HealthSubTabs.tsx` -> `IssueCard.tsx` -> `IssueGroup.tsx`
-> `HealthListView.tsx` + `HealthPanelsView.tsx` -> the shell.
Tests: first a test for sectionOf, groupItems, fixLabel. Manual: every Diagnostics tab, a fix, Fix all safe,
compatible copies, server list write. Source-text tests move to IssueCard/IssueGroup. localStorage keys keep
their names; renderers get one `ctx` object; IssueCard imports from healthTabs.ts, never the module.
Comments: `docs/code/health-module.md` (tabs and sections, grouping, pending fixes, compatible copies, the fix
table, Fix all safe rules).

### 12. src-tauri/src/java_patches.rs (1,808; tests 649; ~228 comment lines)

Folder `java_patches/`: test fixture DSL first to `test_support.rs` (#[cfg(test)]), then `classfile.rs` ->
`class_parse.rs` -> `patch.rs` -> `jar.rs` -> `overlaps.rs` -> `radar.rs` -> `mod_read.rs` -> `mod.rs`. Tests
into `tests_read.rs`, `tests_overlap.rs`, `tests_live.rs`.
Tests cover classfile, patch, jar, overlaps, mod_read; radar has none: write one (two fake mods, one overlap
issue) first. No statics.
Comments: `docs/code/java-patches.md` (the @Patch format, Byte Buddy names, overlap rules, jar cache key).

### 13. src-tauri/src/server_manager/mod.rs (1,670; tests 105; ~109 comment lines)

Siblings: `types.rs` -> `player_cmd.rs` -> `logs.rs` -> `quick_settings.rs` -> `console.rs` -> `mods_copy.rs` ->
`configs.rs` -> `process.rs` + `status.rs` (LAST_LAUNCH, LAST_LEFT_OUT, read from mcp/server_tools.rs) ->
`players/` (`mod.rs`, `bridge_file.rs`, `log_scan.rs`: the 310-line get_connected_players) -> `launch.rs` +
`launch_steps.rs` (cfg(windows) pairs move together). 16 commands: glob re-export.
Tests: status, process, player_cmd, configs, quick_settings have them; none for launch, players, logs, console,
mods_copy: a fixture test for the players parse first; manual: start/stop a server, send a command, open logs.
Comments: `docs/code/server-manager.md` (launch per OS, reused PIDs, "gave up" rules, player file freshness).

### 14. src-tauri/src/rules/learned.rs (1,596; tests ~419; ~201 comment lines)

Waits for the open `rules/` branch. Folder `learned/`: `model.rs` -> `jvm_crash.rs` -> `diary.rs` -> `log_read.rs`
-> tests split early (`tests/fixtures.rs`, `tests_read.rs`, `tests_record.rs`) -> `session.rs` -> `issues.rs` ->
`pending.rs` -> `record.rs` -> `learn.rs`. The `#[path]` of folder_tests changes with the folder.
Tests: frame_cause_tests, reads_java_s_crash_reports (crash); reads_the_link_s_diary; the log, record, issues and
pending tests in `tests`; folder_tests and on_this_pc (learn). None for learn_in_background (manual: learning
still runs). brain.rs and ~25 other names: re-export all, build_of stays pub(crate).
Comments: `docs/code/learned.md` (file format and versions, session thresholds, failed vs aborted starts, crashes,
the diary).

### 15. src/components/merger/MergerModule.tsx (1,591; no tests; ~147 comment lines)

Files in `merger/`: `mergerLogic.ts` (pure, with a new `mergerLogic.test.ts` first) -> `useSplitter.ts` ->
`OutOfDateBanner.tsx` -> `PackageOverview.tsx` -> `usePatchTargets.ts` -> `usePackages.ts` +
`usePackageActions.ts` -> `useFocusRequests.ts` -> `useConflictEditor.ts` + `useMergeActions.ts` ->
`WorkspaceTopBar.tsx`, `LockedSummary.tsx`, `ConflictWorkspace.tsx` -> the shell.
Tests: only mergerLogic (to write). Manual: open/close a package, save a conflict, rescan, focus from another
screen, the splitter, import/export. screenSubjects.test.ts:101 and the rounded budget (13) follow the code.
Comments: `docs/code/merger.md` (levels 1 and 2, locked packages, patch focus, auto-merge vs manual edits).

### 16. src-tauri/src/overrides.rs (1,565; tests ~489; ~214 comment lines)

Folder `overrides/`: tests split first (`scan_tests.rs`, `order_tests.rs`, `probe_tests.rs`) -> `types.rs` ->
`lexer.rs` -> `order.rs` -> `verdict.rs` -> `probe.rs` -> `cache.rs` (GAME, MODS statics) -> `shared.rs` ->
`scan.rs` + `scan_state.rs` last: the 305-line state machine becomes a struct with step methods, branch order
kept, under the scan tests after every edit.
Tests: scan_tests (lexer, scan), order_tests, probe_tests; cache only by `live` (manual: shared functions with a
real list); write_probe none (manual: the probe file is written).
Comments: `docs/code/overrides.md` (Lua lexer grammar, scan states, when a cut is certain, load order, probe
protocol).

### 17. src-tauri/src/rules/brain.rs (1,563; tests 323; ~159 comment lines)

Waits for the open `rules/` branch. Folder `brain/`: tests split first (`tests/mod.rs`, `tests_history.rs`,
`tests_findings.rs`) -> `mods_now.rs` -> `fixes.rs` -> `insights.rs` -> `prelaunch.rs` -> `history.rs` ->
`changes.rs` -> `suspects.rs` -> `reports.rs` + `marks.rs` -> `overview.rs` -> `paths_api.rs`.
Tests: changes, fixes, prelaunch, suspects, reports, marks, history, insights have them; none for overview,
index_drafts, paths_api: a small overview test first or a check in the Brain panel. Grep `brain::` before
removing anything.
Comments: `docs/code/brain.md`, linked to docs/BRAIN-JUDGE.md (thresholds, onset and suspect statistics, when a
fix worked, id renames).

### 18. src-tauri/src/load_order/mod_info.rs (1,488; tests 263; ~149 comment lines)

Folder `mod_info/`: `manifest.rs` -> `game_version.rs` -> `jar_version.rs` (its function-local CACHE moves with
it) -> `version_dirs.rs` -> `dirs.rs` -> `heuristics.rs` -> `parse.rs` + `parse_fields.rs` -> `scan/` (`mod.rs`,
`workshop.rs`, `local.rs`, `saved_order.rs`, a small ScanAcc struct for the shared maps) last.
Tests: jar_version_tests; version_folder_selection..., an_exact_id_wins... (version_dirs);
test_subscribed_workshop_ids_filtering (dirs); the_list_the_game_reads_wins..., switched_on_but_not_installed...
(scan). None for parse_mod_info, heuristics, clean_text_encoding: a parse fixture test first; manual: the Load
Order screen lists the same mods. pub(crate) names keep their visibility; `use super::` paths shift one level.
Comments: `docs/code/mod-info.md` (mod.info fields and encodings, version folders, game version from the jar,
scan precedence).

## Every file over 250 lines (2026-12-14)

Lines, path under `app/code/`. The first 18 have a plan above; the rest follow the same steps.

| # | Lines | File |
|---|---|---|
| 1 | 4747 | src-tauri/src/sandbox/mod.rs |
| 2 | 4734 | src-tauri/src/catalog/mod.rs |
| 3 | 3487 | src-tauri/src/lib.rs |
| 4 | 3331 | src-tauri/src/mcp/tools.rs |
| 5 | 2899 | src/services/tauri.ts |
| 6 | 2600 | src/types/index.ts |
| 7 | 2585 | src/components/load_order/LoadOrderModule.tsx |
| 8 | 2235 | src-tauri/src/api_lint.rs |
| 9 | 2226 | src/App.tsx |
| 10 | 1974 | src-tauri/src/studio_link/mod.rs |
| 11 | 1892 | src/components/health/HealthModule.tsx |
| 12 | 1808 | src-tauri/src/java_patches.rs |
| 13 | 1670 | src-tauri/src/server_manager/mod.rs |
| 14 | 1596 | src-tauri/src/rules/learned.rs |
| 15 | 1591 | src/components/merger/MergerModule.tsx |
| 16 | 1565 | src-tauri/src/overrides.rs |
| 17 | 1563 | src-tauri/src/rules/brain.rs |
| 18 | 1488 | src-tauri/src/load_order/mod_info.rs |
| 19 | 1480 | src-tauri/src/instance_manager/mod.rs |
| 20 | 1464 | src-tauri/src/compat/mod.rs |
| 21 | 1449 | src-tauri/src/server_manager/dedicated.rs |
| 22 | 1385 | src-tauri/src/profile_saves.rs |
| 23 | 1318 | src/components/browse/BrowseModule.tsx |
| 24 | 1302 | src-tauri/src/save_backup/mod.rs |
| 25 | 1299 | src/components/server/ServerModule.tsx |
| 26 | 1264 | src-tauri/src/patch_generator/publish.rs |
| 27 | 1252 | src/components/settings/SettingsModule.tsx |
| 28 | 1233 | src-tauri/src/media.rs |
| 29 | 1189 | src/components/instances/InstanceModule.tsx |
| 30 | 1153 | src/components/health/DoctorChat.tsx |
| 31 | 1144 | src-tauri/src/workshop/mod.rs |
| 32 | 1142 | src-tauri/src/server_manager/mp_test.rs |
| 33 | 1139 | src-tauri/src/error_report/mod.rs |
| 34 | 1129 | src/components/dev/DeveloperModule.tsx |
| 35 | 1105 | src-tauri/src/scripts/mod.rs |
| 36 | 1099 | src-tauri/src/vfs/mod.rs |
| 37 | 1081 | src-tauri/src/server_manager/java_mods.rs |
| 38 | 1070 | src-tauri/src/claude_agent/mod.rs |
| 39 | 1058 | src/components/sandbox/SandboxModule.tsx |
| 40 | 1052 | src-tauri/src/snapshots/store.rs |
| 41 | 1032 | src-tauri/src/patch_generator/packages.rs |
| 42 | 1028 | src/components/sandbox/DiagnosticsPanel.tsx |
| 43 | 1018 | src-tauri/src/steam_client/mod.rs |
| 44 | 1001 | src-tauri/src/snapshots/mod.rs |
| 45 | 961 | src-tauri/src/mod_meta.rs |
| 46 | 945 | src-tauri/src/server_manager/restarts.rs |
| 47 | 943 | src-tauri/src/devtools.rs |
| 48 | 939 | src-tauri/src/load_order/ini_parser.rs |
| 49 | 903 | src/components/load_order/ModInspector.tsx |
| 50 | 877 | src-tauri/src/security/mod.rs |
| 51 | 874 | src-tauri/src/server_browser/mod.rs |
| 52 | 864 | src-tauri/src/sandbox/option_text.rs |
| 53 | 850 | src-tauri/src/bisect/mod.rs |
| 54 | 842 | src/components/browse/ModDetail.tsx |
| 55 | 837 | src-tauri/src/diff_engine/lua.rs |
| 56 | 795 | src/components/saves/SavesModule.tsx |
| 57 | 784 | src-tauri/src/studio_home/moving.rs |
| 58 | 745 | src-tauri/src/java_seen.rs |
| 59 | 723 | src-tauri/src/discord.rs |
| 60 | 722 | src/components/common/ContextMenu.tsx |
| 61 | 704 | src/components/layout/StudioSidebar.tsx |
| 62 | 700 | src-tauri/src/workshop_publish.rs |
| 63 | 693 | src-tauri/src/disk_usage.rs |
| 64 | 681 | src-tauri/src/performance/mod.rs |
| 65 | 660 | src-tauri/src/java_links.rs |
| 66 | 659 | src-tauri/src/live.rs |
| 67 | 646 | src/components/load_order/ModPresets.tsx |
| 68 | 638 | src-tauri/src/compat/recipes.rs |
| 69 | 623 | src-tauri/src/whats_new/mod.rs |
| 70 | 611 | src-tauri/src/translate.rs |
| 71 | 605 | src-tauri/src/mcp/server_tools.rs |
| 72 | 594 | src-tauri/src/downloads.rs |
| 73 | 590 | src-tauri/src/shared_fixes.rs |
| 74 | 576 | src-tauri/src/rules/index.rs |
| 75 | 569 | src-tauri/src/snapshots/place.rs |
| 76 | 568 | src-tauri/src/translation_drafts.rs |
| 77 | 547 | src-tauri/src/instance_manager/unsubscribed.rs |
| 78 | 546 | src-tauri/src/sandbox/profiler.rs |
| 79 | 541 | src/components/common/menuSubject.ts |
| 80 | 539 | src/components/layout/StudioHeader.tsx |
| 81 | 537 | src/components/load_order/ModRow.tsx |
| 82 | 536 | src/components/server/JoinServers.tsx |
| 83 | 531 | src/theme/roles.test.ts |
| 84 | 524 | src/utils/doctorChat.ts |
| 85 | 519 | src-tauri/src/instance_manager/forget_missing.rs |
| 86 | 513 | src-tauri/src/rules/ficha.rs |
| 87 | 503 | src-tauri/src/mplint.rs |
| 88 | 501 | src-tauri/src/mod_install/mod.rs |
| 89 | 500 | src/components/maps/MapsModule.tsx |
| 90 | 490 | src/components/common/radialRules.ts |
| 91 | 490 | src-tauri/src/studio_home/mod.rs |
| 92 | 485 | src-tauri/src/workshop/polite.rs |
| 93 | 479 | src-tauri/src/server_manager/mod_sync.rs |
| 94 | 451 | src-tauri/src/mod_install/from_url.rs |
| 95 | 446 | src/components/sandbox/LivePanel.tsx |
| 96 | 439 | src-tauri/src/jobs.rs |
| 97 | 438 | src/theme/textKinds.ts |
| 98 | 437 | src-tauri/src/server_settings.rs |
| 99 | 433 | src/components/settings/TextKindsPanel.tsx |
| 100 | 429 | src-tauri/src/update_cycle/commands.rs |
| 101 | 425 | src-tauri/src/game_builds/data_dir.rs |
| 102 | 424 | src/components/common/RadialMenu.tsx |
| 103 | 421 | src-tauri/src/discord_commands.rs |
| 104 | 414 | src-tauri/src/nexus/mod.rs |
| 105 | 408 | src/components/load_order/RowHealth.tsx |
| 106 | 405 | src/components/sandbox/BisectPanel.tsx |
| 107 | 395 | src/components/common/HelpPanel.tsx |
| 108 | 394 | src-tauri/src/preset_manager/mod.rs |
| 109 | 394 | src-tauri/src/mcp/server.rs |
| 110 | 391 | src/components/merger/PackageList.tsx |
| 111 | 381 | src/components/common/menuSubject.test.ts |
| 112 | 378 | src/components/server/MpTestPanel.tsx |
| 113 | 378 | src-tauri/src/translations.rs |
| 114 | 378 | src-tauri/src/patch_generator/transfer.rs |
| 115 | 370 | src-tauri/src/studio_home/app.rs |
| 116 | 368 | src/components/mods/ModItem.tsx |
| 117 | 367 | src-tauri/src/lists.rs |
| 118 | 365 | src-tauri/src/platform.rs |
| 119 | 365 | src-tauri/src/map_cells/mod.rs |
| 120 | 364 | src/theme/kits.ts |
| 121 | 363 | src-tauri/src/game_builds/commands.rs |
| 122 | 360 | src/components/common/radialRules.test.ts |
| 123 | 357 | src/components/health/DiskPanel.tsx |
| 124 | 356 | src-tauri/src/mod_changelog.rs |
| 125 | 353 | src-tauri/src/sandbox/smooth_frames.rs |
| 126 | 350 | src/components/whatsnew/WhatsNewModule.tsx |
| 127 | 345 | src-tauri/src/sandbox/requires.rs |
| 128 | 345 | src-tauri/src/game_builds/mod.rs |
| 129 | 339 | src-tauri/src/steam_downloads.rs |
| 130 | 336 | src-tauri/src/window_prefs.rs |
| 131 | 329 | src-tauri/src/save_backup/maps.rs |
| 132 | 326 | src-tauri/src/appearance.rs |
| 133 | 323 | src-tauri/src/workshop/comments.rs |
| 134 | 320 | src-tauri/src/patch_generator/shim.rs |
| 135 | 319 | src-tauri/src/studio_copies/mod.rs |
| 136 | 318 | src/components/browse/common.tsx |
| 137 | 316 | src-tauri/src/performance/tests.rs |
| 138 | 316 | src-tauri/src/game_archive.rs |
| 139 | 311 | src/components/health/PerformancePanel.tsx |
| 140 | 307 | src-tauri/src/studio_home/tests.rs |
| 141 | 304 | src-tauri/src/update_cycle/stages.rs |
| 142 | 303 | src/components/health/DiagnosticsPanels.tsx |
| 143 | 302 | src/components/quick/QuickSearch.tsx |
| 144 | 298 | src/components/load_order/GroupPanel.tsx |
| 145 | 294 | src-tauri/src/game_memory.rs |
| 146 | 290 | src/components/server/DedicatedServerPanel.tsx |
| 147 | 286 | src-tauri/src/diagnostics/mod.rs |
| 148 | 283 | src-tauri/src/sandbox/load_times.rs |
| 149 | 280 | src-tauri/src/game_news/watch.rs |
| 150 | 278 | src-tauri/src/game_builds/freeze.rs |
| 151 | 274 | src-tauri/src/game_builds/appinfo.rs |
| 152 | 272 | src/components/home/SimpleHome.tsx |
| 153 | 270 | src/components/common/menuHelp.ts |
| 154 | 269 | src/utils/windows.ts |
| 155 | 269 | src/utils/doctorWords.ts |
| 156 | 267 | src/components/builds/gameBuilds.ts |
| 157 | 267 | src-tauri/src/sandbox/history.rs |
| 158 | 266 | src/components/server/RestartsPanel.tsx |
| 159 | 265 | src/theme/kitLoader.ts |
| 160 | 264 | src/services/uiSound.ts |
| 161 | 261 | src/theme/appearance.ts |
| 162 | 259 | src-tauri/src/game_builds/plan.rs |
| 163 | 257 | src-tauri/src/vfs/mod_patch.rs |
| 164 | 255 | src/theme/textKinds.test.ts |
| 165 | 251 | src-tauri/src/integrity.rs |
