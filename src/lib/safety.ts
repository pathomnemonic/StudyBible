import { isoToday } from './day';
import { useEffect, useState } from 'react';
import { AUTO_TABLES, KEYED_TABLES, db } from '../db/db';
import { download, exportAll, importAll } from '../db/ops';
import { localDataCount } from '../sync/engine';
import { BRAND } from './brand';
import { getSettings, updateSettings } from './store';

/**
 * Keeping a person's writing from being lost, with no paid service behind it: the browser is asked not to clear the data, a safety copy is
 * kept on the device each day, a backup file can be saved or shared in one tap, and the app nudges when a backup is overdue. An account or
 * Google Drive, when available, adds a copy somewhere else.
 */
const KEEP = 5;
const DAY = 86400000;
const snapKey = (iso: string) => `snap:${iso}`;
const ls = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } };

export interface Snapshot { key: string; at: number; bytes: number; records: number }

/** One safety copy per day on this device (the last few are kept). Protects against a bad import, a bug or an accidental delete; not against the browser clearing everything. */
export async function snapshotIfDue(force = false): Promise<boolean> {
  const n = await localDataCount();
  if (!n) return false;
  const rows = await db.cache.where('key').startsWith('snap:').toArray();
  const last = rows.reduce((m, r) => Math.max(m, r.ts), 0);
  if (!force && Date.now() - last < DAY) return false;
  const json = await exportAll();
  await db.cache.put({ key: snapKey(new Date().toISOString()), value: json, ts: Date.now() });
  const all = (await db.cache.where('key').startsWith('snap:').toArray()).sort((a, b) => b.ts - a.ts);
  for (const old of all.slice(KEEP)) await db.cache.delete(old.key);
  return true;
}
export async function listSnapshots(): Promise<Snapshot[]> {
  const rows = (await db.cache.where('key').startsWith('snap:').toArray()).sort((a, b) => b.ts - a.ts);
  return rows.map((r) => ({ key: r.key, at: r.ts, bytes: String(r.value).length, records: Object.values((JSON.parse(String(r.value)).counts ?? {}) as Record<string, number>).reduce((a, b) => a + b, 0) }));
}
export async function restoreSnapshot(key: string): Promise<number> {
  const row = await db.cache.get(key);
  if (!row) throw new Error('That safety copy is gone.');
  // importAll('replace') first makes a fresh safety copy of the current data, then restores the
  // snapshot as a complete point-in-time state. Merge would silently keep newer (possibly corrupted) rows.
  return importAll(String(row.value), 'replace');
}

/** Save everything as a file: the share sheet on phones (Files, Drive, iCloud, email), a download elsewhere. */
export async function saveBackupFile(): Promise<'shared' | 'downloaded'> {
  const snapshotAt = Date.now();
  const json = await exportAll(snapshotAt);
  const name = `studybible-backup-${isoToday()}.json`;
  let how: 'shared' | 'downloaded' = 'downloaded';
  try {
    const file = new File([json], name, { type: 'application/json' });
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    if (nav.canShare?.({ files: [file] })) { await nav.share({ files: [file], title: `${BRAND.name} backup` }); how = 'shared'; }
    else download(name, json);
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    download(name, json);
  }
  updateSettings({ lastBackup: Date.now(), lastFileBackup: snapshotAt });
  return how;
}

export const firstSeen = (): number => { const v = Number(ls('sb:first')); if (v) return v; const n = Date.now(); lsSet('sb:first', String(n)); return n; };
export const snoozeBackup = (days = 7) => lsSet('sb:backupSnooze', String(Date.now() + days * DAY));

/** Whether to nudge: there is something to lose, no account or Drive copy exists, and the last backup is old (or there never was one). */
export function backupDue(o: { records: number; signedIn: boolean }): boolean {
  const s = getSettings();
  if (!o.records || o.signedIn || s.drive.connected) return false;
  if (Date.now() < Number(ls('sb:backupSnooze') ?? 0)) return false;
  const since = s.lastBackup || firstSeen();
  return Date.now() - since > (s.lastBackup ? 14 : 3) * DAY;
}

/** Count only the items the owner would recognise as things they deliberately saved. */
async function userItemCount(): Promise<number> {
  const counts = await Promise.all([
    db.notes.count(),
    db.highlights.count(),
    db.bookmarks.count(),
    db.collections.count(),
    db.userXrefs.count(),
    db.journal.count(),
    db.userPlans.count(),
    db.saved.count(),
    db.media.count(),
    db.userLinks.count(),
    db.memory.count(),
    db.userBooks.count(),
    db.userAudio.count(),
    db.cache.where('key').startsWith('daily-fav:').count(),
  ]);
  return counts.reduce((a, b) => a + b, 0);
}

export function useRecordCount(): number {
  const [n, setN] = useState(0);
  useEffect(() => { let live = true; const f = () => userItemCount().then((c) => live && setN(c)).catch(() => {}); f(); const t = window.setInterval(f, 60000); return () => { live = false; window.clearInterval(t); }; }, []);
  return n;
}

/** What is stored where, and what has changed since the last copy that lives outside this browser. Never claims more than is true. */
export interface BackupStatus {
  items: number;
  changedSince: number;
  fileAt: number;
  driveAt: number;
  driveConnected: boolean;
  driveError: string;
  accountSync: boolean;
  snapshotAt: number;
  snapshots: number;
}
export async function backupStatus(signedIn: boolean): Promise<BackupStatus> {
  const s = getSettings();
  const items = await localDataCount();
  // lastOk is upload completion time; lastSnapshotAt is the content watermark inside the uploaded file.
  const outside = Math.max(s.lastFileBackup || 0, s.drive.lastSnapshotAt || 0);
  // Count every table included in the local-data total and export. Several tables (including highlights,
  // bookmarks and keyed progress) do not index updatedAt, so an indexed where() query silently undercounts them.
  const changedCounts = items ? await Promise.all(
    [...AUTO_TABLES, ...Object.keys(KEYED_TABLES)].map(async (name) => {
      const rows = await db.table(name).toArray();
      return rows.filter((row: any) => {
        const revision = row.updatedAt ?? row.createdAt ?? row.startedAt ?? row.ts ??
          (typeof row.date === 'string' ? Date.parse(row.date) : 0);
        return typeof revision === 'number' && Number.isFinite(revision) && revision > outside;
      }).length;
    }),
  ) : [];
  const changedSince = changedCounts.reduce((a, b) => a + b, 0) +
    await db.tombs.filter((row) => row.updatedAt > outside).count();
  const snaps = await listSnapshots().catch(() => [] as Snapshot[]);
  return { items, changedSince, fileAt: s.lastFileBackup || 0, driveAt: s.drive.lastOk || 0, driveConnected: s.drive.connected, driveError: s.drive.lastError, accountSync: signedIn, snapshotAt: snaps[0]?.at ?? 0, snapshots: snaps.length };
}
