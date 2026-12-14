import { useEffect, useState } from 'react';
import { GlossaryTerm } from '../types';
import { loadGlossary, subscribeGlossary } from './glossaryStore';

export function useGlossary(): GlossaryTerm[] {
  const [terms, setTerms] = useState<GlossaryTerm[]>(() => loadGlossary());
  useEffect(() => subscribeGlossary(() => setTerms(loadGlossary())), []);
  return terms;
}
