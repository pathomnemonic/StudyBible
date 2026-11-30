// Browser checks that test "an unverified numbering is held back" need a chapter that is still unverified. Chapters become
// verified over time (John 6 was the example until it was verified), and a check pinned to one then fails with a timeout that
// says nothing. These helpers read the shipped table, so the example moves on by itself, or the check says plainly why not.
import { readFileSync } from 'node:fs';
const table = JSON.parse(readFileSync(new URL('../../public/data/versification.json', import.meta.url), 'utf8'));
export const isUnverified = (book, chapter, scheme = 'kjv') => (table.schemes[scheme].unverifiedChapters[book] ?? []).includes(chapter);
/** The first candidate whose chapter is still unverified, as { text, book, chapter }. */
export function unverifiedPassage(candidates, scheme = 'kjv') {
  const hit = candidates.find((c) => isUnverified(c.book, c.chapter, scheme));
  if (!hit) throw new Error(`none of ${candidates.map((c) => c.text).join(', ')} is still unverified in the ${scheme} table: add a candidate that is`);
  return hit;
}
