/**
 * What the MCP server offers, by group, for Settings > MCP. The one list the screen draws from:
 * counts are its lengths, and mcpTools.test.ts checks it against the server's own registry
 * (src-tauri/src/mcp), so a tool added there fails the test until it has a group here.
 * Titles and blurbs are under settings.mcp.groups.<key> in the locales.
 */
export interface McpGroup {
  key: string;
  /** Accent of the group title and its tool names. */
  tone: 'cyan' | 'amber' | 'emerald' | 'sky' | 'violet' | 'rose' | 'slate';
  tools: string[];
}

export const MCP_GROUPS: McpGroup[] = [
  {
    key: 'game',
    tone: 'cyan',
    tools: [
      'get_game_status', 'launch_game', 'terminate_game', 'send_game_ipc_command', 'get_game_ipc_response',
      'install_bridge_companion_mod', 'install_claude_agent_mod', 'agent_eval_lua', 'agent_ui_list', 'agent_ui_click',
      'agent_dialog_answer', 'agent_game_state', 'agent_enter_game', 'capture_game_screenshot', 'game_window',
      'game_click_window', 'game_send_key',
    ],
  },
  {
    key: 'logs',
    tone: 'amber',
    tools: ['get_monitor_logs', 'list_available_logs', 'read_log_file', 'get_crash_diagnostics', 'cards_from_log', 'get_error_report', 'zb_exclusions', 'session_changes'],
  },
  {
    key: 'performance',
    tone: 'amber',
    tools: ['game_memory', 'game_resources', 'game_live', 'performance', 'get_frame_report', 'get_mod_game_time'],
  },
  {
    key: 'mods',
    tone: 'emerald',
    tools: [
      'get_studio_paths', 'read_app_doc', 'list_installed_mods', 'get_mod_health', 'sort_mod_load_order', 'scan_mod_conflicts',
      'list_mod_profiles', 'create_mod_profile', 'activate_mod_profile', 'list_load_rules', 'add_load_rule', 'remove_load_rule',
      'function_overrides', 'mod_notes_and_groups', 'studio_note', 'mod_group',
    ],
  },
  {
    key: 'checks',
    tone: 'emerald',
    tools: ['check_mod_api', 'mp_check_mods', 'scan_mod_security', 'java_patches', 'java_links'],
  },
  {
    key: 'merge',
    tone: 'violet',
    tools: [
      'validate_lua_syntax', 'merge_lua_scripts', 'list_merged_packages', 'get_master_patch_status', 'save_draft_resolution',
      'publish_file_into_package', 'remove_file_from_package',
    ],
  },
  {
    key: 'versions',
    tone: 'violet',
    tools: [
      'keep_mod_version', 'list_mod_versions', 'mod_versions_settings', 'use_mod_version', 'back_to_workshop_version',
      'make_compatible_copy', 'remove_compatible_copy', 'remove_local_mod', 'shared_fixes', 'compat_author_suggestion',
    ],
  },
  {
    key: 'builds',
    tone: 'sky',
    tools: ['game_code_archive', 'game_news', 'update_cycle', 'prerelease_readiness', 'game_builds'],
  },
  {
    key: 'saves',
    tone: 'sky',
    tools: ['save_inside', 'save_remove', 'save_rename', 'saves_bin', 'saves_lost', 'save_mod_maps', 'save_profile_mods'],
  },
  {
    key: 'workshop',
    tone: 'sky',
    tools: ['workshop_search', 'workshop_item', 'workshop_comments', 'workshop_downloads', 'community_index_lookup', 'dismiss_index_issue'],
  },
  {
    key: 'brain',
    tone: 'rose',
    tools: ['learned_on_this_pc', 'learned_index_drafts', 'brain_overview', 'brain_mod_history', 'brain_suspects', 'brain_marks', 'brain_period', 'brain_perf_drift', 'brain_mod_graph', 'brain_search', 'brain_feedback', 'brain_diary'],
  },
  {
    key: 'servers',
    tone: 'slate',
    tools: [
      'server_start', 'server_stop', 'server_status', 'server_join', 'server_schedule', 'server_restart', 'server_settings',
      'dedicated_server', 'mp_test_prepare', 'mp_test_start', 'mp_test_status', 'mp_test_restart_player', 'mp_test_stop',
    ],
  },
];

/** The passive URIs (resources/read); their lines are settings.mcp.resources.<uri without "pz://", / as _>. */
export const MCP_RESOURCES = [
  'pz://monitor/console-log',
  'pz://game/status',
  'pz://diagnostics/latest-crash',
  'pz://mods/installed-summary',
  'pz://profiles/list',
  'pz://conflicts/active',
  'pz://patches/status',
  'pz://paths/config',
];

export const resourceKey = (uri: string): string => uri.replace(/^pz:\/\//, '').replace(/[/-]/g, '_');

export const mcpToolCount = (): number => MCP_GROUPS.reduce((n, g) => n + g.tools.length, 0);

/**
 * A server description as one line for the catalogue: its first sentence (the server writes them
 * in English, often long), cut at `max` characters on a word.
 */
export const descriptionLine = (description: string, max = 160): string => {
  const text = description.replace(/\s+/g, ' ').trim();
  const end = text.search(/[.:;](\s|$)/);
  const first = end > 0 ? text.slice(0, end) : text;
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,]+$/, '')}…`;
};
