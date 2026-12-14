import React, { useEffect, useMemo, useState } from 'react';
import { GlossaryTerm } from '../types';
import { useLearnerProfile } from '../context/LearnerProfile';
import { useGlossary } from '../lib/useGlossary';
import { reviewTerm } from '../lib/glossaryStore';
import { formatInterval, reviewCard, ReviewGrade } from '../lib/sm2';
import { SpeakButton } from './SpeakButton';

function queueFrom(terms: GlossaryTerm[], mode: 'due' | 'all'): string[] {
  const source = mode === 'due' ? terms.filter((term) => term.due <= Date.now()) : terms;
  return [...source].sort((a, b) => a.due - b.due).map((term) => term.id);
}

export default function Review({ onOpenJargon }: { onOpenJargon: () => void }) {
  const { profile } = useLearnerProfile();
  const terms = useGlossary();
  const [mode, setMode] = useState<'due' | 'all'>('due');
  const [queue, setQueue] = useState<string[]>(() => queueFrom(terms, 'due'));
  const [revealed, setRevealed] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const termIds = terms.map((term) => term.id).join('|');

  useEffect(() => {
    setQueue(queueFrom(terms, mode));
    setRevealed(false);
  }, [mode, termIds]);

  const current = terms.find((term) => term.id === queue[0]) || null;
  const previews = useMemo(() => {
    if (!current) return null;
    return {
      again: formatInterval(0, 'again'),
      hard: formatInterval(reviewCard(current, 'hard').interval, 'hard'),
      good: formatInterval(reviewCard(current, 'good').interval, 'good'),
      easy: formatInterval(reviewCard(current, 'easy').interval, 'easy'),
    };
  }, [current]);

  const grade = (value: ReviewGrade) => {
    if (!current) return;
    reviewTerm(current.id, value);
    setReviewed((count) => count + 1);
    setRevealed(false);
    setQueue((ids) => {
      const rest = ids.slice(1);
      if (value === 'again') return [...rest, current.id];
      return rest;
    });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!current) return;
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        setRevealed(true);
      }
      if (!revealed) return;
      if (event.key === '1') grade('again');
      if (event.key === '2') grade('hard');
      if (event.key === '3') grade('good');
      if (event.key === '4') grade('easy');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (terms.length === 0) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-gray-200 p-8 text-center dark:border-gray-700">
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Nothing to review yet</h2>
        <p className="mt-2 text-sm text-gray-500">Save terms from a lecture first. Review uses spaced repetition so jargon comes back just as you are about to forget it.</p>
        <button type="button" onClick={onOpenJargon} className="mt-4 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white">Open Jargon Breakdown</button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-4 pb-16">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Review</h2>
          <p className="text-sm text-gray-500">{reviewed} graded this session · {queue.length} left</p>
        </div>
        <div className="flex rounded-lg bg-gray-100 p-1 text-sm dark:bg-gray-800">
          <button type="button" onClick={() => setMode('due')} className={`rounded-md px-3 py-1 ${mode === 'due' ? 'bg-white shadow dark:bg-gray-700' : ''}`}>Due</button>
          <button type="button" onClick={() => setMode('all')} className={`rounded-md px-3 py-1 ${mode === 'all' ? 'bg-white shadow dark:bg-gray-700' : ''}`}>All terms</button>
        </div>
      </div>

      {!current ? (
        <div className="rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{mode === 'due' ? 'You are caught up' : 'Session complete'}</h3>
          <p className="mt-2 text-sm text-gray-500">{mode === 'due' ? 'No glossary terms are due. You can still practice the whole glossary.' : 'Every card in this pass has been graded.'}</p>
          {mode === 'due' ? (
            <button type="button" onClick={() => setMode('all')} className="mt-4 rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white">Practice all terms</button>
          ) : null}
        </div>
      ) : (
        <article className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <p className="text-xs uppercase tracking-wide text-gray-400">{current.course}</p>
          <div className="mt-3 flex items-center gap-2">
            <h3 className="text-3xl font-semibold text-gray-900 dark:text-white">{current.term}</h3>
            <SpeakButton text={current.term} language={profile.studyLanguage} label={`Pronounce ${current.term}`} />
          </div>
          {current.transliteration ? <p className="mt-1 text-gray-500">{current.transliteration}</p> : null}
          <p className="mt-4 text-xs text-gray-400">Pronunciation uses a browser voice for {profile.studyLanguage}, then Gemini speech if that voice is missing.</p>

          {revealed ? (
            <div className="mt-6 space-y-3 border-t border-gray-100 pt-4 dark:border-gray-700">
              <p className="text-xl text-gray-900 dark:text-white">{current.meaning}</p>
              {current.explanation ? <p className="text-sm text-gray-600 dark:text-gray-300">{current.explanation}</p> : null}
              {current.sourceSentence ? <p className="text-sm italic text-gray-500">“{current.sourceSentence}”</p> : null}
              {current.pageRef ? <p className="text-xs text-gray-400">{current.pageRef}</p> : null}
              <div className="grid grid-cols-2 gap-2 pt-2 sm:grid-cols-4">
                <GradeButton label="Again" hint={previews?.again || ''} onClick={() => grade('again')} tone="rose" />
                <GradeButton label="Hard" hint={previews?.hard || ''} onClick={() => grade('hard')} tone="amber" />
                <GradeButton label="Good" hint={previews?.good || ''} onClick={() => grade('good')} tone="sky" />
                <GradeButton label="Easy" hint={previews?.easy || ''} onClick={() => grade('easy')} tone="emerald" />
              </div>
              <p className="text-center text-xs text-gray-400">Keys 1–4 grade the card. Space reveals the answer.</p>
            </div>
          ) : (
            <button type="button" onClick={() => setRevealed(true)} className="mt-8 w-full rounded-xl bg-primary-600 py-3 font-medium text-white">
              Show answer
            </button>
          )}
        </article>
      )}
    </div>
  );
}

function GradeButton({ label, hint, onClick, tone }: { label: string; hint: string; onClick: () => void; tone: 'rose' | 'amber' | 'sky' | 'emerald' }) {
  const tones = {
    rose: 'border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-200',
    amber: 'border-amber-200 text-amber-800 hover:bg-amber-50 dark:border-amber-900 dark:text-amber-200',
    sky: 'border-sky-200 text-sky-800 hover:bg-sky-50 dark:border-sky-900 dark:text-sky-200',
    emerald: 'border-emerald-200 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-200',
  };
  return (
    <button type="button" onClick={onClick} className={`rounded-xl border px-2 py-2 text-sm font-semibold ${tones[tone]}`}>
      <span className="block">{label}</span>
      <span className="block text-xs font-normal opacity-80">{hint}</span>
    </button>
  );
}
