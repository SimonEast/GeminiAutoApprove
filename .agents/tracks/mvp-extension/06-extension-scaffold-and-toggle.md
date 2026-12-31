# 06 - Extension Scaffold, Toolbar Toggle & Test Harness

Status: ready-for-review
Type: feature
Review: batch

## Global Constraints
- Private unpacked Chrome Manifest V3 extension loaded directly from `extension/` with **zero build step** (vanilla ES modules + JSDoc).
- Strict site scoping: `host_permissions` and `content_scripts.matches` MUST be limited to `https://gemini.google.com/app*` (note: Chrome MV3 `web_accessible_resources.matches` requires origin pattern `https://gemini.google.com/*`).
- Global ON/OFF toggle persisted in `chrome.storage.local` under key `autoApproveEnabled` (defaults to `false` on first-ever install; preserved across restarts and extension reloads).
- Follow `../.agents/coding-style.md` (JSDoc, clear section headers, descriptive names, commented regexes) and `../.agents/testing.md` (Vitest clean non-TTY config, test suites in `tests/` one level below the module, `test.each()` for tabular cases).

## Interfaces
- **Produces**:
  - `extension/manifest.json` — valid MV3 manifest (`service_worker: "background.js"`, `type: "module"`, permissions: `storage`, `contextMenus`, `scripting`, `notifications`; host_permissions: `["https://gemini.google.com/app*"]`; command `reload-extension` with suggested key `Alt+Shift+R`).
  - `extension/config.js` — exports `CONFIG` object: `{ clickDelayMs: number, scanIntervalMs: number, approveLabels: string[], dangerPatterns: (string | RegExp)[], promptContainerSelectors: string[], debug: boolean }`.
  - `extension/lib/state.js` — exports:
    - `STORAGE_KEY = 'autoApproveEnabled'`
    - `getEnabledState(storageArea) -> Promise<boolean>`
    - `setEnabledState(storageArea, enabled) -> Promise<boolean>`
    - `toggleEnabledState(storageArea) -> Promise<boolean>`
    - `getActionAppearance(enabled) -> { badgeText: string, badgeColor: string, title: string, iconPaths: Record<number, string> }`
    - `applyActionAppearance(actionApi, enabled) -> Promise<void>`
  - `extension/icons/icon-{on,off}-{16,32,48,128}.png` — valid static PNG icons (green for ON, grey for OFF).
  - `extension/background.js` — MV3 service worker wiring `chrome.runtime.onInstalled`, `chrome.runtime.onStartup`, `chrome.action.onClicked`, and `chrome.storage.onChanged` to `extension/lib/state.js` (reload/context-menu/re-inject hooks completed in Ticket 08).
  - `vitest.config.js` & `package.json` (`"type": "module"`, `"test": "vitest run --no-color"`, `"test:interactive": "vitest run"`, `"test:watch": "vitest"`, devDependencies: `vitest`, `happy-dom`).

## What to build
1. **Vitest + DOM test harness**:
   - Update `./package.json` with `"type": "module"`, standard `test` / `test:interactive` / `test:watch` / `list-issues` scripts, and install `vitest` + `happy-dom` as devDependencies (`npm install -D vitest happy-dom`).
   - Add `./vitest.config.js` using the clean non-TTY reporter pattern from `../.agents/testing.md`.
   - Add `.gitignore` (ignoring `node_modules/`, `.DS_Store`, `coverage/`).
2. **Manifest V3 scaffold & icons**:
   - Create `extension/manifest.json` (MV3, zero-build, scoped to `https://gemini.google.com/app*`, `web_accessible_resources` exposing `config.js` and `lib/*.js` strictly to `https://gemini.google.com/*`).
   - Generate crisp, valid static PNG icons at `16`, `32`, `48`, and `128` px for `on` (emerald green checkmark/circle) and `off` (muted slate grey circle) in `extension/icons/` (generated cleanly via Python PIL or Node PNG writer so there are zero external binary downloads).
3. **Human-editable config (`extension/config.js`)**:
   - Export `CONFIG` with well-commented defaults: `clickDelayMs: 500`, `scanIntervalMs: 0` (pure `MutationObserver` by default — zero polling unless set > 0 as a fallback), `approveLabels: ['Approve']`, `dangerPatterns` (`rm -rf`, `force push`, `--force`, `git reset --hard`, `drop table`, `sudo rm`, `format `, `wipe`, `delete`), `promptContainerSelectors`, and `debug: false`.
4. **Global toggle state & toolbar sync (`extension/lib/state.js` + `extension/background.js`)**:
   - Implement pure, testable state & badge/icon appearance helpers in `extension/lib/state.js`.
   - Wire `extension/background.js` so clicking the toolbar icon flips `autoApproveEnabled` in `chrome.storage.local` and updates the icon/badge/title immediately; initialize to `false` only when unset on first install.

## In scope / Out of scope
- **In scope**: Manifest V3 scaffold, icons, `extension/config.js`, `extension/lib/state.js`, base `extension/background.js` toggle lifecycle, Vitest + `happy-dom` harness, `.gitignore`, unit tests in `extension/lib/tests/state.test.js` and `extension/tests/manifest.test.js`.
- **Out of scope**: DOM prompt matching/clicking (`07`), content script & reload/re-injection (`08`), README install guide (`09`).

## Review Focus
- **#1 Failure Mode**: Chrome rejects `manifest.json` on load due to invalid MV3 schema (e.g., path-scoped `web_accessible_resources.matches` instead of origin-scoped `https://gemini.google.com/*`, or missing/corrupt icon PNG files). Pinned to `extension/tests/manifest.test.js` validating JSON schema, host permissions, PNG magic bytes, and all referenced file paths existing on disk.
- **Storage reset on reload**: Overwriting `autoApproveEnabled` with `false` on `onInstalled` even when already set to `true`. Pinned to `state.test.js` verifying existing `true` state is preserved.
- **Non-boolean / corrupt storage value**: Handling `undefined`, `null`, or unexpected values in `chrome.storage.local` safely as `false`. Pinned to `test.each()` in `state.test.js`.
- **Icon/badge mismatch**: Ensuring `getActionAppearance(true)` and `getActionAppearance(false)` return distinct badge text (`ON`/`OFF`), colors, titles, and existing icon paths. Pinned to `state.test.js`.

## Implementation plan
1. Configure `.gitignore`, `./package.json`, `./vitest.config.js`, and install `vitest` + `happy-dom`.
2. Write failing tests first (`extension/lib/tests/state.test.js` and `extension/tests/manifest.test.js`).
3. Create `extension/icons/icon-{on,off}-{16,32,48,128}.png`, `extension/config.js`, `extension/manifest.json`, `extension/lib/state.js`, and `extension/background.js`.
4. Run `npm test` and confirm all tests pass cleanly.

## Acceptance criteria
- `npm test` runs Vitest in clean non-TTY mode and passes all tests for `state.js` and `manifest.json`.
- `extension/manifest.json` is valid MV3 JSON with `host_permissions` strictly scoped to `https://gemini.google.com/app*`, all referenced icon and script files exist, and every PNG icon has valid PNG header bytes.
- `extension/config.js` is cleanly commented, human-editable, and directly importable as an ES module.
- Global toggle defaults to `false` only when unset and persists `true`/`false` across reads/toggles.

## Completion checklist (do not skip)
- [x] TDD failing tests first at agreed seam (`testing.md`)
- [x] Update `## Changes made`, `## Steps to verify`, `## Code improvement opportunities`
- [x] Run `/verify-simon` via `invoke_subagent` and record `Subagent ID` + `PASS`
- [x] Set status per `Review:` tier (`auto` → `resolved`, `batch`/`gate` → `ready-for-review`) & commit

## Changes made 2026-12-31
- **Model**: `unknown`
- **Why**: Establish the zero-build Manifest V3 Chrome extension scaffold, strict host scoping, global ON/OFF toolbar toggle, static PNG icons, human-editable config, and Vitest + `happy-dom` test harness.
- **Special things to note**:
  - Created a minimal valid stub `extension/content.js` (2-line comment) so `extension/` is immediately loadable unpacked in Chrome and passes manifest path validation before Ticket 08 implements the full content script.
  - `extension/manifest.json` scopes `host_permissions` and `content_scripts.matches` strictly to `https://gemini.google.com/app*`, and `web_accessible_resources.matches` strictly to the origin pattern `https://gemini.google.com/*` (required by Chrome MV3).
  - `extension/config.js` defaults `scanIntervalMs: 0` (pure `MutationObserver`, zero polling overhead).
  - All 8 PNG icons (`icon-{on,off}-{16,32,48,128}.png`) were generated programmatically using Node's built-in `zlib` with valid PNG signatures, IEEE CRC32 checksums, and matching `IHDR` dimensions.
- **Change outline**:
  - Test harness & repo hygiene: `.gitignore`, `package.json` (`"type": "module"`, Vitest scripts, `vitest` + `happy-dom` devDependencies), `package-lock.json`, `vitest.config.js` (clean non-TTY reporter mode).
  - Extension scaffold: `extension/manifest.json`, `extension/config.js`, `extension/content.js` (stub), `extension/icons/icon-{on,off}-{16,32,48,128}.png`.
  - Toggle state & service worker: `extension/lib/state.js` (`STORAGE_KEY`, `getEnabledState`, `setEnabledState`, `toggleEnabledState`, `getActionAppearance`, `applyActionAppearance`), `extension/background.js` (`onInstalled`, `onStartup`, `onClicked`, `storage.onChanged`).
  - Tests: `extension/lib/tests/state.test.js` (25 tests), `extension/tests/manifest.test.js` (5 tests).

## Steps to verify
1. Run `npm test` — confirm all 2 test files / 30 tests pass with clean non-TTY output.
2. Load `extension/` unpacked in `chrome://extensions` with Developer Mode enabled — confirm zero manifest errors, icons render crisply, and initial badge shows `OFF` with muted slate grey icon.
3. Click the toolbar icon — confirm it flips to `ON` (emerald green checkmark icon, green `ON` badge, updated tooltip).
4. Reload the extension in `chrome://extensions` — confirm the `ON` state is preserved across reloads (not reset to `OFF`).
5. Edge case: Open DevTools on the service worker and run `await chrome.storage.local.set({ autoApproveEnabled: 'corrupt' })`, then call reload — confirm the service worker treats non-boolean values safely as `OFF` (and resets to `false` on `onInstalled`).

## Verification brake
- Pass 1 (`c_63ac4fb71c6e40e8`, Model: `unknown`): FAIL
  - [x] `[style]` `extension/config.js:39-40` regex lacks detailed subpattern-by-subpattern breakdown comment required by `coding-style.md` (also bounded `[a-z]*` to `[a-z]{0,16}` to avoid quadratic backtracking)
- Pass 2 (`c_19db752ca6d10048`, Model: `unknown`): PASS (2 test files / 30 tests passed, 0 failed, 0 skipped; all 6 audit axes satisfied)

## Code improvement opportunities
- Extract the `onInstalled` / `onStartup` / `onClicked` / `storage.onChanged` wiring in `extension/background.js` into a small testable helper once Ticket 08 adds context menus, reload shortcut handling, and content script re-injection.
- Consider adding a unit test in `extension/tests/` that imports `extension/config.js` and asserts required keys, types, and `scanIntervalMs === 0` default.

