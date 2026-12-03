import { describe, expect, it, vi } from 'vitest';
import { nowPlaying, runCommand, stepRate, type PlayerLike } from '../src/lib/watchRemote';

const player = (o: Partial<PlayerLike> = {}): PlayerLike => ({ current: { title: 'The Joyful Mysteries (Creedal)', album: 'The Holy Rosary' }, playing: true, position: 61.7, duration: 837, rate: 1, fwd: 30, back: 15, toggle: vi.fn(), skip: vi.fn(), setRate: vi.fn(), ...o });

describe('nowPlaying', () => {
  it('is null when nothing is loaded', () => { expect(nowPlaying(player({ current: null }), 0)).toBeNull(); });
  it('stamps the place in whole seconds and keeps the text short', () => {
    const n = nowPlaying(player({ current: { title: 'x'.repeat(300), artist: 'Creedal' } }), 1_700_000_000_500)!;
    expect(n).toMatchObject({ v: 1, playing: true, position: 62, duration: 837, rate: 1, at: 1_700_000_000, fwd: 30, back: 15, album: 'Creedal' });
    expect(n.title.length).toBe(80);
  });
  it('turns unknown numbers into safe ones', () => {
    const n = nowPlaying(player({ position: NaN, duration: Infinity, rate: 0, fwd: 0, back: 0 }), 0)!;
    expect(n).toMatchObject({ position: 0, duration: 0, rate: 1, fwd: 30, back: 15 });
  });
});

describe('stepRate', () => {
  it('moves along the list and stops at the ends', () => {
    expect(stepRate(1, 1)).toBe(1.25); expect(stepRate(1, -1)).toBe(0.75);
    expect(stepRate(2, 1)).toBe(2); expect(stepRate(0.75, -1)).toBe(0.75);
    expect(stepRate(1.1, 1)).toBe(1.5);   // an odd speed from a per-show setting lands on the next listed one
  });
});

describe('runCommand', () => {
  it('toggles, skips by the show\'s own amounts, and changes speed', () => {
    const p = player({ fwd: 45, back: 10 });
    expect(runCommand('toggle', p)).toBe(true); expect(p.toggle).toHaveBeenCalled();
    runCommand('back', p); expect(p.skip).toHaveBeenLastCalledWith(-10);
    runCommand('forward', p); expect(p.skip).toHaveBeenLastCalledWith(45);
    runCommand('faster', p); expect(p.setRate).toHaveBeenLastCalledWith(1.25);
    runCommand('slower', p); expect(p.setRate).toHaveBeenLastCalledWith(0.75);
  });
  it('ignores anything else, and everything when nothing is playing', () => {
    const p = player();
    for (const bad of ['seek:9999', '', 5, null, undefined, {}, 'TOGGLE']) expect(runCommand(bad, p)).toBe(false);
    expect(p.toggle).not.toHaveBeenCalled(); expect(p.skip).not.toHaveBeenCalled();
    expect(runCommand('toggle', player({ current: null }))).toBe(false);
  });
});
