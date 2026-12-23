import { beforeEach, describe, expect, it, vi } from 'vitest';

const sent: Array<{ cmd: string; args: Record<string, string> }> = [];
const refused = new Set<string>();
vi.mock('@tauri-apps/api/core', () => ({
  invoke: vi.fn(async (cmd: string, args: Record<string, string>) => {
    sent.push({ cmd, args });
    if (refused.has(cmd)) throw new Error(`${cmd} broke`);
    return undefined;
  }),
}));

import { TauriService } from './tauri';
import { LOG_COMMAND, createFailedCallLog } from './failedCalls';

const logged = () => sent.filter((s) => s.cmd === LOG_COMMAND).map((s) => s.args);

describe('a backend call that failed leaves a line in the Studio log, even when its caller shows "no data"', () => {
  beforeEach(() => {
    sent.length = 0;
    refused.clear();
  });

  it('names the command that a swallowed failure came from', async () => {
    refused.add('learned_summary_cmd');
    refused.add('boot_history_cmd');
    const paths = { is_valid: true } as never;
    expect(await TauriService.learnedSummary(paths)).toBeNull();
    expect(await TauriService.bootHistory(paths)).toEqual([]);
    const lines = logged();
    expect(lines.map((l) => l.level)).toEqual(['WARN', 'WARN']);
    expect(lines[0].text).toContain('learned_summary_cmd');
    expect(lines[1].text).toContain('boot_history_cmd');
  });

  it('says nothing when the call worked', async () => {
    await TauriService.learnedSummary({ is_valid: true } as never);
    expect(logged()).toEqual([]);
  });
});

describe('the failed-call log', () => {
  it('says the same failure once within the quiet time, and again after it', () => {
    let clock = 0;
    const lines: string[] = [];
    const log = createFailedCallLog((l) => lines.push(l), () => clock);
    log('a_cmd', 'x');
    log('a_cmd', 'x');
    log('a_cmd', 'y');
    log('b_cmd', 'x');
    expect(lines).toEqual(['a_cmd failed: x', 'a_cmd failed: y', 'b_cmd failed: x']);
    clock = 31000;
    log('a_cmd', 'x');
    expect(lines).toHaveLength(4);
  });

  it('never logs the failure of logging itself', () => {
    const lines: string[] = [];
    createFailedCallLog((l) => lines.push(l))(LOG_COMMAND, 'x');
    expect(lines).toEqual([]);
  });
});
