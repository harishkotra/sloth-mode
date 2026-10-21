/**
 * Sloth Mode — tiny zero-dependency server.
 * Serves the built app and proxies chat completions to any OpenAI-compatible
 * endpoint (default: local Ollama + Gemma, so nothing leaves the machine).
 */
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT || 8787);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function json(res, code, body) {
  const s = JSON.stringify(body);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' });
  res.end(s);
}

function readBody(req, limit = 2_000_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('payload too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function health() {
  const base = process.env.LLM_BASE_URL || 'http://localhost:11434/v1';
  try {
    const r = await fetch(base.replace(/\/$/, '') + '/models', { signal: AbortSignal.timeout(1500) });
    if (!r.ok) return { ok: false, base, detail: `HTTP ${r.status}` };
    const j = await r.json();
    return { ok: true, base, models: (j.data || []).map((m) => m.id).slice(0, 40) };
  } catch (e) {
    return { ok: false, base, detail: String(e.message || e) };
  }
}

async function proxyChat(req, res) {
  let payload;
  try {
    payload = JSON.parse(await readBody(req));
  } catch (e) {
    return json(res, 400, { error: 'bad request: ' + String(e.message || e) });
  }

  const baseUrl = (payload.baseUrl || process.env.LLM_BASE_URL || 'http://localhost:11434/v1').replace(/\/$/, '');
  const apiKey = payload.apiKey || process.env.LLM_API_KEY || '';
  const body = {
    model: payload.model,
    messages: payload.messages,
    stream: true,
    temperature: payload.temperature ?? 0.4,
    max_tokens: payload.max_tokens ?? 900,
  };
  if (payload.response_format) body.response_format = payload.response_format;

  const headers = { 'content-type': 'application/json' };
  if (apiKey) headers.authorization = `Bearer ${apiKey}`;

  let upstream;
  try {
    upstream = await fetch(baseUrl + '/chat/completions', {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(180_000),
    });
  } catch (e) {
    return json(res, 502, { error: `cannot reach ${baseUrl}: ${String(e.message || e)}` });
  }

  if (!upstream.ok || !upstream.body) {
    const text = await upstream.text().catch(() => '');
    return json(res, 502, { error: `upstream ${upstream.status}: ${text.slice(0, 400)}` });
  }

  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  });

  const reader = upstream.body.getReader();
  req.on('close', () => reader.cancel().catch(() => {}));
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(Buffer.from(value));
    }
  } catch {
    /* client went away, that's fine */
  }
  res.end();
}

async function serveStatic(req, res, pathname) {
  let file = path.join(DIST, decodeURIComponent(pathname));
  if (!file.startsWith(DIST)) return json(res, 403, { error: 'forbidden' });
  try {
    const s = await stat(file);
    if (s.isDirectory()) file = path.join(file, 'index.html');
  } catch {
    file = path.join(DIST, 'index.html'); // SPA fallback
  }
  try {
    const s = await stat(file);
    res.writeHead(200, {
      'content-type': MIME[path.extname(file)] || 'application/octet-stream',
      'content-length': s.size,
      'cache-control': file.endsWith('index.html') ? 'no-cache' : 'public, max-age=3600',
    });
    createReadStream(file).pipe(res);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not built yet. Run: npm run build');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  if (url.pathname === '/api/health') return json(res, 200, await health());
  if (url.pathname === '/api/chat' && req.method === 'POST') return proxyChat(req, res);
  if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'no such endpoint' });
  return serveStatic(req, res, url.pathname);
});

server.listen(PORT, () => {
  console.log(`sloth mode  ·  http://localhost:${PORT}  ·  no hurry`);
});
