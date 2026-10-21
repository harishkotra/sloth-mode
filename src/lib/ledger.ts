import { reclaimedMinutes, type Item, type Session, type Totals } from './types';

const KEY = 'sloth-mode.ledger.v1';

export function loadSessions(): Session[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Session[]) : [];
  } catch {
    return [];
  }
}

export function saveSession(session: Session): Session[] {
  // a resumed session keeps its id, so it replaces itself instead of double counting
  const rest = loadSessions().filter((s) => s.id !== session.id);
  const sessions = [session, ...rest].slice(0, 60);
  try {
    localStorage.setItem(KEY, JSON.stringify(sessions));
  } catch {
    /* quota, private mode, never mind */
  }
  return sessions;
}

export function clearLedger(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function totals(sessions: Session[]): Totals {
  const items = sessions.flatMap((s) => s.items);
  return {
    sessions: sessions.length,
    items: items.length,
    sloth: items.filter((i) => i.verdict === 'sloth').length,
    dump: items.filter((i) => i.verdict === 'dump').length,
    do: items.filter((i) => i.verdict === 'do').length,
    minutes: reclaimedMinutes(items),
  };
}

export function thisWeek(sessions: Session[]): Session[] {
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  return sessions.filter((s) => s.createdAt >= cutoff);
}

export function census(items: Item[]): { do: Item[]; sloth: Item[]; dump: Item[] } {
  return {
    do: items.filter((i) => i.verdict === 'do'),
    sloth: items.filter((i) => i.verdict === 'sloth'),
    dump: items.filter((i) => i.verdict === 'dump'),
  };
}
