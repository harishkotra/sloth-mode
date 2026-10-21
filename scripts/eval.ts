/**
 * The sloth audit: run the real triage prompt N times over the same pile and
 * measure how much the model agrees with itself.
 *
 *   npm run eval            # 5 runs, local model
 *   RUNS=10 npm run eval
 *
 * Writes eval/result.json and prints the table the blog post quotes.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { triage } from '../src/lib/triage';
import { defaultConfig, type LlmConfig } from '../src/lib/llm';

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

const RUNS = Number(process.env.RUNS || 5);
const cfg: LlmConfig = {
  ...defaultConfig,
  model: process.env.MODEL || defaultConfig.model,
  pace: 60,
};

const runs: Array<Array<{ verdict: string; minutes: number; why: string }>> = [];
const totals: number[] = [];
const counts: Array<{ do: number; sloth: number; dump: number }> = [];
let firstRaw = '';

for (let run = 0; run < RUNS; run += 1) {
  process.stdout.write(`run ${run + 1}/${RUNS} ... `);
  const started = Date.now();
  const { items, raw } = await triage(cfg, PILE);
  if (!firstRaw) firstRaw = raw;
  const minutes = items.filter((i) => i.verdict === 'sloth').reduce((sum, i) => sum + i.minutes, 0);
  runs.push(items.map((i) => ({ verdict: i.verdict, minutes: i.minutes, why: i.why })));
  totals.push(minutes);
  counts.push({
    do: items.filter((i) => i.verdict === 'do').length,
    sloth: items.filter((i) => i.verdict === 'sloth').length,
    dump: items.filter((i) => i.verdict === 'dump').length,
  });
  console.log(`${items.length} lines, ${items.filter((i) => i.verdict === 'sloth').length} to draft, ${minutes} min, ${Math.round((Date.now() - started) / 1000)}s`);
}

const perItem = PILE.map((text, index) => {
  const verdicts = runs.map((r) => r[index]?.verdict ?? 'missing');
  const counts = new Map<string, number>();
  for (const v of verdicts) counts.set(v, (counts.get(v) ?? 0) + 1);
  const [modal, hits] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const agree = hits / RUNS;
  const minutes = runs.map((r) => r[index]?.minutes ?? 0);
  return {
    text,
    verdicts,
    modal,
    agree,
    minutes: { min: Math.min(...minutes), max: Math.max(...minutes) },
    unstable: agree < 1,
  };
});

const meanAgreement = perItem.reduce((sum, i) => sum + i.agree, 0) / perItem.length;
const stableItems = perItem.filter((i) => !i.unstable).length;
const minuteSpread = { min: Math.min(...totals), max: Math.max(...totals) };
const averageMinutes = Math.round(totals.reduce((a, b) => a + b, 0) / totals.length);

const result = {
  model: cfg.model,
  runs: RUNS,
  items: PILE.length,
  stableItems,
  meanAgreement: Number(meanAgreement.toFixed(3)),
  draftedMinutes: { ...minuteSpread, mean: averageMinutes },
  binsPerRun: counts,
  averageBins: {
    do: Number((counts.reduce((s, c) => s + c.do, 0) / RUNS).toFixed(1)),
    sloth: Number((counts.reduce((s, c) => s + c.sloth, 0) / RUNS).toFixed(1)),
    dump: Number((counts.reduce((s, c) => s + c.dump, 0) / RUNS).toFixed(1)),
  },
  perItem,
  generatedAt: new Date().toISOString(),
};

mkdirSync('eval', { recursive: true });
mkdirSync('src/lib/__fixtures__', { recursive: true });
writeFileSync('src/lib/__fixtures__/triage-raw.txt', `${firstRaw}\n`);
writeFileSync('eval/result.json', `${JSON.stringify(result, null, 2)}\n`);

console.log('\npiece'.padEnd(58), 'verdicts'.padEnd(26), 'agree');
for (const item of perItem) {
  const label = `${item.text.slice(0, 55)}`;
  const short = item.verdicts.map((v) => (v === 'sloth' ? 'SL' : v === 'do' ? 'DO' : 'GN')).join(' ');
  console.log(label.padEnd(58), short.padEnd(26), `${Math.round(item.agree * 100)}%`);
}

console.log(`\n${cfg.model}, ${RUNS} runs, ${PILE.length} items`);
console.log(`same verdict every run: ${stableItems}/${PILE.length} items, mean agreement ${Math.round(meanAgreement * 100)}%`);
console.log(`drafted minutes: ${minuteSpread.min} to ${minuteSpread.max}, mean ${averageMinutes}`);
console.log(
  `bins per run: ${counts.map((c) => `${c.do} do / ${c.sloth} sloth / ${c.dump} gone`).join('  ·  ')}`,
);
