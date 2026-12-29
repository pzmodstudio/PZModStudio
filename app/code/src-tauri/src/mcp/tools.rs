use super::protocol::{McpTool, ToolCallResult, ToolContent};
use crate::claude_agent;
use crate::diff_engine::lua::{three_way_merge_lua, validate_lua_syntax};
use crate::load_order::mod_info::scan_all_installed_mods;
use crate::instance_manager::{activate_instance, create_instance, list_instances};
use crate::patch_generator::{get_master_patch_status, list_merged_packages, save_draft_resolution};
use crate::sandbox::{
    close_pz_game, find_running_pz_pid, install_bridge_companion_mod, launch_pz_direct,
    list_available_log_files, read_game_ipc_response, read_log_file,
    write_game_ipc_command,
};
use crate::vfs::{scan_conflicts, StudioPaths};
use serde_json::{json, Value};
use std::fs::File;
use std::io::BufReader;
use std::path::Path;

/// Returns all tool definitions exposed by the MCP server.
pub fn get_available_tools() -> Vec<McpTool> {
    let mut tools = available_tools();
    tools.extend(super::server_tools::tools());
    tools.extend(super::brain_tools::tools());
    tools.extend(crate::doctor_memory::mcp::tools());
    tools
}

fn available_tools() -> Vec<McpTool> {
    vec![
        McpTool {
            name: "get_studio_paths".to_string(),
            description: "Auto-detects and returns Project Zomboid installation, Steam workshop, and user data directory paths, and studio_home: the Studio folder (home; null and legacy: true when the player has not chosen one, everything in the usual places: %APPDATA%/PZModStudio and Zomboid/PZModStudio_*) and where its pointer was read.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {}
            }),
        },
        McpTool {
            name: "get_game_status".to_string(),
            description: "Checks if ProjectZomboid64.exe is currently running on the system and returns its Process ID (PID).".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {}
            }),
        },
        McpTool {
            name: "launch_game".to_string(),
            description: "Launches ProjectZomboid64.exe process with configurable flags such as debug mode, windowed mode, and nosteam. With agent_mode=true it starts windowed, without -debug, parked behind other windows and without keeping focus (for Claude Agent play).".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "pz_install_dir": { "type": "string", "description": "Optional custom game installation path" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "debug_mode": { "type": "boolean", "description": "If true, launches with -debug flag (default: true, or false when agent_mode is true; under -debug the Lua debugger breaks on errors even inside pcall)" },
                    "windowed": { "type": "boolean", "description": "If true, forces windowed execution with -windowed (default: true)" },
                    "nosteam": { "type": "boolean", "description": "If true, launches with -nosteam (default: false)" },
                    "extra_args": { "type": "array", "items": { "type": "string" }, "description": "Optional extra game options (the game's own only: -debug, -windowed, -nosteam, -safemode, -cachedir=, -modfolders, +connect, ...; JVM options are refused)" },
                    "agent_mode": { "type": "boolean", "description": "Agent play preset: no -debug, -windowed, park the window and give focus back (default: false)" },
                    "park": { "type": "boolean", "description": "No longer acted on: a windowed game is always maximized while it boots and never kept from the player" },
                    "no_focus_steal": { "type": "boolean", "description": "Hand focus back to the previously focused window while the game boots (default: agent_mode)" },
                    "park_width": { "type": "integer", "description": "Unused since the launch no longer resizes the window (kept for old callers)" },
                    "park_height": { "type": "integer", "description": "Unused since the launch no longer resizes the window (kept for old callers)" },
                    "allow_second_instance": { "type": "boolean", "description": "Start another game while one runs (default: false: refused, two games on one Zomboid folder write the same save and options; give the second its own folder with -cachedir=)" }
                }
            }),
        },
        McpTool {
            name: "terminate_game".to_string(),
            description: "Closes the running game the way its window's X does (it saves on the way out) and waits for it; only when it has not closed after wait_seconds, or with force, is it ended at once (what it had not saved is lost). Without pid it closes the one game running; with two (a multiplayer test) give the pid or use mp_test_stop.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "pid": { "type": "integer", "description": "Optional specific Process ID (PID) to terminate. If omitted, terminates any ProjectZomboid64.exe" },
                    "force": { "type": "boolean", "description": "End it at once without letting it save (default: false)" },
                    "wait_seconds": { "type": "integer", "description": "How long to wait for a normal close before ending it at once (default 30, max 300)" }
                }
            }),
        },
        McpTool {
            name: "send_game_ipc_command".to_string(),
            description: "Sends an in-game IPC command (e.g. give_item, set_godmode, eval_lua) to a live Project Zomboid session via the Z_PZModStudio_Bridge companion mod.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "command": {
                        "type": "object",
                        "description": "The command object to execute. Example: {\"action\": \"give_item\", \"item\": \"Base.Axe\", \"equip\": true} or {\"action\": \"eval_lua\", \"code\": \"getPlayer():Say('Hello!')\"} or {\"action\": \"set_godmode\"}"
                    }
                },
                "required": ["command"]
            }),
        },
        McpTool {
            name: "get_game_ipc_response".to_string(),
            description: "Reads the latest execution response emitted by the in-game companion bridge mod.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "read_app_doc".to_string(),
            description: "Reads PZ Mod Studio's own help pages, written for the player: what each screen of the app does and how to use it (profiles, saves, monitor, mod-list, whats-new, health, browse, maps, merger, developer, servers, settings; \"index\" is the overview and the in-game Studio Link mod). With no page, lists them. Use it to answer how-to questions about the Studio as it really works.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "page": { "type": "string", "description": "Page name, e.g. \"mod-list\" (omit to list the pages)" },
                    "language": { "type": "string", "description": "en (default), es, pt-BR, fr, de, ru or zh-CN" }
                }
            }),
        },
        McpTool {
            name: "install_bridge_companion_mod".to_string(),
            description: "Installs the Z_PZModStudio_Bridge companion mod into the user's Zomboid/mods directory to enable live in-game Lua execution and item equipping. Optionally also installs the Z_ClaudeAgent mod.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "include_claude_agent": { "type": "boolean", "description": "If true, also installs the Z_ClaudeAgent companion mod used by the agent_* tools (default: false)" }
                }
            }),
        },
        McpTool {
            name: "install_claude_agent_mod".to_string(),
            description: "Installs (or brings back to this build's copy) the Agent mod, Z_ClaudeAgent (shown as \"PZ Mod Studio - Agent\"), into Zomboid/mods. Any AI agent can use it, not only Claude: it runs Lua sent by the agent_* tools in the main menu, new-game/sandbox/character screens, spawn select and in game (also while paused). The Studio already installs it for everyone with the Link, switched off and in its \"PZ Mod Studio\" group: switch it on in the profile you test with (the Mod List, or the game's Mods list).".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "agent_eval_lua".to_string(),
            description: "Runs Lua in the live game through the Z_ClaudeAgent mod (works in the main menu and in game) and waits for the answer. The code may `return` a value; it comes back serialized (JSON when possible). The global CA has helpers: CA.state(), CA.ui(filter), CA.find(text), CA.click(text), CA.answer('YES'|'NO'|'OK'), CA.stats(), CA.zombies(r), CA.speed(n), CA.walkTo(x,y,z), CA.inventory(), CA.methods(obj,filter), CA.fields(obj,filter), CA.task(name,ms,fn)/CA.untask(name), CA.log(...).".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "code": { "type": "string", "description": "Lua source to run, e.g. \"return CA.state()\"" },
                    "wait_idle_ms": { "type": "integer", "description": "Before running the code, wait up to this long for the player's timed-action queue to empty (polls CA.busy().actions until 0). Default: 0 (no wait)" },
                    "timeout_ms": { "type": "integer", "description": "How long to wait for the answer (default: 15000)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                },
                "required": ["code"]
            }),
        },
        McpTool {
            name: "agent_ui_list".to_string(),
            description: "Lists visible UI elements (buttons, ticks, combos, text entries, labels) with type, position, size and label via CA.ui(filter). Works in menus and in game.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "filter": { "type": "string", "description": "Optional case-insensitive label substring or exact type name (e.g. ISButton)" },
                    "timeout_ms": { "type": "integer", "description": "How long to wait for the answer (default: 15000)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "agent_ui_click".to_string(),
            description: "Clicks a visible button or menu entry by its text via CA.click(text) (exact label first, then substring). Retries while the element is not found yet, since menus build over several frames.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "text": { "type": "string", "description": "Visible label of the element to click" },
                    "type_name": { "type": "string", "description": "Optional UI type to restrict the match (e.g. ISButton)" },
                    "retry_ms": { "type": "integer", "description": "Keep retrying (about once per second) while the answer is 'not found' for up to this long (default: 20000, 0 = single try)" },
                    "timeout_ms": { "type": "integer", "description": "How long to wait for the answer (default: 15000)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                },
                "required": ["text"]
            }),
        },
        McpTool {
            name: "agent_dialog_answer".to_string(),
            description: "Answers the front-most modal dialog via CA.answer(answer). Works even when UI mods hide the vanilla buttons.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "answer": { "type": "string", "enum": ["YES", "NO", "OK"], "description": "Dialog answer (default: YES)" },
                    "timeout_ms": { "type": "integer", "description": "How long to wait for the answer (default: 15000)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "agent_game_state".to_string(),
            description: "Returns CA.state(): whether in game, main screen visibility, paused, game speed, in-game time and player position/dead flag.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "timeout_ms": { "type": "integer", "description": "How long to wait for the answer (default: 15000)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "capture_game_screenshot".to_string(),
            description: "Captures the Project Zomboid main window to a PNG with PrintWindow (works while the window is covered by other windows; a minimized window is restored behind the others first). Returns the saved path.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "path": { "type": "string", "description": "Output .png path in the temp folder or the Zomboid folder (default: <temp>/pz-mod-studio/game_screenshot.png)" },
                    "max_width": { "type": "integer", "description": "Downscale to at most this width in pixels, 0 = full size (default: 1280)" }
                }
            }),
        },
        McpTool {
            name: "game_window".to_string(),
            description: "Controls the Project Zomboid window without stealing focus: park (restore if minimized, move to 0,0, resize, send behind all windows, no activation), minimize (no activation), show (restore and bring to the foreground), info (rect, client size, foreground, minimized).".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "mode": { "type": "string", "enum": ["park", "minimize", "show", "info"], "description": "Window action" },
                    "width": { "type": "integer", "description": "Width for park (default: 1280)" },
                    "height": { "type": "integer", "description": "Height for park (default: 720)" }
                },
                "required": ["mode"]
            }),
        },
        McpTool {
            name: "game_click_window".to_string(),
            description: "Posts a left click (WM_MOUSEMOVE + WM_LBUTTONDOWN/UP) at a fraction of the game window's client area without focusing it. Used e.g. to get past the black 'click to start' screen, where Lua does not run.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "x_frac": { "type": "number", "description": "Horizontal position as a fraction of the client width, 0..1 (default: 0.5)" },
                    "y_frac": { "type": "number", "description": "Vertical position as a fraction of the client height, 0..1 (default: 0.5)" }
                }
            }),
        },
        McpTool {
            name: "agent_enter_game".to_string(),
            description: "After Continue/Play: waits for the world to load and gets past the black 'click to start' screen (GameLoadingState suppresses Lua, so the mod cannot answer there). Polls CA.state() every ~3 s; once the mod has been silent for more than 20 s it posts a centre click each round. Returns clicks sent and the final state.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "timeout_ms": { "type": "integer", "description": "Give up after this long (default: 300000)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "game_send_key".to_string(),
            description: "Posts a key press (WM_KEYDOWN/WM_KEYUP with scan codes) to the Project Zomboid window without focusing it. Modifiers are pressed first and released last. Keys: A-Z, 0-9, F1-F12, ESC, SPACE, TAB, ENTER, BACKSPACE, DELETE, INSERT, HOME, END, PAGEUP, PAGEDOWN, UP/DOWN/LEFT/RIGHT, SHIFT, CTRL, ALT, SEMICOLON, APOSTROPHE, COMMA, PERIOD, MINUS, EQUALS, TILDE.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "key": { "type": "string", "description": "Key or combination, e.g. \"O\", \"SHIFT+O\", \"F9\", \"ESC\"" },
                    "hold_ms": { "type": "integer", "description": "How long to hold the keys down (default: 80)" }
                },
                "required": ["key"]
            }),
        },
        McpTool {
            name: "get_monitor_logs".to_string(),
            description: "Reads recent lines from Project Zomboid's console.txt log file, with optional line limit and error filtering.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": {
                        "type": "string",
                        "description": "Optional custom path to the user Zomboid folder (e.g. C:\\Users\\Name\\Zomboid)"
                    },
                    "max_lines": {
                        "type": "integer",
                        "description": "Maximum number of lines to retrieve from the end of console.txt (default: 100)"
                    },
                    "errors_only": {
                        "type": "boolean",
                        "description": "If true, only returns lines containing ERROR, Exception, Stacktrace, or Callframe"
                    }
                }
            }),
        },
        McpTool {
            name: "cards_from_log".to_string(),
            description: "The Monitor's cards for a saved log file (a DebugLog from Zomboid/Logs, a copied console.txt or a player's log): the same card maker and grouping as get_crash_diagnostics, without touching console.txt or the Zomboid folder. Read-only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "path": { "type": "string", "description": "Absolute path of the log file" }
                },
                "required": ["path"]
            }),
        },
        McpTool {
            name: "get_crash_diagnostics".to_string(),
            description: "Scans console.txt in real time to extract Lua and Java exceptions, stacktraces, and actionable repair cards for PZ Build 41 & 42.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": {
                        "type": "string",
                        "description": "Optional custom path to the user Zomboid folder"
                    }
                }
            }),
        },
        McpTool {
            name: "game_memory".to_string(),
            description: "The memory the game's Java may use (-Xmx in ProjectZomboid64.json): now, the PC's, the most the Studio offers (half the PC's), what it suggests for the active mod list, the active profile and whether it has its own value, and the recent sessions that ran out of memory. With mb it sets the value from the next start, keeps it as the active profile's (switching that profile on gives it back) and as the last chosen; refused while the game runs.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "mb": { "type": "integer", "description": "Memory to give the game, in MB (2048 up to half the PC's); leave out to only read" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom path to the user Zomboid folder" },
                    "pz_install_dir": { "type": "string", "description": "Optional game folder" }
                }
            }),
        },
        McpTool {
            name: "get_mod_game_time".to_string(),
            description: "Which mods cost the game the most time while it runs: the Studio's in-game profiler (PZModStudio_Profiler) times every event handler of every mod and this adds them up per mod (ms, share of real time, longest single call, top handlers with file:line). With on=true/false it switches measuring on (the profiler first in default.txt and in the last-played save's mods.txt; it starts with the next game launch) or off. Without on it only reads.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "on": { "type": "boolean", "description": "Switch measuring on or off; leave out to only read the last measurement" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom path to the user Zomboid folder" },
                    "workshop_dir": { "type": "string", "description": "Optional Steam Workshop content folder (108600)" }
                }
            }),
        },
        McpTool {
            name: "list_installed_mods".to_string(),
            description: "Scans and lists all installed Project Zomboid mods from Steam Workshop and local user mods folder, including mod IDs, names, versions, and compatibility tags.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "pz_install_dir": { "type": "string", "description": "Optional custom game install directory" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string", "description": "Optional custom workshop content directory (e.g. 108600)" }
                }
            }),
        },
        McpTool {
            name: "sort_mod_load_order".to_string(),
            description: "Sorts a load order with the game's own mod.info rules: each mod after what it requires and its loadModAfter mods, before its loadModBefore mods, everything else kept in place, PZ Mod Studio packages last. Read-only: returns {order, moved, cycle}. Defaults to the active list in default.txt.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string" },
                    "workshop_dir": { "type": "string" },
                    "order": { "type": "array", "items": { "type": "string" }, "description": "Mod ids to sort instead of default.txt" }
                }
            }),
        },
        McpTool {
            name: "get_mod_health".to_string(),
            description: "Checks the active mod list (Zomboid/mods/default.txt) against the installed mods using the game's own rules: mods not installed, not loadable on the installed build (B41-only, versionMin/versionMax), invalid mod.info, missing or disabled dependencies, dependencies loading after their dependents, loadModAfter/loadModBefore order, incompatible pairs, duplicates. Read-only. Each issue has a severity, a code and suggested fixes.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string" },
                    "workshop_dir": { "type": "string" },
                    "active_mod_ids": { "type": "array", "items": { "type": "string" }, "description": "Load order to check instead of default.txt" },
                    "include_catalog": { "type": "boolean", "description": "Also return every installed mod (large)" }
                }
            }),
        },
        McpTool {
            name: "get_error_report".to_string(),
            description: "Everything needed to fix one error from the player's last session, as Markdown: the log line, the lines around it, the installed game build, the mod the game blamed (id, version, Workshop link, folder, requirements) and the source of the file that failed (the log names only the file: when the mod ships several loaded files of that name, the one that has the error's line, else all of them, said so). Reads console.txt and the installed mods; changes nothing. Without arguments it reports the most recent error the game attributed to a mod, and lists the others. Use `index` to walk back through them, or `raw_error` to pick one by its log line.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "index": { "type": "integer", "description": "0 is the most recent attributed error, 1 the one before it, and so on" },
                    "raw_error": { "type": "string", "description": "Report on the attributed error whose log line contains this text" },
                    "user_zomboid_dir": { "type": "string" },
                    "workshop_dir": { "type": "string" },
                    "pz_install_dir": { "type": "string" }
                }
            }),
        },
        McpTool {
            name: "scan_mod_conflicts".to_string(),
            description: "Scans active mods for Virtual File System (VFS) conflicts: files two or more mods ship at the same path, where the game uses one copy. Byte-identical copies, translations (the game reads every mod's) and script definitions (get_mod_health reports those) are left out and only counted in left_out.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "pz_install_dir": { "type": "string" },
                    "user_zomboid_dir": { "type": "string" },
                    "workshop_dir": { "type": "string" }
                }
            }),
        },
        McpTool {
            name: "validate_lua_syntax".to_string(),
            description: "Validates Lua code syntax using full_moon AST parser, returning precise line, column, and syntax error messages if invalid.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "code": { "type": "string", "description": "The raw Lua code to validate" }
                },
                "required": ["code"]
            }),
        },
        McpTool {
            name: "merge_lua_scripts".to_string(),
            description: "Performs a line-based 3-way merge (like git) of Lua scripts: Base (vanilla), Target A (Mod A) and Target B (Mod B). Changes in different lines are combined; lines both changed come back as conflicts; the result's Lua syntax is checked with full_moon.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "base": { "type": "string", "description": "Vanilla base Lua script" },
                    "target_a": { "type": "string", "description": "Variant A Lua script" },
                    "target_b": { "type": "string", "description": "Variant B Lua script" }
                },
                "required": ["base", "target_a", "target_b"]
            }),
        },
        McpTool {
            name: "get_master_patch_status".to_string(),
            description: "Queries the current status of Z_PZModStudio_MasterPatch package, including generated patches and draft resolutions.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "package_folder_name": { "type": "string", "description": "Package folder name (default: MasterPatch)" }
                }
            }),
        },
        McpTool {
            name: "save_draft_resolution".to_string(),
            description: "Saves a resolved Lua script or PZ data definition directly into the active Master Patch draft resolutions.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "package_folder_name": { "type": "string", "description": "Package folder name (default: MasterPatch)" },
                    "relative_path": { "type": "string", "description": "Relative file path inside the mod (e.g. media/lua/shared/ISInventoryPane.lua)" },
                    "resolved_content": { "type": "string", "description": "The merged or patched file content" },
                    "status": { "type": "string", "description": "Resolution status: MANUAL, AST_AUTO, or AI_RESOLVED (default: AI_RESOLVED)" }
                },
                "required": ["relative_path", "resolved_content"]
            }),
        },
        McpTool {
            name: "publish_file_into_package".to_string(),
            description: "Puts one corrected file into a Studio package and publishes it in place: everything the package already holds is published again beside it, a packaged package stays packaged, and the game reads the file on its next launch. This is how a mod's own file is patched without touching the mod: the package loads last, so the game reads the package's copy of that path. Prefer this over save_draft_resolution + a manual publish. Refused while the game runs (it holds the package's files); a publish that cannot replace the package changes nothing, its drafts included.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "package_folder_name": { "type": "string", "description": "Package folder (default: the active profile's package; one built for another profile is never written, the active profile's own takes the file and the result says instead_of)" },
                    "relative_path": { "type": "string", "description": "The path the game reads, e.g. media/lua/shared/aFancyHandwork.lua" },
                    "content": { "type": "string", "description": "The whole corrected file" }
                },
                "required": ["relative_path", "content"]
            }),
        },
        McpTool {
            name: "get_frame_report".to_string(),
            description: "Frame times and per-mod Lua costs of the current session, from what the Viewpoint Smooth Frames mod (Workshop 3816784011) writes to console.txt once a minute: update rate (historical fps key, not presentation), 1% low, update intervals over 25/50/100 ms, GC time, chunks loaded, and for each mod its ms per second of play, its worst single update and its costliest handlers (file:line). Read-only; null when the mod is not on or wrote nothing yet.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "remove_file_from_package".to_string(),
            description: "Takes one file out of a Studio package and publishes it again without it; the game reads the mod's own copy of that path on its next launch. `file` is the path in the package or just the file's name. Refused while the game runs (it holds the package's files); a removal that cannot replace the package changes nothing, its draft included, so it can be tried again.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "package_folder_name": { "type": "string", "description": "Package folder (default: Z_PZModStudio_MergedPatch)" },
                    "file": { "type": "string", "description": "media/lua/client/MoodlesIn.lua, or MoodlesIn.lua" }
                },
                "required": ["file"]
            }),
        },
        McpTool {
            name: "keep_mod_version".to_string(),
            description: "Keeps the mod as it is installed today in the Studio's version store (Zomboid/PZModStudio_Versions, or the folder chosen with mod_versions_settings; each file once by content, so it costs only what differs from versions already kept), for when a Workshop update breaks a save. Kept by hand, the store's cap never drops it. The app also keeps the installed version of every Workshop mod a profile uses by itself. Returns the kept version (path, date, modversion); use_mod_version puts it back.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string", "description": "Optional Workshop content directory" },
                    "mod_id": { "type": "string", "description": "The mod id as in mod.info" }
                },
                "required": ["mod_id"]
            }),
        },
        McpTool {
            name: "list_mod_versions".to_string(),
            description: "The earlier versions of mods the Studio kept on this PC (Steam keeps none and offers no way to download one). With mod_id: that mod's versions, newest first, each with kept_at, version (modversion), published (when its author published it), kind (auto: kept by the app by itself; kept: by hand; copy: a plain copy from before the store), current (the one Steam has installed now), in_use (put back: the game uses it from Zomboid/mods), bytes and path (pass it to use_mod_version), and the store's folder. Without: the store's folder (folder, default_folder, folder_chosen), its settings (enabled, cap_bytes: 10 GB by default) and drive (guard: disk, free_bytes, total_bytes, reserve_bytes = 15% of the drive, which is always left free, cap_effective, limited = the drive's free space is what limits the cap) and its last round (items used/kept, mods left out for lack of room, bytes, earlier versions, cap_effective, limited_by_disk). keep_now: true runs a round of keeping first (refused while the game runs). Read-only otherwise.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "mod_id": { "type": "string", "description": "The mod id as in mod.info (optional)" },
                    "keep_now": { "type": "boolean", "description": "Keep the installed version of every used Workshop mod first (default false)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string", "description": "Optional Workshop content directory" }
                }
            }),
        },
        McpTool {
            name: "mod_versions_settings".to_string(),
            description: "The kept-versions store's settings, as in Settings > App. Without arguments: the summary list_mod_versions gives. store_dir moves the store to that folder (an empty or new folder is used as it is; one with other files, or a drive's root, gets a PZModStudio_Versions folder inside): every file is copied and read back against its hash, then the old folder is removed (on one drive it is renamed), and local copies in use are pointed at the new folder. Refused while the game runs, while a round of keeping runs, and inside Steam's Workshop folder, the game's folder, Zomboid/mods or Zomboid/Saves. cap_gb sets the cap (the player's choice from then on); enabled switches keeping by itself. Whatever the cap, a round never leaves the store's drive with less than 15% of its size free. Returns { moved, summary }.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "store_dir": { "type": "string", "description": "Folder to move the store to, e.g. D:/PZModStudio_Versions (optional)" },
                    "cap_gb": { "type": "number", "description": "The cap in GB (optional; at least 0.25)" },
                    "enabled": { "type": "boolean", "description": "Keep versions by itself in the background (optional)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string", "description": "Optional Workshop content directory" },
                    "pz_install_dir": { "type": "string", "description": "Optional game install directory" }
                }
            }),
        },
        McpTool {
            name: "use_mod_version".to_string(),
            description: "Puts a kept version of a mod back: written into Zomboid/mods as a local copy that the game reads instead of the Workshop one (the Studio starts the game with -modfolders mods,workshop,steam). The Workshop folder is never touched, so Steam does not undo it. Refused while the game runs, and when Zomboid/mods already has a folder of that name the Studio did not put there. Diagnostics then says kept_version_in_use; back_to_workshop_version undoes it.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "path": { "type": "string", "description": "The version's path from list_mod_versions" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                },
                "required": ["path"]
            }),
        },
        McpTool {
            name: "back_to_workshop_version".to_string(),
            description: "Undoes use_mod_version: the kept version in use for that mod goes from Zomboid/mods to Zomboid/PZModStudio_Backups/mods and the game reads the Workshop copy again. The kept version stays in the store. Refused while the game runs and while a server's Mods= lists the mod.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "mod_id": { "type": "string", "description": "The mod id as in mod.info" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string", "description": "Optional Workshop content directory" }
                },
                "required": ["mod_id"]
            }),
        },
        McpTool {
            name: "make_compatible_copy".to_string(),
            description: "What Diagnostics offers as \"make_compatible_copy\": copies a Workshop mod the installed build will not load, or loads with errors, into Zomboid/mods and adapts the copy (version limits, require paths Build 42 moved, JSON translations); the Workshop original is never touched and the copy wins over it. Returns the folder, what was changed and what could not be fixed. With replace_existing a folder of that name already in Zomboid/mods is replaced. Refused while the game runs. remove_compatible_copy undoes it.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "mod_id": { "type": "string", "description": "The mod id as in mod.info" },
                    "replace_existing": { "type": "boolean", "description": "Replace a copy already in Zomboid/mods (default false)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string", "description": "Optional Workshop content directory" }
                },
                "required": ["mod_id"]
            }),
        },
        McpTool {
            name: "remove_compatible_copy".to_string(),
            description: "Back to the original: moves a fixed copy out of Zomboid/mods (to Zomboid/PZModStudio_Backups/mods) so the game reads the Workshop mod again. Refused while the game runs.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "folder": { "type": "string", "description": "The copy's folder name in Zomboid/mods (the folder make_compatible_copy returned)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                },
                "required": ["folder"]
            }),
        },
        McpTool {
            name: "shared_fixes".to_string(),
            description: "The fixes a shared list (.pzpack) carries to another PC as recipes, never as the mods: fixed copies (the receiver's Studio makes the same from their copy) and patched jars (only the changed bytes, with the SHA-256 of the jar and of each class before and after; applied only to exactly that jar, in a copy in Zomboid/mods, the Workshop folder untouched). action `list` (default): the fixes this PC would put in a pack for mod_ids (default: the active list). `record`: keeps a jar patch made here (Zomboid/PZModStudio_JarPatches.json) from `original` and `patched` (paths of the two jars, same files inside), with mod_id, jar (path inside the mod folder, as 42/media/java/x.jar) and note. `apply`: repeats the fixes of a pack (fixes: the pack's fixes array) here; refused while the game runs.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "action": { "type": "string", "enum": ["list", "record", "apply"] },
                    "confirmed": { "type": "boolean", "description": "For apply only. Set true after the user has approved these exact fixes from a trusted source." },
                    "mod_ids": { "type": "array", "items": { "type": "string" } },
                    "mod_id": { "type": "string" },
                    "workshop_id": { "type": "string" },
                    "jar": { "type": "string" },
                    "original": { "type": "string" },
                    "patched": { "type": "string" },
                    "note": { "type": "string" },
                    "fixes": { "type": "array" },
                    "user_zomboid_dir": { "type": "string" },
                    "workshop_dir": { "type": "string" }
                }
            }),
        },
        McpTool {
            name: "compat_author_suggestion".to_string(),
            description: "For a mod the Studio keeps a fixed copy of: a note in English for the mod's author, ready to paste in the mod's Workshop comments. It says what kept the mod from running on the installed build and lists, file and line, each line as published beside the line that works here, as a suggestion with the working example. Made by comparing the Workshop original with the copy. Read-only; nothing is sent.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "mod_id": { "type": "string", "description": "The mod id as in mod.info" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string", "description": "Optional Workshop content directory" }
                },
                "required": ["mod_id"]
            }),
        },
        McpTool {
            name: "save_remove".to_string(),
            description: "Takes a save out of the game's saves folder. Nothing is deleted: its folder goes to the Studio's bin (Zomboid/PZModStudio_Backups/saves), from where saves_bin puts it back or deletes it; its zip backups stay. Refused while the game runs, and for the world of the Studio server that is running. Returns where it went.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "save_id": { "type": "string", "description": "<mode>/<world>, as save_inside takes it" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                },
                "required": ["save_id"]
            }),
        },
        McpTool {
            name: "save_rename".to_string(),
            description: "Gives a save another name: its folder, its zip backups and what the Studio remembers of it. Refused while the game runs, for a name that is taken or is not a plain folder name, and for a multiplayer save the game or a server finds by that name (a server's world, a server joined); a hand-made copy beside one of those can be renamed. Returns the new <mode>/<world>.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "save_id": { "type": "string", "description": "<mode>/<world>" },
                    "new_name": { "type": "string", "description": "The new world name" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                },
                "required": ["save_id", "new_name"]
            }),
        },
        McpTool {
            name: "saves_bin".to_string(),
            description: "The bin of removed saves. action 'list' (default): each with mode, folder, the name it had, bytes, when removed. 'restore' (mode, folder): back among the saves under its name; refused while the game runs or when that name is taken. 'delete' (mode, folder): that one deleted from the disk for good. 'empty': every one deleted for good. Deleting cannot be undone; zip backups are not touched. Returns the list after the action, and bytes freed.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "action": { "type": "string", "enum": ["list", "restore", "delete", "empty"] },
                    "mode": { "type": "string", "description": "For restore/delete: the save's mode (Apocalypse, Sandbox, Multiplayer...)" },
                    "folder": { "type": "string", "description": "For restore/delete: its folder in the bin, as 'list' gives it" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "saves_lost".to_string(),
            description: "Saves that are no longer on disk (deleted in the game, for one) and still have backups. action 'list' (default): each with its id, its backups (file, when, size, reason) and what the zips take. 'recover' (save_id, file optional: default the newest): the save is made again from that backup; refused while the game runs. 'delete' (save_id): every backup of that lost save deleted for good; refused while the save exists. Returns the list after the action.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "action": { "type": "string", "enum": ["list", "recover", "delete"] },
                    "save_id": { "type": "string", "description": "<mode>/<world> of the lost save" },
                    "file": { "type": "string", "description": "For recover: the backup's file name (default: the newest)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "remove_local_mod".to_string(),
            description: "Takes a mod that is only a folder in Zomboid/mods (put there by hand; nothing to unsubscribe from) out of it: the folder is moved to Zomboid/PZModStudio_Backups/mods, nothing is deleted. Refused while the game runs, for a mod that is switched on, that a server's Mods= lists, that is a link to a mod in development, or that is the Studio's own. Returns where the folder went.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "mod_id": { "type": "string", "description": "The mod id as in mod.info" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                },
                "required": ["mod_id"]
            }),
        },
        McpTool {
            name: "mp_check_mods".to_string(),
            description: "The multiplayer check: the calls a mod's client or shared Lua makes directly that the game, in multiplayer, only does on the server (the handlers of media/lua/server/ClientCommands.lua and Vehicles/VehicleCommands.lua, 42.21), one row per call with file, line, the game's handler as evidence, whether it sits in an isClient() branch (guarded) and whether the file mentions isClient() at all (aware). Checks only those calls. Default: every active mod.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "mod_ids": { "type": "array", "items": { "type": "string" }, "description": "Mod ids to check; default: the active list" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string" }
                }
            }),
        },
        McpTool {
            name: "scan_mod_security".to_string(),
            description: "What mods could do beyond modding, as heuristics (never a verdict): program files shipped (.exe, .dll, .bat, .ps1...), Java code whose classes reference running programs, shell commands, the network, class loading, Steam or browser credential files, Discord webhooks, input control (Build 42 runs a mod's Java with the player's rights, through ZombieBuddy), and Lua that calls what the game's own scripts never call (os.execute, io.popen, loadstring, dofile, a URL, a path outside the mod, obfuscation). Per mod: risk (info/low/medium/high), findings with rule, file, line and detail. Cached per mod until its files change. Default: the active list.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "mod_ids": { "type": "array", "items": { "type": "string" }, "description": "Mod ids to scan (default: the active list)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string", "description": "Optional Workshop content directory" }
                }
            }),
        },
        McpTool {
            name: "java_patches".to_string(),
            description: "Java patch radar: which classes each Java mod changes and where two mods change the same one. Read from each mod's jar (the one its mod.info names with javaJarFile=, found the way ZombieBuddy finds it) without running anything: the class-level @Patch(className, methodName) annotations of the package ZombieBuddy scans (javaPkgName=), which is how ZombieBuddy mods declare their patches. Per mod: jar, package, side (client/server-only jar), classes (target class -> method names; '<init>' is the constructors, '*' a wildcard), patch_count, not_applied (patches the jar has that ZombieBuddy does not apply, by reason: outside_package, zombiebuddy_class, exposer, experimental), patches_in_code (the jar's own code uses Instrumentation/ByteBuddy/ASM/Javassist directly: it can change classes in ways no annotation declares, unknown here), unknown (jar_missing, no_package, unreadable: nothing is guessed). With detail=true also every patch: target_class, target_method, patch_class, kind (advice: adds code before/after, several stack; delegation: replaces the method), effects declared on its methods (enter, exit, skip = can skip the original method, return = can change the return value, args = can change the arguments), by_code (not in the scanned package; the mod's own code hands its package to ZombieBuddy, possibly only in some cases). overlaps: one per class two or more of the mods patch, with kind same_method (the methods they share) or same_class (different methods), owner_mod when the class belongs to another mod's jar rather than the game (add-ons patching their framework), delegations_meet (more than one replaces the same method), and per mod its methods, effects and whether it replaces. An overlap is not a conflict: whether two patches clash depends on what each does, which is not read. Diagnostics shows the overlaps on the game's classes as java_patch_overlap (in_mod_health). Cached per mod until its jar or mod.info changes. Default: the active list.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "mod_ids": { "type": "array", "items": { "type": "string" }, "description": "Mod ids to read (default: the active list)" },
                    "detail": { "type": "boolean", "description": "Also list every patch of every mod (default false: classes and methods only)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string", "description": "Optional Workshop content directory" }
                }
            }),
        },
        McpTool {
            name: "java_links".to_string(),
            description: "What each Java mod's jar uses of the game that the installed build no longer has, read without running anything: every class, method and field of the game its class files name (constant pool), looked up in the installed projectzomboid.jar through superclasses and interfaces (a lookup that leaves the game's jar, e.g. into the JDK, counts as there), and ZombieBuddy @Patch targets (a class or method gone: ZombieBuddy skips the patch). Per mod: jar, broken (kind class/method/field/patch, class, member, descriptor, used_by: the mod's class, users: every class of the mod using it), total, checked (references looked up), unknown (jar_missing, no_package, unreadable, no_game_jar). Such code fails with NoClassDefFoundError/NoSuchMethodError/NoSuchFieldError when it runs, unless the mod checks first. seen: what the player's own sessions with this version showed (outcome fixed: another mod logged `[Tag] patched <class>` for every class using it, with fixers; failed: a linkage error naming it in the mod's stack, with sessions, on, when, error; clean: its Java loaded with no failure in N sessions), read from console.txt and the session logs the brain keeps. Diagnostics shows it as java_link_broken (fixed, or clean in 5+ sessions: info). Cached per mod until its jar or the game's jar changes. Default: the active list.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "mod_ids": { "type": "array", "items": { "type": "string" }, "description": "Mod ids to read (default: the active list)" },
                    "pz_install_dir": { "type": "string", "description": "Optional game install directory" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string", "description": "Optional Workshop content directory" }
                }
            }),
        },
        McpTool {
            name: "session_changes".to_string(),
            description: "What changed on disk while the game ran, for the last sessions the app watched (it notes every file's size and time when ProjectZomboid64.exe appears and compares when it goes): per place (game: the game's own folder, which the game never writes itself, Java crash reports left out; zomboid: the Zomboid folder without saves, logs, the console, options and the Studio's files; zombiebuddy: ~/.zombie_buddy) the files added, removed and changed (200 listed at most, total). Read-only; Diagnostics shows game-folder changes of the last session as game_folder_changed. Only sessions played while the app was open are known.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "game_live".to_string(),
            description: "The game as it runs now, the same snapshot as the Monitor's Live panel: running and PID; the process's memory (Windows), its Java limit (-Xmx) and CPU share; optional jvm_metrics (thread counts, uptime, garbage collector activity, not pause duration), display_metrics (Windows per-process 3D engine and dedicated and shared GPU memory, not displayed FPS), missing values are unknown; from the Studio Link (every 2 s in a game while the app runs): update cadence and interval over roughly 2 s, worst update interval over roughly 10 s (not presented FPS), mode, optional simulation and UI preparation measurements, histogram and gaps, Java heap used, the session's Lua errors by the mod blamed, whether its overlay shows and the overlay's own cost (ms per second); from the profiler when it runs (PZModStudio_Profiler, pz_profile_live.json every 2 s): each mod's Lua time over the last 10 s (ms, ms per second, share, calls, longest call); profiler_on (in the active list: runs from the next start; get_mod_game_time on:true turns it on); and history, points of the last 10 minutes (update cadence, longest update interval, memory, heap, CPU, Lua ms/s, errors) kept by the app while it runs. Read-only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "performance".to_string(),
            description: "Read-only Studio performance history. The app keeps up to 50 sessions with at least 3 measured minutes. metric_version 2 counts unique updates reported by Link or the Profiler. fps_median and fps_low are update rates (median and 5th percentile of sampled rates), NOT displayed FPS. interval_p95_upper_ms is a histogram bucket upper bound for the 95th percentile of update intervals up to 5 s. gap_ms tracks the longest reported larger gap. Legacy frame_p95_ms was a percentile of overlapping window maxima and must not be compared. History is newest first. Profiles include the latest measurement, optional vs_baseline and trend, load milestones, heap/RAM peaks, mod counts and optional top_mods. Comparisons need matching build and mode with current Link readings. Changes and Lua time identify leads, never proof of cause. Suggestion codes include measure_vanilla, remeasure, measure_profile, trend, turn_on_profiler, top_mod, inconclusive and all_good.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "server_settings".to_string(),
            description: "Every option of a server's settings (Zomboid/Server/<name>.ini and <name>_SandboxVars.lua), as the game lists them: read with name, or set options with set_server / set_sandbox (objects name -> value; sandbox names dotted, e.g. ZombieLore.Speed; enums by choice number from 1). The option list (type, default, range, label, help, choices, the mods' sandbox options) is what the Studio Link wrote at the game's main menu (Lua/PZModStudio_LinkSettings.txt); values are checked against it. Writing changes only those lines, keeps comments and order, adds a missing option where it belongs, backs both files up to PZModStudio_Backups/server_settings, and is refused while the Studio runs that server. Without name: the option list only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "name": { "type": "string", "description": "The server settings name (the .ini without extension)" },
                    "set_server": { "type": "object", "description": "Server options to set: name -> value" },
                    "set_sandbox": { "type": "object", "description": "Sandbox options to set: dotted name -> value" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "zb_exclusions".to_string(),
            description: "Java mods ZombieBuddy left out of the last session, read from its log: per mod its id, kind (signature: its .zbs did not verify against the key its author shows on Steam; denied: blocked by policy=prompt, a \"don't allow\" saved for that jar in ~/.zombie_buddy/mod_approvals.json or given in its window, shown again by holding Shift while the game loads (the Studio never edits that file); unapproved: blocked by another policy, e.g. a server's deny-new for a jar never allowed on this PC; other), ZombieBuddy's reason, the addons that failed for want of its classes (NoClassDefFoundError of its package: the tag they log under, or the class being exposed to Lua) and fatal (one of them stopped the game or server at boot). log: \"game\" (console.txt, default) or \"server\" (server-console.txt, the Studio's dedicated server). Read-only; Diagnostics reports the same as zb_excluded for mods on the list.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "log": { "type": "string", "enum": ["game", "server"], "description": "Which session's log (default game)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "function_overrides".to_string(),
            description: "Game Lua functions two or more active mods redefine, in run order: each redefinition with mod, file, line, keeps_original (it calls the version before it) and deferred (defined inside a function, so it runs later); per function the winner (the last that replaces without calling the one before) and the mods it cuts off (their change never runs), and fixed_by_moving_before when loading the winner before them fixes it. Read from the mods' Lua and the game's, cached. Diagnostics shows the cuts as function_overridden.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "active_mod_ids": { "type": "array", "items": { "type": "string" }, "description": "Mod ids in load order (default: the active list)" },
                    "only_cut": { "type": "boolean", "description": "Only the functions where a mod's change is cut off" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string", "description": "Optional Workshop content directory" },
                    "pz_install_dir": { "type": "string", "description": "Optional game install directory" }
                }
            }),
        },
        McpTool {
            name: "game_resources".to_string(),
            description: "What the game (each ProjectZomboid64.exe) and the Studio's dedicated server take now, read natively: memory used beside its Java heap limit, CPU share since the last call, and the PC's total and free memory.".to_string(),
            input_schema: json!({ "type": "object", "properties": { "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" } } }),
        },
        McpTool {
            name: "game_code_archive".to_string(),
            description: "The game's own Lua and scripts of every build the Studio has seen, kept once per build in Zomboid/PZModStudio_GameArchive/<build>/game.zip: the installed build, the folder, and each kept build (version, revision, jar size and date, files, bytes). archive_now keeps the installed build first when it is new.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "archive_now": { "type": "boolean", "description": "Keep the installed build now when it is not kept yet (default false)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "pz_install_dir": { "type": "string", "description": "Optional game install directory" }
                }
            }),
        },
        McpTool {
            name: "game_news".to_string(),
            description: "Project Zomboid's official news and the build of each Steam branch, as the Hub's News card shows them. Read-only. news: Steam's announcements (ISteamNews/GetNewsForApp, app 108600, no key), newest first: title, date, plain-text excerpt, the post's page; cached in Zomboid/PZModStudio_Cache/game_news.json, read again at most every 3 hours (news_error when the last try failed: the cache is shown). Branches: stable (public) and the pre-release, each with build_id and time_updated from SteamCMD's anonymous app_info_print 108600 (only when SteamCMD is already on this PC; at most every 4 hours; builds_source steamcmd), else from the news titles alone (builds_source news: build ids unknown); version as the news names it, null when no post matches the build; active false when the pre-release has the stable build. installed: the game's version, build id, branch and up_to_date (null when it cannot be told). events, newest first, from Zomboid/PZModStudio_GameBuilds.json: pre_release_new, stable_new (will_update: Steam will update the game), game_updated. refresh looks again first (news at most once a minute, SteamCMD every 15 minutes).".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "refresh": { "type": "boolean", "description": "Look again now instead of reading what was kept (default false)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "pz_install_dir": { "type": "string", "description": "Optional game install directory" }
                }
            }),
        },
        McpTool {
            name: "update_cycle".to_string(),
            description: "One update cycle for the game and the mods, as Novedades shows it. action view (default): the open cycles, newest first, each a stepper driven by what is on disk: pre_release (recommended to everyone, whether they try it or not: freeze, ready, keep; optional, marked optional: switch, data (its own data folder, done on its own without switching), play; phase prepare while a recommended step is open, then protected (ready for when it becomes stable) or during (trying it); try_it offered/open/hidden), stable (update, doctor, summary, clean) and game_update (doctor, summary, clean); each step done/current/todo/waiting/blocked/unknown/skipped with a reason (steam_moved, downloading, steam_will_update, after_update, play_once, needs_switch); done = every recommended step done, skipped or impossible; a stable or update after a pre-release carries protected (freeze/ready/keep: used with the frozen version or ready/total, skipped, missing); the facts read, readiness against the pre-release with what changed since the last reading (before -> now, newly, lost, ships), the Doctor's last run for the installed build and the after-the-update summary (per active mod: broke, fixed, still, quiet, from the brain's sessions of each build). action readiness: reads readiness again and keeps it (Zomboid/PZModStudio_UpdateCycle.json). action doctor: keeps the installed build's code (game_code_archive), compares it with the build kept before (files and Lua functions added/removed/changed; active mods with their own copy of a changed game file), runs check_mod_api for the active list on it, lists the index's known issues limited to the build before. action keep_plan: the active Workshop items without a kept copy of the version installed now, with sizes and the store's folder (nothing kept). action cleanup: what may go, with the space it frees (frozen builds older than the stable played, the pre-release's data folder once no pre-release is out, kept versions nobody uses); nothing is removed. action mark: key (a cycle's key, or mod:<workshop_id>:<time> for a mod update), mark (skip:<step>, try, not_now, clean, close), on (default true; false undoes it).".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "action": { "type": "string", "enum": ["view", "readiness", "doctor", "keep_plan", "cleanup", "mark"], "description": "Default view" },
                    "key": { "type": "string", "description": "mark: the cycle or event key" },
                    "mark": { "type": "string", "description": "mark: skip:<step>, try, not_now, clean or close" },
                    "on": { "type": "boolean", "description": "mark: false takes the mark back (default true)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "pz_install_dir": { "type": "string", "description": "Optional game install directory" }
                }
            }),
        },
        McpTool {
            name: "prerelease_readiness".to_string(),
            description: "Ready for the pre-release? Each active mod (the active profile's list, else default.txt) read with the game's own folder rules for the pre-release build (common/ + the highest version folder up to it, versionMin/versionMax compared on major.minor, a mod left out with every mod requiring it), against the build played now. Read-only. Per mod: status ships_folder (a folder for the target build: folder), blocked (versionMin/versionMax or no folder it can read; takes_down: the active mods that go with it), taken_down (loads by itself, but by: a mod it requires is blocked), same (no specific folder: loads what it loads now; the code may still call what the new build changed), unknown (reason not_installed / invalid_mod_info / off_now). Counts per status, from/to as major.minor, and loads: the list without what the target leaves out. The pre-release's version comes from Steam (the installed game when it is on the pre-release, else the news/branches the Studio watches); target (\"42.23\") gives it when unknown.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "target": { "type": "string", "description": "The pre-release's version (e.g. 42.23) when the Studio does not know it" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string", "description": "Optional Workshop content directory" },
                    "pz_install_dir": { "type": "string", "description": "Optional game install directory" }
                }
            }),
        },
        McpTool {
            name: "game_builds".to_string(),
            description: "Stable and pre-release side by side, read-only: Steam's install (chosen and mounted branch from appmanifest_108600.acf, build id, updating, ready, download bytes), Steam's branches (its own appinfo.vdf cache, else SteamCMD's record), the stable and pre-release versions, the frozen builds the Studio keeps (folder, version, build id, branch, bytes, linked bytes, behind_build/behind_version when Steam's branch moved on), SteamCMD-downloaded builds, the choices Play offers (key, kind steam/frozen/steamcmd, branch, data normal = the Zomboid folder / prerelease = its own -cachedir, problem), the pre-release data folder and whether it is made, a copy in progress, and the last launch's check (java.home in the data folder's console.txt: ok / wrong / no_log); judged: the build the Zomboid folder is judged for (build with plays, why, options) and steam_foreign: files Steam does not ship left in its install while it is on the pre-release. Build-dependent verdicts (catalog, get_mod_health, learned issues, fixed copies) follow the build each data folder plays; a build the folder does not play is a preview and no fixed copy is made or removed for it.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "pz_install_dir": { "type": "string", "description": "Optional game install directory" }
                }
            }),
        },
        McpTool {
            name: "check_mod_api".to_string(),
            description: "Names a mod's Lua calls that the installed build does not have, before the game is launched: a global call no one defines (not the game's Java globals or Lua, not the mod, not another active mod, not Lua itself), a method call (:name() no Java class and no Lua file defines, Kahlua's @LuaMethod names included), an Events.X.Add whose X nothing triggers or adds. Read from the installed projectzomboid.jar and media/lua (cached per build) and from each mod's Lua for the installed build's layers (cached per mod). A call the file also names without calling (if foo then, type(foo) == 'function') is taken as guarded and left out. Per finding: kind, name, file, line and a near known name when there is one. By name only: a method that some class has passes, a name built at run time is not seen, and a mod's Java (has_java) may define names Lua cannot show. Default: the active list.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "mod_ids": { "type": "array", "items": { "type": "string" }, "description": "Mod ids to check (default: the active list)" },
                    "active_mod_ids": { "type": "array", "items": { "type": "string" }, "description": "The list whose mods' definitions count as known, as the game loads it (requirements that are off included); default: default.txt" },
                    "pz_install_dir": { "type": "string", "description": "Optional game install directory" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string", "description": "Optional Workshop content directory" }
                }
            }),
        },
        McpTool {
            name: "save_inside".to_string(),
            description: "What a save holds, from its own databases (players.db, vehicles.db): each character with name, position (x, y, z), dead or alive and the item types it carries (counted); each vehicle with its script (Base.CarNormal), position, distance in squares from the first character and the item types in it. The items are read off the type names inside the game's blobs, so they are approximate (a reference to a type counts as one). Read-only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "save_id": { "type": "string", "description": "<mode>/<world>, e.g. Sandbox/2026-10-29_00-05-06 (list_saves of the Saves screen, or the Saves folder)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                },
                "required": ["save_id"]
            }),
        },
        McpTool {
            name: "save_mod_maps".to_string(),
            description: "Mod maps a save does not load. A save keeps the map folders it was made with (map_ver.bin) and the game never adds to them, so a map mod, or a mod with interiors on cells of its own (the RV interior mods), switched on after the save was made is loaded without its map: where its cells should be the game generates bare land. Without fix: for each save, the folders of its own mods that its list misses, each with the chunks the save already generated bare in its cells. With fix: true and save_id: backs the save up, puts those folders in front of its list (as a new game would) and moves the bare chunks out of the save into the backups folder. Refused while the game runs.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "save_id": { "type": "string", "description": "<mode>/<world>, e.g. Sandbox/2026-10-26_23-06-16; required with fix, otherwise narrows the report" },
                    "fix": { "type": "boolean", "description": "Apply the fix to save_id (game closed)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string" },
                    "pz_install_dir": { "type": "string" }
                }
            }),
        },
        McpTool {
            name: "save_profile_mods".to_string(),
            description: "Mods the active profile has on that a save does not load. In Build 42 a save loads with its own mod list (its mods.txt), not the profile, so a mod switched on after the save was made is not there when it loads. Without add: for each save of the active profile (or of no profile; a server's save and another profile's are left out), those mods in the profile's load order, with `map_mods`: the ones bringing map folders. With add: true and save_id: backs the save up, adds them to its list where the profile's order puts them (its own mods keep their places) and puts the map folders they bring in front of its map list (as save_mod_maps does). Refused while the game runs.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "save_id": { "type": "string", "description": "<mode>/<world>; required with add, otherwise narrows the report" },
                    "add": { "type": "boolean", "description": "Add them to save_id (game closed)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "workshop_item".to_string(),
            description: "What the Steam Workshop says about one item (its id or its page link): title, author, the builds it is tagged for, when it was posted and last updated, subscribers and favourites, size, tags, the full description (Steam BBCode), screenshots, videos and the items the author lists as required; and `installed`: Steam's record on this PC (null when not subscribed). Read from Steam's public Web API and the item's public page, no key or login, cached and polite, the same as the app's Explore page. Read-only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "id": { "type": "string", "description": "A Workshop id or its steamcommunity.com page link" },
                    "workshop_dir": { "type": "string", "description": "Optional custom .../workshop/content/108600" }
                },
                "required": ["id"]
            }),
        },
        McpTool {
            name: "workshop_search".to_string(),
            description: "Searches the Steam Workshop for Project Zomboid mods the way the app's Explore page does (its public browse page; no key or login, cached and polite): text, order, build, category, page. Each result has id, title, summary, builds, tags, subscribers, favourites, size, last update and page link; `total` and `pages`. Use workshop_item on a result for the full description and required items. Read-only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "text": { "type": "string", "description": "Words to search for" },
                    "sort": { "type": "string", "description": "relevance (default with text), trending, most_subscribed, recently_updated, newest, top_rated" },
                    "build": { "type": "string", "description": "\"41\" or \"42\": only items tagged for that build" },
                    "category": { "type": "string", "description": "A Workshop tag such as Vehicles, Map, Items, Interface" },
                    "page": { "type": "integer", "description": "1 and up (default 1)" },
                    "per_page": { "type": "integer", "description": "Up to 30 (default 30)" }
                }
            }),
        },
        McpTool {
            name: "workshop_comments".to_string(),
            description: "What people say about one Workshop item (its id or page link) in its public comment thread, newest first: per comment its author, the author's profile link, when (unix seconds and Steam's own wording), the text (plain, line breaks kept) and `by_author` (the item's author replying). `total` is how many the item has; page with `start` (0 = newest) and `count` (default 20, at most 50). `unavailable` carries Steam's reason when the thread is not public (an author with a private profile). Read from steamcommunity.com, no key or login, cached for five minutes and polite; the app's Explore page shows the same. Read-only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "id": { "type": "string", "description": "A Workshop id or its steamcommunity.com page link" },
                    "start": { "type": "integer", "description": "How many of the newest to skip (default 0)" },
                    "count": { "type": "integer", "description": "How many to read, 1 to 50 (default 20)" }
                },
                "required": ["id"]
            }),
        },
        McpTool {
            name: "workshop_downloads".to_string(),
            description: "The Downloads page as data: every Workshop item Steam is fetching for the game, one row each, read from Steam's own log (logs/workshop_log.txt) and the app's record of what it queued (Zomboid/PZModStudio_Downloads.json). Per row: `id`, `state` (waiting / downloading / installing / installed / failed), `why` (Steam's words when it failed), `origin` (kind collection_profile with collection and profile, profile, collection, list, explore, or steam: Steam fetched it without the app asking, an update or a subscription made elsewhere), `update` (a mod already on disk), `done_bytes`/`total_bytes` of Steam's running job and `job_others` (items sharing that job: Steam reports their bytes together), `asked_next`, `can_remove`. Finished rows stay a day. `steam` is the running job as the downloads bar shows it. Read-only: Steam lets no program pause one item; the app only asks Steam to take an item next or unsubscribes it, from the page.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "workshop_dir": { "type": "string", "description": "Optional Steam Workshop folder (steamapps/workshop/content/108600)" }
                }
            }),
        },
        McpTool {
            name: "community_index_lookup".to_string(),
            description: "What the Studio's mod index says about one mod (or every mod, without mod_id): builds it runs on, requires, incompatible with, load after, its Build 42 successor, and known issues each with the fix the Studio can apply (shim_patch, require_path, compatible_copy, none), every entry with the build it was seen on and whether it was verified or reported. Carried inside the app (app/release/community/index.json when it was built), nothing downloaded; the issues this player dismissed are left out.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "mod_id": { "type": "string", "description": "The id= line of mod.info; omit for the whole index" }
                }
            }),
        },
        McpTool {
            name: "learned_on_this_pc".to_string(),
            description: "What this PC learned from its own game and server sessions (Zomboid/PZModStudio_Learned.json; nothing is sent): every session log the game keeps (Zomboid/Logs) read once with the Monitor's card maker, which mods were on in which version, and the errors the game blamed on each. Returns sessions read (on the installed build), and per error a mod gave in 3 or more sessions with the same version on this build: mod, version, title, card code, file, line, the log line, seen (sessions with it) of on (sessions with the mod), first/last seen and closed (its last 5 sessions with the mod that could show it went without it: fixed, or no longer happening; a server or a menu-only game says nothing of an error seen only in a loaded save). A mod update starts its count again. Open ones for active mods are Diagnostics findings (learned_issue) unless the app's mod index already says it. learn_now reads new logs first (slow the first time: every kept log of the build).".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "mod_id": { "type": "string", "description": "Only this mod (id= line)" },
                    "learn_now": { "type": "boolean", "description": "Read the logs not read yet first (default false)" }
                }
            }),
        },
        McpTool {
            name: "brain_overview".to_string(),
            description: "What the Studio's brain tells from this PC's sessions (learned_on_this_pc's facts side by side): the recent sessions (how far each got: game/menu/started/none, clean exit or cut, out of memory, load seconds), insights (error_onset: when an active mod's repeated error began and what changed then, from the last session without it to the first with it: mods added/removed/updated, its place in the order, the game build; load_slower: loading a save takes much longer than before and what changed; game_update: three or more mods began failing right after a game update with none of them updated: the game changed), the fixes applied (noted once done, never when cancelled or failed; the same one within 10 minutes is one) and whether the mod's error stopped in the sessions after them that could show it (worked / not_worked / waiting / mod_off / no_errors_before), and the pre-launch warning for the active list (its last 3 sessions failed to start or ran out of memory, with what differs from the last one that loaded a save). Read-only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "active_mod_ids": { "type": "array", "items": { "type": "string" }, "description": "The list to judge (default: default.txt)" }
                }
            }),
        },
        McpTool {
            name: "brain_mod_history".to_string(),
            description: "One mod's history on this PC: sessions it was on (first, last), its place in the last load order, the versions seen with their sessions, each error the game blamed on it (seen of on since it began, first/last, stopped, and the onset: what changed when it began), the fixes applied to it and their outcome, sessions with it on that failed to start or ran out of memory. Read-only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "mod_id": { "type": "string", "description": "The mod's id= line" }
                },
                "required": ["mod_id"]
            }),
        },
        McpTool {
            name: "mod_notes_and_groups".to_string(),
            description: "The notes on mods and the active profile's groups, as the Mod List shows them: notes (the player's own, never written by the Studio), studio_notes (the Studio's, written by the Doctor or an agent, and the Studio's own on its mods), groups (name, mods, the player's note, the Studio's note, by_studio, hidden: out of sight in the Mod List with its mods, locked: the Studio's own \"PZ Mod Studio\" group with the Link, the Agent, the Mod Profiler and the Bridge when installed, whose name, mods and notes are not changed by hand; image: the file name of the group's picture in the Studio's media folder (pictures/groups; where it is: Settings > Appearance > Media), color: its accent colour, emerald/sky/violet/amber/rose/slate), and hidden_mods (the active profile's mods hidden from the Mod List; hidden mods and groups stay on and work, only their rows are out of sight). Read-only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": { "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" } }
            }),
        },
        McpTool {
            name: "studio_note".to_string(),
            description: "Writes, changes or (empty text) removes the Studio's note on a mod, shown in the Mod List apart from the player's and marked as the Studio's. The player's own note is never written, changed or removed by this tool. With group, the same for the Studio's note on a group of the active profile. The Studio's own mods (Link, Agent, Mod Profiler, Bridge, packages) and its \"PZ Mod Studio\" group keep the notes the Studio gives them: refused.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "mod_id": { "type": "string", "description": "The mod's id= line (or use group)" },
                    "group": { "type": "string", "description": "A group's name instead of a mod" },
                    "text": { "type": "string", "description": "The note; empty removes the Studio's note" }
                }
            }),
        },
        McpTool {
            name: "mod_group".to_string(),
            description: "Changes the active profile's groups of mods: action add (puts mod_ids in group, making it, marked as made by the Studio, when new), remove (takes mod_ids out; a group left empty goes only when the Studio made it and it has no note, picture or colour of the player's), rename (to), delete (the group, not its mods; the group name matches in any case, an error when there is none), hide / show (with group: the group and its mods out of sight in the Mod List or back; with mod_ids and no group: those mods; they stay on and work), color (with color: emerald, sky, violet, amber, rose or slate; empty takes it away), image (with image_path: a PNG, JPG, WebP or GIF up to 5 MB, copied into the Studio's media folder's pictures/groups (the file at image_path is only read), the picture before kept there for reuse; empty image_path takes it away). A group's note written by the player is never changed here (use studio_note with group for the Studio's). The Studio's own \"PZ Mod Studio\" group is only hidden or shown: add, remove, rename, delete, color and image are refused.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "action": { "type": "string", "enum": ["add", "remove", "rename", "delete", "hide", "show", "color", "image"] },
                    "group": { "type": "string", "description": "The group (hide / show: leave empty to hide or show mod_ids)" },
                    "mod_ids": { "type": "array", "items": { "type": "string" } },
                    "to": { "type": "string", "description": "The new name, for rename" },
                    "color": { "type": "string", "description": "For color: emerald, sky, violet, amber, rose or slate; empty takes it away" },
                    "image_path": { "type": "string", "description": "For image: the picture's full path (PNG, JPG, WebP or GIF, up to 5 MB); empty takes it away" }
                },
                "required": ["action"]
            }),
        },
        McpTool {
            name: "brain_suspects".to_string(),
            description: "Which mods go with what goes wrong on this PC: the mods on in the game sessions (installed build) that went wrong far more often than the sessions without them, each with the counts it is judged by (with / with_bad / without / without_bad) a posterior `chance` that it plays a part (all mods fitted at once, so mods often on together share the blame) and its word (sure: 0.9+, likely: 0.6+, guess: 0.3+), `twins` it cannot be told from, and `settle_off`: the mod to switch off in one new game that would tell most. `what`: any (default: failed to start, out of memory or a Java crash), failed_to_start, crash. A mod on in nearly every session cannot be told apart and is left out. A correlation, not proof: halving the list (the Monitor's hunt) confirms it. Read-only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "what": { "type": "string", "enum": ["any", "failed_to_start", "crash"] },
                    "since": { "type": "integer", "description": "Only sessions from this unix second on" }
                }
            }),
        },
        McpTool {
            name: "brain_marks".to_string(),
            description: "The moments the player marked in the game with the Studio Link's \"Mark this moment\" (pause menu), newest first: when, the save, the place (x,y,z), the game session it was in, and what the game's log says from a minute and a half before to half a minute after (the Monitor's cards, and the first ERROR/WARN lines). Read from the Link's diary (Zomboid/Lua/PZModStudio_LinkDiary.txt), so it works for sessions played with the app closed. Read-only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": { "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" } }
            }),
        },
        McpTool {
            name: "brain_period".to_string(),
            description: "What happened on this PC since a moment: game and server sessions, minutes played, how many went badly, Java crashes, the errors that began in the period (each with mod, title, card code), the fixes applied and their outcome, and what changed from the last session before it to the newest. Read-only.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "since": { "type": "integer", "description": "Unix seconds" }
                },
                "required": ["since"]
            }),
        },
        McpTool {
            name: "learned_index_drafts".to_string(),
            description: "What this PC confirmed, written as draft entries of the mod index the app is built with (app/release/community/index/<id>.json): each open learned error seen in 5 or more sessions with the installed version, that the index does not say yet, with the log line, file, line, build, date, the session count as its source, status verified and mod_versions. The note (one sentence a player can act on) and the fix are left empty / none for a person to write. Read-only: nothing is written to the index.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": { "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" } }
            }),
        },
        McpTool {
            name: "dismiss_index_issue".to_string(),
            description: "Marks one known issue of the Studio's mod index as no longer happening on this machine (Diagnostics stops showing it), or brings it back with dismissed: false. Kept in Zomboid/PZModStudio_LocalIndex.json.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "mod_id": { "type": "string", "description": "The mod's id= line" },
                    "title": { "type": "string", "description": "The issue's title, as community_index_lookup gives it" },
                    "dismissed": { "type": "boolean", "description": "Default true; false brings it back" }
                },
                "required": ["mod_id", "title"]
            }),
        },
        McpTool {
            name: "list_load_rules".to_string(),
            description: "The player's own load-order rules (\"mod_id loads after after\", with a note), from Zomboid/PZModStudio_Rules.json. Auto-Sort follows them like loadModAfter; Diagnostics reports a broken one as user_rule_order.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "add_load_rule".to_string(),
            description: "Adds a load-order rule of the player's own: mod_id must load after `after`. Say why in `note`. Refused when the pair exists the other way round.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "mod_id": { "type": "string" },
                    "after": { "type": "string" },
                    "note": { "type": "string", "description": "Why, in a few words" }
                },
                "required": ["mod_id", "after"]
            }),
        },
        McpTool {
            name: "remove_load_rule".to_string(),
            description: "Removes the rule that mod_id loads after `after`.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "mod_id": { "type": "string" },
                    "after": { "type": "string" }
                },
                "required": ["mod_id", "after"]
            }),
        },
        McpTool {
            name: "list_mod_profiles".to_string(),
            description: "Lists all saved mod profiles/instances, their enabled mod IDs, custom load orders, and active status.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "create_mod_profile".to_string(),
            description: "Creates a new named mod profile with specific active mod IDs and load order.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "name": { "type": "string", "description": "Profile name (e.g. Brita Overhaul B42)" },
                    "description": { "type": "string", "description": "Optional profile description" },
                    "active_mod_ids": { "type": "array", "items": { "type": "string" }, "description": "List of active mod IDs" },
                    "load_order": { "type": "array", "items": { "type": "string" }, "description": "List of mod IDs in load order" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                },
                "required": ["name"]
            }),
        },
        McpTool {
            name: "activate_mod_profile".to_string(),
            description: "Activates a saved mod profile by ID, writing its active mods and load order directly to default.txt / ModListData.ini.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "profile_id": { "type": "string", "description": "The unique ID of the profile to activate (e.g. inst_1787112345)" },
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                },
                "required": ["profile_id"]
            }),
        },
        McpTool {
            name: "list_available_logs".to_string(),
            description: "Discovers and lists all Project Zomboid log files on disk (console.txt and timestamped session logs in Zomboid/Logs/).".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" }
                }
            }),
        },
        McpTool {
            name: "read_log_file".to_string(),
            description: "Reads lines from a .txt or .log file in the Zomboid folder (or player 2's) or the game's folder, with optional line limits (at most 20000) and error filtering.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "file_path": { "type": "string", "description": "Absolute path to the log file to read" },
                    "max_lines": { "type": "integer", "description": "Maximum number of lines to read from the end (default: 200)" },
                    "errors_only": { "type": "boolean", "description": "If true, only returns lines with errors or exceptions" }
                },
                "required": ["file_path"]
            }),
        },
        McpTool {
            name: "list_merged_packages".to_string(),
            description: "Lists all fusion packages (Z_PZModStudio_*), their active state in mod list, and packaged files.".to_string(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "user_zomboid_dir": { "type": "string", "description": "Optional custom user Zomboid directory" },
                    "mod_list_ini_path": { "type": "string", "description": "Optional path to default.txt or ModListData.ini" }
                }
            }),
        },
    ]
}

/// Dispatches a tool execution request by name. A tool that panics answers an error.
pub fn execute_tool(name: &str, args: Value) -> ToolCallResult {
    std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| execute_tool_inner(name, args)))
        .unwrap_or_else(|_| error_result(format!("{} failed unexpectedly (an internal error); nothing else was affected.", name)))
}

fn execute_tool_inner(name: &str, args: Value) -> ToolCallResult {
    match name {
        #[cfg(test)]
        "__panics" => panic!("test"),
        "get_studio_paths" => handle_get_studio_paths(),
        "get_game_status" => handle_get_game_status(),
        "launch_game" => handle_launch_game(args),
        "terminate_game" => handle_terminate_game(args),
        "send_game_ipc_command" => handle_send_game_ipc_command(args),
        "get_game_ipc_response" => handle_get_game_ipc_response(args),
        "read_app_doc" => handle_read_app_doc(args),
        "install_bridge_companion_mod" => handle_install_bridge_companion_mod(args),
        "install_claude_agent_mod" => handle_install_claude_agent_mod(args),
        "agent_eval_lua" => handle_agent_eval_lua(args),
        "agent_ui_list" => handle_agent_ui_list(args),
        "agent_ui_click" => handle_agent_ui_click(args),
        "agent_dialog_answer" => handle_agent_dialog_answer(args),
        "agent_game_state" => handle_agent_game_state(args),
        "capture_game_screenshot" => handle_capture_game_screenshot(args),
        "game_window" => handle_game_window(args),
        "game_send_key" => handle_game_send_key(args),
        "game_click_window" => handle_game_click_window(args),
        "agent_enter_game" => handle_agent_enter_game(args),
        "get_monitor_logs" => handle_get_monitor_logs(args),
        "get_crash_diagnostics" => handle_get_crash_diagnostics(args),
        "cards_from_log" => json_result(super::log_cards::cards_from_log(arg_str(&args, "path"))),
        "get_error_report" => handle_get_error_report(args),
        "list_installed_mods" => handle_list_installed_mods(args),
        "sort_mod_load_order" => handle_sort_mod_load_order(args),
        "scan_mod_conflicts" => handle_scan_mod_conflicts(args),
        "get_mod_health" => handle_get_mod_health(args),
        "game_memory" => {
            let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
            match args.get("mb").and_then(|v| v.as_u64()) {
                Some(mb) => json_result(crate::game_memory::set(&paths.pz_install_dir, &paths.user_zomboid_dir, mb)),
                None => json_result(Ok::<_, String>(crate::game_memory::status(&paths.pz_install_dir, &paths.user_zomboid_dir))),
            }
        }
        "get_mod_game_time" => {
            let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
            match args.get("on").and_then(|v| v.as_bool()) {
                Some(on) => json_result(crate::sandbox::profiler::set_on(&paths.user_zomboid_dir, &paths.workshop_dir, on)),
                None => json_result(Ok::<_, String>(crate::sandbox::profiler::status(&paths.user_zomboid_dir, &paths.workshop_dir))),
            }
        }
        "validate_lua_syntax" => handle_validate_lua_syntax(args),
        "merge_lua_scripts" => handle_merge_lua_scripts(args),
        "get_master_patch_status" => handle_get_master_patch_status(args),
        "save_draft_resolution" => handle_save_draft_resolution(args),
        "list_mod_profiles" => handle_list_mod_profiles(args),
        "create_mod_profile" => handle_create_mod_profile(args),
        "activate_mod_profile" => handle_activate_mod_profile(args),
        "list_available_logs" => handle_list_available_logs(args),
        "read_log_file" => handle_read_log_file(args),
        "list_merged_packages" => handle_list_merged_packages(args),
        "publish_file_into_package" => handle_publish_file_into_package(args),
        "remove_file_from_package" => handle_remove_file_from_package(args),
        "get_frame_report" => handle_get_frame_report(args),
        "function_overrides" => {
            let paths = resolve_paths(&args);
            let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
            let active: Vec<String> = match args.get("active_mod_ids").and_then(|v| v.as_array()) {
                Some(ids) => ids.iter().filter_map(|v| v.as_str().map(str::to_string)).collect(),
                None => crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default(),
            };
            let mut shared = crate::overrides::shared_functions(std::path::Path::new(&paths.pz_install_dir), &catalog, &active);
            if let Ok(z) = zomboid_of(&paths) {
                crate::overrides::attach_checks(&z, &catalog, &mut shared);
            }
            if args.get("only_cut").and_then(|v| v.as_bool()).unwrap_or(false) {
                shared.retain(|f| f.winner.is_some());
            }
            json_result::<Vec<crate::overrides::SharedFunction>>(Ok(shared))
        }
        "game_resources" => json_result::<crate::resources::Resources>(Ok(crate::resources::read(&resolve_paths(&args)))),
        "game_live" => json_result::<crate::live::LiveSnapshot>(Ok(crate::live::snapshot(&resolve_paths(&args)))),
        "performance" => json_result::<crate::performance::PerformanceView>(Ok(crate::performance::view_for(&resolve_paths(&args)))),
        "zb_exclusions" => {
            let paths = resolve_paths(&args);
            let file = if args.get("log").and_then(|v| v.as_str()) == Some("server") { "server-console.txt" } else { "console.txt" };
            let found = zomboid_of(&paths).map(|z| {
                crate::sandbox::read_log_text(&z.join(file)).map(|t| crate::zb_exclusions::analyze(&t, |_| Vec::new())).unwrap_or_default()
            });
            json_result::<Vec<crate::zb_exclusions::ExcludedMod>>(found)
        }
        "game_code_archive" => {
            let paths = resolve_paths(&args);
            json_result(crate::game_archive::status(&paths, args.get("archive_now").and_then(|v| v.as_bool()).unwrap_or(false)))
        }
        "game_news" => {
            let paths = resolve_paths(&args);
            json_result(crate::game_news::status(&paths, args.get("refresh").and_then(|v| v.as_bool()).unwrap_or(false)))
        }
        "update_cycle" => {
            let paths = resolve_paths(&args);
            use crate::update_cycle::commands as uc;
            match args.get("action").and_then(|v| v.as_str()).unwrap_or("view") {
                "readiness" => json_result(uc::readiness(&paths)),
                "doctor" => json_result(uc::doctor(&paths)),
                "keep_plan" => json_result(uc::keep_plan(&paths)),
                "cleanup" => json_result(uc::cleanup_list(&paths)),
                "mark" => json_result(uc::mark(&paths, arg_str(&args, "key"), arg_str(&args, "mark"), args.get("on").and_then(|v| v.as_bool()).unwrap_or(true)).map(|_| json!({ "ok": true }))),
                _ => json_result(uc::view(&paths)),
            }
        }
        "prerelease_readiness" => {
            let paths = resolve_paths(&args);
            json_result(crate::game_builds::commands::readiness_for(&paths, args.get("target").and_then(|v| v.as_str()).map(str::to_string)))
        }
        "game_builds" => {
            let paths = resolve_paths(&args);
            json_result(crate::game_builds::view(&paths))
        }
        "keep_mod_version" => handle_keep_mod_version(args),
        "list_mod_versions" => handle_list_mod_versions(args),
        "mod_versions_settings" => handle_mod_versions_settings(args),
        "use_mod_version" => handle_use_mod_version(args),
        "back_to_workshop_version" => handle_back_to_workshop_version(args),
        "make_compatible_copy" => handle_make_compatible_copy(args),
        "remove_compatible_copy" => handle_remove_compatible_copy(args),
        "remove_local_mod" => handle_remove_local_mod(args),
        "save_remove" | "save_rename" | "saves_bin" | "saves_lost" => handle_saves_tool(name, args),
        "shared_fixes" => {
            let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
            match arg_str(&args, "action") {
                "record" => {
                    let ws = args.get("workshop_id").and_then(|v| v.as_str()).map(str::to_string);
                    json_result(crate::shared_fixes::record_jar_patch(&paths.user_zomboid_dir, arg_str(&args, "mod_id"), ws, arg_str(&args, "jar"), std::path::Path::new(arg_str(&args, "original")), std::path::Path::new(arg_str(&args, "patched")), arg_str(&args, "note")))
                }
                "apply" => {
                    if args.get("confirmed").and_then(|v| v.as_bool()) != Some(true) {
                        return error_result("Confirm the source and changes before applying shared fixes.".to_string());
                    }
                    let fixes: Vec<crate::shared_fixes::SharedFix> = match serde_json::from_value(args.get("fixes").cloned().unwrap_or(json!([]))) {
                        Ok(f) => f,
                        Err(e) => return error_result(format!("Invalid fixes: {}", e)),
                    };
                    json_result(crate::shared_fixes::apply(&paths, &fixes))
                }
                _ => {
                    let ids: Vec<String> = match args.get("mod_ids").and_then(|v| v.as_array()) {
                        Some(a) => a.iter().filter_map(|v| v.as_str().map(str::to_string)).collect(),
                        None => crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default(),
                    };
                    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
                    json_result(Ok::<_, String>(crate::shared_fixes::collect(&catalog, &paths.user_zomboid_dir, &ids)))
                }
            }
        }
        "compat_author_suggestion" => {
            let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
            let game = crate::load_order::mod_info::read_installed_game_version(&paths.user_zomboid_dir);
            let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, game);
            match crate::compat::author_suggestion(&catalog, &paths.user_zomboid_dir, &paths.pz_install_dir, arg_str(&args, "mod_id"), game) {
                Ok(text) => ToolCallResult { content: vec![ToolContent { content_type: "text".to_string(), text }], is_error: false },
                Err(e) => error_result(e),
            }
        }
        "community_index_lookup" => handle_community_index_lookup(args),
        "learned_on_this_pc" => handle_learned_on_this_pc(args),
        "brain_overview" => {
            let paths = resolve_paths(&args);
            let active = args.get("active_mod_ids").and_then(|v| v.as_array()).map(|a| a.iter().filter_map(|v| v.as_str().map(str::to_string)).collect());
            json_result(Ok(crate::rules::brain::overview_for(&paths, active)))
        }
        "brain_mod_history" => {
            let paths = resolve_paths(&args);
            let mod_id = arg_str(&args, "mod_id");
            if mod_id.is_empty() {
                return error_result("mod_id is required".to_string());
            }
            json_result(Ok(crate::rules::brain::mod_history_for(&paths, mod_id)))
        }
        "mod_notes_and_groups" => {
            let paths = resolve_paths(&args);
            match zomboid_of(&paths) {
                Ok(z) => json_result(crate::mod_meta::try_read(&z)),
                Err(e) => error_result(e),
            }
        }
        "studio_note" => handle_studio_note(args),
        "brain_suspects" => {
            let paths = resolve_paths(&args);
            let what = match arg_str(&args, "what") {
                "" => "any",
                w => w,
            };
            let since = args.get("since").and_then(|v| v.as_u64());
            json_result(Ok(crate::rules::brain::suspects_for(&paths, what, since)))
        }
        "brain_marks" => json_result(Ok(crate::rules::brain::marks_for(&resolve_paths(&args), 10))),
        "brain_period" => {
            let paths = resolve_paths(&args);
            match args.get("since").and_then(|v| v.as_u64()) {
                Some(since) => json_result(Ok(crate::rules::brain::period_report_for(&paths, since))),
                None => error_result("since (unix seconds) is required".to_string()),
            }
        }
        "learned_index_drafts" => {
            let paths = resolve_paths(&args);
            match crate::rules::brain::context(&paths, Some(vec![])) {
                Some((z, catalog, _)) => json_result(Ok(crate::rules::brain::index_drafts(&z, &catalog))),
                None => error_result("No Zomboid folder found".to_string()),
            }
        }
        "mod_group" => handle_mod_group(args),
        "workshop_item" => handle_workshop_item(args),
        "workshop_search" => handle_workshop_search(args),
        "workshop_comments" => handle_workshop_comments(args),
        "workshop_downloads" => {
            let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
            json_result::<crate::downloads::DownloadsView>(Ok(crate::downloads::view(&paths.user_zomboid_dir, &paths.workshop_dir)))
        }
        "mp_check_mods" => handle_mp_check_mods(args),
        "save_mod_maps" => handle_save_mod_maps(args),
        "save_profile_mods" => handle_save_profile_mods(args),
        "save_inside" => handle_save_inside(args),
        "scan_mod_security" => handle_scan_mod_security(args),
        "java_patches" => handle_java_patches(args),
        "server_settings" => {
            let paths = resolve_paths(&args);
            let z = match zomboid_of(&paths) {
                Ok(z) => z,
                Err(e) => return error_result(e),
            };
            let to_map = |key: &str| -> std::collections::BTreeMap<String, String> {
                args.get(key)
                    .and_then(|v| v.as_object())
                    .map(|o| o.iter().map(|(k, v)| (k.clone(), v.as_str().map(str::to_string).unwrap_or_else(|| v.to_string()))).collect())
                    .unwrap_or_default()
            };
            let (set_server, set_sandbox) = (to_map("set_server"), to_map("set_sandbox"));
            match args.get("name").and_then(|v| v.as_str()) {
                Some(name) if !set_server.is_empty() || !set_sandbox.is_empty() => {
                    json_result(crate::server_settings::write_values(&z, name, &set_server, &set_sandbox).map(|w| json!({ "written": w })))
                }
                Some(name) => json_result(crate::server_settings::read_values(&z, name)),
                None => match crate::server_settings::schema(&z) {
                    Some(s) => json_result::<crate::server_settings::Schema>(Ok(s)),
                    None => error_result("The game has not listed its options yet: open the game's main menu once with the Studio Link on".to_string()),
                },
            }
        }
        "session_changes" => {
            let paths = resolve_paths(&args);
            json_result::<Vec<crate::integrity::SessionChanges>>(zomboid_of(&paths).map(|z| crate::integrity::load(&z)))
        }
        "java_links" => {
            // The game's jar of the build this folder plays, as Diagnostics reads it.
            let paths = crate::game_builds::judged::judged_paths(&resolve_paths(&args));
            let z = match zomboid_of(&paths) {
                Ok(z) => z,
                Err(e) => return error_result(e),
            };
            let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
            let ids: Vec<String> = match args.get("mod_ids").and_then(|v| v.as_array()) {
                Some(a) if !a.is_empty() => a.iter().filter_map(|v| v.as_str().map(str::to_string)).collect(),
                _ => crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default(),
            };
            let mut mods = crate::java_links::read_mods(&z, std::path::Path::new(&paths.pz_install_dir), &catalog, &ids);
            let seen = crate::java_seen::seen_for(&z, &catalog, &mods);
            for m in mods.iter_mut() {
                m.seen = seen.get(&m.mod_id).cloned();
            }
            json_result::<Vec<crate::java_links::ModLinks>>(Ok(mods))
        }
        "check_mod_api" => handle_check_mod_api(args),
        "dismiss_index_issue" => handle_dismiss_index_issue(args),
        "list_load_rules" => handle_list_load_rules(args),
        "add_load_rule" => handle_add_load_rule(args),
        "remove_load_rule" => handle_remove_load_rule(args),
        other => match super::server_tools::execute(other, &args, &exec_paths(&args)).or_else(|| super::brain_tools::execute(other, &args, &exec_paths(&args))).or_else(|| crate::doctor_memory::mcp::execute(other, &args, &resolve_paths(&args))) {
            Some(result) => result,
            None => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: format!("Unknown tool: '{}'", name),
            }],
            is_error: true,
            },
        },
    }
}

pub(crate) fn zomboid_of(paths: &StudioPaths) -> Result<std::path::PathBuf, String> {
    crate::zomboid_folder::resolve(&paths.user_zomboid_dir).map_err(|e| {
        let found: Vec<String> = match e {
            crate::zomboid_folder::FolderError::NotChosen => crate::zomboid_folder::detect_candidates().iter().map(|p| p.display().to_string()).collect(),
            crate::zomboid_folder::FolderError::Missing(_) => Vec::new(),
        };
        if found.is_empty() {
            e.to_string()
        } else {
            format!("{} Found on this PC: {}", e, found.join(", "))
        }
    })
}

fn folder_paths(args: &Value) -> Result<StudioPaths, ToolCallResult> {
    let paths = resolve_paths(args);
    zomboid_of(&paths).map(|_| paths).map_err(error_result)
}

pub(crate) fn resolve_paths(args: &Value) -> StudioPaths {
    resolve_paths_from(crate::vfs::studio_paths(), args)
}

pub(crate) fn resolve_paths_from(mut paths: StudioPaths, args: &Value) -> StudioPaths {
    if let Some(pz) = args.get("pz_install_dir").and_then(|v| v.as_str()) {
        if !pz.is_empty() {
            paths.pz_install_dir = pz.to_string();
        }
    }
    let given = args.get("user_zomboid_dir").and_then(|v| v.as_str()).map(str::trim).filter(|s| !s.is_empty()).map(str::to_string);
    let wanted = given.unwrap_or_else(crate::zomboid_folder::saved_choice);
    match crate::zomboid_folder::resolve(&wanted) {
        Ok(zomboid) => {
            if !crate::load_order::ini_parser::list_is_in(&paths.mod_list_ini_path, &zomboid) {
                paths.mod_list_ini_path = zomboid.join("mods").join("default.txt").to_string_lossy().to_string();
            }
            paths.user_zomboid_dir = zomboid.to_string_lossy().to_string();
        }
        Err(_) => {
            paths.user_zomboid_dir = wanted;
            paths.mod_list_ini_path = String::new();
        }
    }
    if let Some(ws) = args.get("workshop_dir").and_then(|v| v.as_str()) {
        if !ws.is_empty() {
            paths.workshop_dir = ws.to_string();
        }
    }
    paths
}

/// [`resolve_paths`] for tools that start programs: the game folder is always the one the Studio
/// saved or detected, never one a call names (it would run any ProjectZomboid64.exe).
fn exec_paths(args: &Value) -> StudioPaths {
    let mut paths = resolve_paths(args);
    paths.pz_install_dir = crate::vfs::trusted_install_dir();
    paths
}

/// The game's own options an agent may pass; values follow their option and never start with
/// `-` or `+`. Anything else (JVM options, agents) is refused.
const GAME_ARGS: &[&str] = &[
    "-debug", "-windowed", "-fullscreen", "-nosteam", "-safemode", "-novoip", "-imgui", "-nosound", "-noaa", "-nolighting",
    "-debuglog", "-cachedir", "-modfolders", "-width", "-height", "-gamma", "-connect", "-port", "-password", "-servername",
    "+connect", "+password", "-langfile", "-language", "-noshaders", "-novsync",
];

pub(crate) fn checked_game_args(args: &[String]) -> Result<(), String> {
    for a in args {
        let t = a.trim();
        if t.starts_with('-') || t.starts_with('+') {
            let flag = t.split('=').next().unwrap_or(t).to_ascii_lowercase();
            if !GAME_ARGS.contains(&flag.as_str()) {
                return Err(format!("'{}' is not one of the game's options this tool passes ({}).", t, GAME_ARGS.join(", ")));
            }
        }
    }
    Ok(())
}

/// A path a call names for a file to read: inside the Zomboid folder (or player 2's) or the game
/// folder, as a .txt or .log.
fn confined_log(file: &str) -> Result<std::path::PathBuf, String> {
    let target = std::fs::canonicalize(file).map_err(|_| format!("File does not exist: {}", file))?;
    let ext = target.extension().and_then(|e| e.to_str()).map(str::to_ascii_lowercase).unwrap_or_default();
    if !(ext == "txt" || ext == "log") {
        return Err("Only .txt and .log files are read.".to_string());
    }
    let paths = resolve_paths(&Value::Null);
    let mut roots: Vec<std::path::PathBuf> = crate::zomboid_folder::resolve(&paths.user_zomboid_dir).into_iter().collect();
    if let Some(z) = roots.first().cloned() {
        roots.push(crate::server_manager::mp_test::second_dir(&z));
    }
    roots.push(std::path::PathBuf::from(&paths.pz_install_dir));
    // The Studio's own log, once it lives in the Studio folder.
    if let Some(home) = crate::studio_home::home() {
        roots.push(home.join("zomboid"));
    }
    if roots.iter().filter_map(|r| std::fs::canonicalize(r).ok()).any(|r| target.starts_with(r)) {
        Ok(target)
    } else {
        Err("Only logs inside the Zomboid folder or the game's folder are read.".to_string())
    }
}

/// Where a screenshot may be written: a .png in the temp folder or the Zomboid folder.
fn confined_png(path: &std::path::Path) -> Result<(), String> {
    let paths = resolve_paths(&Value::Null);
    let mut roots: Vec<std::path::PathBuf> = crate::zomboid_folder::resolve(&paths.user_zomboid_dir).into_iter().collect();
    roots.push(std::env::temp_dir());
    png_place(path, &roots)
}

pub(crate) fn png_place(path: &std::path::Path, roots: &[std::path::PathBuf]) -> Result<(), String> {
    if !path.extension().and_then(|e| e.to_str()).is_some_and(|e| e.eq_ignore_ascii_case("png")) {
        return Err("The screenshot path must end in .png.".to_string());
    }
    let parent = path.parent().filter(|p| !p.as_os_str().is_empty()).ok_or("The screenshot path needs a folder.")?;
    let roots: Vec<std::path::PathBuf> = roots.iter().filter_map(|r| std::fs::canonicalize(r).ok()).collect();
    let inside = |dir: &std::path::Path| roots.iter().any(|r| dir.starts_with(r));
    let refused = || "Screenshots are written only in the temp folder or the Zomboid folder.".to_string();
    let existing = parent.ancestors().find(|a| a.is_dir()).ok_or_else(refused)?;
    let existing = std::fs::canonicalize(existing).map_err(|e| format!("Cannot use {}: {}", existing.display(), e))?;
    if !inside(&existing) {
        return Err(refused());
    }
    std::fs::create_dir_all(parent).map_err(|e| format!("Cannot use {}: {}", parent.display(), e))?;
    let parent = std::fs::canonicalize(parent).map_err(|e| format!("Cannot use {}: {}", parent.display(), e))?;
    if path.is_dir() || !inside(&parent) {
        return Err(refused());
    }
    Ok(())
}

fn handle_get_studio_paths() -> ToolCallResult {
    let mut paths = serde_json::to_value(resolve_paths(&Value::Null)).unwrap_or_default();
    if let Some(o) = paths.as_object_mut() {
        o.insert("zomboid_folder".into(), serde_json::to_value(crate::zomboid_folder::state_of(&crate::zomboid_folder::saved_choice())).unwrap_or_default());
        o.insert("studio_home".into(), super::studio_home_report());
    }
    ToolCallResult {
        content: vec![ToolContent {
            content_type: "text".to_string(),
            text: serde_json::to_string_pretty(&paths).unwrap_or_else(|e| format!("Error: {}", e)),
        }],
        is_error: false,
    }
}

fn handle_get_game_status() -> ToolCallResult {
    let pid_opt = find_running_pz_pid();
    let result = json!({
        "is_running": pid_opt.is_some(),
        "process_id": pid_opt,
        "process_name": crate::platform::GAME_EXE,
        "description": if pid_opt.is_some() {
            "Project Zomboid is actively running."
        } else {
            "Project Zomboid is not running."
        }
    });

    ToolCallResult {
        content: vec![ToolContent {
            content_type: "text".to_string(),
            text: serde_json::to_string_pretty(&result).unwrap_or_else(|e| format!("Error: {}", e)),
        }],
        is_error: false,
    }
}

fn handle_get_monitor_logs(args: Value) -> ToolCallResult {
    let paths = resolve_paths(&args);
    let max_lines = args.get("max_lines").and_then(|v| v.as_u64()).unwrap_or(100) as usize;
    let errors_only = args.get("errors_only").and_then(|v| v.as_bool()).unwrap_or(false);

    let console_path = match zomboid_of(&paths) {
        Ok(z) => z.join("console.txt"),
        Err(e) => return error_result(e),
    };
    if !console_path.exists() {
        return ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: format!("console.txt log file not found at: {}", console_path.display()),
            }],
            is_error: true,
        };
    }

    match File::open(&console_path) {
        Ok(file) => {
            // Streamed, keeping only the last max_lines matches: the log can be tens of megabytes.
            let mut kept: std::collections::VecDeque<String> = std::collections::VecDeque::new();
            let mut matched = 0usize;
            for line in crate::sandbox::lossy_lines(BufReader::new(file)) {
                let wanted = !errors_only
                    || line.contains("ERROR")
                    || line.contains("Exception")
                    || line.contains("Kahlua")
                    || line.contains("Callframe:")
                    || line.contains("Stacktrace:")
                    || line.contains("at zombie.");
                if wanted {
                    matched += 1;
                    kept.push_back(line);
                    if kept.len() > max_lines {
                        kept.pop_front();
                    }
                }
            }

            let result = json!({
                "log_file": console_path.to_string_lossy(),
                "total_matched_lines": matched,
                "returned_lines_count": kept.len(),
                "lines": kept
            });

            ToolCallResult {
                content: vec![ToolContent {
                    content_type: "text".to_string(),
                    text: serde_json::to_string_pretty(&result).unwrap_or_else(|e| format!("Error: {}", e)),
                }],
                is_error: false,
            }
        }
        Err(e) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: format!("Failed to read console.txt: {}", e),
            }],
            is_error: true,
        },
    }
}

/// One error, with everything around it, written for whoever has to fix it.
fn handle_get_error_report(args: Value) -> ToolCallResult {
    let paths = resolve_paths(&args);
    let zomboid = match zomboid_of(&paths) {
        Ok(z) => z,
        Err(e) => return error_result(e),
    };
    let Some(console_path) = Some(zomboid.join("console.txt")).filter(|p| p.is_file()) else {
        return error_result(
            "No console.txt yet. Start Project Zomboid once; the game writes its log there.".to_string(),
        );
    };
    let Ok(text) = std::fs::read_to_string(&console_path) else {
        return error_result(format!("{} could not be read.", console_path.display()));
    };

    // The game names the mod itself, on the line or in its "overrides" lines at startup.
    // The same error written again every frame is one entry, with how many times it came.
    let lines: Vec<&str> = text.lines().collect();
    let mut attributed: Vec<(usize, String, String, usize)> =
        crate::error_report::attributed_errors(&lines).into_iter().map(|e| (e.at, e.line, e.mod_name, e.times)).collect();
    if attributed.is_empty() {
        return error_result(format!(
            "No error in {} was attributed to a mod. The log may be from a clean session.",
            console_path.display()
        ));
    }

    // Newest first, which is what someone asking about "the error" means.
    attributed.reverse();
    let wanted = match args.get("raw_error").and_then(|v| v.as_str()) {
        Some(needle) if !needle.trim().is_empty() => {
            attributed.iter().position(|(_, line, _, _)| line.contains(needle.trim()))
        }
        _ => Some(args.get("index").and_then(|v| v.as_u64()).unwrap_or(0) as usize),
    };
    let Some(pick) = wanted.filter(|i| *i < attributed.len()) else {
        return error_result(format!(
            "No attributed error matches that. There are {} to choose from (index 0 to {}).",
            attributed.len(),
            attributed.len() - 1
        ));
    };

    let (at, line, mod_name, _) = attributed[pick].clone();
    let from = at.saturating_sub(15);
    let to = (at + 10).min(lines.len());
    let request = crate::error_report::ErrorReportRequest {
        raw_error: line.clone(),
        title: format!("{} reported a problem", mod_name),
        explanation: line.split_once('>').map(|(_, r)| r.trim().to_string()).unwrap_or_default(),
        mod_name: Some(mod_name),
        source_file: line
            .split(")).")
            .nth(1)
            .and_then(|r| r.split('>').next())
            .map(|f| f.trim().to_string())
            .filter(|f| f.ends_with(".lua")),
        log_context: lines[from..to].iter().map(|l| l.to_string()).collect(),
        ..Default::default()
    };

    let mut report = match crate::error_report::build(&paths, &request) {
        Ok(text) => text,
        Err(e) => return error_result(e),
    };

    if attributed.len() > 1 {
        report.push_str(&format!(
            "\n## The other {} attributed error(s) in this log\n\nAsk for these with `index`:\n\n",
            attributed.len() - 1
        ));
        for (i, (_, other_line, other_mod, times)) in attributed.iter().enumerate() {
            if i == pick {
                continue;
            }
            let detail = other_line.split_once('>').map(|(_, r)| r.trim()).unwrap_or(other_line);
            report.push_str(&format!(
                "- index {}: {} — {}{}\n",
                i,
                other_mod,
                detail.chars().take(110).collect::<String>(),
                if *times > 1 { format!(" ({} times)", times) } else { String::new() }
            ));
        }
    }

    ToolCallResult {
        content: vec![ToolContent { content_type: "text".to_string(), text: report }],
        is_error: false,
    }
}

fn handle_get_crash_diagnostics(args: Value) -> ToolCallResult {
    let paths = resolve_paths(&args);
    let console_path = match zomboid_of(&paths) {
        Ok(z) => z.join("console.txt"),
        Err(e) => return error_result(e),
    };
    if !console_path.exists() {
        return error_result(format!("console.txt not found at: {}", console_path.display()));
    }
    match File::open(&console_path) {
        Ok(file) => {
            let mut result = super::log_cards::cards_of(BufReader::new(file));
            let pid_opt = find_running_pz_pid();
            result["game_running"] = json!(pid_opt.is_some());
            result["pid"] = json!(pid_opt);
            json_result::<Value>(Ok(result))
        }
        Err(e) => error_result(format!("Failed to read console.txt: {}", e)),
    }
}


fn handle_list_installed_mods(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let manifests = scan_all_installed_mods(&paths);

    ToolCallResult {
        content: vec![ToolContent {
            content_type: "text".to_string(),
            text: serde_json::to_string_pretty(&json!({
                "total_installed_mods": manifests.iter().filter(|m| !m.not_installed).count(),
                "mods": manifests
            }))
            .unwrap_or_else(|e| format!("Error: {}", e)),
        }],
        is_error: false,
    }
}

fn handle_sort_mod_load_order(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let order: Vec<String> = match args.get("order").and_then(|v| v.as_array()) {
        Some(list) => list.iter().filter_map(|v| v.as_str().map(str::to_string)).collect(),
        None => crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default(),
    };
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    // The player's own rules and the index's too, as the app's Auto-Sort follows them.
    let analysis = crate::catalog::sort_load_order_with_rules(catalog, &paths.user_zomboid_dir, &order);

    ToolCallResult {
        content: vec![ToolContent {
            content_type: "text".to_string(),
            text: serde_json::to_string_pretty(&analysis).unwrap_or_else(|e| format!("Error: {}", e)),
        }],
        is_error: false,
    }
}

fn handle_get_mod_health(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let active: Vec<String> = match args.get("active_mod_ids").and_then(|v| v.as_array()) {
        Some(list) => list.iter().filter_map(|v| v.as_str().map(str::to_string)).collect(),
        None => crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default(),
    };
    let health = crate::catalog::mod_health_full(&paths, &active);
    let body = if args.get("include_catalog").and_then(|v| v.as_bool()).unwrap_or(false) {
        serde_json::to_value(&health)
    } else {
        serde_json::to_value(&health.report)
    };
    ToolCallResult {
        content: vec![ToolContent {
            content_type: "text".to_string(),
            text: body.map(|v| serde_json::to_string_pretty(&v).unwrap_or_default()).unwrap_or_else(|e| format!("Error: {}", e)),
        }],
        is_error: false,
    }
}

fn handle_scan_mod_conflicts(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    // As Diagnostics counts them: byte-identical copies, translations (the game reads every mod's)
    // and script definitions (get_mod_health says what the mods disagree about) are no file conflict.
    let raw = scan_conflicts(&paths);
    let count = |pred: &dyn Fn(&crate::vfs::VfsConflictRaw) -> bool| raw.iter().filter(|c| pred(c)).count();
    let left_out = json!({
        "identical_copies": count(&|c| c.is_identical_noise),
        "translations": count(&|c| !c.is_identical_noise && c.file_type == "TRANSLATION"),
        "script_definitions": count(&|c| !c.is_identical_noise && c.file_type == "SCRIPT_DEFINITION"),
    });
    let conflicts: Vec<_> = raw.into_iter().filter(crate::vfs::is_real_file_conflict).collect();

    ToolCallResult {
        content: vec![ToolContent {
            content_type: "text".to_string(),
            text: serde_json::to_string_pretty(&json!({
                "total_vfs_conflicts": conflicts.len(),
                "conflicts": conflicts,
                "left_out": left_out
            }))
            .unwrap_or_else(|e| format!("Error: {}", e)),
        }],
        is_error: false,
    }
}

fn handle_validate_lua_syntax(args: Value) -> ToolCallResult {
    let code = args.get("code").and_then(|v| v.as_str()).unwrap_or("");
    if code.is_empty() {
        return ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: "Missing or empty 'code' argument to validate_lua_syntax.".to_string(),
            }],
            is_error: true,
        };
    }

    let check = validate_lua_syntax(code);
    ToolCallResult {
        content: vec![ToolContent {
            content_type: "text".to_string(),
            text: serde_json::to_string_pretty(&check).unwrap_or_else(|e| format!("Error: {}", e)),
        }],
        is_error: false,
    }
}

fn handle_merge_lua_scripts(args: Value) -> ToolCallResult {
    let base = args.get("base").and_then(|v| v.as_str()).unwrap_or("");
    let target_a = args.get("target_a").and_then(|v| v.as_str()).unwrap_or("");
    let target_b = args.get("target_b").and_then(|v| v.as_str()).unwrap_or("");

    let res = three_way_merge_lua(base, target_a, target_b);
    ToolCallResult {
        content: vec![ToolContent {
            content_type: "text".to_string(),
            text: serde_json::to_string_pretty(&res).unwrap_or_else(|e| format!("Error: {}", e)),
        }],
        is_error: false,
    }
}

fn handle_get_master_patch_status(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let pkg_name = args.get("package_folder_name").and_then(|v| v.as_str()).map(|s| s.to_string());

    let status = get_master_patch_status(&paths.user_zomboid_dir, &paths.mod_list_ini_path, pkg_name);
    ToolCallResult {
        content: vec![ToolContent {
            content_type: "text".to_string(),
            text: serde_json::to_string_pretty(&status).unwrap_or_else(|e| format!("Error: {}", e)),
        }],
        is_error: false,
    }
}

fn handle_save_draft_resolution(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let pkg_name = args.get("package_folder_name").and_then(|v| v.as_str()).unwrap_or("MasterPatch");
    let relative_path = args.get("relative_path").and_then(|v| v.as_str()).unwrap_or("");
    let resolved_content = args.get("resolved_content").and_then(|v| v.as_str()).unwrap_or("");
    let status = args.get("status").and_then(|v| v.as_str()).unwrap_or("AI_RESOLVED");

    if relative_path.is_empty() || resolved_content.is_empty() {
        return ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: "Both 'relative_path' and 'resolved_content' are required arguments.".to_string(),
            }],
            is_error: true,
        };
    }

    match save_draft_resolution(
        &paths.user_zomboid_dir,
        pkg_name,
        relative_path,
        resolved_content,
        status,
    ) {
        Ok(ok) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: serde_json::to_string_pretty(&json!({
                    "success": ok,
                    "relative_path": relative_path,
                    "package": pkg_name,
                    "status": status,
                    "message": "Draft resolution successfully saved to Master Patch folder."
                }))
                .unwrap_or_else(|e| format!("Error: {}", e)),
            }],
            is_error: false,
        },
        Err(e) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: format!("Failed to save draft resolution: {}", e),
            }],
            is_error: true,
        },
    }
}

fn handle_launch_game(args: Value) -> ToolCallResult {
    let paths = exec_paths(&args);
    if let Err(why) = zomboid_of(&paths) {
        return error_result(why);
    }
    let agent_mode = args.get("agent_mode").and_then(|v| v.as_bool()).unwrap_or(false);
    let debug_mode = args.get("debug_mode").and_then(|v| v.as_bool()).unwrap_or(!agent_mode);
    let windowed = args.get("windowed").and_then(|v| v.as_bool()).unwrap_or(true);
    let nosteam = args.get("nosteam").and_then(|v| v.as_bool()).unwrap_or(false);
    let park = args.get("park").and_then(|v| v.as_bool()).unwrap_or(agent_mode);
    let no_focus_steal = args.get("no_focus_steal").and_then(|v| v.as_bool()).unwrap_or(agent_mode);
    let park_width = args.get("park_width").and_then(|v| v.as_i64()).unwrap_or(1280) as i32;
    let park_height = args.get("park_height").and_then(|v| v.as_i64()).unwrap_or(720) as i32;
    let mut extra_args = args.get("extra_args").and_then(|v| v.as_array()).map(|arr| {
        arr.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect::<Vec<String>>()
    }).unwrap_or_default();
    if agent_mode && windowed && !extra_args.iter().any(|a| a.eq_ignore_ascii_case("-windowed")) {
        extra_args.push("-windowed".to_string());
    }
    if let Err(e) = checked_game_args(&extra_args) {
        return error_result(e);
    }
    let allow_second = args.get("allow_second_instance").and_then(|v| v.as_bool()).unwrap_or(false);
    if let Some(why) = second_instance_refusal(find_running_pz_pid(), allow_second) {
        return error_result(why);
    }

    let prev_foreground = claude_agent::current_foreground_window();
    claude_agent::keep_std_handles_private();
    match launch_pz_direct(&paths.pz_install_dir, &paths.user_zomboid_dir, debug_mode, windowed, nosteam, &extra_args) {
        Ok(pid) => {
            let _ = (park_width, park_height);
            // A windowed game is maximized while it boots, parked or not (the player always wants it
            // maximized, and parking kept them from selecting it).
            claude_agent::start_launch_window_guard(prev_foreground, park, no_focus_steal, windowed);
            ToolCallResult {
                content: vec![ToolContent {
                    content_type: "text".to_string(),
                    text: serde_json::to_string_pretty(&json!({
                        "status": "launched",
                        "pid": pid,
                        "debug_mode": debug_mode,
                        "windowed": windowed,
                        "nosteam": nosteam,
                        "agent_mode": agent_mode,
                        "park": park,
                        "no_focus_steal": no_focus_steal,
                        "extra_args": extra_args,
                        "message": if (park || no_focus_steal) && cfg!(windows) {
                            format!("Project Zomboid launched with PID: {}. A windowed game is maximized while it boots.", pid)
                        } else {
                            format!("Project Zomboid launched successfully with PID: {}", pid)
                        }
                    })).unwrap_or_else(|e| format!("Error: {}", e)),
                }],
                is_error: false,
            }
        }
        Err(e) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: format!("Failed to launch Project Zomboid: {}", e),
            }],
            is_error: true,
        },
    }
}

/// Why a launch is refused while a game runs (None to go on).
fn second_instance_refusal(running: Option<u32>, allow: bool) -> Option<String> {
    let pid = running.filter(|_| !allow)?;
    Some(format!(
        "The game is already running (PID {}): use it, or close it first with terminate_game (it saves). Two games on one Zomboid folder write the same save and options; for a second one on purpose give it its own folder (-cachedir=) and allow_second_instance: true, or use mp_test_start.",
        pid
    ))
}

fn handle_terminate_game(args: Value) -> ToolCallResult {
    let pid = args.get("pid").and_then(|v| v.as_u64()).map(|p| p as u32);
    let force = args.get("force").and_then(|v| v.as_bool()).unwrap_or(false);
    let wait = args.get("wait_seconds").and_then(|v| v.as_u64()).unwrap_or(30).min(300);

    match close_pz_game(pid, force, wait) {
        Ok(msg) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: serde_json::to_string_pretty(&json!({
                    "status": "terminated",
                    "pid": pid,
                    "force": force,
                    "message": msg
                })).unwrap_or_else(|e| format!("Error: {}", e)),
            }],
            is_error: false,
        },
        Err(e) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: format!("Failed to terminate game process: {}", e),
            }],
            is_error: true,
        },
    }
}

fn handle_send_game_ipc_command(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let command = match args.get("command") {
        Some(cmd) => cmd.clone(),
        None => return ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: "Missing required argument 'command'.".to_string(),
            }],
            is_error: true,
        },
    };

    match write_game_ipc_command(&paths.user_zomboid_dir, command) {
        Ok(msg) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: serde_json::to_string_pretty(&json!({
                    "status": "enqueued",
                    "message": msg
                })).unwrap_or_else(|e| format!("Error: {}", e)),
            }],
            is_error: false,
        },
        Err(e) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: format!("Failed to enqueue IPC command: {}", e),
            }],
            is_error: true,
        },
    }
}

fn handle_get_game_ipc_response(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };

    match read_game_ipc_response(&paths.user_zomboid_dir) {
        Ok(resp) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: serde_json::to_string_pretty(&json!({
                    "has_response": resp.is_some(),
                    "response": resp
                })).unwrap_or_else(|e| format!("Error: {}", e)),
            }],
            is_error: false,
        },
        Err(e) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: format!("Failed to read IPC response: {}", e),
            }],
            is_error: true,
        },
    }
}

fn handle_install_bridge_companion_mod(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };

    let include_claude_agent = args.get("include_claude_agent").and_then(|v| v.as_bool()).unwrap_or(false);

    match install_bridge_companion_mod(&paths.user_zomboid_dir) {
        Ok(msg) => {
            let agent = if include_claude_agent {
                Some(claude_agent::install_claude_agent_mod(&paths.user_zomboid_dir))
            } else {
                None
            };
            let agent_failed = matches!(agent, Some(Err(_)));
            ToolCallResult {
                content: vec![ToolContent {
                    content_type: "text".to_string(),
                    text: serde_json::to_string_pretty(&json!({
                        "status": if agent_failed { "partial" } else { "installed" },
                        "message": msg,
                        "claude_agent": match &agent {
                            None => Value::Null,
                            Some(Ok(m)) => json!({ "status": "installed", "message": m }),
                            Some(Err(e)) => json!({ "status": "failed", "message": e }),
                        }
                    })).unwrap_or_else(|e| format!("Error: {}", e)),
                }],
                is_error: agent_failed,
            }
        }
        Err(e) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: format!("Failed to install bridge companion mod: {}", e),
            }],
            is_error: true,
        },
    }
}

fn handle_read_app_doc(args: Value) -> ToolCallResult {
    let language = args.get("language").and_then(|v| v.as_str()).unwrap_or("en");
    match args.get("page").and_then(|v| v.as_str()).filter(|p| !p.trim().is_empty()) {
        None => text_result(&json!({ "pages": crate::app_docs::list().into_iter().map(|(name, title)| json!({ "page": name, "title": title })).collect::<Vec<_>>() }), false),
        Some(page) => match crate::app_docs::page(page, language) {
            Some(text) => ToolCallResult { content: vec![ToolContent { content_type: "text".to_string(), text: text.to_string() }], is_error: false },
            None => error_result(format!("There is no help page called \"{}\". Call read_app_doc with no page to list them.", page)),
        },
    }
}

fn text_result(value: &Value, is_error: bool) -> ToolCallResult {
    ToolCallResult {
        content: vec![ToolContent {
            content_type: "text".to_string(),
            text: serde_json::to_string_pretty(value).unwrap_or_else(|e| format!("Error: {}", e)),
        }],
        is_error,
    }
}

fn error_result(message: String) -> ToolCallResult {
    ToolCallResult {
        content: vec![ToolContent {
            content_type: "text".to_string(),
            text: message,
        }],
        is_error: true,
    }
}

fn handle_install_claude_agent_mod(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    match claude_agent::install_claude_agent_mod(&paths.user_zomboid_dir) {
        Ok(msg) => text_result(&json!({ "status": "installed", "mod_id": claude_agent::MOD_ID, "message": msg }), false),
        Err(e) => error_result(format!("Failed to install the Agent mod (PZ Mod Studio - Agent): {}", e)),
    }
}

/// Sends Lua to the Z_ClaudeAgent mod and formats the answer. `status` err/timeout => is_error.
fn run_agent_lua(args: &Value, code: &str) -> ToolCallResult {
    let paths = match folder_paths(args) { Ok(p) => p, Err(r) => return r };
    let timeout_ms = args.get("timeout_ms").and_then(|v| v.as_u64()).unwrap_or(15000);

    match claude_agent::eval_lua(&paths.user_zomboid_dir, code, timeout_ms) {
        Ok(outcome) => {
            let parsed: Option<Value> = serde_json::from_str(outcome.raw.trim()).ok();
            let mut body = json!({
                "id": outcome.id,
                "status": outcome.status,
                "elapsed_ms": outcome.elapsed_ms,
                "result_is_json": parsed.is_some(),
                "result": parsed.unwrap_or_else(|| Value::String(outcome.raw.clone())),
            });
            if outcome.status == "timeout" {
                body["game_running"] = json!(find_running_pz_pid().is_some());
            }
            text_result(&body, outcome.status != "ok")
        }
        Err(e) => error_result(format!("Failed to send command to Z_ClaudeAgent: {}", e)),
    }
}

fn handle_agent_eval_lua(args: Value) -> ToolCallResult {
    let code = match args.get("code").and_then(|v| v.as_str()) {
        Some(c) if !c.trim().is_empty() => c.to_string(),
        _ => return error_result("Missing or empty required argument 'code'.".to_string()),
    };
    let wait_idle_ms = args.get("wait_idle_ms").and_then(|v| v.as_u64()).unwrap_or(0);
    if wait_idle_ms == 0 {
        return run_agent_lua(&args, &code);
    }

    // Poll CA.busy().actions until the timed-action queue is empty or wait_idle_ms passes.
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let start = std::time::Instant::now();
    let deadline = start + std::time::Duration::from_millis(wait_idle_ms);
    let mut idle = json!({ "waited_ms": 0, "idle": false });
    loop {
        let remaining = deadline.saturating_duration_since(std::time::Instant::now()).as_millis() as u64;
        let poll = claude_agent::eval_lua(&paths.user_zomboid_dir, "return CA.busy().actions", remaining.clamp(500, 5000));
        match poll {
            Ok(o) if o.status == "ok" => {
                if o.raw.trim().parse::<f64>().map(|n| n <= 0.0).unwrap_or(false) {
                    idle["idle"] = json!(true);
                    break;
                }
            }
            Ok(o) => {
                idle["poll_error"] = json!(format!("{}: {}", o.status, o.raw));
                break;
            }
            Err(e) => {
                idle["poll_error"] = json!(e);
                break;
            }
        }
        if std::time::Instant::now() >= deadline {
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(250));
    }
    idle["waited_ms"] = json!(start.elapsed().as_millis() as u64);

    let mut result = run_agent_lua(&args, &code);
    if let Some(first) = result.content.first_mut() {
        if let Ok(mut body) = serde_json::from_str::<Value>(&first.text) {
            body["idle_wait"] = idle;
            first.text = serde_json::to_string_pretty(&body).unwrap_or_else(|e| format!("Error: {}", e));
        }
    }
    result
}

fn handle_game_send_key(args: Value) -> ToolCallResult {
    let key = match args.get("key").and_then(|v| v.as_str()) {
        Some(k) if !k.trim().is_empty() => k.to_string(),
        _ => return error_result("Missing or empty required argument 'key'.".to_string()),
    };
    let hold_ms = args.get("hold_ms").and_then(|v| v.as_u64()).unwrap_or(80).min(10000);
    match claude_agent::send_game_key(&key, hold_ms) {
        Ok(msg) => text_result(&json!({ "status": "posted", "key": key, "hold_ms": hold_ms, "message": msg }), false),
        Err(e) => error_result(format!("game_send_key '{}' failed: {}", key, e)),
    }
}

fn handle_agent_ui_list(args: Value) -> ToolCallResult {
    let filter = args.get("filter").and_then(|v| v.as_str());
    let code = format!("return CA.ui({})", claude_agent::lua_opt(filter));
    run_agent_lua(&args, &code)
}

fn handle_agent_ui_click(args: Value) -> ToolCallResult {
    let text = match args.get("text").and_then(|v| v.as_str()) {
        Some(t) if !t.is_empty() => t,
        _ => return error_result("Missing or empty required argument 'text'.".to_string()),
    };
    let type_name = args.get("type_name").and_then(|v| v.as_str());
    let code = format!(
        "return CA.click({}, {})",
        claude_agent::lua_quote(text),
        claude_agent::lua_opt(type_name)
    );
    // Screens build over several frames: retry while CA.click answers "not found".
    let retry_ms = args.get("retry_ms").and_then(|v| v.as_u64()).unwrap_or(20000);
    let deadline = std::time::Instant::now() + std::time::Duration::from_millis(retry_ms);
    let mut attempts = 0u32;
    loop {
        attempts += 1;
        let mut result = run_agent_lua(&args, &code);
        let mut body: Option<Value> = result.content.first().and_then(|c| serde_json::from_str(&c.text).ok());
        let not_found = body
            .as_ref()
            .and_then(|b| b.get("result"))
            .and_then(|r| r.as_str())
            .map(|s| s.contains("not found"))
            .unwrap_or(false);
        if !not_found || std::time::Instant::now() >= deadline {
            if let (Some(b), Some(first)) = (body.as_mut(), result.content.first_mut()) {
                b["attempts"] = json!(attempts);
                if not_found {
                    b["found"] = json!(false);
                }
                first.text = serde_json::to_string_pretty(b).unwrap_or_else(|e| format!("Error: {}", e));
            }
            if not_found {
                result.is_error = true;
            }
            return result;
        }
        std::thread::sleep(std::time::Duration::from_millis(1000));
    }
}

fn handle_game_click_window(args: Value) -> ToolCallResult {
    let fx = args.get("x_frac").and_then(|v| v.as_f64()).unwrap_or(0.5);
    let fy = args.get("y_frac").and_then(|v| v.as_f64()).unwrap_or(0.5);
    match claude_agent::click_game_window(fx, fy) {
        Ok((x, y)) => text_result(&json!({ "status": "clicked", "x": x, "y": y, "x_frac": fx, "y_frac": fy }), false),
        Err(e) => error_result(format!("game_click_window failed: {}", e)),
    }
}

fn handle_agent_enter_game(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let timeout_ms = args.get("timeout_ms").and_then(|v| v.as_u64()).unwrap_or(300000);
    let outcome = claude_agent::enter_game(&paths.user_zomboid_dir, timeout_ms);
    let state = outcome.last_state.as_deref().map(|s| {
        serde_json::from_str::<Value>(s.trim()).unwrap_or_else(|_| Value::String(s.to_string()))
    });
    text_result(&json!({
        "status": if outcome.in_game { "in_game" } else { "not_in_game" },
        "in_game": outcome.in_game,
        "clicks": outcome.clicks,
        "elapsed_ms": outcome.elapsed_ms,
        "state": state,
        "game_running": find_running_pz_pid().is_some()
    }), !outcome.in_game)
}

fn handle_agent_dialog_answer(args: Value) -> ToolCallResult {
    let answer = args.get("answer").and_then(|v| v.as_str()).unwrap_or("YES").to_uppercase();
    if !matches!(answer.as_str(), "YES" | "NO" | "OK") {
        return error_result(format!("Invalid 'answer' value '{}'. Use YES, NO or OK.", answer));
    }
    let code = format!("return CA.answer({})", claude_agent::lua_quote(&answer));
    run_agent_lua(&args, &code)
}

fn handle_agent_game_state(args: Value) -> ToolCallResult {
    run_agent_lua(&args, "return CA.state()")
}

fn handle_capture_game_screenshot(args: Value) -> ToolCallResult {
    let path = args
        .get("path")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(std::path::PathBuf::from)
        .unwrap_or_else(claude_agent::default_screenshot_path);
    if let Err(e) = confined_png(&path) {
        return error_result(e);
    }
    let max_width = args.get("max_width").and_then(|v| v.as_u64()).unwrap_or(1280) as u32;

    match claude_agent::capture_game_screenshot(&path, max_width) {
        Ok(info) => text_result(&json!({
            "status": "saved",
            "path": info.path,
            "width": info.width,
            "height": info.height,
            "source_width": info.source_width,
            "source_height": info.source_height,
            "print_window_ok": info.print_window_ok,
            "looks_blank": info.looks_blank
        }), false),
        Err(e) => error_result(format!("Failed to capture game screenshot: {}", e)),
    }
}

fn handle_game_window(args: Value) -> ToolCallResult {
    let mode = match args.get("mode").and_then(|v| v.as_str()) {
        Some(m) => m.to_lowercase(),
        None => return error_result("Missing required argument 'mode' (park, minimize, show, info).".to_string()),
    };
    let width = args.get("width").and_then(|v| v.as_i64()).unwrap_or(1280) as i32;
    let height = args.get("height").and_then(|v| v.as_i64()).unwrap_or(720) as i32;

    match claude_agent::game_window_action(&mode, width, height) {
        Ok((msg, info)) => text_result(&json!({ "status": "ok", "mode": mode, "message": msg, "window": info }), false),
        Err(e) => error_result(format!("game_window '{}' failed: {}", mode, e)),
    }
}

fn handle_list_mod_profiles(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    match list_instances(paths.user_zomboid_dir) {
        Ok(list) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: serde_json::to_string_pretty(&json!({
                    "total_profiles": list.len(),
                    "profiles": list
                })).unwrap_or_else(|e| format!("Error: {}", e)),
            }],
            is_error: false,
        },
        Err(e) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: format!("Failed to list mod profiles: {}", e),
            }],
            is_error: true,
        },
    }
}

fn handle_create_mod_profile(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let name = match args.get("name").and_then(|v| v.as_str()) {
        Some(n) => n.to_string(),
        None => return ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: "Missing required argument 'name'.".to_string(),
            }],
            is_error: true,
        },
    };

    let description = args.get("description").and_then(|v| v.as_str()).map(|s| s.to_string());
    let active_mod_ids: Vec<String> = args.get("active_mod_ids")
        .and_then(|v| v.as_array())
        .map(|arr| arr.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect())
        .unwrap_or_default();
    let load_order: Vec<String> = args.get("load_order")
        .and_then(|v| v.as_array())
        .map(|arr| arr.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect())
        .unwrap_or_default();

    match create_instance(paths.user_zomboid_dir, name, description, active_mod_ids, load_order) {
        Ok(inst) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: serde_json::to_string_pretty(&inst).unwrap_or_else(|e| format!("Error: {}", e)),
            }],
            is_error: false,
        },
        Err(e) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: format!("Failed to create mod profile: {}", e),
            }],
            is_error: true,
        },
    }
}

fn handle_activate_mod_profile(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let profile_id = match args.get("profile_id").and_then(|v| v.as_str()) {
        Some(id) => id.to_string(),
        None => return ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: "Missing required argument 'profile_id'.".to_string(),
            }],
            is_error: true,
        },
    };

    match activate_instance(paths.user_zomboid_dir, profile_id) {
        Ok(_) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: serde_json::to_string_pretty(&json!({
                    "status": "activated",
                    "message": "Mod profile activated and written to default.txt / ModListData.ini"
                })).unwrap_or_else(|e| format!("Error: {}", e)),
            }],
            is_error: false,
        },
        Err(e) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: format!("Failed to activate mod profile: {}", e),
            }],
            is_error: true,
        },
    }
}

fn handle_list_available_logs(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let list = list_available_log_files(&paths.user_zomboid_dir);
    ToolCallResult {
        content: vec![ToolContent {
            content_type: "text".to_string(),
            text: serde_json::to_string_pretty(&json!({
                "total_logs": list.len(),
                "logs": list
            })).unwrap_or_else(|e| format!("Error: {}", e)),
        }],
        is_error: false,
    }
}

fn handle_read_log_file(args: Value) -> ToolCallResult {
    let file_path = match args.get("file_path").and_then(|v| v.as_str()) {
        Some(p) => p,
        None => return ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: "Missing required argument 'file_path'.".to_string(),
            }],
            is_error: true,
        },
    };

    let max_lines = args.get("max_lines").and_then(|v| v.as_u64()).map(|n| n.min(20_000) as usize).or(Some(200));
    let errors_only = args.get("errors_only").and_then(|v| v.as_bool()).unwrap_or(false);
    let file_path = match confined_log(file_path) {
        Ok(p) => p.to_string_lossy().trim_start_matches(r"\\?\").to_string(),
        Err(e) => return error_result(e),
    };
    let file_path = file_path.as_str();

    match read_log_file(file_path, max_lines) {
        Ok(lines) => {
            let final_lines: Vec<String> = if errors_only {
                lines.into_iter().filter(|l| {
                    let low = l.to_lowercase();
                    low.contains("error") || low.contains("exception") || low.contains("crash") || low.contains("stacktrace")
                }).collect()
            } else {
                lines
            };

            ToolCallResult {
                content: vec![ToolContent {
                    content_type: "text".to_string(),
                    text: serde_json::to_string_pretty(&json!({
                        "file_path": file_path,
                        "returned_lines": final_lines.len(),
                        "lines": final_lines
                    })).unwrap_or_else(|e| format!("Error: {}", e)),
                }],
                is_error: false,
            }
        },
        Err(e) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: format!("Failed to read log file: {}", e),
            }],
            is_error: true,
        },
    }
}

/// One result shape for the tools below: JSON on success, the reason with `isError` on failure.
fn json_result<T: serde::Serialize>(result: Result<T, String>) -> ToolCallResult {
    match result {
        Ok(value) => ToolCallResult {
            content: vec![ToolContent {
                content_type: "text".to_string(),
                text: serde_json::to_string_pretty(&value).unwrap_or_else(|e| format!("Error: {}", e)),
            }],
            is_error: false,
        },
        Err(e) => ToolCallResult {
            content: vec![ToolContent { content_type: "text".to_string(), text: e }],
            is_error: true,
        },
    }
}

fn arg_str<'a>(args: &'a Value, key: &str) -> &'a str {
    args.get(key).and_then(|v| v.as_str()).unwrap_or("")
}

fn handle_publish_file_into_package(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    // Without one: the active profile's package (never one built for another profile).
    let package = args.get("package_folder_name").and_then(|v| v.as_str()).unwrap_or("");
    let (relative_path, content) = (arg_str(&args, "relative_path"), arg_str(&args, "content"));
    if relative_path.is_empty() || content.is_empty() {
        return json_result::<()>(Err("Both 'relative_path' and 'content' are required.".to_string()));
    }
    if let Err(e) = crate::patch_generator::refuse_package_change_while_game_runs() {
        return json_result::<()>(Err(e));
    }
    json_result(crate::patch_generator::publish_file_into_package(&paths.user_zomboid_dir, &paths.mod_list_ini_path, package, relative_path, content))
}

fn handle_get_frame_report(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    json_result::<Option<crate::sandbox::smooth_frames::SmoothFramesReport>>(Ok(crate::sandbox::smooth_frames::read(&paths.user_zomboid_dir)))
}

fn handle_remove_file_from_package(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let package = args.get("package_folder_name").and_then(|v| v.as_str()).unwrap_or("Z_PZModStudio_MergedPatch");
    let file = arg_str(&args, "file");
    if file.is_empty() {
        return json_result::<()>(Err("'file' is required.".to_string()));
    }
    if let Err(e) = crate::patch_generator::refuse_package_change_while_game_runs() {
        return json_result::<()>(Err(e));
    }
    json_result(crate::patch_generator::remove_file_from_package(&paths.user_zomboid_dir, &paths.mod_list_ini_path, package, file))
}

fn handle_keep_mod_version(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let mod_id = arg_str(&args, "mod_id");
    if mod_id.is_empty() {
        return json_result::<()>(Err("'mod_id' is required.".to_string()));
    }
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    json_result(crate::snapshots::keep_mod(&catalog, &paths.user_zomboid_dir, &paths.workshop_dir, mod_id))
}

fn handle_list_mod_versions(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let mut round = Value::Null;
    if args.get("keep_now").and_then(|v| v.as_bool()).unwrap_or(false) {
        round = match crate::snapshots::keep_round(&paths, true) {
            Ok(status) => json!(status),
            Err(e) => return json_result::<()>(Err(e)),
        };
    }
    let mod_id = arg_str(&args, "mod_id");
    if mod_id.is_empty() {
        return json_result(crate::snapshots::summary(&paths.user_zomboid_dir).map(|s| json!({ "store": s, "round": round })));
    }
    let versions: Vec<_> = crate::snapshots::list_kept_versions(&paths.user_zomboid_dir, &paths.workshop_dir).into_iter().filter(|v| v.mod_id == mod_id).collect();
    let folder = crate::snapshots::summary(&paths.user_zomboid_dir).map(|s| s.folder).ok();
    json_result::<Value>(Ok(json!({ "mod_id": mod_id, "versions": versions, "folder": folder, "round": round })))
}

fn handle_mod_versions_settings(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let mut moved = Value::Null;
    let store_dir = arg_str(&args, "store_dir");
    if !store_dir.is_empty() {
        moved = match crate::snapshots::set_folder(&paths, store_dir) {
            Ok(m) => json!(m.moved),
            Err(e) => return json_result::<()>(Err(e)),
        };
    }
    let cap_gb = args.get("cap_gb").and_then(|v| v.as_f64());
    let enabled = args.get("enabled").and_then(|v| v.as_bool());
    if cap_gb.is_some() || enabled.is_some() {
        let now = match crate::snapshots::summary(&paths.user_zomboid_dir) {
            Ok(s) => s.settings,
            Err(e) => return json_result::<()>(Err(e)),
        };
        let cap = cap_gb.map(|g| (g.max(0.0) * (1u64 << 30) as f64) as u64).unwrap_or(now.cap_bytes);
        if let Err(e) = crate::snapshots::set_settings(&paths.user_zomboid_dir, enabled.unwrap_or(now.enabled), cap) {
            return json_result::<()>(Err(e));
        }
    }
    json_result(crate::snapshots::summary(&paths.user_zomboid_dir).map(|s| json!({ "moved": moved, "summary": s })))
}

fn handle_use_mod_version(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let path = arg_str(&args, "path");
    if path.is_empty() {
        return json_result::<()>(Err("'path' is required (from list_mod_versions).".to_string()));
    }
    if let Some(pid) = find_running_pz_pid() {
        return json_result::<()>(Err(format!("The game is running (PID {}): close it first, it holds the mod's files.", pid)));
    }
    json_result(crate::snapshots::restore_kept_version(&paths.user_zomboid_dir, path))
}

fn handle_back_to_workshop_version(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let mod_id = arg_str(&args, "mod_id");
    if mod_id.is_empty() {
        return json_result::<()>(Err("'mod_id' is required.".to_string()));
    }
    if let Some(pid) = find_running_pz_pid() {
        return json_result::<()>(Err(format!("The game is running (PID {}): close it first, it holds the mod's files.", pid)));
    }
    if let Some(servers) = crate::catalog::listed_by_a_server(&paths.user_zomboid_dir, mod_id) {
        return json_result::<()>(Err(format!("The kept version of {} stays: the server {} lists it, and a server without Steam reads only Zomboid/mods. Take it out of that server's mods first.", mod_id, servers)));
    }
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    json_result(crate::snapshots::back_to_workshop(&catalog, &paths.user_zomboid_dir, mod_id).map(|folder| json!({ "folder": folder, "moved_to": "Zomboid/PZModStudio_Backups/mods" })))
}

/// The Diagnostics fix "make_compatible_copy", as the app's button does it.
fn handle_make_compatible_copy(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let mod_id = arg_str(&args, "mod_id");
    if mod_id.is_empty() {
        return json_result::<()>(Err("'mod_id' is required.".to_string()));
    }
    if let Some(pid) = find_running_pz_pid() {
        return json_result::<()>(Err(format!("The game is running (PID {}): close it first, it holds the mod's files.", pid)));
    }
    let replace = args.get("replace_existing").and_then(|v| v.as_bool()).unwrap_or(false);
    let result = crate::load_order::mod_info::read_installed_game_version(&paths.user_zomboid_dir)
        .ok_or_else(|| "The installed game version is unknown: start Project Zomboid once so Zomboid/version.txt exists.".to_string())
        .and_then(|game| {
            let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, Some(game));
            let original = catalog
                .mods
                .iter()
                .find(|m| m.id == mod_id && m.source != crate::catalog::ModSource::Local)
                .ok_or_else(|| format!("{} is not installed from the Workshop.", mod_id))?;
            let workshop_id = match &original.source {
                crate::catalog::ModSource::Workshop { workshop_id } => Some(workshop_id.clone()),
                _ => None,
            };
            let active = crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
            let index = crate::sandbox::requires::index_modules(&paths, &catalog, &active);
            crate::compat::make_compatible_copy_with_index(Path::new(&original.root_dir), &paths.user_zomboid_dir, game, workshop_id, replace, &index)
        });
    json_result(result)
}

/// The Saves screen's remove, rename and bin, for agents.
fn handle_saves_tool(name: &str, args: Value) -> ToolCallResult {
    let paths = resolve_paths(&args);
    let z = match zomboid_of(&paths) {
        Ok(z) => z,
        Err(e) => return error_result(e),
    };
    let game = find_running_pz_pid().is_some();
    let save_id = arg_str(&args, "save_id");
    let result: Result<Value, String> = match name {
        "save_remove" => {
            if let Some(why) = crate::server_manager::running_world_refusal(&paths.user_zomboid_dir, save_id) {
                Err(why)
            } else {
                crate::save_backup::remove_save(&z, save_id, game).map(|to| json!({ "removed": save_id, "moved_to": to }))
            }
        }
        "save_rename" => crate::save_backup::rename_save(&z, save_id, arg_str(&args, "new_name"), game).map(|id| json!({ "was": save_id, "now": id })),
        "saves_lost" => {
            let lost = crate::save_backup::lost_saves(&z);
            let done: Result<Value, String> = match arg_str(&args, "action") {
                "" | "list" => Ok(json!(null)),
                "recover" => match lost.iter().find(|l| l.id == save_id) {
                    None => Err(format!("{} is not a lost save with backups.", save_id)),
                    Some(l) => match crate::server_manager::running_world_refusal(&paths.user_zomboid_dir, save_id) {
                        Some(why) => Err(why),
                        None => {
                            let file = match arg_str(&args, "file") {
                                "" => l.backups[0].file.clone(),
                                f => f.to_string(),
                            };
                            crate::save_backup::restore_backup(&z, save_id, &file, game).map(|_| json!({ "recovered": save_id, "from": file }))
                        }
                    },
                },
                "delete" => crate::save_backup::delete_lost_backups(&z, save_id).map(|freed| json!({ "freed_bytes": freed })),
                other => Err(format!("Unknown action '{}': list, recover or delete.", other)),
            };
            done.map(|did| {
                let brief: Vec<Value> = crate::save_backup::lost_saves(&z).iter().map(|l| json!({ "id": l.id, "backups": l.backups.len(), "zip_bytes": l.zip_bytes, "newest": l.backups[0].at, "newest_file": l.backups[0].file })).collect();
                json!({ "did": did, "lost": brief })
            })
        }
        _ => {
            let (mode, folder) = (arg_str(&args, "mode"), arg_str(&args, "folder"));
            let done: Result<Value, String> = match arg_str(&args, "action") {
                "" | "list" => Ok(json!(null)),
                "restore" if game => Err("The game is running: close it first.".to_string()),
                "restore" => crate::save_backup::restore_removed_save(&z, mode, folder).map(|id| json!({ "restored": id })),
                "delete" if mode.is_empty() || folder.is_empty() => Err("'delete' needs mode and folder; 'empty' deletes them all.".to_string()),
                "delete" => crate::save_backup::delete_removed_saves(&z, Some((mode, folder))).map(|freed| json!({ "freed_bytes": freed })),
                "empty" => crate::save_backup::delete_removed_saves(&z, None).map(|freed| json!({ "freed_bytes": freed })),
                other => Err(format!("Unknown action '{}': list, restore, delete or empty.", other)),
            };
            done.map(|did| json!({ "did": did, "bin": crate::save_backup::removed_saves(&z) }))
        }
    };
    if result.is_ok() {
        crate::studio_link::write_saves_file(&z);
    }
    json_result(result)
}

fn handle_remove_local_mod(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let mod_id = arg_str(&args, "mod_id");
    if mod_id.is_empty() {
        return json_result::<()>(Err("'mod_id' is required.".to_string()));
    }
    if let Some(pid) = find_running_pz_pid() {
        return json_result::<()>(Err(format!("The game is running (PID {}): close it first.", pid)));
    }
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let active = crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default();
    json_result(crate::compat::remove_local_mod(&catalog, &paths.user_zomboid_dir, mod_id, &active).map(|to| json!({ "removed": mod_id, "moved_to": to })))
}

fn handle_remove_compatible_copy(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let folder = arg_str(&args, "folder");
    if folder.is_empty() {
        return json_result::<()>(Err("'folder' is required.".to_string()));
    }
    if let Some(pid) = find_running_pz_pid() {
        return json_result::<()>(Err(format!("The game is running (PID {}): close it first.", pid)));
    }
    // As the app's button: a server's list keeps the copy (a server without Steam reads only Zomboid/mods).
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    for m in catalog.mods.iter().filter(|m| m.source == crate::catalog::ModSource::Local && Path::new(&m.root_dir).file_name().is_some_and(|n| n.to_string_lossy() == folder)) {
        if let Some(servers) = crate::catalog::listed_by_a_server(&paths.user_zomboid_dir, &m.id) {
            return json_result::<()>(Err(format!("The copy of {} stays: the server {} lists it, and a server without Steam reads only Zomboid/mods. Take it out of that server's mods first.", m.id, servers)));
        }
    }
    json_result(crate::game_builds::judged::guard_mods_write(&paths.user_zomboid_dir).and_then(|_| crate::compat::remove_compatible_copy(&paths.user_zomboid_dir, folder)).map(|_| json!({ "removed": folder })))
}

fn handle_mp_check_mods(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let ids: Vec<String> = match args.get("mod_ids").and_then(|v| v.as_array()) {
        Some(list) if !list.is_empty() => list.iter().filter_map(|v| v.as_str().map(str::to_string)).collect(),
        _ => crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default(),
    };
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let game = (!paths.pz_install_dir.is_empty()).then(|| std::path::PathBuf::from(&paths.pz_install_dir));
    let reports: Vec<Value> = ids
        .iter()
        .filter(|id| !id.starts_with("Z_PZModStudio_"))
        .filter_map(|id| catalog.resolve(id.trim()))
        .filter_map(|m| {
            crate::mplint::assess(std::path::Path::new(&m.root_dir), game.as_deref(), Some(m.info.description.as_str())).ok().map(|r| {
                json!({
                    "mod_id": m.id, "name": m.name, "verdict": r.verdict, "declared": r.declared, "declared_quote": r.declared_quote,
                    "files_checked": r.files_checked, "has_server_lua": r.has_server_lua,
                    "against": r.findings.iter().filter(|f| f.counts_against()).count(), "findings": r.findings
                })
            })
        })
        .collect();
    let count = |v: &str| reports.iter().filter(|r| r["verdict"] == v).count();
    let list_verdict = if count("no") > 0 { "no" } else if count("partial") > 0 { "partial" } else { "ok" };
    let not_for_mp: Vec<&Value> = reports.iter().filter(|r| r["verdict"] == "no").map(|r| &r["mod_id"]).collect();
    let partial: Vec<&Value> = reports.iter().filter(|r| r["verdict"] == "partial").map(|r| &r["mod_id"]).collect();
    json_result(Ok(json!({
        "list_verdict": list_verdict, "not_for_mp": not_for_mp, "partial": partial,
        "scope": "Only matters on a server or in co-op. Verdicts come from each mod's description (single player only / multiplayer compatible) and from calls its client Lua makes that the game only makes on the server; a copied vanilla file is not held against the mod. The check cannot see every way a mod can fail on a server.",
        "mods_checked": ids.len(), "reports": reports
    })))
}

fn handle_scan_mod_security(args: Value) -> ToolCallResult {
    let paths = resolve_paths(&args);
    let zomboid = match zomboid_of(&paths) {
        Ok(z) => z,
        Err(e) => return error_result(e),
    };
    let z = zomboid.as_path();
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let ids: Vec<String> = match args.get("mod_ids").and_then(|v| v.as_array()) {
        Some(a) if !a.is_empty() => a.iter().filter_map(|v| v.as_str().map(str::to_string)).collect(),
        _ => crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default(),
    };
    json_result::<Vec<crate::security::ModScan>>(Ok(crate::security::scan_mods(z, &catalog, &ids)))
}

fn handle_java_patches(args: Value) -> ToolCallResult {
    let paths = resolve_paths(&args);
    let zomboid = match zomboid_of(&paths) {
        Ok(z) => z,
        Err(e) => return error_result(e),
    };
    let z = zomboid.as_path();
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let ids: Vec<String> = match args.get("mod_ids").and_then(|v| v.as_array()) {
        Some(a) if !a.is_empty() => a.iter().filter_map(|v| v.as_str().map(str::to_string)).collect(),
        _ => crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default(),
    };
    let detail = args.get("detail").and_then(|v| v.as_bool()).unwrap_or(false);
    let radar = crate::java_patches::radar(z, &catalog, &ids);
    let in_mod_health = crate::java_patches::overlap_issues(&radar).len();
    let mods: Vec<Value> = radar
        .mods
        .iter()
        .map(|m| {
            let mut not_applied: std::collections::BTreeMap<&str, usize> = std::collections::BTreeMap::new();
            for p in &m.patches {
                if let Some(why) = p.not_applied.as_deref() {
                    *not_applied.entry(why).or_default() += 1;
                }
            }
            let mut v = json!({
                "mod_id": m.mod_id, "name": m.name, "jar": m.jar, "package": m.package, "side": m.side,
                "classes_read": m.classes_read,
                "patch_count": m.applied().count(),
                "classes": crate::java_patches::by_class(m),
                "not_applied": not_applied,
                "patches_in_code": m.patches_in_code,
                "unknown": m.unknown,
            });
            if detail {
                v["patches"] = json!(m.patches);
            }
            v
        })
        .collect();
    let overlaps: Vec<Value> = radar
        .overlaps
        .iter()
        .map(|o| {
            json!({
                "target_class": o.target_class, "owner_mod": o.owner_mod, "kind": o.kind, "methods": o.methods,
                "delegations_meet": o.delegations_meet,
                "mods": o.mods.iter().map(|s| {
                    let methods: std::collections::BTreeSet<&str> = s.patches.iter().filter_map(|p| p.target_method.as_deref()).collect();
                    let effects: std::collections::BTreeSet<&str> = s.patches.iter().flat_map(|p| p.effects.iter().map(String::as_str)).collect();
                    json!({
                        "mod_id": s.mod_id, "name": s.name, "methods": methods, "effects": effects,
                        "replaces": s.patches.iter().any(|p| p.kind == crate::java_patches::PatchKind::Delegation),
                        "by_code": s.patches.iter().any(|p| p.by_code),
                    })
                }).collect::<Vec<_>>(),
            })
        })
        .collect();
    json_result::<Value>(Ok(json!({
        "scope": "What the jars declare with ZombieBuddy's @Patch annotation, read without running them. An overlap means two mods change the same class or method, not that they conflict: that depends on what each patch does. A jar's own code can patch more than it declares (patches_in_code).",
        "zombiebuddy_in_list": radar.zombiebuddy_in_list,
        "java_mods": mods.len(),
        "mods": mods,
        "overlaps": overlaps,
        "in_mod_health": in_mod_health,
    })))
}

fn handle_check_mod_api(args: Value) -> ToolCallResult {
    // The game's files of the build this folder plays, as Diagnostics reads them.
    let paths = match folder_paths(&args) { Ok(p) => crate::game_builds::judged::judged_paths(&p), Err(r) => return r };
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    // The list whose definitions count as known: `active_mod_ids`, else default.txt.
    let active: Vec<String> = match args.get("active_mod_ids").and_then(|v| v.as_array()) {
        Some(a) if !a.is_empty() => a.iter().filter_map(|v| v.as_str().map(str::to_string)).collect(),
        _ => crate::load_order::ini_parser::read_mod_list_ini(&paths.mod_list_ini_path).map(|d| d.active_mods).unwrap_or_default(),
    };
    let ids: Vec<String> = match args.get("mod_ids").and_then(|v| v.as_array()) {
        Some(a) if !a.is_empty() => a.iter().filter_map(|v| v.as_str().map(str::to_string)).collect(),
        _ => active.clone(),
    };
    json_result(crate::api_lint::check_mods(&paths, &catalog, &ids, &active))
}

pub(crate) fn handle_save_inside(args: Value) -> ToolCallResult {
    let paths = resolve_paths(&args);
    let save_id = arg_str(&args, "save_id");
    if save_id.is_empty() {
        return json_result::<()>(Err("'save_id' is required (<mode>/<world>).".to_string()));
    }
    json_result(zomboid_of(&paths).and_then(|z| crate::save_backup::inside::read(&z, save_id)))
}

pub(crate) fn handle_save_mod_maps(args: Value) -> ToolCallResult {
    let paths = resolve_paths(&args);
    let zomboid = match zomboid_of(&paths) {
        Ok(z) => z,
        Err(e) => return json_result::<Value>(Err(e)),
    };
    let z = zomboid.as_path();
    let cells = crate::map_cells::map_cells(&paths.pz_install_dir, &paths.workshop_dir, z);
    let fix = args.get("fix").and_then(|v| v.as_bool()).unwrap_or(false);
    let save_id = args.get("save_id").and_then(|v| v.as_str()).map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    if fix {
        let Some(id) = save_id else { return json_result::<Value>(Err("fix needs save_id (<mode>/<world>).".to_string())) };
        let running = crate::sandbox::find_running_pz_pid().is_some();
        return json_result(crate::save_backup::maps::add_maps(z, &paths.pz_install_dir, &cells, &id, running).map(|f| json!(f)));
    }
    let mut saves = crate::save_backup::maps::missing_maps(z, &paths.pz_install_dir, &cells);
    if let Some(id) = &save_id {
        saves.retain(|k, _| k == id);
    }
    json_result(Ok(json!({
        "saves": saves,
        "note": "Each entry: `listed` (what the save loads, map_ver.bin), `missing` (folder, mod, cells, empty_chunks already generated bare, over_listed cells a loaded map covers too). Fix with fix: true and save_id, game closed."
    })))
}

pub(crate) fn handle_save_profile_mods(args: Value) -> ToolCallResult {
    let paths = resolve_paths(&args);
    let zomboid = match zomboid_of(&paths) {
        Ok(z) => z,
        Err(e) => return json_result::<Value>(Err(e)),
    };
    let z = zomboid.as_path();
    let save_id = args.get("save_id").and_then(|v| v.as_str()).map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    if args.get("add").and_then(|v| v.as_bool()).unwrap_or(false) {
        let Some(id) = save_id else { return json_result::<Value>(Err("add needs save_id (<mode>/<world>).".to_string())) };
        if crate::sandbox::find_running_pz_pid().is_some() {
            return json_result::<Value>(Err("Project Zomboid is running: close it first, the game writes the save while it runs.".to_string()));
        }
        return json_result(crate::studio_link::add_profile_mods_to_save(z, &id, None).map(|r| json!(r)));
    }
    let cells = crate::map_cells::map_cells(&paths.pz_install_dir, &paths.workshop_dir, z);
    let mut saves = crate::studio_link::profile_mods_not_in_saves(z, Some(&cells));
    if let Some(id) = &save_id {
        saves.retain(|k, _| k == id);
    }
    json_result(Ok(json!({ "saves": saves })))
}

fn handle_workshop_item(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let ids = crate::workshop::parse_ids(arg_str(&args, "id"));
    let Some(id) = ids.first() else {
        return error_result("id: a Workshop id or its page link".to_string());
    };
    // An item the player unsubscribed from is not installed for the app, though Steam keeps its folder a while.
    let unsubscribed = crate::instance_manager::unsubscribed::pending_in(&paths.workshop_dir, &paths.user_zomboid_dir);
    let installed = crate::workshop::local_state(&paths.workshop_dir).and_then(|s| s.items.get(id).cloned()).filter(|_| !unsubscribed.contains(id));
    json_result(crate::workshop::item_details(id).map(|d| json!({ "details": d, "installed": installed })))
}

fn handle_workshop_search(args: Value) -> ToolCallResult {
    let mut q = json!({});
    for (from, to) in [("text", "text"), ("sort", "sort"), ("build", "build"), ("category", "category"), ("page", "page"), ("per_page", "perPage")] {
        if let Some(v) = args.get(from) {
            if !v.is_null() {
                q[to] = v.clone();
            }
        }
    }
    if q.get("sort").is_none() && q.get("text").and_then(|t| t.as_str()).map(|t| !t.trim().is_empty()).unwrap_or(false) {
        q["sort"] = json!("relevance");
    }
    let query: crate::workshop::BrowseQuery = match serde_json::from_value(q) {
        Ok(q) => q,
        Err(e) => return error_result(format!("search arguments: {}", e)),
    };
    json_result(crate::workshop::search_public(&query))
}

fn handle_workshop_comments(args: Value) -> ToolCallResult {
    let ids = crate::workshop::parse_ids(arg_str(&args, "id"));
    let Some(id) = ids.first() else {
        return error_result("id: a Workshop id or its page link".to_string());
    };
    let start = args.get("start").and_then(|v| v.as_u64()).unwrap_or(0).min(u32::MAX as u64) as u32;
    let count = args.get("count").and_then(|v| v.as_u64()).unwrap_or(20).min(crate::workshop::comments::COMMENTS_MAX as u64) as u32;
    json_result(crate::workshop::comments(id, start, count))
}

fn handle_community_index_lookup(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let index = crate::rules::index::current(&paths.user_zomboid_dir);
    let mod_id = arg_str(&args, "mod_id");
    if mod_id.is_empty() {
        return json_result::<crate::rules::index::CommunityIndex>(Ok(index));
    }
    json_result(Ok(json!({
        "summary": crate::rules::community::summary(&paths.user_zomboid_dir),
        "registry": index.get(mod_id).cloned(),
    })))
}

fn handle_learned_on_this_pc(args: Value) -> ToolCallResult {
    let paths = resolve_paths(&args);
    let zomboid = match zomboid_of(&paths) {
        Ok(z) => z,
        Err(e) => return error_result(e),
    };
    let catalog = crate::catalog::build_catalog(&paths.workshop_dir, &paths.user_zomboid_dir, None);
    let mut learned_now = None;
    if args.get("learn_now").and_then(|v| v.as_bool()).unwrap_or(false) {
        match crate::rules::learned::learn(&zomboid, &catalog) {
            Ok(n) => learned_now = Some(n),
            Err(e) => return error_result(e),
        }
    }
    let mut summary = crate::rules::learned::summary(&zomboid, &catalog);
    let mod_id = arg_str(&args, "mod_id");
    if !mod_id.is_empty() {
        summary.issues.retain(|i| i.mod_id == mod_id);
    }
    json_result(Ok(json!({ "learned_now": learned_now, "summary": summary })))
}

fn handle_studio_note(args: Value) -> ToolCallResult {
    let paths = resolve_paths(&args);
    let z = match zomboid_of(&paths) {
        Ok(z) => z,
        Err(e) => return error_result(e),
    };
    let text = arg_str(&args, "text");
    let (mod_id, group) = (arg_str(&args, "mod_id"), arg_str(&args, "group"));
    if !group.is_empty() {
        return json_result(crate::mod_meta::set_group_studio_note(&z, group, text));
    }
    if mod_id.is_empty() {
        return error_result("mod_id or group is required".to_string());
    }
    json_result(crate::mod_meta::set_studio_note(&z, mod_id, text))
}

fn handle_mod_group(args: Value) -> ToolCallResult {
    let paths = resolve_paths(&args);
    let z = match zomboid_of(&paths) {
        Ok(z) => z,
        Err(e) => return error_result(e),
    };
    let group = arg_str(&args, "group");
    let ids: Vec<String> = args.get("mod_ids").and_then(|v| v.as_array()).map(|a| a.iter().filter_map(|v| v.as_str().map(str::to_string)).collect()).unwrap_or_default();
    match arg_str(&args, "action") {
        "add" if !ids.is_empty() => json_result(crate::mod_meta::set_in_group_by_studio(&z, group, &ids, true)),
        "remove" if !ids.is_empty() => json_result(crate::mod_meta::set_in_group_by_studio(&z, group, &ids, false)),
        "rename" => json_result(crate::mod_meta::rename_group(&z, group, arg_str(&args, "to"))),
        "delete" => json_result(crate::mod_meta::delete_group(&z, group)),
        "hide" | "show" if !group.is_empty() => json_result(crate::mod_meta::set_group_hidden(&z, group, arg_str(&args, "action") == "hide")),
        "hide" | "show" if !ids.is_empty() => json_result(crate::mod_meta::set_mods_hidden(&z, &ids, arg_str(&args, "action") == "hide")),
        "color" if !group.is_empty() => json_result(crate::mod_meta::set_group_color(&z, group, Some(arg_str(&args, "color")))),
        "image" if !group.is_empty() => match arg_str(&args, "image_path").trim() {
            "" => json_result(crate::mod_meta::clear_group_image(&z, group)),
            p => json_result(crate::mod_meta::set_group_image(&z, group, std::path::Path::new(p))),
        },
        _ => error_result("action is add, remove (both with mod_ids), rename (with to), delete, hide / show (with group or mod_ids), color (with color) or image (with image_path); every action but hide / show needs group".to_string()),
    }
}

/// The tools the Doctor's chat runs by itself: they only read.
pub const DOCTOR_READ_TOOLS: &[&str] = &[
    "get_studio_paths", "get_game_status", "get_monitor_logs", "list_available_logs", "get_crash_diagnostics", "cards_from_log", "get_error_report", "zb_exclusions",
    "server_status", "mp_test_status", "list_installed_mods", "get_mod_health", "sort_mod_load_order", "scan_mod_conflicts", "list_mod_profiles",
    "list_merged_packages", "game_resources", "game_live", "function_overrides", "mp_check_mods", "scan_mod_security", "java_patches", "java_links", "session_changes", "check_mod_api",
    "get_frame_report", "workshop_item", "workshop_comments", "workshop_downloads", "workshop_search", "community_index_lookup", "learned_on_this_pc", "brain_overview",
    "brain_mod_history", "mod_notes_and_groups", "list_load_rules", "save_inside", "learned_index_drafts", "brain_suspects", "brain_period", "brain_marks",
    "brain_perf_drift", "brain_mod_graph", "brain_search",
    "brain_feedback", "brain_diary",
];
/// The tools the Doctor's chat runs only after the player confirms: they change the Studio's
/// own notes, groups, rules and dismissed issues, nothing of the game or the mods.
pub const DOCTOR_CONFIRM_TOOLS: &[&str] = &["studio_note", "mod_group", "add_load_rule", "remove_load_rule", "dismiss_index_issue"];

fn handle_dismiss_index_issue(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let (mod_id, title) = (arg_str(&args, "mod_id"), arg_str(&args, "title"));
    if mod_id.is_empty() || title.is_empty() {
        return error_result("mod_id and title are required".to_string());
    }
    let dismissed = args.get("dismissed").and_then(|v| v.as_bool()).unwrap_or(true);
    json_result(crate::rules::index::set_dismissed(&paths.user_zomboid_dir, mod_id, title, dismissed).map(|_| json!({ "mod_id": mod_id, "title": title, "dismissed": dismissed })))
}

fn handle_list_load_rules(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    json_result::<Vec<crate::rules::UserRule>>(Ok(crate::rules::load_rules(&paths.user_zomboid_dir)))
}

fn handle_add_load_rule(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let note = args.get("note").and_then(|v| v.as_str()).map(str::to_string).filter(|n| !n.trim().is_empty());
    json_result(crate::rules::add_rule(&paths.user_zomboid_dir, arg_str(&args, "mod_id"), arg_str(&args, "after"), note))
}

fn handle_remove_load_rule(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    json_result(crate::rules::remove_rule(&paths.user_zomboid_dir, arg_str(&args, "mod_id"), arg_str(&args, "after")))
}

fn handle_list_merged_packages(args: Value) -> ToolCallResult {
    let paths = match folder_paths(&args) { Ok(p) => p, Err(r) => return r };
    let list = list_merged_packages(&paths.user_zomboid_dir, &paths.mod_list_ini_path);
    ToolCallResult {
        content: vec![ToolContent {
            content_type: "text".to_string(),
            text: serde_json::to_string_pretty(&json!({
                "total_packages": list.len(),
                "packages": list
            })).unwrap_or_else(|e| format!("Error: {}", e)),
        }],
        is_error: false,
    }
}

#[cfg(test)]
mod hardening_tests {
    use super::*;

    #[test]
    fn a_second_game_is_refused_unless_asked_for() {
        let why = second_instance_refusal(Some(4242), false).unwrap();
        assert!(why.contains("4242") && why.contains("terminate_game") && why.contains("allow_second_instance"), "{}", why);
        assert!(second_instance_refusal(Some(4242), true).is_none());
        assert!(second_instance_refusal(None, false).is_none());
    }

    #[test]
    fn a_panicking_tool_answers_an_error() {
        let r = execute_tool("__panics", json!({}));
        assert!(r.is_error);
    }

    #[test]
    fn only_the_game_s_own_options_are_passed() {
        assert!(checked_game_args(&["-debug".into(), "+connect".into(), "127.0.0.1:16261".into(), "-cachedir=C:/x".into()]).is_ok());
        for bad in ["-javaagent:evil.jar", "-agentpath:x.dll", "-XX:OnError=calc", "-Dfoo=1", "--", "-jar"] {
            assert!(checked_game_args(&[bad.to_string()]).is_err(), "{}", bad);
        }
    }

    #[test]
    fn logs_and_screenshots_stay_in_their_folders() {
        let _home = crate::zomboid_folder::empty_test_home();
        assert!(confined_log("C:/Windows/win.ini").is_err());
        let outside = std::env::temp_dir().join(format!("pzms-confined-{}.txt", std::process::id()));
        std::fs::write(&outside, "x").unwrap();
        assert!(confined_log(&outside.to_string_lossy()).is_err(), "a .txt outside Zomboid and the game");
        let _ = std::fs::remove_file(&outside);
        assert!(confined_png(std::path::Path::new("C:/Windows/System32/x.dll")).is_err());
        assert!(confined_png(&std::env::temp_dir().join("pz-mod-studio").join("shot.exe")).is_err());
        assert!(confined_png(&std::env::temp_dir().join("pz-mod-studio").join("shot.png")).is_ok());
    }

    #[test]
    fn get_mod_health_offers_no_fix_on_a_row_with_nothing_to_do() {
        let _home = crate::zomboid_folder::empty_test_home();
        let root = std::env::temp_dir().join(format!("pzms-mcp-health-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        let tool = root.join("workshop").join("777").join("mods").join("Tool");
        std::fs::create_dir_all(tool.join("42")).unwrap();
        std::fs::write(tool.join("mod.info"), "id=Tool\nname=Tool\n").unwrap();
        std::fs::write(tool.join("helper.exe"), b"x").unwrap();
        let z = root.join("Zomboid");
        std::fs::create_dir_all(z.join("mods")).unwrap();
        std::fs::create_dir_all(root.join("game")).unwrap();
        let r = execute_tool("get_mod_health", json!({
            "user_zomboid_dir": z.to_string_lossy(),
            "workshop_dir": root.join("workshop").to_string_lossy(),
            "pz_install_dir": root.join("game").to_string_lossy(),
            "active_mod_ids": ["Tool"],
        }));
        let _ = std::fs::remove_dir_all(&root);
        let v: Value = serde_json::from_str(&r.content[0].text).unwrap();
        let issues = v["issues"].as_array().cloned().unwrap_or_default();
        assert!(issues.iter().any(|i| i["code"] == "security_executable"), "{}", r.content[0].text);
        for i in issues.iter().filter(|i| i["state"] == "info" || i["code"].as_str().is_some_and(|c| c.starts_with("security_"))) {
            assert_eq!(i["fixes"], json!([]), "{}", i);
        }
    }

    #[test]
    fn a_server_name_cannot_walk_out_of_the_server_folder() {
        let _home = crate::zomboid_folder::empty_test_home();
        let r = execute_tool("server_start", json!({ "name": "../../secret" }));
        assert!(r.is_error && r.content[0].text.contains("letters"), "{}", r.content[0].text);
    }
}
