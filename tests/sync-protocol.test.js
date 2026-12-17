const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const protocol = require('../src/sync-protocol.js');

test('coordinator validates geometry, stitches windows by position, and prunes stale clients', () => {
  let now = 1000;
  const c = new protocol.SyncCoordinator({ now: () => now, seed: 42 });
  const a = c.register({ id: 'a', appName: 'siyuan', sx: 500, sy: 0, iw: 1000, ih: 800 });
  const b = c.register({ id: 'b', appName: 'dsh', sx: 0, sy: 0, iw: 500, ih: 700 });
  assert.equal(c.clientCount, 2);
  assert.equal(a.seed, 42);
  assert.equal(b.worldWidth, 1500);
  assert.equal(b.fixedViewX, 0);
  const again = c.register({ id: 'a', sx: 500, sy: 0, iw: 1000, ih: 800 });
  assert.equal(again.fixedViewX, 500);
  assert.throws(() => c.register({ id: 'c', iw: 50 }), /iw is outside/);
  assert.throws(() => c.register({ id: 'd', sx: 'left' }), /sx must be a finite number/);
  now += protocol.SYNC_CLIENT_TTL_MS + 1;
  assert.equal(c.prune(), true);
  assert.equal(c.clientCount, 0);
});

test('local HTTP service exposes POST, health, DELETE, and request limits', async t => {
  const handle = await protocol.startSyncHttpServer({ http, port: 0 });
  t.after(() => handle.close());
  const base = `http://127.0.0.1:${handle.port}`;
  const payload = { id: 'window-a', appName: 'siyuan', sx: 0, sy: 0, iw: 1280, ih: 800 };
  const response = await fetch(base + '/sync', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).server, protocol.SYNC_SERVER_ID);
  const health = await fetch(base + '/sync/health').then(r => r.json());
  assert.equal(health.server, protocol.SYNC_SERVER_ID);
  assert.equal(health.protocol, protocol.SYNC_PROTOCOL_VERSION);
  assert.equal(health.clients, 1);
  const removed = await fetch(base + '/sync?id=window-a', { method: 'DELETE' }).then(r => r.json());
  assert.equal(removed.removed, true);
  assert.equal((await fetch(base + '/sync')).status, 405);
  assert.equal((await fetch(base + '/other')).status, 404);
  const tooLarge = await fetch(base + '/sync', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'x'.repeat(5000) }),
  });
  assert.equal(tooLarge.status, 413);
});
