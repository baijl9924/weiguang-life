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

test('serve-dist: disables raw /api/ai/chat/completions open proxy (410 Gone)', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/ai/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }),
    });
    assert.equal(res.status, 410);
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.ok(res.headers.get('content-security-policy'));
  } finally {
    server.close();
  }
});

test('serve-dist: /api/ai/status issues valid HMAC sessionToken without leaking provider/model', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/ai/status`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(typeof data.configured, 'boolean');
    assert.equal('provider' in data, false);
    assert.equal('model' in data, false);
    assert.equal(typeof data.sessionToken, 'string');
    assert.equal(verifySessionToken(data.sessionToken), true);
    assert.equal(verifySessionToken('invalid.token.sig'), false);
    assert.equal(verifySessionToken(issueSessionToken(Date.now() - 20 * 60 * 1000)), false);
  } finally {
    server.close();
  }
});

test('serve-dist: /api/ai/task rejects spoofed Origin without valid HMAC X-WG-Token', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const noToken = await fetch(`${baseUrl}/api/ai/task`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: baseUrl,
      },
      body: JSON.stringify({ task: 'polish', payload: { masked: '【测试】[金额1]' } }),
    });
    assert.equal(noToken.status, 401);

    const evilOrigin = await fetch(`${baseUrl}/api/ai/task`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example.com',
        'X-WG-Token': issueSessionToken(),
      },
      body: JSON.stringify({ task: 'polish', payload: { masked: '【测试】[金额1]' } }),
    });
    assert.equal(evilOrigin.status, 403);
  } finally {
    server.close();
  }
});

test('serve-dist: getClientIp ignores spoofed X-Forwarded-For by default', () => {
  const ip = getClientIp({
    headers: { 'x-forwarded-for': '1.2.3.4, 5.6.7.8' },
    socket: { remoteAddress: '127.0.0.1' },
  });
  assert.equal(ip, '127.0.0.1');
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

test('security & dependencies: zero xlsx@0.18.5 CVE package, uses read-excel-file + CSV formula guard', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  assert.equal('xlsx' in (pkg.dependencies || {}), false);
  assert.ok(pkg.dependencies['read-excel-file']);

  const csvExportSrc = fs.readFileSync(path.join(rootDir, 'src/engine/cleanCsvExport.ts'), 'utf8');
  assert.match(csvExportSrc, /formulaRisk/);
  assert.match(csvExportSrc, /\[=\+\\-@\\t\\r\]/);
});

test('privacy defaults & sensitive pre-filter: local-only default + medical/property blocked from cloud', () => {
  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /useState<PrivacyMode>\('local-only'\)/);
  assert.match(appSrc, /const \[allowCloudCurator, setAllowCloudCurator\] = useState\(false\)/);
  assert.doesNotMatch(appSrc, /runAiMemoryCuration\(effectiveRecords,\s*allowCloudCurator\)/);
  assert.doesNotMatch(appSrc, /runAiMemoryCuration\(merged,\s*allowCloudCurator\)/);

  const mcSrc = fs.readFileSync(path.join(rootDir, 'src/engine/memoryCurator.ts'), 'utf8');
  assert.match(mcSrc, /SENSITIVE_LOCAL_RE/);
  assert.match(mcSrc, /医院\|诊所/);
});

test('agent hardening: negation guard + real agent-plan tool calling + full date/time scrubbing', () => {
  const laSrc = fs.readFileSync(path.join(rootDir, 'src/engine/lifeAgent.ts'), 'utf8');
  assert.match(laSrc, /hasMutationNegation/);
  assert.match(laSrc, /postServerAiTask\('agent-plan'/);
  assert.match(laSrc, /\[时间\$\{tIdx\}\]/);
});

test('repo hygiene & optimized media: WebP art, README present, no internal scratch artifacts', () => {
  assert.equal(fs.existsSync(path.join(rootDir, '.impeccable')), false);
  assert.equal(fs.existsSync(path.join(rootDir, 'HANDOFF.md')), false);
  assert.equal(fs.existsSync(path.join(rootDir, 'README.md')), true);
  const artFiles = fs.readdirSync(path.join(rootDir, 'public/art'));
  assert.ok(artFiles.length > 0);
  assert.ok(artFiles.every((f) => f.endsWith('.webp')));
});
