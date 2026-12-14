import { GoogleGenAI, Type, Modality, LiveServerMessage } from "@google/genai";
import { AppMode, Flashcard, QuizQuestion, ResearchResult, TargetLanguage, FlashcardSettings, TranslationSettings, TranslationType, QuizSettings, ChatMessage, ReadingSessionData, ConceptMapData, ExamFeedback, JargonTerm, Confidence } from "../types";
import { getProfile } from "../lib/profileStore";
import { glossaryPromptLines } from "../lib/glossaryStore";
import { MAX_FILE_BYTES, describeBytes, clipExtractedText } from "../lib/files";

const TEXT_MODEL = "gemini-3-flash-preview";
const TTS_MODEL = "gemini-2.5-flash-preview-tts";
const LIVE_MODEL = "gemini-2.5-flash-native-audio-preview-12-2025";

function resolveApiKey(): string {
  const fromVite = import.meta.env?.VITE_GEMINI_API_KEY || import.meta.env?.GEMINI_API_KEY;
  const fromProcess = process.env.GEMINI_API_KEY || process.env.API_KEY;
  return (fromVite || fromProcess || "").trim();
}

export function hasApiKey(): boolean {
  return resolveApiKey().length > 0;
}

let client: GoogleGenAI | null = null;
let clientKey = "";

function getAI(): GoogleGenAI {
  const key = resolveApiKey();
  if (!key) {
    throw new Error("Missing Gemini API key. Copy .env.example to .env.local, set GEMINI_API_KEY, and restart the dev server.");
  }
  if (!client || clientKey !== key) {
    client = new GoogleGenAI({ apiKey: key });
    clientKey = key;
  }
  return client;
}

export function explainGeminiError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (/Missing Gemini API key/i.test(raw)) {
    return "Missing Gemini API key. Copy .env.example to .env.local, set GEMINI_API_KEY, and restart the dev server.";
  }
  if (/microphone|notallowed|not allowed|permission denied/i.test(raw)) {
    return "Microphone access was blocked. Allow the microphone and start again.";
  }
  if (/API key|API_KEY|permission|unauth|401|403/i.test(raw)) {
    return "Gemini rejected the API key. Check GEMINI_API_KEY in .env.local and restart the dev server.";
  }
  if (/429|quota|RESOURCE_EXHAUSTED|rate/i.test(raw)) {
    return "Gemini is rate-limiting requests. Wait a few seconds and try again.";
  }
  if (/payload|too large|413|exceeds the maximum|INVALID_ARGUMENT/i.test(raw)) {
    return "That upload is too large for one Gemini request. Split the PDF or paste the relevant pages.";
  }
  if (/Failed to fetch|network|ECONN|timeout|503|502|500/i.test(raw)) {
    return "Could not reach Gemini. Check your connection and try again.";
  }
  if (raw.length > 0 && raw.length < 320) return raw;
  return "Gemini request failed. Try a smaller file, or again in a moment.";
}

async function generateContent(params: Parameters<GoogleGenAI["models"]["generateContent"]>[0]) {
  try {
    return await getAI().models.generateContent(params);
  } catch (error) {
    throw new Error(explainGeminiError(error));
  }
}

async function generateContentStream(params: Parameters<GoogleGenAI["models"]["generateContent"]>[0]) {
  try {
    return await getAI().models.generateContentStream(params);
  } catch (error) {
    throw new Error(explainGeminiError(error));
  }
}

function learnerInstruction(task: string): string {
  const profile = getProfile();
  const glossary = glossaryPromptLines(profile.currentCourse);
  return [
    "You are MayaTutor, an academic companion for students taking a degree in a language that is not their own.",
    "They already finished a general language course. Their problem is discipline-specific jargon, not everyday vocabulary.",
    `Study language (lectures, textbooks, exams): ${profile.studyLanguage}.`,
    `Explanation language (translations, definitions, coaching): ${profile.explanationLanguage}.`,
    `Degree program: ${profile.program || "unspecified"}.`,
    `Year of study: ${profile.year || "unspecified"}.`,
    `Current course: ${profile.currentCourse || profile.program || "unspecified"}.`,
    "Preserve technical terms. When you translate, keep the study-language term and gloss it in the explanation language.",
    "Use the student glossary below whenever a saved term appears, so wording stays stable across sessions.",
    glossary ? `Student glossary:\n${glossary}` : "Student glossary: none saved yet.",
    "",
    task,
  ].join("\n");
}

const OFFICE_TYPES = [
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
];

export const fileToGenerativePart = async (file: File) => {
  if (OFFICE_TYPES.includes(file.type) || /\.(pptx|ppt|docx|doc)$/i.test(file.name)) {
    throw new Error(`${file.name} is an Office file. Export it to PDF or paste the text.`);
  }
  if (file.size === 0) throw new Error(`${file.name} is empty.`);
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`${file.name} is ${describeBytes(file.size)}. Keep each file under 18 MB.`);
  }

  if (file.type.startsWith("text/") || /\.(txt|md|json|csv)$/i.test(file.name)) {
    const text = clipExtractedText(await file.text(), file.name);
    return { text: `\n[FILE CONTENT: ${file.name}]\n${text}\n` };
  }

  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error(`Could not read ${file.name}.`));
        return;
      }
      const encoded = result.split(",")[1];
      if (!encoded) reject(new Error(`Could not read ${file.name}.`));
      else resolve(encoded);
    };
    reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    reader.readAsDataURL(file);
  });

  return {
    inlineData: {
      data,
      mimeType: file.type || "application/octet-stream",
    },
  };
};

export const extractTextFromFiles = async (files: File[]): Promise<string> => {
  if (files.length === 0) return "";
  const parts = await Promise.all(files.map((file) => fileToGenerativePart(file)));

  const response = await generateContent({
    model: TEXT_MODEL,
    contents: { parts },
    config: {
      systemInstruction: "You are a content extractor. Extract all readable text from these documents. Return ONLY the text content. Do not add conversational filler.",
    },
  });
  return response.text?.trim() || "";
};

const decodeAudioData = async (
  base64Data: string,
  audioContext: AudioContext
): Promise<AudioBuffer> => {
  const binaryString = atob(base64Data);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  const dataInt16 = new Int16Array(bytes.buffer);
  const numChannels = 1;
  const sampleRate = 24000;
  const frameCount = dataInt16.length;

  const buffer = audioContext.createBuffer(numChannels, frameCount, sampleRate);
  const channelData = buffer.getChannelData(0);

  for (let i = 0; i < frameCount; i++) {
    channelData[i] = dataInt16[i] / 32768.0;
  }

  return buffer;
};

function encodePCM(input: Float32Array) {
  const l = input.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    int16[i] = input[i] * 32768;
  }
  let binary = "";
  const bytes = new Uint8Array(int16.buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

let ttsAudioContext: AudioContext | null = null;
let ttsSource: AudioBufferSourceNode | null = null;

export const stopTextToSpeech = () => {
  if (ttsSource) {
    try { ttsSource.stop(); } catch (e) { /* already stopped */ }
    ttsSource = null;
  }
  if (ttsAudioContext) {
    try { ttsAudioContext.close(); } catch (e) { /* already closed */ }
    ttsAudioContext = null;
  }
};

export const playTextToSpeech = async (text: string, onEnd?: () => void): Promise<boolean> => {
  stopTextToSpeech();
  try {
    const response = await generateContent({
      model: TTS_MODEL,
      contents: [{ parts: [{ text: text.substring(0, 5000) }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: "Kore" },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      if (onEnd) onEnd();
      return false;
    }

    ttsAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const audioBuffer = await decodeAudioData(base64Audio, ttsAudioContext);

    ttsSource = ttsAudioContext.createBufferSource();
    ttsSource.buffer = audioBuffer;
    ttsSource.connect(ttsAudioContext.destination);

    ttsSource.onended = () => {
      stopTextToSpeech();
      if (onEnd) onEnd();
    };

    ttsSource.start();
    return true;
  } catch (e) {
    console.error("TTS Error:", e);
    stopTextToSpeech();
    if (onEnd) onEnd();
    return false;
  }
};

export const translateText = async (text: string, targetLanguage: TargetLanguage): Promise<string> => {
  if (targetLanguage === TargetLanguage.English || !hasApiKey()) return text;
  try {
    const response = await generateContent({
      model: TEXT_MODEL,
      contents: `Translate the following advice into ${targetLanguage}. Keep it concise and supportive. Text: "${text}"`,
      config: { systemInstruction: learnerInstruction("Translate the study tip. Do not add new advice.") },
    });
    return response.text?.trim() || text;
  } catch (e) {
    console.error("Translation error", e);
    return text;
  }
};

export const transcribeAudio = async (audioBlob: Blob): Promise<string> => {
  if (audioBlob.size > MAX_FILE_BYTES) {
    throw new Error("That recording is too long to send in one request. Try a shorter clip.");
  }
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== "string") reject(new Error("Could not read the recording."));
      else resolve(result.split(",")[1] || "");
    };
    reader.onerror = () => reject(new Error("Could not read the recording."));
    reader.readAsDataURL(audioBlob);
  });

  const response = await generateContent({
    model: TEXT_MODEL,
    contents: {
      parts: [
        { inlineData: { mimeType: audioBlob.type || "audio/webm", data } },
        { text: "Transcribe the spoken audio into text. Output only the transcription." },
      ],
    },
  });
  return response.text?.trim() || "";
};

function parseModelJson<T>(text: string | undefined, label: string): T {
  if (!text) throw new Error(`Gemini returned no ${label}. Try a shorter source.`);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Gemini returned ${label} that was not valid JSON. Try again.`);
  }
}

export const processLearningContent = async (
  text: string,
  files: File[],
  mode: AppMode,
  language: TargetLanguage,
  settings?: {
    flashcards?: FlashcardSettings;
    translation?: TranslationSettings;
    quiz?: QuizSettings;
  },
  onPartial?: (text: string) => void
): Promise<string | Flashcard[] | QuizQuestion[] | ConceptMapData> => {
  const parts: any[] = [];
  if (text) parts.push({ text });

  const fileParts = await Promise.all(files.map(async (file) => {
    try {
      return await fileToGenerativePart(file);
    } catch (e: any) {
      const message = e?.message || "Could not read file";
      if (/Office|too large|empty|Could not read/i.test(message)) throw new Error(message);
      return { text: `[System Note: File ${file.name} was skipped. ${message}]` };
    }
  }));
  parts.push(...fileParts);

  if (parts.length === 0) throw new Error("Add text, a link, or a file before processing.");

  const profile = getProfile();
  const runText = async (task: string) => {
    const request = {
      model: TEXT_MODEL,
      contents: { parts },
      config: { systemInstruction: learnerInstruction(task) },
    };
    if (onPartial) {
      let full = "";
      const stream = await generateContentStream(request);
      for await (const chunk of stream) {
        const piece = chunk.text || "";
        if (!piece) continue;
        full += piece;
        onPartial(full);
      }
      if (!full.trim()) throw new Error("Gemini returned an empty response. Try a smaller excerpt.");
      return full;
    }
    const response = await generateContent(request);
    return response.text || "Gemini returned an empty response.";
  };

  if (mode === AppMode.Translation) {
    let task = `Mode: Translation.\nTranslate the source into ${language}.\nThe source is course material in ${profile.studyLanguage} for a ${profile.program || "degree"} student.\nKeep the translation accurate. The first time a discipline-specific term appears, write the study-language term and its ${language} meaning together.\nUse markdown headings where the source has structure.`;
    if (settings?.translation?.type === TranslationType.SpecificPage && settings.translation.pageNumber) {
      task += `\nFOCUS EXCLUSIVELY on page(s): "${settings.translation.pageNumber}".`;
    }
    return runText(task);
  }

  if (mode === AppMode.Summary) {
    return runText(`Mode: Summary.\nWrite a study summary in ${language} for a ${profile.program || "degree"} student in year ${profile.year || "unspecified"}.\nUse headings, then a "Key jargon" list with each study-language term and a plain ${language} gloss.\nDo not turn this into a general language lesson.`);
  }

  if (mode === AppMode.Quiz) {
    const qSettings = settings?.quiz;
    const response = await generateContent({
      model: TEXT_MODEL,
      contents: { parts },
      config: {
        systemInstruction: learnerInstruction(`Mode: Quiz. Difficulty: ${qSettings?.difficulty || "Medium"}. Generate ${qSettings?.count || 10} questions of these types: ${(qSettings?.types || []).join(", ") || "mixed"}.\nQuestions and explanations are in ${language}. When a question tests jargon, include the ${profile.studyLanguage} term.\nReturn JSON.`),
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.INTEGER },
              type: { type: Type.STRING },
              question: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING }, nullable: true },
              correctAnswer: { type: Type.STRING },
              explanation: { type: Type.STRING },
            },
            required: ["id", "type", "question", "correctAnswer", "explanation"],
          },
        },
      },
    });
    return parseModelJson<QuizQuestion[]>(response.text, "quiz");
  }

  if (mode === AppMode.Flashcards) {
    const count = settings?.flashcards?.count || 10;
    const response = await generateContent({
      model: TEXT_MODEL,
      contents: { parts },
      config: {
        systemInstruction: learnerInstruction(`Mode: Flashcards. Generate ${count} cards.\nFront: the term or prompt in ${profile.studyLanguage}. Back: the meaning and a one-sentence explanation in ${language}.\nReturn JSON.`),
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              front: { type: Type.STRING },
              back: { type: Type.STRING },
            },
            required: ["front", "back"],
          },
        },
      },
    });
    return parseModelJson<Flashcard[]>(response.text, "flashcards");
  }

  if (mode === AppMode.ConceptMap) {
    const response = await generateContent({
      model: TEXT_MODEL,
      contents: { parts },
      config: {
        systemInstruction: learnerInstruction(`Mode: Concept Map. Generate nodes and edges for the main ideas.\nLabels should be understandable in ${language} and may include the ${profile.studyLanguage} term.\nReturn JSON.`),
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            nodes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  label: { type: Type.STRING },
                  type: { type: Type.STRING },
                  description: { type: Type.STRING },
                },
                required: ["id", "label", "type"],
              },
            },
            edges: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  source: { type: Type.STRING },
                  target: { type: Type.STRING },
                  label: { type: Type.STRING },
                },
                required: ["source", "target"],
              },
            },
          },
          required: ["nodes", "edges"],
        },
      },
    });
    return parseModelJson<ConceptMapData>(response.text, "concept map");
  }

  return "Invalid mode.";
};

export const chatWithShadowTutor = async (
  history: { role: string; parts: { text?: string; inlineData?: any }[] }[],
  message: string,
  language: TargetLanguage,
  files?: File[]
): Promise<string> => {
  const profile = getProfile();
  const chat = getAI().chats.create({
    model: TEXT_MODEL,
    config: {
      systemInstruction: learnerInstruction(`Reply in ${language}. Be concise. When a ${profile.studyLanguage} technical term appears, gloss it in ${language} the first time. Help the student understand the discipline, not just the words.`),
    },
    history,
  });

  const parts: any[] = [{ text: message }];
  if (files && files.length > 0) {
    parts.push(...await Promise.all(files.map((file) => fileToGenerativePart(file))));
  }
  try {
    const response = await chat.sendMessage({ message: parts });
    return response.text || "Gemini returned an empty reply.";
  } catch (error) {
    throw new Error(explainGeminiError(error));
  }
};

export const researchTopic = async (query: string, language: TargetLanguage): Promise<ResearchResult> => {
  const profile = getProfile();
  const response = await generateContent({
    model: TEXT_MODEL,
    contents: query,
    config: {
      systemInstruction: learnerInstruction(`Research assistant. Answer in ${language}. The student studies ${profile.program || "a degree"} taught in ${profile.studyLanguage}. Explain field-specific terms instead of giving a general overview. Cite sources.`),
      tools: [{ googleSearch: {} }],
    },
  });
  const text = response.text || "No results.";
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const sources = chunks
    .map((chunk: any) => (chunk.web ? { title: chunk.web.title, uri: chunk.web.uri } : null))
    .filter((source: any) => source !== null);
  const uniqueSources = Array.from(new Map(sources.map((item: any) => [item.uri, item])).values()) as { title: string; uri: string }[];
  return { text, sources: uniqueSources };
};

function asConfidence(value: unknown): Confidence {
  const normalized = String(value || "").toLowerCase();
  if (normalized === "high" || normalized === "medium" || normalized === "low") return normalized;
  return "medium";
}

function asJargonList(value: unknown): JargonTerm[] {
  const rows = Array.isArray(value)
    ? value
    : value && typeof value === "object" && Array.isArray((value as { terms?: unknown }).terms)
      ? (value as { terms: unknown[] }).terms
      : [];
  return rows
    .map((row) => {
      const item = row as Partial<JargonTerm>;
      const term = typeof item.term === "string" ? item.term.trim() : "";
      const meaning = typeof item.meaning === "string" ? item.meaning.trim() : "";
      if (!term || !meaning) return null;
      return {
        term,
        transliteration: typeof item.transliteration === "string" ? item.transliteration.trim() : "",
        meaning,
        explanation: typeof item.explanation === "string" ? item.explanation.trim() : "",
        sourceSentence: typeof item.sourceSentence === "string" ? item.sourceSentence.trim() : "",
        pageRef: typeof item.pageRef === "string" ? item.pageRef.trim() : "",
        confidence: asConfidence(item.confidence),
      };
    })
    .filter((item): item is JargonTerm => item !== null);
}

export const breakdownJargon = async (text: string, files: File[]): Promise<JargonTerm[]> => {
  const profile = getProfile();
  const parts: any[] = [];
  if (text.trim()) parts.push({ text });
  parts.push(...await Promise.all(files.map((file) => fileToGenerativePart(file))));
  if (parts.length === 0) throw new Error("Add a lecture PDF, a photo of a page, or paste the passage first.");

  parts.push({
    text: `Extract discipline-specific jargon for a ${profile.program || "degree"} student.\nStudy language: ${profile.studyLanguage}. Explain in ${profile.explanationLanguage}. Course: ${profile.currentCourse || profile.program}.\nInclude only terms a student who finished a general language course would still not understand: technical, anatomical, mathematical, or field-specific words and short phrases.\nSkip everyday words. If a page or slide number is visible, put it in pageRef. Set confidence to high when the source states the meaning, medium when you infer it, and low when you are unsure.`,
  });

  const response = await generateContent({
    model: TEXT_MODEL,
    contents: { parts },
    config: {
      systemInstruction: learnerInstruction("Return only the JSON array of jargon entries. Use an empty array if the source has no discipline-specific terms."),
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            term: { type: Type.STRING },
            transliteration: { type: Type.STRING },
            meaning: { type: Type.STRING },
            explanation: { type: Type.STRING },
            sourceSentence: { type: Type.STRING },
            pageRef: { type: Type.STRING },
            confidence: { type: Type.STRING },
          },
          required: ["term", "transliteration", "meaning", "explanation", "sourceSentence", "pageRef", "confidence"],
        },
      },
    },
  });

  return asJargonList(parseModelJson<unknown>(response.text, "jargon breakdown"));
};

export const translateLectureChunk = async (
  chunk: string,
  sourceLanguage: string,
  targetLanguage: string
): Promise<string> => {
  const profile = getProfile();
  const response = await generateContent({
    model: TEXT_MODEL,
    contents: chunk,
    config: {
      systemInstruction: learnerInstruction(`You translate a live lecture fragment as soon as it is stable.\nSource language: ${sourceLanguage}. Output language: ${targetLanguage}.\nProgram: ${profile.program || "unspecified"}. Course: ${profile.currentCourse || profile.program}.\nRules:\n- Output only the translation of this fragment. No preamble.\n- Keep the original order. Translate partial sentences faithfully.\n- The first time a discipline term appears in this fragment, keep the ${profile.studyLanguage} term and add a short ${targetLanguage} gloss in parentheses.\n- If the fragment is already in ${targetLanguage}, copy it and gloss any new jargon in parentheses.\n- Use the student glossary wording when a saved term appears.`),
    },
  });
  const translated = response.text?.trim();
  if (!translated) throw new Error("Gemini returned an empty translation for the latest lecture fragment.");
  return translated;
};

export const prepareReadingSession = async (textInput: string, files: File[], language: TargetLanguage = TargetLanguage.English): Promise<ReadingSessionData | null> => {
  const parts: any[] = [];
  if (textInput) parts.push({ text: textInput });
  parts.push(...await Promise.all(files.map((file) => fileToGenerativePart(file))));
  if (parts.length === 0) return null;

  const textResponse = await generateContent({
    model: TEXT_MODEL,
    contents: { parts },
    config: {
      systemInstruction: learnerInstruction(`You are a reading assistant. Extract the readable text from the input. The student will read it aloud in ${language}. Remove unnecessary formatting. Output ONLY the raw text.`),
    },
  });

  const extractedText = textResponse.text?.trim();
  if (!extractedText) throw new Error("No readable text was found in that file.");

  const wordsRaw = extractedText.split(/(\s+)/).filter((word) => word.trim().length > 0);
  const words = wordsRaw.map((word, index) => ({
    id: index,
    word,
    difficulty: "easy" as const,
    shouldHighlight: false,
    pronunciation: "",
    definition: "",
    translation: "",
  }));

  return {
    text: extractedText,
    words,
    level: "Intermediate",
    estimatedTime: `${Math.ceil(words.length / 200)} min`,
  };
};

export interface CoachingReport {
  summary: string;
  wordAnalysis: {
    word: string;
    correctPronunciation: string;
    definition: string;
    translation: string;
    tip: string;
  }[];
}

export const generateReadingCoaching = async (
  fullText: string,
  mispronouncedWords: string[],
  language: TargetLanguage
): Promise<CoachingReport | null> => {
  const profile = getProfile();
  const prompt = `
    The student read the following text in ${language}.

    TEXT: "${fullText.substring(0, 5000)}"

    MISPRONOUNCED/SKIPPED WORDS: ${mispronouncedWords.join(", ") || "none"}

    Provide a coaching report:
    1. A brief summary of the text in ${profile.explanationLanguage}.
    2. For each missed word that is discipline jargon, give the meaning in ${profile.explanationLanguage}, a pronunciation guide, and a tip.
    If nothing was missed, summarize the text and name the key jargon.
  `;

  const response = await generateContent({
    model: TEXT_MODEL,
    contents: prompt,
    config: {
      systemInstruction: learnerInstruction("You are an encouraging academic reading coach. Provide structured feedback about jargon and pronunciation, not general conversation."),
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          wordAnalysis: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                word: { type: Type.STRING },
                correctPronunciation: { type: Type.STRING },
                definition: { type: Type.STRING },
                translation: { type: Type.STRING },
                tip: { type: Type.STRING },
              },
              required: ["word", "correctPronunciation", "definition", "tip"],
            },
          },
        },
        required: ["summary", "wordAnalysis"],
      },
    },
  });
  return parseModelJson<CoachingReport>(response.text, "coaching report");
};

export const generateExamFeedback = async (transcript: ChatMessage[], language: TargetLanguage): Promise<ExamFeedback | null> => {
  if (transcript.length === 0) return null;
  const conversationText = transcript.map((message) => `${message.role.toUpperCase()}: ${message.content}`).join("\n\n");
  const response = await generateContent({
    model: TEXT_MODEL,
    contents: `Analyze this oral exam.\nTarget language: ${language}\n\n${conversationText}`,
    config: {
      systemInstruction: learnerInstruction("You are an academic examiner. Score how well the student handled discipline-specific terminology, not just fluency. Provide JSON feedback."),
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          score: { type: Type.INTEGER },
          strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
          weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
          suggestedTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
          summary: { type: Type.STRING },
        },
        required: ["score", "strengths", "weaknesses", "suggestedTopics", "summary"],
      },
    },
  });
  return parseModelJson<ExamFeedback>(response.text, "exam feedback");
};

export interface LiveSessionConfig {
  language: TargetLanguage;
  sourceLanguage?: string;
  mode: "tutor" | "lecture" | "read" | "exam";
  onStatusChange: (status: "connected" | "disconnected" | "error") => void;
  onTranscriptUpdate?: (original: string, translated: string) => void;
  onError?: (message: string) => void;
}

export class LiveSessionClient {
  private audioContext: AudioContext | null = null;
  private outputAudioContext: AudioContext | null = null;
  private inputSource: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private nextStartTime = 0;
  private sessionPromise: Promise<any> | null = null;
  private isConnected = false;

  private currentInputTranscript = "";
  private currentOutputTranscript = "";
  private fullTranscript: ChatMessage[] = [];
  public audioOutputEnabled = true;

  constructor(private config: LiveSessionConfig) {
    this.audioOutputEnabled = config.mode !== "lecture";
  }

  async connect(files: File[] = [], contextText: string = "") {
    try {
      this.fullTranscript = [];
      this.currentInputTranscript = "";
      this.currentOutputTranscript = "";

      let fileContext = contextText;
      for (const file of files) {
        if (file.type.includes("text") || file.type.includes("json") || file.name.endsWith(".txt")) {
          const text = await file.text();
          fileContext += `\nFile Content (${file.name}):\n${text.substring(0, 5000)}...\n`;
        }
      }

      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      this.outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)();

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (this.audioContext.state === "suspended") await this.audioContext.resume();
      if (this.outputAudioContext.state === "suspended") await this.outputAudioContext.resume();

      this.inputSource = this.audioContext.createMediaStreamSource(stream);
      this.processor = this.audioContext.createScriptProcessor(4096, 1, 1);

      const profile = getProfile();
      let systemInstruction = "";
      if (this.config.mode === "tutor") {
        systemInstruction = `You are MayaTutor, a multimodal academic teacher. Reply in ${this.config.language}.
Listen to audio questions. Respond concisely and gloss ${profile.studyLanguage} jargon in ${this.config.language}.
${fileContext ? "CONTEXT MATERIAL:\n" + fileContext : ""}`;
      } else if (this.config.mode === "read") {
        systemInstruction = `You are a silent reading listener. Target language: ${this.config.language}.
Your ONLY job is to transcribe what the user reads. Do NOT correct them. Do NOT speak. Just transcribe accurately.
The user is reading this text: "${fileContext.substring(0, 2000)}"`;
      } else if (this.config.mode === "exam") {
        systemInstruction = `You are an oral examiner for a ${profile.program || "degree"} course taught in ${profile.studyLanguage}.
Conduct the exam in ${this.config.language}. Ask one question at a time. After the student answers, give a short correction, then the next question.
If they miss a technical term, supply the study-language term and its meaning.`;
        if (fileContext) systemInstruction += `\nContext material:\n${fileContext}`;
      } else {
        const source = this.config.sourceLanguage || "the language being spoken";
        systemInstruction = `You are a silent lecture transcriber. The lecture is in ${source}.
Transcribe the speaker immediately and accurately in the original language.
Do not translate. Do not explain. Do not hold the turn to produce a long spoken answer.
If you must speak, use a single short acknowledgement so input transcription stays realtime.`;
      }

      systemInstruction = learnerInstruction(systemInstruction);
      if (systemInstruction.length > 28000) {
        systemInstruction = systemInstruction.substring(0, 28000) + "\n... [Truncated]";
      }

      this.sessionPromise = getAI().live.connect({
        model: LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } } },
          systemInstruction,
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            this.isConnected = true;
            this.config.onStatusChange("connected");
            if (this.processor && this.inputSource && this.audioContext) {
              this.processor.onaudioprocess = (event) => {
                const inputData = event.inputBuffer.getChannelData(0);
                const b64Data = encodePCM(inputData);
                if (this.sessionPromise) {
                  this.sessionPromise.then((session) => {
                    session.sendRealtimeInput({
                      media: { mimeType: `audio/pcm;rate=${this.audioContext?.sampleRate || 16000}`, data: b64Data },
                    });
                  });
                }
              };
              this.inputSource.connect(this.processor);
              this.processor.connect(this.audioContext.destination);
            }
          },
          onmessage: async (msg: LiveServerMessage) => {
            const inputTxt = msg.serverContent?.inputTranscription?.text;
            const outputTxt = msg.serverContent?.outputTranscription?.text;

            if (inputTxt) this.currentInputTranscript += inputTxt;
            if (outputTxt) this.currentOutputTranscript += outputTxt;

            if (this.config.onTranscriptUpdate && (inputTxt || outputTxt)) {
              this.config.onTranscriptUpdate(this.currentInputTranscript, this.currentOutputTranscript);
            }

            if (msg.serverContent?.turnComplete && this.config.mode !== "lecture" && this.config.mode !== "read") {
              const now = Date.now();
              if (this.currentInputTranscript.trim()) {
                this.fullTranscript.push({ id: `user-${now}`, role: "user", content: this.currentInputTranscript.trim(), timestamp: now });
              }
              if (this.currentOutputTranscript.trim()) {
                this.fullTranscript.push({ id: `model-${now}`, role: "model", content: this.currentOutputTranscript.trim(), timestamp: now + 1 });
              }
              this.currentInputTranscript = "";
              this.currentOutputTranscript = "";
            }

            const base64Audio = msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (base64Audio && this.outputAudioContext && this.audioOutputEnabled) {
              this.nextStartTime = Math.max(this.nextStartTime, this.outputAudioContext.currentTime);
              const audioBuffer = await decodeAudioData(base64Audio, this.outputAudioContext);
              const source = this.outputAudioContext.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(this.outputAudioContext.destination);
              source.start(this.nextStartTime);
              this.nextStartTime += audioBuffer.duration;
            }
          },
          onclose: () => {
            this.isConnected = false;
            this.config.onStatusChange("disconnected");
          },
          onerror: (err) => {
            console.error("Live API Error:", err);
            this.isConnected = false;
            this.config.onStatusChange("error");
            this.config.onError?.(explainGeminiError(err));
          },
        },
      });
    } catch (e) {
      console.error("Connection Error:", e);
      this.config.onStatusChange("error");
      this.config.onError?.(explainGeminiError(e));
    }
  }

  sendImageFrame(base64Data: string) {
    if (this.sessionPromise && this.isConnected) {
      this.sessionPromise.then((session) => {
        try {
          session.sendRealtimeInput({
            media: { mimeType: "image/jpeg", data: base64Data },
          });
        } catch (e) {
          console.error("Error sending frame", e);
        }
      });
    }
  }

  disconnect() {
    if (this.sessionPromise) this.sessionPromise.then((session) => session.close());
    if (this.inputSource) this.inputSource.disconnect();
    if (this.processor) this.processor.disconnect();
    if (this.audioContext) this.audioContext.close();
    if (this.outputAudioContext) this.outputAudioContext.close();
    this.sessionPromise = null;
    this.isConnected = false;
    this.config.onStatusChange("disconnected");
  }

  getTranscript(): ChatMessage[] { return this.fullTranscript; }
  getCurrentTranscript() { return { original: this.currentInputTranscript, translated: this.currentOutputTranscript }; }
  resetTranscript() { this.currentInputTranscript = ""; this.currentOutputTranscript = ""; this.fullTranscript = []; }
}
