/*
 * Pure settings model shared by the SiYuan plugin and its tests.
 * Appearance values and sync preferences deliberately normalize independently.
 */
(function (root) {
  const SYNC_DEFAULT_PORT = 47621;
  const SYNC_DEFAULT_URL = 'http://127.0.0.1:47621/sync';
  const SYNC_ROLES = ['auto', 'client', 'server'];
  const APPEARANCE_KEYS = ['sharkCount', 'fishCount', 'cellWidth', 'fps', 'opacity', 'paperOpacity'];
  const DEFAULT_APPEARANCE = Object.freeze({
    sharkCount: 5,
    fishCount: 95,
    cellWidth: 8,
    fps: 60,
    opacity: 94,
    paperOpacity: 84,
  });
  const DEFAULT_SYNC = Object.freeze({
    syncEnabled: false,
    syncRole: 'auto',
    syncUrl: SYNC_DEFAULT_URL,
    syncListenPort: SYNC_DEFAULT_PORT,
  });
  const DEFAULT_CONFIG = Object.freeze({ ...DEFAULT_APPEARANCE, ...DEFAULT_SYNC });

  function clampNumber(value, lo, hi, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
  }

  function normalizeAppearanceConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      sharkCount: Math.round(clampNumber(src.sharkCount, 1, 8, DEFAULT_APPEARANCE.sharkCount)),
      fishCount: Math.round(clampNumber(src.fishCount, 0, 200, DEFAULT_APPEARANCE.fishCount)),
      cellWidth: Math.round(clampNumber(src.cellWidth, 6, 14, DEFAULT_APPEARANCE.cellWidth)),
      fps: [15, 30, 60].includes(Number(src.fps)) ? Number(src.fps) : DEFAULT_APPEARANCE.fps,
      opacity: Math.round(clampNumber(src.opacity, 30, 100, DEFAULT_APPEARANCE.opacity)),
      paperOpacity: Math.round(clampNumber(src.paperOpacity, 40, 98, DEFAULT_APPEARANCE.paperOpacity)),
    };
  }

  /** Accept only a plain loopback HTTP endpoint ending in /sync. */
  function normalizeSyncUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    let url;
    try {
      url = new URL(value.trim());
    } catch (_) {
      return null;
    }
    if (url.protocol !== 'http:' || url.username || url.password || url.search || url.hash) return null;
    const host = url.hostname.toLowerCase();
    const loopbackIpv4 = /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)
      && host.split('.').every(part => Number(part) <= 255);
    if (host !== 'localhost' && host !== '[::1]' && !loopbackIpv4) return null;
    if (url.pathname !== '/sync' && url.pathname !== '/sync/') return null;
    url.pathname = '/sync';
    return url.href;
  }

  function normalizeSyncPort(value) {
    if (value === '' || value === null || value === undefined) return SYNC_DEFAULT_PORT;
    const number = Number(value);
    if (!Number.isFinite(number)) return SYNC_DEFAULT_PORT;
    return Math.round(clampNumber(number, 1024, 65535, SYNC_DEFAULT_PORT));
  }

  function syncUrlForPort(port) {
    return `http://127.0.0.1:${port}/sync`;
  }

  /*
   * v1.1 used syncEnabled=true to join the theme daemon. v1.2 used
   * syncMode=off/client/server. The current model remembers the chosen role
   * independently of the on/off switch, like the DSH implementation.
   */
  function normalizeSyncPreferences(src) {
    const value = src && typeof src === 'object' ? src : {};
    const legacyRole = value.syncMode === 'client' || value.syncMode === 'server' ? value.syncMode : null;
    const enabled = value.syncEnabled === true || legacyRole !== null;
    let role = SYNC_ROLES.includes(value.syncRole) ? value.syncRole : 'auto';
    if (value.syncEnabled !== true && legacyRole !== null) role = legacyRole;
    return {
      syncEnabled: enabled,
      syncRole: role,
      syncUrl: normalizeSyncUrl(value.syncUrl) || SYNC_DEFAULT_URL,
      syncListenPort: normalizeSyncPort(value.syncListenPort),
    };
  }

  function normalizeConfig(raw) {
    return { ...normalizeAppearanceConfig(raw), ...normalizeSyncPreferences(raw) };
  }

  function validateSyncSettings(config) {
    if (!config.syncEnabled) return null;
    if (config.syncRole === 'client' && !normalizeSyncUrl(config.syncUrl)) return 'invalidUrl';
    if (config.syncRole === 'server') {
      const port = Number(config.syncListenPort);
      if (!Number.isInteger(port) || port < 1024 || port > 65535) return 'invalidPort';
    }
    return null;
  }

  function pickAppearance(config) {
    return normalizeAppearanceConfig(config);
  }

  function pickSync(config) {
    return normalizeSyncPreferences(config);
  }

  const api = {
    SYNC_DEFAULT_PORT,
    SYNC_DEFAULT_URL,
    SYNC_ROLES,
    APPEARANCE_KEYS,
    DEFAULT_APPEARANCE,
    DEFAULT_SYNC,
    DEFAULT_CONFIG,
    normalizeAppearanceConfig,
    normalizeSyncUrl,
    normalizeSyncPort,
    syncUrlForPort,
    normalizeSyncPreferences,
    normalizeConfig,
    validateSyncSettings,
    pickAppearance,
    pickSync,
  };

  root.__SIYUAN_ASCII_SHARKS_SETTINGS__ = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
