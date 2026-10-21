import { describe, expect, it } from 'vitest';
import raw from './__fixtures__/triage-raw.txt?raw';
import { applyPolicy, parseVerdicts } from './triage';

/** A real Gemma 3 4B answer to the fourteen line sample pile, captured unedited. */
const PILE = [
  'Reply to Priya about the invoice that has been sitting there since the 3rd',
  'Pay the electricity bill before the 25th',
  'Book a dentist appointment, it has been two years',
  'Cancel the gym membership I never use',
  'Write the LinkedIn post I keep drafting in my head',
  'Reply to the recruiter from that company in Berlin',
  'Renew the domain before it expires',
  'Text my landlord about the leaking tap',
  'Ask the accountant for the Q2 numbers',
  'Write a testimonial for the freelancer who redesigned my site',
  'Clean out 3,000 unread emails',
  'Learn Rust properly this time',
  'Organise the 4,000 photos in my camera roll',
  'Reply to the guy who keeps pitching me crypto',
];

describe('parseVerdicts against a real model answer', () => {
  const items = parseVerdicts(raw, PILE);

  it('returns one item per input line, in order', () => {
    expect(items).toHaveLength(PILE.length);
    expect(items.map((i) => i.text)).toEqual(PILE);
  });

  it('reads the bins the model actually sent', () => {
    const counts = {
      do: items.filter((i) => i.verdict === 'do').length,
      sloth: items.filter((i) => i.verdict === 'sloth').length,
      dump: items.filter((i) => i.verdict === 'dump').length,
    };
    expect(counts).toEqual({ do: 4, sloth: 5, dump: 5 });
  });

  it('keeps minutes and reasons', () => {
    expect(items[0].minutes).toBe(30);
    expect(items[0].why).toBe('priya needs to resolve the invoice urgently');
    expect(items.every((i) => i.minutes > 0)).toBe(true);
  });
});

describe('applyPolicy', () => {
  const policed = applyPolicy(parseVerdicts(raw, PILE));

  it('never leaves more than two things for today', () => {
    expect(policed.filter((i) => i.verdict === 'do' && !i.later)).toHaveLength(2);
    expect(policed.filter((i) => i.later)).toHaveLength(2);
  });

  it('pulls back dropped work that still contains an action', () => {
    const cancelled = policed.find((i) => i.text.startsWith('Cancel the gym'));
    const crypto = policed.find((i) => i.text.startsWith('Reply to the guy'));
    expect(cancelled?.verdict).toBe('sloth');
    expect(crypto?.verdict).toBe('sloth');
  });

  it('still allows genuine drops', () => {
    expect(policed.filter((i) => i.verdict === 'dump')).toHaveLength(3);
  });

  it('does not mutate its input', () => {
    const before = parseVerdicts(raw, PILE);
    applyPolicy(before);
    expect(before.filter((i) => i.verdict === 'dump')).toHaveLength(5);
  });
});

describe('parseVerdicts on bad output', () => {
  it('falls back to a safe default when a line is missing', () => {
    const items = parseVerdicts('1|DO|20|only one line', ['first', 'second']);
    expect(items[0].verdict).toBe('do');
    expect(items[1].verdict).toBe('sloth');
    expect(items[1].minutes).toBe(15);
  });

  it('ignores prose and out of range indexes', () => {
    const items = parseVerdicts('Sure, here you go:\n99|DO|10|nope\n2|DUMP|5|gone', ['a', 'b']);
    expect(items.map((i) => i.verdict)).toEqual(['sloth', 'dump']);
  });

  it('clamps absurd minute estimates', () => {
    const items = parseVerdicts('1|SLOTH|9999|a lot', ['a']);
    expect(items[0].minutes).toBe(480);
  });
});
