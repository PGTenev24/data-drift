import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SCRIPT = join(import.meta.dirname, '..', 'scripts', 'zones-report.mjs');
const run = (...a: string[]) => execFileSync(process.execPath, [SCRIPT, ...a], { encoding: 'utf8' });

describe('scripts/zones-report.mjs', () => {
  it('--json връща 14-те зони', () => {
    const rows = JSON.parse(run('--json')) as { shortName: string; status: string }[];
    expect(rows).toHaveLength(14);
    expect(rows.filter((r) => r.status === 'OFFICIAL').length + rows.filter((r) => r.status === 'DEMO').length).toBe(14);
  });
  it('--zone филтрира', () => {
    const rows = JSON.parse(run('--json', '--zone', 'Синя 5')) as { shortName: string }[];
    expect(rows.map((r) => r.shortName)).toEqual(['Синя 5']);
  });
});
