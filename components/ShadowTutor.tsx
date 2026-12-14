
import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { TargetLanguage, ChatMessage, ShadowTutorMode, SavedSession } from '../types';
import { chatWithShadowTutor, transcribeAudio, LiveSessionClient, fileToGenerativePart, extractTextFromFiles, explainGeminiError } from '../services/gemini';
import { validateFiles } from '../lib/files';
import { useLearnerProfile } from '../context/LearnerProfile';
import { Icons } from './Icons';
import { LinearProgress } from './LinearProgress';

interface ShadowTutorProps {
  language: TargetLanguage;
}

const ShadowTutor: React.FC<ShadowTutorProps> = ({ language }) => {
  const { profile } = useLearnerProfile();
  // Mode State
  const [mode, setMode] = useState<ShadowTutorMode>(ShadowTutorMode.Chat);
  const [isDragging, setIsDragging] = useState(false);
  const [sessionLanguage, setSessionLanguage] = useState<TargetLanguage>(language);
  const [showHistory, setShowHistory] = useState(false);
  const [savedSessions, setSavedSessions] = useState<SavedSession[]>([]);

  // Upload Progress
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [fileError, setFileError] = useState('');

  // Sync session language if global language changes
  useEffect(() => {
    setSessionLanguage(language);
  }, [language]);

  // Load history from localStorage
  useEffect(() => {
    const stored = localStorage.getItem('shadowTutorHistory');
    if (stored) {
      try {
        setSavedSessions(JSON.parse(stored));
      } catch (e) {
        console.error("Failed to parse history", e);
      }
    }
  }, []);

  // Chat State
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      content: `Hello! I am your Shadow Tutor for ${profile.program || 'your program'}. Lectures are in ${profile.studyLanguage}, and I will explain jargon in ${profile.explanationLanguage}. Upload a file or ask about a term.`,
      timestamp: Date.now()
    }
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  
  // Files State for CHAT mode
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  
  // Files and Context for LIVE mode
  const [liveFiles, setLiveFiles] = useState<File[]>([]);
  const [liveContextInput, setLiveContextInput] = useState('');

  const bottomRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Live Session State
  const [liveStatus, setLiveStatus] = useState<'connected' | 'disconnected' | 'connecting' | 'error'>('disconnected');
  const [isAudioOutputEnabled, setIsAudioOutputEnabled] = useState(true);
  const [sessionStartTime, setSessionStartTime] = useState<number | null>(null);
  
  const liveClientRef = useRef<LiveSessionClient | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, mode, isTyping, showHistory]);

  useEffect(() => {
    return () => {
      // Cleanup on unmount
      if (liveClientRef.current) {
        liveClientRef.current.disconnect();
      }
    };
  }, []);

  const saveSessionToHistory = (transcript: ChatMessage[], duration: number) => {
     if (transcript.length === 0 && uploadedFiles.length === 0) return;

     const newSession: SavedSession = {
       id: Date.now().toString(),
       timestamp: Date.now(),
       duration: duration,
       language: sessionLanguage,
       transcript: transcript,
       files: mode === ShadowTutorMode.Chat ? uploadedFiles.map(f => ({ name: f.name, type: f.type })) : liveFiles.map(f => ({ name: f.name, type: f.type }))
     };

     const updatedSessions = [newSession, ...savedSessions];
     setSavedSessions(updatedSessions);
     localStorage.setItem('shadowTutorHistory', JSON.stringify(updatedSessions));
  };

  const deleteSession = (id: string) => {
    const updated = savedSessions.filter(s => s.id !== id);
    setSavedSessions(updated);
    localStorage.setItem('shadowTutorHistory', JSON.stringify(updated));
  };

  const viewSession = (session: SavedSession) => {
    setMessages(session.transcript);
    setMode(ShadowTutorMode.Chat);
    setShowHistory(false);
  };

  const getHistory = (currentMessages: ChatMessage[]) => {
    return currentMessages.map(m => {
      const parts: any[] = [{ text: m.content }];
      if (m.attachments && m.attachments.length > 0) {
        m.attachments.forEach(a => {
          parts.push({ inlineData: a });
        });
      }
      return { role: m.role, parts };
    });
  };

  const simulateUpload = (incoming: File[], isLive: boolean = false) => {
    const { accepted, errors } = validateFiles(incoming);
    if (errors.length > 0) setFileError(errors.join(' '));
    if (accepted.length === 0) return;
    setFileError('');
    const files = accepted;
    setIsUploading(true);
    setUploadProgress(0);
    const interval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setIsUploading(false);
          if (isLive) {
            setLiveFiles(prev => [...prev, ...files]);
          } else {
            processUploadedFiles(files); 
          }
          return 0;
        }
        return prev + 15;
      });
    }, 80);
  };

  const processUploadedFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setUploadedFiles(prev => [...prev, ...files]);

    if (mode === ShadowTutorMode.Chat) {
      setIsTyping(true);
      try {
        const attachments = await Promise.all(files.map(async f => {
          const part = await fileToGenerativePart(f);
          return part.inlineData;
        }));

        const fileNames = files.map(f => f.name).join(', ');
        const prompt = `I have uploaded the following files: ${fileNames}. \n\n[SYSTEM INSTRUCTION: Analyze these files briefly. Start the conversation by confirming you have read them and asking the user specifically what they would like to learn or discuss about this content. Be concise and helpful.]`;

        const history = getHistory(messages); 

        const responseText = await chatWithShadowTutor(
          history, 
          prompt, 
          sessionLanguage, 
          files
        );

        const userMsg: ChatMessage = {
          id: Date.now().toString(),
          role: 'user',
          content: `Uploaded: ${fileNames}`,
          timestamp: Date.now(),
          attachments: attachments
        };

        const modelMsg: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: 'model',
          content: responseText,
          timestamp: Date.now()
        };

        setMessages(prev => [...prev, userMsg, modelMsg]);
      } catch (e) {
        console.error("Error processing files:", e);
        setMessages(prev => [...prev, { id: `error-${Date.now()}`, role: 'model', content: explainGeminiError(e), timestamp: Date.now() }]);
      } finally {
        setIsTyping(false);
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, isLive: boolean = false) => {
    if (e.target.files && e.target.files.length > 0) {
      simulateUpload(Array.from(e.target.files), isLive);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent, isLive: boolean = false) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      simulateUpload(Array.from(e.dataTransfer.files), isLive);
    }
  };

  const handleSend = async () => {
    if (!input.trim()) return;
    
    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: Date.now()
    };
    
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    try {
      const prevHistory = getHistory(messages);
      const responseText = await chatWithShadowTutor(prevHistory, userMsg.content, sessionLanguage, []);
      
      const modelMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'model',
        content: responseText,
        timestamp: Date.now()
      };
      setMessages(prev => [...prev, modelMsg]);
    } catch (e) {
      console.error(e);
      setMessages(prev => [...prev, { id: `error-${Date.now()}`, role: 'model', content: explainGeminiError(e), timestamp: Date.now() }]);
    } finally {
      setIsTyping(false);
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      chunksRef.current = [];
      mediaRecorderRef.current.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mediaRecorderRef.current.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        setIsTranscribing(true);
        try {
          const text = await transcribeAudio(blob);
          if (text) setInput(prev => prev ? `${prev} ${text}` : text);
          else setFileError('No speech was detected in that clip.');
        } catch (cause) {
          setFileError(explainGeminiError(cause));
        } finally { setIsTranscribing(false); stream.getTracks().forEach(t => t.stop()); }
      };
      mediaRecorderRef.current.start();
      setIsRecording(true);
    } catch (err) { alert("Microphone access denied."); }
  };
  const stopRecording = () => { if (mediaRecorderRef.current && isRecording) { mediaRecorderRef.current.stop(); setIsRecording(false); } };
  const toggleRecording = () => isRecording ? stopRecording() : startRecording();

  const toggleLiveSession = async () => {
    if (liveStatus === 'connected') {
      if (liveClientRef.current) {
        const transcript = liveClientRef.current.getTranscript();
        const duration = sessionStartTime ? (Date.now() - sessionStartTime) / 1000 : 0;
        saveSessionToHistory(transcript, duration);
        liveClientRef.current.disconnect();
      }
      setLiveStatus('disconnected');
      setSessionStartTime(null);
    } else {
      setLiveStatus('connecting');
      setSessionStartTime(Date.now());
      
      // PRE-PROCESSING: Extract text from files if any, since Live API context is best with text
      let contextWithFiles = liveContextInput;
      if (liveFiles.length > 0) {
         setUploadProgress(50); 
         setIsUploading(true);
         const extracted = await extractTextFromFiles(liveFiles);
         setIsUploading(false);
         if (extracted) {
           contextWithFiles += `\n\n[ATTACHED DOCUMENTS CONTEXT]:\n${extracted}`;
         }
      }

      liveClientRef.current = new LiveSessionClient({
        language: sessionLanguage,
        mode: 'tutor',
        onStatusChange: (status) => setLiveStatus(status)
      });
      liveClientRef.current.audioOutputEnabled = isAudioOutputEnabled;
      
      // We pass an empty file array because we pre-processed them into contextWithFiles
      await liveClientRef.current.connect([], contextWithFiles); 
    }
  };

  const toggleAudioOutput = () => {
    const newState = !isAudioOutputEnabled;
    setIsAudioOutputEnabled(newState);
    if (liveClientRef.current) {
      liveClientRef.current.audioOutputEnabled = newState;
    }
  };

  const removeLiveFile = (index: number) => {
    setLiveFiles(prev => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden relative">
      
      {/* Upload Progress Overlay */}
      {isUploading && (
        <div className="absolute inset-0 z-50 bg-white/90 dark:bg-gray-800/90 flex flex-col items-center justify-center backdrop-blur-sm p-6">
           <LinearProgress progress={uploadProgress} label="Analyzing Files..." />
        </div>
      )}

      {/* Header & Mode Switcher */}
      <div className="p-4 bg-primary-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 flex flex-wrap gap-4 justify-between items-center">
        <div>
          <h2 className="text-lg font-semibold flex items-center space-x-2 text-gray-800 dark:text-white">
            <Icons.MessageCircle className="w-5 h-5 text-primary-500" />
            <span>Shadow Tutor</span>
          </h2>
          <div className="flex items-center space-x-2 mt-1">
             <select
               value={sessionLanguage}
               onChange={(e) => setSessionLanguage(e.target.value as TargetLanguage)}
               className="text-xs font-medium bg-transparent border-none focus:ring-0 text-primary-600 dark:text-primary-400 p-0 cursor-pointer hover:underline"
             >
               {Object.values(TargetLanguage).map((lang) => (
                 <option key={lang} value={lang}>{lang}</option>
               ))}
             </select>
             <span className="text-xs text-gray-400">(Auto-switch enabled)</span>
          </div>
        </div>
        
        <div className="flex bg-gray-200 dark:bg-gray-800 rounded-lg p-1">
          <button
            onClick={() => { setShowHistory(false); setMode(ShadowTutorMode.Chat); }}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
              !showHistory && mode === ShadowTutorMode.Chat 
                ? 'bg-white dark:bg-gray-700 text-primary-600 shadow-sm' 
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
            }`}
          >
            Chat
          </button>
          <button
            onClick={() => { setShowHistory(false); setMode(ShadowTutorMode.Live); }}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
              !showHistory && mode === ShadowTutorMode.Live 
                ? 'bg-white dark:bg-gray-700 text-red-500 shadow-sm' 
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
            }`}
          >
            Live Session
          </button>
          <button
            onClick={() => setShowHistory(true)}
            className={`ml-2 px-3 py-1.5 rounded-md text-sm font-medium transition-all flex items-center space-x-1 ${
              showHistory
                ? 'bg-white dark:bg-gray-700 text-purple-500 shadow-sm' 
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900'
            }`}
          >
            <Icons.History className="w-4 h-4" />
            <span>History</span>
          </button>
        </div>
      </div>

      {fileError ? (
        <p role="alert" className="mx-4 mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{fileError}</p>
      ) : null}

      {/* Drop Zone (Only for CHAT mode) */}
      {!showHistory && mode === ShadowTutorMode.Chat && (
      <div 
        className={`px-4 pt-4 pb-2 transition-all`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
        onDrop={(e) => handleDrop(e, false)}
      >
         <div className={`relative border-2 border-dashed rounded-xl p-3 text-center transition-colors ${
           isDragging ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20' : 'border-gray-200 dark:border-gray-700'
         }`}>
            <div className="flex flex-col items-center justify-center space-y-1">
              <input type="file" multiple id="st-upload" className="hidden" onChange={(e) => handleFileChange(e, false)} accept=".pdf,.png,.jpg,.jpeg,.txt" />
              <label htmlFor="st-upload" className="cursor-pointer text-xs font-bold text-primary-600 hover:text-primary-700 flex items-center space-x-1">
                <Icons.Upload className="w-3 h-3" />
                <span>Upload files to start analysis</span>
              </label>
              <span className="text-[10px] text-gray-400">PDF, Images, Text - Context for Chat & Live</span>
              {uploadedFiles.length > 0 && (
                <div className="flex flex-wrap justify-center gap-1 mt-1">
                   {uploadedFiles.map((f, i) => (
                     <span key={i} className="inline-flex items-center px-2 py-0.5 rounded text-[10px] bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300">
                       {f.name}
                     </span>
                   ))}
                </div>
              )}
            </div>
         </div>
      </div>
      )}

      {/* --- HISTORY VIEW --- */}
      {showHistory && (
         <div className="flex-1 overflow-y-auto p-4 bg-gray-50 dark:bg-gray-900">
            {savedSessions.length === 0 ? (
               <div className="flex flex-col items-center justify-center h-full text-gray-500">
                 <Icons.History className="w-12 h-12 mb-2 opacity-50" />
                 <p>No saved sessions yet.</p>
               </div>
            ) : (
               <div className="space-y-4 max-w-3xl mx-auto">
                 {savedSessions.map(session => (
                   <div key={session.id} className="bg-white dark:bg-gray-800 rounded-xl p-4 border border-gray-200 dark:border-gray-700 shadow-sm hover:shadow-md transition-shadow">
                      <div className="flex justify-between items-start mb-2">
                         <div className="flex items-center space-x-3">
                            <div className="p-2 bg-purple-100 dark:bg-purple-900/30 rounded-lg text-purple-600 dark:text-purple-400">
                               <Icons.MessageCircle className="w-5 h-5" />
                            </div>
                            <div>
                               <p className="font-semibold text-gray-800 dark:text-white flex items-center gap-2">
                                 {new Date(session.timestamp).toLocaleDateString()} 
                                 <span className="text-xs font-normal text-gray-500">{new Date(session.timestamp).toLocaleTimeString()}</span>
                               </p>
                               <p className="text-xs text-gray-500 flex items-center gap-2 mt-0.5">
                                 <span>{Math.round(session.duration || 0)}s duration</span>
                                 <span>•</span>
                                 <span>{session.language}</span>
                                 <span>•</span>
                                 <span>{session.transcript.length} turns</span>
                               </p>
                            </div>
                         </div>
                         <button 
                           onClick={() => deleteSession(session.id)}
                           className="text-gray-400 hover:text-red-500 p-2"
                         >
                            <Icons.Trash className="w-4 h-4" />
                         </button>
                      </div>

                      {/* File Metadata Display */}
                      {session.files && session.files.length > 0 && (
                        <div className="mb-3 flex flex-wrap gap-2">
                           {session.files.map((f, i) => (
                             <div key={i} className="flex items-center space-x-1 px-2 py-1 bg-gray-100 dark:bg-gray-700 rounded text-xs text-gray-600 dark:text-gray-300">
                               <Icons.FileText className="w-3 h-3" />
                               <span className="truncate max-w-[150px]">{f.name}</span>
                             </div>
                           ))}
                        </div>
                      )}

                      <button 
                        onClick={() => viewSession(session)}
                        className="w-full py-2 bg-gray-50 dark:bg-gray-700/50 hover:bg-gray-100 dark:hover:bg-gray-700 text-sm font-medium text-primary-600 dark:text-primary-400 rounded-lg transition-colors"
                      >
                        View Transcript
                      </button>
                   </div>
                 ))}
               </div>
            )}
         </div>
      )}

      {/* --- CHAT MODE CONTENT --- */}
      {!showHistory && mode === ShadowTutorMode.Chat && (
        <>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] p-3 rounded-2xl shadow-sm ${
                  msg.role === 'user'
                    ? 'bg-primary-600 text-white rounded-br-none'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-bl-none'
                }`}>
                  {msg.attachments && msg.attachments.length > 0 && (
                     <div className="mb-2 flex items-center space-x-2 bg-black/10 rounded p-1">
                        <Icons.Upload className="w-3 h-3 text-white/70" />
                        <span className="text-xs font-medium text-white/90">Attached {msg.attachments.length} file(s)</span>
                     </div>
                  )}
                  <div className="prose dark:prose-invert max-w-none prose-sm">
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  </div>
                </div>
              </div>
            ))}
            {isTyping && (
              <div className="flex justify-start">
                 <div className="bg-gray-100 dark:bg-gray-700 p-3 rounded-2xl rounded-bl-none flex space-x-1">
                   <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></div>
                   <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay: '0.2s'}}></div>
                   <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{animationDelay: '0.4s'}}></div>
                 </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="p-4 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
            <div className="flex items-center space-x-2">
              <button
                onClick={toggleRecording}
                disabled={isTranscribing}
                className={`p-3 rounded-xl transition-all ${isRecording ? 'bg-red-100 text-red-600 animate-pulse' : 'bg-gray-200 text-gray-600'}`}
              >
                {isTranscribing ? <div className="w-5 h-5 border-2 border-gray-500 border-t-transparent rounded-full animate-spin"></div> : (isRecording ? <Icons.StopCircle className="w-5 h-5"/> : <Icons.Mic className="w-5 h-5"/>)}
              </button>

              <input
                type="text"
                className="flex-1 p-2.5 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 focus:ring-2 focus:ring-primary-500 outline-none text-gray-900 dark:text-white"
                placeholder="Ask a question..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !isTranscribing && handleSend()}
              />
              <button onClick={handleSend} disabled={!input.trim()} className="p-3 bg-primary-600 text-white rounded-xl">
                <Icons.Send className="w-5 h-5" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* --- LIVE MODE CONTENT --- */}
      {!showHistory && mode === ShadowTutorMode.Live && (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-gray-50 dark:bg-gray-900 relative">
          
           {/* Top Right Controls (Connected) */}
           {liveStatus === 'connected' && (
             <div className="absolute top-4 right-4 flex flex-col gap-3 z-20">
               <button 
                 onClick={toggleAudioOutput}
                 className={`p-3 rounded-full transition-all shadow-sm ${
                   isAudioOutputEnabled 
                    ? 'bg-white dark:bg-gray-700 text-primary-600 dark:text-primary-400 hover:bg-gray-50' 
                    : 'bg-red-50 dark:bg-red-900/30 text-red-500 dark:text-red-400 hover:bg-red-100'
                 }`}
                 title={isAudioOutputEnabled ? "Mute Tutor" : "Unmute Tutor"}
               >
                 {isAudioOutputEnabled ? <Icons.Volume className="w-6 h-6" /> : <Icons.VolumeX className="w-6 h-6" />}
               </button>
             </div>
           )}

          {/* Connected State - Simple Avatar */}
          {liveStatus === 'connected' ? (
            <div className="relative z-10 animate-fade-in">
              <div className="w-48 h-48 rounded-full flex items-center justify-center mb-8 mx-auto bg-red-500 shadow-[0_0_50px_rgba(239,68,68,0.6)] animate-pulse">
                 <Icons.Mic className="w-20 h-20 text-white animate-bounce" />
              </div>

              <h3 className="text-2xl font-bold text-gray-800 dark:text-white mb-2 drop-shadow-md">
                 Live Session Active
              </h3>
              
              <p className="text-gray-500 dark:text-gray-300 max-w-md mx-auto mb-8 font-medium drop-shadow-sm">
                 Listening... The tutor has your context.
              </p>

              <button
                 onClick={toggleLiveSession}
                 className="px-8 py-4 rounded-full text-lg font-bold shadow-xl transition-transform transform active:scale-95 flex items-center space-x-3 mx-auto bg-white text-red-600 border-2 border-red-100 hover:bg-red-50"
              >
                 <Icons.StopCircle className="w-6 h-6" />
                 <span>End & Save Session</span>
              </button>
            </div>
          ) : (
            // Disconnected State - Setup View
            <div className="w-full max-w-md mx-auto space-y-6">
                <div className="text-center mb-8">
                  <div className="w-20 h-20 bg-primary-100 dark:bg-primary-900/30 text-primary-600 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Icons.Mic className="w-10 h-10" />
                  </div>
                  <h3 className="text-2xl font-bold text-gray-900 dark:text-white">Live Academic Session</h3>
                  <p className="text-gray-500 mt-2">Upload files or add a link to discuss in real-time.</p>
                </div>

                {/* Live Context Upload Area */}
                <div 
                  className={`border-2 border-dashed rounded-xl p-6 transition-colors ${
                    isDragging ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20' : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800'
                  }`}
                  onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                  onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
                  onDrop={(e) => handleDrop(e, true)}
                >
                    <div className="space-y-4">
                      <div className="flex flex-col items-center">
                        <input type="file" multiple id="live-upload" className="hidden" onChange={(e) => handleFileChange(e, true)} accept=".pdf,.png,.jpg,.jpeg,.txt,.docx" />
                        <label htmlFor="live-upload" className="cursor-pointer flex flex-col items-center space-y-2 text-gray-500 hover:text-primary-600 transition-colors">
                          <Icons.Upload className="w-8 h-8" />
                          <span className="font-medium">Drag files or click to upload</span>
                        </label>
                      </div>

                      {liveFiles.length > 0 && (
                        <div className="flex flex-wrap gap-2 justify-center">
                          {liveFiles.map((f, i) => (
                             <div key={i} className="flex items-center space-x-1 px-3 py-1 bg-gray-100 dark:bg-gray-700 rounded-full text-xs text-gray-700 dark:text-gray-300">
                               <span className="truncate max-w-[150px]">{f.name}</span>
                               <button onClick={() => removeLiveFile(i)} className="text-gray-400 hover:text-red-500"><Icons.X className="w-3 h-3"/></button>
                             </div>
                          ))}
                        </div>
                      )}
                    </div>
                </div>
                
                {/* Context / Link Input */}
                <div className="space-y-2 text-left">
                   <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Article Link or Context Notes</label>
                   <textarea
                     value={liveContextInput}
                     onChange={(e) => setLiveContextInput(e.target.value)}
                     placeholder="Paste an article link or type a topic..."
                     className="w-full p-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm focus:ring-2 focus:ring-primary-500 outline-none resize-none h-24"
                   />
                </div>

                <button
                   onClick={toggleLiveSession}
                   disabled={liveStatus === 'connecting'}
                   className="w-full px-8 py-4 rounded-xl text-lg font-bold shadow-lg transition-transform transform hover:scale-105 active:scale-95 flex items-center justify-center space-x-2 bg-primary-600 text-white hover:bg-primary-700"
                >
                   {liveStatus === 'connecting' ? (
                     <span>Connecting...</span>
                   ) : (
                     <>
                       <Icons.Play className="w-5 h-5" />
                       <span>Start Live Session</span>
                     </>
                   )}
                </button>
            </div>
          )}

           {liveStatus === 'error' && (
             <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2">
                <p className="text-red-500 bg-red-50 dark:bg-red-900/20 px-4 py-2 rounded-lg text-sm font-medium">
                  Connection failed. Check the microphone permission and your Gemini API key.
                </p>
             </div>
           )}
        </div>
      )}
    </div>
  );
};

export default ShadowTutor;
