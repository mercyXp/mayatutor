import { LearnerProfile, TargetLanguage } from '../types';

const STORAGE_KEY = 'mayatutor.profile.v1';

export const defaultProfile: LearnerProfile = {
  studyLanguage: TargetLanguage.Russian,
  explanationLanguage: TargetLanguage.English,
  program: 'Medicine',
  year: '1',
  currentCourse: 'Medicine',
  onboarded: false,
};

const listeners = new Set<(profile: LearnerProfile) => void>();
let profile = readProfile();

function canUseStorage(): boolean {
  return typeof localStorage !== 'undefined';
}

function readProfile(): LearnerProfile {
  if (!canUseStorage()) return { ...defaultProfile };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...defaultProfile };
    const parsed = JSON.parse(raw) as Partial<LearnerProfile>;
    const studyLanguage = Object.values(TargetLanguage).includes(parsed.studyLanguage as TargetLanguage)
      ? (parsed.studyLanguage as TargetLanguage)
      : defaultProfile.studyLanguage;
    const explanationLanguage = Object.values(TargetLanguage).includes(parsed.explanationLanguage as TargetLanguage)
      ? (parsed.explanationLanguage as TargetLanguage)
      : defaultProfile.explanationLanguage;
    return {
      ...defaultProfile,
      ...parsed,
      studyLanguage,
      explanationLanguage,
      program: typeof parsed.program === 'string' ? parsed.program : defaultProfile.program,
      year: typeof parsed.year === 'string' ? parsed.year : defaultProfile.year,
      currentCourse: typeof parsed.currentCourse === 'string' ? parsed.currentCourse : defaultProfile.currentCourse,
      onboarded: Boolean(parsed.onboarded),
    };
  } catch {
    return { ...defaultProfile };
  }
}

export function getProfile(): LearnerProfile {
  return profile;
}

export function updateProfile(patch: Partial<LearnerProfile>): LearnerProfile {
  profile = { ...profile, ...patch };
  if (canUseStorage()) localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  listeners.forEach((listener) => listener(profile));
  return profile;
}

export function subscribeProfile(listener: (profile: LearnerProfile) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function describeProfile(value: LearnerProfile = profile): string {
  return [
    `Study language: ${value.studyLanguage}`,
    `Explanation language: ${value.explanationLanguage}`,
    `Program: ${value.program || 'unspecified'}`,
    `Year: ${value.year || 'unspecified'}`,
    `Current course: ${value.currentCourse || value.program || 'unspecified'}`,
  ].join('\n');
}
