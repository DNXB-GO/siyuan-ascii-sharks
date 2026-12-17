const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/settings-core.js');

test('missing and legacy sync fields normalize without enabling sync accidentally', () => {
  assert.deepEqual(core.normalizeSyncPreferences({}), {
    syncEnabled: false,
    syncRole: 'auto',
    syncUrl: 'http://127.0.0.1:47621/sync',
    syncListenPort: 47621,
  });
  assert.equal(core.normalizeSyncPreferences({ syncEnabled: true }).syncEnabled, true);
  assert.equal(core.normalizeSyncPreferences({ syncEnabled: true }).syncRole, 'auto');
  assert.equal(core.normalizeSyncPreferences({ syncEnabled: false, syncRole: 'server' }).syncRole, 'server');
  assert.equal(core.normalizeSyncPreferences({ syncEnabled: false, syncRole: 'server' }).syncEnabled, false);
});

test('legacy syncMode migrates to enabled roles while off is not a role', () => {
  assert.deepEqual(core.normalizeSyncPreferences({ syncMode: 'client' }), {
    syncEnabled: true,
    syncRole: 'client',
    syncUrl: 'http://127.0.0.1:47621/sync',
    syncListenPort: 47621,
  });
  const server = core.normalizeSyncPreferences({ syncMode: 'server', syncEnabled: false });
  assert.equal(server.syncEnabled, true);
  assert.equal(server.syncRole, 'server');
  const off = core.normalizeSyncPreferences({ syncMode: 'off', syncEnabled: false, syncRole: 'client' });
  assert.equal(off.syncEnabled, false);
  assert.equal(off.syncRole, 'client');
});

test('scene settings keep their DSH ranges and defaults', () => {
  assert.deepEqual(core.normalizeAppearanceConfig({}), core.DEFAULT_APPEARANCE);
  assert.deepEqual(core.normalizeAppearanceConfig({
    sharkCount: 99, fishCount: -10, cellWidth: 20, fps: 17, opacity: 0, paperOpacity: 500,
  }), {
    sharkCount: 8,
    fishCount: 0,
    cellWidth: 14,
    fps: 60,
    opacity: 30,
    paperOpacity: 98,
  });
  assert.equal(core.normalizeAppearanceConfig({ fps: '30' }).fps, 30);
});

test('only plain loopback HTTP sync endpoints are accepted', () => {
  assert.equal(core.normalizeSyncUrl('http://localhost:47621/sync/'), 'http://localhost:47621/sync');
  assert.equal(core.normalizeSyncUrl('http://127.0.0.2:50000/sync'), 'http://127.0.0.2:50000/sync');
  assert.equal(core.normalizeSyncUrl('http://[::1]:47621/sync'), 'http://[::1]:47621/sync');
  for (const bad of [
    'https://127.0.0.1/sync',
    'http://example.com/sync',
    'http://127.999.0.1/sync',
    'http://user@127.0.0.1/sync',
    'http://127.0.0.1/sync?x=1',
    'http://127.0.0.1/other',
    'http://127.0.0.1:47621/sync#fragment',
    'not a url',
  ]) assert.equal(core.normalizeSyncUrl(bad), null, bad);
});

test('sync validation rejects invalid applied fields and leaves disabled configs alone', () => {
  assert.equal(core.validateSyncSettings({ syncEnabled: false, syncRole: 'client', syncUrl: 'bad' }), null);
  assert.equal(core.validateSyncSettings({ syncEnabled: true, syncRole: 'client', syncUrl: 'http://example.com/sync' }), 'invalidUrl');
  assert.equal(core.validateSyncSettings({ syncEnabled: true, syncRole: 'server', syncListenPort: 1023 }), 'invalidPort');
  assert.equal(core.validateSyncSettings({ syncEnabled: true, syncRole: 'auto' }), null);
});

test('appearance and sync projections do not carry each other’s pending values', () => {
  const raw = { ...core.DEFAULT_APPEARANCE, opacity: 42, syncEnabled: true, syncRole: 'server', syncListenPort: 50000 };
  assert.equal('syncEnabled' in core.pickAppearance(raw), false);
  assert.equal('opacity' in core.pickSync(raw), false);
  assert.equal(core.pickAppearance(raw).opacity, 42);
  assert.equal(core.pickSync(raw).syncListenPort, 50000);
});
