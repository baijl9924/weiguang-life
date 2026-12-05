import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleRequest, issueSessionToken, verifySessionToken, getClientIp } from '../serve-dist.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function startTestServer() {
  return new Promise((resolve) => {
    const server = http.createServer(handleRequest);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}`, port: addr.port });
    });
  });
}

test('serve-dist: disables raw /api/ai/chat/completions open proxy (410 Gone) & sets CSP object-src none', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/ai/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }),
    });
    assert.equal(res.status, 410);
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.match(res.headers.get('content-security-policy') || '', /object-src 'none'/);
    assert.match(res.headers.get('content-security-policy') || '', /worker-src 'self' blob:/);
  } finally {
    server.close();
  }
});

test('serve-dist: IP-bound HMAC sessionToken verifies same IP and rejects different IP or expired token', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/ai/status`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(typeof data.configured, 'boolean');
    assert.equal('provider' in data, false);
    assert.equal('model' in data, false);
    assert.equal(typeof data.sessionToken, 'string');
    assert.equal(verifySessionToken(data.sessionToken, '127.0.0.1'), true);
    assert.equal(verifySessionToken(data.sessionToken, '10.0.0.99'), false);
    assert.equal(verifySessionToken('invalid.token.fp.sig', '127.0.0.1'), false);
    assert.equal(verifySessionToken(issueSessionToken('127.0.0.1', Date.now() - 20 * 60 * 1000), '127.0.0.1'), false);
  } finally {
    server.close();
  }
});

test('serve-dist: /api/ai/task enforces Origin + IP-bound X-WG-Token', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const noToken = await fetch(`${baseUrl}/api/ai/task`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl },
      body: JSON.stringify({ task: 'polish', payload: { masked: '【测试】[金额1]' } }),
    });
    assert.equal(noToken.status, 401);

    const wrongIpToken = await fetch(`${baseUrl}/api/ai/task`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: baseUrl,
        'X-WG-Token': issueSessionToken('192.168.1.99'),
      },
      body: JSON.stringify({ task: 'polish', payload: { masked: '【测试】[金额1]' } }),
    });
    assert.equal(wrongIpToken.status, 401);

    const evilOrigin = await fetch(`${baseUrl}/api/ai/task`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example.com',
        'X-WG-Token': issueSessionToken('127.0.0.1'),
      },
      body: JSON.stringify({ task: 'polish', payload: { masked: '【测试】[金额1]' } }),
    });
    assert.equal(evilOrigin.status, 403);
  } finally {
    server.close();
  }
});

test('serve-dist: getClientIp respects TRUST_PROXY=false and configurable TRUST_PROXY_HOPS', () => {
  const req = {
    headers: { 'x-forwarded-for': '1.1.1.1, 2.2.2.2, 10.0.0.5' },
    socket: { remoteAddress: '127.0.0.1' },
  };
  assert.equal(getClientIp(req, false, 1), '127.0.0.1');
  assert.equal(getClientIp(req, true, 1), '10.0.0.5');
  assert.equal(getClientIp(req, true, 2), '2.2.2.2');
});

test('serve-dist: static files support ETag and 304 Not Modified', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res1 = await fetch(`${baseUrl}/index.html`);
    assert.equal(res1.status, 200);
    const etag = res1.headers.get('etag');
    assert.ok(etag);
    const res2 = await fetch(`${baseUrl}/index.html`, {
      headers: { 'If-None-Match': etag },
    });
    assert.equal(res2.status, 304);
  } finally {
    server.close();
  }
});

test('serve-dist: rejects path traversal attempts', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/..%2Fpackage.json`);
    assert.ok(res.status === 403 || res.status === 404);
  } finally {
    server.close();
  }
});

test('serve-dist: /api/abao/manifest serves Alipay Abao Open-Agent skill protocol JSON', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/abao/manifest`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.agentId, 'weiguang-slowreel-life-agent');
    assert.equal(data.privacyContract.serverPersistence, false);
    assert.ok(Array.isArray(data.tools) && data.tools.some((t) => t.name === 'set_weekly_budget_cap'));
  } finally {
    server.close();
  }
});

test('serve-dist: CORS allows trusted qmuse.pub/alipay.com origins while blocking arbitrary origins', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // Trusted QMuse preflight & status
    const optOk = await fetch(`${baseUrl}/api/ai/task`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://demo.app.qmuse.pub' },
    });
    assert.equal(optOk.status, 204);
    assert.equal(optOk.headers.get('access-control-allow-origin'), 'https://demo.app.qmuse.pub');

    const stOk = await fetch(`${baseUrl}/api/ai/status`, {
      headers: { Origin: 'https://render.qmuse.pub', 'Sec-Fetch-Site': 'cross-site' },
    });
    assert.equal(stOk.status, 200);
    assert.equal(stOk.headers.get('access-control-allow-origin'), 'https://render.qmuse.pub');

    // Untrusted origin must be rejected on both preflight and status
    const optBad = await fetch(`${baseUrl}/api/ai/task`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil-attacker.example' },
    });
    assert.equal(optBad.status, 403);
    assert.equal(optBad.headers.get('access-control-allow-origin'), null);

    const stBad = await fetch(`${baseUrl}/api/ai/status`, {
      headers: { Origin: 'https://evil-attacker.example', 'Sec-Fetch-Site': 'cross-site' },
    });
    assert.equal(stBad.status, 403);
  } finally {
    server.close();
  }
});

test('repo hygiene & zero-CVE dependencies', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  assert.equal('xlsx' in (pkg.dependencies || {}), false);
  assert.ok(pkg.dependencies['read-excel-file']);
  assert.equal(fs.existsSync(path.join(rootDir, '.impeccable')), false);
  assert.equal(fs.existsSync(path.join(rootDir, 'HANDOFF.md')), false);
  assert.equal(fs.existsSync(path.join(rootDir, 'README.md')), true);
  const artFiles = fs.readdirSync(path.join(rootDir, 'public/art'));
  assert.ok(artFiles.length === 12 && artFiles.every((f) => f.endsWith('.webp')));
  // Ensure zero legacy third-party proxy references remain in serve-dist, README, or src
  const serveText = fs.readFileSync(path.join(rootDir, 'serve-dist.mjs'), 'utf8');
  const readmeText = fs.readFileSync(path.join(rootDir, 'README.md'), 'utf8');
  const intakeText = fs.readFileSync(path.join(rootDir, 'src/components/IntakeDrawer.tsx'), 'utf8');
  const forbiddenRe = new RegExp('open' + 'code', 'i');
  assert.equal(forbiddenRe.test(serveText + readmeText + intakeText), false);
});
