import React from 'react';
import { TargetLanguage } from '../types';
import { useLearnerProfile } from '../context/LearnerProfile';
import { describeProfile } from '../lib/profileStore';

const YEARS = ['Prep', '1', '2', '3', '4', '5', '6'];
const PROGRAMS = ['Medicine', 'Computer Science', 'Mathematics', 'Engineering', 'Pharmacy', 'Nursing', 'Biology', 'Law', 'Economics'];

export default function ProfileSettings() {
  const { profile, updateProfile } = useLearnerProfile();

  const setField = (patch: Partial<typeof profile>) => {
    updateProfile({ ...patch, onboarded: true });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-16">
      <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Learner profile</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          These settings are stored in this browser and added to every MayaTutor prompt, so translations, quizzes, and the tutor stay in your program’s language.
        </p>

        <form className="mt-6 space-y-5" onSubmit={(event) => event.preventDefault()}>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Study language
            <span className="mt-1 block text-xs font-normal text-gray-500">The language of lectures, textbooks, and exams.</span>
            <select
              value={profile.studyLanguage}
              onChange={(event) => setField({ studyLanguage: event.target.value as TargetLanguage })}
              className="mt-2 w-full rounded-lg border border-gray-300 bg-white p-2 dark:border-gray-600 dark:bg-gray-700"
            >
              {Object.values(TargetLanguage).map((language) => (
                <option key={language} value={language}>{language}</option>
              ))}
            </select>
          </label>

          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Explanation language
            <span className="mt-1 block text-xs font-normal text-gray-500">The language you want meanings, summaries, and coaching in.</span>
            <select
              value={profile.explanationLanguage}
              onChange={(event) => setField({ explanationLanguage: event.target.value as TargetLanguage })}
              className="mt-2 w-full rounded-lg border border-gray-300 bg-white p-2 dark:border-gray-600 dark:bg-gray-700"
            >
              {Object.values(TargetLanguage).map((language) => (
                <option key={language} value={language}>{language}</option>
              ))}
            </select>
          </label>

          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Program
            <input
              list="program-suggestions"
              value={profile.program}
              onChange={(event) => setField({ program: event.target.value })}
              className="mt-2 w-full rounded-lg border border-gray-300 bg-white p-2 dark:border-gray-600 dark:bg-gray-700"
            />
            <datalist id="program-suggestions">
              {PROGRAMS.map((program) => <option key={program} value={program} />)}
            </datalist>
          </label>

          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Year
            <select
              value={YEARS.includes(profile.year) ? profile.year : 'custom'}
              onChange={(event) => setField({ year: event.target.value === 'custom' ? '' : event.target.value })}
              className="mt-2 w-full rounded-lg border border-gray-300 bg-white p-2 dark:border-gray-600 dark:bg-gray-700"
            >
              {YEARS.map((year) => <option key={year} value={year}>{year}</option>)}
              <option value="custom">Other</option>
            </select>
          </label>
          {!YEARS.includes(profile.year) ? (
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
              Custom year
              <input
                value={profile.year}
                onChange={(event) => setField({ year: event.target.value })}
                className="mt-2 w-full rounded-lg border border-gray-300 bg-white p-2 dark:border-gray-600 dark:bg-gray-700"
              />
            </label>
          ) : null}

          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Current course
            <span className="mt-1 block text-xs font-normal text-gray-500">New glossary terms are filed here unless you choose another course.</span>
            <input
              value={profile.currentCourse}
              onChange={(event) => setField({ currentCourse: event.target.value })}
              placeholder="Anatomy"
              className="mt-2 w-full rounded-lg border border-gray-300 bg-white p-2 dark:border-gray-600 dark:bg-gray-700"
            />
          </label>
        </form>
      </section>

      <section className="rounded-2xl border border-dashed border-gray-200 bg-gray-50 p-5 dark:border-gray-700 dark:bg-gray-900">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Sent with prompts</h3>
        <pre className="mt-3 whitespace-pre-wrap font-sans text-sm text-gray-700 dark:text-gray-200">{describeProfile(profile)}</pre>
      </section>
    </div>
  );
}
