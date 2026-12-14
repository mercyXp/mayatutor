
import React, { useState, useRef, useEffect } from 'react';
import { TargetLanguage, ExamFeedback, SavedSession, ChatMessage } from '../types';
import { LiveSessionClient, generateExamFeedback } from '../services/gemini';
import { Icons } from './Icons';
import { LinearProgress } from './LinearProgress';
import { AnalyzingLoader } from './Loading';

interface ExamPrepProps {
  language: TargetLanguage;
}

const ExamPrep: React.FC<ExamPrepProps> = ({ language: globalLanguage }) => {
  const [questionFile, setQuestionFile] = useState<File | null>(null);
  const [answerKeyFile, setAnswerKeyFile] = useState<File | null>(null);
  
  // Upload State
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [activeUpload, setActiveUpload] = useState<'question' | 'answer' | null>(null);
  
  // Exam Config
  const [examLanguage, setExamLanguage] = useState<TargetLanguage>(globalLanguage);

  // Session State
  const [liveStatus, setLiveStatus] = useState<'connected' | 'disconnected' | 'connecting' | 'error'>('disconnected');
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  
  // Feedback & Summary State
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [feedback, setFeedback] = useState<ExamFeedback | null>(null);
  const [lastTranscript, setLastTranscript] = useState<ChatMessage[]>([]);
  const [sessionStartTime, setSessionStartTime] = useState<number>(0);

  // History State
  const [showHistory, setShowHistory] = useState(false);
  const [savedExams, setSavedExams] = useState<SavedSession[]>([]);

  const clientRef = useRef<LiveSessionClient | null>(null);

  // Load History
  useEffect(() => {
    const stored = localStorage.getItem('examHistory');
    if (stored) {
      try {
        setSavedExams(JSON.parse(stored));
      } catch(e) { console.error(e); }
    }
  }, []);

  // Sync exam language only on mount/if global changes significantly, but allow user override
  useEffect(() => {
    setExamLanguage(globalLanguage);
  }, [globalLanguage]);

  useEffect(() => {
    return () => {
      clientRef.current?.disconnect();
    };
  }, []);

  const simulateUpload = (file: File, type: 'question' | 'answer') => {
    setActiveUpload(type);
    setUploadProgress(0);

    const interval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setActiveUpload(null);
          if (type === 'question') setQuestionFile(file);
          else setAnswerKeyFile(file);
          return 0;
        }
        return prev + 10;
      });
    }, 50);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, type: 'question' | 'answer') => {
    if (e.target.files && e.target.files[0]) {
      simulateUpload(e.target.files[0], type);
    }
    e.target.value = ''; 
  };

  const startExam = async () => {
      if (!questionFile) {
        alert("Please upload at least a Question Paper to start.");
        return;
      }

      setLiveStatus('connecting');
      setFeedback(null);
      setLastTranscript([]);
      setSessionStartTime(Date.now());

      const filesToUpload = [questionFile];
      if (answerKeyFile) filesToUpload.push(answerKeyFile);

      clientRef.current = new LiveSessionClient({
        language: examLanguage,
        mode: 'exam',
        onStatusChange: setLiveStatus
      });
      
      clientRef.current.audioOutputEnabled = isAudioEnabled;
      await clientRef.current.connect(filesToUpload);
  };

  const endExam = async () => {
    if (clientRef.current) {
      const transcript = clientRef.current.getTranscript();
      setLastTranscript(transcript);
      clientRef.current.disconnect();
      setLiveStatus('disconnected');
      
      if (transcript.length > 0) {
        setIsSummarizing(true);
        const fb = await generateExamFeedback(transcript, examLanguage);
        setFeedback(fb);
        setIsSummarizing(false);
      }
    }
  };

  const toggleExam = () => {
    if (liveStatus === 'connected') {
      endExam();
    } else {
      startExam();
    }
  };

  const toggleAudio = () => {
    const newState = !isAudioEnabled;
    setIsAudioEnabled(newState);
    if (clientRef.current) {
      clientRef.current.audioOutputEnabled = newState;
    }
  };

  const saveSession = () => {
    if (!feedback) return;
    
    const duration = (Date.now() - sessionStartTime) / 1000;
    const newSession: SavedSession = {
      id: Date.now().toString(),
      timestamp: Date.now(),
      duration: duration,
      language: examLanguage,
      transcript: lastTranscript,
      files: [questionFile, answerKeyFile].filter(f => f !== null).map(f => ({ name: f!.name, type: f!.type })),
      feedback: feedback
    };
    
    const updated = [newSession, ...savedExams];
    setSavedExams(updated);
    localStorage.setItem('examHistory', JSON.stringify(updated));
    alert("Exam session saved to history!");
  };

  const deleteSession = (id: string) => {
    const updated = savedExams.filter(s => s.id !== id);
    setSavedExams(updated);
    localStorage.setItem('examHistory', JSON.stringify(updated));
  };

  const isUploading = activeUpload !== null;

  // --- RENDER HISTORY ---
  if (showHistory) {
    return (
      <div className="max-w-4xl mx-auto pb-10 h-[calc(100vh-8rem)]">
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 mb-6 flex justify-between items-center">
           <h2 className="text-xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
             <Icons.History className="w-6 h-6 text-primary-500" />
             Exam History
           </h2>
           <button 
             onClick={() => setShowHistory(false)} 
             className="px-4 py-2 bg-gray-100 dark:bg-gray-700 rounded-lg text-sm hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
           >
             Back to Exam Prep
           </button>
        </div>

        <div className="space-y-4">
           {savedExams.length === 0 ? (
             <div className="text-center py-20 bg-gray-50 dark:bg-gray-900 rounded-2xl border border-dashed border-gray-300 dark:border-gray-700">
               <p className="text-gray-500">No saved exams yet.</p>
             </div>
           ) : (
             savedExams.map(session => (
               <div key={session.id} className="bg-white dark:bg-gray-800 rounded-xl p-6 border border-gray-200 dark:border-gray-700 shadow-sm">
                  <div className="flex justify-between items-start mb-4">
                     <div>
                       <div className="flex items-center space-x-2 mb-1">
                          <span className="px-2 py-0.5 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 rounded text-xs font-bold uppercase">
                             Score: {session.feedback?.score || 0}/100
                          </span>
                          <span className="text-sm text-gray-500">{new Date(session.timestamp).toLocaleDateString()}</span>
                       </div>
                       <h3 className="font-semibold text-lg text-gray-900 dark:text-white">Oral Exam in {session.language}</h3>
                     </div>
                     <button onClick={() => deleteSession(session.id)} className="text-gray-400 hover:text-red-500 p-2">
                        <Icons.Trash className="w-4 h-4" />
                     </button>
                  </div>
                  
                  {session.feedback && (
                    <div className="bg-gray-50 dark:bg-gray-700/50 p-4 rounded-lg text-sm mb-4">
                       <p className="text-gray-700 dark:text-gray-300 italic">"{session.feedback.summary}"</p>
                    </div>
                  )}
                  
                  <div className="grid grid-cols-2 gap-4 text-xs">
                     <div>
                        <strong className="text-green-600 block mb-1">Strengths</strong>
                        <ul className="list-disc pl-4 text-gray-600 dark:text-gray-400">
                           {session.feedback?.strengths.slice(0, 2).map((s, i) => <li key={i}>{s}</li>)}
                        </ul>
                     </div>
                     <div>
                        <strong className="text-red-500 block mb-1">Focus Areas</strong>
                        <ul className="list-disc pl-4 text-gray-600 dark:text-gray-400">
                           {session.feedback?.suggestedTopics.slice(0, 2).map((s, i) => <li key={i}>{s}</li>)}
                        </ul>
                     </div>
                  </div>
               </div>
             ))
           )}
        </div>
      </div>
    )
  }

  // --- RENDER FEEDBACK SUMMARY ---
  if (isSummarizing) {
    return (
      <div className="max-w-4xl mx-auto py-20">
         <AnalyzingLoader />
         <p className="text-center text-gray-500 mt-4">Generating performance report...</p>
      </div>
    )
  }

  if (feedback) {
    return (
      <div className="max-w-4xl mx-auto pb-10">
         <div className="bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 animate-fade-in">
            <div className="flex justify-between items-start mb-8 border-b border-gray-100 dark:border-gray-700 pb-6">
               <div>
                  <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Exam Results</h2>
                  <p className="text-gray-500 mt-1">Oral Examination Analysis</p>
               </div>
               <div className="text-center">
                  <div className={`text-4xl font-bold ${feedback.score >= 80 ? 'text-green-500' : feedback.score >= 60 ? 'text-yellow-500' : 'text-red-500'}`}>
                    {feedback.score}
                  </div>
                  <div className="text-xs uppercase font-bold text-gray-400 tracking-wider">Score</div>
               </div>
            </div>

            <div className="prose dark:prose-invert max-w-none mb-8">
               <p className="text-lg leading-relaxed">{feedback.summary}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
               <div className="bg-green-50 dark:bg-green-900/10 p-6 rounded-xl border border-green-100 dark:border-green-900/30">
                  <h3 className="font-bold text-green-700 dark:text-green-400 mb-4 flex items-center gap-2">
                     <Icons.Check className="w-5 h-5" /> Strengths
                  </h3>
                  <ul className="space-y-2">
                     {feedback.strengths.map((s, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300">
                           <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-green-400 flex-shrink-0"></span>
                           {s}
                        </li>
                     ))}
                  </ul>
               </div>

               <div className="bg-red-50 dark:bg-red-900/10 p-6 rounded-xl border border-red-100 dark:border-red-900/30">
                  <h3 className="font-bold text-red-600 dark:text-red-400 mb-4 flex items-center gap-2">
                     <Icons.X className="w-5 h-5" /> Weaknesses
                  </h3>
                  <ul className="space-y-2">
                     {feedback.weaknesses.map((s, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300">
                           <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-red-400 flex-shrink-0"></span>
                           {s}
                        </li>
                     ))}
                  </ul>
               </div>
            </div>

            <div className="bg-blue-50 dark:bg-blue-900/10 p-6 rounded-xl border border-blue-100 dark:border-blue-900/30 mb-8">
               <h3 className="font-bold text-blue-700 dark:text-blue-400 mb-4">Recommended Topics for Review</h3>
               <div className="flex flex-wrap gap-2">
                  {feedback.suggestedTopics.map((topic, i) => (
                     <span key={i} className="px-3 py-1 bg-white dark:bg-gray-800 text-blue-600 dark:text-blue-300 rounded-full text-sm font-medium border border-blue-100 dark:border-blue-800">
                        {topic}
                     </span>
                  ))}
               </div>
            </div>

            <div className="flex flex-wrap gap-4 justify-end">
               <button 
                  onClick={() => setFeedback(null)} 
                  className="px-6 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 font-medium hover:bg-gray-50 dark:hover:bg-gray-700"
               >
                  Discard
               </button>
               <button 
                  onClick={() => { saveSession(); setFeedback(null); setShowHistory(true); }} 
                  className="px-6 py-2.5 rounded-lg bg-primary-600 text-white font-medium hover:bg-primary-700 shadow-lg shadow-primary-500/20"
               >
                  Save to History
               </button>
            </div>
         </div>
      </div>
    );
  }

  // --- RENDER MAIN EXAM VIEW ---
  return (
    <div className="max-w-4xl mx-auto pb-10 h-[calc(100vh-8rem)] flex flex-col">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
               <Icons.ClipboardCheck className="w-6 h-6 text-primary-500" />
               Exam Preparation
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              Upload past papers. The AI Examiner will quiz you orally and correct mistakes.
            </p>
          </div>
          <div className="flex items-center space-x-4">
            <button 
              onClick={() => setShowHistory(true)}
              className="p-2 text-gray-500 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-gray-700 rounded-lg transition-colors"
              title="View Exam History"
              disabled={liveStatus === 'connected'}
            >
               <Icons.History className="w-5 h-5" />
            </button>
            <div className="flex flex-col">
               <label className="text-xs text-gray-500 font-medium mb-1">Exam Language</label>
               <select 
                 value={examLanguage}
                 onChange={(e) => setExamLanguage(e.target.value as TargetLanguage)}
                 disabled={liveStatus !== 'disconnected' && liveStatus !== 'error'}
                 className="text-sm border border-gray-200 dark:border-gray-600 rounded-lg p-2 bg-white dark:bg-gray-700 text-gray-800 dark:text-white outline-none focus:ring-2 focus:ring-primary-500"
               >
                 {Object.values(TargetLanguage).map((lang) => (
                   <option key={lang} value={lang}>{lang}</option>
                 ))}
               </select>
            </div>
            <span className="text-xs font-bold px-2 py-1 bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300 rounded self-center md:self-end mb-2 md:mb-0">
              Oral Exam Mode
            </span>
          </div>
        </div>
      </div>

      {liveStatus === 'disconnected' || liveStatus === 'error' ? (
        <div className="flex-1 flex flex-col md:flex-row gap-6">
          {/* Upload Area 1: Questions */}
          <div className="flex-1 bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col items-center justify-center text-center relative overflow-hidden transition-all">
             
             {activeUpload === 'question' ? (
               <LinearProgress progress={uploadProgress} label="Uploading..." className="w-full" />
             ) : (
               <>
                <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-4 ${questionFile ? 'bg-green-100 text-green-600' : 'bg-blue-100 dark:bg-blue-900/30 text-blue-600'}`}>
                   {questionFile ? <Icons.Check className="w-8 h-8" /> : <Icons.FileText className="w-8 h-8" />}
                </div>
                <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-2">
                  {questionFile ? 'Question Paper Ready' : '1. Question Paper'}
                </h3>
                <p className="text-sm text-gray-500 mb-6 truncate max-w-xs">
                   {questionFile ? questionFile.name : 'Upload the PDF or image containing questions.'}
                </p>
                
                <input 
                  type="file" 
                  id="q-upload" 
                  className="hidden" 
                  onChange={(e) => handleFileChange(e, 'question')}
                  accept=".pdf,.png,.jpg,.jpeg,.txt,.docx"
                  disabled={isUploading}
                />
                <label 
                  htmlFor="q-upload"
                  className={`px-6 py-2 rounded-lg border-2 border-dashed cursor-pointer transition-colors ${
                    questionFile 
                      ? 'border-green-500 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300'
                      : 'border-gray-300 dark:border-gray-600 hover:border-primary-500 hover:bg-primary-50 dark:hover:bg-gray-700'
                  } ${isUploading ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  {questionFile ? 'Change File' : 'Select Question File'}
                </label>
               </>
             )}
          </div>

          {/* Upload Area 2: Answer Key */}
          <div className="flex-1 bg-white dark:bg-gray-800 p-8 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col items-center justify-center text-center relative">
             
             {activeUpload === 'answer' ? (
               <LinearProgress progress={uploadProgress} label="Uploading..." className="w-full" />
             ) : (
               <>
                <div className={`w-16 h-16 rounded-full flex items-center justify-center mb-4 ${answerKeyFile ? 'bg-green-100 text-green-600' : 'bg-purple-100 dark:bg-purple-900/30 text-purple-600'}`}>
                   {answerKeyFile ? <Icons.Check className="w-8 h-8" /> : <Icons.Check className="w-8 h-8" />}
                </div>
                <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-2">
                  {answerKeyFile ? 'Answer Key Ready' : '2. Answer Key (Optional)'}
                </h3>
                <p className="text-sm text-gray-500 mb-6 truncate max-w-xs">
                  {answerKeyFile ? answerKeyFile.name : 'If empty, the AI will deduce answers.'}
                </p>
                
                <input 
                  type="file" 
                  id="a-upload" 
                  className="hidden" 
                  onChange={(e) => handleFileChange(e, 'answer')}
                  accept=".pdf,.png,.jpg,.jpeg,.txt,.docx"
                  disabled={isUploading}
                />
                <label 
                  htmlFor="a-upload"
                  className={`px-6 py-2 rounded-lg border-2 border-dashed cursor-pointer transition-colors ${
                    answerKeyFile 
                      ? 'border-green-500 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300'
                      : 'border-gray-300 dark:border-gray-600 hover:border-primary-500 hover:bg-primary-50 dark:hover:bg-gray-700'
                  } ${isUploading ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  {answerKeyFile ? 'Change File' : 'Select Answer File'}
                </label>
               </>
             )}
          </div>
        </div>
      ) : (
        // Active Exam View
        <div className="flex-1 bg-gray-900 rounded-2xl relative overflow-hidden flex flex-col items-center justify-center p-8">
           {/* Background Pulse Animation */}
           <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className={`w-64 h-64 bg-primary-500/20 rounded-full blur-3xl animate-pulse ${liveStatus === 'connected' ? 'opacity-100' : 'opacity-0'}`}></div>
           </div>

           <div className="relative z-10 text-center">
              <div className={`w-32 h-32 mx-auto rounded-full flex items-center justify-center mb-8 border-4 transition-all duration-500 ${
                 liveStatus === 'connected' 
                   ? 'bg-gray-800 border-primary-500 shadow-[0_0_30px_rgba(59,130,246,0.5)]' 
                   : 'bg-gray-800 border-gray-700'
              }`}>
                 <Icons.Mic className={`w-12 h-12 text-white ${liveStatus === 'connected' ? 'animate-bounce' : ''}`} />
              </div>

              <h3 className="text-2xl font-bold text-white mb-2">
                 {liveStatus === 'connecting' ? 'Preparing Exam...' : 'Exam in Progress'}
              </h3>
              <p className="text-gray-400 max-w-md mx-auto mb-8">
                 The examiner is analyzing your papers. Listen carefully to the questions. Speak clearly to answer in <strong>{examLanguage}</strong>.
                 <br/><br/>
                 <span className="text-xs uppercase tracking-widest opacity-70">
                   Commands: "Go back", "Skip", "Explain"
                 </span>
              </p>

              <div className="flex justify-center space-x-4">
                 <button 
                   onClick={toggleAudio}
                   className={`p-4 rounded-full ${isAudioEnabled ? 'bg-gray-700 text-white hover:bg-gray-600' : 'bg-red-500/20 text-red-500 hover:bg-red-500/30'}`}
                 >
                    {isAudioEnabled ? <Icons.Volume className="w-6 h-6" /> : <Icons.VolumeX className="w-6 h-6" />}
                 </button>
                 <button 
                   onClick={endExam}
                   className="px-8 py-3 bg-red-600 hover:bg-red-700 text-white rounded-full font-bold shadow-lg transition-transform transform hover:scale-105"
                 >
                    End Exam
                 </button>
              </div>
           </div>
        </div>
      )}

      {/* Footer / Start Button */}
      {(liveStatus === 'disconnected' || liveStatus === 'error') && (
         <div className="mt-6 flex justify-center">
            <button
               onClick={toggleExam}
               disabled={!questionFile || isUploading}
               className={`px-10 py-4 rounded-full font-bold text-lg shadow-xl transition-all transform hover:scale-105 flex items-center space-x-2 ${
                  questionFile && !isUploading
                    ? 'bg-primary-600 text-white hover:bg-primary-700' 
                    : 'bg-gray-200 text-gray-400 cursor-not-allowed dark:bg-gray-700 dark:text-gray-500'
               }`}
            >
               <span>{isUploading ? 'Uploading Files...' : 'Start Oral Exam'}</span>
               <Icons.Play className="w-5 h-5" />
            </button>
         </div>
      )}
    </div>
  );
};

export default ExamPrep;
