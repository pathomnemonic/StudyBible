import { describe, expect, it, vi } from 'vitest';
import { ImpactStyle } from '@capacitor/haptics';
import { confirmHaptic } from '../src/lib/haptics';

describe('confirmHaptic', () => {
  it('does nothing when the reader has haptics off', async () => {
    const impact = vi.fn(async () => {});
    await confirmHaptic(() => false, () => true, impact);
    expect(impact).not.toHaveBeenCalled();
  });

  it('does nothing off native', async () => {
    const impact = vi.fn(async () => {});
    await confirmHaptic(() => true, () => false, impact);
    expect(impact).not.toHaveBeenCalled();
  });

  it('fires one medium impact on native when enabled', async () => {
    const impact = vi.fn(async () => {});
    await confirmHaptic(() => true, () => true, impact);
    expect(impact).toHaveBeenCalledTimes(1);
    expect(impact).toHaveBeenCalledWith(ImpactStyle.Medium);
  });

  it('swallows haptic failures', async () => {
    const impact = vi.fn(async () => {
      throw new Error('no taptic engine');
    });
    await expect(confirmHaptic(() => true, () => true, impact)).resolves.toBeUndefined();
  });
});
