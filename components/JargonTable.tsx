import React from 'react';
import { JargonTerm } from '../types';
import { useLearnerProfile } from '../context/LearnerProfile';
import { SpeakButton } from './SpeakButton';

const confidenceClass: Record<JargonTerm['confidence'], string> = {
  high: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  medium: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  low: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200',
};

export function JargonTable({
  terms,
  selected,
  onToggle,
  onToggleAll,
}: {
  terms: JargonTerm[];
  selected: boolean[];
  onToggle: (index: number) => void;
  onToggleAll: (checked: boolean) => void;
}) {
  const { profile } = useLearnerProfile();
  const allChecked = terms.length > 0 && selected.every(Boolean);
  const someChecked = selected.some(Boolean);

  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
      <p className="px-3 py-2 text-xs text-gray-500 md:hidden">Swipe sideways to see the source sentence and page.</p>
      <table className="min-w-[920px] w-full text-left text-sm">
        <caption className="sr-only">Discipline-specific terms extracted from the source</caption>
        <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500 dark:bg-gray-900/60 dark:text-gray-400">
          <tr>
            <th className="w-10 px-3 py-3">
              <input
                type="checkbox"
                checked={allChecked}
                ref={(node) => {
                  if (node) node.indeterminate = someChecked && !allChecked;
                }}
                onChange={(event) => onToggleAll(event.target.checked)}
                aria-label="Select all terms"
              />
            </th>
            <th className="px-3 py-3">Term</th>
            <th className="px-3 py-3">Pronunciation</th>
            <th className="px-3 py-3">Meaning</th>
            <th className="px-3 py-3">Plain explanation</th>
            <th className="px-3 py-3">Source sentence</th>
            <th className="px-3 py-3">Page</th>
            <th className="px-3 py-3">Confidence</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
          {terms.map((term, index) => (
            <tr key={`${term.term}-${index}`} className="align-top">
              <td className="px-3 py-3">
                <input
                  type="checkbox"
                  checked={Boolean(selected[index])}
                  onChange={() => onToggle(index)}
                  aria-label={`Select ${term.term}`}
                />
              </td>
              <td className="px-3 py-3 font-semibold text-gray-900 dark:text-white">
                <span className="inline-flex items-center gap-1">
                  {term.term}
                  <SpeakButton text={term.term} language={profile.studyLanguage} label={`Pronounce ${term.term}`} />
                </span>
              </td>
              <td className="px-3 py-3 text-gray-600 dark:text-gray-300">{term.transliteration || '—'}</td>
              <td className="px-3 py-3 text-gray-800 dark:text-gray-100">{term.meaning}</td>
              <td className="px-3 py-3 text-gray-600 dark:text-gray-300">{term.explanation || '—'}</td>
              <td className="px-3 py-3 text-gray-600 dark:text-gray-300">{term.sourceSentence || '—'}</td>
              <td className="px-3 py-3 whitespace-nowrap text-gray-600 dark:text-gray-300">{term.pageRef || '—'}</td>
              <td className="px-3 py-3">
                <span className={`rounded-full px-2 py-1 text-xs font-semibold capitalize ${confidenceClass[term.confidence]}`}>
                  {term.confidence}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
