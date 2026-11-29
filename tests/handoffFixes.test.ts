import { describe, expect, it } from 'vitest';
import { next } from '../src/liturgy/reminders';

describe('reminder times', () => {
  it('gives a wait for a real time and none for an empty or invalid one (an empty saved time must not fire at once and re-arm in a loop)', () => {
    expect(Number.isFinite(next('07:30'))).toBe(true);
    expect(next('07:30')).toBeGreaterThan(0);
    for (const bad of ['', ':', '25:00', '12:75', 'ab:cd', '7']) expect(Number.isNaN(next(bad)), bad).toBe(true);
  });
});
