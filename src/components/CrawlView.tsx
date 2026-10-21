import { useEffect, useRef, useState } from 'react';
import Sloth from './Sloth';
import type { Item } from '../lib/types';

interface Props {
  items: Item[];
  currentId: string | null;
  liveDraft: string;
  pace: number;
  onCancel: () => void;
}

const sentence = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text);

const labelFor = (item: Item) =>
  item.verdict === 'do' ? 'yours today' : item.verdict === 'dump' ? 'letting it go' : 'drafting';

export default function CrawlView({ items, currentId, liveDraft, pace, onCancel }: Props) {
  const working = items.filter((i) => i.verdict === 'sloth');
  const done = working.filter((i) => i.draftState === 'done').length;
  const progress = working.length ? done / working.length : 0;
  const current = items.find((i) => i.id === currentId) ?? null;

  // a small bob each time the sloth actually advances along the vine
  const [moving, setMoving] = useState(false);
  const lastProgress = useRef(progress);
  useEffect(() => {
    if (lastProgress.current === progress) return undefined;
    lastProgress.current = progress;
    setMoving(true);
    const timer = window.setTimeout(() => setMoving(false), 1200);
    return () => window.clearTimeout(timer);
  }, [progress]);

  return (
    <section className="crawl">
      <div className="crawl-head">
        <p className="eyebrow">working · {pace} tokens a second</p>
        <h2>The sloth is going. It will not hurry.</h2>
        <p className="lede">
          {working.length === 1 ? 'One thing to draft' : `${working.length} things to draft`}. {done === 1 ? 'One finished' : `${done} finished`}. You can close the tab when it is done, nothing is lost.
        </p>
      </div>

      <div className="track" aria-hidden="true">
        <div className="track-line" />
        <div className="track-fill" style={{ width: `${Math.min(progress, 0.97) * 100}%` }} />
        <div
          className={`track-sloth ${moving ? 'is-moving' : ''}`}
          style={{ left: `calc(${Math.min(progress, 0.94) * 100}% - 10px)` }}
        >
          <Sloth state="working" className="track-sloth-svg" title="the sloth, crawling" />
        </div>
        {working.map((item, index) => (
          <span
            key={item.id}
            className={`track-pip ${item.draftState === 'done' ? 'is-done' : ''}`}
            style={{ left: `${(index / Math.max(working.length - 1, 1)) * 100}%` }}
          />
        ))}
      </div>

      {current ? (
        <article className="draft-panel">
          <header>
            <span className={`tag tag-${current.verdict}`}>{labelFor(current)}</span>
            <h3>{current.text}</h3>
            <p className="draft-why">{sentence(current.why)}</p>
          </header>
          <pre className="draft-text">
            {liveDraft}
            <span className="cursor" />
          </pre>
        </article>
      ) : (
        <p className="crawl-idle">the sloth is between tasks, which is most of the time</p>
      )}

      <ul className="queue">
        {items.map((item) => (
          <li key={item.id} className={`queue-row q-${item.verdict} ${item.id === currentId ? 'is-current' : ''}`}>
            <span className={`tag tag-${item.verdict}`}>{item.verdict === 'do' ? 'you' : item.verdict === 'dump' ? 'gone' : 'sloth'}</span>
            <span className="queue-text">{item.text}</span>
            <span className="queue-state">
              {item.verdict !== 'sloth'
                ? ''
                : item.draftState === 'done'
                  ? 'done'
                  : item.draftState === 'working'
                    ? 'now'
                    : item.draftState === 'needs'
                      ? 'needs you'
                      : 'queued'}
            </span>
          </li>
        ))}
      </ul>

      <button className="btn btn-stop" onClick={onCancel}>
        Stop the sloth
      </button>
      <p className="fineprint">Stopping keeps everything already drafted. The sloth will not take it personally.</p>
    </section>
  );
}
