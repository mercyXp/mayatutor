import React, { useMemo, useState } from 'react';
import { Confidence, GlossaryTerm } from '../types';
import { useLearnerProfile } from '../context/LearnerProfile';
import { useGlossary } from '../lib/useGlossary';
import { deleteTerm, glossaryCourses, glossaryToCsv, saveTerms, updateTerm } from '../lib/glossaryStore';
import { Icons } from './Icons';
import { SpeakButton } from './SpeakButton';

const emptyDraft = {
  term: '',
  transliteration: '',
  meaning: '',
  explanation: '',
  sourceSentence: '',
  pageRef: '',
  confidence: 'medium' as Confidence,
  course: '',
  verified: false,
};

export default function Glossary({ onReview }: { onReview: () => void }) {
  const { profile } = useLearnerProfile();
  const terms = useGlossary();
  const [query, setQuery] = useState('');
  const [course, setCourse] = useState('all');
  const [editing, setEditing] = useState<GlossaryTerm | null>(null);
  const [draft, setDraft] = useState({ ...emptyDraft, course: profile.currentCourse || profile.program });
  const [showAdd, setShowAdd] = useState(false);
  const courses = glossaryCourses(terms);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return terms.filter((term) => {
      if (course !== 'all' && term.course !== course) return false;
      if (!needle) return true;
      return [term.term, term.meaning, term.explanation, term.transliteration, term.course]
        .join(' ')
        .toLowerCase()
        .includes(needle);
    });
  }, [terms, query, course]);

  const dueCount = terms.filter((term) => term.due <= Date.now()).length;

  const exportCsv = () => {
    const csv = glossaryToCsv(visible);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mayatutor-glossary.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const addTerm = (event: React.FormEvent) => {
    event.preventDefault();
    saveTerms([{ ...draft, course: draft.course || profile.currentCourse || profile.program || 'General' }]);
    setDraft({ ...emptyDraft, course: profile.currentCourse || profile.program });
    setShowAdd(false);
  };

  const saveEdit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    updateTerm(editing.id, editing);
    setEditing(null);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Course glossary</h2>
            <p className="mt-1 text-sm text-gray-500">{terms.length} terms saved in this browser. {dueCount} due for review.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setShowAdd((open) => !open)} className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium dark:border-gray-600">
              Add term
            </button>
            <button type="button" onClick={exportCsv} disabled={visible.length === 0} className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium disabled:opacity-50 dark:border-gray-600">
              <Icons.Download className="h-4 w-4" />
              Export CSV
            </button>
            <button type="button" onClick={onReview} className="rounded-lg bg-primary-600 px-3 py-2 text-sm font-medium text-white">
              Review
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-[1fr_200px]">
          <label className="block text-sm">
            <span className="sr-only">Search glossary</span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search terms, meanings, courses"
              className="w-full rounded-lg border border-gray-300 bg-white p-2 dark:border-gray-600 dark:bg-gray-700"
            />
          </label>
          <label className="block text-sm">
            <span className="sr-only">Filter by course</span>
            <select value={course} onChange={(event) => setCourse(event.target.value)} className="w-full rounded-lg border border-gray-300 bg-white p-2 dark:border-gray-600 dark:bg-gray-700">
              <option value="all">All courses</option>
              {courses.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
        </div>

        {showAdd ? (
          <form onSubmit={addTerm} className="mt-4 grid gap-3 rounded-xl bg-gray-50 p-4 dark:bg-gray-900 md:grid-cols-2">
            <input required value={draft.term} onChange={(event) => setDraft({ ...draft, term: event.target.value })} placeholder="Term in study language" className="rounded-lg border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-800" />
            <input value={draft.transliteration} onChange={(event) => setDraft({ ...draft, transliteration: event.target.value })} placeholder="Pronunciation" className="rounded-lg border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-800" />
            <input required value={draft.meaning} onChange={(event) => setDraft({ ...draft, meaning: event.target.value })} placeholder="Meaning" className="rounded-lg border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-800" />
            <input value={draft.course} onChange={(event) => setDraft({ ...draft, course: event.target.value })} placeholder="Course" className="rounded-lg border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-800" />
            <textarea value={draft.explanation} onChange={(event) => setDraft({ ...draft, explanation: event.target.value })} placeholder="Plain explanation" className="md:col-span-2 rounded-lg border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-800" />
            <div className="md:col-span-2 flex justify-end">
              <button type="submit" className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white">Save term</button>
            </div>
          </form>
        ) : null}
      </section>

      {editing ? (
        <form onSubmit={saveEdit} className="rounded-2xl border border-primary-200 bg-white p-5 dark:border-primary-900 dark:bg-gray-800">
          <h3 className="font-semibold text-gray-900 dark:text-white">Edit {editing.term}</h3>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <label className="text-sm">Term
              <input value={editing.term} onChange={(event) => setEditing({ ...editing, term: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-700" />
            </label>
            <label className="text-sm">Pronunciation
              <input value={editing.transliteration} onChange={(event) => setEditing({ ...editing, transliteration: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-700" />
            </label>
            <label className="text-sm">Meaning
              <input value={editing.meaning} onChange={(event) => setEditing({ ...editing, meaning: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-700" />
            </label>
            <label className="text-sm">Course
              <input value={editing.course} onChange={(event) => setEditing({ ...editing, course: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-700" />
            </label>
            <label className="text-sm md:col-span-2">Explanation
              <textarea value={editing.explanation} onChange={(event) => setEditing({ ...editing, explanation: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-700" />
            </label>
            <label className="text-sm md:col-span-2">Source sentence
              <textarea value={editing.sourceSentence} onChange={(event) => setEditing({ ...editing, sourceSentence: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-700" />
            </label>
            <label className="text-sm">Page
              <input value={editing.pageRef} onChange={(event) => setEditing({ ...editing, pageRef: event.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-700" />
            </label>
            <label className="text-sm">Confidence
              <select value={editing.confidence} onChange={(event) => setEditing({ ...editing, confidence: event.target.value as Confidence })} className="mt-1 w-full rounded-lg border border-gray-300 p-2 dark:border-gray-600 dark:bg-gray-700">
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm md:col-span-2">
              <input type="checkbox" checked={editing.verified} onChange={(event) => setEditing({ ...editing, verified: event.target.checked })} />
              Mark verified
            </label>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="rounded-lg px-3 py-2 text-sm">Cancel</button>
            <button type="submit" className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white">Save changes</button>
          </div>
        </form>
      ) : null}

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500 dark:border-gray-700">
          {terms.length === 0 ? 'Your glossary is empty. Extract terms from a lecture, or add one yourself.' : 'No terms match that search.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {visible.map((term) => (
            <li key={term.id} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1">
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{term.term}</h3>
                    <SpeakButton text={term.term} language={profile.studyLanguage} label={`Pronounce ${term.term}`} />
                    {term.verified ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">Verified</span> : null}
                  </div>
                  {term.transliteration ? <p className="text-sm text-gray-500">{term.transliteration}</p> : null}
                  <p className="mt-2 text-gray-800 dark:text-gray-100">{term.meaning}</p>
                  {term.explanation ? <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{term.explanation}</p> : null}
                  {term.sourceSentence ? <p className="mt-2 text-sm italic text-gray-500">“{term.sourceSentence}”</p> : null}
                  <p className="mt-2 text-xs uppercase tracking-wide text-gray-400">{term.course}{term.pageRef ? ` · ${term.pageRef}` : ''} · {term.confidence}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => updateTerm(term.id, { verified: !term.verified })} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium dark:border-gray-600">
                    {term.verified ? 'Unverify' : 'Verify'}
                  </button>
                  <button type="button" onClick={() => setEditing(term)} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium dark:border-gray-600">Edit</button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Delete “${term.term}” from ${term.course}?`)) deleteTerm(term.id);
                    }}
                    className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 dark:border-red-900"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
