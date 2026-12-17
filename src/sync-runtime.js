/*
 * Per-window synchronization controller. It consumes only accepted sync
 * preferences, owns the optional loopback service, and reports real state.
 */
(function (root) {
  const core = root.__SIYUAN_ASCII_SHARKS_SETTINGS__ || (typeof require === 'function' ? require('./settings-core.js') : null);
  const protocol = root.__SIYUAN_ASCII_SHARKS_PROTOCOL__ || (typeof require === 'function' ? require('./sync-protocol.js') : null);
  const {
    SYNC_DEFAULT_URL,
    SYNC_ROLES,
    syncUrlForPort,
    normalizeSyncPreferences,
  } = core;
  const {
    SYNC_SERVER_ID,
    SYNC_PROTOCOL_VERSION,
    startSyncHttpServer,
  } = protocol;

  const SYNC_INTERVAL_MS = 2000;
  const SYNC_TIMEOUT_MS = 1500;
  const SYNC_BACKOFF_MAX_MS = 30000;
  const SYNC_MAX_WORLD_PX = 100000;
  const SYNC_MAX_ORIGIN_PX = 1000000;

  function detectHttp() {
    try {
      if (typeof require === 'function') {
        try { return require('node:http'); } catch (_) { return require('http'); }
      }
    } catch (_) {}
    return null;
  }

  function noop() {}

  function bounded(value, fallback, min, max) {
    return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
  }

  class SyncSession {
    constructor(owner, config, token) {
      this.owner = owner;
      this.config = config;
      this.token = token;
      this.clientId = 'siyuan:' + Math.random().toString(36).slice(2, 10);
      this.stopped = false;
      this.busy = false;
      this.timer = 0;
      this.controller = null;
      this.serverHandle = null;
      this.delayMs = owner.intervalMs;
      this.failures = 0;
      this.everConnected = false;
      this.lastStitchSig = '';
      this.forceResync = false;
      this.onVisibility = () => {
        if (!this.stopped && !this.isHidden() && !this.busy) this.schedule(0);
      };
    }

    get deps() { return this.owner.deps; }

    get role() { return this.config.syncRole; }

    isHidden() {
      const doc = this.deps.getDocument?.();
      return Boolean(doc && doc.hidden);
    }

    start() {
      const doc = this.deps.getDocument?.();
      try { doc?.addEventListener('visibilitychange', this.onVisibility); } catch (_) {}
      this.schedule(0);
      return Promise.resolve();
    }

    schedule(delay) {
      if (this.stopped) return;
      if (this.timer) this.deps.clearTimeout(this.timer);
      this.timer = this.deps.setTimeout(() => {
        this.timer = 0;
        this.tick().catch(() => {});
      }, delay);
    }

    forceNextSync() {
      this.forceResync = true;
      this.lastStitchSig = '';
    }

    async tick() {
      if (this.stopped || this.busy) return;
      if (this.isHidden()) {
        this.schedule(this.owner.intervalMs);
        return;
      }
      this.busy = true;
      let received = false;
      let failureReason = 'unavailable';
      try {
        if (this.role === 'server') {
          if (!this.serverHandle) {
            const acquired = await this.acquireServer(this.config.syncListenPort);
            if (!acquired) {
              failureReason = this.acquireFailureReason;
              return;
            }
            if (this.stopped) return;
          }
          const result = await this.requestSync(this.ownUrl(), true);
          if (this.stopped) return;
          if (result.ok) {
            received = true;
            this.onConnected(result.sync);
          } else {
            failureReason = result.reason;
          }
          return;
        }

        if (this.role === 'auto' && !this.serverHandle) {
          const probe = await this.requestSync(this.owner.defaultUrl, false);
          if (this.stopped) return;
          if (probe.ok) {
            received = true;
            this.onConnected(probe.sync);
            return;
          }
          const acquired = await this.acquireServer(this.owner.defaultPort);
          if (this.stopped) return;
          if (!acquired) {
            failureReason = this.acquireFailureReason;
            return;
          }
          const own = await this.requestSync(this.ownUrl(), true);
          if (this.stopped) return;
          if (own.ok) {
            received = true;
            this.onConnected(own.sync);
          } else {
            failureReason = own.reason;
          }
          return;
        }

        const url = this.serverHandle ? this.ownUrl() : this.config.syncUrl;
        const result = await this.requestSync(url, Boolean(this.serverHandle));
        if (this.stopped) return;
        if (result.ok) {
          received = true;
          this.onConnected(result.sync);
        } else {
          failureReason = result.reason;
        }
      } catch (_) {
        failureReason = 'generic';
      } finally {
        this.busy = false;
        if (!this.stopped) {
          if (received) {
            this.failures = 0;
            this.delayMs = this.owner.intervalMs;
            this.schedule(this.owner.intervalMs);
          } else {
            this.failures += 1;
            if (this.everConnected || this.failures >= 2 || failureReason === 'port-conflict' || failureReason === 'unsupported') {
              this.owner.setState({ state: 'disconnected', reason: failureReason, count: null });
            }
            this.delayMs = Math.min(this.owner.maxBackoffMs, Math.max(this.owner.intervalMs, this.delayMs * 2));
            this.schedule(this.delayMs);
          }
        }
      }
    }

    ownUrl() {
      return syncUrlForPort(this.serverHandle ? this.serverHandle.port : this.config.syncListenPort);
    }

    async acquireServer(port) {
      if (!this.owner.http) {
        this.acquireFailureReason = 'unsupported';
        return false;
      }
      try {
        const handle = await startSyncHttpServer({ http: this.owner.http, port });
        if (this.stopped) {
          await handle.close().catch(noop);
          return false;
        }
        this.serverHandle = handle;
        this.acquireFailureReason = null;
        return true;
      } catch (error) {
        this.acquireFailureReason = error && error.code === 'EADDRINUSE' ? 'port-conflict' : 'unavailable';
        return false;
      }
    }

    async requestSync(url, requireOwnServer) {
      const fetchImpl = this.deps.fetchImpl;
      if (typeof fetchImpl !== 'function') return { ok: false, reason: 'unsupported' };
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      this.controller = controller;
      const abortTimer = this.deps.setTimeout(() => controller?.abort(), this.owner.timeoutMs);
      let received = false;
      try {
        const res = await fetchImpl(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller ? controller.signal : undefined,
          body: JSON.stringify({
            id: this.clientId,
            appName: 'siyuan',
            sx: typeof window !== 'undefined' && typeof window.screenX === 'number' ? window.screenX : 0,
            sy: typeof window !== 'undefined' && typeof window.screenY === 'number' ? window.screenY : 0,
            iw: typeof window !== 'undefined' && window.innerWidth ? window.innerWidth : 1280,
            ih: typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 800,
          }),
        });
        if (!res.ok) {
          return { ok: false, reason: res.status === 404 || res.status === 405 ? 'unavailable' : 'generic' };
        }
        const sync = await res.json();
        if (!sync || !Number.isFinite(sync.seed) || !Number.isFinite(sync.epoch)) {
          return { ok: false, reason: 'generic' };
        }
        if (requireOwnServer && sync.server !== SYNC_SERVER_ID) {
          return { ok: false, reason: 'port-conflict' };
        }
        if (sync.protocol !== undefined && sync.protocol !== SYNC_PROTOCOL_VERSION) {
          return { ok: false, reason: 'generic' };
        }
        received = true;
        return { ok: true, sync };
      } catch (_) {
        return { ok: false, reason: 'unavailable' };
      } finally {
        this.deps.clearTimeout(abortTimer);
        if (this.controller === controller) this.controller = null;
        if (!received && this.stopped) return { ok: false, reason: 'unavailable' };
      }
    }

    onConnected(sync) {
      if (this.stopped) return;
      this.everConnected = true;
      this.owner.setState({
        state: 'connected',
        reason: null,
        count: Number.isInteger(sync.clients) ? sync.clients : null,
      });
      const sig = `${sync.stitchSig || ''}|${sync.epoch}`;
      if (!this.forceResync && sig === this.lastStitchSig) return;
      this.forceResync = false;
      this.lastStitchSig = sig;
      const engine = this.deps.getEngine?.();
      if (engine && typeof engine.resync === 'function') {
        engine.resync(
          sync.seed,
          sync.epoch,
          bounded(sync.worldWidth, 0, 0, SYNC_MAX_WORLD_PX),
          bounded(sync.worldHeight, 0, 0, SYNC_MAX_WORLD_PX),
          bounded(sync.originX, 0, -SYNC_MAX_ORIGIN_PX, SYNC_MAX_ORIGIN_PX),
          bounded(sync.originY, 0, -SYNC_MAX_ORIGIN_PX, SYNC_MAX_ORIGIN_PX),
          Number.isFinite(sync.fixedViewX) ? bounded(sync.fixedViewX, 0, 0, SYNC_MAX_WORLD_PX) : null,
          Number.isFinite(sync.fixedViewY) ? bounded(sync.fixedViewY, 0, 0, SYNC_MAX_WORLD_PX) : null,
        );
      }
    }

    async stop() {
      if (this.stopped) return;
      this.stopped = true;
      if (this.timer) this.deps.clearTimeout(this.timer);
      this.timer = 0;
      try { this.deps.getDocument?.()?.removeEventListener('visibilitychange', this.onVisibility); } catch (_) {}
      try { this.controller?.abort(); } catch (_) {}
      this.controller = null;
      const fetchImpl = this.deps.fetchImpl;
      const target = this.serverHandle ? this.ownUrl() : this.config.syncUrl;
      if (this.everConnected && typeof fetchImpl === 'function') {
        try {
          const cleanup = fetchImpl(`${target}?id=${encodeURIComponent(this.clientId)}`, { method: 'DELETE', keepalive: true });
          cleanup?.catch?.(noop);
        } catch (_) {}
      }
      const handle = this.serverHandle;
      this.serverHandle = null;
      if (handle) {
        try { await handle.close(); } catch (_) {}
      }
    }
  }

  class SyncRuntime {
    constructor(options = {}) {
      this.deps = {
        fetchImpl: options.fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null),
        getEngine: options.getEngine || (() => null),
        getDocument: options.getDocument || (() => (typeof document !== 'undefined' ? document : null)),
        setTimeout: options.setTimeout || ((callback, delay) => globalThis.setTimeout(callback, delay)),
        clearTimeout: options.clearTimeout || (handle => globalThis.clearTimeout(handle)),
      };
      this.http = Object.prototype.hasOwnProperty.call(options, 'http') ? options.http : detectHttp();
      this.intervalMs = options.intervalMs || SYNC_INTERVAL_MS;
      this.defaultPort = options.defaultPort || 47621;
      this.defaultUrl = options.defaultUrl || syncUrlForPort(this.defaultPort);
      this.timeoutMs = options.timeoutMs || SYNC_TIMEOUT_MS;
      this.maxBackoffMs = options.maxBackoffMs || SYNC_BACKOFF_MAX_MS;
      this.listeners = new Set();
      this.session = null;
      this.generation = 0;
      this.configKey = '';
      this.state = { state: 'disabled', reason: null, count: null };
    }

    get supportsServer() { return Boolean(this.http); }

    subscribe(listener) {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }

    setState(next) {
      if (this.state.state === next.state && this.state.reason === next.reason && this.state.count === next.count) return;
      this.state = next;
      for (const listener of [...this.listeners]) {
        try { listener(this.state); } catch (_) {}
      }
    }

    getState() { return this.state; }

    setConfig(raw) {
      const config = normalizeSyncPreferences(raw);
      const key = JSON.stringify(config);
      if (key === this.configKey) return Promise.resolve();
      this.configKey = key;
      const token = ++this.generation;
      const previous = this.session;
      if (previous) this.session = null;
      if (!config.syncEnabled) {
        this.setState({ state: 'disabled', reason: null, count: null });
        return previous ? previous.stop() : Promise.resolve();
      }
      this.setState({ state: 'starting', reason: null, count: null });
      const next = new SyncSession(this, config, token);
      const start = () => {
        if (this.generation !== token) return Promise.resolve();
        this.session = next;
        return next.start();
      };
      return (previous ? previous.stop() : Promise.resolve()).then(start, start);
    }

    forceResync() {
      this.session?.forceNextSync();
    }

    stop() {
      ++this.generation;
      const previous = this.session;
      this.session = null;
      this.configKey = '';
      this.setState({ state: 'disabled', reason: null, count: null });
      return previous ? previous.stop() : Promise.resolve();
    }
  }

  const api = { SyncRuntime, SyncSession, SYNC_INTERVAL_MS, SYNC_TIMEOUT_MS, SYNC_BACKOFF_MAX_MS };
  root.__SIYUAN_ASCII_SHARKS_RUNTIME__ = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
