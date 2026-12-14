
import React, { useState, useRef, useEffect } from 'react';
import { TargetLanguage, ChatMessage, ReadingWord, ReadingFeedback, Flashcard } from '../types';
import { prepareReadingSession, LiveSessionClient, playTextToSpeech, stopTextToSpeech, generateReadingCoaching, CoachingReport, explainGeminiError } from '../services/gemini';
import { validateFiles } from '../lib/files';
import { Icons } from './Icons';
import FlashcardCarousel from './FlashcardCarousel';
import { AnalyzingLoader } from './Loading';
import { LinearProgress } from './LinearProgress';

interface ReadModeProps {
  language: TargetLanguage;
}

// Visual Word Component
const Word: React.FC<{
  word: ReadingWord;
  status?: 'pending' | 'current' | 'correct' | 'incorrect' | 'skipped';
  isActiveSession: boolean;
}> = ({ word, status, isActiveSession }) => {
  let classes = "inline-block transition-all duration-200 rounded px-0.5 ";

  // Default state: Plain text
  if (!status || status === 'pending') {
    classes += "text-gray-900 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer ";
  }
  
  // Current word being read - Only show visual indicator if session is active
  if (status === 'current' && isActiveSession) {
    classes += "bg-blue-200 text-blue-900 font-bold scale-105 transform ";
  } 

  // Read correctly
  if (status === 'correct') {
    classes += "text-green-700 dark:text-green-400 ";
  }

  // Incorrect / Mispronounced / Skipped - HIGHLY VISIBLE RED as requested
  if (status === 'incorrect' || status === 'skipped') {
    classes += "text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/30 decoration-red-500 font-medium ";
  }

  return (
    <span 
      className={classes} 
      title={word.translation || word.definition || word.pronunciation}
      onClick={() => playTextToSpeech(word.word)}
    >
      {word.word}{' '}
    </span>
  );
};

const ReadMode: React.FC<ReadModeProps> = ({ language }) => {
  // Setup
  const [setupStep, setSetupStep] = useState<'upload' | 'reading' | 'coaching' | 'review'>('upload');
  const [inputText, setInputText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  
  // Upload Progress
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);

  // Reading Session Data
  const [cleanText, setCleanText] = useState('');
  const [words, setWords] = useState<ReadingWord[]>([]);
  const [detectedLevel, setDetectedLevel] = useState('');
  
  // Tracking State
  const [currentWordIndex, setCurrentWordIndex] = useState(0);
  const [wordStatuses, setWordStatuses] = useState<Record<number, 'correct' | 'incorrect' | 'skipped' | 'pending'>>({});
  
  // Coaching State
  const [coachingReport, setCoachingReport] = useState<CoachingReport | null>(null);
  
  // Track processed transcript length to handle incremental updates
  const lastProcessedTranscriptRef = useRef(0);

  // TTS State
  const [isReadingAloud, setIsReadingAloud] = useState(false);

  // Live Session
  const [liveStatus, setLiveStatus] = useState<'connected' | 'disconnected' | 'connecting' | 'error'>('disconnected');
  const clientRef = useRef<LiveSessionClient | null>(null);
  const wakeLockRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      clientRef.current?.disconnect();
      stopTextToSpeech();
      if (wakeLockRef.current) wakeLockRef.current.release().catch(() => {});
    };
  }, []);

  // --- Handlers ---
  const simulateUpload = (incoming: File[]) => {
    const { accepted: newFiles, errors } = validateFiles(incoming);
    if (errors.length > 0) alert(errors.join('\n'));
    if (newFiles.length === 0) return;
    setIsUploading(true);
    setUploadProgress(0);
    const interval = setInterval(() => {
      setUploadProgress(prev => {
        if(prev >= 100) {
          clearInterval(interval);
          setIsUploading(false);
          setFiles(old => [...old, ...newFiles]);
          return 0;
        }
        return prev + 15;
      });
    }, 100);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      simulateUpload(Array.from(e.target.files));
    }
    e.target.value = '';
  };
  
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      simulateUpload(Array.from(e.dataTransfer.files));
    }
  };
  
  const removeFile = (idx: number) => setFiles(prev => prev.filter((_, i) => i !== idx));

  // --- Prepare Session ---
  const handlePrepareSession = async () => {
    if (!inputText && files.length === 0) return;
    setIsProcessing(true);
    try {
      // Pass language to ensure Gemini generates definitions/translations relevant to the target language
      const result = await prepareReadingSession(inputText, files, language);
      if (result) {
        setCleanText(result.text);
        setWords(result.words);
        setDetectedLevel(result.level);
        setSetupStep('reading');
        setCurrentWordIndex(0);
        setWordStatuses({});
        lastProcessedTranscriptRef.current = 0; // Reset tracking
        setCoachingReport(null);
      } else {
        alert("Could not process text. Please try again.");
      }
    } catch (cause) {
      console.error(cause);
      alert(explainGeminiError(cause));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBackToUpload = () => {
    if (liveStatus === 'connected') {
      clientRef.current?.disconnect();
      setLiveStatus('disconnected');
    }
    stopTextToSpeech();
    setIsReadingAloud(false);
    setSetupStep('upload');
  };

  const toggleListen = () => {
    if (isReadingAloud) {
        stopTextToSpeech();
        setIsReadingAloud(false);
    } else {
        setIsReadingAloud(true);
        // Play TTS - The service uses a multilingual voice, but sending the specific text usually triggers correct pronunciation
        playTextToSpeech(cleanText, () => setIsReadingAloud(false));
    }
  };

  // --- Matching Logic (Real-Time & Robust) ---
  const matchTranscriptToWords = (transcript: string) => {
    if (!transcript.trim()) return;

    // Only process the NEW part of the transcript
    const newPart = transcript.substring(lastProcessedTranscriptRef.current);
    if (!newPart.trim()) return;
    
    // Clean string: remove punctuation, lowercase, split
    const spokenWords = newPart.toLowerCase().replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, "").split(/\s+/).filter(Boolean);
    
    if (spokenWords.length === 0) return;

    // Update cursor
    lastProcessedTranscriptRef.current = transcript.length;

    let tempIndex = currentWordIndex;
    let newStatuses = { ...wordStatuses };
    let matchFound = false;

    // Lookahead to accommodate slight delays or skipped words in speech
    const LOOKAHEAD = 10; 

    for (const spoken of spokenWords) {
      if (tempIndex >= words.length) break;

      for (let offset = 0; offset <= LOOKAHEAD; offset++) {
        const targetIdx = tempIndex + offset;
        if (targetIdx >= words.length) break;

        const targetWordRaw = words[targetIdx].word.toLowerCase().replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, "");
        
        // Exact match
        if (targetWordRaw === spoken) {
          // CRITICAL: Any word skipped between tempIndex and targetIdx is marked INCORRECT (RED)
          for (let i = tempIndex; i < targetIdx; i++) {
             newStatuses[i] = 'skipped'; // Visualized as Red
          }
          // Mark found word as CORRECT (Green)
          newStatuses[targetIdx] = 'correct';
          tempIndex = targetIdx + 1;
          matchFound = true;
          break; // Move to next spoken word
        }
      }
    }

    if (matchFound) {
       setWordStatuses(newStatuses);
       setCurrentWordIndex(tempIndex);
    }
  };

  const toggleSession = async () => {
    if (liveStatus === 'connected') {
      // STOP - Trigger Coaching
      clientRef.current?.disconnect();
      setLiveStatus('disconnected');
      
      // Identify mispronounced words
      const missed = words.filter((w, i) => wordStatuses[i] === 'skipped' || wordStatuses[i] === 'incorrect').map(w => w.word);
      
      setIsProcessing(true);
      const report = await generateReadingCoaching(cleanText, missed, language);
      setCoachingReport(report);
      setIsProcessing(false);
      setSetupStep('coaching');

    } else {
      // START
      stopTextToSpeech(); 
      setIsReadingAloud(false);
      setLiveStatus('connecting');
      
      try {
        if ('wakeLock' in navigator) wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
      } catch (e) {}

      lastProcessedTranscriptRef.current = 0;

      clientRef.current = new LiveSessionClient({
        language: language,
        mode: 'read',
        onStatusChange: setLiveStatus,
        onTranscriptUpdate: (orig, trans) => {
           if (orig) {
             matchTranscriptToWords(orig);
           }
        }
      });
      await clientRef.current.connect([], cleanText);
    }
  };

  // --- Coaching View ---
  if (setupStep === 'coaching' && coachingReport) {
    return (
      <div className="max-w-4xl mx-auto pb-10 px-4">
         <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl overflow-hidden border border-gray-100 dark:border-gray-700">
            <div className="bg-primary-600 p-6 text-white flex justify-between items-center">
               <div>
                 <h2 className="text-2xl font-bold">Session Coach</h2>
                 <p className="opacity-90">Here is your feedback</p>
               </div>
               <button onClick={() => setSetupStep('reading')} className="p-2 bg-white/20 rounded-full hover:bg-white/30 transition-colors">
                 <Icons.X className="w-6 h-6" />
               </button>
            </div>

            <div className="p-8 space-y-8">
               {/* Summary Section */}
               <div>
                  <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-3 flex items-center gap-2">
                    <Icons.BookOpen className="w-5 h-5 text-primary-500" />
                    Text Summary
                  </h3>
                  <div className="bg-gray-50 dark:bg-gray-900/50 p-4 rounded-xl text-gray-700 dark:text-gray-300 leading-relaxed border border-gray-100 dark:border-gray-700">
                    {coachingReport.summary}
                  </div>
               </div>

               {/* Word Analysis Section */}
               {coachingReport.wordAnalysis.length > 0 ? (
                 <div>
                    <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-4 flex items-center gap-2">
                      <Icons.Mic className="w-5 h-5 text-red-500" />
                      Pronunciation & Vocabulary Improvements
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                       {coachingReport.wordAnalysis.map((item, idx) => (
                         <div key={idx} className="bg-red-50 dark:bg-red-900/10 p-5 rounded-xl border border-red-100 dark:border-red-900/30">
                            <div className="flex justify-between items-start mb-2">
                               <h4 className="text-xl font-bold text-red-700 dark:text-red-400">{item.word}</h4>
                               <button onClick={() => playTextToSpeech(item.word)} className="p-1.5 bg-white dark:bg-gray-800 rounded-full shadow-sm text-gray-500 hover:text-primary-600">
                                 <Icons.Volume className="w-4 h-4" />
                               </button>
                            </div>
                            
                            <div className="space-y-2 text-sm">
                               <div className="flex items-center gap-2">
                                  <span className="text-gray-500 dark:text-gray-400 uppercase text-xs font-bold w-16">Say it:</span>
                                  <span className="font-mono bg-white dark:bg-gray-800 px-2 py-0.5 rounded border border-gray-200 dark:border-gray-700">{item.correctPronunciation}</span>
                               </div>
                               <div className="flex items-start gap-2">
                                  <span className="text-gray-500 dark:text-gray-400 uppercase text-xs font-bold w-16 mt-0.5">Meaning:</span>
                                  <span className="text-gray-700 dark:text-gray-300 flex-1">{item.translation} - {item.definition}</span>
                               </div>
                               <div className="mt-3 pt-3 border-t border-red-100 dark:border-red-900/30">
                                  <p className="text-red-800 dark:text-red-300 italic">💡 {item.tip}</p>
                               </div>
                            </div>
                         </div>
                       ))}
                    </div>
                 </div>
               ) : (
                 <div className="bg-green-50 dark:bg-green-900/20 p-6 rounded-xl border border-green-100 dark:border-green-900/30 text-center">
                    <div className="w-12 h-12 bg-green-100 dark:bg-green-900/50 text-green-600 rounded-full flex items-center justify-center mx-auto mb-3">
                       <Icons.Check className="w-6 h-6" />
                    </div>
                    <h3 className="text-lg font-bold text-green-800 dark:text-green-300">Perfect Reading!</h3>
                    <p className="text-green-700 dark:text-green-400">You pronounced every word correctly. Keep up the amazing work!</p>
                 </div>
               )}

               <div className="flex justify-end pt-4">
                  <button 
                    onClick={() => setSetupStep('reading')}
                    className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 text-white font-bold rounded-lg shadow-lg"
                  >
                    Back to Reading
                  </button>
               </div>
            </div>
         </div>
      </div>
    );
  }

  // ... (Upload Step remains same) ...
  if (setupStep === 'upload') {
     return (
       <div className="max-w-3xl mx-auto space-y-8 pb-10">
         <div className="bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 text-center">
            <h3 className="text-sm font-semibold text-primary-600 dark:text-primary-400 uppercase tracking-widest mb-6">
              Develop Reading Fluency in Your Target Language
            </h3>
            <div className="w-16 h-16 bg-primary-100 dark:bg-primary-900/30 text-primary-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <Icons.Glasses className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Read Mode</h2>
            <p className="text-gray-500 max-w-lg mx-auto">
              Upload text or files. MayaTutor tracks your reading in real-time. Mispronounced words are highlighted instantly. Coaching provided after you finish.
            </p>
         </div>
 
         {isProcessing ? (
           <div className="bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
             <AnalyzingLoader />
           </div>
         ) : (
           <div 
             className={`relative rounded-xl border-2 transition-all duration-300 group ${
               isDragging 
                 ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/10 border-dashed ring-4 ring-primary-100 dark:ring-primary-900/30' 
                 : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800'
             }`}
             onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
             onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
             onDrop={handleDrop}
           >
              {isUploading && (
                <div className="absolute inset-0 z-20 bg-white/90 dark:bg-gray-800/90 rounded-xl flex flex-col items-center justify-center p-6">
                  <LinearProgress progress={uploadProgress} label="Uploading..." />
                </div>
              )}

              <div className="p-6 space-y-4">
                <textarea
                  placeholder="Paste text to read here..."
                  className="w-full h-48 bg-transparent outline-none resize-none text-gray-900 dark:text-white placeholder-gray-400 text-lg"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                />
                {files.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100 dark:border-gray-700">
                    {files.map((f, i) => (
                      <div key={i} className="flex items-center space-x-2 bg-gray-100 dark:bg-gray-700 px-3 py-1.5 rounded-lg text-sm">
                        <Icons.FileText className="w-4 h-4 text-gray-500" />
                        <span className="truncate max-w-[200px] text-gray-700 dark:text-gray-300">{f.name}</span>
                        <button onClick={() => removeFile(i)} className="text-gray-400 hover:text-red-500"><Icons.X className="w-4 h-4"/></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              
              <div className="bg-gray-50 dark:bg-gray-900/50 p-4 rounded-b-xl border-t border-gray-100 dark:border-gray-700 flex justify-between items-center">
                 <div>
                    <input type="file" multiple id="read-upload" className="hidden" onChange={handleFileChange} />
                    <label htmlFor="read-upload" className="flex items-center space-x-2 cursor-pointer text-gray-600 dark:text-gray-400 hover:text-primary-600">
                       <Icons.Upload className="w-5 h-5" />
                       <span className="font-medium">Upload File</span>
                    </label>
                 </div>
                 <button
                   onClick={handlePrepareSession}
                   disabled={isProcessing || isUploading || (!inputText && files.length === 0)}
                   className="bg-primary-600 hover:bg-primary-700 text-white px-6 py-2 rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-2"
                 >
                    <>
                      <span>Start Reading</span>
                      <Icons.ArrowRight className="w-4 h-4" />
                    </>
                 </button>
              </div>
           </div>
         )}
       </div>
     );
  }

  // --- Waiting for Coaching Analysis ---
  if (setupStep === 'coaching' && !coachingReport) {
     return (
       <div className="max-w-4xl mx-auto py-20">
          <AnalyzingLoader />
          <p className="text-center text-gray-500 mt-4">Generating your personal coaching report...</p>
       </div>
     );
  }

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col relative bg-gray-100 dark:bg-gray-900">
      
      {/* Control Header */}
      <div className="bg-white dark:bg-gray-800 px-6 py-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center shadow-sm z-20 sticky top-0">
         <div className="flex items-center gap-4">
            <button 
              onClick={handleBackToUpload}
              className="p-2 -ml-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400 transition-colors"
              title="Back to Upload"
            >
               <Icons.ArrowLeft className="w-5 h-5" />
            </button>
            
            <div className="hidden md:block">
                <h2 className="text-lg font-bold text-gray-800 dark:text-white">
                  Reading Coach
                </h2>
                <span className="text-xs text-gray-500">
                  {words.length} words • {detectedLevel || "Auto"}
                </span>
            </div>
         </div>

         <div className="flex items-center space-x-3">
           <button 
             onClick={toggleListen}
             disabled={liveStatus === 'connected'}
             className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-medium transition-all ${
                isReadingAloud 
                 ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' 
                 : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300'
             } ${liveStatus === 'connected' ? 'opacity-50 cursor-not-allowed' : ''}`}
           >
             {isReadingAloud ? (
               <>
                 <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse"></span>
                 <span>Reading...</span>
               </>
             ) : (
               <>
                 <Icons.Volume className="w-4 h-4" />
                 <span>Listen</span>
               </>
             )}
           </button>

           <button
              onClick={toggleSession}
              disabled={isReadingAloud}
              className={`px-5 py-2.5 rounded-lg font-bold flex items-center space-x-2 transition-all shadow-md ${
                 liveStatus === 'connected'
                 ? 'bg-red-500 hover:bg-red-600 text-white shadow-red-500/20'
                 : 'bg-primary-600 hover:bg-primary-700 text-white shadow-primary-500/20'
              } ${isReadingAloud ? 'opacity-50 cursor-not-allowed' : ''}`}
           >
              {liveStatus === 'connecting' ? (
                 <span>Connecting...</span>
              ) : liveStatus === 'connected' ? (
                 <>
                   <Icons.StopCircle className="w-5 h-5" />
                   <span>Stop & Get Feedback</span>
                 </>
              ) : (
                 <>
                   <Icons.Mic className="w-5 h-5" />
                   <span>Start Reading</span>
                 </>
              )}
           </button>
         </div>
      </div>

      {/* Reading Area - Document Style - Continuous View */}
      <div className="flex-1 overflow-y-auto p-4 md:p-8 flex justify-center">
         <div className="w-full max-w-4xl bg-white dark:bg-gray-800 shadow-xl rounded-xl min-h-[600px] p-10 md:p-16 border border-gray-100 dark:border-gray-700 relative">
            
            {liveStatus !== 'connected' && currentWordIndex === 0 && !isReadingAloud && (
              <div className="absolute top-0 left-0 right-0 p-4 bg-primary-50 dark:bg-primary-900/30 text-primary-800 dark:text-primary-200 text-center text-sm font-medium rounded-t-xl z-10">
                 Press "Start Reading" to begin tracking your pronunciation, or "Listen" to hear the text.
              </div>
            )}

            <div className="text-lg md:text-xl leading-relaxed font-serif text-gray-800 dark:text-gray-200 text-justify">
              {words.map((word, index) => {
                // Determine status for visualization
                let status: 'pending' | 'current' | 'correct' | 'incorrect' | 'skipped' = 'pending';
                if (index < currentWordIndex) {
                    // Use recorded status
                    status = wordStatuses[index] || 'correct'; 
                } else if (index === currentWordIndex) {
                    status = 'current';
                }
                
                return (
                  <Word 
                    key={word.id} 
                    word={word} 
                    status={status} 
                    isActiveSession={liveStatus === 'connected'} 
                  />
                );
              })}
            </div>
         </div>
      </div>
    </div>
  );
};

export default ReadMode;
