import { collect, rawStream, type ChatMessage, type LlmConfig } from './llm';
import type { Item, Verdict } from './types';

export function splitDump(raw: string): string[] {
  return raw
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter((line) => line.length > 1)
    .slice(0, 24);
}

const TRIAGE_SYSTEM = `You are SLOTH, a triage agent. Your job is to reduce a person's workload to the smallest possible pile.

Rules:
- Keep at most 2 items as DO. DO is only for things that truly need the human today: money, health, a person waiting on them, a hard deadline.
- SLOTH is only for work that can be finished with words: a message, a reply, a post, a request, a plan, a form answer, a short write up.
- Anything that needs a login, a phone call, a payment or a decision in the real world is DO, not SLOTH. A machine cannot renew a domain or pay a bill, so do not pretend it can.
- DUMP is only for things the person has effectively already decided not to do, or things nobody is waiting on and no money depends on. If they still want it to happen, it is never DUMP. If a machine can move it forward, it is SLOTH.
- Be willing to dump. A pile of 12 things is usually 2 DO, 6 SLOTH and 4 DUMP. Dumping a third of it is the correct answer, not a failure.
- Never invent items. Never merge items. Return exactly one line per input item, in the same order.
- Minutes is your honest estimate of how long the human would take to do it by hand.
- Reason is 10 words maximum, lowercase, no full stop.

Output format, one line per item, nothing else:
<number>|<DO or SLOTH or DUMP>|<minutes>|<reason>

Example:
1|DO|20|dentist needs a decision today
2|SLOTH|15|routine reply, no judgement needed
3|DUMP|0|nobody has mentioned this in a month`;

export interface TriageResult {
  items: Item[];
  raw: string;
}

function makeItem(text: string, index: number): Item {
  return {
    id: `item-${Date.now()}-${index}`,
    text,
    verdict: 'sloth',
    minutes: 15,
    why: 'the sloth will take this one',
    draftState: 'idle',
  };
}

const VERDICT_RE = /^\s*(\d+)?\s*[|.)\]:-]*\s*(DO|SLOTH|DUMP)\b\s*[|.)\]:-]*\s*(\d{1,3})?\s*[|.)\]:-]*\s*(.*)$/i;

function coerceVerdict(value: string): Verdict {
  const v = value.trim().toUpperCase();
  if (v === 'DO') return 'do';
  if (v === 'DUMP') return 'dump';
  return 'sloth';
}

const DEFAULT_WHY = 'nothing here needs you';

/**
 * The model answers in a pipe table. This turns that into items, one per input
 * line, and degrades to defaults instead of throwing when a line is malformed.
 */
export function parseVerdicts(raw: string, texts: string[]): Item[] {
  const items = texts.map((text, i) => makeItem(text, i));
  let parsed = 0;

  for (const line of raw.split('\n')) {
    const match = line.match(VERDICT_RE);
    if (!match) continue;
    const declared = match[1] ? Number(match[1]) : parsed + 1;
    const index = declared - 1;
    if (index < 0 || index >= items.length) continue;
    items[index].verdict = coerceVerdict(match[2]);
    const minutes = Number(match[3] || 0);
    items[index].minutes = Number.isFinite(minutes) && minutes > 0 ? Math.min(minutes, 480) : 15;
    const why = (match[4] || '').replace(/^[\s,;:]+/, '').trim();
    items[index].why = why ? why.slice(0, 90) : DEFAULT_WHY;
    parsed += 1;
  }

  return items;
}

export async function triage(
  cfg: LlmConfig,
  texts: string[],
  signal?: AbortSignal,
): Promise<TriageResult> {
  const numbered = texts.map((t, i) => `${i + 1}. ${t}`).join('\n');
  const messages: ChatMessage[] = [
    { role: 'system', content: TRIAGE_SYSTEM },
    { role: 'user', content: `Here is the pile. ${texts.length} items.\n\n${numbered}` },
  ];

  const raw = await collect(rawStream(cfg, messages, { maxTokens: 60 + texts.length * 22, temperature: 0.2 }, signal));
  const cleaned = raw.replace(/```[a-z]*\n?/gi, '').trim();

  const items = parseVerdicts(cleaned, texts);

  if (items.every((item) => item.why === DEFAULT_WHY)) {
    throw new Error(
      `the sloth did not understand that. it said: ${cleaned.slice(0, 220) || '(nothing)'}`.trim(),
    );
  }

  const policed = applyPolicy(items);

  return { items: policed, raw: cleaned };
}

/**
 * The model's judgement is a suggestion. These are the rules the product actually
 * promises, applied in code so a small model cannot quietly break them.
 */
export function applyPolicy(input: Item[]): Item[] {
  const items = input.map((item) => ({ ...item }));

  // "Today" means today. Anything past the first two stays a real task, it just
  // is not today's problem.
  let doCount = 0;
  for (const item of items) {
    if (item.verdict === 'do') {
      doCount += 1;
      if (doCount > 2) item.later = true;
    }
  }

  // A small model is quick to throw work away. If the item is something the
  // person clearly still wants to happen, it is never dumped: the sloth takes it.
  for (const item of items) {
    if (item.verdict === 'dump' && STILL_WANTED.test(item.text)) {
      item.verdict = 'sloth';
      item.why = 'you still want this to happen';
      item.minutes = Math.max(item.minutes, 10);
    }
  }

  return items;
}

/** Verbs that mean the person has not given up on the thing. */
const STILL_WANTED =
  /\b(cancel|unsubscribe|renew|pay|book|reschedul|repl(y|ied)|respond|email|send|apply|file|submit|update|fix|return|refund|claim|order|sign|schedule|call|chase|follow up)\b/i;

/** Small models like to announce themselves. Take the announcement out. */
const META_LINE = /^[\s"'“”'’-]*(okay|sure|certainly|of course|here('|’)?s|here is|here are|below is|i have drafted|i have prepared|i have written)/i;

export function cleanDraft(raw: string): string {
  let text = raw.trim();
  // up to two announced lines at the top: "Here is the script." etc.
  for (let pass = 0; pass < 2; pass += 1) {
    const firstBreak = text.indexOf('\n');
    if (firstBreak <= 0) break;
    const first = text.slice(0, firstBreak).trim();
    if (first.length < 90 && META_LINE.test(first)) text = text.slice(firstBreak + 1).trim();
    else break;
  }
  return text
    .replace(/^\s*-{3,}\s*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function needsFrom(text: string): string | null {
  const match = text.match(/^\s*NEEDS:\s*([\s\S]{1,200})/i);
  return match ? match[1].trim().replace(/\.$/, '') : null;
}

export function deliverableFor(item: Item): string {
  const text = `${item.text} ${item.why}`.toLowerCase();
  if (/\b(email|mail|reply|respond|answer|message|dm|text back)\b/.test(text)) return 'a ready-to-send message';
  if (/\b(apply|application|form|visa|passport|registration|enrol|enroll|claim|reimburs)\b/.test(text))
    return 'the form answers, filled in, ready to paste';
  if (/\b(invoice|bill|payment|refund|charge|tax|quote|expense)\b/.test(text))
    return 'a short, firm written request that gets the money moving';
  if (/\b(call|phone|book|schedule|appointment|dentist|doctor|renew|reschedule)\b/.test(text))
    return 'a four-line script plus the exact order of steps';
  if (/\b(write|draft|blog|post|update|newsletter|readme|doc|document|summary|summarise|summarize)\b/.test(text))
    return 'the finished draft';
  if (/\b(plan|prepare|prep|organise|organize|clean|sort|move|trip|weekend)\b/.test(text))
    return 'a short plan with three concrete steps';
  if (/\b(research|find|compare|look into|decide|choose|pick)\b/.test(text)) return 'the findings, decided, with one recommendation';
  return 'the finished text, short enough to skim and send';
}

const DRAFT_SYSTEM = `You are SLOTH, an assistant that finishes small annoying tasks so the human can rest.

Rules:
- Write the actual finished thing, ready to copy. Not advice about it.
- Start with the thing itself. No meta line like "here is a reply" or "sure".
- You cannot know what already happened. Write what the human sends to make the thing happen, never a claim that it already happened. No "I have scheduled", no "I have paid", no "it is booked".
- Never promise a timeline, a price or a slot that nobody gave you.
- Where a fact is missing (amount, date, invoice number, name), leave one clear placeholder like [invoice number]. Never invent a number.
- Under 160 words. Short sentences. Plain language. No em dashes. No exclamation marks.
- No sign-off asking for feedback.
- If finishing this needs a document, a photo, or a fact only the human has (a contract to read, a resume to update, a bill to check), do not invent it. Write exactly NEEDS: the thing you need, and nothing else.

Example of the register, for a task called "reply to Priya about the invoice":
Hi Priya,

Following up on invoice [invoice number]. I have it in front of me and will confirm the payment date by [day].

If you are working to a deadline, send it and I will aim for that instead.

Thanks,
[your name]`;

export async function* draftStream(
  cfg: LlmConfig,
  item: Item,
  signal?: AbortSignal,
): AsyncGenerator<string, void, unknown> {
  const messages: ChatMessage[] = [
    { role: 'system', content: DRAFT_SYSTEM },
    {
      role: 'user',
      content: `The task: ${item.text}\nWhat it costs them: ${item.minutes} minutes of dread\nDeliver: ${deliverableFor(item)}\nWhy it landed on me: ${item.why}`,
    },
  ];
  yield* rawStream(cfg, messages, { maxTokens: 520, temperature: 0.6 }, signal);
}
