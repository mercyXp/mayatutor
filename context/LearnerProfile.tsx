import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { LearnerProfile } from '../types';
import { getProfile, subscribeProfile, updateProfile } from '../lib/profileStore';

interface LearnerProfileContextValue {
  profile: LearnerProfile;
  updateProfile: (patch: Partial<LearnerProfile>) => void;
}

const LearnerProfileContext = createContext<LearnerProfileContextValue | null>(null);

export function LearnerProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<LearnerProfile>(() => getProfile());

  useEffect(() => subscribeProfile(setProfile), []);

  const value = useMemo(
    () => ({
      profile,
      updateProfile: (patch: Partial<LearnerProfile>) => updateProfile(patch),
    }),
    [profile]
  );

  return <LearnerProfileContext.Provider value={value}>{children}</LearnerProfileContext.Provider>;
}

export function useLearnerProfile(): LearnerProfileContextValue {
  const value = useContext(LearnerProfileContext);
  if (!value) throw new Error('useLearnerProfile must be used within LearnerProfileProvider');
  return value;
}
