import { Confidence, GlossaryTerm, JargonTerm } from '../types';
import { toCsv } from './csv';
import { initialSrs, reviewCard, ReviewGrade } from './sm2';

const STORAGE_KEY = 'mayatutor.glossary.v1';
const listeners = new Set<() => void>();

export interface TermDraft {
  term: string;
  transliteration?: string;
  meaning: string;
  explanation?: string;
  sourceSentence?: string;
  pageRef?: string;
  confidence?: Confidence;
  course: string;
  verified?: boolean;
}

function canUseStorage(): boolean {
  return typeof localStorage !== 'undefined';
}

function isConfidence(value: unknown): value is Confidence {
  return value === 'high' || value === 'medium' || value === 'low';
}

function sanitize(value: unknown): GlossaryTerm[] {
  if (!Array.isArray(value)) return [];
  const now = Date.now();
  const terms: GlossaryTerm[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Partial<GlossaryTerm>;
    if (typeof row.term !== 'string' || typeof row.meaning !== 'string') continue;
    const srs = initialSrs(now);
    terms.push({
      id: typeof row.id === 'string' ? row.id : `term-${now}-${terms.length}`,
      term: row.term,
      transliteration: typeof row.transliteration === 'string' ? row.transliteration : '',
      meaning: row.meaning,
      explanation: typeof row.explanation === 'string' ? row.explanation : '',
      sourceSentence: typeof row.sourceSentence === 'string' ? row.sourceSentence : '',
      pageRef: typeof row.pageRef === 'string' ? row.pageRef : '',
      confidence: isConfidence(row.confidence) ? row.confidence : 'medium',
      course: typeof row.course === 'string' && row.course.trim() ? row.course : 'General',
      verified: Boolean(row.verified),
      createdAt: typeof row.createdAt === 'number' ? row.createdAt : now,
      updatedAt: typeof row.updatedAt === 'number' ? row.updatedAt : now,
      ease: typeof row.ease === 'number' ? row.ease : srs.ease,
      interval: typeof row.interval === 'number' ? row.interval : srs.interval,
      repetitions: typeof row.repetitions === 'number' ? row.repetitions : srs.repetitions,
      due: typeof row.due === 'number' ? row.due : srs.due,
    });
  }
  return terms;
}

function read(): GlossaryTerm[] {
  if (!canUseStorage()) return [];
  try {
    return sanitize(JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'));
  } catch {
    return [];
  }
}

function write(terms: GlossaryTerm[]) {
  if (canUseStorage()) localStorage.setItem(STORAGE_KEY, JSON.stringify(terms));
  listeners.forEach((listener) => listener());
}

export function loadGlossary(): GlossaryTerm[] {
  return read();
}

export function subscribeGlossary(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `term-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function saveTerms(inputs: TermDraft[]): { added: number; updated: number } {
  const terms = read();
  let added = 0;
  let updated = 0;
  const now = Date.now();

  for (const input of inputs) {
    const term = input.term.trim();
    const meaning = input.meaning.trim();
    if (!term || !meaning) continue;
    const course = input.course.trim() || 'General';
    const existing = terms.find(
      (item) => item.course.toLowerCase() === course.toLowerCase() && item.term.toLowerCase() === term.toLowerCase()
    );
    if (existing) {
      existing.transliteration = input.transliteration?.trim() || existing.transliteration;
      existing.meaning = meaning;
      existing.explanation = input.explanation?.trim() || existing.explanation;
      existing.sourceSentence = input.sourceSentence?.trim() || existing.sourceSentence;
      existing.pageRef = input.pageRef?.trim() || existing.pageRef;
      if (input.confidence) existing.confidence = input.confidence;
      existing.updatedAt = now;
      updated += 1;
    } else {
      terms.unshift({
        id: newId(),
        term,
        transliteration: input.transliteration?.trim() || '',
        meaning,
        explanation: input.explanation?.trim() || '',
        sourceSentence: input.sourceSentence?.trim() || '',
        pageRef: input.pageRef?.trim() || '',
        confidence: input.confidence || 'medium',
        course,
        verified: Boolean(input.verified),
        createdAt: now,
        updatedAt: now,
        ...initialSrs(now),
      });
      added += 1;
    }
  }

  write(terms);
  return { added, updated };
}

export function updateTerm(id: string, patch: Partial<GlossaryTerm>): void {
  const terms = read();
  const index = terms.findIndex((term) => term.id === id);
  if (index < 0) return;
  terms[index] = { ...terms[index], ...patch, id, updatedAt: Date.now() };
  write(terms);
}

export function deleteTerm(id: string): void {
  write(read().filter((term) => term.id !== id));
}

export function reviewTerm(id: string, grade: ReviewGrade): GlossaryTerm | null {
  const terms = read();
  const term = terms.find((item) => item.id === id);
  if (!term) return null;
  const next = reviewCard(term, grade);
  term.ease = next.ease;
  term.interval = next.interval;
  term.repetitions = next.repetitions;
  term.due = next.due;
  term.updatedAt = Date.now();
  write(terms);
  return { ...term };
}

export function glossaryCourses(terms: GlossaryTerm[] = read()): string[] {
  return Array.from(new Set(terms.map((term) => term.course))).sort((a, b) => a.localeCompare(b));
}

export function dueTerms(terms: GlossaryTerm[] = read(), now = Date.now()): GlossaryTerm[] {
  return terms
    .filter((term) => term.due <= now)
    .sort((a, b) => a.due - b.due);
}

export function glossaryPromptLines(course?: string, limit = 60): string {
  const ranked = read().sort((a, b) => {
    const aCourse = course && a.course === course ? 0 : 1;
    const bCourse = course && b.course === course ? 0 : 1;
    if (aCourse !== bCourse) return aCourse - bCourse;
    if (a.verified !== b.verified) return a.verified ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
  return ranked
    .slice(0, limit)
    .map((term) => {
      const spoken = term.transliteration ? ` (${term.transliteration})` : '';
      return `- ${term.term}${spoken} [${term.course}] = ${term.meaning}`;
    })
    .join('\n');
}

export function glossaryToCsv(terms: GlossaryTerm[]): string {
  const header = [
    'term',
    'transliteration',
    'meaning',
    'explanation',
    'source_sentence',
    'page_ref',
    'confidence',
    'course',
    'verified',
    'ease',
    'interval_days',
    'repetitions',
    'due_iso',
  ];
  const rows = terms.map((term) => [
    term.term,
    term.transliteration,
    term.meaning,
    term.explanation,
    term.sourceSentence,
    term.pageRef,
    term.confidence,
    term.course,
    term.verified ? 'yes' : 'no',
    String(term.ease),
    String(term.interval),
    String(term.repetitions),
    new Date(term.due).toISOString(),
  ]);
  return toCsv([header, ...rows]);
}

export function jargonToDraft(term: JargonTerm, course: string): TermDraft {
  return { ...term, course };
}
