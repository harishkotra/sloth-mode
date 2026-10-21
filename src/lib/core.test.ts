import { beforeEach, describe, expect, it } from 'vitest';
import { cleanDraft, needsFrom, splitDump } from './triage';
import { loadSessions, saveSession, totals } from './ledger';
import { humanDuration, reclaimedMinutes, type Item, type Session } from './types';

// the ledger is browser shaped, so give node a tiny one
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  } as Storage;
});

const item = (over: Partial<Item>): Item => ({
  id: 'x',
  text: 'thing',
  verdict: 'sloth',
  minutes: 20,
  why: 'because',
  draftState: 'done',
  ...over,
});

describe('reclaimedMinutes', () => {
  it('subtracts two minutes of review per delivered draft', () => {
    expect(reclaimedMinutes([item({ minutes: 20 }), item({ minutes: 10 })])).toBe(26);
  });

  it('does not count work that failed or needed input', () => {
    const items = [
      item({ minutes: 20 }),
      item({ minutes: 60, draftState: 'failed' }),
      item({ minutes: 90, draftState: 'needs' }),
      item({ minutes: 45, draftState: 'idle' }),
    ];
    expect(reclaimedMinutes(items)).toBe(18);
  });

  it('never counts dropped or human tasks', () => {
    const items = [item({ verdict: 'dump', minutes: 60 }), item({ verdict: 'do', minutes: 60 })];
    expect(reclaimedMinutes(items)).toBe(0);
  });

  it('clamps to zero for tiny drafts', () => {
    expect(reclaimedMinutes([item({ minutes: 1 })])).toBe(0);
  });
});

describe('humanDuration', () => {
  it('formats minutes and hours', () => {
    expect(humanDuration(45)).toBe('45m');
    expect(humanDuration(120)).toBe('2h');
    expect(humanDuration(211)).toBe('3h 31m');
  });
});

describe('splitDump', () => {
  it('strips bullets, numbers, blanks, and caps at 24', () => {
    const raw = '- one\n\n2. two\n   three  \n';
    expect(splitDump(raw)).toEqual(['one', 'two', 'three']);
    expect(splitDump(Array.from({ length: 40 }, (_, i) => `task ${i}`).join('\n'))).toHaveLength(24);
  });
});

describe('cleanDraft', () => {
  it('removes an announced opening line', () => {
    expect(cleanDraft('Here is the script.\n\nHello, I would like to book.')).toBe('Hello, I would like to book.');
  });

  it('removes a quoted announcement too', () => {
    expect(cleanDraft('"Here is your draft:"\nHi Priya,')).toBe('Hi Priya,');
  });

  it('keeps a real first line', () => {
    expect(cleanDraft('Hi Priya,\n\nAbout the invoice.')).toBe('Hi Priya,\n\nAbout the invoice.');
  });

  it('drops separator rules and excess blank lines', () => {
    expect(cleanDraft('Hello\n\n\n---\n\nworld')).toBe('Hello\n\nworld');
  });
});

describe('needsFrom', () => {
  it('reads the refusal', () => {
    expect(needsFrom('NEEDS: the contract PDF')).toBe('the contract PDF');
    expect(needsFrom('needs: my current resume.')).toBe('my current resume');
  });

  it('ignores normal drafts', () => {
    expect(needsFrom('Hi Priya, here is the reply.')).toBeNull();
  });
});

describe('ledger', () => {
  const session = (id: string, over: Partial<Session> = {}): Session => ({
    id,
    createdAt: Date.now(),
    items: [item({ id: 'a', minutes: 30 })],
    model: 'gemma3:4b',
    pace: 9,
    elapsedMs: 1000,
    ...over,
  });

  it('keeps one copy of a session that was resumed under the same id', () => {
    saveSession(session('session-1'));
    saveSession(session('session-1', { elapsedMs: 2000 }));
    const saved = loadSessions();
    expect(saved).toHaveLength(1);
    expect(saved[0].elapsedMs).toBe(2000);
  });

  it('adds a genuinely new session', () => {
    saveSession(session('session-1'));
    saveSession(session('session-2'));
    expect(loadSessions()).toHaveLength(2);
  });

  it('does not double count reclaimed minutes after a resume', () => {
    saveSession(session('session-1'));
    saveSession(session('session-1'));
    expect(totals(loadSessions()).minutes).toBe(28);
  });
});
