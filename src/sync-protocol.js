/*
 * Local-only shared-ocean protocol, compatible with DSH ASCII Sharks,
 * Antigravity's theme daemon, and the original SiYuan bridge client.
 * This module has no top-level Node imports so browser builds can parse it.
 */
(function (root) {
  const SYNC_DEFAULT_PORT = 47621;
  const SYNC_DEFAULT_URL = 'http://127.0.0.1:47621/sync';
  const SYNC_SERVER_ID = 'dsh-ascii-shark-ocean';
  const SYNC_PROTOCOL_VERSION = 1;
  const SYNC_HEALTH_PATH = '/sync/health';
  const SYNC_CLIENT_TTL_MS = 10000;
  const SYNC_EPOCH_STALE_MS = 15000;
  const SYNC_MAX_CLIENTS = 8;
  const SYNC_MAX_DIMENSION_PX = 12000;
  const SYNC_MAX_COORDINATE_PX = 1000000;
  const SYNC_MAX_BODY_BYTES = 4096;
  const SYNC_PATH = '/sync';
  const LOOPBACK_HOST = '127.0.0.1';

  class SyncProtocolError extends Error {
    constructor(message, status = 400) {
      super(message);
      this.name = 'SyncProtocolError';
      this.status = status;
    }
  }

  function integerInRange(value, fallback, min, max, name) {
    if (value === undefined) return fallback;
    if (!Number.isFinite(value)) throw new SyncProtocolError(`${name} must be a finite number`);
    const number = Math.round(value);
    if (number < min || number > max) throw new SyncProtocolError(`${name} is outside ${min}..${max}`);
    return number;
  }

  class SyncCoordinator {
    constructor({ now = () => Date.now(), seed } = {}) {
      this.now = now;
      this.clients = new Map();
      this.lastStitchSig = '';
      const started = now();
      const initialSeed = seed ?? (((started ^ 0x5f3759df) >>> 0) || 1337);
      this.world = {
        seed: initialSeed,
        epoch: started,
        originX: 0,
        originY: 0,
        worldWidth: 1920,
        worldHeight: 1080,
      };
    }

    get clientCount() {
      return this.clients.size;
    }

    prune(now = this.now()) {
      let removed = false;
      for (const [id, client] of this.clients) {
        if (now - client.lastSeen > SYNC_CLIENT_TTL_MS) {
          this.clients.delete(id);
          removed = true;
        }
      }
      return removed;
    }

    register(payload, now = this.now()) {
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw new SyncProtocolError('request body must be an object');
      }
      if (typeof payload.id !== 'string') throw new SyncProtocolError('id is required');
      const id = payload.id.trim();
      if (!id) throw new SyncProtocolError('id is required');
      if (id.length > 128) throw new SyncProtocolError('id is too long');

      this.prune(now);
      const previous = this.clients.get(id);
      if (!previous && this.clients.size >= SYNC_MAX_CLIENTS) {
        throw new SyncProtocolError('too many sync clients', 429);
      }

      const client = {
        id,
        appName: String(payload.appName ?? 'plugin').slice(0, 32),
        sx: integerInRange(payload.sx ?? 0, 0, -SYNC_MAX_COORDINATE_PX, SYNC_MAX_COORDINATE_PX, 'sx'),
        sy: integerInRange(payload.sy ?? 0, 0, -SYNC_MAX_COORDINATE_PX, SYNC_MAX_COORDINATE_PX, 'sy'),
        iw: integerInRange(payload.iw ?? 1280, 1280, 101, SYNC_MAX_DIMENSION_PX, 'iw'),
        ih: integerInRange(payload.ih ?? 800, 800, 101, SYNC_MAX_DIMENSION_PX, 'ih'),
        lastSeen: now,
        lastSync: previous?.lastSync ?? null,
        appliedStitchSig: previous?.appliedStitchSig ?? '',
      };
      this.clients.set(id, client);
      this.recompute(now, false);
      const latest = this.clients.get(id);
      return {
        ...(latest?.lastSync ?? this.world),
        server: SYNC_SERVER_ID,
        protocol: SYNC_PROTOCOL_VERSION,
        clients: this.clients.size,
      };
    }

    remove(id, now = this.now()) {
      const removed = typeof id === 'string' && this.clients.delete(id);
      if (removed) this.recompute(now, false);
      return { ok: true, removed };
    }

    recompute(now = this.now(), forceResetEpoch = false) {
      this.prune(now);
      const entries = [...this.clients.values()];
      if (entries.length === 0) return;

      entries.sort((a, b) => a.sx - b.sx || a.id.localeCompare(b.id));
      let cursorX = 0;
      const worldHeight = Math.max(600, ...entries.map(entry => entry.ih));
      const plan = entries.map(entry => {
        const fixedViewX = cursorX;
        const fixedViewY = Math.max(0, Math.round((worldHeight - entry.ih) / 2));
        cursorX += entry.iw;
        return { entry, fixedViewX, fixedViewY };
      });
      const worldWidth = Math.max(800, cursorX);
      const stitchSig = `${worldWidth}x${worldHeight}|`
        + plan.map(item => `${item.entry.id}@${item.fixedViewX},${item.fixedViewY}`).join(';');
      const anyUnsynced = plan.some(item => item.entry.appliedStitchSig !== stitchSig);
      if (stitchSig === this.lastStitchSig && !anyUnsynced && !forceResetEpoch) return;
      this.lastStitchSig = stitchSig;

      const epochStale = now - this.world.epoch > SYNC_EPOCH_STALE_MS;
      const shouldResetEpoch = forceResetEpoch
        || (anyUnsynced && epochStale)
        || this.world.worldWidth !== worldWidth
        || this.world.worldHeight !== worldHeight;
      if (shouldResetEpoch) {
        this.world = {
          seed: this.world.seed,
          epoch: now,
          originX: 0,
          originY: 0,
          worldWidth,
          worldHeight,
        };
      }

      for (const { entry, fixedViewX, fixedViewY } of plan) {
        entry.lastSync = {
          ...this.world,
          fixedViewX,
          fixedViewY,
          stitchSig,
        };
        entry.appliedStitchSig = stitchSig;
      }
    }
  }

  function corsHeaders() {
    return {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
  }

  function sendJson(res, status, value) {
    const body = JSON.stringify(value);
    res.writeHead(status, {
      ...corsHeaders(),
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
    });
    res.end(body);
  }

  function readJson(req) {
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      let tooLarge = false;
      req.on('data', chunk => {
        if (tooLarge) return;
        size += chunk.length;
        if (size > SYNC_MAX_BODY_BYTES) {
          tooLarge = true;
          chunks.length = 0;
        } else {
          chunks.push(chunk);
        }
      });
      req.on('end', () => {
        if (tooLarge) {
          reject(new SyncProtocolError('request body is too large', 413));
          return;
        }
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
        } catch (_) {
          reject(new SyncProtocolError('invalid JSON'));
        }
      });
      req.on('error', reject);
    });
  }

  async function handleRequest(req, res, coordinator, server) {
    const url = new URL(req.url || '/', `http://${LOOPBACK_HOST}`);
    if (url.pathname !== SYNC_PATH && url.pathname !== SYNC_HEALTH_PATH) {
      sendJson(res, 404, { error: 'not found' });
      return;
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders());
      res.end();
      return;
    }
    if (url.pathname === SYNC_HEALTH_PATH) {
      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'method not allowed' });
        return;
      }
      coordinator.prune();
      sendJson(res, 200, {
        ok: true,
        server: SYNC_SERVER_ID,
        protocol: SYNC_PROTOCOL_VERSION,
        port: server.address()?.port ?? null,
        clients: coordinator.clientCount,
      });
      return;
    }
    if (req.method === 'POST') {
      try {
        const payload = await readJson(req);
        const sync = coordinator.register(payload);
        sendJson(res, 200, sync);
      } catch (error) {
        if (error instanceof SyncProtocolError) sendJson(res, error.status, { error: error.message });
        else throw error;
      }
      return;
    }
    if (req.method === 'DELETE') {
      sendJson(res, 200, coordinator.remove(url.searchParams.get('id')));
      return;
    }
    sendJson(res, 405, { error: 'method not allowed' });
  }

  function createSyncHttpServer({ http, coordinator = new SyncCoordinator() } = {}) {
    if (!http || typeof http.createServer !== 'function') throw new Error('Node http module is required');
    const server = http.createServer((req, res) => {
      handleRequest(req, res, coordinator, server).catch(() => {
        if (!res.headersSent) sendJson(res, 500, { error: 'internal sync error' });
        else res.destroy();
      });
    });
    server.requestTimeout = 5000;
    server.headersTimeout = 5000;
    return server;
  }

  async function startSyncHttpServer({ http, port = SYNC_DEFAULT_PORT, host = LOOPBACK_HOST, coordinator = new SyncCoordinator() } = {}) {
    if (host !== LOOPBACK_HOST) throw new Error('the local sync service must bind 127.0.0.1');
    const server = createSyncHttpServer({ http, coordinator });
    await new Promise((resolve, reject) => {
      const onError = error => {
        server.off('listening', onListening);
        reject(error);
      };
      const onListening = () => {
        server.off('error', onError);
        resolve();
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, host);
    });
    const address = server.address();
    return {
      server,
      port: address.port,
      host,
      coordinator,
      async close() {
        await new Promise(resolve => {
          if (!server.listening) {
            resolve();
            return;
          }
          server.close(() => resolve());
          server.closeAllConnections?.();
        });
      },
    };
  }

  const api = {
    SYNC_DEFAULT_PORT,
    SYNC_DEFAULT_URL,
    SYNC_SERVER_ID,
    SYNC_PROTOCOL_VERSION,
    SYNC_HEALTH_PATH,
    SYNC_CLIENT_TTL_MS,
    SYNC_MAX_CLIENTS,
    SYNC_MAX_DIMENSION_PX,
    SYNC_MAX_COORDINATE_PX,
    SYNC_MAX_BODY_BYTES,
    SyncProtocolError,
    SyncCoordinator,
    createSyncHttpServer,
    startSyncHttpServer,
  };
  root.__SIYUAN_ASCII_SHARKS_PROTOCOL__ = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
