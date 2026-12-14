export interface HighlightNeedle {
  term: string;
  meaning: string;
}

export interface HighlightSpan {
  start: number;
  end: number;
  label: string;
}

function isWordChar(char: string | undefined): boolean {
  if (!char) return false;
  return /[\p{L}\p{N}]/u.test(char);
}

function hasBoundary(text: string, index: number, length: number): boolean {
  return !isWordChar(text[index - 1]) && !isWordChar(text[index + length]);
}

export function findHighlights(text: string, terms: HighlightNeedle[]): HighlightSpan[] {
  const needles: { text: string; label: string }[] = [];
  for (const entry of terms) {
    const term = entry.term.trim();
    const meaning = entry.meaning.trim();
    const label = term && meaning ? `${term}: ${meaning}` : term || meaning;
    if (term.length >= 3) needles.push({ text: term, label });
    if (meaning.length >= 4) needles.push({ text: meaning, label });
  }
  if (needles.length === 0 || text.length === 0) return [];

  needles.sort((a, b) => b.text.length - a.text.length);
  const lower = text.toLowerCase();
  const spans: HighlightSpan[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    let best: { index: number; length: number; label: string } | null = null;
    for (const needle of needles) {
      const index = lower.indexOf(needle.text.toLowerCase(), cursor);
      if (index < 0) continue;
      if (!hasBoundary(text, index, needle.text.length)) continue;
      if (!best || index < best.index || (index === best.index && needle.text.length > best.length)) {
        best = { index, length: needle.text.length, label: needle.label };
      }
    }
    if (!best) break;
    spans.push({ start: best.index, end: best.index + best.length, label: best.label });
    cursor = best.index + best.length;
  }

  return spans;
}
