import React, { useState } from 'react';
import { JargonTerm } from '../types';
import { breakdownJargon, explainGeminiError } from '../services/gemini';
import { jargonToDraft, saveTerms } from '../lib/glossaryStore';
import { useLearnerProfile } from '../context/LearnerProfile';
import { ErrorNote } from './ErrorNote';
import { JargonTable } from './JargonTable';

export function ExtractTermsButton({ source, label = 'Extract jargon into glossary' }: { source: string; label?: string }) {
  const { profile, updateProfile } = useLearnerProfile();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [terms, setTerms] = useState<JargonTerm[]>([]);
  const [selected, setSelected] = useState<boolean[]>([]);

  const run = async () => {
    const passage = source.trim();
    if (!passage) return;
    setOpen(true);
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const found = await breakdownJargon(passage.slice(0, 12000), []);
      setTerms(found);
      setSelected(found.map(() => true));
      if (found.length === 0) setNotice('No discipline-specific terms stood out in this result.');
    } catch (cause) {
      setError(explainGeminiError(cause));
    } finally {
      setLoading(false);
    }
  };

  const save = () => {
    const course = profile.currentCourse || profile.program || 'General';
    const drafts = terms.filter((_, index) => selected[index]).map((term) => jargonToDraft(term, course));
    if (drafts.length === 0) {
      setError('Select at least one term.');
      return;
    }
    const result = saveTerms(drafts);
    updateProfile({ currentCourse: course });
    setNotice(`Saved to ${course}: ${result.added} added, ${result.updated} updated.`);
    setError('');
  };

  return (
    <div className="space-y-3">
      <button type="button" onClick={run} disabled={!source.trim() || loading} className="rounded-lg border border-primary-200 px-3 py-1.5 text-sm font-medium text-primary-700 hover:bg-primary-50 disabled:opacity-50 dark:border-primary-900 dark:text-primary-300 dark:hover:bg-primary-950/40">
        {loading ? 'Finding terms…' : label}
      </button>
      {open ? (
        <div className="space-y-3">
          {error ? <ErrorNote message={error} onDismiss={() => setError('')} /> : null}
          {notice ? <p className="text-sm text-emerald-700 dark:text-emerald-300">{notice}</p> : null}
          {terms.length > 0 ? (
            <>
              <div className="flex justify-end">
                <button type="button" onClick={save} className="rounded-lg bg-gray-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-white dark:text-gray-900">
                  Save selected
                </button>
              </div>
              <JargonTable
                terms={terms}
                selected={selected}
                onToggle={(index) => setSelected((current) => current.map((value, item) => (item === index ? !value : value)))}
                onToggleAll={(checked) => setSelected(terms.map(() => checked))}
              />
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
