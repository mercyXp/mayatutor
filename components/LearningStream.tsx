
import React, { useState } from 'react';
import { AppMode, TargetLanguage, Flashcard, QuizQuestion, FlashcardSettings, TranslationSettings, TranslationType, QuizSettings, QuizType, QuizDifficulty, ConceptMapData } from '../types';
import { processLearningContent, explainGeminiError } from '../services/gemini';
import { Icons } from './Icons';
import FlashcardCarousel from './FlashcardCarousel';
import { CardSkeleton, QuizSkeleton, TextSkeleton } from './Loading';
import { LinearProgress } from './LinearProgress';
import { ErrorNote } from './ErrorNote';
import { GlossaryMarkdown } from './HighlightedText';
import { ExtractTermsButton } from './ExtractTermsButton';
import { useGlossary } from '../lib/useGlossary';
import { validateFiles } from '../lib/files';

interface LearningStreamProps {
  language: TargetLanguage;
  setLanguage: (lang: TargetLanguage) => void;
}

const LearningStream: React.FC<LearningStreamProps> = ({ language, setLanguage }) => {
  const [inputMode, setInputMode] = useState<AppMode>(AppMode.Summary);
  const [inputText, setInputText] = useState('');
  const [articleUrl, setArticleUrl] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<string | Flashcard[] | QuizQuestion[] | ConceptMapData | null>(null);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const glossary = useGlossary();

  // Upload State
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);

  // Settings States
  const [flashcardCount, setFlashcardCount] = useState<number>(10);
  const [transType, setTransType] = useState<TranslationType>(TranslationType.Detailed);
  const [transPage, setTransPage] = useState<string>('');
  const [quizTypes, setQuizTypes] = useState<QuizType[]>([QuizType.MCQ]);
  const [quizCount, setQuizCount] = useState<number>(10);
  const [quizDifficulty, setQuizDifficulty] = useState<QuizDifficulty>(QuizDifficulty.Medium);

  const simulateUpload = (newFiles: File[]) => {
    const { accepted: validFiles, errors } = validateFiles(newFiles);
    if (errors.length > 0) setError(errors.join(' '));
    if (validFiles.length === 0) return;
    setError('');

    setIsUploading(true);
    setUploadProgress(0);
    const interval = setInterval(() => {
      setUploadProgress(prev => {
        if(prev >= 100) {
          clearInterval(interval);
          setIsUploading(false);
          setFiles(prevFiles => [...prevFiles, ...validFiles]);
          return 0;
        }
        return prev + 15;
      });
    }, 80);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      simulateUpload(Array.from(e.target.files));
    }
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      simulateUpload(Array.from(e.dataTransfer.files));
    }
  };

  const removeFile = (index: number) => {
    setFiles(files.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!inputText && files.length === 0 && !articleUrl) return;
    setIsLoading(true);
    setResult(null);
    setPartial('');
    setError('');

    const settings = {
      flashcards: { count: flashcardCount },
      translation: { type: transType, pageNumber: transPage },
      quiz: { types: quizTypes, count: quizCount, difficulty: quizDifficulty }
    };

    let finalInputText = inputText;
    if (articleUrl) {
      finalInputText += `\n\n[Article Link]: ${articleUrl}`;
    }

    try {
      const data = await processLearningContent(finalInputText, files, inputMode, language, settings, (text) => setPartial(text));
      setResult(data);
    } catch (cause) {
      console.error("Error processing content:", cause);
      setError(explainGeminiError(cause));
    } finally {
      setIsLoading(false);
    }
  };

  const toggleQuizType = (type: QuizType) => {
    setQuizTypes(prev => 
      prev.includes(type) ? prev.filter(t => t !== type) : [...prev, type]
    );
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-20">
      {/* Controls */}
      <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
        <h2 className="text-xl font-semibold mb-4 text-gray-800 dark:text-white">Learning Stream</h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <div className="space-y-4">
             <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Explanation language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as TargetLanguage)}
                  className="w-full p-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                >
                  {Object.values(TargetLanguage).map((lang) => (
                    <option key={lang} value={lang}>{lang}</option>
                  ))}
                </select>
             </div>
             
             <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Mode</label>
                <select
                  value={inputMode}
                  onChange={(e) => setInputMode(e.target.value as AppMode)}
                  className="w-full p-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                >
                  <option value={AppMode.Summary}>Summary & Structuring</option>
                  <option value={AppMode.ConceptMap}>Concept Map</option>
                  <option value={AppMode.Translation}>Translation</option>
                  <option value={AppMode.Quiz}>Quiz</option>
                  <option value={AppMode.Flashcards}>Flashcards</option>
                </select>
             </div>
          </div>

          <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
             <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3 uppercase tracking-wider">
               {inputMode === AppMode.Flashcards && 'Flashcard Settings'}
               {inputMode === AppMode.Translation && 'Translation Settings'}
               {inputMode === AppMode.Quiz && 'Quiz Settings'}
               {inputMode === AppMode.Summary && 'Summary Settings'}
               {inputMode === AppMode.ConceptMap && 'Visualization Settings'}
             </h3>

             {inputMode === AppMode.Flashcards && (
               <div>
                  <label className="block text-sm text-gray-600 dark:text-gray-400 mb-2">
                    Number of Cards: <span className="font-bold text-primary-600">{flashcardCount}</span>
                  </label>
                  <input 
                    type="range" 
                    min="5" 
                    max="40" 
                    value={flashcardCount} 
                    onChange={(e) => setFlashcardCount(parseInt(e.target.value))}
                    className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer dark:bg-gray-700"
                  />
                  <div className="flex justify-between text-xs text-gray-500 mt-1">
                    <span>5</span><span>40</span>
                  </div>
               </div>
             )}

             {inputMode === AppMode.Translation && (
               <div className="space-y-3">
                 <div className="flex items-center space-x-4">
                   <label className="flex items-center space-x-2 cursor-pointer">
                     <input 
                        type="radio" 
                        name="transType"
                        checked={transType === TranslationType.Detailed}
                        onChange={() => setTransType(TranslationType.Detailed)}
                        className="text-primary-600 focus:ring-primary-500" 
                      />
                     <span className="text-sm text-gray-700 dark:text-gray-300">Detailed</span>
                   </label>
                   <label className="flex items-center space-x-2 cursor-pointer">
                     <input 
                        type="radio" 
                        name="transType"
                        checked={transType === TranslationType.SpecificPage}
                        onChange={() => setTransType(TranslationType.SpecificPage)}
                        className="text-primary-600 focus:ring-primary-500" 
                      />
                     <span className="text-sm text-gray-700 dark:text-gray-300">Select Page/Section</span>
                   </label>
                 </div>
                 {transType === TranslationType.SpecificPage && (
                   <input
                     type="text"
                     placeholder="e.g. Page 5, or 'Chapter 2'"
                     value={transPage}
                     onChange={(e) => setTransPage(e.target.value)}
                     className="w-full p-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800"
                   />
                 )}
               </div>
             )}

             {inputMode === AppMode.Quiz && (
               <div className="space-y-3">
                 <div>
                    <label className="block text-sm text-gray-600 dark:text-gray-400 mb-1">
                       Difficulty
                    </label>
                    <select
                      value={quizDifficulty}
                      onChange={(e) => setQuizDifficulty(e.target.value as QuizDifficulty)}
                      className="w-full p-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-primary-500 outline-none"
                    >
                      {Object.values(QuizDifficulty).map((diff) => (
                        <option key={diff} value={diff}>{diff}</option>
                      ))}
                    </select>
                 </div>
                 <div>
                    <label className="block text-sm text-gray-600 dark:text-gray-400 mb-1">
                       Question Count: <span className="font-bold text-primary-600">{quizCount}</span>
                    </label>
                    <input 
                      type="range" min="5" max="50" step="5"
                      value={quizCount} onChange={(e) => setQuizCount(parseInt(e.target.value))}
                      className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer dark:bg-gray-700"
                    />
                 </div>
                 <div>
                   <label className="block text-sm text-gray-600 dark:text-gray-400 mb-2">Question Types</label>
                   <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-32 overflow-y-auto">
                     {Object.values(QuizType).map((type) => (
                       <label key={type} className="flex items-center space-x-2 text-xs cursor-pointer hover:bg-white dark:hover:bg-gray-800 p-1 rounded">
                         <input 
                           type="checkbox"
                           checked={quizTypes.includes(type)}
                           onChange={() => toggleQuizType(type)}
                           className="rounded text-primary-600 focus:ring-primary-500"
                         />
                         <span className="text-gray-700 dark:text-gray-300">{type}</span>
                       </label>
                     ))}
                   </div>
                 </div>
               </div>
             )}
             
             {inputMode === AppMode.Summary && (
                <p className="text-sm text-gray-500 italic">Generates smart chapters, timestamps, and key concepts.</p>
             )}
             
             {inputMode === AppMode.ConceptMap && (
                <p className="text-sm text-gray-500 italic">Visualizes the connections between ideas in a network graph.</p>
             )}
          </div>
        </div>

        {/* Unified Input Zone with Drag & Drop */}
        <div 
          className={`relative rounded-xl border-2 transition-all duration-300 mb-4 group ${
            isDragging 
              ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/10 border-dashed scale-[1.01] shadow-xl ring-4 ring-primary-100 dark:ring-primary-900/30' 
              : 'border-gray-200 dark:border-gray-700 bg-transparent hover:border-primary-300 dark:hover:border-primary-700'
          }`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {/* Enhanced Overlay for Drop Indication */}
          {isDragging && (
            <div className="absolute inset-0 flex items-center justify-center bg-primary-50/90 dark:bg-gray-900/90 backdrop-blur-sm rounded-xl z-10 pointer-events-none transition-all duration-300">
              <div className="text-center p-6 border-4 border-dashed border-primary-400 rounded-2xl animate-pulse">
                <Icons.Upload className="w-16 h-16 text-primary-600 mx-auto mb-4" />
                <p className="text-2xl font-bold text-primary-700 dark:text-primary-300 mb-2">Drop files here</p>
                <p className="text-sm text-primary-600 dark:text-primary-400 font-medium">
                  PDF, Images, Word (Text), Audio, Video
                </p>
              </div>
            </div>
          )}

          {/* Upload Progress Overlay */}
          {isUploading && (
             <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm rounded-xl z-20 p-6">
               <LinearProgress progress={uploadProgress} label="Uploading files..." />
             </div>
          )}

          <div className="p-4 space-y-4">
            <textarea
              placeholder="Paste text, notes, or instructions here..."
              className="w-full h-32 bg-transparent outline-none resize-none text-gray-900 dark:text-white placeholder-gray-400"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
            />
            
            <div className="flex items-center space-x-2 bg-gray-50 dark:bg-gray-900/50 p-2 rounded-lg border border-gray-100 dark:border-gray-600">
              <Icons.Link className="w-4 h-4 text-gray-400 ml-2" />
              <input
                type="url"
                placeholder="Paste article URL here..."
                className="flex-1 bg-transparent border-none outline-none text-sm text-gray-900 dark:text-white"
                value={articleUrl}
                onChange={(e) => setArticleUrl(e.target.value)}
              />
            </div>

            {/* File List */}
            {files.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {files.map((f, i) => (
                  <div key={i} className="flex items-center space-x-1 bg-gray-100 dark:bg-gray-700 px-3 py-1.5 rounded-full text-xs border border-gray-200 dark:border-gray-600">
                    <span className="truncate max-w-[150px] text-gray-700 dark:text-gray-300 font-medium">{f.name}</span>
                    <button 
                      onClick={() => removeFile(i)} 
                      className="text-gray-400 hover:text-red-500 transition-colors p-0.5"
                    >
                      <Icons.X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="border-t border-gray-100 dark:border-gray-700 p-3 bg-gray-50 dark:bg-gray-800/50 rounded-b-xl flex flex-wrap gap-2 justify-between items-center">
             <div className="relative flex flex-col sm:flex-row sm:items-center">
               <div className="flex items-center">
                 <input
                   type="file"
                   multiple
                   accept=".pdf,.jpg,.jpeg,.png,.txt,.md,.mp4,.mov,.mp3,.wav,.webm"
                   onChange={handleFileChange}
                   className="hidden"
                   id="file-upload"
                 />
                 <label
                   htmlFor="file-upload"
                   className="flex items-center space-x-2 cursor-pointer text-gray-600 dark:text-gray-400 hover:text-primary-600 dark:hover:text-primary-400 transition-colors px-2 py-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700"
                 >
                   <Icons.Upload className="w-4 h-4" />
                   <span className="text-sm font-medium">Attach Files</span>
                 </label>
               </div>
               <span className="text-xs text-gray-400 mt-1 sm:mt-0 sm:ml-3">
                 Supported: PDF, IMG, AUDIO, VIDEO, TXT
               </span>
             </div>

             <button
               onClick={handleSubmit}
               disabled={isLoading || isUploading || (!inputText && files.length === 0 && !articleUrl)}
               className={`px-6 py-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white font-medium transition-all flex items-center space-x-2 ${isLoading || isUploading ? 'opacity-70 cursor-not-allowed' : 'shadow-md hover:shadow-lg transform hover:-translate-y-0.5'}`}
             >
               {isLoading ? (
                  <span>Processing...</span>
               ) : isUploading ? (
                  <span>Uploading...</span>
               ) : (
                 <>
                    <span>Process</span>
                    <Icons.Send className="w-4 h-4" />
                 </>
               )}
             </button>
          </div>
        </div>
      </div>

      {error ? <ErrorNote message={error} onDismiss={() => setError('')} /> : null}

      {isLoading && (inputMode === AppMode.Summary || inputMode === AppMode.Translation) && partial ? (
        <div className="bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <p className="mb-4 text-sm font-medium text-primary-600">Writing…</p>
          <div className="prose dark:prose-invert max-w-none">
            <GlossaryMarkdown content={partial} terms={glossary} />
          </div>
        </div>
      ) : null}

      {/* Loading Skeleton */}
      {isLoading && !partial ? (
        <div className="bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <p className="mb-4 text-sm text-gray-500">
            {files.length > 0 ? 'Reading the upload. Large PDFs and recordings can take a minute.' : 'Generating…'}
          </p>
          {inputMode === AppMode.Flashcards ? <CardSkeleton /> : 
           inputMode === AppMode.Quiz ? <QuizSkeleton /> : 
           <TextSkeleton />}
        </div>
      ) : null}

      {/* Output Display */}
      {result && !isLoading && (
        <div className="animate-fade-in">
           {inputMode === AppMode.Flashcards && Array.isArray(result) && (
             <FlashcardCarousel cards={result as Flashcard[]} />
           )}
           {inputMode === AppMode.Quiz && Array.isArray(result) && (
             <QuizDisplay questions={result as QuizQuestion[]} />
           )}
           {inputMode === AppMode.ConceptMap && (result as ConceptMapData).nodes && (
             <ConceptMapDisplay data={result as ConceptMapData} />
           )}
           {(inputMode === AppMode.Translation || inputMode === AppMode.Summary) && typeof result === 'string' && (
             <div className="space-y-4">
               <div className="bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 prose dark:prose-invert max-w-none">
                 <GlossaryMarkdown content={result} terms={glossary} />
               </div>
               <ExtractTermsButton source={result} />
             </div>
           )}
        </div>
      )}
    </div>
  );
};

const ConceptMapDisplay = ({ data }: { data: ConceptMapData }) => {
  return (
    <div className="bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-x-auto">
      <h3 className="text-xl font-bold text-gray-800 dark:text-white mb-6 flex items-center gap-2">
        <Icons.Network className="w-6 h-6 text-primary-500" />
        Concept Map
      </h3>
      <div className="flex flex-wrap justify-center gap-8 relative p-4">
         {/* Simplified Visualizer using Flexbox layout for nodes */}
         {data.nodes.map((node) => (
           <div 
             key={node.id} 
             className={`
               relative p-4 rounded-xl border-2 shadow-sm max-w-xs text-center z-10
               ${node.type === 'main' ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-500 scale-110' : ''}
               ${node.type === 'sub' ? 'bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-500' : ''}
               ${node.type === 'detail' ? 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm' : ''}
             `}
           >
              <h4 className="font-bold text-gray-900 dark:text-white">{node.label}</h4>
              {node.description && <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">{node.description}</p>}
           </div>
         ))}
      </div>
      
      {/* Edge Descriptions List */}
      <div className="mt-8 border-t border-gray-100 dark:border-gray-700 pt-6">
        <h4 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-4">Connections</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.edges.map((edge, i) => {
             const sourceLabel = data.nodes.find(n => n.id === edge.source)?.label || edge.source;
             const targetLabel = data.nodes.find(n => n.id === edge.target)?.label || edge.target;
             return (
               <div key={i} className="flex items-center space-x-2 text-sm text-gray-600 dark:text-gray-300">
                  <span className="font-semibold">{sourceLabel}</span>
                  <span className="px-2 py-0.5 bg-gray-100 dark:bg-gray-700 rounded text-xs text-gray-500">{edge.label || 'connects to'}</span>
                  <span className="font-semibold">{targetLabel}</span>
               </div>
             )
          })}
        </div>
      </div>
    </div>
  )
}

const QuizDisplay = ({ questions }: { questions: QuizQuestion[] }) => {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [results, setResults] = useState<Record<number, boolean>>({});

  const checkAnswer = (qId: number, selected: string, correct: string) => {
    const isCorrect = selected.toLowerCase().trim() === correct.toLowerCase().trim();
    setAnswers(prev => ({...prev, [qId]: selected}));
    setResults(prev => ({...prev, [qId]: isCorrect}));
  };

  // Score Calculation
  const totalQuestions = questions.length;
  const answeredCount = Object.keys(answers).length;
  const correctCount = Object.values(results).filter(Boolean).length;
  const scorePercentage = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  
  // Dynamic Message based on score
  let scoreMessage = "Keep practicing!";
  if (scorePercentage === 100) scoreMessage = "Perfect Score! 🎉";
  else if (scorePercentage >= 80) scoreMessage = "Excellent work! 🌟";
  else if (scorePercentage >= 60) scoreMessage = "Good job! 👍";

  return (
    <div className="space-y-8">
      {/* Real-time Score Dashboard */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm border border-gray-200 dark:border-gray-700 sticky top-4 z-20">
         <div className="flex justify-between items-end mb-4">
           <div>
             <h3 className="text-gray-500 dark:text-gray-400 text-xs font-bold uppercase tracking-wider mb-1">Live Score</h3>
             <div className="flex items-baseline space-x-2">
                <span className="text-3xl font-bold text-primary-600 dark:text-primary-400">{correctCount}</span>
                <span className="text-gray-400 text-lg">/ {totalQuestions}</span>
             </div>
           </div>
           <div className="text-right">
              <span className="block text-2xl font-bold text-gray-800 dark:text-white mb-1">{scorePercentage}%</span>
              <span className="text-xs text-gray-500 font-medium bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded-full">
                {scoreMessage}
              </span>
           </div>
         </div>
         
         {/* Progress Bar */}
         <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-3 overflow-hidden">
            <div 
              className="bg-primary-500 h-full rounded-full transition-all duration-500 ease-out flex items-center justify-end pr-1"
              style={{ width: `${(answeredCount / totalQuestions) * 100}%` }}
            >
               {answeredCount > 0 && <div className="w-1.5 h-1.5 bg-white/50 rounded-full"></div>}
            </div>
         </div>
         <p className="text-xs text-gray-400 mt-2 text-center">
           {answeredCount} of {totalQuestions} answered
         </p>
      </div>

      <div className="bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 space-y-12">
        {questions.map((q) => (
          <div key={q.id} className="border-b border-gray-200 dark:border-gray-700 pb-10 last:border-0">
            <div className="flex justify-between items-start mb-4">
               <h3 className="text-xl font-semibold text-gray-900 dark:text-white leading-relaxed">{q.question}</h3>
               <span className="text-xs font-mono px-2 py-1 rounded bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 whitespace-nowrap ml-4">
                 {q.type}
               </span>
            </div>

            {/* Render based on Question Type */}
            
            {/* MCQ */}
            {q.options && q.options.length > 0 ? (
               <div className="space-y-3 mt-4">
                 {q.options.map((option) => (
                   <button
                     key={option}
                     onClick={() => !answers[q.id] && checkAnswer(q.id, option, q.correctAnswer)}
                     className={`w-full text-left p-4 rounded-lg border transition-all ${
                       answers[q.id] === option
                         ? results[q.id]
                           ? 'bg-green-50 border-green-500 text-green-900 dark:bg-green-900/30 dark:text-green-100'
                           : 'bg-red-50 border-red-500 text-red-900 dark:bg-red-900/30 dark:text-red-100'
                         : 'border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700'
                     } ${answers[q.id] ? 'cursor-default' : 'cursor-pointer'}`}
                   >
                     <div className="flex justify-between items-center">
                       <span>{option}</span>
                       {answers[q.id] === option && (
                          <span className="font-bold">
                            {results[q.id] ? <Icons.Check className="w-5 h-5" /> : <Icons.X className="w-5 h-5" />}
                          </span>
                       )}
                     </div>
                   </button>
                 ))}
               </div>
            ) : (
              // Open Ended / Fill in blank
              <div className="mt-4">
                <div className="flex space-x-2">
                   <input 
                     type="text" 
                     disabled={!!answers[q.id]}
                     placeholder="Type your answer..."
                     className="flex-1 p-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900"
                     onKeyDown={(e) => {
                       if (e.key === 'Enter') checkAnswer(q.id, (e.target as HTMLInputElement).value, q.correctAnswer);
                     }}
                   />
                   <button 
                     onClick={(e) => {
                       const input = (e.currentTarget.previousSibling as HTMLInputElement).value;
                       if(input) checkAnswer(q.id, input, q.correctAnswer);
                     }}
                     disabled={!!answers[q.id]}
                     className="px-4 bg-primary-600 text-white rounded-lg disabled:opacity-50"
                   >
                     Check
                   </button>
                </div>
              </div>
            )}

            {answers[q.id] && (
              <div className="mt-6 p-5 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-100 dark:border-blue-800 animate-fade-in">
                 <p className="text-sm font-bold text-blue-800 dark:text-blue-300 mb-1">Answer & Explanation:</p>
                 <p className="text-blue-900 dark:text-blue-100 mb-2">Correct Answer: {q.correctAnswer}</p>
                 <p className="text-blue-800 dark:text-blue-200 text-sm">{q.explanation}</p>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default LearningStream;
