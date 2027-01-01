# 10 - Match Live Gemini "Allow" / "Don't allow" Confirmation Prompts

Status: ready
Type: bug
Review: auto
Blocked by: 08

## Global Constraints
- Zero-build vanilla ES modules under `extension/`.
- Follow `../.agents/coding-style.md` (especially detailed subpattern-by-subpattern comments on every regex) and `../.agents/testing.md` (`test.each()` for tabular cases, test exported API surface).
- Keep `./README.md` `extension/config.js` defaults table accurate.

## Root Cause (Live Gemini DOM Snapshot 2027-01-01)
Running `"Debug: Dump Gemini prompt DOM"` on a live `https://gemini.google.com/app/...` confirmation prompt revealed two mismatches:
1. Gemini labels the confirmation button **`"Allow"`** (not `"Approve"`), paired with a sibling **`"Don't allow"`** button, and keeps older resolved confirmation cards in the DOM as `disabled: true, visible: false`.
2. Gemini's confirmation card does **not** use `role="dialog"`, so container matching relies on the sibling secondary-action heuristic in `extension/lib/matcher.js`, whose `SECONDARY_ACTION_LABEL_REGEX` did not include `"don't allow"` / `"do not allow"`.

## Interfaces
- **Updates**:
  - `extension/config.js` → `CONFIG.approveLabels` default becomes `['Approve', 'Allow']`.
  - `extension/lib/matcher.js` → `SECONDARY_ACTION_LABEL_REGEX` also matches `don't allow`, `don’t allow` (curly apostrophe), and `do not allow`.
  - `README.md` → update `approveLabels` default in the configuration table to `['Approve', 'Allow']`.

## What to build
1. Update `extension/config.js`: set `approveLabels: ['Approve', 'Allow']`.
2. Update `extension/lib/matcher.js`: extend `SECONDARY_ACTION_LABEL_REGEX` (with full subpattern-by-subpattern comments) to match `don['’]t allow` and `do not allow` in addition to existing refusal/cancel verbs.
3. Add TDD tests in `extension/lib/tests/matcher.test.js`:
   - `test.each` coverage for `"Allow"` + `"Don't allow"` / `"Don’t allow"` / `"Do not allow"` sibling containers (no `role="dialog"`).
   - Live-snapshot regression test: a Gemini-like DOM containing two prior disabled/hidden `"Don't allow"`/`"Allow"` cards plus one active visible `"Don't allow"`/`"Allow"` card (plus an unrelated hidden `"Confirm"` button) — assert `findApprovablePrompts` returns **only** the single active visible `"Allow"` button.
   - Verify a lone `"Allow"` button without a confirmation container or sibling refusal button is still rejected (no false positives).
4. Update `README.md` config table for `approveLabels`.

## In scope / Out of scope
- **In scope**: `extension/config.js`, `extension/lib/matcher.js`, `extension/lib/tests/matcher.test.js`, `README.md`.
- **Out of scope**: New Chrome permissions, background/content lifecycle changes, or unrelated refactors.

## Review Focus
- **#1 Failure Mode**: Over-broadening `"Allow"` matching so a stray `"Allow"` button outside a confirmation prompt gets clicked. Pinned to `matcher.test.js` asserting a lone `<button>Allow</button>` in chat prose is rejected while `"Allow"` paired with `"Don't allow"` + prompt text is matched.
- **Curly vs. straight apostrophe**: Gemini or localized fonts may render `Don't allow` (U+0027) or `Don’t allow` (U+2019). Pinned to `test.each` in `matcher.test.js`.
- **Disabled historical cards**: Older Gemini approval cards stay mounted as disabled/hidden and must be ignored. Pinned to the live-snapshot regression test in `matcher.test.js`.

## Implementation plan
1. Write failing TDD tests in `extension/lib/tests/matcher.test.js` covering `"Allow"` + `"Don't allow"` / `"Don’t allow"` / `"Do not allow"` and the multi-card live snapshot.
2. Update `extension/config.js` (`approveLabels: ['Approve', 'Allow']`) and `extension/lib/matcher.js` (`SECONDARY_ACTION_LABEL_REGEX` + detailed subpattern comment).
3. Update `README.md` config table (`approveLabels`).
4. Run `npm test` and `lint-docs README.md`.

## Acceptance criteria
- `npm test` passes all existing + new tests with 0 failures and 0 skipped.
- Live-snapshot regression test matches only the active visible `"Allow"` button paired with `"Don't allow"`.
- `lint-docs README.md` reports 0 warnings.

## Completion checklist (do not skip)
- [ ] TDD failing tests first at agreed seam (`testing.md`)
- [ ] Update `## Changes made`, `## Steps to verify`, `## Code improvement opportunities`
- [ ] Run `/verify-simon` via `invoke_subagent` and record `Subagent ID` + `PASS`
- [ ] Set status per `Review:` tier (`auto` → `resolved`, `batch`/`gate` → `ready-for-review`) & commit
