/**
 * The store builds leave the downloadable packs out of the app (tools/native_slim.py), and the loader then takes a missing file
 * from the app's site. That is right for something the reader asked for, and wrong for extras fetched on the reader's behalf every
 * time a page opens: on an iPad each such extra was a live download, several megabytes for some books. These helpers let a page
 * use an extra only when it is already on the device: bundled, or kept by an earlier download.
 */
const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
export const isNativeApp = (): boolean => { try { return !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(); } catch { return false; } };
const known = new Map<string, Promise<boolean>>();
/** Is data/<path> on this device? On the web everything is served with the app, so the answer is yes without asking. */
export function onDevice(path: string): Promise<boolean> {
  if (!isNativeApp()) return Promise.resolve(true);
  let p = known.get(path);
  if (!p) {
    p = (async () => {
      const local = `${base}data/${path}`;
      try { const r = await fetch(local); if (r.ok) { void r.body?.cancel(); return true; } } catch { /* not bundled */ }
      try { return !!(await (await caches.open('studybible-data-v1')).match(new URL(local, location.href).href)); } catch { return false; }
    })();
    // a "no" is only remembered briefly: the reader may download the pack in the meantime
    void p.then((yes) => { if (!yes) setTimeout(() => known.delete(path), 60_000); });
    known.set(path, p);
  }
  return p;
}
