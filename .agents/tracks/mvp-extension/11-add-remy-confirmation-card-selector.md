# 11 - Add Live Gemini `remy-confirmation-card-v2` Selector & Real DOM Fixture

Status: ready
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
- [ ] TDD failing tests first at agreed seam (`testing.md`)
- [ ] Update `## Changes made`, `## Steps to verify`, `## Code improvement opportunities`
- [ ] Run `/verify-simon` via `invoke_subagent` and record `Subagent ID` + `PASS`
- [ ] Set status per `Review:` tier (`auto` → `resolved`, `batch`/`gate` → `ready-for-review`) & commit
