
import React from 'react';

interface LinearProgressProps {
  progress: number;
  label?: string;
  className?: string;
}

export const LinearProgress: React.FC<LinearProgressProps> = ({ 
  progress, 
  label = "Uploading...",
  className = "" 
}) => {
  return (
    <div className={`w-full max-w-sm bg-white dark:bg-gray-800 rounded-xl shadow-xl border border-gray-100 dark:border-gray-700 p-5 animate-in fade-in zoom-in-95 duration-200 ${className}`}>
      <div className="flex justify-between items-end mb-3">
        <span className="text-sm font-medium text-gray-600 dark:text-gray-300">{label}</span>
        <span className="text-lg font-bold text-gray-900 dark:text-white">{Math.round(progress)}%</span>
      </div>
      <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-2.5 overflow-hidden">
        <div 
          className="bg-gray-900 dark:bg-white h-full rounded-full transition-all duration-300 ease-out" 
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
};
