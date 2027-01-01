# 12 - Deduplicate Shared Constants (`promptContainerSelectors` & `STORAGE_KEY`)

Status: ready
Type: task
Review: auto

## Executive Summary + Action Steps
- **Summary**: Eliminate duplicated constants across `extension/config.js`, `extension/lib/matcher.js`, `extension/lib/state.js`, and `extension/lib/content-runtime.js` so future selector or storage-key updates cannot drift out of sync.
- **Action Steps**:
  1. Share `STORAGE_KEY` from `extension/lib/state.js` into `extension/lib/content-runtime.js` (zero duplicate string literal).
  2. Share `CONFIG.promptContainerSelectors` (or accept `containerSelectors` in `collectDebugDomSnapshot(root, containerSelectors = CONFIG.promptContainerSelectors)`) so `extension/lib/matcher.js` no longer duplicates the 7-selector array.
  3. Add `extension/tests/config.test.js` asserting `CONFIG` required keys, types, `scanIntervalMs === 0`, and selector/constant parity.

## Global Constraints
- Zero-build vanilla ES modules under `extension/` (Chrome loads `extension/` directly unpacked, and `extension/manifest.json` `web_accessible_resources` already exposes `config.js` and `lib/*.js` to `https://gemini.google.com/*`).
- Keep `extension/lib/matcher.js` and `extension/lib/state.js` free of Chrome global runtime dependencies so they run identically in Chrome and Vitest (`happy-dom`).
- Follow `../.agents/coding-style.md` and `../.agents/testing.md`.

## Interfaces
- **Produces / Updates**:
  - `extension/lib/matcher.js`:
    - `collectDebugDomSnapshot(root, containerSelectors = CONFIG.promptContainerSelectors) -> { url, timestamp, dialogs, approveLikeButtons }` (imports `CONFIG` from `../config.js`, removing duplicated `DEFAULT_DIALOG_SELECTORS`).
  - `extension/lib/content-runtime.js`:
    - Imports `STORAGE_KEY` from `./state.js` (removing local duplicate `const STORAGE_KEY = 'autoApproveEnabled'`).
  - `extension/tests/config.test.js` (new):
    - Tests `CONFIG` exported keys, types, `clickDelayMs >= 0`, `scanIntervalMs === 0`, `approveLabels` containing `'Approve'` and `'Allow'`, `promptContainerSelectors` starting with `'remy-confirmation-card-v2'` (and not containing `'.remy-confirmation-card-v2'`), and `dangerPatterns` non-empty.
  - `extension/lib/tests/matcher.test.js`:
    - Verifies `collectDebugDomSnapshot(root)` defaults to `CONFIG.promptContainerSelectors` and also respects custom `containerSelectors` when passed.

## What to build
1. Write failing TDD tests in `extension/tests/config.test.js` and `extension/lib/tests/matcher.test.js` (testing custom `containerSelectors` override in `collectDebugDomSnapshot` and `CONFIG` contract).
2. Update `extension/lib/matcher.js` to import `CONFIG` from `../config.js` and use `CONFIG.promptContainerSelectors` as the default `containerSelectors` parameter in `collectDebugDomSnapshot(root, containerSelectors = CONFIG.promptContainerSelectors)` (removing `DEFAULT_DIALOG_SELECTORS`).
3. Update `extension/lib/content-runtime.js` to import `STORAGE_KEY` from `./state.js` instead of redeclaring it.
4. Run `npm test` and confirm all suites pass cleanly.

## In scope / Out of scope
- **In scope**: `extension/lib/matcher.js`, `extension/lib/content-runtime.js`, `extension/tests/config.test.js`, `extension/lib/tests/matcher.test.js`.
- **Out of scope**: Behavioral changes to matching, notifications, or `manifest.json`.

## Review Focus
- **#1 Failure Mode**: Relative ES module import path inside Chrome MV3 `web_accessible_resources` failing at runtime if a newly imported module is not listed in `extension/manifest.json` `web_accessible_resources`. Verified: `extension/manifest.json` already exposes `["config.js", "lib/*.js"]`, so `../config.js` (from `lib/matcher.js`) and `./state.js` (from `lib/content-runtime.js`) both resolve cleanly in Chrome and Node/Vitest.
- **Passing `null` or empty array to `collectDebugDomSnapshot(root, containerSelectors)`**: Ensure fallback/guard handles non-array `containerSelectors` cleanly without throwing. Pinned to `matcher.test.js`.

## Implementation plan
1. Add TDD tests in `extension/tests/config.test.js` and `extension/lib/tests/matcher.test.js`.
2. Update `extension/lib/matcher.js` and `extension/lib/content-runtime.js`.
3. Verify zero duplicate `DEFAULT_DIALOG_SELECTORS` or duplicate `STORAGE_KEY = 'autoApproveEnabled'` literals across `extension/`.
4. Run `npm test`.

## Acceptance criteria
- Single source of truth for `STORAGE_KEY` (`extension/lib/state.js`) and `promptContainerSelectors` (`extension/config.js`) across all of `extension/`.
- `extension/tests/config.test.js` validates `CONFIG` keys, types, and defaults.
- `collectDebugDomSnapshot` uses `CONFIG.promptContainerSelectors` by default and accepts an optional custom selector list.
- `npm test` passes with 0 failures and 0 skipped.

## Completion checklist (do not skip)
- [ ] TDD failing tests first at agreed seam (`testing.md`)
- [ ] Update `## Changes made`, `## Steps to verify`, `## Code improvement opportunities`
- [ ] Run `/verify-simon` via `invoke_subagent` and record `Subagent ID` + `PASS`
- [ ] Set status per `Review:` tier (`auto` → `resolved`, `batch`/`gate` → `ready-for-review`) & commit
