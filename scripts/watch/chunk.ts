/** Splits prayer or reading text into pages a watch screen can hold: at sentence ends where possible, else at a space. Never cuts a word. */
export function pagesOf(text: string, max = 210): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= max) return [clean];
  const sentences = clean.match(/[^.!?;:]+[.!?;:]+["”’)]*\s*|[^.!?;:]+$/g) ?? [clean];
  const pages: string[] = [];
  let cur = '';
  const push = () => { if (cur.trim()) pages.push(cur.trim()); cur = ''; };
  for (const s of sentences) {
    if (s.length > max) {
      // a sentence longer than a page: break it at spaces
      push();
      let line = '';
      for (const w of s.split(' ')) { if ((line + ' ' + w).trim().length > max && line) { pages.push(line.trim()); line = w; } else line = (line + ' ' + w).trim(); }
      cur = line;
      continue;
    }
    if ((cur + s).length > max) push();
    cur += s;
  }
  push();
  return pages;
}
