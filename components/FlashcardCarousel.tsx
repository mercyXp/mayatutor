
import React, { useState } from 'react';
import { Flashcard } from '../types';
import { playTextToSpeech } from '../services/gemini';
import { Icons } from './Icons';

interface FlashcardCarouselProps {
  cards: Flashcard[];
  onClose?: () => void; // Optional close handler for modal usage
}

const FlashcardCarousel: React.FC<FlashcardCarouselProps> = ({ cards, onClose }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);

  // Minimum swipe distance (in px) 
  const minSwipeDistance = 50;

  const onTouchStart = (e: React.TouchEvent) => {
    setTouchEnd(null); // Reset touch end
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e: React.TouchEvent) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;

    if (isLeftSwipe && currentIndex < cards.length - 1) {
      handleNext();
    }
    if (isRightSwipe && currentIndex > 0) {
      handlePrev();
    }
  };

  // Vibrant gradient themes for cards
  const cardThemes = [
    'bg-gradient-to-br from-blue-500 to-indigo-600',
    'bg-gradient-to-br from-emerald-500 to-teal-600',
    'bg-gradient-to-br from-orange-500 to-pink-600',
    'bg-gradient-to-br from-purple-600 to-indigo-600',
    'bg-gradient-to-br from-cyan-500 to-blue-600',
    'bg-gradient-to-br from-rose-500 to-red-600',
    'bg-gradient-to-br from-amber-400 to-orange-500',
    'bg-gradient-to-br from-lime-600 to-green-700',
    'bg-gradient-to-br from-violet-600 to-fuchsia-600',
    'bg-gradient-to-br from-teal-500 to-emerald-600',
  ];

  const handleNext = () => {
    setFlipped(false);
    setTimeout(() => {
        if (currentIndex < cards.length - 1) setCurrentIndex(prev => prev + 1);
    }, 200);
  };

  const handlePrev = () => {
    setFlipped(false);
    setTimeout(() => {
        if (currentIndex > 0) setCurrentIndex(prev => prev - 1);
    }, 200);
  };

  if (!cards || cards.length === 0) return null;

  const currentCard = cards[currentIndex];
  const currentTheme = cardThemes[currentIndex % cardThemes.length];

  return (
    <div className="flex flex-col items-center justify-center space-y-8 py-8 relative">
      {onClose && (
        <button 
          onClick={onClose}
          className="absolute top-0 right-0 p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
        >
          <Icons.X className="w-6 h-6" />
        </button>
      )}

      <div className="flex items-center justify-between w-full max-w-2xl px-2">
         <h3 className="text-lg font-semibold text-gray-700 dark:text-gray-300">
           Reviewing Terms
         </h3>
         <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
           Swipe left/right to navigate
         </span>
      </div>

      <div 
        className="relative w-full max-w-2xl h-96 perspective-1000 cursor-pointer"
        onClick={() => setFlipped(!flipped)}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
         <div className={`relative w-full h-full transition-transform duration-500 transform-style-3d ${flipped ? 'rotate-y-180' : ''}`}>
            {/* Front */}
            <div className={`absolute w-full h-full rounded-2xl p-8 flex flex-col items-center justify-center text-center backface-hidden shadow-xl border-2 border-white/20 ${currentTheme}`}>
               <div 
                 className="absolute top-4 right-4 p-2 bg-white/20 rounded-full hover:bg-white/30 transition-colors z-10 cursor-pointer backdrop-blur-sm"
                 onClick={(e) => {
                   e.stopPropagation();
                   playTextToSpeech(currentCard.front);
                 }}
               >
                 <Icons.Volume className="w-6 h-6 text-white" />
               </div>
               <h3 className="text-3xl font-bold text-white leading-snug drop-shadow-sm select-none">{currentCard.front}</h3>
               <p className="absolute bottom-6 text-sm text-white/80 uppercase tracking-widest font-semibold">Tap to Flip</p>
            </div>

            {/* Back */}
            <div className={`absolute w-full h-full rounded-2xl p-8 flex flex-col items-center justify-center text-center rotate-y-180 backface-hidden shadow-xl border-2 border-white/20 bg-white dark:bg-gray-800`}>
                <div 
                 className="absolute top-4 right-4 p-2 bg-gray-100 dark:bg-gray-700 rounded-full hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors z-10"
                 onClick={(e) => {
                   e.stopPropagation();
                   playTextToSpeech(currentCard.back);
                 }}
               >
                 <Icons.Volume className="w-6 h-6 text-gray-800 dark:text-white" />
               </div>
               <p className="text-xl text-gray-800 dark:text-gray-200 leading-relaxed overflow-y-auto max-h-full scrollbar-hide select-none">
                 {currentCard.back}
               </p>
            </div>
         </div>
      </div>

      <div className="flex items-center space-x-8">
        <button 
          onClick={handlePrev} 
          disabled={currentIndex === 0}
          className="p-4 rounded-full bg-white dark:bg-gray-800 shadow-md border border-gray-200 dark:border-gray-700 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-gray-700 transition-all transform hover:scale-105"
        >
          <Icons.ArrowLeft className="w-6 h-6 text-gray-700 dark:text-gray-200" />
        </button>

        <span className="text-lg font-medium text-gray-600 dark:text-gray-400">
          {currentIndex + 1} / {cards.length}
        </span>

        <button 
          onClick={handleNext} 
          disabled={currentIndex === cards.length - 1}
          className="p-4 rounded-full bg-white dark:bg-gray-800 shadow-md border border-gray-200 dark:border-gray-700 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-gray-700 transition-all transform hover:scale-105"
        >
          <Icons.ArrowRight className="w-6 h-6 text-gray-700 dark:text-gray-200" />
        </button>
      </div>
    </div>
  );
};

export default FlashcardCarousel;
