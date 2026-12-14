import React, { useState } from 'react';
import { TargetLanguage } from '../types';
import { pronounce } from '../lib/speech';
import { Icons } from './Icons';

export function SpeakButton({
  text,
  language,
  label,
}: {
  text: string;
  language: TargetLanguage;
  label: string;
}) {
  const [failed, setFailed] = useState(false);

  const onClick = async () => {
    setFailed(false);
    const result = await pronounce(text, language);
    setFailed(result === 'failed');
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={failed ? 'Audio could not play. Check the API key or browser voices.' : label}
      className="inline-flex items-center justify-center rounded-full p-1.5 text-primary-700 hover:bg-primary-50 dark:text-primary-300 dark:hover:bg-gray-700"
    >
      <Icons.Volume className="h-4 w-4" />
    </button>
  );
}
