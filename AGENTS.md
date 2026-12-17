# AGENTS.md — siyuan-ascii-sharks

## Project Overview
Native SiYuan Note plugin (`siyuan-ascii-sharks`) providing a lightweight 60 FPS procedural ASCII Sharks canvas backdrop (adapted from MIT-licensed `stackedlol/ascii-sharks`), auto Light/Dark theme tracking, native live-preview Settings dialog with auto-save, and optional localhost cross-window sync (`http://127.0.0.1:47621/sync`).

- **GitHub Repository**: `https://github.com/DNXB-GO/siyuan-ascii-sharks` (`origin` via SSH)
- **SiYuan Marketplace PR**: `https://github.com/siyuan-note/bazaar/pull/2678`

## Directory Structure
- `src/ascii_sharks_engine.js` — Deterministic Canvas2D ASCII Sharks physics & renderer engine (supports optional cross-window `syncMode`).
- `src/plugin.js` — SiYuan `Plugin` entry (`onload`, `onunload`, `Setting` panel, theme observer, optional sync bridge polling).
- `index.js` — Compiled plugin bundle (`src/ascii_sharks_engine.js` + `src/plugin.js`). Always regenerate via `./build_and_install.sh` rather than editing `index.js` directly.
- `plugin.json` — Official SiYuan Marketplace manifest (`name` must match repo name `siyuan-ascii-sharks`; `zh-CN` & `default` localization).
- `icon.png` — `160x160` PNG, must stay `<= 64 KiB` for Bazaar CI.
- `preview.png` — `1024x768` PNG, must stay `<= 512 KiB` for Bazaar CI.
- `docs/` — Animated preview GIFs (`demo-light.gif`, `demo-dark.gif`) and WeChat donation QR (`donate-wechat.jpg`).
- `.github/workflows/release.yml` — Pushing a `v*` tag automatically builds `index.js` + `package.zip` and publishes a GitHub Release.

## Build & Local Install Rules
- Run `./build_and_install.sh` to build `index.js`, generate `package.zip` (ignored by git), and install locally into `/Users/chengdashun/Workspace/siyuan/data/plugins/siyuan-ascii-sharks`.
- **NEVER use symlinks** when installing to SiYuan's `data/plugins/` directory; always copy real files (`cp`), including `docs/`.
- **NEVER modify `/Applications/SiYuan.app`** or break its macOS code signature.
- Keep `DEFAULT_CONFIG.syncEnabled = false` in `src/plugin.js` for public marketplace users so the plugin runs cleanly standalone with zero localhost connection errors.

## Release Workflow
1. Update `version` in `plugin.json` (e.g. `1.0.1`).
2. Run `./build_and_install.sh` and verify `node --check index.js` + local SiYuan reload.
3. Commit and push to `origin main`, then tag and push `v1.0.1` (`git tag v1.0.1 && git push origin v1.0.1`) to trigger `.github/workflows/release.yml`.
