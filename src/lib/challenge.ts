import dailyChallengesRaw from '../data/dailyChallenges.json';
import { ChallengeProgress, DailyChallengeItem } from '../types';
import { getTodayKey, readStorage, STORAGE_KEYS, writeStorage } from './storage';

export const DAILY_CHALLENGES = dailyChallengesRaw as DailyChallengeItem[];

/**
 * Strip Arabic diacritics and unify letter variants for forgiving instant search.
 */
export function normalizeArabic(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // diacritics & tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .trim();
}

export function getDayIndex(date: Date = new Date()): number {
  const start = new Date(date.getFullYear(), 0, 0);
  return Math.floor((date.getTime() - start.getTime()) / 86400000);
}

export function getDateKeyOffset(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getTodayChallenge(): DailyChallengeItem {
  const idx = getDayIndex() % DAILY_CHALLENGES.length;
  return DAILY_CHALLENGES[idx];
}

export function readChallengeProgress(): ChallengeProgress {
  const raw = readStorage<ChallengeProgress | null>(STORAGE_KEYS.challengeProgress, null);
  if (!raw || !Array.isArray(raw.completedDates)) {
    return { completedDates: [], bestStreak: 0 };
  }
  return {
    completedDates: Array.from(new Set(raw.completedDates)),
    bestStreak: Number(raw.bestStreak) || 0,
  };
}

/**
 * Calculate consecutive-day streak ending today (or yesterday if today isn't completed yet).
 */
export function computeCurrentStreak(completedDates: string[]): number {
  const set = new Set(completedDates);
  const today = getTodayKey();
  let offset = set.has(today) ? 0 : 1;
  let streak = 0;
  while (set.has(getDateKeyOffset(offset))) {
    streak += 1;
    offset += 1;
  }
  return streak;
}

export function computeLongestStreak(completedDates: string[]): number {
  if (!completedDates.length) return 0;
  const sorted = Array.from(new Set(completedDates)).sort();
  let best = 1;
  let current = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(`${sorted[i - 1]}T12:00:00`);
    const curr = new Date(`${sorted[i]}T12:00:00`);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
    if (diffDays === 1) {
      current += 1;
      if (current > best) best = current;
    } else if (diffDays > 1) {
      current = 1;
    }
  }
  return best;
}

export function toggleTodayChallengeCompletion(): ChallengeProgress {
  const today = getTodayKey();
  const prev = readChallengeProgress();
  const exists = prev.completedDates.includes(today);
  const nextDates = exists
    ? prev.completedDates.filter((d) => d !== today)
    : [...prev.completedDates, today];
  const longest = computeLongestStreak(nextDates);
  const next: ChallengeProgress = {
    completedDates: nextDates,
    bestStreak: Math.max(prev.bestStreak, longest),
  };
  writeStorage(STORAGE_KEYS.challengeProgress, next);
  return next;
}
