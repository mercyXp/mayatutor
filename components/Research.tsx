
import React, { useState } from 'react';
import { TargetLanguage, ResearchResult } from '../types';
import { explainGeminiError, researchTopic } from '../services/gemini';
import { Icons } from './Icons';
import { TextSkeleton } from './Loading';
import { ErrorNote } from './ErrorNote';
import { GlossaryMarkdown } from './HighlightedText';
import { useGlossary } from '../lib/useGlossary';

interface ResearchProps {
  language: TargetLanguage;
}

const Research: React.FC<ResearchProps> = ({ language }) => {
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<ResearchResult | null>(null);
  const [error, setError] = useState('');
  const glossary = useGlossary();

  const handleSearch = async () => {
    if (!query.trim()) return;
    setIsLoading(true);
    setResult(null);
    setError('');
    try {
      const data = await researchTopic(query, language);
      setResult(data);
    } catch (cause) {
      console.error(cause);
      setError(explainGeminiError(cause));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
       <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h2 className="text-xl font-semibold mb-4 text-gray-800 dark:text-white">Academic Research</h2>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
             <div className="relative flex-1">
               <Icons.Search className="absolute left-3 top-3 w-5 h-5 text-gray-400" />
               <input
                 type="text"
                 value={query}
                 onChange={(e) => setQuery(e.target.value)}
                 onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                 placeholder="Enter a topic to research..."
                 className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
               />
             </div>
             <button
               onClick={handleSearch}
               disabled={isLoading || !query}
               className="px-6 py-2.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-medium transition-all"
             >
               {isLoading ? 'Searching...' : 'Search'}
             </button>
          </div>
       </div>

       {error ? <ErrorNote message={error} onDismiss={() => setError('')} /> : null}

       {isLoading && (
         <div className="bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
            <h3 className="text-lg font-bold mb-4 text-gray-900 dark:text-white">Analyzing Sources...</h3>
            <TextSkeleton />
         </div>
       )}

       {result && !isLoading && (
         <div className="bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 animate-fade-in">
            <h3 className="text-lg font-bold mb-4 text-gray-900 dark:text-white">Research Findings</h3>
            <div className="prose dark:prose-invert max-w-none mb-8">
               <GlossaryMarkdown content={result.text} terms={glossary} />
            </div>
            
            {result.sources.length > 0 && (
              <div className="border-t border-gray-200 dark:border-gray-700 pt-6">
                <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">Sources</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {result.sources.map((source, idx) => (
                    <a
                      key={idx}
                      href={source.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block p-3 rounded-lg border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-sm text-primary-600 dark:text-primary-400 truncate"
                    >
                      {source.title || source.uri}
                    </a>
                  ))}
                </div>
              </div>
            )}
         </div>
       )}
    </div>
  );
};

export default Research;
