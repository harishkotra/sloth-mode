# Sloth Mode 🦥

**An agent that works so you can do nothing.**

Paste the pile of things you are avoiding. A local open-weight model triages it into three bins, drafts the ones it can actually finish, and hands you back a morning card that says one thing: *only this much needs you today*.

Every other AI tool optimises for more output. This one optimises for less input from you.

```
npm install
ollama pull gemma3:4b      # the default sloth. any open-weight model works.
npm run build && npm start # http://localhost:8787
```

No account. No cloud. No key needed. The prompt, the pile, and the drafts never leave the machine.

### Running it on another machine

The zip ships with `dist/` already built and a server with zero dependencies, so:

```
unzip sloth-mode-app.zip
cd sloth-mode
node server.mjs        # no npm install needed to run the app
```

Open http://localhost:8787. Node 18 or newer. To actually generate drafts you need a model:
`ollama pull gemma3:4b`. Without one, press *See a recorded session* and the whole interface works
with the captured run. `npm install` is only needed to rebuild, test, or run the audit.

**No model installed?** The app ships a recorded session. Press *See a recorded session* and you get a real morning card, labelled as recorded, with the arithmetic open for inspection.

![the morning card](screens/sloth-card.png)

![the sloth at work](screens/03-crawl.png)

---

## What it does, in order

1. **The dread dump.** One thing per line, in any state of mess.
2. **Triage.** The model sorts every line into:
   - `DO` — genuinely needs a human today (money, health, a person waiting). Past the first two, items stay real tasks but move to *not today*.
   - `SLOTH` — work that can be finished with words, so the model drafts it.
   - `GONE` — it does not matter. Dropped, with a one-line reason.
3. **The work.** Each `SLOTH` item gets a real second pass that produces the finished artefact, ready to skim and send. Not advice. The thing itself.
4. **The honest refusal.** Some tasks cannot be finished without a document, a photo, or a fact only you have. The model is told to write `NEEDS: <the thing>` instead of inventing one. Those items show up as *needs input* and are excluded from the saved total.
5. **The morning card.** What is yours, what is drafted, what is gone, and the arithmetic of what that bought you, line by line.

## The arithmetic, stated plainly

```
attention reclaimed = Σ(estimated human minutes of delivered drafts) − 2 minutes of review per item
```

- Only work that actually came back counts. A draft that failed, or that needed something only you have, reclaimed nothing.
- The 2 minutes per item is **your** cost: you still have to read the draft and hit send.
- `DO` items are not counted. You still do those.
- `GONE` items are not counted. You were never going to do them, and pretending otherwise would be a nicer number and a worse product.
- The minute estimates come from the model. It is a guess, labelled as a guess. The review cost is not a guess.

The card has a *Show the arithmetic* panel that lists every counted item, every subtraction, and everything excluded, so the number can be checked by hand instead of trusted.

## How reliable is a small model at this?

The interesting risk is not whether Gemma 3 4B can write a cancellation email. It is whether it sorts the same pile the same way twice. So there is an audit script:

```
npm run eval     # 5 runs of the real triage prompt over the same 14 item pile
```

Result on Gemma 3 4B, 5 runs, one pile: **14 of 14 items landed in the same bin every run**, `4 do / 7 sloth / 3 gone` in all five runs, and the estimated drafted work moved between 195 and 225 minutes. Mean agreement 100%.

That is the triage. The drafting is a different question, which is why the app ships three defences against a confident 4B model:

- a prompt that forbids claiming anything already happened, and one clear example of the register;
- a cleaner that strips the model's habit of announcing itself (`Here is the script.`) and a `NEEDS:` refusal path;
- a rule in code, not in the prompt: anything with an action verb in it (cancel, renew, reply, pay, book, file, submit) can never be dropped as unimportant.

That last rule earns its place. In the captured model answer used as a test fixture, the model dropped five items, including the gym cancellation and the reply to the crypto guy. The code pulled both back. Dropping things you still care about is not efficiency, it is avoidance with a nicer interface.

## The interface

The sloth is inline SVG, drawn by hand, animated with CSS only. It arrives on load, swings from the vine, blinks, shuffles its grip hand over hand while drafting, bobs along the track when a draft lands, and dozes off with drifting z's when you leave it waiting with a pile. Every one of those states stops under `prefers-reduced-motion`, and none of it costs a network request.

Stopping the sloth is a first class path, not an accident. Whatever did not get drafted is named as never started, excluded from the arithmetic, and the card offers to send the sloth back for exactly those items, under the same session id so the week total is not counted twice. A model that accepts the connection and then stops talking is a failure after 75 seconds of silence instead of a frozen queue. A 14 second clip is at `screens/sloth-animations.gif`.

## Why slower, on purpose

The generation is real. The *pace* is throttled to 2–60 tokens/second, default 9.

That is not a gimmick for its own sake. Two things happen when an agent moves at a readable speed:

- you can actually audit what it is writing while it writes, which is where trust comes from;
- you stop supervising it. Nine tokens a second is too slow to watch and too fast to beat. You leave, and it finishes.

A sloth at 9 tokens a second is still faster than you at 9pm on a Tuesday.

## Why local weights

- **Privacy is structural, not policy.** There is no server to opt out of.
- **The work is boring, so the model can be small.** Triage and short drafting are exactly the tasks a 4B model handles well.
- **Cost is fixed at zero**, so the app can be free and stay free.
- **Nobody can rate-limit your evening.** OpenAI-compatible endpoints are still supported if you want a bigger model: point it anywhere in settings, the key stays in browser storage.

## Honest limits

- The minute estimates are the model's, and a small model is optimistic about how long things take you. Two runs of the same pile differ by up to 20 minutes.
- A 4B model drafts credible short text and mediocre long text. It is not writing your strategy memo.
- It cannot send the email, book the appointment, or pay the bill. It writes the thing that makes sending it a 30-second job.
- No accounts, no sync, no mobile app. The ledger lives in `localStorage`.

## Tests

```
npm test          # 22 tests: the arithmetic, the parser, the policy, the draft cleaner
npm run smoke     # the real triage prompt and one real draft against your model
npm run eval      # the reliability audit above
```

The parser and the policy are tested against `src/lib/__fixtures__/triage-raw.txt`, a real Gemma 3 4B answer captured unedited. Not a hand written mock.

## Stack

Vite + React + TypeScript, a ~200 line Node server, and one dependence on an OpenAI-compatible endpoint. No agent framework, no vector store, no orchestration layer. The whole thing is a prompt with an opinion about how much work a person should do in a day.

## License

MITNC-1.1: MIT-style terms plus a No Capture clause.

Use, copy, modify, merge, publish, distribute and sell this freely, commercial use included.

It is not OSI open source. A lab that trains on public knowledge and then restricts public
research, or VIP-gates frontier models to a hand-picked few, is excluded from the license
until that conduct has been cured publicly for 30 consecutive days.

See [LICENSE](LICENSE) for the full text.
