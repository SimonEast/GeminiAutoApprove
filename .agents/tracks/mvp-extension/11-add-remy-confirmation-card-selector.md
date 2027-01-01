# 11 - Add Live Gemini `remy-confirmation-card-v2` Selector & Real DOM Fixture

Status: resolved
Type: feature
Review: auto
Blocked by: 10

## Global Constraints
- Zero-build vanilla ES modules under `extension/`.
- Follow `../.agents/coding-style.md` and `../.agents/testing.md`.
- Keep `./README.md` `extension/config.js` defaults table accurate.

## Context (Live Gemini `outerHTML` Capture 2027-01-01)
Simon captured the exact `outerHTML` of a live Gemini Run Command confirmation prompt:
- Outer custom element: `<remy-confirmation-card-v2 class="collapsible draft-approval ng-star-inserted">`
- Inner banner: `<gem-banner class="remy-confirmation-card-v2 ...">`
- Header: `<h3> Run Command </h3>`
- Body: `<div class="detail-body ..."><p>...</p><pre><code>...</code></pre></div>`
- Buttons: `<gem-button class="secondary-button ..."><button> Don't allow </button></gem-button>` and `<gem-button class="primary-button ..."><button> Allow </button></gem-button>`

Adding `remy-confirmation-card-v2` (and `.remy-confirmation-card-v2`) to `promptContainerSelectors` ensures:
1. `findPromptContainer()` directly selects the entire confirmation card (including title + `<pre><code>` command text + buttons) for full danger-word scanning and clean whole-card visual outlining.
2. `collectDebugDomSnapshot()` also captures Gemini confirmation cards under `dialogs`.

## Interfaces
- **Updates**:
  - `extension/config.js`: prepend `'remy-confirmation-card-v2'` and `'.remy-confirmation-card-v2'` to `CONFIG.promptContainerSelectors`.
  - `extension/lib/matcher.js`: prepend `'remy-confirmation-card-v2'` and `'.remy-confirmation-card-v2'` to `DEFAULT_DIALOG_SELECTORS`.
  - `README.md`: include `remy-confirmation-card-v2` in the `promptContainerSelectors` row of the configuration table.

## What to build
1. Add TDD tests in `extension/lib/tests/matcher.test.js` using a faithful `<remy-confirmation-card-v2>` fixture matching Simon's captured live Gemini `outerHTML`:
   - Safe command (`GIT_TERMINAL_PROMPT=0 git push`): `findApprovablePrompts(document, CONFIG)` returns 1 match with `button` = the `"Allow"` button, `container.tagName === 'REMY-CONFIRMATION-CARD-V2'`, `promptText` containing `"Run Command"` and `"git push"`, and `danger: { blocked: false, matchedPattern: null }`.
   - Dangerous command (`git push --force` / `rm -rf`): `findApprovablePrompts(document, CONFIG)` returns 1 match with `danger.blocked === true` and the expected `matchedPattern`.
   - `collectDebugDomSnapshot(document)` includes `remy-confirmation-card-v2` in `dialogs`.
2. Update `extension/config.js` (`CONFIG.promptContainerSelectors`) and `extension/lib/matcher.js` (`DEFAULT_DIALOG_SELECTORS`).
3. Update `README.md` (`promptContainerSelectors` default row).
4. Run `npm test` and `lint-docs README.md`.

## In scope / Out of scope
- **In scope**: `extension/config.js`, `extension/lib/matcher.js`, `extension/lib/tests/matcher.test.js`, `README.md`.
- **Out of scope**: Changes to `background.js`, `content.js`, or `manifest.json`.

## Review Focus
- **#1 Failure Mode**: `findPromptContainer` matching the inner `<gem-banner class="remy-confirmation-card-v2">` instead of the outer `<remy-confirmation-card-v2>` or missing the `<h3>Run Command</h3>` title. Because `closest()` walks outward from the button, checking `'remy-confirmation-card-v2'` before `'.remy-confirmation-card-v2'` (or preferring the outer `remy-confirmation-card-v2` element) ensures the full card including title and body is captured — pinned to the fixture test asserting `container.tagName === 'REMY-CONFIRMATION-CARD-V2'` and `promptText` containing `"Run Command"`.

## Implementation plan
1. Write failing TDD tests in `extension/lib/tests/matcher.test.js` with the real `<remy-confirmation-card-v2>` fixture.
2. Update `extension/config.js`, `extension/lib/matcher.js`, and `README.md`.
3. Run `npm test` and `lint-docs README.md`.

## Acceptance criteria
- `npm test` passes all tests (0 failed, 0 skipped) including the real `<remy-confirmation-card-v2>` safe, danger-blocked, and debug-snapshot tests.
- `lint-docs README.md` reports 0 warnings.

## Completion checklist (do not skip)
- [x] TDD failing tests first at agreed seam (`testing.md`)
- [x] Update `## Changes made`, `## Steps to verify`, `## Code improvement opportunities`
- [x] Run `/verify-simon` via `invoke_subagent` and record `Subagent ID` + `PASS`
- [x] Set status per `Review:` tier (`auto` → `resolved`, `batch`/`gate` → `ready-for-review`) & commit

## Changes made [2027-01-01]
- **Model:** unknown
- **Why:** Ensure Gemini's live `<remy-confirmation-card-v2>` confirmation card is matched explicitly as a full container for danger-word scanning, whole-card visual outlining, and debug DOM snapshots.
- **Ruling:** Omitted `'.remy-confirmation-card-v2'` and added only `'remy-confirmation-card-v2'` to both `CONFIG.promptContainerSelectors` and `DEFAULT_DIALOG_SELECTORS`. Because `findPromptContainer()` walks outward checking all selectors at each ancestor step, including the class selector would match the inner `<gem-banner class="remy-confirmation-card-v2">` before the outer `<remy-confirmation-card-v2>` element, and `collectDebugDomSnapshot()` would emit duplicate entries for the same card.
- **Special things to note:**
  - Matching `'remy-confirmation-card-v2'` directly captures the full card including `<h3>Run Command</h3>`, description, `<pre><code>` command text, and both action buttons.
  - Updated `README.md` selector count from `6 selectors` to `7 selectors` to stay aligned with `extension/config.js`.
- **Change outline:**
  - `extension/config.js`: Prepended `'remy-confirmation-card-v2'` to `CONFIG.promptContainerSelectors` with inline comment explaining the omission of `.remy-confirmation-card-v2`.
  - `extension/lib/matcher.js`: Prepended `'remy-confirmation-card-v2'` to `DEFAULT_DIALOG_SELECTORS` with matching comment.
  - `extension/lib/tests/matcher.test.js`: Added `createRemyConfirmationCard()` fixture helper and 4 TDD tests covering safe `git push`, blocked `git push --force` (`--force`), blocked `rm -rf /tmp/build` (rm regex), and deduplicated `collectDebugDomSnapshot()` output.
  - `README.md`: Updated the `promptContainerSelectors` row in the Configuration table (`7 selectors`, listing `remy-confirmation-card-v2` first).

## Steps to verify
1. Run `npm test` — confirm all 6 test files (117 tests) pass with 0 failures.
2. Run `lint-docs README.md` — confirm exit code 0 with 0 warnings.
3. Reload the unpacked extension in Chrome (`Alt+Shift+R` or `chrome://extensions`) on a live `https://gemini.google.com/app*` tab.
4. Trigger a safe Gemini Run Command prompt (`<remy-confirmation-card-v2>`) and confirm the entire outer card outlines green before **Allow** is clicked.
5. Trigger a dangerous command prompt (e.g. `git push --force` or `rm -rf`) and confirm the entire outer card outlines red, displays the inline warning banner, sends a notification, and is not clicked.
6. Right-click the toolbar icon → **Debug: Dump Gemini prompt DOM** while a confirmation card is visible and verify `dialogs` contains a single `remy-confirmation-card-v2` entry (not a duplicate `gem-banner` entry).

## Verification brake
- Pass 1 (`c_6e71a092b280418a`, Model: `unknown`): PASS (6 test files / 117 tests passed, 0 failed, 0 skipped; `lint-docs README.md` = 0 warnings)

## Code improvement opportunities
- `CONFIG.promptContainerSelectors` (`extension/config.js`) and `DEFAULT_DIALOG_SELECTORS` (`extension/lib/matcher.js`) duplicate the same selector list; consider keeping a single shared default constant or adding a test asserting parity so future selector updates cannot drift.
