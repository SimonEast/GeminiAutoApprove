# 07 - Prompt Detection, Danger-Word Guardrails & Auto-Click Controller

Status: ready
Type: feature
Review: batch
Blocked by: 06

## Global Constraints
- Pure vanilla ES modules under `extension/lib/` with **zero Chrome API dependencies** so they run identically inside Chrome and Vitest (`happy-dom`).
- Never auto-click a button whose enclosing prompt container text matches any pattern in `config.dangerPatterns`.
- Never double-click the same button element instance (track via `WeakSet`).
- Follow `../.agents/coding-style.md` (comment all regexes in detail, JSDoc with examples, clear numbered steps) and `../.agents/testing.md` (`test.each()` for tabular cases, test exported API surface).

## Interfaces
- **Consumes**:
  - `CONFIG` shape from `extension/config.js` (`clickDelayMs`, `approveLabels`, `dangerPatterns`, `promptContainerSelectors`, `debug`).
- **Produces**:
  - `extension/lib/matcher.js`:
    - `queryAllDeep(root, selector) -> Element[]` — traverses `root` and any nested open `shadowRoot`s.
    - `isElementVisibleAndEnabled(el) -> boolean` — returns `false` for `disabled`, `aria-disabled="true"`, `hidden`, `display: none`, `visibility: hidden`, or `opacity: 0`.
    - `matchesApproveLabel(el, approveLabels) -> boolean` — trims & normalizes whitespace on `el.textContent` (and `aria-label` fallback) and matches case-insensitively against `approveLabels`.
    - `findPromptContainer(button, containerSelectors) -> Element | null` — finds the enclosing confirmation dialog/card matching `containerSelectors`, or a bounded ancestor that contains prompt text alongside a sibling secondary/cancel/deny button (never returning `document.body` or `<html>`).
    - `checkDangerPatterns(text, dangerPatterns) -> { blocked: boolean, matchedPattern: string | null }` — evaluates string (case-insensitive substring) and `RegExp` entries cleanly (resetting `lastIndex` if a global regex is supplied).
    - `findApprovablePrompts(root, config) -> Array<{ button: Element, container: Element, promptText: string, danger: { blocked: boolean, matchedPattern: string | null } }>`
    - `collectDebugDomSnapshot(root) -> { url: string, timestamp: string, dialogs: Array<object>, approveLikeButtons: Array<object> }` — compact diagnostic snapshot for troubleshooting live Gemini DOM markup.
  - `extension/lib/controller.js`:
    - `createAutoApproveController(options) -> { setEnabled(bool), isEnabled(), scan(root), cleanup() }`
      - `options`: `{ config, onBeforeClick?, onClick?, onBlocked?, onLog?, setTimeoutFn?, clearTimeoutFn? }`
      - Default `onClick` calls `button.click()`.

## What to build
1. **`extension/lib/matcher.js`**:
   - Implement recursive open shadow-DOM traversal (`queryAllDeep`) that handles nested shadow roots without infinite loops.
   - Implement `isElementVisibleAndEnabled`, `matchesApproveLabel`, `findPromptContainer`, `checkDangerPatterns`, `findApprovablePrompts`, and `collectDebugDomSnapshot`.
   - Ensure `findPromptContainer` rejects stray `"Approve"` buttons floating in regular chat prose or unrelated page nav when there is no confirmation container (dialog, alertdialog, confirmation card, or bounded container with a sibling action button like Cancel/Deny/Reject/Decline/Dismiss).
2. **`extension/lib/controller.js`**:
   - Implement `createAutoApproveController` managing:
     - `enabled` state (when flipped to `false`, immediately cancels all pending delayed click timers!).
     - `WeakSet` tracking `processedButtons` (already clicked or already flagged as blocked) and `pendingTimers` (`Map<Element, timerId>`) so rapid DOM mutations never schedule duplicate clicks.
     - Safe click flow: calls `onBeforeClick(match)` → waits `config.clickDelayMs` (or clicks synchronously/immediately if `clickDelayMs <= 0`) → re-checks `enabled`, `button.isConnected`, and `isElementVisibleAndEnabled(button)` right before clicking → marks processed and calls `onClick(match)`.
     - Blocked flow: marks button as processed-blocked (so it doesn't spam notifications on every mutation), never clicks, calls `onBlocked(match)`.
     - `cleanup()`: sets `enabled = false`, clears all pending timers, and prevents any further clicks.
3. **Vitest + `happy-dom` unit test suites**:
   - `extension/lib/tests/matcher.test.js`
   - `extension/lib/tests/controller.test.js`

## In scope / Out of scope
- **In scope**: `extension/lib/matcher.js`, `extension/lib/controller.js`, and full Vitest DOM tests in `extension/lib/tests/`.
- **Out of scope**: Chrome runtime messaging, `MutationObserver` wiring, visual CSS highlights, or background service worker changes (`08`).

## Review Focus
- **#1 Failure Mode**: False-positive clicks on an unrelated button or chat text containing "Approve" outside a confirmation prompt box. Pinned to `matcher.test.js` asserting that a lone `<button>Approve</button>` directly under `<body>` or inside a plain chat message without a dialog/confirmation container or sibling Cancel/Deny button is NOT returned by `findApprovablePrompts`.
- **Shadow DOM nesting**: Gemini Angular/Material components inside nested open `shadowRoot`s. Pinned to `matcher.test.js` testing nested shadow DOM discovery.
- **Regex `/g` stateful `lastIndex` bug & case sensitivity**: Danger patterns like `/rm\s+-rf/gi` failing on every second call if `lastIndex` isn't reset. Pinned to `test.each()` + repeated-call test in `matcher.test.js`.
- **Race on toggle-OFF or button removal mid-delay**: Toggling OFF (or Gemini removing/disabling the button) during the `500ms` delay must NOT fire `button.click()`. Pinned to `controller.test.js` using fake timers.
- **Notification spam on blocked prompts**: Repeated `scan()` calls while a dangerous prompt stays on screen must only fire `onBlocked` once per button instance. Pinned to `controller.test.js`.

## Implementation plan
1. Write failing Vitest tests (`// @vitest-environment happy-dom`) in `extension/lib/tests/matcher.test.js` and `extension/lib/tests/controller.test.js`.
2. Implement `extension/lib/matcher.js` with thorough JSDoc and commented regexes.
3. Implement `extension/lib/controller.js`.
4. Run `npm test` and confirm all tests (including Ticket 06 tests) pass cleanly.

## Acceptance criteria
- `npm test` passes all unit and DOM tests in `matcher.test.js`, `controller.test.js`, and Ticket 06 suites.
- Shadow DOM, disabled/hidden buttons, non-prompt stray buttons, danger-word denylist, `WeakSet` dedup, mid-delay cancellation, and `cleanup()` are all explicitly verified by automated tests.

## Completion checklist (do not skip)
- [ ] TDD failing tests first at agreed seam (`testing.md`)
- [ ] Update `## Changes made`, `## Steps to verify`, `## Code improvement opportunities`
- [ ] Run `/verify-simon` via `invoke_subagent` and record `Subagent ID` + `PASS`
- [ ] Set status per `Review:` tier (`auto` → `resolved`, `batch`/`gate` → `ready-for-review`) & commit
