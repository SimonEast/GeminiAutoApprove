# Spec: GeminiAutoApprove — MVP Chrome Extension

## Executive Summary + Action Steps
- **Summary**: A zero-build, private Chrome Manifest V3 extension loaded unpacked from `extension/` that runs exclusively on `https://gemini.google.com/app*`. It toggles globally ON/OFF with one click on the toolbar icon, automatically clicks `"Approve"` on confirmation prompt boxes after a brief configurable delay, skips and alerts on prompts matching a repo-local danger-word denylist (`extension/config.js`), and reloads seamlessly from inside Chrome (toolbar right-click menu or keyboard shortcut) by re-injecting the fresh content script into open Gemini tabs without refreshing them.
- **Action Steps**:
  1. Confirm the proposed vertical work-ticket breakdown (Phase 4) with Simon.
  2. Plan each ticket via `/plan-simon`, implement via `/implement-simon`, and verify via fresh `/verify-simon` subagents.
  3. Load `extension/` unpacked in Chrome and run a live test on `gemini.google.com/app*` (using the built-in DOM debug helper if any selector tuning is needed).

---

## Problem & Solution
When running autonomous Gemini agents in `gemini.google.com/app*`, execution frequently pauses at confirmation prompt boxes waiting for a manual click on **Approve**. Manually babysitting tabs breaks flow, while blindly clicking every prompt risks approving destructive actions (like `rm -rf` or `force push`).

**Solution**: A lightweight, zero-build Chrome Manifest V3 extension scoped strictly to `https://gemini.google.com/app*` that:
1. Watches the DOM (including open shadow roots) for confirmation prompt boxes with a visible, enabled `"Approve"` button.
2. Evaluates prompt text against a repo-local danger-word denylist (`extension/config.js`):
   - **Safe**: subtly highlights the prompt, waits a short configurable delay (default `500ms`), clicks `"Approve"`, and logs the action.
   - **Dangerous**: refuses to click, highlights the prompt box with a warning banner showing the matched rule, and sends a Chrome notification.
3. Toggles ON/OFF globally in 1 click via the Chrome toolbar icon, persisting state in `chrome.storage.local` across browser restarts and extension reloads.
4. Reloads itself on demand via toolbar right-click menu or keyboard shortcut (`chrome.runtime.reload()`), automatically re-injecting the updated content script into open `gemini.google.com/app*` tabs while cleanly tearing down prior observers — zero page refresh required.

---

## User Stories
1. **Scoped execution**: As Simon, I want the extension to activate only on `https://gemini.google.com/app*`, so it never touches or has permission to inspect any other website or Google page.
2. **1-click global toggle**: As Simon, I want clicking the Chrome toolbar icon to immediately toggle auto-approve ON/OFF across all open Gemini tabs (and remember my state across restarts/reloads), with an unmistakable icon/badge change, so I always know whether automation is active.
3. **Automatic approval**: As Simon, I want confirmation prompt boxes with an `"Approve"` button to be clicked automatically when enabled (without double-clicking the same prompt), so autonomous agents keep running unattended.
4. **Danger-word safety net**: As Simon, I want to maintain a simple danger-word denylist in `extension/config.js` so any prompt mentioning destructive actions is skipped, highlighted on-page, and surfaced via a Chrome notification instead of being auto-approved.
5. **Instant in-Chrome reload**: As Simon, I want to right-click the toolbar icon (or press a shortcut) to reload the extension and immediately re-attach the new script to my open Gemini tabs without refreshing them, so I can test changes without interrupting active agent runs.
6. **Fast DOM troubleshooting**: As Simon, I want a right-click `"Debug: Dump Gemini prompt DOM"` action and clear console logs so that if Gemini changes its confirmation card markup, I can inspect and tune selectors in seconds.

---

## Implementation Decisions

### Directory Layout (`extension/` loaded unpacked in Chrome)
- `extension/manifest.json` — Manifest V3 (`host_permissions`: `["https://gemini.google.com/app*"]`, `permissions`: `["storage", "contextMenus", "scripting", "notifications"]`, `action`, `commands`, `background.service_worker`, `content_scripts`).
- `extension/config.js` — Human-editable configuration:
  - `clickDelayMs` (default `500`)
  - `approveLabels` (default `["Approve"]`, case-insensitive trimmed match)
  - `dangerPatterns` (default list of high-risk strings/regexes, e.g., `rm -rf`, `--force`, `force push`, `git reset --hard`, `drop table`, `delete`, `sudo rm`)
  - `promptContainerSelectors` (ordered list of known/heuristic confirmation card selectors, with fallback ancestor search)
  - `debug` (boolean for verbose console logging)
- `extension/lib/matcher.js` — Pure DOM & safety logic (no Chrome API calls, directly importable in Vitest):
  - `queryAllDeep(root, selector)` — traverses light DOM + open `shadowRoot`s.
  - `isElementVisibleAndEnabled(el)` — checks `disabled`, `aria-disabled`, `hidden`, computed visibility, and bounding rect / offset checks.
  - `findPromptContainer(button)` — locates the enclosing confirmation dialog/card (`role="dialog"`, `role="alertdialog"`, custom card/container selectors, or nearest bounded ancestor containing prompt text / sibling Cancel or Deny button).
  - `checkDangerPatterns(text, patterns)` — returns `{ blocked: boolean, matchedPattern: string | null }`.
  - `findApprovablePrompts(root, config)` — returns candidate `{ button, container, promptText, danger }` records while ignoring non-confirmation page buttons.
- `extension/lib/controller.js` — Pure testable auto-approve state/debounce controller (tracks processed buttons via `WeakSet`, manages pending delay timers, handles enable/disable cancellation, emits structured callbacks for click/skip/log).
- `extension/content.js` — Thin Chrome content-script shell:
  - Cleans up any prior instance via `window.__geminiAutoApproveCleanup?.()` before initializing.
  - Loads initial `enabled` state from `chrome.storage.local` and listens to `chrome.storage.onChanged` + `chrome.runtime.onMessage` (including debug DOM dump).
  - Attaches `MutationObserver` + lightweight fallback interval (to catch shadow-root mutations that don't bubble to `document.body`).
  - Applies visual highlight classes/inline styles on safe pending clicks and blocked dangerous prompts, and notifies background service worker to show a Chrome notification on blocked prompts.
- `extension/background.js` — MV3 service worker:
  - Initializes default `enabled: false` only if unset in `chrome.storage.local`.
  - Updates toolbar icon (green ON / grey OFF PNGs) and badge (`ON` / `OFF`) whenever state changes or service worker wakes.
  - Handles `chrome.action.onClicked` → flips `enabled` in `chrome.storage.local`.
  - Registers toolbar context menus (`contexts: ["action"]`):
    1. `"Reload extension"` → calls `chrome.runtime.reload()`.
    2. `"Debug: Dump Gemini prompt DOM"` → sends message to active tab's content script to log a structured DOM snapshot of visible dialogs/buttons.
  - Handles `chrome.commands.onCommand` (`reload-extension`, suggested shortcut e.g. `Alt+Shift+R`) → calls `chrome.runtime.reload()`.
  - On `chrome.runtime.onInstalled` and `chrome.runtime.onStartup`: queries `https://gemini.google.com/app*` tabs and calls `chrome.scripting.executeScript` to seamlessly re-attach `content.js` (with `config.js` / `lib/` modules loaded cleanly via classic script order or dynamic `import(chrome.runtime.getURL(...))`).
  - Handles `PROMPT_BLOCKED` message from content script → triggers `chrome.notifications.create` with the matched keyword and prompt excerpt.
- `extension/icons/` — Clean static PNG icons (`16`, `32`, `48`, `128` px) for `on` (green) and `off` (grey) states.

### Module Loading Note (MV3 Content Scripts)
Chrome MV3 `content_scripts` and `chrome.scripting.executeScript` run classic scripts by default unless loaded via `import(chrome.runtime.getURL(...))` (with `web_accessible_resources` scoped strictly to `https://gemini.google.com/*`) or classic IIFE/shared namespace files. Using `import(chrome.runtime.getURL('lib/matcher.js'))` (or a clean ES module loader in `content.js` with `web_accessible_resources` restricted to `https://gemini.google.com/*`) lets `extension/lib/*.js` and `extension/config.js` be standard ES modules imported natively by **both** Chrome and Vitest with **zero build step**!

---

## Testing Decisions
- **Unit & DOM tests (`Vitest` + `happy-dom` or `jsdom`)**:
  - Test `extension/lib/matcher.js`: light DOM + open shadow DOM button discovery, exact trimmed case-insensitive `"Approve"` matching, ignoring disabled/hidden buttons, ignoring stray `"Approve"` text outside a confirmation/prompt container, and danger-word denylist matching (strings + regexes, case-insensitivity).
  - Test `extension/lib/controller.js`: `WeakSet` de-duplication (never double-clicks the same button), configurable delay cancellation if toggled OFF mid-delay, blocked-prompt callback invocation without clicking, and clean teardown (`cleanup()`) cancelling all timers/observers.
  - Test `extension/background.js` logic (extracted pure helpers or mocked `chrome.*` APIs): toggle persistence, icon/badge state sync, context menu creation, re-injection target URL filtering, and reload trigger.
- **Manual Chrome verification**:
  - Load `extension/` unpacked via `chrome://extensions`.
  - Verify 1-click toggle persists across browser restart and extension reload.
  - Verify right-click → Reload extension & shortcut re-attach cleanly on an open `gemini.google.com/app*` tab without refreshing the tab (confirming old observer teardown in console).
  - Test on a real Gemini confirmation prompt (and run `"Debug: Dump Gemini prompt DOM"` if any live selector refinement is needed).

---

## Out of Scope
- Chrome Web Store publishing, signing, or multi-browser ports.
- Options page UI (configuration lives directly in `extension/config.js`).
- Per-tab toggle state or click-history analytics dashboard.
- Automating URLs outside `https://gemini.google.com/app*`.
