import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, 'dist');
const indexPath = path.join(distDir, 'index.html');
const envPath = path.join(__dirname, '.env.server');

function loadEnvServer() {
  const loaded = {};
  try {
    if (!fs.existsSync(envPath)) return loaded;
    const raw = fs.readFileSync(envPath, 'utf8');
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
  } catch {
    // Ignore unreadable local env file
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
const TRUST_PROXY = getCfg('TRUST_PROXY', '0') === '1';
const ALLOWED_ORIGINS = new Set(
  String(getCfg('ALLOWED_ORIGINS', ''))
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
);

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
const MAX_BODY_BYTES = 16_384;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQS = 20;
const MAX_TRACKED_IPS = 2000;
const ipHits = new Map();

// Periodic eviction to prevent unbounded memory growth
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [ip, timestamps] of ipHits.entries()) {
    const fresh = timestamps.filter((ts) => now - ts < RATE_WINDOW_MS);
    if (fresh.length === 0) ipHits.delete(ip);
    else ipHits.set(ip, fresh);
  }
}, RATE_WINDOW_MS);
cleanupTimer.unref();

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.loli.net; font-src 'self' https://cdn.jsdelivr.net https://gstatic.loli.net data:; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};

/**
 * Server-owned task registry: clients NEVER control system prompts, model names,
 * or raw message arrays. Prevents open-proxy abuse.
 */
const TASK_CONFIGS = {
  whisper: {
    maxInputChars: 1200,
    maxTokens: 280,
    temperature: 0.7,
    system:
      '你擅长温润平和的中文纸媒短句写作。严格返回合法 JSON 对象 {"whisper":"...","careNote":"..."}，不要附带任何 Markdown 代码块。',
    buildUserPrompt: (payload) => {
      const summary = String(payload?.summary || '').trim().slice(0, 1200);
      if (!summary) return null;
      return `你是一位温和、克制、有日系生活志编辑气质的朋友。请根据下面这份完全脱敏的个人生活节律摘要，写两段极简短的中文文字（绝不说教、绝不鸡汤、绝不编造摘要里没有的具体事件）：
1. "whisper"：一句 45~65 字印在热敏小票底部的温柔寄语，肯定用户好好照顾自己的节奏；
2. "careNote"：一句 35~55 字对深夜疲惫或持续订阅的轻松善意提醒。

摘要：
${summary}

请只返回纯 JSON：{"whisper":"...","careNote":"..."}`;
    },
  },
  curate: {
    maxInputChars: 4000,
    maxTokens: 600,
    temperature: 0.25,
    system:
      '你是一位温柔克制、懂中国真实日常生活语境的年度报告情感主编。严格输出合法 JSON 对象，禁止 Markdown 包裹。',
    buildUserPrompt: (payload) => {
      const candidates = Array.isArray(payload?.candidates) ? payload.candidates.slice(0, 48) : [];
      if (candidates.length === 0) return null;
      const lines = candidates
        .map((c) => {
          const name = String(c?.name || '').trim().slice(0, 32);
          const category = String(c?.category || '日常').trim().slice(0, 20);
          const roles = Array.isArray(c?.roles)
            ? c.roles.map((r) => String(r).slice(0, 16)).join('/')
            : '';
          return name ? `- ${name}（分类：${category}${roles ? `｜候选幕：${roles}` : ''}）` : '';
        })
        .filter(Boolean)
        .join('\n');
      if (!lines) return null;
      return `你是《微光慢账》年度生活报告的情感主编。下面是一组已脱敏（不含金额、日期、流水）的候选商户名单。
请凭真实生活常识审片：挑出哪些商户【不应该】放进温情治愈的「回忆杀」画面（例如打印复印、医院诊所药房体检、物业水电燃气话费宽带、快递驿站、通勤地铁公交、修车五金、还款税务房租保险、无意义二维码收款、纯工具会员等），同时保留有生活温度的小馆、咖啡、书店、旅行、电影、鲜花、礼物、甜品、聚餐。

候选名单：
${lines}

请严格返回合法 JSON：
{
  "exclude": [{ "name": "必须与名单中商户名完全一致", "reason": "12~24字温柔克制的过滤理由" }],
  "curatorSummary": "25~45字温和朋友口吻的审片说明",
  "highlightQuote": "22~38字送给用户为热爱买单高光时刻的暖心批注"
}`;
    },
  },
  polish: {
    maxInputChars: 2400,
    maxTokens: 380,
    temperature: 0.5,
    system:
      '你是温暖懂生活的好帮手智能体「微光」。请将下方脱敏后的本地工具执行摘要润色成一段温暖、简洁、像懂生活的朋友一样的回复（110~175字），绝不说教。务必原封不动保留所有 [商户N]、[金额N]、[日期N] 占位符，绝不可改动、增删或加空格。',
    buildUserPrompt: (payload) => {
      const masked = String(payload?.masked || '').trim().slice(0, 2400);
      if (!masked) return null;
      return `本地脱敏工具摘要：\n${masked}`;
    },
  },
};

function getClientIp(req) {
  if (TRUST_PROXY) {
    const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (xff) return xff;
  }
  return req.socket?.remoteAddress || 'unknown';
}

function isRateLimited(req) {
  const ip = getClientIp(req);
  const now = Date.now();
  const recent = (ipHits.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQS) {
    ipHits.set(ip, recent);
    return true;
  }
  if (!ipHits.has(ip) && ipHits.size >= MAX_TRACKED_IPS) {
    // Evict oldest tracked IP entry to bound memory
    const oldestKey = ipHits.keys().next().value;
    if (oldestKey !== undefined) ipHits.delete(oldestKey);
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return false;
}

function isAllowedOrigin(req) {
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }

  const host = String(req.headers.host || '').toLowerCase();
  const origin = String(req.headers.origin || '').toLowerCase();
  const referer = String(req.headers.referer || '').toLowerCase();

  const checkUrlHost = (rawUrl) => {
    try {
      const u = new URL(rawUrl);
      if (ALLOWED_ORIGINS.size > 0 && ALLOWED_ORIGINS.has(u.origin.toLowerCase())) {
        return true;
      }
      return Boolean(host) && u.host.toLowerCase() === host;
    } catch {
      return false;
    }
  };

  if (origin) return checkUrlHost(origin);
  if (referer) return checkUrlHost(referer);
  // Reject cross-origin/scripted POST calls lacking same-origin browser metadata
  return false;
}

function sendJson(res, statusCode, payload) {
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': String(Buffer.byteLength(body)),
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers['content-type'] || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      reject({ status: 415, message: 'Content-Type must be application/json' });
      return;
    }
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

async function callOpenCodeModel(modelName, systemPrompt, userPrompt, temperature, maxTokens, sessionToken) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16_000);
  try {
    const res = await fetch(`${OPENCODE_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${OPENCODE_API_KEY}`,
        'User-Agent': 'weiguang-life/1.1',
        'x-opencode-session': `ses_weiguang_${sessionToken}`,
      },
      body: JSON.stringify({
        model: modelName,
        temperature,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
      signal: controller.signal,
    });
    const text = await res.text();
    return { ok: res.ok, status: res.status, text };
  } finally {
    clearTimeout(timer);
  }
}

async function handleAiTask(req, res) {
  if (!isAllowedOrigin(req)) {
    sendJson(res, 403, { error: 'Forbidden origin' });
    return;
  }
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

  const taskName = typeof body?.task === 'string' ? body.task : '';
  const cfg = TASK_CONFIGS[taskName];
  if (!cfg) {
    sendJson(res, 400, { error: 'Unsupported AI task' });
    return;
  }

  const userPrompt = cfg.buildUserPrompt(body?.payload);
  if (!userPrompt) {
    sendJson(res, 400, { error: 'Invalid or empty task payload' });
    return;
  }

  const sessionToken = crypto.randomBytes(6).toString('hex');

  try {
    let result = await callOpenCodeModel(
      OPENCODE_MODEL,
      cfg.system,
      userPrompt,
      cfg.temperature,
      cfg.maxTokens,
      sessionToken
    );
    if (!result.ok && OPENCODE_FALLBACK_MODEL && OPENCODE_FALLBACK_MODEL !== OPENCODE_MODEL) {
      result = await callOpenCodeModel(
        OPENCODE_FALLBACK_MODEL,
        cfg.system,
        userPrompt,
        cfg.temperature,
        cfg.maxTokens,
        sessionToken
      );
    }
    if (!result.ok) {
      sendJson(res, 502, { error: 'Upstream AI request failed' });
      return;
    }
    let content = '';
    try {
      const parsed = JSON.parse(result.text);
      content = String(parsed?.choices?.[0]?.message?.content || '').trim();
    } catch {
      sendJson(res, 502, { error: 'Invalid upstream AI response' });
      return;
    }
    sendJson(res, 200, { content });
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
      ...SECURITY_HEADERS,
      'Content-Type': contentType,
      'Cache-Control': cacheControl,
      'Accept-Ranges': 'bytes',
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
      res.writeHead(500, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error');
      return;
    }

    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    const useGzip = COMPRESSIBLE_EXTS.has(ext) && /\bgzip\b/i.test(acceptEncoding);
    const headers = {
      ...SECURITY_HEADERS,
      'Content-Type': contentType,
      'Cache-Control': cacheControl,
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

export function handleRequest(req, res) {
  let pathname = '/';
  try {
    pathname = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (pathname === '/api/ai/status' && (req.method === 'GET' || req.method === 'HEAD')) {
    const payload = JSON.stringify({
      configured: Boolean(OPENCODE_API_KEY),
    });
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': String(Buffer.byteLength(payload)),
    });
    res.end(req.method === 'HEAD' ? undefined : payload);
    return;
  }

  if (pathname === '/api/ai/task' && req.method === 'POST') {
    void handleAiTask(req, res);
    return;
  }

  if (pathname === '/api/ai/chat/completions') {
    sendJson(res, 410, { error: 'Raw chat proxy disabled; use task-scoped /api/ai/task' });
    return;
  }

  if (pathname.startsWith('/api/')) {
    sendJson(res, 404, { error: 'Not Found' });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  if (pathname === '/') pathname = '/index.html';
  const normalizedRel = pathname.replace(/^\/+/, '');
  const resolved = path.resolve(distDir, normalizedRel);
  if (resolved !== distDir && !resolved.startsWith(distDir + path.sep)) {
    res.writeHead(403, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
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
        res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
      });
      return;
    }
    res.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  for (const port of LISTEN_PORTS) {
    const server = http.createServer(handleRequest);
    server.on('error', (err) => {
      console.error(`[weiguang-life] Failed to bind 0.0.0.0:${port}:`, err.message);
    });
    server.listen(port, '0.0.0.0', () => {
      console.log(
        `[weiguang-life] Serving ${distDir} on http://0.0.0.0:${port}/ (AI proxy: ${
          OPENCODE_API_KEY ? 'enabled (task-scoped)' : 'disabled'
        })`
      );
    });
  }
}
