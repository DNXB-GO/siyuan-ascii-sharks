/*
 * SiYuan Note Plugin: ASCII Sharks Backdrop
 * Uses window.__AGY_ASCII_SHARKS_ENGINE__ and optional localhost sync bridge (127.0.0.1:47621).
 */
const { Plugin, Setting } = require('siyuan');
const {
  DEFAULT_APPEARANCE,
  DEFAULT_SYNC,
  normalizeAppearanceConfig,
  normalizeSyncPreferences,
  pickAppearance,
  pickSync,
} = globalThis.__SIYUAN_ASCII_SHARKS_SETTINGS__;
const { SyncRuntime } = globalThis.__SIYUAN_ASCII_SHARKS_RUNTIME__;
const { createSettingsView } = globalThis.__SIYUAN_ASCII_SHARKS_SETTINGS_VIEW__;

const CANVAS_ID = 'siyuan-ascii-sharks-canvas';
const STYLE_ID = 'siyuan-ascii-sharks-style';
const APPEARANCE_FILE = 'appearance.json';
const SYNC_FILE = 'sync.json';
const LEGACY_FILE = 'config.json';

const SHARK_POOL = [
  { kind: 'whale', size: 1.0 },
  { kind: 'greathammer', size: 0.9 },
  { kind: 'thresher', size: 0.84 },
  { kind: 'tiger', size: 0.78 },
  { kind: 'hammerhead', size: 0.74 },
  { kind: 'zebra', size: 0.72 },
  { kind: 'tiger', size: 0.68 },
  { kind: 'hammerhead', size: 0.64 },
];

function detectLightMode() {
  try {
    const mode = document.documentElement.getAttribute('data-theme-mode');
    if (mode === 'light') return true;
    if (mode === 'dark') return false;
    const bg = getComputedStyle(document.body).backgroundColor || '';
    const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (m) {
      const lum = (Number(m[1]) * 299 + Number(m[2]) * 587 + Number(m[3]) * 114) / 1000;
      return lum > 128;
    }
  } catch (_) {}
  return true;
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

class AsciiSharksPlugin extends Plugin {
  engine = null;
  canvas = null;
  styleEl = null;
  themeObs = null;
  isLight = true;
  cfg = { ...DEFAULT_APPEARANCE, ...DEFAULT_SYNC };
  acceptedAppearance = { ...DEFAULT_APPEARANCE };
  acceptedSync = { ...DEFAULT_SYNC };
  writeQueues = new Map();

  async onload() {
    const legacy = await this.loadSection(LEGACY_FILE, null);
    const storedAppearance = await this.loadSection(APPEARANCE_FILE, legacy);
    const storedSync = await this.loadSection(SYNC_FILE, legacy);
    this.acceptedAppearance = normalizeAppearanceConfig(storedAppearance);
    this.acceptedSync = normalizeSyncPreferences(storedSync);
    this.cfg = { ...this.acceptedAppearance, ...this.acceptedSync };
    this.isLight = detectLightMode();

    this.runtime = new SyncRuntime({
      getEngine: () => this.engine,
    });
    this.initSetting();
    this.applyStyle(this.isLight);
    this.mountEngine();
    this.watchThemeMode();
    void this.runtime.setConfig(this.acceptedSync).catch(() => {});
  }

  async onunload() {
    if (this.settingsView) {
      this.settingsView.dispose();
      this.settingsView = null;
    }
    if (this.runtime) {
      try { void this.runtime.stop(); } catch (_) {}
      this.runtime = null;
    }
    if (this.themeObs) {
      try { this.themeObs.disconnect(); } catch (_) {}
      this.themeObs = null;
    }
    this.destroyEngine();
    if (this.styleEl) {
      this.styleEl.remove();
      this.styleEl = null;
    }
    const staleStyle = document.getElementById(STYLE_ID);
    if (staleStyle) staleStyle.remove();
  }

  async loadSection(name, fallback) {
    try {
      const stored = await this.loadData(name);
      if (isRecord(stored) && Object.keys(stored).length > 0) return stored;
    } catch (_) {}
    return isRecord(fallback) ? fallback : {};
  }

  persistSection(file, value) {
    const prior = this.writeQueues.get(file) || Promise.resolve();
    const write = prior.catch(() => {}).then(() => this.saveData(file, value));
    this.writeQueues.set(file, write.catch(() => {}));
    return write;
  }

  async saveAppearance(raw) {
    const next = pickAppearance(raw);
    try {
      await this.persistSection(APPEARANCE_FILE, next);
    } catch (_) {
      return false;
    }
    this.acceptedAppearance = next;
    this.cfg = { ...this.acceptedAppearance, ...this.acceptedSync };
    this.applyStyle(this.isLight);
    this.mountEngine();
    if (this.runtime) this.runtime.forceResync();
    return true;
  }

  async saveSync(raw) {
    const next = pickSync(raw);
    const enabledChanged = next.syncEnabled !== this.acceptedSync.syncEnabled;
    try {
      await this.persistSection(SYNC_FILE, next);
    } catch (_) {
      return false;
    }
    this.acceptedSync = next;
    this.cfg = { ...this.acceptedAppearance, ...this.acceptedSync };
    if (this.runtime) {
      try { await this.runtime.setConfig(next); } catch (_) {}
    }
    if (enabledChanged) this.mountEngine();
    if (enabledChanged && this.runtime) this.runtime.forceResync();
    return true;
  }

  destroyEngine() {
    if (this.engine && typeof this.engine.destroy === 'function') {
      try { this.engine.destroy(); } catch (_) {}
    }
    this.engine = null;
    if (this.canvas) {
      this.canvas.remove();
      this.canvas = null;
    }
    const staleCanvas = document.getElementById(CANVAS_ID);
    if (staleCanvas) staleCanvas.remove();
  }

  initSetting() {
    const adapter = {
      getAppearance: () => this.acceptedAppearance,
      getSync: () => this.acceptedSync,
      getSyncStatus: () => this.runtime.getState(),
      subscribeSync: listener => this.runtime.subscribe(listener),
      supportsSyncServer: () => this.runtime.supportsServer,
      saveAppearance: next => this.saveAppearance(next),
      saveSync: next => this.saveSync(next),
    };
    this.settingsView = createSettingsView(adapter, document);
    this.setting = new Setting({
      destroyCallback: () => this.settingsView?.onClose(),
    });
    this.setting.addItem({
      title: '跨屏同步',
      direction: 'row',
      createActionElement: () => this.settingsView.syncElement,
    });
    this.setting.addItem({
      title: '画面',
      description: '画面参数修改形成草稿，点击「保存」后生效；放弃只会丢弃草稿。',
      direction: 'row',
      createActionElement: () => this.settingsView.sceneElement,
    });
  }

  applyStyle(isLight) {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(style);
    }
    this.styleEl = style;

    const stageBg = isLight ? '#fafafa' : '#111114';
    const sharkOpacity = (this.cfg.opacity / 100).toFixed(2);
    const paperAlpha = (this.cfg.paperOpacity / 100).toFixed(2);
    const sidebarBg = isLight ? 'rgba(255, 255, 255, 0.62)' : 'rgba(20, 20, 24, 0.58)';
    const barBg = isLight ? 'rgba(255, 255, 255, 0.78)' : 'rgba(22, 22, 26, 0.76)';
    const paperBg = isLight ? `rgba(255, 255, 255, ${paperAlpha})` : `rgba(22, 22, 26, ${paperAlpha})`;

    style.textContent = `
      html, body {
        background: ${stageBg} !important;
        background-color: ${stageBg} !important;
      }
      #${CANVAS_ID} {
        position: fixed !important;
        inset: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        z-index: 0 !important;
        pointer-events: none !important;
        display: block !important;
        opacity: ${sharkOpacity} !important;
        font-family: ui-monospace, "SF Mono", Menlo, Monaco, Consolas, monospace !important;
      }
      #layouts,
      .toolbar,
      .status,
      .dock {
        position: relative !important;
        z-index: 1 !important;
      }
      .toolbar,
      .status,
      .dock {
        background-color: ${barBg} !important;
      }
      #layouts,
      .layout__center,
      .layout-tab-container,
      .protyle,
      .protyle-content,
      .protyle-background {
        background: transparent !important;
        background-color: transparent !important;
      }
      .protyle-wysiwyg {
        background-color: ${paperBg} !important;
        border-radius: 12px !important;
      }
      .layout__dockl,
      .layout__dockr,
      .layout__dockb,
      .sy__file,
      .sy__outline,
      .sy__backlink,
      .sy__bookmark,
      .sy__tag,
      .sy__graph {
        background-color: ${sidebarBg} !important;
      }
      .layout-tab-bar {
        background-color: ${barBg} !important;
      }
    `;
  }

  mountEngine() {
    const api = window.__AGY_ASCII_SHARKS_ENGINE__;
    if (!api || !document.body) return;
    this.destroyEngine();

    const canvas = document.createElement('canvas');
    canvas.id = CANVAS_ID;
    canvas.setAttribute('aria-hidden', 'true');
    document.body.prepend(canvas);
    this.canvas = canvas;

    const sharks = SHARK_POOL.slice(0, this.cfg.sharkCount);
    this.engine = new api.OceanEngine(canvas, sharks, {
      theme: this.isLight ? 'light' : 'dark',
      fish: this.cfg.fishCount,
      pointer: !this.cfg.syncEnabled,
      clearCentre: false,
      contain: true,
      maxDpr: 1.5,
      maxFps: this.cfg.fps,
      idleFps: this.cfg.fps,
      cellWidth: this.cfg.cellWidth,
    });
  }

  watchThemeMode() {
    try {
      this.themeObs = new MutationObserver(() => {
        const nextLight = detectLightMode();
        if (nextLight !== this.isLight) {
          this.isLight = nextLight;
          this.applyStyle(this.isLight);
          if (this.engine && this.engine.renderer) {
            this.engine.renderer.setTheme(this.isLight ? 'light' : 'dark');
          }
        }
      });
      this.themeObs.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme-mode', 'data-light-theme', 'data-dark-theme'],
      });
    } catch (_) {}
  }
}

module.exports = AsciiSharksPlugin;
