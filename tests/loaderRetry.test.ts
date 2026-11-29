import { afterEach, describe, expect, it, vi } from 'vitest';
import { getJson } from '../src/data/loader';

afterEach(() => vi.unstubAllGlobals());

describe('JSON resource retry', () => {
  // A file the build does not carry is looked up twice per read: first the bundled copy, then the app's site (the store builds leave the
  // downloadable packs out of the binary). Both must miss for the read to come back empty.
  it('does not cache a 404 as a successful empty resource (the bundled copy and the site both miss, then the file appears)', async () => {
    let appeared = false;
    const urls: string[] = [];
    const fetchMock = vi.fn(async (u: RequestInfo | URL) => {
      const url = String(u);
      urls.push(url);
      return appeared && !url.startsWith('https://') ? new Response('{"ready":true}', { status: 200 }) : new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const path = 'retry-fixture-404.json';
    await expect(getJson(path)).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(urls[1]).toBe(`https://pathomnemonic.github.io/StudyBible/data/${path}`);
    appeared = true;
    await expect(getJson(path)).resolves.toEqual({ ready: true }); // the miss was not remembered
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('takes the file from the app site when the bundled copy is missing, and remembers it for the session', async () => {
    const fetchMock = vi.fn(async (u: RequestInfo | URL) => (String(u).startsWith('https://') ? new Response('{"from":"site"}', { status: 200 }) : new Response('', { status: 404 })));
    vi.stubGlobal('fetch', fetchMock);
    const path = 'retry-fixture-site.json';
    await expect(getJson(path)).resolves.toEqual({ from: 'site' });
    await expect(getJson(path)).resolves.toEqual({ from: 'site' });
    expect(fetchMock).toHaveBeenCalledTimes(2); // one bundled attempt and one site fetch, then served from memory
  });

  it('does not cache a successful HTTP response whose JSON body is null', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('null', { status: 200 }))
      .mockResolvedValueOnce(new Response('{"ready":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const path = 'retry-fixture-null.json';
    await expect(getJson(path)).resolves.toBeNull();
    await expect(getJson(path)).resolves.toEqual({ ready: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
