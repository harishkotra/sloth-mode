import { useState } from 'react';
import Sloth from './Sloth';
import { census } from '../lib/ledger';
import { humanDuration, reclaimedMinutes, type Session } from '../lib/types';

const sentence = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text);

interface Props {
  session: Session;
  weeklyMinutes: number;
  onNew: () => void;
  onSaveCard: () => void;
  onExport: () => void;
  onResume: () => void;
  resuming?: boolean;
  recorded?: boolean;
}

export default function MorningCard({
  session,
  weeklyMinutes,
  onNew,
  onSaveCard,
  onExport,
  onResume,
  resuming = false,
  recorded = false,
}: Props) {
  const [copied, setCopied] = useState(false);
  const { do: allDo, sloth, dump } = census(session.items);
  const todo = allDo.filter((i) => !i.later);
  const later = allDo.filter((i) => i.later);
  const saved = reclaimedMinutes(session.items);
  const delivered = sloth.filter((i) => i.draftState === 'done');
  // stopped, dropped stream, or never reached: either way the sloth owes this one
  const stranded = sloth.filter((i) => i.draftState !== 'done' && i.draftState !== 'needs');
  const neverStarted = stranded.filter((i) => i.draftState !== 'failed').length;
  const deliveredMinutes = delivered.reduce((sum, i) => sum + i.minutes, 0);

  const post = [
    `The sloth sorted ${session.items.length} things I was avoiding.`,
    '',
    `It drafted ${sloth.length} of them, told me to drop ${dump.length} for good, and left me with ${todo.length || 'nothing'} to actually do.`,
    '',
    `Attention reclaimed: ${humanDuration(saved)}.`,
    '',
    `Running ${session.model} locally, offline. No cloud, no account, no hurry.`,
    '',
    'Built for Hacktoberfest Slow and Steady week 🦥',
  ].join('\n');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(post);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="card-view">
      {recorded && (
        <p className="banner">
          Recorded session from a real run on 20 October 2026. No model is running in this tab, nothing in this view is
          generated live.
        </p>
      )}
      <div className="card-top">
        <div>
          <p className="eyebrow">the morning card</p>
          <h2>
            {todo.length === 0 && 'Nothing needs you today.'}
            {todo.length === 1 && 'One thing needs you today.'}
            {todo.length > 1 && `${todo.length} things need you today.`}
          </h2>
          <p className="lede">
            Everything else is drafted, dropped, or waiting on something only you have.
            {delivered.length > 0
              ? ` ${delivered.length} drafts are below, ready to skim and send.`
              : ' Nothing has been drafted yet.'}
            {stranded.length > 0 && ` ${stranded.length} never got drafted, because the run ended early.`}
          </p>
        </div>
        <Sloth className="card-sloth" state="settled" title="the sloth, satisfied" />
      </div>

      {todo.length > 0 && (
        <div className="group">
          <h3 className="group-title">
            <span className="tag tag-do">you</span> today, and nothing else
          </h3>
          {todo.map((item) => (
            <article key={item.id} className="item item-do">
              <div className="item-head">
                <h4>{item.text}</h4>
                <span className="minutes">{humanDuration(item.minutes)}</span>
              </div>
              <p className="item-why">{sentence(item.why)}</p>
            </article>
          ))}
        </div>
      )}

      {later.length > 0 && (
        <div className="group">
          <h3 className="group-title">
            <span className="tag tag-do-later">later</span> yours, but not today
          </h3>
          {later.map((item) => (
            <article key={item.id} className="item item-later">
              <div className="item-head">
                <h4>{item.text}</h4>
                <span className="minutes">{humanDuration(item.minutes)}</span>
              </div>
              <p className="item-why">{sentence(item.why)}</p>
            </article>
          ))}
        </div>
      )}

      {sloth.length > 0 && (
        <div className="group">
          <h3 className="group-title">
            <span className="tag tag-sloth">sloth</span> drafted, waiting for your skim
          </h3>
          {stranded.length > 0 && (
            <p className="resume-note">
              {stranded.length} of {sloth.length} never got drafted. Nothing is queued any more, the run is over. Send
              the sloth back and it will pick up exactly where it stopped, without sorting the pile again.
            </p>
          )}
          {sloth.map((item) => (
            <details key={item.id} className="item item-sloth" open={sloth.length === 1}>
              <summary>
                <div className="item-head">
                  <h4>{item.text}</h4>
                  <span className="minutes">
                    {item.draftState === 'done'
                      ? `${humanDuration(item.minutes)} saved`
                      : item.draftState === 'needs'
                        ? 'needs input'
                        : item.draftState === 'failed'
                          ? 'did not finish'
                          : 'not drafted'}
                  </span>
                </div>
                <p className="item-why">{sentence(item.why)}</p>
              </summary>
              <div className="draft">
                {item.draftState === 'done' && item.draft ? (
                  <>
                    <pre className="draft-body">{item.draft.trim()}</pre>
                    <button
                      className="btn btn-tiny"
                      onClick={() => navigator.clipboard.writeText((item.draft || '').trim())}
                    >
                      Copy
                    </button>
                  </>
                ) : item.draftState === 'needs' ? (
                  <p className="need">
                    The sloth cannot invent this one. It needs: <strong>{item.draft}</strong>
                  </p>
                ) : item.draftState === 'failed' ? (
                  <p className="fineprint">this one did not finish. ask again when you have a minute.</p>
                ) : (
                  <p className="fineprint">
                    never started. the run ended before this one, so it is still yours, undrafted.
                  </p>
                )}
              </div>
            </details>
          ))}
        </div>
      )}

      {dump.length > 0 && (
        <div className="group">
          <h3 className="group-title">
            <span className="tag tag-dump">gone</span> dropped, with a reason
          </h3>
          {dump.map((item) => (
            <article key={item.id} className="item item-dump">
              <div className="item-head">
                <h4 className="struck">{item.text}</h4>
              </div>
              <p className="item-why">{sentence(item.why)}</p>
            </article>
          ))}
        </div>
      )}

      <div className="settle">
        <div className="settle-number">{humanDuration(saved)}</div>
        <div>
          <p className="settle-label">attention reclaimed</p>
          <p className="settle-math">
            {deliveredMinutes} estimated minutes of work actually drafted, minus {delivered.length * 2} minutes of
            review. Work that needed something only you have is not counted. This week: {humanDuration(weeklyMinutes)}{' '}
            across your piles.
          </p>
        </div>
      </div>

      <details className="audit">
        <summary>Show the arithmetic, line by line</summary>
        <ul className="audit-list">
          {delivered.map((item) => (
            <li key={`${item.id}-work`}>
              <span className="audit-num plus">+{item.minutes}m</span>
              <span className="audit-text">{item.text}</span>
            </li>
          ))}
          {delivered.map((item) => (
            <li key={`${item.id}-review`}>
              <span className="audit-num minus">-2m</span>
              <span className="audit-text muted">review and send: {item.text}</span>
            </li>
          ))}
        </ul>
        <p className="audit-total">
          {deliveredMinutes} - {delivered.length * 2} = {deliveredMinutes - delivered.length * 2} minutes
        </p>
        <p className="fineprint">
          Not counted: {todo.length} for you today, {later.length} moved to later, {dump.length} dropped,{' '}
          {neverStarted} the sloth never reached, {stranded.length - neverStarted} that failed mid draft.
        </p>
      </details>

      <div className="card-actions">
        {stranded.length > 0 && (
          <button className="btn" onClick={onResume} disabled={resuming}>
            {resuming ? 'the sloth is going again' : `Send the sloth back for ${stranded.length}`}
          </button>
        )}
        <button className="btn btn-primary" onClick={onSaveCard}>
          Save the card
        </button>
        <button className="btn" onClick={copy}>
          {copied ? 'copied' : 'Copy the post'}
        </button>
        <button className="btn" onClick={onExport}>
          Export the session
        </button>
        <button className="btn btn-quiet" onClick={onNew}>
          Another pile
        </button>
      </div>

      <p className="fineprint">
        {session.model} · {session.pace} tokens a second · {Math.round(session.elapsedMs / 1000)}s of real work · nothing
        left this machine
      </p>
    </section>
  );
}
