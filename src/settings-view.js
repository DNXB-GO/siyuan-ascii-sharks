/*
 * Settings dialog UI. Scene values are a draft until Save; sync controls use
 * their own immediate save path and subscribe to the real runtime state.
 */
(function (root) {
  const core = root.__SIYUAN_ASCII_SHARKS_SETTINGS__ || (typeof require === 'function' ? require('./settings-core.js') : null);
  const {
    DEFAULT_APPEARANCE,
    normalizeAppearanceConfig,
    normalizeSyncPreferences,
    normalizeSyncUrl,
    validateSyncSettings,
    pickSync,
  } = core;

  const PREFIX = 'siyuan-ascii-sharks-';
  const RANGE_FIELDS = [
    { key: 'sharkCount', label: '鲨鱼数量', min: 1, max: 8, step: 1, unit: ' 条', hint: '同时游动的鲨鱼条数。' },
    { key: 'fishCount', label: '小鱼数量', min: 0, max: 200, step: 5, unit: ' 条', hint: '设置为 0 只保留鲨鱼。' },
    { key: 'cellWidth', label: '像素块密度', min: 6, max: 14, step: 1, unit: ' px', hint: '数值越小字符越细密。' },
    { key: 'opacity', label: '鲨鱼背景不透明度', min: 30, max: 100, step: 2, unit: '%', hint: 'Canvas 透明度。' },
    { key: 'paperOpacity', label: '正文阅读区遮罩不透明度', min: 40, max: 98, step: 2, unit: '%', hint: '越高越便于阅读，越低越能看见背景。' },
  ];

  const STYLE = `
    .siyuan-ascii-sharks-settings { width: 100%; max-width: 760px; margin: 8px 0; display: flex; flex-direction: column; gap: 12px; color: var(--b3-theme-on-background); }
    .siyuan-ascii-sharks-settings * { box-sizing: border-box; }
    .siyuan-ascii-sharks-settings [hidden] { display: none !important; }
    .siyuan-ascii-sharks-card { border: 1px solid var(--b3-border-color); border-radius: 10px; background: var(--b3-theme-surface); overflow: hidden; }
    .siyuan-ascii-sharks-sync-head { padding: 14px 16px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
    .siyuan-ascii-sharks-sync-copy { min-width: 0; }
    .siyuan-ascii-sharks-sync-title { font-weight: 600; font-size: 14px; }
    .siyuan-ascii-sharks-sync-desc { margin-top: 4px; color: var(--b3-theme-on-surface-light); font-size: 12px; line-height: 18px; }
    .siyuan-ascii-sharks-switch { position: relative; flex: 0 0 auto; width: 40px; height: 24px; border-radius: 12px; border: 0; padding: 0; cursor: pointer; background: var(--b3-border-color); }
    .siyuan-ascii-sharks-switch[aria-checked="true"] { background: var(--b3-theme-primary); }
    .siyuan-ascii-sharks-switch:disabled { opacity: .55; cursor: default; }
    .siyuan-ascii-sharks-switch-thumb { position: absolute; width: 18px; height: 18px; top: 3px; left: 3px; border-radius: 50%; background: var(--b3-theme-background); transition: transform .15s ease; }
    .siyuan-ascii-sharks-switch[aria-checked="true"] .siyuan-ascii-sharks-switch-thumb { transform: translateX(16px); }
    .siyuan-ascii-sharks-sync-meta { padding: 0 16px 14px; display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
    .siyuan-ascii-sharks-sync-status { display: flex; align-items: center; gap: 7px; font-size: 12px; color: var(--b3-theme-on-surface-light); }
    .siyuan-ascii-sharks-sync-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--b3-theme-on-surface-light); }
    .siyuan-ascii-sharks-sync-status[data-state="connected"] .siyuan-ascii-sharks-sync-dot { background: var(--b3-theme-primary); }
    .siyuan-ascii-sharks-sync-status[data-state="error"] .siyuan-ascii-sharks-sync-dot { background: var(--b3-theme-error); }
    .siyuan-ascii-sharks-link { border: 0; padding: 0; background: transparent; color: var(--b3-theme-primary); cursor: pointer; font-size: 12px; }
    .siyuan-ascii-sharks-link:disabled { cursor: default; opacity: .55; }
    .siyuan-ascii-sharks-error { margin: 0 16px 12px; padding: 8px 10px; border-radius: 6px; color: var(--b3-theme-error); background: color-mix(in srgb, var(--b3-theme-error) 10%, transparent); font-size: 12px; }
    .siyuan-ascii-sharks-advanced { border-top: 1px solid var(--b3-border-color); padding: 14px 16px; display: flex; flex-direction: column; gap: 12px; }
    .siyuan-ascii-sharks-field { display: flex; flex-direction: column; gap: 5px; }
    .siyuan-ascii-sharks-field-label { font-size: 13px; font-weight: 600; }
    .siyuan-ascii-sharks-select, .siyuan-ascii-sharks-input { width: 100%; min-height: 32px; padding: 5px 8px; border: 1px solid var(--b3-border-color); border-radius: 6px; background: var(--b3-theme-background); color: var(--b3-theme-on-background); }
    .siyuan-ascii-sharks-input { min-width: 0; }
    .siyuan-ascii-sharks-input-port { width: 110px; }
    .siyuan-ascii-sharks-inline { display: flex; align-items: center; gap: 8px; }
    .siyuan-ascii-sharks-hint, .siyuan-ascii-sharks-privacy, .siyuan-ascii-sharks-address { margin: 0; font-size: 12px; line-height: 18px; color: var(--b3-theme-on-surface-light); }
    .siyuan-ascii-sharks-buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .siyuan-ascii-sharks-button { min-height: 30px; padding: 4px 12px; border: 1px solid var(--b3-border-color); border-radius: 6px; background: transparent; color: var(--b3-theme-on-background); cursor: pointer; }
    .siyuan-ascii-sharks-button[data-primary] { border-color: var(--b3-theme-primary); background: var(--b3-theme-primary); color: var(--b3-theme-on-primary); }
    .siyuan-ascii-sharks-button:disabled { opacity: .5; cursor: default; }
    .siyuan-ascii-sharks-button-compact { flex: 0 0 auto; min-height: 32px; }
    .siyuan-ascii-sharks-rows { display: flex; flex-direction: column; }
    .siyuan-ascii-sharks-row { padding: 12px 16px; border-top: 1px solid var(--b3-border-color); display: flex; flex-direction: column; gap: 6px; }
    .siyuan-ascii-sharks-row:first-child { border-top: 0; }
    .siyuan-ascii-sharks-row-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
    .siyuan-ascii-sharks-row-label { font-size: 13px; font-weight: 600; }
    .siyuan-ascii-sharks-row-value { font-size: 12px; color: var(--b3-theme-on-surface-light); font-variant-numeric: tabular-nums; }
    .siyuan-ascii-sharks-range { width: 100%; }
    .siyuan-ascii-sharks-scene-footer { padding: 12px 16px; border-top: 1px solid var(--b3-border-color); display: flex; flex-direction: column; gap: 8px; }
    .siyuan-ascii-sharks-message { margin: 0; min-height: 18px; font-size: 12px; color: var(--b3-theme-on-surface-light); }
    .siyuan-ascii-sharks-message[data-kind="error"] { color: var(--b3-theme-error); }
  `;

  function h(doc, tag, attrs, ...children) {
    const el = doc.createElement(tag);
    if (attrs) {
      for (const [key, value] of Object.entries(attrs)) {
        if (value === undefined || value === null || value === false) continue;
        if (key === 'className') el.className = value;
        else if (key === 'text') el.textContent = value;
        else if (key === 'dataset') Object.assign(el.dataset, value);
        else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
        else if (value === true) el.setAttribute(key, '');
        else el.setAttribute(key, String(value));
      }
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      el.append(child);
    }
    return el;
  }

  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  function createSettingsView(adapter, doc = document) {
    const accepted = normalizeAppearanceConfig(adapter.getAppearance());
    let savedScene = accepted;
    let draft = { ...savedScene };
    let savedSync = normalizeSyncPreferences(adapter.getSync());
    let urlDraft = savedSync.syncUrl;
    let portDraft = String(savedSync.syncListenPort);
    let advanced = savedSync.syncEnabled && savedSync.syncRole !== 'auto';
    let sceneSaving = false;
    let sceneMessage = null;
    let syncPending = false;
    let syncError = null;
    let runtimeState = adapter.getSyncStatus ? adapter.getSyncStatus() : { state: 'disabled', reason: null, count: null };

    const style = h(doc, 'style', { text: STYLE });

    const nameEl = h(doc, 'span', { className: 'siyuan-ascii-sharks-sync-title', text: '共享这片海' });
    const switchBtn = h(doc, 'button', {
      type: 'button', role: 'switch', className: 'siyuan-ascii-sharks-switch',
      'aria-label': '共享这片海', 'aria-describedby': PREFIX + 'sync-description',
      onClick: toggleSync,
    }, h(doc, 'span', { className: 'siyuan-ascii-sharks-switch-thumb', 'aria-hidden': 'true' }));
    const statusEl = h(doc, 'div', { className: 'siyuan-ascii-sharks-sync-status', role: 'status' });
    const statusDot = h(doc, 'span', { className: 'siyuan-ascii-sharks-sync-dot', 'aria-hidden': 'true' });
    const statusText = h(doc, 'span');
    const statusCount = h(doc, 'span');
    const statusDetail = h(doc, 'span');
    statusEl.append(statusDot, statusText, statusCount, statusDetail);
    const advancedBtn = h(doc, 'button', {
      type: 'button', className: 'siyuan-ascii-sharks-link', 'aria-expanded': 'false',
      'aria-controls': PREFIX + 'sync-advanced', onClick: () => { advanced = !advanced; renderSync(); },
    });
    const errorEl = h(doc, 'p', { className: 'siyuan-ascii-sharks-error', role: 'alert', hidden: true });

    const syncRoot = h(doc, 'div', { className: 'siyuan-ascii-sharks-settings siyuan-ascii-sharks-sync-card' },
      style,
      h(doc, 'div', { className: 'siyuan-ascii-sharks-sync-head' },
        h(doc, 'div', { className: 'siyuan-ascii-sharks-sync-copy' },
          nameEl,
          h(doc, 'div', { id: PREFIX + 'sync-description', className: 'siyuan-ascii-sharks-sync-desc', text: '让同一台电脑上的思源窗口，以及接入同一服务的 DSH 窗口，拼成一片连续的海。' }),
        ), switchBtn),
      h(doc, 'div', { className: 'siyuan-ascii-sharks-sync-meta' }, statusEl, advancedBtn),
      errorEl,
    );

    const syncRole = h(doc, 'select', { id: PREFIX + 'sync-role', className: 'siyuan-ascii-sharks-select' });
    for (const [value, label] of [['auto', '自动（推荐）'], ['client', '连接已有服务'], ['server', '由本机提供']]) {
      syncRole.append(h(doc, 'option', { value, text: label }));
    }
    syncRole.addEventListener('change', () => applySync({ syncRole: syncRole.value }));
    const roleHint = h(doc, 'p', { className: 'siyuan-ascii-sharks-hint' });
    const roleField = h(doc, 'div', { className: 'siyuan-ascii-sharks-field' },
      h(doc, 'label', { className: 'siyuan-ascii-sharks-field-label', htmlFor: PREFIX + 'sync-role', text: '共享方式' }),
      syncRole, roleHint,
    );

    const syncUrl = h(doc, 'input', {
      id: PREFIX + 'sync-url', className: 'siyuan-ascii-sharks-input', type: 'url', inputMode: 'url',
      spellcheck: 'false', autocomplete: 'off', autocapitalize: 'off',
    });
    const urlApply = h(doc, 'button', { type: 'button', className: 'siyuan-ascii-sharks-button siyuan-ascii-sharks-button-compact', onClick: applyUrl });
    syncUrl.addEventListener('input', () => { urlDraft = syncUrl.value; syncError = null; renderSync(); });
    syncUrl.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); applyUrl(); } });
    const urlField = h(doc, 'div', { className: 'siyuan-ascii-sharks-field' },
      h(doc, 'label', { className: 'siyuan-ascii-sharks-field-label', htmlFor: PREFIX + 'sync-url', text: '同步地址' }),
      h(doc, 'div', { className: 'siyuan-ascii-sharks-inline' }, syncUrl, urlApply),
      h(doc, 'p', { className: 'siyuan-ascii-sharks-hint', text: '以 /sync 结尾的回环 http 地址。' }),
    );

    const syncPort = h(doc, 'input', {
      id: PREFIX + 'sync-port', className: 'siyuan-ascii-sharks-input siyuan-ascii-sharks-input-port', type: 'number',
      inputMode: 'numeric', min: '1024', max: '65535', step: '1',
    });
    const portApply = h(doc, 'button', { type: 'button', className: 'siyuan-ascii-sharks-button siyuan-ascii-sharks-button-compact', onClick: applyPort });
    syncPort.addEventListener('input', () => { portDraft = syncPort.value; syncError = null; renderSync(); });
    syncPort.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); applyPort(); } });
    const portField = h(doc, 'div', { className: 'siyuan-ascii-sharks-field' },
      h(doc, 'label', { className: 'siyuan-ascii-sharks-field-label', htmlFor: PREFIX + 'sync-port', text: '本机端口' }),
      h(doc, 'div', { className: 'siyuan-ascii-sharks-inline' }, syncPort, portApply),
      h(doc, 'p', { className: 'siyuan-ascii-sharks-hint', text: '回环端口，1024–65535。' }),
    );

    const joinAddress = h(doc, 'p', { className: 'siyuan-ascii-sharks-address' });
    const advancedEl = h(doc, 'div', { id: PREFIX + 'sync-advanced', className: 'siyuan-ascii-sharks-advanced' },
      roleField, urlField, portField, joinAddress,
      h(doc, 'p', { className: 'siyuan-ascii-sharks-privacy', text: '只在 127.0.0.1 本机回环地址共享，不发送到网络，也不读取笔记、文件或账号信息。' }),
    );
    syncRoot.append(advancedEl);

    const rows = h(doc, 'div', { className: 'siyuan-ascii-sharks-rows' });
    const rangeControls = {};
    for (const field of RANGE_FIELDS) {
      const id = PREFIX + field.key;
      const valueEl = h(doc, 'output', { className: 'siyuan-ascii-sharks-row-value', htmlFor: id });
      const input = h(doc, 'input', { id, className: 'siyuan-ascii-sharks-range b3-slider', type: 'range', min: field.min, max: field.max, step: field.step });
      input.addEventListener('input', () => {
        draft = normalizeAppearanceConfig({ ...draft, [field.key]: Number(input.value) });
        sceneMessage = null;
        renderScene();
      });
      rangeControls[field.key] = { input, valueEl, unit: field.unit };
      rows.append(h(doc, 'div', { className: 'siyuan-ascii-sharks-row' },
        h(doc, 'div', { className: 'siyuan-ascii-sharks-row-head' },
          h(doc, 'label', { className: 'siyuan-ascii-sharks-row-label', htmlFor: id, text: field.label }),
          valueEl,
        ), input,
        h(doc, 'p', { className: 'siyuan-ascii-sharks-hint', text: field.hint }),
      ));
    }

    const fps = h(doc, 'select', { id: PREFIX + 'fps', className: 'siyuan-ascii-sharks-select' });
    for (const value of [60, 30, 15]) fps.append(h(doc, 'option', { value: String(value), text: `${value} FPS` }));
    fps.addEventListener('change', () => {
      draft = normalizeAppearanceConfig({ ...draft, fps: Number(fps.value) });
      sceneMessage = null;
      renderScene();
    });
    rows.append(h(doc, 'div', { className: 'siyuan-ascii-sharks-row' },
      h(doc, 'label', { className: 'siyuan-ascii-sharks-row-label', htmlFor: PREFIX + 'fps', text: '刷新帧率' }),
      fps,
      h(doc, 'p', { className: 'siyuan-ascii-sharks-hint', text: '仅影响前台活跃窗口的目标帧率。' }),
    ));

    const saveBtn = h(doc, 'button', { type: 'button', className: 'siyuan-ascii-sharks-button', 'data-primary': '', onClick: saveScene });
    const discardBtn = h(doc, 'button', { type: 'button', className: 'siyuan-ascii-sharks-button', onClick: () => { draft = { ...savedScene }; sceneMessage = null; renderScene(); } });
    const resetBtn = h(doc, 'button', { type: 'button', className: 'siyuan-ascii-sharks-button', onClick: () => {
      draft = normalizeAppearanceConfig(DEFAULT_APPEARANCE);
      sceneMessage = 'resetStaged';
      renderScene();
    } });
    const sceneMessageEl = h(doc, 'p', { className: 'siyuan-ascii-sharks-message', role: 'status' });
    const sceneRoot = h(doc, 'div', { className: 'siyuan-ascii-sharks-settings siyuan-ascii-sharks-scene-card' },
      h(doc, 'div', { className: 'siyuan-ascii-sharks-card' }, rows),
      h(doc, 'div', { className: 'siyuan-ascii-sharks-scene-footer' },
        sceneMessageEl,
        h(doc, 'div', { className: 'siyuan-ascii-sharks-buttons' }, saveBtn, discardBtn, resetBtn),
      ),
    );

    function findStatusView() {
      if (!savedSync.syncEnabled) return null;
      if (runtimeState.state === 'connected') {
        return {
          state: 'connected', label: '已连接',
          count: Number.isInteger(runtimeState.count) && runtimeState.count > 1 ? ` · ${runtimeState.count} 个窗口` : '',
          detail: '',
        };
      }
      if (runtimeState.state === 'disconnected') {
        let detail = '连接没有成功。';
        if (runtimeState.reason === 'port-conflict') detail = `${savedSync.syncRole === 'server' ? savedSync.syncListenPort : 47621} 端口被占用。`;
        else if (runtimeState.reason === 'unsupported') detail = '当前思源环境不能由本机提供同步，请选择“连接已有服务”。';
        else if (runtimeState.reason === 'unavailable') detail = '没有可用的本机同步服务。';
        return { state: 'error', label: '未连接', count: '', detail };
      }
      return { state: 'connecting', label: '正在连接…', count: '', detail: '' };
    }

    function renderSync() {
      switchBtn.setAttribute('aria-checked', String(savedSync.syncEnabled));
      switchBtn.disabled = syncPending;
      const status = findStatusView();
      statusEl.hidden = !status;
      if (status) {
        statusEl.dataset.state = status.state;
        statusText.textContent = status.label;
        statusCount.textContent = status.count;
        statusDetail.textContent = status.detail;
      }
      advancedBtn.textContent = advanced ? '收起高级设置' : '高级设置';
      advancedBtn.setAttribute('aria-expanded', String(advanced));
      advancedBtn.disabled = syncPending;
      advancedEl.hidden = !advanced;
      syncRole.value = savedSync.syncRole;
      syncRole.disabled = syncPending || !savedSync.syncEnabled;
      const supportsServer = !adapter.supportsSyncServer || adapter.supportsSyncServer();
      const serverOption = syncRole.querySelector('option[value="server"]');
      if (serverOption) serverOption.disabled = !supportsServer;
      roleHint.textContent = savedSync.syncRole === 'client'
        ? '只连接本机已运行的服务，不开放端口。'
        : savedSync.syncRole === 'server'
          ? '在本机开放回环端口，当前窗口也一起加入。'
          : supportsServer ? '有同步服务就加入，没有就由本机提供一个。' : '当前环境只能加入已有服务，不能由本机提供。';
      urlField.hidden = savedSync.syncRole !== 'client';
      portField.hidden = savedSync.syncRole !== 'server';
      syncUrl.value = urlDraft;
      syncUrl.disabled = syncPending || !savedSync.syncEnabled;
      syncPort.value = portDraft;
      syncPort.disabled = syncPending || !savedSync.syncEnabled;
      urlApply.textContent = syncPending ? '正在应用…' : '应用';
      portApply.textContent = syncPending ? '正在应用…' : '应用';
      urlApply.disabled = syncPending || !savedSync.syncEnabled || urlDraft === savedSync.syncUrl;
      portApply.disabled = syncPending || !savedSync.syncEnabled || Number(portDraft) === savedSync.syncListenPort;
      const join = savedSync.syncRole === 'server' ? `http://127.0.0.1:${savedSync.syncListenPort}/sync`
        : savedSync.syncRole === 'auto' ? 'http://127.0.0.1:47621/sync' : null;
      joinAddress.hidden = !join || !savedSync.syncEnabled;
      if (join) joinAddress.textContent = `其他窗口可填写 ${join}`;
      errorEl.hidden = !syncError;
      if (syncError) errorEl.textContent = syncError;
    }

    function renderScene() {
      for (const field of RANGE_FIELDS) {
        const control = rangeControls[field.key];
        control.input.value = String(draft[field.key]);
        control.valueEl.textContent = `${draft[field.key]}${control.unit}`;
        control.input.disabled = sceneSaving;
      }
      fps.value = String(draft.fps);
      fps.disabled = sceneSaving;
      const dirty = !same(draft, savedScene);
      const atDefaults = same(draft, normalizeAppearanceConfig(DEFAULT_APPEARANCE));
      saveBtn.disabled = sceneSaving || !dirty;
      saveBtn.textContent = sceneSaving ? '正在保存…' : '保存';
      discardBtn.disabled = sceneSaving || !dirty;
      resetBtn.disabled = sceneSaving || atDefaults;
      discardBtn.textContent = '放弃';
      resetBtn.textContent = '恢复画面默认值';
      let message = '';
      let kind = '';
      if (sceneMessage === 'saved') message = '已保存。';
      else if (sceneMessage === 'saveFailed') { message = '保存失败，请检查数值后重试。'; kind = 'error'; }
      else if (sceneMessage === 'resetStaged') message = '已填入画面默认值，点击「保存」后生效。';
      else message = dirty ? '有未保存的更改' : '没有未保存的更改';
      sceneMessageEl.textContent = message;
      sceneMessageEl.dataset.kind = kind;
    }

    function renderAll() { renderSync(); renderScene(); }

    async function applySync(changes) {
      if (syncPending) return false;
      const candidate = normalizeSyncPreferences({ ...savedSync, ...changes });
      if (candidate.syncRole === 'server' && adapter.supportsSyncServer && !adapter.supportsSyncServer()) {
        syncError = '当前思源环境不能由本机提供同步，请选择“连接已有服务”。';
        renderSync();
        return false;
      }
      const problem = validateSyncSettings(candidate);
      if (problem === 'invalidUrl') {
        syncError = '请填写以 /sync 结尾的回环 http 地址。';
        renderSync();
        return false;
      }
      if (problem === 'invalidPort') {
        syncError = '请输入 1024 到 65535 的整数端口。';
        renderSync();
        return false;
      }
      syncPending = true;
      syncError = null;
      renderSync();
      let ok = false;
      try { ok = Boolean(await adapter.saveSync(pickSync(candidate))); } catch (_) { ok = false; }
      syncPending = false;
      if (ok) {
        savedSync = normalizeSyncPreferences(adapter.getSync());
        urlDraft = savedSync.syncUrl;
        portDraft = String(savedSync.syncListenPort);
        syncError = null;
      } else {
        syncError = '保存失败，请重试。';
      }
      renderSync();
      return ok;
    }

    function toggleSync() { void applySync({ syncEnabled: !savedSync.syncEnabled }); }

    function applyUrl() {
      if (urlDraft === savedSync.syncUrl) return;
      const normalized = normalizeSyncUrl(urlDraft);
      if (!normalized) {
        syncError = '请填写以 /sync 结尾的回环 http 地址。';
        renderSync();
        return;
      }
      urlDraft = normalized;
      void applySync({ syncUrl: normalized });
    }

    function applyPort() {
      if (Number(portDraft) === savedSync.syncListenPort && /^\d+$/.test(portDraft)) return;
      const value = Number(portDraft);
      if (!/^\d+$/.test(portDraft) || !Number.isInteger(value) || value < 1024 || value > 65535) {
        syncError = '请输入 1024 到 65535 的整数端口。';
        renderSync();
        return;
      }
      void applySync({ syncListenPort: value });
    }

    async function saveScene() {
      if (sceneSaving || same(draft, savedScene)) return;
      sceneSaving = true;
      sceneMessage = null;
      renderScene();
      let ok = false;
      try { ok = Boolean(await adapter.saveAppearance(normalizeAppearanceConfig(draft))); } catch (_) { ok = false; }
      sceneSaving = false;
      if (ok) {
        savedScene = normalizeAppearanceConfig(adapter.getAppearance());
        draft = { ...savedScene };
        sceneMessage = 'saved';
      } else {
        sceneMessage = 'saveFailed';
      }
      renderScene();
    }

    function onClose() {
      if (!sceneSaving) {
        draft = { ...savedScene };
        sceneMessage = null;
      }
      urlDraft = savedSync.syncUrl;
      portDraft = String(savedSync.syncListenPort);
      syncError = null;
      renderAll();
    }

    const unsubscribe = adapter.subscribeSync ? adapter.subscribeSync(state => {
      runtimeState = state;
      renderSync();
    }) : () => {};

    renderAll();
    return {
      syncElement: syncRoot,
      sceneElement: sceneRoot,
      onClose,
      dispose: () => { if (typeof unsubscribe === 'function') unsubscribe(); },
    };
  }

  const api = { createSettingsView };
  root.__SIYUAN_ASCII_SHARKS_SETTINGS_VIEW__ = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
