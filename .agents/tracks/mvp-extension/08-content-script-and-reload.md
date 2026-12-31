# 08 - Content Script Integration, Seamless Reload & Debug DOM Helper

Status: ready-for-review
Type: feature
Review: batch
Blocked by: 06, 07

## Global Constraints
- Strictly scoped to `https://gemini.google.com/app*`.
- Reloading the extension (right-click toolbar menu `"Reload extension"` or keyboard shortcut `reload-extension`) MUST re-inject `extension/content.js` into already-open `https://gemini.google.com/app*` tabs **without refreshing those tabs**, and MUST cleanly tear down any prior observer via `window.__geminiAutoApproveCleanup` so zero duplicate observers remain.
- Zero build step: `extension/content.js` loads `config.js`, `lib/matcher.js`, and `lib/controller.js` via dynamic `import(chrome.runtime.getURL(...))`.
- Follow `../.agents/coding-style.md` and `../.agents/testing.md`.

## Interfaces
- **Consumes**:
  - `CONFIG` from `extension/config.js`
  - `STORAGE_KEY`, `getEnabledState`, `toggleEnabledState`, `applyActionAppearance` from `extension/lib/state.js`
  - `findApprovablePrompts`, `collectDebugDomSnapshot` from `extension/lib/matcher.js`
  - `createAutoApproveController` from `extension/lib/controller.js`
- **Produces**:
  - `extension/lib/background-logic.js` — pure/injectable background orchestration helpers (for direct unit testing without real Chrome):
    - `MENU_IDS = { RELOAD: 'gemini-auto-approve-reload', DEBUG_DOM: 'gemini-auto-approve-debug-dom' }`
    - `GEMINI_APP_URL_PATTERN = 'https://gemini.google.com/app*'`
    - `reinjectContentScripts(chromeApi) -> Promise<{ injectedTabIds: number[], failedTabIds: number[] }>`
    - `registerContextMenus(chromeApi) -> Promise<void>`
    - `notifyBlockedPrompt(chromeApi, payload) -> Promise<void>`
  - `extension/background.js` — wires `background-logic.js` + `state.js` to `chrome.runtime.onInstalled`, `chrome.runtime.onStartup`, `chrome.action.onClicked`, `chrome.contextMenus.onClicked`, `chrome.commands.onCommand`, `chrome.runtime.onMessage` (`PROMPT_BLOCKED`), and `chrome.storage.onChanged`.
  - `extension/content.js` — content script shell:
    - Calls `window.__geminiAutoApproveCleanup?.()` on entry.
    - Dynamically imports `config.js`, `lib/matcher.js`, `lib/controller.js`.
    - Creates event-driven `MutationObserver` on `document.documentElement` (and dynamically attaches observers to any discovered open `shadowRoot`s so shadow-DOM mutations trigger immediately too, with `childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled', 'hidden', 'class', 'style']`), with optional polling interval ONLY if `CONFIG.scanIntervalMs > 0` (default `0` = zero polling).
    - Adds subtle visual outline/badge on pending safe approve (`#16a34a` green) and warning banner/outline on blocked dangerous prompts (`#dc2626` red with matched keyword).
    - Sends `{ type: 'PROMPT_BLOCKED', matchedPattern, promptExcerpt }` to background service worker for Chrome notification.
    - Listens for `{ type: 'DUMP_DEBUG_DOM' }` message → logs formatted `collectDebugDomSnapshot(document)` to console and responds with the snapshot summary.
    - Registers `window.__geminiAutoApproveCleanup` to disconnect observer, clear interval, remove message/storage listeners, and call `controller.cleanup()`.

## What to build
1. **`extension/lib/background-logic.js` + update `extension/background.js`**:
   - Extract testable background orchestration (`reinjectContentScripts`, `registerContextMenus`, `notifyBlockedPrompt`, command/menu dispatch).
   - Register two right-click toolbar context menu items (`contexts: ['action']`):
     - `"Reload extension"` → calls `chrome.runtime.reload()`.
     - `"Debug: Dump Gemini prompt DOM"` → sends `{ type: 'DUMP_DEBUG_DOM' }` to the active tab (logging a helpful notice if the active tab isn't `gemini.google.com/app*`).
   - Handle `chrome.commands.onCommand` for `'reload-extension'` → calls `chrome.runtime.reload()`.
   - On `onInstalled` and `onStartup`: ensure default storage state if unset, sync toolbar icon/badge, register context menus, and call `reinjectContentScripts(chrome)` to attach fresh `content.js` to all open `https://gemini.google.com/app*` tabs.
   - Handle `PROMPT_BLOCKED` message → call `chrome.notifications.create(...)` with the extension icon, matched keyword, and truncated prompt excerpt.
2. **`extension/content.js`**:
   - Implement clean idempotent re-injection with `window.__geminiAutoApproveCleanup`.
   - Guard against `Extension context invalidated` errors gracefully (if an orphaned content script catches a runtime error after reload, self-cleanup immediately instead of throwing uncaught errors).
   - Apply clean inline visual feedback (without breaking Gemini's layout) for pending safe click and blocked dangerous prompt.
3. **Unit tests**:
   - `extension/lib/tests/background-logic.test.js` testing context menu registration, `reinjectContentScripts` (including partial tab failure resilience), reload trigger, and `notifyBlockedPrompt` truncation/payload.
   - `extension/tests/content-lifecycle.test.js` testing re-injection teardown (`window.__geminiAutoApproveCleanup` called when mounting a second time, no duplicate observers/clicks, and `DUMP_DEBUG_DOM` handler).

## In scope / Out of scope
- **In scope**: `extension/lib/background-logic.js`, full `extension/background.js`, `extension/content.js`, and unit tests.
- **Out of scope**: README documentation (`09`), Options UI page.

## Review Focus
- **#1 Failure Mode**: Duplicate `MutationObserver`s or uncaught `Extension context invalidated` exceptions after reloading the extension on an open Gemini tab. Pinned to `content-lifecycle.test.js` verifying `window.__geminiAutoApproveCleanup` disconnects the previous observer and clears intervals on re-injection, and verifying safe cleanup on invalidated runtime errors.
- **Partial tab injection failure**: If one open Gemini tab is discarded/unloaded or mid-navigation when `executeScript` runs, other open Gemini tabs must still receive the re-injected script. Pinned to `background-logic.test.js`.
- **Context menu duplicate ID error on reload**: Calling `chrome.contextMenus.removeAll()` before creating menus so Chrome never throws duplicate menu ID warnings. Pinned to `background-logic.test.js`.
- **Notification payload safety**: Truncating very long prompt text (e.g., > 200 chars) and handling empty/missing excerpts cleanly in `notifyBlockedPrompt`. Pinned to `background-logic.test.js`.

## Implementation plan
1. Write failing Vitest tests in `extension/lib/tests/background-logic.test.js` and `extension/tests/content-lifecycle.test.js`.
2. Implement `extension/lib/background-logic.js` and update `extension/background.js`.
3. Implement `extension/content.js`.
4. Run `npm test` and confirm the entire test suite passes cleanly.

## Acceptance criteria
- `npm test` passes all tests across `state`, `manifest`, `matcher`, `controller`, `background-logic`, and `content-lifecycle`.
- Re-injecting `content.js` cleanly tears down prior observers/timers with zero duplicate clicks.
- Right-click toolbar menu exposes `"Reload extension"` and `"Debug: Dump Gemini prompt DOM"`; keyboard shortcut `reload-extension` calls `chrome.runtime.reload()`.
- Blocked prompts display an on-page warning indicator and trigger a Chrome notification without clicking Approve.

## Completion checklist (do not skip)
- [x] TDD failing tests first at agreed seam (`testing.md`)
- [x] Update `## Changes made`, `## Steps to verify`, `## Code improvement opportunities`
- [x] Run `/verify-simon` via `invoke_subagent` and record `Subagent ID` + `PASS`
- [x] Set status per `Review:` tier (`auto` → `resolved`, `batch`/`gate` → `ready-for-review`) & commit

## Changes made [2026-12-31]
- **Model**: unknown
- **Why**: Complete the MV3 content script runtime, seamless reload/re-injection across open Gemini app tabs, right-click debug DOM menu, keyboard shortcut, and blocked-prompt notifications without requiring a build step.
- **Special things to note**:
  - Kept `extension/content.js` as a classic MV3 script that dynamically imports `config.js`, `lib/matcher.js`, `lib/controller.js`, and the new testable `lib/content-runtime.js` (covered by `manifest.json`'s existing `lib/*.js` `web_accessible_resources` glob).
  - Pure event-driven `MutationObserver` on `document.documentElement` plus dynamic attachment to discovered open `shadowRoot`s (tracked via `WeakSet` + `Set` so each shadow root is observed once and disconnected on cleanup). `setInterval` is only started when `CONFIG.scanIntervalMs > 0` (default `0`).
  - Both `content.js` and `lib/content-runtime.js` guard against `Extension context invalidated` by self-cleaning up instead of throwing uncaught errors; `content.js` also uses an injection token to drop stale concurrent dynamic imports.
- **Change outline**:
  - `extension/lib/background-logic.js` — pure/injectable helpers: `MENU_IDS`, `GEMINI_APP_URL_PATTERN`, `RELOAD_COMMAND_ID`, `isGeminiAppUrl`, `truncateExcerpt`, `registerContextMenus`, `handleContextMenuClick`, `handleCommand`, `reinjectContentScripts`, `notifyBlockedPrompt`.
  - `extension/background.js` — wired `background-logic.js` into `onInstalled`, `onStartup`, `contextMenus.onClicked`, `commands.onCommand`, and `runtime.onMessage` (`PROMPT_BLOCKED`).
  - `extension/lib/content-runtime.js` — testable content script lifecycle (`startContentRuntime`, `isContextInvalidatedError`) with idempotent `window.__geminiAutoApproveCleanup`, dynamic open shadow-DOM observation, inline green/red visual feedback (safe `textContent` banners), `DUMP_DEBUG_DOM` handler, and graceful context-invalidation teardown.
  - `extension/content.js` — classic MV3 shell calling prior cleanup synchronously, then dynamically importing ES modules.
  - `extension/lib/tests/background-logic.test.js` & `extension/tests/content-lifecycle.test.js` — Vitest TDD suites covering context menu ordering, partial tab injection failure resilience, reload triggers, notification truncation/defaults, re-injection teardown, zero-polling mode, shadow-DOM observation, blocked-prompt UX/messaging, context invalidation self-cleanup, and `DUMP_DEBUG_DOM`.

## Steps to verify
1. Load `extension/` unpacked in Chrome (`chrome://extensions`, Developer mode → Load unpacked).
2. Open one or more `https://gemini.google.com/app` tabs and toggle the toolbar icon ON.
3. Right-click the toolbar icon and confirm both `"Reload extension"` and `"Debug: Dump Gemini prompt DOM"` appear.
4. Click `"Debug: Dump Gemini prompt DOM"` on a Gemini tab → verify DevTools console logs `[GeminiAutoApprove] Debug DOM Snapshot:`; click it on a non-Gemini tab → verify no error is thrown and an info notice is logged in the service worker console.
5. Press `Alt+Shift+R` (or click `"Reload extension"`) while Gemini tabs stay open → confirm tabs are not refreshed, no duplicate menu ID errors appear, no `Extension context invalidated` uncaught errors appear, and prompts are still clicked only once.
6. Trigger a safe prompt (green outline before click) and a dangerous prompt matching `CONFIG.dangerPatterns` (red outline + inline `"Auto-approve blocked: ..."` banner + Chrome notification, Approve button NOT clicked).

## Verification brake
- Pass 1 (`c_d30a6f2bc2ada4cc`, Model: `unknown`): PASS (6 test files / 108 tests passed, 0 failed, 0 skipped; all audit axes satisfied)

## Code improvement opportunities
- `extension/lib/content-runtime.js` duplicates `STORAGE_KEY = 'autoApproveEnabled'` because importing `lib/state.js` would add another runtime dependency; consider a tiny shared constants file if more storage keys are added later.
- In `extension/lib/background-logic.js`, `reinjectContentScripts` runs tabs sequentially; if a user has many open Gemini tabs, `Promise.allSettled` could reduce reload latency while keeping failure isolation.
- Consider adding a dedicated test asserting `startContentRuntime` clears a polling interval when `scanIntervalMs > 0`, disconnects shadow-root observers, and restores container outlines / removes banners on `cleanup()`.
- Cap `matchedPattern` length in `notifyBlockedPrompt` (`extension/lib/background-logic.js`) in addition to `promptExcerpt` (flagged by Pass 1 verifier).
