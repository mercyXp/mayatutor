
import React from 'react';

export const Skeleton = ({ className }: { className?: string }) => (
  <div className={`animate-pulse bg-gray-200 dark:bg-gray-700 rounded ${className}`} />
);

export const TextSkeleton = () => (
  <div className="w-full animate-in fade-in duration-500">
    <Skeleton className="h-8 w-3/4 mb-6" />
    <div className="space-y-3">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-[92%]" />
      <Skeleton className="h-4 w-[98%]" />
      <Skeleton className="h-4 w-[85%]" />
    </div>
    <div className="space-y-3 mt-8">
      <Skeleton className="h-6 w-1/3 mb-4" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-[90%]" />
      <Skeleton className="h-4 w-[95%]" />
    </div>
  </div>
);

export const CardSkeleton = () => (
  <div className="flex flex-col items-center justify-center space-y-8 py-8 w-full animate-in fade-in duration-500">
     <div className="w-full max-w-2xl h-96 rounded-2xl bg-gray-50 dark:bg-gray-800 animate-pulse border-2 border-gray-200 dark:border-gray-700 p-8 flex flex-col items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/20 to-transparent animate-shimmer" style={{ backgroundSize: '200% 100%' }}></div>
        <div className="w-16 h-16 bg-gray-200 dark:bg-gray-700 rounded-full mb-8"></div>
        <Skeleton className="h-8 w-2/3 mb-4 rounded-lg" />
        <Skeleton className="h-4 w-1/2 rounded" />
     </div>
     <div className="flex items-center space-x-8 opacity-50">
        <div className="w-12 h-12 rounded-full bg-gray-200 dark:bg-gray-700"></div>
        <Skeleton className="h-4 w-16" />
        <div className="w-12 h-12 rounded-full bg-gray-200 dark:bg-gray-700"></div>
     </div>
  </div>
);

export const QuizSkeleton = () => (
  <div className="space-y-8 w-full animate-in fade-in duration-500">
    <div className="flex justify-between items-end mb-6">
       <div className="space-y-2">
         <Skeleton className="h-3 w-20" />
         <Skeleton className="h-8 w-32" />
       </div>
       <Skeleton className="h-10 w-16 rounded-full" />
    </div>
    <Skeleton className="h-3 w-full rounded-full mb-8" />
    
    {[1, 2].map((i) => (
      <div key={i} className="border-b border-gray-100 dark:border-gray-700 pb-10 last:border-0">
        <Skeleton className="h-6 w-3/4 mb-6" />
        <div className="space-y-3">
          <Skeleton className="h-14 w-full rounded-lg" />
          <Skeleton className="h-14 w-full rounded-lg" />
          <Skeleton className="h-14 w-full rounded-lg" />
        </div>
      </div>
    ))}
  </div>
);

export const AnalyzingLoader = () => (
  <div className="flex flex-col items-center justify-center py-12 space-y-6">
    <div className="relative w-24 h-24">
      <div className="absolute inset-0 border-4 border-gray-200 dark:border-gray-700 rounded-full"></div>
      <div className="absolute inset-0 border-4 border-primary-500 rounded-full border-t-transparent animate-spin"></div>
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="w-2 h-2 bg-primary-500 rounded-full animate-ping"></div>
      </div>
    </div>
    <div className="text-center space-y-2">
      <h3 className="text-lg font-bold text-gray-900 dark:text-white animate-pulse">Analyzing Content...</h3>
      <p className="text-sm text-gray-500">Detecting language, extracting text, and preparing your session.</p>
    </div>
    <div className="flex space-x-1">
      <div className="w-12 h-1 bg-primary-200 rounded-full overflow-hidden">
        <div className="h-full bg-primary-500 animate-progress origin-left"></div>
      </div>
      <div className="w-12 h-1 bg-primary-200 rounded-full overflow-hidden">
        <div className="h-full bg-primary-500 animate-progress origin-left" style={{ animationDelay: '0.2s' }}></div>
      </div>
      <div className="w-12 h-1 bg-primary-200 rounded-full overflow-hidden">
        <div className="h-full bg-primary-500 animate-progress origin-left" style={{ animationDelay: '0.4s' }}></div>
      </div>
    </div>
  </div>
);
