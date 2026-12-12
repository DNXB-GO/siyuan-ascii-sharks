/*
 * SiYuan Note Plugin: ASCII Sharks Backdrop
 * Uses bundled window.__AGY_ASCII_SHARKS_ENGINE__ and optional localhost sync bridge (127.0.0.1:47621).
 */
const { Plugin, Setting } = require('siyuan');

const CANVAS_ID = 'siyuan-ascii-sharks-canvas';
const STYLE_ID = 'siyuan-ascii-sharks-style';
const SYNC_URL = 'http://127.0.0.1:47621/sync';
const CONFIG_FILE = 'config.json';

const DEFAULT_CONFIG = {
  sharkCount: 5,
  fishCount: 95,
  cellWidth: 8,
  fps: 60,
  opacity: 94,
  paperOpacity: 84,
  syncEnabled: false,
};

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

function clampNum(v, lo, hi, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, n));
}

function normalizeConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    sharkCount: Math.round(clampNum(src.sharkCount, 1, 8, DEFAULT_CONFIG.sharkCount)),
    fishCount: Math.round(clampNum(src.fishCount, 0, 200, DEFAULT_CONFIG.fishCount)),
    cellWidth: Math.round(clampNum(src.cellWidth, 6, 14, DEFAULT_CONFIG.cellWidth)),
    fps: [15, 30, 60].includes(Number(src.fps)) ? Number(src.fps) : DEFAULT_CONFIG.fps,
    opacity: Math.round(clampNum(src.opacity, 30, 100, DEFAULT_CONFIG.opacity)),
    paperOpacity: Math.round(clampNum(src.paperOpacity, 40, 98, DEFAULT_CONFIG.paperOpacity)),
    syncEnabled: src.syncEnabled !== false,
  };
}

class AsciiSharksPlugin extends Plugin {
  engine = null;
  canvas = null;
  styleEl = null;
  themeObs = null;
  syncTimer = 0;
  clientId = 'siyuan:' + Math.random().toString(36).slice(2, 10);
  lastStitchSig = '';
  isLight = true;
  cfg = { ...DEFAULT_CONFIG };

  async onload() {
    try {
      const saved = await this.loadData(CONFIG_FILE);
      this.cfg = normalizeConfig(saved);
    } catch (_) {
      this.cfg = { ...DEFAULT_CONFIG };
    }
    this.isLight = detectLightMode();
    this.initSetting();
    this.applyStyle(this.isLight);
    this.mountEngine();
    this.watchThemeMode();
    this.restartSyncLoop();
  }

  onunload() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = 0;
    }
    this.stopSyncLoop(true);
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

  saveTimer = 0;

  scheduleAutoSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      this.saveTimer = 0;
      this.saveData(CONFIG_FILE, this.cfg).catch(() => {});
    }, 180);
  }

  initSetting() {
    let draft = { ...this.cfg };
    const controls = {};

    const makeRangeRow = (key, min, max, step, val, unit, onChange) => {
      const wrap = document.createElement('div');
      wrap.className = 'fn__size200';
      wrap.style.display = 'flex';
      wrap.style.flexDirection = 'column';
      wrap.style.alignItems = 'stretch';
      wrap.style.gap = '2px';
      wrap.style.flexShrink = '0';

      const label = document.createElement('div');
      label.style.fontSize = '12px';
      label.style.lineHeight = '1.2';
      label.style.textAlign = 'center';
      label.style.fontWeight = '600';
      label.style.fontVariantNumeric = 'tabular-nums';
      label.style.color = 'var(--b3-theme-on-surface)';
      label.textContent = `${val}${unit}`;

      const input = document.createElement('input');
      input.type = 'range';
      input.className = 'b3-slider';
      input.style.width = '100%';
      input.style.boxSizing = 'border-box';
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(val);

      input.addEventListener('input', () => {
        const n = Number(input.value);
        label.textContent = `${n}${unit}`;
        onChange(n);
      });
      controls[key] = { set: (v) => { input.value = String(v); label.textContent = `${v}${unit}`; } };
      wrap.appendChild(label);
      wrap.appendChild(input);
      return wrap;
    };

    const applyDraft = (rebuildEngine) => {
      this.cfg = normalizeConfig(draft);
      this.applyStyle(this.isLight);
      this.scheduleAutoSave();
      if (rebuildEngine) {
        this.lastStitchSig = '';
        this.mountEngine();
        this.restartSyncLoop();
      } else if (this.engine) {
        this.engine.maxFps = this.cfg.fps;
        this.engine.idleFps = this.cfg.fps;
      }
    };

    this.setting = new Setting({
      confirmCallback: () => {
        this.cfg = normalizeConfig(draft);
        this.saveData(CONFIG_FILE, this.cfg).catch(() => {});
        this.applyStyle(this.isLight);
        this.lastStitchSig = '';
        this.mountEngine();
        this.restartSyncLoop();
      },
      destroyCallback: () => {
        draft = { ...this.cfg };
      },
    });

    this.setting.addItem({
      title: '鲨鱼数量',
      description: '同时游动的鲨鱼条数（1–8 条；跨屏同步时建议保持默认 5 条以与 Antigravity / DSH 完全一致）',
      createActionElement: () => makeRangeRow('sharkCount', 1, 8, 1, draft.sharkCount, ' 条', (n) => {
        draft.sharkCount = n;
        applyDraft(true);
      }),
    });

    this.setting.addItem({
      title: '小鱼数量',
      description: '伴游鱼群数量（0–200 条，0 表示只显示鲨鱼）',
      createActionElement: () => makeRangeRow('fishCount', 0, 200, 5, draft.fishCount, ' 条', (n) => {
        draft.fishCount = n;
        applyDraft(true);
      }),
    });

    this.setting.addItem({
      title: '像素块密度（字符格子尺寸）',
      description: '数值越小像素越细腻密集，数值越大越粗犷复古（6–14 px，默认 8 px）',
      createActionElement: () => makeRangeRow('cellWidth', 6, 14, 1, draft.cellWidth, ' px', (n) => {
        draft.cellWidth = n;
        applyDraft(true);
      }),
    });

    this.setting.addItem({
      title: '刷新帧率',
      description: '60 FPS 最丝滑；30 / 15 FPS 更省电',
      createActionElement: () => {
        const sel = document.createElement('select');
        sel.className = 'b3-select fn__flex-center fn__size200';
        for (const f of [60, 30, 15]) {
          const opt = document.createElement('option');
          opt.value = String(f);
          opt.textContent = `${f} FPS`;
          sel.appendChild(opt);
        }
        sel.value = String(draft.fps);
        sel.addEventListener('change', () => {
          draft.fps = Number(sel.value);
          applyDraft(false);
        });
        controls.fps = { set: (v) => { sel.value = String(v); } };
        return sel;
      },
    });

    this.setting.addItem({
      title: '鲨鱼背景不透明度',
      description: '控制背景鲨鱼的深浅（30%–100%）',
      createActionElement: () => makeRangeRow('opacity', 30, 100, 2, draft.opacity, '%', (n) => {
        draft.opacity = n;
        applyDraft(false);
      }),
    });

    this.setting.addItem({
      title: '正文阅读区遮罩不透明度',
      description: '越高文字越清晰，越低越透出背后鲨鱼（40%–98%）',
      createActionElement: () => makeRangeRow('paperOpacity', 40, 98, 2, draft.paperOpacity, '%', (n) => {
        draft.paperOpacity = n;
        applyDraft(false);
      }),
    });

    this.setting.addItem({
      title: '跨屏无缝衔接同步',
      description: '自动连接本机守护进程，与 Antigravity / DeepSeek Harness 按左右窗口位置 0 像素拼接游动',
      createActionElement: () => {
        const sw = document.createElement('input');
        sw.type = 'checkbox';
        sw.className = 'b3-switch fn__flex-center';
        sw.checked = Boolean(draft.syncEnabled);
        sw.addEventListener('change', () => {
          draft.syncEnabled = sw.checked;
          applyDraft(true);
        });
        controls.syncEnabled = { set: (v) => { sw.checked = Boolean(v); } };
        return sw;
      },
    });

    this.setting.addItem({
      title: '恢复默认设置',
      description: '一键重置为默认参数（5 条鲨鱼、95 条小鱼、8 px、60 FPS）',
      createActionElement: () => {
        const btn = document.createElement('button');
        btn.className = 'b3-button b3-button--outline fn__flex-center fn__size200';
        btn.textContent = '恢复默认';
        btn.addEventListener('click', () => {
          draft = { ...DEFAULT_CONFIG };
          for (const [k, ctrl] of Object.entries(controls)) {
            if (ctrl && typeof ctrl.set === 'function') ctrl.set(draft[k]);
          }
          applyDraft(true);
        });
        return btn;
      },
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

  async pollSyncBridge() {
    if (!this.cfg.syncEnabled || document.hidden || !this.engine) return;
    try {
      const res = await fetch(SYNC_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: this.clientId,
          appName: 'siyuan',
          sx: typeof window.screenX === 'number' ? window.screenX : 0,
          sy: typeof window.screenY === 'number' ? window.screenY : 0,
          iw: window.innerWidth || 1280,
          ih: window.innerHeight || 800,
        }),
      });
      if (!res.ok) return;
      const sync = await res.json();
      if (!sync || !Number.isFinite(sync.seed) || !Number.isFinite(sync.epoch)) return;
      const sig = `${sync.stitchSig || ''}|${sync.epoch}`;
      if (sig !== this.lastStitchSig) {
        this.lastStitchSig = sig;
        if (typeof this.engine.resync === 'function') {
          this.engine.resync(
            sync.seed,
            sync.epoch,
            sync.worldWidth || 0,
            sync.worldHeight || 0,
            sync.originX || 0,
            sync.originY || 0,
            typeof sync.fixedViewX === 'number' ? sync.fixedViewX : null,
            typeof sync.fixedViewY === 'number' ? sync.fixedViewY : null
          );
        }
      }
    } catch (_) {
      // Daemon offline: keep running standalone seamlessly
    }
  }

  stopSyncLoop(notifyDelete = false) {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = 0;
    }
    if (notifyDelete) {
      try {
        fetch(`${SYNC_URL}?id=${encodeURIComponent(this.clientId)}`, { method: 'DELETE' }).catch(() => {});
      } catch (_) {}
    }
  }

  restartSyncLoop() {
    this.stopSyncLoop(!this.cfg.syncEnabled);
    if (!this.cfg.syncEnabled) return;
    this.pollSyncBridge();
    this.syncTimer = setInterval(() => this.pollSyncBridge(), 2000);
  }
}

module.exports = AsciiSharksPlugin;
