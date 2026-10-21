/**
 * Smoke test: run the real triage prompt, then one real draft, through the
 * same proxy the app uses. Prints the raw output so you can judge the model.
 *
 *   node scripts/smoke.mjs [model] [pace]
 */
const MODEL = process.argv[2] || process.env.MODEL || 'gemma3:4b';
const PORT = process.env.PORT || 8787;

const PILE = `Reply to Priya about the invoice that has been sitting there since the 3rd
Cancel the gym membership I never use
Book a dentist appointment, it has been two years
Write the LinkedIn post I keep drafting in my head
Pay the electricity bill before the 25th
Read the 40 page vendor contract before signing
Clean out 3,000 unread emails
Reply to the recruiter from that company in Berlin
Renew the domain before it expires
Write a testimonial for the freelancer who redesigned my site`;

const TRIAGE_SYSTEM = `You are SLOTH, a triage agent. Your job is to reduce a person's workload to the smallest possible pile.

Rules:
- Keep at most 2 items as DO. DO is only for things that truly need the human today: money, health, a person waiting on them, a hard deadline.
- Everything a machine can draft, plan, reply to, book or write becomes SLOTH.
- DUMP is only for things the person has effectively already decided not to do. If they still want it to happen, it is never DUMP. If a machine can move it forward, it is SLOTH.
- Never invent items. Never merge items. Return exactly one line per input item, in the same order.
- Minutes is your honest estimate of how long the human would take to do it by hand.
- Reason is 10 words maximum, lowercase, no full stop.

Output format, one line per item, nothing else:
<number>|<DO or SLOTH or DUMP>|<minutes>|<reason>`;

async function chat(messages, maxTokens, temperature) {
  const started = Date.now();
  const res = await fetch(`http://localhost:${PORT}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, messages, max_tokens: maxTokens, temperature }),
  });
  if (!res.ok) throw new Error(await res.text());

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let out = '';
  let tokens = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const json = JSON.parse(payload);
        const delta = json.choices?.[0]?.delta?.content;
        if (delta) {
          out += delta;
          tokens += 1;
        }
      } catch {
        /* partial */
      }
    }
  }
  return { out: out.trim(), tokens, ms: Date.now() - started };
}

const texts = PILE.split('\n');
const numbered = texts.map((t, i) => `${i + 1}. ${t}`).join('\n');

const triage = await chat(
  [
    { role: 'system', content: TRIAGE_SYSTEM },
    { role: 'user', content: `Here is the pile. ${texts.length} items.\n\n${numbered}` },
  ],
  60 + texts.length * 22,
  0.2,
);

console.log('--- triage', MODEL, `${triage.tokens} chunks · ${triage.ms}ms ---`);
console.log(triage.out);

const firstSloth = triage.out
  .split('\n')
  .map((line) => line.match(/^\s*(\d+)\s*\|.*?\|\s*(SLOTH)\s*\|/i))
  .find(Boolean);
const index = firstSloth ? Number(firstSloth[1]) - 1 : 0;
const task = texts[index] || texts[0];

const draft = await chat(
  [
    {
      role: 'system',
      content: `You are SLOTH, an assistant that finishes small annoying tasks so the human can rest.

Rules:
- Write the actual finished thing, ready to copy. Not advice about it.
- You cannot know what already happened. Never claim a payment was made, a thing was sent, or a decision was taken. Write only what the human can send truthfully.
- Where a fact is missing (amount, date, invoice number, name, address), leave one clear placeholder like [invoice number]. Never invent a number.
- Under 160 words. No preamble. No sign-off asking for feedback.
- Plain language. Short sentences. No em dashes.`,
    },
    { role: 'user', content: `The task: ${task}\nDeliver: the finished text, short enough to skim and send` },
  ],
  520,
  0.6,
);

console.log('\n--- draft', `${draft.tokens} chunks · ${draft.ms}ms · ${(draft.tokens / (draft.ms / 1000)).toFixed(1)} tok/s ---`);
console.log(`task: ${task}\n`);
console.log(draft.out);
