export function joinSpeech(left: string, right: string): string {
  const next = right.trim();
  if (!left) return next;
  if (!next) return left;
  return `${left}${/\s$/.test(left) ? '' : ' '}${next}`;
}

export interface StableChunk {
  emit: string;
  consumed: number;
}

/**
 * Takes the longest complete lecture fragment that is safe to translate now.
 * Short fragments wait for a sentence boundary. Long fragments without
 * punctuation are cut on a word boundary so the translation pane does not stall.
 */
export function splitStableChunk(
  pending: string,
  options?: { minChars?: number; maxChars?: number }
): StableChunk {
  const minChars = options?.minChars ?? 48;
  const maxChars = options?.maxChars ?? 320;
  if (!pending.trim()) return { emit: '', consumed: 0 };

  let lastEnd = 0;
  const boundary = /[.!?。！？](?:\s|$)|\n/g;
  let match: RegExpExecArray | null;
  while ((match = boundary.exec(pending)) !== null) {
    const end = match.index + match[0].length;
    if (end >= minChars) lastEnd = end;
  }

  if (lastEnd > 0) {
    return { emit: pending.slice(0, lastEnd).trim(), consumed: lastEnd };
  }

  if (pending.length >= maxChars) {
    const window = pending.slice(0, maxChars);
    const space = window.lastIndexOf(' ');
    const cut = space >= Math.min(minChars, window.length) ? space : maxChars;
    return { emit: pending.slice(0, cut).trim(), consumed: cut };
  }

  return { emit: '', consumed: 0 };
}
