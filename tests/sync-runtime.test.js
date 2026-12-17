const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
require('../src/settings-core.js');
const protocol = require('../src/sync-protocol.js');
const { SyncRuntime } = require('../src/sync-runtime.js');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(predicate, { tries = 200, delay = 10 } = {}) {
  for (let i = 0; i < tries; i += 1) {
    if (await predicate()) return;
    await sleep(delay);
  }
  throw new Error('timed out waiting for runtime state');
}
function fakeDocument() {
  return { hidden: false, addEventListener() {}, removeEventListener() {} };
}
async function freePort() {
  const server = http.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

test('a client reports connected from a real response and cleans up on stop', async () => {
  const calls = [];
  const runtime = new SyncRuntime({
    http: null,
    intervalMs: 10,
    timeoutMs: 100,
    fetchImpl: async (url, options) => {
      calls.push([url, options.method]);
      if (options.method === 'DELETE') return { ok: true };
      return { ok: true, json: async () => ({ seed: 1, epoch: 2, clients: 2, stitchSig: 'sig', worldWidth: 1000, worldHeight: 800 }) };
    },
    getDocument: fakeDocument,
  });
  assert.equal(runtime.supportsServer, false);
  await runtime.setConfig({ syncEnabled: true, syncRole: 'client', syncUrl: 'http://127.0.0.1:59999/sync' });
  await waitFor(() => runtime.getState().state === 'connected');
  assert.equal(runtime.getState().count, 2);
  await runtime.stop();
  await sleep(10);
  assert.equal(calls.some(([, method]) => method === 'DELETE'), true);
});

test('a client backs off to disconnected when no compatible service exists', async () => {
  let calls = 0;
  const runtime = new SyncRuntime({
    http: null,
    intervalMs: 10,
    timeoutMs: 100,
    maxBackoffMs: 30,
    fetchImpl: async () => { calls += 1; throw new Error('offline'); },
    getDocument: fakeDocument,
  });
  await runtime.setConfig({ syncEnabled: true, syncRole: 'client', syncUrl: 'http://127.0.0.1:59999/sync' });
  await waitFor(() => runtime.getState().state === 'disconnected');
  assert.equal(runtime.getState().reason, 'unavailable');
  assert.ok(calls >= 1);
  await runtime.stop();
});


test('a response arriving after stop cannot reconnect the runtime or resize the engine', async () => {
  let resolveFetch;
  let resynced = 0;
  const runtime = new SyncRuntime({
    http: null,
    intervalMs: 10,
    timeoutMs: 500,
    fetchImpl: () => new Promise(resolve => { resolveFetch = resolve; }),
    getEngine: () => ({ resync() { resynced += 1; } }),
    getDocument: fakeDocument,
  });
  await runtime.setConfig({ syncEnabled: true, syncRole: 'client', syncUrl: 'http://127.0.0.1:59999/sync' });
  await waitFor(() => typeof resolveFetch === 'function');
  const stop = runtime.stop();
  resolveFetch({ ok: true, json: async () => ({ seed: 1, epoch: 2, clients: 1 }) });
  await stop;
  await sleep(30);
  assert.equal(runtime.getState().state, 'disabled');
  assert.equal(resynced, 0);
});

test('server role reports an occupied port without stopping the other service', async t => {
  const blocker = http.createServer((req, res) => { res.writeHead(404); res.end(); });
  await new Promise(resolve => blocker.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => blocker.close(resolve)));
  const port = blocker.address().port;
  const runtime = new SyncRuntime({
    http,
    intervalMs: 10,
    timeoutMs: 100,
    fetchImpl: async () => { throw new Error('unused'); },
    getDocument: fakeDocument,
  });
  t.after(() => runtime.stop());
  await runtime.setConfig({ syncEnabled: true, syncRole: 'server', syncListenPort: port });
  await waitFor(() => runtime.getState().state === 'disconnected');
  assert.equal(runtime.getState().reason, 'port-conflict');
  assert.equal(blocker.listening, true);
});

test('automatic mode serves when no service exists and releases its port on stop', async t => {
  const port = await freePort();
  const runtime = new SyncRuntime({
    http,
    defaultPort: port,
    intervalMs: 20,
    timeoutMs: 300,
    maxBackoffMs: 120,
    getDocument: fakeDocument,
  });
  t.after(() => runtime.stop());
  await runtime.setConfig({ syncEnabled: true, syncRole: 'auto', syncListenPort: port });
  await waitFor(() => runtime.getState().state === 'connected');
  const health = await fetch(`http://127.0.0.1:${port}/sync/health`).then(response => response.json());
  assert.equal(health.server, protocol.SYNC_SERVER_ID);
  assert.equal(health.clients, 1);
  await runtime.stop();
  await waitFor(async () => {
    try { await fetch(`http://127.0.0.1:${port}/sync/health`); return false; } catch (_) { return true; }
  }, { tries: 100 });
});

test('automatic clients take over when the serving window stops', async t => {
  const port = await freePort();
  const options = {
    http, defaultPort: port, intervalMs: 20, timeoutMs: 300, maxBackoffMs: 80, getDocument: fakeDocument,
  };
  const first = new SyncRuntime(options);
  const second = new SyncRuntime(options);
  t.after(async () => { await first.stop(); await second.stop(); });
  await first.setConfig({ syncEnabled: true, syncRole: 'auto', syncListenPort: port });
  await waitFor(() => first.getState().state === 'connected');
  await second.setConfig({ syncEnabled: true, syncRole: 'auto', syncListenPort: port });
  await waitFor(() => second.getState().state === 'connected' && second.getState().count === 2);
  assert.equal(second.getState().count, 2);
  await first.stop();
  await waitFor(async () => {
    if (second.getState().state !== 'connected') return false;
    try {
      const response = await fetch(`http://127.0.0.1:${port}/sync/health`);
      return response.ok;
    } catch (_) { return false; }
  }, { tries: 300, delay: 15 });
  assert.equal(second.getState().state, 'connected');
});
