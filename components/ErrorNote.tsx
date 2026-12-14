import React from 'react';
import { Icons } from './Icons';

export function ErrorNote({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
      <Icons.Alert className="mt-0.5 h-4 w-4 shrink-0" />
      <p className="flex-1 leading-relaxed">{message}</p>
      {onDismiss ? (
        <button type="button" onClick={onDismiss} className="rounded p-1 text-red-500 hover:bg-red-100 dark:hover:bg-red-900/40" aria-label="Dismiss error">
          <Icons.X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}
