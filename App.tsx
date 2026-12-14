import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import LearningStream from './components/LearningStream';
import ShadowTutor from './components/ShadowTutor';
import RecordLecture from './components/RecordLecture';
import ReadMode from './components/ReadMode';
import Research from './components/Research';
import ExamPrep from './components/ExamPrep';
import JargonBreakdown from './components/JargonBreakdown';
import Glossary from './components/Glossary';
import Review from './components/Review';
import ProfileSettings from './components/ProfileSettings';
import { Tab, TargetLanguage } from './types';
import { Icons } from './components/Icons';
import { useLearnerProfile } from './context/LearnerProfile';
import { hasApiKey } from './services/gemini';

function readTab(): Tab {
  try {
    const saved = sessionStorage.getItem('mayatutor.tab');
    if (saved && Object.values(Tab).includes(saved as Tab)) return saved as Tab;
  } catch {
    /* private mode */
  }
  return Tab.LearningStream;
}

function App() {
  const { profile, updateProfile } = useLearnerProfile();
  const [activeTab, setActiveTab] = useState<Tab>(readTab);
  const [darkMode, setDarkMode] = useState(() => document.documentElement.classList.contains('dark'));
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showProfilePrompt, setShowProfilePrompt] = useState(!profile.onboarded);
  const language = profile.explanationLanguage;
  const setLanguage = (next: TargetLanguage) => updateProfile({ explanationLanguage: next, onboarded: true });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('mayatutor.theme', darkMode ? 'dark' : 'light');
    } catch {
      /* ignore */
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      sessionStorage.setItem('mayatutor.tab', activeTab);
    } catch {
      /* ignore */
    }
  }, [activeTab]);

  const renderContent = () => {
    switch (activeTab) {
      case Tab.LearningStream:
        return <LearningStream language={language} setLanguage={setLanguage} />;
      case Tab.ShadowTutor:
        return <ShadowTutor language={language} />;
      case Tab.RecordLecture:
        return <RecordLecture language={language} />;
      case Tab.ReadMode:
        return <ReadMode language={language} />;
      case Tab.ExamPrep:
        return <ExamPrep language={language} />;
      case Tab.Research:
        return <Research language={language} />;
      case Tab.Jargon:
        return <JargonBreakdown />;
      case Tab.Glossary:
        return <Glossary onReview={() => setActiveTab(Tab.Review)} />;
      case Tab.Review:
        return <Review onOpenJargon={() => setActiveTab(Tab.Jargon)} />;
      case Tab.Profile:
        return <ProfileSettings />;
      default:
        return <LearningStream language={language} setLanguage={setLanguage} />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex text-gray-900 dark:text-gray-100 font-sans">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isOpen={isSidebarOpen}
        closeMobile={() => setIsSidebarOpen(false)}
        language={language}
      />

      <div className="flex-1 flex flex-col min-h-screen min-w-0">
        <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 p-4 flex justify-between items-center gap-3 sticky top-0 z-10">
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="md:hidden p-2 text-gray-600 dark:text-gray-300"
            aria-label="Open menu"
          >
            <Icons.Menu className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab(Tab.Profile)}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-gray-200 px-3 py-1.5 text-left text-xs font-medium text-gray-600 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700 md:flex-none"
          >
            <Icons.GraduationCap className="h-4 w-4 shrink-0 text-primary-600" />
            <span className="truncate">{profile.program || 'Set program'} · {profile.studyLanguage} → {profile.explanationLanguage}</span>
          </button>

          <button
            type="button"
            onClick={() => setDarkMode(!darkMode)}
            className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 transition-colors"
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {darkMode ? <Icons.Sun className="w-5 h-5" /> : <Icons.Moon className="w-5 h-5" />}
          </button>
        </header>

        <main className="flex-1 p-4 md:p-8 overflow-y-auto">
          {!hasApiKey() ? (
            <div role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
              Add <code className="font-mono">GEMINI_API_KEY</code> to <code className="font-mono">.env.local</code> and restart the dev server. Profile, glossary, and review work without it. Gemini features need the key.
            </div>
          ) : null}
          {showProfilePrompt && activeTab !== Tab.Profile ? (
            <div className="mb-4 flex flex-col gap-3 rounded-xl border border-primary-100 bg-primary-50 px-4 py-3 text-sm text-primary-900 dark:border-primary-900/50 dark:bg-primary-950/30 dark:text-primary-100 sm:flex-row sm:items-center sm:justify-between">
              <p>Set the language you study in and the language you want explanations in. Every mode uses this profile.</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setActiveTab(Tab.Profile)} className="rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white">Open profile</button>
                <button type="button" onClick={() => { updateProfile({ onboarded: true }); setShowProfilePrompt(false); }} className="rounded-lg px-3 py-1.5 text-xs font-semibold">Dismiss</button>
              </div>
            </div>
          ) : null}
          {renderContent()}
        </main>
      </div>
    </div>
  );
}

export default App;
