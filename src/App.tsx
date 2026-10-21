import { useEffect, useRef, useState } from 'react';
import Sloth from './components/Sloth';
import DumpView from './components/DumpView';
import CrawlView from './components/CrawlView';
import MorningCard from './components/MorningCard';
import Settings from './components/Settings';
import { cleanDraft, draftStream, needsFrom, splitDump, triage } from './lib/triage';
import { loadConfig, paced, type LlmConfig } from './lib/llm';
import { loadSessions, saveSession, thisWeek, totals } from './lib/ledger';
import { downloadCard } from './lib/card';
import {
  BYLINE_1,
  BYLINE_1_URL,
  BYLINE_2,
  BYLINE_2_URL,
  humanDuration,
  type Item,
  type Session,
} from './lib/types';

type Phase = 'dump' | 'crawl' | 'card';

const CURRENT_KEY = 'sloth-mode.current.v1';

function loadCurrent(): Session | null {
  try {
    const raw = localStorage.getItem(CURRENT_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [phase, setPhase] = useState<Phase>(() => (loadCurrent() ? 'card' : 'dump'));
  const [items, setItems] = useState<Item[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [liveDraft, setLiveDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [session, setSession] = useState<Session | null>(() => loadCurrent());
  const [sessions, setSessions] = useState<Session[]>(() => loadSessions());
  const [cfg, setCfg] = useState<LlmConfig>(() => loadConfig());
  const [showSettings, setShowSettings] = useState(false);
  const [recorded, setRecorded] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const startedAtRef = useRef<number>(0);
  /** A session can be resumed, so its identity and its clock have to survive the stop. */
  const runCtxRef = useRef<{ createdAt: number; priorElapsed: number }>({ createdAt: 0, priorElapsed: 0 });

  const week = totals(thisWeek(sessions)).minutes;

  useEffect(() => () => abortRef.current?.abort(), []);

  const finish = (finalItems: Item[]) => {
    const ctx = runCtxRef.current;
    const createdAt = ctx.createdAt || Date.now();
    const finished: Session = {
      id: `session-${createdAt}`,
      createdAt,
      items: finalItems,
      model: cfg.model || 'local model',
      pace: cfg.pace,
      elapsedMs: ctx.priorElapsed + (Date.now() - startedAtRef.current),
    };
    setSession(finished);
    setRecorded(false);
    try {
      localStorage.setItem(CURRENT_KEY, JSON.stringify(finished));
    } catch {
      /* ignore */
    }
    setSessions(saveSession(finished));
    setBusy(false);
    setCurrentId(null);
    setLiveDraft('');
    setPhase('card');
  };

  /**
   * Drafts every sloth item that has not been delivered yet, in place.
   * A fresh run and a resume both come through here, so a stopped pile can be
   * finished later without re-sorting it or paying for the triage twice.
   */
  const draftPending = async (base: Item[], controller: AbortController) => {
    let working = base.map((i) =>
      i.verdict === 'sloth' && i.draftState !== 'done' && i.draftState !== 'needs'
        ? { ...i, draftState: 'idle' as const }
        : i,
    );
    setItems(working);

    for (const item of working.filter((i) => i.verdict === 'sloth' && i.draftState === 'idle')) {
      if (controller.signal.aborted) break;

      setCurrentId(item.id);
      setLiveDraft('');
      working = working.map((i) => (i.id === item.id ? { ...i, draftState: 'working' as const } : i));
      setItems(working);

      let text = '';
      let delivered = false;
      // a small local model drops a stream now and then. one quiet retry.
      for (let attempt = 0; attempt < 2 && !delivered; attempt += 1) {
        try {
          text = '';
          for await (const chunk of paced(draftStream(cfg, item, controller.signal), cfg.pace)) {
            text += chunk;
            setLiveDraft(text);
          }
          delivered = true;
        } catch {
          if (controller.signal.aborted) break;
          if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 900));
        }
      }

      if (controller.signal.aborted) break;
      working = working.map((i) => {
        if (i.id !== item.id) return i;
        if (!delivered) return { ...i, draftState: 'failed' as const };
        const cleaned = cleanDraft(text);
        const need = needsFrom(cleaned);
        return need
          ? { ...i, draft: need, draftState: 'needs' as const }
          : { ...i, draft: cleaned, draftState: 'done' as const };
      });
      setItems(working);
    }

    return working;
  };

  const run = async (raw: string) => {
    const texts = splitDump(raw);
    if (!texts.length) return;

    setError('');
    setBusy(true);
    setPhase('crawl');
    setItems([]);
    setLiveDraft('');
    startedAtRef.current = Date.now();
    runCtxRef.current = { createdAt: startedAtRef.current, priorElapsed: 0 };

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const triaged = await triage(cfg, texts, controller.signal);
      const finalItems = await draftPending(triaged.items, controller);
      finish(finalItems);
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(String(err instanceof Error ? err.message : err));
      setBusy(false);
      setPhase('dump');
    }
  };

  /** Picks a stopped or partly failed session back up without sorting the pile again. */
  const resume = async () => {
    if (!session) return;
    setError('');
    setBusy(true);
    setPhase('crawl');
    setLiveDraft('');
    startedAtRef.current = Date.now();
    runCtxRef.current = { createdAt: session.createdAt, priorElapsed: session.elapsedMs };

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const finalItems = await draftPending(session.items, controller);
      finish(finalItems);
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(String(err instanceof Error ? err.message : err));
      setBusy(false);
      setPhase('card');
    }
  };

  const loadDemo = async () => {
    setError('');
    try {
      const res = await fetch('/demo-session.json');
      if (!res.ok) throw new Error('no recorded session in this build');
      const data = await res.json();
      const demo = (Array.isArray(data) ? data[0] : data) as Session;
      if (!demo?.items?.length) throw new Error('the recorded session is empty');
      setSession(demo);
      setItems(demo.items);
      setRecorded(true);
      setPhase('card');
    } catch (err) {
      setError(String(err instanceof Error ? err.message : err));
    }
  };

  const exportSession = (from: Session) => {
    const blob = new Blob([JSON.stringify(from, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `sloth-session-${new Date(from.createdAt).toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const cancel = () => {
    abortRef.current?.abort();
    const stopped = items.map((i) => (i.draftState === 'working' ? { ...i, draftState: 'failed' as const } : i));
    if (stopped.some((i) => i.verdict !== 'sloth' || i.draftState === 'done')) finish(stopped);
    else {
      setBusy(false);
      setPhase('dump');
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <Sloth className="brand-sloth" state={busy ? 'working' : 'idle'} sleepy={!busy} title="sloth mode" />
          <div>
            <span className="brand-name">sloth mode</span>
            <span className="brand-tag">an agent that works so you can do nothing</span>
          </div>
        </div>
        <div className="topbar-right">
          {week > 0 && <span className="chip">{humanDuration(week)} reclaimed this week</span>}
          <button className="btn btn-tiny" onClick={() => setShowSettings(true)}>
            settings
          </button>
        </div>
      </header>

      <main>
        {phase === 'dump' && (
          <DumpView
            onSubmit={run}
            busy={busy}
            error={error}
            weeklyMinutes={week}
            weeklySessions={sessions.length}
            onDemo={loadDemo}
          />
        )}
        {phase === 'crawl' && (
          <CrawlView items={items} currentId={currentId} liveDraft={liveDraft} pace={cfg.pace} onCancel={cancel} />
        )}
        {phase === 'card' && session && (
          <MorningCard
            session={session}
            weeklyMinutes={week}
            onNew={() => {
              try {
                localStorage.removeItem(CURRENT_KEY);
              } catch {
                /* ignore */
              }
              setSession(null);
              setItems([]);
              setRecorded(false);
              setPhase('dump');
            }}
            onResume={resume}
            resuming={busy}
            onSaveCard={() => downloadCard(session, week)}
            onExport={() => exportSession(session)}
            recorded={recorded}
          />
        )}
      </main>

      <footer className="footer">
        <div>
          <a href={`https://${BYLINE_1_URL}`} target="_blank" rel="noreferrer">
            {BYLINE_1} → {BYLINE_1_URL}
          </a>
          <span className="footer-dot">·</span>
          <a href={`https://${BYLINE_2_URL}`} target="_blank" rel="noreferrer">
            {BYLINE_2} → {BYLINE_2_URL}
          </a>
        </div>
        <div className="footer-note">local weights, local data, local pace</div>
      </footer>

      {showSettings && (
        <Settings
          cfg={cfg}
          onClose={() => setShowSettings(false)}
          onSave={(next) => {
            setCfg(next);
            setShowSettings(false);
          }}
        />
      )}
    </div>
  );
}
