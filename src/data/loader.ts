import type { BookData, Edition, PlannedEdition, XrefFile } from '../lib/types';
import { loadVersification, type VersificationData } from '../lib/versification';
import { memoizePromise } from '../lib/promiseCache';

const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
const cache = new Map<string, Promise<any>>();

/** The app's own site, which serves every content file at the same paths (the web app is the same build). */
const SITE = 'https://pathomnemonic.github.io/StudyBible/';

/**
 * Fetch one data file by its path under data/. The bundled copy is tried first. When this build does not
 * carry the file (the store builds leave the downloadable packs out of the binary to stay small), a copy
 * kept by an earlier download is used, and failing that the file is taken from the app's site. Callers
 * that verify what they fetch (the pack and edition downloads) store the file themselves once it checks
 * out; getJson passes keepRemote so what it fetched is kept and repeat reads work offline.
 */
async function fetchData(path: string, signal?: AbortSignal, keepRemote = false): Promise<Response> {
  const local = `${base}data/${path}`;
  let r: Response | null = null;
  try { r = await fetch(local, { signal }); } catch (e) { if (signal?.aborted) throw e; }
  if (r?.ok) return r;
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const hit = await (await caches.open('studybible-data-v1')).match(new URL(local, location.href).href);
      if (hit) return hit;
    } catch { /* no cache API */ }
  }
  const remote = await fetch(`${SITE}data/${path}`, { signal });
  if (remote.ok && keepRemote) {
    try { await keep(local, await remote.clone().arrayBuffer()); } catch { /* keeping is best effort */ }
  }
  return remote;
}

/** Fetch a JSON content pack once per session. Missing packs resolve to `null` rather than throwing. */
export function getJson<T>(path: string, optional = false): Promise<T | null> {
  let p = cache.get(path);
  if (!p) {
    let request: Promise<T | null>;
    request = fetchData(path, undefined, true)
      .then((r) => {
        if (!r.ok) {
          if (optional || r.status === 404) {
            // Missing/optional data is not a successful cache entry: a later retry must fetch again.
            if (cache.get(path) === request) cache.delete(path);
            return null;
          }
          throw new Error(`${path}: HTTP ${r.status}`);
        }
        return r.json().then((value) => {
          if (value == null && cache.get(path) === request) cache.delete(path);
          return value;
        });
      })
      .catch((e) => {
        if (cache.get(path) === request) cache.delete(path);
        if (optional) return null;
        throw e;
      });
    p = request;
    cache.set(path, p);
  }
  return p;
}

export interface EditionRecord extends Edition {
  chapters: Record<string, number>;
  verseCounts: Record<string, number[]>;
}

interface EditionsFile {
  generated: string;
  editions: EditionRecord[];
  planned: PlannedEdition[];
}

const loadEditionsCached = memoizePromise(async (): Promise<EditionsFile> => {
  const [e, v] = await Promise.all([getJson<EditionsFile>('editions.json'), getJson<VersificationData>('versification.json')]);
  if (!e || !v) throw new Error('Scripture data is missing. Run `npm run data:all`.');
  // A file that loads but lists no Bible would pass the app's gate and leave every page holding editions[0] with nothing in it.
  if (!Array.isArray(e.editions) || !e.editions.length) throw new Error('Scripture data is missing. Run `npm run data:all`.');
  loadVersification(v);
  return e;
});

export function loadEditions(): Promise<EditionsFile> {
  return loadEditionsCached();
}

export const getBookText = (edition: string, book: string) => getJson<BookData>(`bible/${edition}/${book}.json`) as Promise<BookData>;
export const getXrefs = (book: string) => getJson<XrefFile>(`xrefs/${book}.json`, true);

/**
 * Prefetch every book of an edition into the browser cache for offline reading. Each book is checked against the size and
 * checksum in the manifest, and the call throws, naming the books, if any failed or did not match.
 */
/** Keep a verified download in the offline cache ourselves, so saving does not depend on the service worker having taken control of the page yet. */
async function keep(url: string, buf: ArrayBuffer, type = 'application/json') {
  if (!('caches' in window)) return;
  const c = await caches.open('studybible-data-v1');
  await c.put(new URL(url, location.href).href, new Response(buf, { headers: { 'content-type': type, 'content-length': String(buf.byteLength) } }));
}

export async function downloadEdition(edition: string, books: string[], onProgress: (done: number, total: number) => void, signal?: AbortSignal) {
  const man = await getManifest().catch(() => null);
  const want = man?.editions?.[edition];
  let done = 0;
  const queue = [...books];
  const bad: string[] = [];
  const worker = async () => {
    while (queue.length && !signal?.aborted) {
      const b = queue.shift()!;
      try {
        const r = await fetchData(`bible/${edition}/${b}.json`, signal);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const buf = await r.arrayBuffer();
        if (want && (buf.byteLength !== want.sizes[b] || (crypto?.subtle && hex(await crypto.subtle.digest('SHA-256', buf)).slice(0, 16) !== want.sums[b]))) bad.push(b);
        else await keep(`${base}data/bible/${edition}/${b}.json`, buf);
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
        bad.push(b);
      }
      onProgress(++done, books.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  if (signal?.aborted) throw new Error('Download stopped. Start it again to carry on.');
  if (bad.length) throw new Error(`${bad.length} book${bad.length === 1 ? '' : 's'} could not be downloaded or did not match (${bad.slice(0, 5).join(', ')}${bad.length > 5 ? '…' : ''}). Check your connection and try again.`);
}

/** Which books of a translation are saved on this device right now (opened before, or downloaded), read from the cache itself rather than assumed. */
export async function cachedBooksOf(edition: string): Promise<string[]> {
  if (typeof window === 'undefined' || !('caches' in window)) return [];
  try {
    const c = await caches.open('studybible-data-v1');
    const out: string[] = [];
    for (const k of await c.keys()) { const m = new RegExp(`/bible/${edition}/([A-Z0-9]+)\\.json$`).exec(new URL(k.url).pathname); if (m) out.push(m[1]); }
    return out;
  } catch { return []; }
}

export async function isEditionCached(edition: string, books: string[]): Promise<boolean> {
  if (!('caches' in window)) return false;
  try {
    const c = await caches.open('studybible-data-v1');
    const keys = await c.keys();
    const have = new Set(keys.map((k) => new URL(k.url).pathname));
    return books.every((b) => [...have].some((p) => p.endsWith(`/bible/${edition}/${b}.json`)));
  } catch {
    return false;
  }
}

export interface StudyPack {
  id: string;
  label: string;
  bytes: number;
  files: string[];
  /** Per-file size in bytes and a short SHA-256 (hex), parallel to `files`. */
  sizes?: number[];
  sums?: string[];
}
export const getManifest = () => getJson<{ generated: string; packs: StudyPack[]; editions?: Record<string, { sizes: Record<string, number>; sums: Record<string, string> }> }>('manifest.json', true);
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export interface PackResult { failed: string[]; corrupt: string[]; cancelled: boolean; storageFull: boolean }

/**
 * Fetch every file of a study pack so the service worker caches it for offline use. Files already in the offline cache are skipped,
 * so a stopped or failed download resumes where it left off. Each file is checked against the manifest's size and checksum.
 * The pack is marked complete only when nothing failed.
 */
export async function downloadPack(
  pack: StudyPack,
  onProgress: (done: number, total: number, doneBytes: number, totalBytes: number) => void,
  signal?: AbortSignal,
): Promise<PackResult> {
  const have = new Set<string>();
  try {
    if ('caches' in window) for (const k of await (await caches.open('studybible-data-v1')).keys()) have.add(new URL(k.url).pathname);
  } catch { /* no cache API */ }
  const idx = pack.files.map((_, i) => i);
  const sizes = pack.sizes ?? [];
  const total = pack.bytes || sizes.reduce((n, x) => n + x, 0);
  const res: PackResult = { failed: [], corrupt: [], cancelled: false, storageFull: false };
  let done = 0;
  let bytes = 0;
  const step = (i: number) => { done++; bytes += sizes[i] ?? 0; onProgress(done, pack.files.length, bytes, total); };
  const worker = async () => {
    while (idx.length && !res.cancelled && !res.storageFull) {
      if (signal?.aborted) { res.cancelled = true; return; }
      const i = idx.shift()!;
      const f = pack.files[i];
      if ([...have].some((p) => p.endsWith(`/data/${f}`) || p.endsWith(`/${f}`))) { step(i); continue; }
      try {
        const r = await fetchData(f, signal);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const buf = await r.arrayBuffer();
        if (pack.sizes && buf.byteLength !== pack.sizes[i]) res.corrupt.push(f);
        else if (pack.sums && crypto?.subtle && hex(await crypto.subtle.digest('SHA-256', buf)).slice(0, 16) !== pack.sums[i]) res.corrupt.push(f);
        else await keep(`${base}data/${f}`, buf);
      } catch (e: any) {
        if (e?.name === 'AbortError') { res.cancelled = true; return; }
        if (e?.name === 'QuotaExceededError') { res.storageFull = true; return; }
        res.failed.push(f);
      }
      step(i);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  try {
    if (!res.failed.length && !res.corrupt.length && !res.cancelled && !res.storageFull && pack.files.length) localStorage.setItem(`pack.${pack.id}`, new Date().toISOString());
    else localStorage.removeItem(`pack.${pack.id}`);
  } catch {
    /* storage unavailable */
  }
  return res;
}

/** Whether a pack's files are still in the offline cache (the browser may evict them), so a stale "downloaded" mark can be repaired. */
/** How many of a pack's files are on this device, so a half-finished download is shown as such rather than as saved or missing. */
export async function packCachedCount(pack: StudyPack): Promise<{ have: number; total: number }> {
  if (typeof window === 'undefined' || !('caches' in window)) return { have: 0, total: pack.files.length };
  try {
    const c = await caches.open('studybible-data-v1');
    const have = new Set((await c.keys()).map((k) => new URL(k.url).pathname));
    const paths = [...have];
    return { have: pack.files.filter((f) => paths.some((p) => p.endsWith(`/${f}`))).length, total: pack.files.length };
  } catch { return { have: 0, total: pack.files.length }; }
}

export async function packStillCached(pack: StudyPack): Promise<boolean> {
  if (!('caches' in window)) return false;
  try {
    const c = await caches.open('studybible-data-v1');
    const have = new Set((await c.keys()).map((k) => new URL(k.url).pathname));
    return pack.files.every((f) => [...have].some((p) => p.endsWith(`/${f}`)));
  } catch {
    return false;
  }
}

/** Is this saved file readable? A JSON file must parse and not be empty; any other file must not be empty. */
export function judgeSavedFile(path: string, text: string): boolean {
  if (!text.trim()) return false;
  if (!/\.json$/i.test(path)) return true;
  try { JSON.parse(text); return true; } catch { return false; }
}

/** Reads every saved file of a pack back from the device and reports the ones that are missing or unreadable. It changes nothing. */
export async function verifyPack(pack: StudyPack): Promise<{ checked: number; bad: string[] }> {
  const bad: string[] = [];
  if (typeof window === 'undefined' || !('caches' in window)) return { checked: 0, bad: pack.files };
  const c = await caches.open('studybible-data-v1');
  const keys = await c.keys();
  let checked = 0;
  for (const f of pack.files) {
    const req = keys.find((k) => new URL(k.url).pathname.endsWith(`/${f}`));
    if (!req) { bad.push(f); continue; }
    checked++;
    try {
      const r = await c.match(req);
      if (!r || !judgeSavedFile(f, await r.text())) bad.push(f);
    } catch { bad.push(f); }
  }
  return { checked, bad };
}
