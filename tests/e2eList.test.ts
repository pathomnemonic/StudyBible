import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Browser checks that are deliberately not in e2e/run-all.mjs, and why. Anything else in e2e/ must be listed there, or it runs nowhere in CI. */
const NOT_IN_CI: Record<string, string> = {
  accounts: 'needs the accounts build and a running server (see its header)', 'sync-devices': 'needs the accounts build and a running server (see its header)',
  coop: 'starts its own servers', live: 'starts its own servers', online: 'starts its own servers', own: 'starts its own servers', teach: 'starts its own servers', teachopts: 'a layout survey that writes screenshots on request, not a pass/fail check',
  fit: 'asserts that Learn, Listen and Today never scroll on small phones, which is no longer true by design', todayfit: 'asserts that Today never scrolls, which varies with the day’s text',
  combos: 'runs longer than two and a half minutes', links: 'runs longer than two and a half minutes', monkey: 'random tapping, runs longer than two and a half minutes', verify: 'runs longer than two and a half minutes',
  layout: 'a helper for the layout surveys', 'run-all': 'the runner itself',
};
const names = (src: string) => { const i = src.indexOf('const CHECKS = ['); const j = src.indexOf('\n];', i); return [...src.slice(i, j).matchAll(/'([\w-]+)'/g)].map((m) => m[1]); };

describe('the browser checks run in CI', () => {
  const listed = names(readFileSync('e2e/run-all.mjs', 'utf8'));
  const files = readdirSync('e2e').filter((f) => f.endsWith('.mjs') && !f.startsWith('_')).map((f) => f.replace(/\.mjs$/, ''));
  it('lists every check file in e2e/ unless it is excluded here with a reason', () => {
    expect(files.filter((f) => !listed.includes(f) && !(f in NOT_IN_CI))).toEqual([]);
  });
  it('lists no check twice and no file that does not exist', () => {
    expect(new Set(listed).size).toBe(listed.length);
    expect(listed.filter((c) => !files.includes(c))).toEqual([]);
  });
  it('keeps no stale exclusions', () => {
    expect(Object.keys(NOT_IN_CI).filter((f) => listed.includes(f) || !files.includes(f))).toEqual([]);
  });
});
