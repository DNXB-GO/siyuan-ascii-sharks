# AGENTS.md — siyuan-ascii-sharks

## Project Overview
Native SiYuan Note plugin (`siyuan-ascii-sharks`) providing a lightweight 60 FPS procedural ASCII Sharks canvas backdrop (adapted from MIT-licensed `stackedlol/ascii-sharks`), auto Light/Dark theme tracking, a native settings dialog with staged scene saves and immediately saved cross-window sync, and an optional loopback sync service (`http://127.0.0.1:47621/sync`).

- **GitHub Repository**: `https://github.com/DNXB-GO/siyuan-ascii-sharks` (`origin` via SSH)
- **SiYuan Marketplace PR**: `https://github.com/siyuan-note/bazaar/pull/2678`

## Directory Structure
- `src/ascii_sharks_engine.js` — Deterministic Canvas2D ASCII Sharks physics & renderer engine (supports optional cross-window `syncMode`).
- `src/plugin.js` — SiYuan `Plugin` entry (`onload`, `onunload`, settings wiring, theme observer, engine lifecycle).
- `src/settings-core.js` — Pure defaults, normalization, legacy migration and loopback URL/port validation shared by UI and tests.
- `src/sync-protocol.js` — Testable sync protocol coordinator and local HTTP service endpoints.
- `src/sync-runtime.js` — Per-window poller and service ownership (`auto` / `client` / `server`), backoff, real status, cleanup.
- `src/settings-view.js` — Native-dialog DOM for staged scene controls and the live sync card.
- `index.js` — Generated plugin bundle (engine + settings modules + plugin). Always regenerate via `./build_and_install.sh` rather than editing `index.js` directly.
- `tests/` — `node --test` coverage for normalization, protocol, ownership, conflicts, cleanup.
- `plugin.json` — Official SiYuan Marketplace manifest (`name` must match repo name `siyuan-ascii-sharks`; `zh-CN` & `default` localization).
- `icon.png` — `160x160` PNG, must stay `<= 64 KiB` for Bazaar CI.
- `preview-multiscreen.webp` — `1024x512` (2:1) animated WebP marketplace cover recorded from the real engine: four shark species at distinct real-time speeds and paths across three displays, 88 frames. The versioned filename avoids stale CDN/browser caches; it must stay `<= 512 KiB` for Bazaar CI. GIF is not an accepted preview format.
- `docs/` — Animated preview GIFs (`demo-light.gif`, `demo-dark.gif`) and WeChat donation QR (`donate-wechat.jpg`).
- `.github/workflows/release.yml` — Pushing a `v*` tag automatically builds `index.js` + `package.zip` and publishes a GitHub Release.

Persisted plugin data uses separate `appearance.json` and `sync.json` files (so immediate sync writes cannot commit scene drafts); old `config.json` values remain a read fallback and are never deleted.

## Build & Local Install Rules
- Run `./build_and_install.sh` to build `index.js`, generate `package.zip` (ignored by git), and install locally into `/Users/chengdashun/Workspace/siyuan/data/plugins/siyuan-ascii-sharks`.
- **NEVER use symlinks** when installing to SiYuan's `data/plugins/` directory; always copy real files (`cp`), including `docs/`.
- **NEVER modify `/Applications/SiYuan.app`** or break its macOS code signature.
- Keep sync off by default (`DEFAULT_SYNC.syncEnabled = false` in `src/settings-core.js`) so public marketplace users run standalone with zero localhost connection attempts.

## Release Workflow

The installed SiYuan marketplace plugin follows the **Latest GitHub Release** and Bazaar's indexed `package.zip`, not the `main` branch. The plugin is already listed in Bazaar, so an ordinary update does not need another Bazaar PR. After a merged listing, Bazaar's Stage workflow normally refreshes the offering about once an hour.

1. Update `version` in `plugin.json`. A tag must be exactly `v` plus that version (for example `v1.1.0`); the release workflow fails on a mismatch.
2. Run `node --test tests/*.test.js`, then `./build_and_install.sh --zip-only`; verify `node --check index.js` and `unzip -t package.zip`. For the local SiYuan copy, run `./build_and_install.sh` without `--zip-only` and reload the plugin.
3. Commit and push to `origin main`. Push the matching tag (`git tag v1.1.0 && git push origin v1.1.0`) to trigger `.github/workflows/release.yml`, which runs the tests, uses the same build script as local releases, and uploads `package.zip` to the GitHub Release.
4. Confirm the workflow succeeded and the release asset exists. Wait for Bazaar to index the new version; if it does not, check its Stage workflow and open `stage-fail` issues. Never move an already published tag: fix forward with a higher patch version.

SiYuan users refresh or restart the app, update the plugin under **Settings → Marketplace → Downloaded**, and reload it. Publishing a Release does not force-update existing installations.
