export type Verdict = 'do' | 'sloth' | 'dump';

export interface Item {
  id: string;
  text: string;
  verdict: Verdict;
  minutes: number;
  why: string;
  /** a real task for a human, but not for today */
  later?: boolean;
  draft?: string;
  draftState: 'idle' | 'working' | 'done' | 'failed' | 'needs';
}

export interface Session {
  id: string;
  createdAt: number;
  items: Item[];
  model: string;
  pace: number;
  elapsedMs: number;
}

export interface Totals {
  sessions: number;
  items: number;
  sloth: number;
  dump: number;
  do: number;
  minutes: number;
}

export const BYLINE_1 = 'Built By Harish Kotra';
export const BYLINE_1_URL = 'harishkotra.me';
export const BYLINE_2 = 'Checkout my other builds';
export const BYLINE_2_URL = 'dailybuild.xyz';

/** Honest arithmetic: a sloth item counts its estimated human minutes, minus 2 minutes of review. */
export const REVIEW_MINUTES = 2;

export function reclaimedMinutes(items: Item[]): number {
  // only work that actually came back counts. a draft that failed, or that
  // needed something only you have, reclaimed nothing.
  const delivered = items.filter((i) => i.verdict === 'sloth' && i.draftState === 'done');
  const saved = delivered.reduce((sum, i) => sum + i.minutes, 0) - delivered.length * REVIEW_MINUTES;
  return Math.max(0, saved);
}

export function humanDuration(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h}h ${rest}m` : `${h}h`;
}
