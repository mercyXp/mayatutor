import React, { useEffect, useRef, useState } from 'react';
import { TargetLanguage } from '../types';
import { explainGeminiError, hasApiKey, LiveSessionClient, translateLectureChunk } from '../services/gemini';
import { joinSpeech, splitStableChunk } from '../lib/chunks';
import { useLearnerProfile } from '../context/LearnerProfile';
import { useGlossary } from '../lib/useGlossary';
import { Icons } from './Icons';
import { ErrorNote } from './ErrorNote';
import { GlossaryPlain } from './HighlightedText';
import { ExtractTermsButton } from './ExtractTermsButton';

interface RecordLectureProps {
  language: TargetLanguage;
}

const RecordLecture: React.FC<RecordLectureProps> = ({ language }) => {
  const { profile } = useLearnerProfile();
  const glossary = useGlossary();
  const [isRecording, setIsRecording] = useState(false);
  const [liveStatus, setLiveStatus] = useState<'connected' | 'disconnected' | 'connecting' | 'error'>('disconnected');
  const [selectedLanguage, setSelectedLanguage] = useState<TargetLanguage>(language);
  const [sourceLanguage, setSourceLanguage] = useState<string>(profile.studyLanguage);
  const [original, setOriginal] = useState('');
  const [translated, setTranslated] = useState('');
  const [pendingChunks, setPendingChunks] = useState(0);
  const [untranslatedTail, setUntranslatedTail] = useState('');
  const [sessionError, setSessionError] = useState('');
  const [translateWarning, setTranslateWarning] = useState('');
  const [copyNotice, setCopyNotice] = useState('');

  const clientRef = useRef<LiveSessionClient | null>(null);
  const originalEndRef = useRef<HTMLDivElement>(null);
  const translatedEndRef = useRef<HTMLDivElement>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const originalRef = useRef('');
  const translatedRef = useRef('');
  const consumedRef = useRef(0);
  const sessionBaseRef = useRef(0);
  const chainRef = useRef(Promise.resolve());
  const generationRef = useRef(0);

  useEffect(() => {
    setSelectedLanguage(language);
  }, [language]);

  useEffect(() => {
    if (!isRecording) setSourceLanguage(profile.studyLanguage);
  }, [profile.studyLanguage, isRecording]);

  useEffect(() => {
    if (isRecording) originalEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [original, isRecording]);

  useEffect(() => {
    if (isRecording) translatedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [translated, isRecording]);

  useEffect(() => {
    return () => {
      generationRef.current += 1;
      clientRef.current?.disconnect();
      wakeLockRef.current?.release().catch(() => undefined);
    };
  }, []);

  const appendTranslation = (piece: string, generation: number) => {
    if (generation !== generationRef.current) return;
    translatedRef.current = joinSpeech(translatedRef.current, piece);
    setTranslated(translatedRef.current);
  };

  const enqueueTranslation = (chunk: string) => {
    const generation = generationRef.current;
    const source = sourceLanguage;
    const target = selectedLanguage;
    setPendingChunks((count) => count + 1);
    chainRef.current = chainRef.current.then(async () => {
      if (generation !== generationRef.current) return;
      try {
        const next = await translateLectureChunk(chunk, source, target);
        appendTranslation(next, generation);
        if (generation === generationRef.current) setTranslateWarning('');
      } catch (error) {
        if (generation !== generationRef.current) return;
        setTranslateWarning(explainGeminiError(error));
        appendTranslation(chunk, generation);
      } finally {
        if (generation === generationRef.current) setPendingChunks((count) => Math.max(0, count - 1));
      }
    });
  };

  const publishTail = () => {
    setUntranslatedTail(originalRef.current.slice(consumedRef.current).trim());
  };

  useEffect(() => {
    if (liveStatus !== 'connected') return;
    const pending = original.slice(consumedRef.current);
    const { emit, consumed } = splitStableChunk(pending);
    if (!emit || consumed === 0) {
      publishTail();
      return;
    }
    consumedRef.current += consumed;
    publishTail();
    enqueueTranslation(emit);
  }, [original, liveStatus]);

  const flushRemainder = () => {
    const rest = originalRef.current.slice(consumedRef.current).trim();
    consumedRef.current = originalRef.current.length;
    publishTail();
    if (rest) enqueueTranslation(rest);
  };

  const requestWakeLock = async () => {
    try {
      if ('wakeLock' in navigator) wakeLockRef.current = await navigator.wakeLock.request('screen');
    } catch (error) {
      console.warn('Screen Wake Lock request failed:', error);
    }
  };

  const releaseWakeLock = async () => {
    if (!wakeLockRef.current) return;
    await wakeLockRef.current.release().catch(() => undefined);
    wakeLockRef.current = null;
  };

  const toggleRecording = async () => {
    if (liveStatus === 'connected' || isRecording) {
      clientRef.current?.disconnect();
      setIsRecording(false);
      setLiveStatus('disconnected');
      flushRemainder();
      await releaseWakeLock();
      return;
    }

    if (!hasApiKey()) {
      setSessionError('Missing Gemini API key. Add GEMINI_API_KEY to .env.local and restart the dev server.');
      setLiveStatus('error');
      return;
    }

    setSessionError('');
    setTranslateWarning('');
    setIsRecording(true);
    setLiveStatus('connecting');
    sessionBaseRef.current = originalRef.current.length;
    consumedRef.current = originalRef.current.length;
    publishTail();
    await requestWakeLock();

    clientRef.current = new LiveSessionClient({
      language: selectedLanguage,
      sourceLanguage,
      mode: 'lecture',
      onStatusChange: (status) => {
        setLiveStatus(status);
        if (status === 'disconnected' || status === 'error') {
          setIsRecording(false);
          releaseWakeLock();
        }
      },
      onError: (message) => setSessionError(message),
      onTranscriptUpdate: (sessionTranscript) => {
        const base = originalRef.current.slice(0, sessionBaseRef.current).trimEnd();
        const next = sessionTranscript.trim()
          ? `${base}${base ? '\n\n' : ''}${sessionTranscript.trim()}`
          : base;
        originalRef.current = next;
        setOriginal(next);
      },
    });

    await clientRef.current.connect();
  };

  const clearTranscript = () => {
    if (!window.confirm('Clear this transcript? Saved glossary terms stay.')) return;
    generationRef.current += 1;
    consumedRef.current = 0;
    sessionBaseRef.current = 0;
    originalRef.current = '';
    translatedRef.current = '';
    setOriginal('');
    setTranslated('');
    setUntranslatedTail('');
    setPendingChunks(0);
    setTranslateWarning('');
    clientRef.current?.resetTranscript();
  };

  const copyText = async (text: string, label: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopyNotice(`${label} copied`);
      window.setTimeout(() => setCopyNotice(''), 1600);
    } catch {
      setCopyNotice('Could not copy from this browser');
    }
  };

  const showWaiting = !original;
  const showTranslationWaiting = !translated && pendingChunks === 0;

  return (
    <div className="flex flex-col gap-4 lg:h-[calc(100vh-8rem)]">
      <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold text-gray-800 dark:text-white">
              <span className={`inline-flex h-3 w-3 rounded-full ${liveStatus === 'connected' ? 'animate-pulse bg-red-500' : 'bg-gray-300'}`} />
              Lecture Interpreter
            </h2>
            <p className="mt-1 text-xs text-gray-500">The transcript stays live. Translation is sent in sentence-sized chunks so it does not wait for the whole lecture.</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            {original ? (
              <>
                <button type="button" onClick={() => copyText(original, 'Transcript')} className="rounded-lg border border-gray-200 px-3 py-2 text-xs dark:border-gray-600">Copy transcript</button>
                <button type="button" onClick={() => copyText(translated, 'Translation')} className="rounded-lg border border-gray-200 px-3 py-2 text-xs dark:border-gray-600">Copy translation</button>
              </>
            ) : null}
            <button
              type="button"
              onClick={toggleRecording}
              className={`inline-flex items-center justify-center gap-2 rounded-full px-6 py-2.5 font-bold text-white ${liveStatus === 'connected' ? 'bg-red-500' : 'bg-primary-600'}`}
            >
              {liveStatus === 'connecting' ? 'Connecting…' : liveStatus === 'connected' ? 'Stop session' : 'Record lecture'}
            </button>
          </div>
        </div>
        {copyNotice ? <p className="mt-2 text-xs text-primary-600">{copyNotice}</p> : null}
      </div>

      {sessionError ? <ErrorNote message={sessionError} onDismiss={() => setSessionError('')} /> : null}
      {translateWarning ? <ErrorNote message={translateWarning} onDismiss={() => setTranslateWarning('')} /> : null}

      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        <section className="flex min-h-[320px] flex-1 flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
          <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-3 py-2 dark:border-gray-700 dark:bg-gray-900/50">
            <label className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-gray-500">
              Source
              <select
                value={sourceLanguage}
                onChange={(event) => setSourceLanguage(event.target.value)}
                disabled={isRecording}
                className="bg-transparent text-sm font-bold text-gray-700 outline-none dark:text-gray-200"
              >
                <option value="Auto-Detect">Auto-Detect</option>
                {Object.values(TargetLanguage).map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <button type="button" onClick={clearTranscript} aria-label="Clear transcript" className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700">
              <Icons.Refresh className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto whitespace-pre-wrap p-5 font-mono text-sm leading-relaxed text-gray-800 dark:text-gray-100">
            {showWaiting ? <p className="mt-16 text-center italic text-gray-400">Waiting for speech…</p> : <GlossaryPlain text={original} terms={glossary} />}
            {isRecording ? <span className="ml-1 inline-block h-4 w-0.5 animate-pulse bg-primary-500" /> : null}
            <div ref={originalEndRef} />
          </div>
        </section>

        <section className="flex min-h-[320px] flex-1 flex-col overflow-hidden rounded-2xl border border-primary-100 bg-primary-50 shadow-sm dark:border-gray-700 dark:bg-gray-900">
          <div className="flex items-center justify-between border-b border-primary-100 bg-primary-100 px-3 py-2 dark:border-gray-700 dark:bg-gray-800">
            <label className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-primary-700 dark:text-primary-300">
              Translation
              <select
                value={selectedLanguage}
                onChange={(event) => setSelectedLanguage(event.target.value as TargetLanguage)}
                disabled={isRecording}
                className="bg-transparent text-sm font-bold outline-none"
              >
                {Object.values(TargetLanguage).map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            {pendingChunks > 0 ? <span className="text-xs font-medium text-primary-700 dark:text-primary-300">Translating latest lines…</span> : null}
          </div>
          <div className="flex-1 overflow-y-auto whitespace-pre-wrap p-5 text-sm leading-relaxed text-gray-900 dark:text-gray-100">
            {showTranslationWaiting ? <p className="mt-16 text-center italic text-primary-400">Translation appears as each sentence settles.</p> : <GlossaryPlain text={translated} terms={glossary} />}
            {untranslatedTail ? <p className="mt-4 text-sm italic text-gray-400">Waiting to translate: {untranslatedTail.slice(-180)}</p> : null}
            <div ref={translatedEndRef} />
          </div>
        </section>
      </div>

      {original ? <ExtractTermsButton source={`${original}\n\n${translated}`} label="Extract jargon from this lecture" /> : null}
    </div>
  );
};

export default RecordLecture;
