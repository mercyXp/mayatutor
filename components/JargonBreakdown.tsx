import React, { useState } from 'react';
import { JargonTerm } from '../types';
import { useLearnerProfile } from '../context/LearnerProfile';
import { breakdownJargon, explainGeminiError } from '../services/gemini';
import { jargonToDraft, saveTerms } from '../lib/glossaryStore';
import { validateFiles } from '../lib/files';
import { Icons } from './Icons';
import { ErrorNote } from './ErrorNote';
import { JargonTable } from './JargonTable';
import { TextSkeleton } from './Loading';

export default function JargonBreakdown() {
  const { profile, updateProfile } = useLearnerProfile();
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [course, setCourse] = useState(profile.currentCourse || profile.program);
  const [terms, setTerms] = useState<JargonTerm[]>([]);
  const [selected, setSelected] = useState<boolean[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const onFiles = (list: FileList | File[]) => {
    const { accepted, errors } = validateFiles(Array.from(list));
    setError(errors.join(' '));
    if (accepted.length > 0) setFiles((current) => [...current, ...accepted]);
  };

  const analyze = async () => {
    setLoading(true);
    setError('');
    setNotice('');
    setTerms([]);
    const courseName = course.trim() || profile.program || 'General';
    updateProfile({ currentCourse: courseName });
    try {
      const found = await breakdownJargon(text, files);
      setTerms(found);
      setSelected(found.map(() => true));
      if (found.length === 0) setNotice('No discipline-specific terms stood out in that source.');
    } catch (cause) {
      setError(explainGeminiError(cause));
    } finally {
      setLoading(false);
    }
  };

  const saveSelected = () => {
    const courseName = course.trim() || profile.program || 'General';
    const drafts = terms.filter((_, index) => selected[index]).map((term) => jargonToDraft(term, courseName));
    if (drafts.length === 0) {
      setError('Select at least one term to save.');
      return;
    }
    const result = saveTerms(drafts);
    updateProfile({ currentCourse: courseName });
    setNotice(`Saved to ${courseName}: ${result.added} added, ${result.updated} updated.`);
    setError('');
  };

  const selectedCount = selected.filter(Boolean).length;

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Jargon Breakdown</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Upload a lecture PDF, a slide, or a photo of a textbook page. MayaTutor lists the field terms in {profile.studyLanguage}, how they are said, and what they mean in {profile.explanationLanguage}.
        </p>

        <div className="mt-5 grid gap-4 md:grid-cols-[1fr_220px]">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Course
            <input
              value={course}
              onChange={(event) => setCourse(event.target.value)}
              placeholder="Anatomy, Calculus, Operating Systems"
              className="mt-1 w-full rounded-lg border border-gray-300 bg-white p-2 dark:border-gray-600 dark:bg-gray-700"
            />
          </label>
          <div className="rounded-xl bg-gray-50 p-3 text-xs text-gray-500 dark:bg-gray-900 dark:text-gray-400">
            <p className="font-semibold uppercase tracking-wide text-gray-400">Using profile</p>
            <p className="mt-1">{profile.program} · Year {profile.year}</p>
            <p>{profile.studyLanguage} → {profile.explanationLanguage}</p>
          </div>
        </div>

        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Or paste a paragraph from the lecture…"
          className="mt-4 h-32 w-full rounded-xl border border-gray-200 bg-transparent p-3 text-gray-900 outline-none focus:border-primary-400 dark:border-gray-700 dark:text-white"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <input
              id="jargon-upload"
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.md"
              className="hidden"
              onChange={(event) => {
                if (event.target.files) onFiles(event.target.files);
                event.target.value = '';
              }}
            />
            <label htmlFor="jargon-upload" className="inline-flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-sm font-medium text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-700">
              <Icons.Upload className="h-4 w-4" />
              Attach PDF or photo
            </label>
            <p className="mt-1 text-xs text-gray-400">PDF, image, or text. 18 MB per file.</p>
          </div>
          <button
            type="button"
            onClick={analyze}
            disabled={loading || (!text.trim() && files.length === 0)}
            className="rounded-lg bg-primary-600 px-5 py-2 font-medium text-white disabled:opacity-50"
          >
            {loading ? 'Reading jargon…' : 'Extract terms'}
          </button>
        </div>

        {files.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {files.map((file, index) => (
              <li key={`${file.name}-${index}`} className="flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-xs dark:bg-gray-700">
                <span className="max-w-[180px] truncate">{file.name}</span>
                <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles(files.filter((_, item) => item !== index))}>
                  <Icons.X className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {error ? <ErrorNote message={error} onDismiss={() => setError('')} /> : null}
      {notice ? <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">{notice}</p> : null}

      {loading ? (
        <div className="rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
          <p className="mb-4 text-sm text-gray-500">Long PDFs can take a minute. The table appears when the structured list is ready.</p>
          <TextSkeleton />
        </div>
      ) : null}

      {terms.length > 0 && !loading ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{terms.length} terms</h3>
            <button type="button" onClick={saveSelected} className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-gray-900">
              Save {selectedCount} to glossary
            </button>
          </div>
          <JargonTable
            terms={terms}
            selected={selected}
            onToggle={(index) => setSelected((current) => current.map((value, item) => (item === index ? !value : value)))}
            onToggleAll={(checked) => setSelected(terms.map(() => checked))}
          />
        </section>
      ) : null}
    </div>
  );
}
