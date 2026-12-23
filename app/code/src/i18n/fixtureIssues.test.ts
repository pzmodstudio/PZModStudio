import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import i18next from './index';
import { issueText, plainIssueText } from './backendText';

const RAW = import.meta.glob('../../scripts/ui-test/fixtures/diag*.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

interface Said {
  code: string;
  params?: Record<string, string>;
  message: string;
}

const issuesOf = (raw: string): Said[] => {
  const rec = JSON.parse(raw) as { calls: Record<string, { result: { report?: { issues: Said[] } } }[]> };
  return rec.calls.get_mod_health_cmd?.[0]?.result.report?.issues ?? [];
};

describe('the recorded findings say every value their text needs', () => {
  const files = Object.entries(RAW);

  beforeAll(async () => {
    await i18next.changeLanguage('en');
  });
  afterAll(async () => {
    await i18next.changeLanguage('en');
  });

  it('finds the diag recordings', () => {
    expect(files.length).toBeGreaterThan(1);
  });

  for (const lang of ['en', 'es']) {
    it(`leaves no raw {{value}} in any finding, in ${lang}`, async () => {
      await i18next.changeLanguage(lang);
      for (const [file, raw] of files) {
        for (const issue of issuesOf(raw)) {
          expect(plainIssueText(issue, (id) => id), `${file} ${issue.code}`).not.toContain('{{');
          expect(issueText(issue), `${file} ${issue.code}`).not.toContain('{{');
        }
      }
    });
  }
});
