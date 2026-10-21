import { useState } from 'react';
import Sloth from './Sloth';
import { humanDuration } from '../lib/types';

const PRESETS: Record<string, string> = {
  'the dread pile': `Reply to Priya about the invoice that has been sitting there since the 3rd
Pay the electricity bill before the 25th
Book a dentist appointment, it has been two years
Cancel the gym membership I never use
Write the LinkedIn post I keep drafting in my head
Reply to the recruiter from that company in Berlin
Renew the domain before it expires
Text my landlord about the leaking tap
Ask the accountant for the Q2 numbers
Write a testimonial for the freelancer who redesigned my site
Clean out 3,000 unread emails
Learn Rust properly this time
Organise the 4,000 photos in my camera roll
Reply to the guy who keeps pitching me crypto`,
};

interface Props {
  onSubmit: (raw: string) => void;
  onDemo: () => void;
  busy: boolean;
  error: string;
  weeklyMinutes: number;
  weeklySessions: number;
}

export default function DumpView({ onSubmit, onDemo, busy, error, weeklyMinutes, weeklySessions }: Props) {
  const [text, setText] = useState('');

  return (
    <section className="dump">
      <div className="dump-head">
        <div className="dump-copy">
          <h1>Give the sloth your dread.</h1>
          <p className="lede">
            Everything you are putting off, one per line, in any state of mess. The sloth sorts it, drafts what it
            can, and tells you the one thing that actually needs you today.
          </p>
        </div>
        <Sloth className="dump-sloth" state={busy ? 'working' : 'idle'} sleepy={!busy} title="the sloth, waiting" />
      </div>

      <label className="field-label" htmlFor="dump">
        the pile
      </label>
      <textarea
        id="dump"
        className="dump-input"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && text.trim()) onSubmit(text);
        }}
        placeholder={'reply to the email I have been avoiding\nbook the dentist\ncancel that subscription\nthe tax thing\n...'}
        spellCheck
        rows={12}
        disabled={busy}
      />

      <div className="dump-actions">
        <button className="btn btn-primary" onClick={() => onSubmit(text)} disabled={busy || !text.trim()}>
          {busy ? 'the sloth is reading' : 'Hand it to the sloth'}
        </button>
        <button className="btn btn-quiet" onClick={() => setText(PRESETS['the dread pile'])} disabled={busy}>
          Load a sample pile
        </button>
        <button className="btn btn-quiet" onClick={onDemo} disabled={busy}>
          See a recorded session
        </button>
        <span className="dump-count">{text ? `${text.split('\n').filter((l) => l.trim()).length} in the pile` : 'nothing yet'}</span>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="ledger-strip">
        <div>
          <span className="ledger-number">{weeklySessions ? humanDuration(weeklyMinutes) : '0m'}</span>
          <span className="ledger-label">attention reclaimed this week</span>
        </div>
        <div className="ledger-note">
          saved on this machine, counted honestly: estimated human minutes minus two minutes of review per item
        </div>
      </div>
    </section>
  );
}
