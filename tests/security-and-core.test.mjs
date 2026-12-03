import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleRequest } from '../serve-dist.mjs';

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

test('serve-dist: /api/ai/status does not leak provider or model internals', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/ai/status`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(typeof data.configured, 'boolean');
    assert.equal('provider' in data, false);
    assert.equal('model' in data, false);
  } finally {
    server.close();
  }
});

test('serve-dist: /api/ai/task rejects cross-origin or missing Origin/Referer requests', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const noOrigin = await fetch(`${baseUrl}/api/ai/task`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'polish', payload: { masked: 'test' } }),
    });
    assert.equal(noOrigin.status, 403);

    const evilOrigin = await fetch(`${baseUrl}/api/ai/task`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example.com',
      },
      body: JSON.stringify({ task: 'polish', payload: { masked: 'test' } }),
    });
    assert.equal(evilOrigin.status, 403);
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

test('privacy defaults: App.tsx defaults to local-only and allowCloudCurator=false', () => {
  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /useState<PrivacyMode>\('local-only'\)/);
  assert.match(appSrc, /const \[allowCloudCurator, setAllowCloudCurator\] = useState\(false\)/);
  assert.doesNotMatch(appSrc, /runAiMemoryCuration\(effectiveRecords,\s*allowCloudCurator\)/);
  assert.doesNotMatch(appSrc, /runAiMemoryCuration\(merged,\s*allowCloudCurator\)/);
});

test('repo hygiene: no internal .impeccable dir, outdated HANDOFF.md, or cross-project env path', () => {
  assert.equal(fs.existsSync(path.join(rootDir, '.impeccable')), false);
  assert.equal(fs.existsSync(path.join(rootDir, 'HANDOFF.md')), false);
  assert.equal(fs.existsSync(path.join(rootDir, 'README.md')), true);
  const serverSrc = fs.readFileSync(path.join(rootDir, 'serve-dist.mjs'), 'utf8');
  assert.equal(serverSrc.includes('shiguang-zhimengji'), false);
});
