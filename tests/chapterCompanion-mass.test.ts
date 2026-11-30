// "This chapter at Mass" in the reader: the Lectionary's citations are in the Hebrew numbering; the reader's chapters are in the
// Vulgate anchor numbering. Before this check they were compared as they stood, so the psalms were one off.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
vi.mock('../src/db/db', () => ({ db: {} }));
vi.mock('../src/data/loader', () => ({ getJson: async () => null }));
vi.mock('../src/liturgy/litcal', () => ({ litDay: async () => [] }));
vi.mock('../src/lib/i18n', () => ({ tNow: (k: string) => k }));
import { loadVersification } from '../src/lib/versification';
import { massCites } from '../src/liturgy/readings';

beforeAll(() => loadVersification(JSON.parse(readFileSync('public/data/versification.json', 'utf8'))));

describe('massCites', () => {
  it('a responsorial Psalm 23 belongs on the Vulgate’s Psalm 22, not on Psalm 23', () => {
    expect(massCites('responsorial_psalm', 'Psalm 23:1-3a, 3b-4, 5, 6', 'PSA', [22])).toBe(true);
    expect(massCites('responsorial_psalm', 'Psalm 23:1-3a, 3b-4, 5, 6', 'PSA', [23])).toBe(false);
  });
  it('Isaiah 9:1-6 (Christmas) touches Vulgate Isaiah 9; Malachi 3:19-20 touches Vulgate Malachi 4', () => {
    expect(massCites('first_reading', 'Isaiah 9:1-6', 'ISA', [9])).toBe(true);
    expect(massCites('first_reading', 'Malachi 3:19-20a', 'MAL', [4])).toBe(true);
    expect(massCites('first_reading', 'Malachi 3:19-20a', 'MAL', [3])).toBe(false);
  });
  it('citation forms the parser used to refuse are found', () => {
    expect(massCites('gospel_acclamation', 'Cf. Mark 9:7', 'MRK', [9])).toBe(true);
    expect(massCites('responsorial_psalm', 'Psalm 1:1-2, 3, 4 and 6', 'PSA', [1])).toBe(true);
  });
});
