
import React, { useState, useEffect } from 'react';
import { Tab, TargetLanguage } from '../types';
import { Icons } from './Icons';
import { hasApiKey, translateText } from '../services/gemini';
import { useGlossary } from '../lib/useGlossary';

interface SidebarProps {
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
  isOpen: boolean;
  closeMobile: () => void;
  language: TargetLanguage;
}

const TIPS = [
  "The best way to pass a course is to attend class regularly. Slides alone are never enough.",
  "Don’t just listen — take notes in your own words. That’s how understanding sticks.",
  "Ask questions in class or after class. Confusion ignored becomes failure later.",
  "Chatting with AI is helpful, but don’t replace human interaction. People help you grow emotionally and socially.",
  "Talk to your classmates. One study group can change your entire semester.",
  "Professors are not scary — silence is. Visit office hours when something isn’t clear.",
  "If you don’t understand the language, don’t panic. Understanding improves with exposure, not perfection.",
  "Review lectures the same day you attend them. Memory fades faster than you think.",
  "Start assignments early. Translation, reading, and thinking take extra time in a new language.",
  "Never copy answers blindly. Understanding matters more than submitting something quickly.",
  "Learn the grading system. Different countries value different things (participation, exams, projects).",
  "Missing class means missing context. Context is often more important than content.",
  "Practice explaining concepts out loud. If you can say it, you probably understand it.",
  "Don’t isolate yourself with only students from your country. Diversity improves language and confidence.",
  "Mistakes are part of learning — especially in a new language. Don’t let embarrassment stop you.",
  "Use AI as a tutor, not as a shortcut. Shortcuts cost you learning.",
  "Sleep is not optional. Tired brains learn poorly.",
  "If something feels overwhelming, ask for help early. Universities have support systems — use them.",
  "Read assignment instructions carefully. Many students lose points for misunderstanding the task.",
  "Academic honesty rules are strict. When unsure, ask before submitting.",
  "Practice academic vocabulary regularly. Everyday English and academic English are different.",
  "Listening skills improve by listening — not reading only. Watch lectures, talks, and discussions.",
  "Your accent is not a problem. Being understood matters more than sounding native.",
  "Time management is a skill, not a talent. Plan your week realistically.",
  "Confidence grows from preparation, not luck. The more you prepare, the calmer you feel.",
  "Translate less, understand more. Aim for meaning, not word-for-word translation.",
  "Take care of your mental health. Studying abroad is challenging — that’s normal.",
  "Participating in class helps professors remember you positively.",
  "Learning is not a race. Progress at your own pace, but keep moving forward.",
  "You are not behind — you are adapting. That takes strength.",
  "Sit in the front of the class if you can. This will force you to concentrate in class. ",
  "Study ahead of a lecture if you can. Knowing the topic makes the jargon easier to catch."
];

const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab, isOpen, closeMobile, language }) => {
  const [currentTip, setCurrentTip] = useState("");
  const glossary = useGlossary();
  const dueCount = glossary.filter((term) => term.due <= Date.now()).length;

  useEffect(() => {
    let cancelled = false;
    const updateTip = async () => {
      const tenMinuteIntervals = Math.floor(Date.now() / (10 * 60 * 1000));
      const originalTip = TIPS[tenMinuteIntervals % TIPS.length];
      if (language === TargetLanguage.English || !hasApiKey()) {
        if (!cancelled) setCurrentTip(originalTip);
        return;
      }
      const translated = await translateText(originalTip, language);
      if (!cancelled) setCurrentTip(translated);
    };

    updateTip();
    const interval = setInterval(updateTip, 60000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [language]);

  const sections = [
    {
      label: 'Study',
      tabs: [
        { id: Tab.LearningStream, label: 'Learning Stream', icon: Icons.BookOpen },
        { id: Tab.RecordLecture, label: 'Record Lecture', icon: Icons.Mic },
        { id: Tab.ReadMode, label: 'Read Mode', icon: Icons.Glasses },
        { id: Tab.ShadowTutor, label: 'Shadow Tutor', icon: Icons.MessageCircle },
        { id: Tab.ExamPrep, label: 'Exam Prep', icon: Icons.ClipboardCheck },
        { id: Tab.Research, label: 'Research', icon: Icons.Search },
      ],
    },
    {
      label: 'Jargon',
      tabs: [
        { id: Tab.Jargon, label: 'Jargon Breakdown', icon: Icons.Languages },
        { id: Tab.Glossary, label: 'Glossary', icon: Icons.Bookmark },
        { id: Tab.Review, label: 'Review', icon: Icons.Refresh },
        { id: Tab.Profile, label: 'Profile', icon: Icons.GraduationCap },
      ],
    },
  ];

  return (
    <>
      {/* Overlay for mobile */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-20 md:hidden"
          onClick={closeMobile}
        />
      )}
      
      <div className={`fixed md:sticky top-0 left-0 h-full w-64 bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 z-30 transform transition-transform duration-200 ease-in-out flex flex-col ${isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}>
        <div className="p-6">
          <h1 className="text-2xl font-bold text-primary-600 dark:text-primary-400 tracking-tight">MayaTutor</h1>
          <p className="text-xs text-gray-500 mt-1">Jargon help for degrees abroad</p>
        </div>

        {/* Navigation - flex-1 pushes the footer to the bottom */}
        <nav className="px-4 space-y-4 flex-1 overflow-y-auto mb-4">
          {sections.map((section) => (
            <div key={section.label} className="space-y-1">
              <p className="px-4 text-[10px] font-bold uppercase tracking-wider text-gray-400">{section.label}</p>
              {section.tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      closeMobile();
                    }}
                    className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl transition-all ${
                      isActive
                        ? 'bg-primary-50 text-primary-600 dark:bg-primary-900/20 dark:text-primary-400 font-medium'
                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${isActive ? 'text-primary-600 dark:text-primary-400' : 'text-gray-500'}`} />
                    <span className="flex-1 text-left">{tab.label}</span>
                    {tab.id === Tab.Review && dueCount > 0 ? (
                      <span className="rounded-full bg-primary-600 px-2 py-0.5 text-[10px] font-semibold text-white">{dueCount}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Pro Tips Module - Pinned to bottom with border separation */}
        <div className="p-4 mt-auto border-t border-gray-100 dark:border-gray-800/50">
          <div className="text-xs text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-800/50 p-4 rounded-xl border border-gray-100 dark:border-gray-700 relative overflow-hidden">
             {/* Decorative faint background icon */}
             <div className="absolute -right-2 -bottom-2 opacity-5 pointer-events-none text-gray-500">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
             </div>

             <div className="flex items-center gap-2 mb-2 text-primary-600 dark:text-primary-400 font-bold uppercase tracking-wider text-[10px] relative z-10">
                <div className="p-1 bg-yellow-100 dark:bg-yellow-900/30 rounded-full">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                    <path d="M11 3a1 1 0 10-2 0v1a1 1 0 102 0V3zM15.657 5.757a1 1 0 00-1.414-1.414l-.707.707a1 1 0 001.414 1.414l.707-.707zM18 10a1 1 0 01-1 1h-1a1 1 0 110-2h1a1 1 0 011 1zM5.05 6.464A1 1 0 106.464 5.05l-.707-.707a1 1 0 00-1.414 1.414l.707.707zM5 10a1 1 0 01-1 1H3a1 1 0 110-2h1a1 1 0 011 1zM8 16v-1h4v1a2 2 0 11-4 0zM12 14c.015-.34.208-.646.477-.859a4 4 0 10-4.954 0c.27.213.462.519.476.859h4.002z" />
                  </svg>
                </div>
                <span>Pro Tip</span>
             </div>
             <p className="leading-relaxed opacity-90 relative z-10">
               {currentTip || "Loading daily tip..."}
             </p>
          </div>
        </div>
      </div>
    </>
  );
};

export default Sidebar;
