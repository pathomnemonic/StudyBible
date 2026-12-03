import { registerPlugin } from '@capacitor/core';
import { db } from '../db/db';
import memorize from '../../watch/data/memorize.json';
import { fromWire, hasChanges, toWire, type Rows, type WireState } from './watchWire';

/**
 * The phone's side of the Apple Watch link. Loaded only inside the iOS app (see App.tsx), so the web build and the first paint do not carry it.
 * It builds the shared state from the app's own rows, hands it to the native plugin, and merges in what the watch sends.
 * Nothing leaves the person's own devices: WatchConnectivity is a direct link between the paired iPhone and watch.
 */
interface WatchLinkPlugin {
  isPaired(): Promise<{ paired: boolean; installed: boolean }>;
  send(o: { wire: string }): Promise<{ sent: boolean }>;
  latest(): Promise<{ wire: string | null }>;
  /** What is playing on the phone, as JSON, or null to clear it. Sent to the watch with the shared state. */
  publishNowPlaying(o: { json: string | null }): Promise<void>;
  addListener(name: 'watchState', fn: (e: { wire: string }) => void): Promise<{ remove(): Promise<void> }>;
  addListener(name: 'watchCommand', fn: (e: { cmd: string }) => void): Promise<{ remove(): Promise<void> }>;
}
export const WatchLink = registerPlugin<WatchLinkPlugin>('WatchLink');

const verseIds: ReadonlySet<string> = new Set((memorize as { id: string }[]).map((v) => v.id));
let applying = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let started = false;

async function rows(): Promise<Rows> {
  const [journal, cards, biay] = await Promise.all([db.journal.toArray(), db.memory.toArray(), db.planProgress.get('biay')]);
  return { journal, cards, biay, watchVerseIds: verseIds };
}

/** Send the phone's current state to the watch. */
export async function pushToWatch(): Promise<void> {
  try {
    const wire = JSON.stringify(toWire(await rows(), new Date().getTimezoneOffset()));
    await WatchLink.send({ wire });
  } catch { /* no watch, or an older store build without the native side: nothing to do */ }
}

/** Merge a state the watch sent into the app's rows. */
export async function takeFromWatch(text: string): Promise<boolean> {
  let w: WireState;
  try { w = JSON.parse(text) as WireState; } catch { return false; }
  const before = await rows();
  const c = fromWire(w, before, new Date().getTimezoneOffset());
  if (!hasChanges(c)) return false;
  applying = true;
  try {
    for (const a of c.journalAdd) await db.journal.add(a);
    for (const u of c.journalUpdate) {
      const row = before.journal.find((r) => (r.uid ?? `j${r.id}`) === u.uidOrId);
      if (row?.id != null) await db.journal.update(row.id, u.set);
    }
    for (const uid of c.journalRemove) await db.journal.where('uid').equals(uid).delete();
    for (const a of c.cardAdd) await db.memory.add(a);
    for (const u of c.cardUpdate) await db.memory.where('ref').equals(u.ref).modify(u.set);
    if (c.planDone.length && before.biay) await db.planProgress.put({ ...before.biay, done: [...new Set([...before.biay.done, ...c.planDone])].sort((x, y) => x - y) });
  } finally { applying = false; }
  return true;
}

const later = () => { if (applying) return; clearTimeout(timer); timer = setTimeout(() => { void pushToWatch(); }, 2500); };

/** On launch: take what the watch last sent, listen for more, and send the phone's state now and after any change to the rows the watch shares. */
export async function initWatchLink(): Promise<void> {
  if (started) return;
  started = true;
  try {
    const { paired, installed } = await WatchLink.isPaired();
    if (!paired || !installed) { started = false; return; }
    await WatchLink.addListener('watchState', (e) => { void takeFromWatch(e.wire); });
    const last = await WatchLink.latest();
    if (last.wire) await takeFromWatch(last.wire);
    for (const t of [db.journal, db.memory, db.planProgress]) {
      t.hook('creating', () => { later(); });
      t.hook('updating', () => { later(); });
      t.hook('deleting', () => { later(); });
    }
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') later(); });
    await pushToWatch();
  } catch { started = false; /* no native side */ }
}
