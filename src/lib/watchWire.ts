/**
 * The state the phone and the watch apps share, as one value (the watch apps' WireState, version 1: dates in seconds).
 * This file only maps between that value and the app's own rows; it touches no database and no plugin, so it is tested on its own.
 * Rules:
 *  - The phone is the source of truth. Anything the watch sends is merged in; nothing the phone keeps private is sent out.
 *  - Intentions round-trip. Notes round-trip only if they came from the watch (the phone's journal stays on the phone).
 *  - Verse cards go to the watch only for the verses the watch carries; the watch's cards come back as updates.
 *  - Bible in a Year: ticked days are added to the phone's plan only if both sides count from the same start day.
 *  - The examination of conscience and the rosary place never leave the watch, and reminder times stay on each device.
 */
export interface WireIntention { id: string; text: string; done: boolean; createdAt: number; updatedAt: number; deleted: boolean }
export interface WireNote { id: string; text: string; createdAt: number; updatedAt: number; deleted: boolean }
export interface WireCard { id: string; due: number; intervalDays: number; ease: number; reps: number; updatedAt: number }
export interface WireState {
  v: 1;
  plan: { biayStart?: string; biayDone: number[]; adventDone: number[]; updatedAt: number };
  deck: { cards: Record<string, WireCard> };
  journal: { intentions: WireIntention[]; notes: WireNote[] };
  reminders: unknown[];
}

export interface JournalRow { id?: number; uid?: string; date: string; kind: 'journal' | 'intention' | 'prayer'; title?: string; body: string; refs: string[]; answered?: boolean; createdAt: number; updatedAt: number }
export interface CardRow { id?: number; ref: string; ease: number; interval: number; reps: number; lapses: number; due: number; lastReviewed?: number; createdAt: number; updatedAt?: number }
export interface PlanRow { planId: string; startedAt: number; status: 'active' | 'paused' | 'finished'; done: number[]; offsetDays: number; updatedAt?: number }

export const WATCH_UID = 'watch:';
export const INTENTION_LIMIT = 140;
export const NOTE_LIMIT = 400;
const sec = (ms: number) => Math.floor(ms / 1000);
const ms = (s: number) => Math.round(s * 1000);
const dayKey = (t: number, tz = 0) => new Date(t - tz * 60000).toISOString().slice(0, 10);
const cut = (s: string, n: number) => { const t = s.replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; const c = t.slice(0, n); const i = c.lastIndexOf(' '); return i > 0 ? c.slice(0, i) : c; };
const dayNumber = (key: string) => Math.floor(Date.parse(key + 'T00:00:00Z') / 86400000);

export interface Rows { journal: JournalRow[]; cards: CardRow[]; biay?: PlanRow; watchVerseIds: ReadonlySet<string> }

/** The phone's side of the state, ready to send. `tzOffsetMinutes` is Date#getTimezoneOffset (minutes behind UTC), so the plan start is the reader's own calendar day. */
export function toWire(rows: Rows, tzOffsetMinutes = 0): WireState {
  const intentions: WireIntention[] = rows.journal.filter((r) => r.kind === 'intention' && cut(r.body, INTENTION_LIMIT)).map((r) => ({
    id: r.uid ?? `j${r.id}`, text: cut(r.body, INTENTION_LIMIT), done: !!r.answered, createdAt: sec(r.createdAt), updatedAt: sec(r.updatedAt), deleted: false,
  }));
  const notes: WireNote[] = rows.journal.filter((r) => r.kind === 'journal' && r.uid?.startsWith(WATCH_UID)).map((r) => ({
    id: r.uid!.slice(WATCH_UID.length), text: cut(r.body, NOTE_LIMIT), createdAt: sec(r.createdAt), updatedAt: sec(r.updatedAt), deleted: false,
  }));
  const cards: Record<string, WireCard> = {};
  for (const c of rows.cards) if (rows.watchVerseIds.has(c.ref)) cards[c.ref] = { id: c.ref, due: sec(c.due), intervalDays: c.interval, ease: c.ease, reps: c.reps, updatedAt: sec(c.lastReviewed ?? c.updatedAt ?? c.createdAt) };
  const p = rows.biay && rows.biay.status !== 'finished' ? rows.biay : undefined;
  return {
    v: 1,
    plan: { biayStart: p ? dayKey(p.startedAt - p.offsetDays * 86400000, tzOffsetMinutes) : undefined, biayDone: p ? p.done.map((i) => i + 1).sort((a, b) => a - b) : [], adventDone: [], updatedAt: p ? sec(p.updatedAt ?? p.startedAt) : 0 },
    deck: { cards },
    journal: { intentions, notes },
    reminders: [],
  };
}

export interface Changes {
  journalAdd: Omit<JournalRow, 'id'>[];
  journalUpdate: { uidOrId: string; set: Partial<JournalRow> }[];
  journalRemove: string[];
  cardAdd: Omit<CardRow, 'id'>[];
  cardUpdate: { ref: string; set: Partial<CardRow> }[];
  planDone: number[]; // 0-based day indices to add to the phone's Bible in a Year
}

/** What the phone should change to take in a state the watch sent. Pure: returns the changes, applies none. */
export function fromWire(w: WireState, rows: Rows, tzOffsetMinutes = 0): Changes {
  const out: Changes = { journalAdd: [], journalUpdate: [], journalRemove: [], cardAdd: [], cardUpdate: [], planDone: [] };
  if (!w || w.v !== 1) return out;
  const byKey = new Map(rows.journal.map((r) => [r.uid ?? `j${r.id}`, r]));
  const apply = (kind: 'intention' | 'journal', id: string, text: string, done: boolean, createdAt: number, updatedAt: number, deleted: boolean, uid: string) => {
    const mine = byKey.get(uid);
    if (!mine) {
      if (deleted) return;
      const t = cut(text, kind === 'intention' ? INTENTION_LIMIT : NOTE_LIMIT); if (!t) return;
      out.journalAdd.push({ uid, date: dayKey(ms(createdAt), tzOffsetMinutes), kind, title: kind === 'journal' ? 'From the watch' : undefined, body: t, refs: [], answered: kind === 'intention' ? done : undefined, createdAt: ms(createdAt), updatedAt: ms(updatedAt) });
      return;
    }
    if (ms(updatedAt) <= mine.updatedAt) return;   // the phone's copy is as new or newer
    if (deleted) { out.journalRemove.push(uid); return; }
    if (kind === 'intention') out.journalUpdate.push({ uidOrId: uid, set: { answered: done, updatedAt: ms(updatedAt) } });
  };
  for (const i of w.journal?.intentions ?? []) apply('intention', i.id, i.text, i.done, i.createdAt, i.updatedAt, i.deleted, byKey.has(i.id) ? i.id : i.id.startsWith('j') ? i.id : WATCH_UID + i.id);
  for (const n of w.journal?.notes ?? []) apply('journal', n.id, n.text, false, n.createdAt, n.updatedAt, n.deleted, WATCH_UID + n.id);

  const have = new Map(rows.cards.map((c) => [c.ref, c]));
  for (const c of Object.values(w.deck?.cards ?? {})) {
    if (!rows.watchVerseIds.has(c.id)) continue;
    const mine = have.get(c.id);
    if (!mine) { out.cardAdd.push({ ref: c.id, ease: c.ease, interval: c.intervalDays, reps: c.reps, lapses: 0, due: ms(c.due), lastReviewed: c.reps > 0 ? ms(c.updatedAt) : undefined, createdAt: ms(c.updatedAt) }); continue; }
    if (ms(c.updatedAt) > (mine.lastReviewed ?? mine.updatedAt ?? mine.createdAt)) out.cardUpdate.push({ ref: c.id, set: { ease: c.ease, interval: c.intervalDays, reps: c.reps, due: ms(c.due), lastReviewed: ms(c.updatedAt) } });
  }

  // ticked days, only when the watch counts from the same start day as the phone
  const p = rows.biay;
  if (p && p.status !== 'finished' && w.plan?.biayStart && dayKey(p.startedAt - p.offsetDays * 86400000, tzOffsetMinutes) === w.plan.biayStart) {
    const have0 = new Set(p.done);
    for (const d of w.plan.biayDone ?? []) if (d >= 1 && d <= 365 && !have0.has(d - 1)) out.planDone.push(d - 1);
  }
  void dayNumber;
  return out;
}

export const hasChanges = (c: Changes) => c.journalAdd.length + c.journalUpdate.length + c.journalRemove.length + c.cardAdd.length + c.cardUpdate.length + c.planDone.length > 0;
