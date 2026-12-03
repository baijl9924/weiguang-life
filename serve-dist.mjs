import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, 'dist');
const indexPath = path.join(distDir, 'index.html');
const envCandidates = [
  path.join(__dirname, '.env.server'),
  path.resolve(__dirname, '../shiguang-zhimengji/.env.server'),
];

function loadEnvServer() {
  const loaded = {};
  for (const p of envCandidates) {
    try {
      if (!fs.existsSync(p)) continue;
      const raw = fs.readFileSync(p, 'utf8');
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx <= 0) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1);
        }
        if (!(key in loaded)) loaded[key] = val;
      }
      break;
    } catch {
      // continue to next candidate
    }
  }
  return loaded;
}

const fileEnv = loadEnvServer();
const getCfg = (name, fallback = '') => process.env[name] || fileEnv[name] || fallback;

const PORTS = Array.from(
  new Set(
    String(getCfg('PORTS', getCfg('PORT', '4175')))
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0 && n <= 65535)
  )
);
const LISTEN_PORTS = PORTS.length > 0 ? PORTS : [4175];
const OPENCODE_API_KEY = getCfg('OPENCODE_API_KEY', '');
const OPENCODE_BASE_URL = getCfg(
  'OPENCODE_BASE_URL',
  'https://opencode.ai/inference/go/openai/v1'
).replace(/\/+$/, '');
const OPENCODE_MODEL = getCfg('OPENCODE_MODEL', 'glm-5.3-flash');
const OPENCODE_FALLBACK_MODEL = getCfg('OPENCODE_FALLBACK_MODEL', 'mimo-v2.6-flash');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.txt': 'text/plain; charset=utf-8',
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.svg', '.json']);
const MAX_BODY_BYTES = 32768;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQS = 30;
const ipHits = new Map();

function isRateLimited(req) {
  const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = xff || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const recent = (ipHits.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQS) {
    ipHits.set(ip, recent);
    return true;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return false;
}

function sendJson(res, statusCode, payload) {
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        settled = true;
        reject({ status: 413, message: 'Payload too large' });
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject({ status: 400, message: 'Invalid JSON body' });
      }
    });

    req.on('error', () => {
      if (settled) return;
      settled = true;
      reject({ status: 400, message: 'Request stream error' });
    });
  });
}

async function callOpenCodeModel(modelName, body, sessionToken) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16_000);
  try {
    const res = await fetch(`${OPENCODE_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${OPENCODE_API_KEY}`,
        'User-Agent': 'weiguang-life/1.0',
        'x-opencode-session': `ses_weiguang_${sessionToken}`,
      },
      body: JSON.stringify({
        model: modelName,
        temperature: typeof body.temperature === 'number' ? body.temperature : 0.72,
        max_tokens: 900,
        messages: body.messages,
      }),
      signal: controller.signal,
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } finally {
    clearTimeout(timer);
  }
}

async function handleAiCompletions(req, res) {
  if (!OPENCODE_API_KEY) {
    sendJson(res, 503, { error: 'Server AI proxy not configured' });
    return;
  }
  if (isRateLimited(req)) {
    sendJson(res, 429, { error: 'Too many requests, please try again shortly' });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, err?.status || 400, { error: err?.message || 'Bad Request' });
    return;
  }

  if (!Array.isArray(body?.messages) || body.messages.length === 0) {
    sendJson(res, 400, { error: 'messages must be a non-empty array' });
    return;
  }

  const sessionToken = crypto.randomBytes(6).toString('hex');

  try {
    let result = await callOpenCodeModel(OPENCODE_MODEL, body, sessionToken);
    if (!result.ok && OPENCODE_FALLBACK_MODEL && OPENCODE_FALLBACK_MODEL !== OPENCODE_MODEL) {
      result = await callOpenCodeModel(OPENCODE_FALLBACK_MODEL, body, sessionToken);
    }
    res.writeHead(result.status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(result.text);
  } catch {
    sendJson(res, 502, { error: 'Upstream AI request failed' });
  }
}

function sendFile(req, res, filePath, isAsset, stat) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const cacheControl = isAsset
    ? 'public, max-age=31536000, immutable'
    : ext === '.html'
      ? 'no-cache'
      : 'public, max-age=3600';

  const isMedia = ext === '.mp3' || ext === '.ogg' || ext === '.m4a' || ext === '.wav';
  if (isMedia && stat) {
    const total = stat.size;
    const range = req.headers.range;
    const baseHeaders = {
      'Content-Type': contentType,
      'Cache-Control': cacheControl,
      'Accept-Ranges': 'bytes',
      'X-Content-Type-Options': 'nosniff',
    };
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
      if (m) {
        let start = m[1] ? parseInt(m[1], 10) : 0;
        let end = m[2] ? parseInt(m[2], 10) : total - 1;
        if (!m[1] && m[2]) {
          start = Math.max(0, total - parseInt(m[2], 10));
          end = total - 1;
        }
        if (start >= total || start > end) {
          res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${total}` });
          res.end();
          return;
        }
        end = Math.min(end, total - 1);
        res.writeHead(206, {
          ...baseHeaders,
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Content-Length': String(end - start + 1),
        });
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }
    res.writeHead(200, { ...baseHeaders, 'Content-Length': String(total) });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error');
      return;
    }

    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    const useGzip = COMPRESSIBLE_EXTS.has(ext) && /\bgzip\b/i.test(acceptEncoding);
    const headers = {
      'Content-Type': contentType,
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
    };

    if (useGzip) {
      zlib.gzip(data, (zErr, compressed) => {
        if (zErr) {
          headers['Content-Length'] = String(data.length);
          res.writeHead(200, headers);
          res.end(req.method === 'HEAD' ? undefined : data);
          return;
        }
        headers['Content-Encoding'] = 'gzip';
        headers['Vary'] = 'Accept-Encoding';
        headers['Content-Length'] = String(compressed.length);
        res.writeHead(200, headers);
        res.end(req.method === 'HEAD' ? undefined : compressed);
      });
      return;
    }

    headers['Content-Length'] = String(data.length);
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}

function handleRequest(req, res) {
  let pathname = '/';
  try {
    pathname = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (pathname === '/api/ai/status' && (req.method === 'GET' || req.method === 'HEAD')) {
    const payload = JSON.stringify({
      configured: Boolean(OPENCODE_API_KEY),
      provider: 'OpenCode Go',
      model: OPENCODE_MODEL,
    });
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': String(Buffer.byteLength(payload)),
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : payload);
    return;
  }

  if (pathname === '/api/ai/chat/completions' && req.method === 'POST') {
    void handleAiCompletions(req, res);
    return;
  }

  if (pathname.startsWith('/api/')) {
    sendJson(res, 404, { error: 'Not Found' });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  if (pathname === '/') pathname = '/index.html';
  const normalizedRel = pathname.replace(/^\/+/, '');
  const resolved = path.resolve(distDir, normalizedRel);
  if (resolved !== distDir && !resolved.startsWith(distDir + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const isAssetReq = pathname.startsWith('/assets/') || pathname.startsWith('/audio/');
  fs.stat(resolved, (err, stat) => {
    if (!err && stat.isFile()) {
      sendFile(req, res, resolved, isAssetReq, stat);
      return;
    }
    if (!isAssetReq) {
      fs.stat(indexPath, (idxErr, idxStat) => {
        if (!idxErr && idxStat.isFile()) {
          sendFile(req, res, indexPath, false, idxStat);
          return;
        }
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
      });
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  });
}

for (const port of LISTEN_PORTS) {
  const server = http.createServer(handleRequest);
  server.on('error', (err) => {
    console.error(`[weiguang-life] Failed to bind 0.0.0.0:${port}:`, err.message);
  });
  server.listen(port, '0.0.0.0', () => {
    console.log(
      `[weiguang-life] Serving ${distDir} on http://0.0.0.0:${port}/ (AI proxy: ${
        OPENCODE_API_KEY ? `enabled, model=${OPENCODE_MODEL}` : 'disabled'
      })`
    );
  });
}
