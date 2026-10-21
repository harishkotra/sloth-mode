export interface LlmConfig {
  /** Empty string = let the server decide (defaults to local Ollama). */
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Tokens per second the sloth allows itself to be seen working. */
  pace: number;
}

const KEY = 'sloth-mode.config.v1';

export const defaultConfig: LlmConfig = {
  baseUrl: '',
  apiKey: '',
  model: 'gemma3:4b',
  pace: 9,
};

export function loadConfig(): LlmConfig {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...defaultConfig };
    const parsed = JSON.parse(raw) as Partial<LlmConfig>;
    return { ...defaultConfig, ...parsed };
  } catch {
    return { ...defaultConfig };
  }
}

export function saveConfig(cfg: LlmConfig): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(cfg));
  } catch {
    /* private mode, never mind */
  }
}

/** How long the stream may go silent before the attempt is treated as failed. */
const QUIET_MS = 75_000;

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

function parseSseLine(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('data:')) return null;
  const data = trimmed.slice(5).trim();
  if (!data || data === '[DONE]') return null;
  try {
    const json = JSON.parse(data);
    const delta = json?.choices?.[0]?.delta?.content;
    return typeof delta === 'string' ? delta : null;
  } catch {
    return null;
  }
}

/** In the browser the app talks to its own proxy. Under node (the eval harness) it talks to it directly. */
const ENDPOINT =
  typeof window === 'undefined'
    ? ((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.SLOTH_API ??
      'http://localhost:8787/api/chat')
    : '/api/chat';

export async function* rawStream(
  cfg: LlmConfig,
  messages: ChatMessage[],
  opts: { maxTokens?: number; temperature?: number } = {},
  signal?: AbortSignal,
): AsyncGenerator<string, void, unknown> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      baseUrl: cfg.baseUrl || undefined,
      apiKey: cfg.apiKey || undefined,
      model: cfg.model,
      messages,
      max_tokens: opts.maxTokens ?? 700,
      temperature: opts.temperature ?? 0.4,
    }),
    signal,
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    let message = `the endpoint said ${res.status}`;
    try {
      message = JSON.parse(detail).error || message;
    } catch {
      if (detail) message = detail.slice(0, 240);
    }
    throw new Error(message);
  }
  if (!res.body) throw new Error('no response body');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    // a model that accepts the socket and then says nothing would hang the queue
    // for ever, and the interface would look frozen at "now". Fail instead.
    let quietTimer: ReturnType<typeof setTimeout> | undefined;
    const quiet = new Promise<never>((_, reject) => {
      quietTimer = setTimeout(
        () => reject(new Error(`the model went quiet for ${Math.round(QUIET_MS / 1000)}s`)),
        QUIET_MS,
      );
    });
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try {
      chunk = await Promise.race([reader.read(), quiet]);
    } catch (err) {
      void reader.cancel().catch(() => undefined);
      throw err;
    } finally {
      if (quietTimer) clearTimeout(quietTimer);
    }
    const { done, value } = chunk;
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const delta = parseSseLine(line);
      if (delta) yield delta;
    }
  }
  const tail = parseSseLine(buffer);
  if (tail) yield tail;
}

export async function collect(stream: AsyncGenerator<string>): Promise<string> {
  let out = '';
  for await (const chunk of stream) out += chunk;
  return out;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Re-times a real token stream so the human can watch it arrive at sloth speed.
 * The work is real; only the delivery is slow. That is the whole point.
 */
export async function* paced(
  source: AsyncGenerator<string>,
  tokensPerSecond: number,
): AsyncGenerator<string, void, unknown> {
  let queue = '';
  let finished = false;
  let failure: unknown = null;

  const pump = (async () => {
    try {
      for await (const chunk of source) queue += chunk;
    } catch (err) {
      failure = err;
    } finally {
      finished = true;
    }
  })();

  const tickMs = 80;
  const charsPerTick = Math.max(1, Math.round((tokensPerSecond * 4 * tickMs) / 1000));

  while (!finished || queue.length > 0) {
    if (queue.length > 0) {
      const chunk = queue.slice(0, charsPerTick);
      queue = queue.slice(charsPerTick);
      yield chunk;
      await sleep(tickMs);
      continue;
    }
    await sleep(40);
  }

  await pump;
  if (failure) throw failure;
}
