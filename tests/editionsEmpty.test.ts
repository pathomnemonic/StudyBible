// An editions file that loads but lists no Bible must stop at the app's gate with a message, not reach pages that read editions[0].
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
const serve = (editions: unknown) => vi.stubGlobal('fetch', async (url: string) => {
  const body = String(url).endsWith('editions.json') ? JSON.stringify(editions) : readFileSync('public/data/versification.json', 'utf8');
  return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
});

describe('loadEditions', () => {
  it('refuses an empty list of Bibles', async () => {
    serve({ generated: 'x', editions: [], planned: [] });
    const { loadEditions } = await import('../src/data/loader');
    await expect(loadEditions()).rejects.toThrow(/Scripture data is missing/);
  });
  it('accepts the shipped list', async () => {
    serve(JSON.parse(readFileSync('public/data/editions.json', 'utf8')));
    const { loadEditions } = await import('../src/data/loader');
    expect((await loadEditions()).editions.length).toBeGreaterThan(0);
  });
});
