import { describe, expect, it } from 'vitest';
import { fromWire, hasChanges, toWire, type CardRow, type JournalRow, type PlanRow, type Rows, type WireState } from '../src/lib/watchWire';

const T = Date.UTC(2026, 11, 3, 12, 0, 0);
const ids = new Set(['JHN.3.16', 'MRK.10.14']);
const rows = (over: Partial<Rows> = {}): Rows => ({ journal: [], cards: [], biay: undefined, watchVerseIds: ids, ...over });
const empty = (): WireState => ({ v: 1, plan: { biayDone: [], adventDone: [], updatedAt: 0 }, deck: { cards: {} }, journal: { intentions: [], notes: [] }, reminders: [] });
const j = (o: Partial<JournalRow>): JournalRow => ({ id: 1, date: '2026-12-03', kind: 'intention', body: 'for peace', refs: [], createdAt: T, updatedAt: T, ...o });
const card = (o: Partial<CardRow>): CardRow => ({ id: 1, ref: 'JHN.3.16', ease: 2.3, interval: 3, reps: 2, lapses: 0, due: T, createdAt: T - 1e6, ...o });
const plan = (o: Partial<PlanRow> = {}): PlanRow => ({ planId: 'biay', startedAt: Date.UTC(2026, 11, 1, 12), status: 'active', done: [0, 1], offsetDays: 0, ...o });

describe('toWire', () => {
  it('sends intentions, in seconds, cut to the watch limit', () => {
    const w = toWire(rows({ journal: [j({ body: 'word '.repeat(80), answered: true })] }));
    expect(w.v).toBe(1);
    expect(w.journal.intentions).toHaveLength(1);
    expect(w.journal.intentions[0].text.length).toBeLessThanOrEqual(140);
    expect(w.journal.intentions[0].done).toBe(true);
    expect(w.journal.intentions[0].createdAt).toBe(Math.floor(T / 1000));
  });
  it('keeps the private journal on the phone and sends back only notes that came from the watch', () => {
    const w = toWire(rows({ journal: [j({ id: 2, kind: 'journal', body: 'a private reflection' }), j({ id: 3, kind: 'journal', uid: 'watch:abc', body: 'dictated' }), j({ id: 4, kind: 'prayer', body: 'x' })] }));
    expect(w.journal.notes.map((n) => n.id)).toEqual(['abc']);
    expect(JSON.stringify(w)).not.toContain('private reflection');
  });
  it('sends verse cards only for the verses the watch carries', () => {
    const w = toWire(rows({ cards: [card({}), card({ id: 2, ref: 'GEN.1.1' })] }));
    expect(Object.keys(w.deck.cards)).toEqual(['JHN.3.16']);
    expect(w.deck.cards['JHN.3.16'].intervalDays).toBe(3);
  });
  it('maps Bible in a Year to a start day and 1-based days, honouring the plan offset', () => {
    expect(toWire(rows({ biay: plan() })).plan).toMatchObject({ biayStart: '2026-12-01', biayDone: [1, 2] });
    expect(toWire(rows({ biay: plan({ offsetDays: 2 }) })).plan.biayStart).toBe('2026-11-29');
    expect(toWire(rows({ biay: plan({ status: 'finished' }) })).plan.biayStart).toBeUndefined();
    expect(toWire(rows()).plan.biayDone).toEqual([]);
  });
  it('is the shape the watch decodes: every field present', () => {
    const w = toWire(rows());
    expect(Object.keys(w).sort()).toEqual(['deck', 'journal', 'plan', 'reminders', 'v']);
    expect(Object.keys(JSON.parse(JSON.stringify(w.plan))).sort()).toEqual(['adventDone', 'biayDone', 'updatedAt']); // biayStart is left out when there is no plan, as the watch's optional expects
  });
});

describe('fromWire', () => {
  it('adds a watch intention and a watch note, once', () => {
    const w = empty();
    w.journal.intentions.push({ id: 'AAA', text: 'for my family', done: false, createdAt: 1000, updatedAt: 1000, deleted: false });
    w.journal.notes.push({ id: 'BBB', text: 'a thought', createdAt: 1000, updatedAt: 1000, deleted: false });
    const c = fromWire(w, rows());
    expect(c.journalAdd.map((a) => [a.uid, a.kind])).toEqual([['watch:AAA', 'intention'], ['watch:BBB', 'journal']]);
    // after they are saved, the same state changes nothing
    const saved = c.journalAdd.map((a, i) => ({ ...a, id: i + 1 })) as JournalRow[];
    expect(hasChanges(fromWire(w, rows({ journal: saved })))).toBe(false);
  });
  it('ignores empty text and a deletion of something the phone never had', () => {
    const w = empty();
    w.journal.intentions.push({ id: 'A', text: '   ', done: false, createdAt: 1, updatedAt: 1, deleted: false }, { id: 'B', text: 'x', done: false, createdAt: 1, updatedAt: 1, deleted: true });
    expect(hasChanges(fromWire(w, rows()))).toBe(false);
  });
  it('ticks a phone intention off when the watch did so later, but not when the phone is newer', () => {
    const mine = j({ id: 7, createdAt: T, updatedAt: T });
    const w = empty();
    w.journal.intentions.push({ id: 'j7', text: 'for peace', done: true, createdAt: T / 1000, updatedAt: T / 1000 + 60, deleted: false });
    expect(fromWire(w, rows({ journal: [mine] })).journalUpdate[0].set.answered).toBe(true);
    w.journal.intentions[0].updatedAt = T / 1000 - 60;
    expect(hasChanges(fromWire(w, rows({ journal: [mine] })))).toBe(false);
  });
  it('removes what the watch deleted later', () => {
    const mine = j({ id: 8, uid: 'watch:Z' });
    const w = empty();
    w.journal.intentions.push({ id: 'Z', text: 'x', done: false, createdAt: 1, updatedAt: T / 1000 + 5, deleted: true });
    expect(fromWire(w, rows({ journal: [mine] })).journalRemove).toEqual(['watch:Z']);
  });
  it('takes a newer card from the watch, adds a new one, and ignores verses the watch should not know', () => {
    const w = empty();
    w.deck.cards['JHN.3.16'] = { id: 'JHN.3.16', due: T / 1000 + 86400, intervalDays: 7, ease: 2.4, reps: 3, updatedAt: T / 1000 + 10 };
    w.deck.cards['MRK.10.14'] = { id: 'MRK.10.14', due: T / 1000, intervalDays: 0, ease: 2.3, reps: 0, updatedAt: T / 1000 };
    w.deck.cards['GEN.1.1'] = { id: 'GEN.1.1', due: 0, intervalDays: 0, ease: 2.3, reps: 0, updatedAt: 0 };
    const c = fromWire(w, rows({ cards: [card({ lastReviewed: T })] }));
    expect(c.cardUpdate.map((u) => u.ref)).toEqual(['JHN.3.16']);
    expect(c.cardUpdate[0].set.interval).toBe(7);
    expect(c.cardAdd.map((a) => a.ref)).toEqual(['MRK.10.14']);
  });
  it('adds ticked days only when both count from the same start day', () => {
    const w = empty(); w.plan = { biayStart: '2026-12-01', biayDone: [1, 2, 3, 400, 0], adventDone: [], updatedAt: 1 };
    expect(fromWire(w, rows({ biay: plan() })).planDone).toEqual([2]);
    w.plan.biayStart = '2026-11-20';
    expect(fromWire(w, rows({ biay: plan() })).planDone).toEqual([]);
    expect(fromWire(w, rows()).planDone).toEqual([]);
  });
  it('refuses a state it does not understand', () => {
    expect(hasChanges(fromWire({ ...empty(), v: 2 as unknown as 1 }, rows()))).toBe(false);
    expect(hasChanges(fromWire(undefined as unknown as WireState, rows()))).toBe(false);
  });
});
