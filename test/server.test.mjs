import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Runs a copy, so your own library is never touched.
const root = new URL('..', import.meta.url).pathname, port = 4391;
const ask = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => {
  const req = http.request({ host: '127.0.0.1', port, path, method, headers: { ...(body && { 'Content-Type': 'application/json' }), ...headers } }, res => { let text = ''; res.on('data', d => text += d); res.on('end', () => ok({ status: res.statusCode, text })); });
  req.on('error', no); req.end(body && JSON.stringify(body));
});
test('server', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'repframe-'));
  for (const name of ['server.mjs', 'lib', 'public']) await cp(join(decodeURIComponent(root), name), join(dir, name), { recursive: true });
  const server = spawn(process.execPath, ['server.mjs'], { cwd: dir, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  t.after(async () => { server.kill(); await rm(dir, { recursive: true, force: true }); });
  for (let i = 0; i < 50; i++) { if (await ask('/').then(r => r.status === 200, () => false)) break; await new Promise(r => setTimeout(r, 100)); }

  await t.test('serves the app', async () => assert.match((await ask('/')).text, /Repframe/));
  await t.test('refuses other sites', async () => {
    assert.equal((await ask('/api/library', { headers: { Origin: 'https://evil.example' } })).status, 403);
    assert.equal((await ask('/api/library', { headers: { Host: 'evil.example' } })).status, 403);
  });
  await t.test('keeps files outside the app private', async () => { for (const path of ['/../server.mjs', '/%2e%2e/server.mjs', '/.env', '/data/library.json']) assert.notEqual((await ask(path)).status, 200, path); });
  await t.test('only fetches clips from wger', async () => { for (const url of ['http://127.0.0.1:22/', 'https://evil.example/a.mp4', 'https://wger.de.evil.example/media/exercise-video/1/a.mp4']) assert.ok([400, 404].includes((await ask('/api/clip?url=' + encodeURIComponent(url))).status), url); });
  await t.test('saves and removes an exercise with a captured movement', async () => {
    const take = { seconds: 2, hold: 'feet', bench: true, frames: Array.from({ length: 12 }, () => Array(36).fill(.5)) };
    const body = { id: 'own_test-1', name: 'My raise', primary: ['delts_lateral'], secondary: [], equipment: [], steps: ['Raise'], gear: '', motion: '', take, source: { name: 'Your video' } };
    const saved = await ask('/api/library/exercises', { method: 'POST', body }); assert.equal(saved.status, 200, saved.text);
    assert.deepEqual(JSON.parse(saved.text).take, take);
    assert.equal((await ask('/api/library/exercises', { method: 'POST', body: { ...body, id: '../x' } })).status, 400);
    assert.equal(JSON.parse((await ask('/api/library')).text).exercises.length, 1);
    assert.equal((await ask('/api/library/exercises/own_test-1', { method: 'DELETE' })).status, 200);
    assert.equal(JSON.parse((await ask('/api/library')).text).exercises.length, 0);
  });
});
