export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy';

export interface SrsState {
  ease: number;
  interval: number;
  repetitions: number;
  due: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const AGAIN_DELAY_MS = 10 * 60 * 1000;

export function initialSrs(now = Date.now()): SrsState {
  return { ease: 2.5, interval: 0, repetitions: 0, due: now };
}

function clampEase(ease: number): number {
  return Math.max(1.3, Math.round(ease * 100) / 100);
}

/**
 * SM-2 with a short "again" delay so a missed term returns in the same session
 * and is due again in ten minutes if the student leaves.
 */
export function reviewCard(card: SrsState, grade: ReviewGrade, now = Date.now()): SrsState {
  let ease = card.ease;
  let repetitions = card.repetitions;
  let interval = card.interval;

  if (grade === 'again') {
    return {
      ease: clampEase(ease - 0.2),
      interval: 0,
      repetitions: 0,
      due: now + AGAIN_DELAY_MS,
    };
  }

  if (grade === 'hard') {
    ease = clampEase(ease - 0.15);
    interval = Math.max(1, Math.round((interval || 1) * 1.2));
    return { ease, interval, repetitions, due: now + interval * DAY_MS };
  }

  const quality = grade === 'easy' ? 5 : 4;
  if (repetitions <= 0) interval = grade === 'easy' ? 3 : 1;
  else if (repetitions === 1) interval = grade === 'easy' ? 7 : 6;
  else interval = Math.max(1, Math.round(interval * ease * (grade === 'easy' ? 1.3 : 1)));
  repetitions += 1;
  ease = clampEase(ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  return { ease, interval, repetitions, due: now + interval * DAY_MS };
}

export function formatInterval(intervalDays: number, grade: ReviewGrade): string {
  if (grade === 'again') return '10 min';
  if (intervalDays <= 0) return 'now';
  if (intervalDays === 1) return '1 day';
  return `${intervalDays} days`;
}
