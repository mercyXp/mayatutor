
export enum AppMode {
  Translation = 'translation',
  Summary = 'summary',
  Quiz = 'quiz',
  Flashcards = 'flashcards',
  ConceptMap = 'conceptmap', // New YouLearn-style feature
}

export enum ShadowTutorMode {
  Chat = 'chat',
  Live = 'live',
}

export enum TargetLanguage {
  English = 'English',
  Mandarin = 'Mandarin',
  Hindi = 'Hindi',
  Spanish = 'Spanish',
  Arabic = 'Arabic',
  French = 'French',
  Bengali = 'Bengali',
  Portuguese = 'Portuguese',
  Russian = 'Russian',
  Urdu = 'Urdu',
  Indonesian = 'Indonesian',
  German = 'German',
  Japanese = 'Japanese',
  NigerianPidgin = 'Nigerian Pidgin',
  Marathi = 'Marathi',
  Telugu = 'Telugu',
  Swahili = 'Swahili',
  Korean = 'Korean',
  Italian = 'Italian',
  Turkish = 'Turkish',
  Vietnamese = 'Vietnamese',
}

export enum Tab {
  LearningStream = 'stream',
  ShadowTutor = 'shadow',
  RecordLecture = 'record',
  ReadMode = 'read',
  Research = 'research',
  ExamPrep = 'exam',
  Jargon = 'jargon',
  Glossary = 'glossary',
  Review = 'review',
  Profile = 'profile',
}

export interface Flashcard {
  front: string;
  back: string;
}

export interface QuizQuestion {
  id: number;
  type: string;
  question: string;
  options?: string[]; // Optional for non-MCQ
  correctAnswer: string;
  explanation: string;
}

// Concept Map Types
export interface ConceptNode {
  id: string;
  label: string;
  type: 'main' | 'sub' | 'detail';
  description?: string;
}

export interface ConceptEdge {
  source: string;
  target: string;
  label?: string;
}

export interface ConceptMapData {
  nodes: ConceptNode[];
  edges: ConceptEdge[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  content: string;
  timestamp: number;
  attachments?: { mimeType: string; data: string }[];
}

export interface SavedSession {
  id: string;
  timestamp: number;
  duration: number; // in seconds
  language: TargetLanguage;
  transcript: ChatMessage[];
  files: { name: string; type: string }[];
  feedback?: ExamFeedback; // Optional feedback for exams
}

export interface ExamFeedback {
  score: number;
  strengths: string[];
  weaknesses: string[];
  suggestedTopics: string[];
  summary: string;
}

export interface ResearchResult {
  text: string;
  sources: { title: string; uri: string }[];
}

export interface LearningContent {
  raw: string;
  processed?: string | Flashcard[] | QuizQuestion[] | ConceptMapData;
  mode: AppMode;
}

// New Settings Interfaces
export interface FlashcardSettings {
  count: number;
}

export enum TranslationType {
  Detailed = 'detailed',
  SpecificPage = 'specific_page'
}

export interface TranslationSettings {
  type: TranslationType;
  pageNumber?: string;
}

export enum QuizType {
  MCQ = 'Multiple Choice',
  OneWord = 'One Word Answer',
  FillBlanks = 'Fill in the Blanks',
  Explain = 'Describe/Explain',
  Solve = 'Solve/Deduct/Prove',
  Definition = 'Definition',
}

export enum QuizDifficulty {
  Easy = 'Easy',
  Medium = 'Medium',
  Hard = 'Hard',
}

export interface QuizSettings {
  types: QuizType[];
  count: number;
  difficulty: QuizDifficulty;
}

// READ MODE INTERFACES
export interface ReadingWord {
  id: number;
  word: string;
  difficulty: 'easy' | 'medium' | 'hard' | 'critical';
  shouldHighlight: boolean;
  pronunciation?: string;
  definition?: string;
  translation?: string; // Added field
}

export interface ReadingSessionData {
  text: string;
  words: ReadingWord[];
  level: string;
  estimatedTime: string;
}

export type Confidence = 'high' | 'medium' | 'low';

export interface JargonTerm {
  term: string;
  transliteration: string;
  meaning: string;
  explanation: string;
  sourceSentence: string;
  pageRef: string;
  confidence: Confidence;
}

export interface GlossaryTerm extends JargonTerm {
  id: string;
  course: string;
  verified: boolean;
  createdAt: number;
  updatedAt: number;
  ease: number;
  interval: number;
  repetitions: number;
  due: number;
}

export interface LearnerProfile {
  studyLanguage: TargetLanguage;
  explanationLanguage: TargetLanguage;
  program: string;
  year: string;
  currentCourse: string;
  onboarded: boolean;
}

export interface ReadingFeedback {
  wordId?: number;
  status: 'incorrect' | 'correct' | 'partial';
  feedback: {
    type: 'pronunciation' | 'vocabulary' | 'skip' | 'pace' | 'celebration';
    message: string;
    correct?: string;
    student?: string;
    tip?: string;
    definition?: string;
    dailyExample?: string;
    academicExample?: string;
    streak?: number;
  };
  action: 'pause' | 'continue';
  celebrateIfCorrect?: boolean;
}
