# 09 - Install & Troubleshooting Guide

Status: resolved
Type: task
Review: auto
Blocked by: 08

## Global Constraints
- Keep `./README.md` concise, practical, and accurate to the implemented files (`extension/`, `extension/config.js`, `npm test`, Chrome MV3 unpacked loading).
- Update `./AGENTS.md` `## Repo structure` to reflect the final `extension/` directory layout.

## Interfaces
- **Consumes**: Implemented files from Tickets `06`, `07`, and `08`.
- **Produces**: `./README.md` and updated `./AGENTS.md` (`## Repo structure`).

## What to build
1. Create `./README.md` with:
   - What the extension does (1-paragraph summary + feature bullets).
   - **Install unpacked in Chrome** (exact step-by-step: `chrome://extensions` → Developer mode → Load unpacked → select `extension/`).
   - **Usage**: 1-click toolbar ON/OFF toggle (persisted globally), visual ON/OFF badge, danger-word safety highlight + Chrome notification.
   - **Configuration (`extension/config.js`)**: How to edit `clickDelayMs`, `dangerPatterns`, `approveLabels`, `promptContainerSelectors`, and `debug`, then hit Reload.
   - **Fast Reload & Troubleshooting**:
     - Right-click toolbar icon → **"Reload extension"** (or press `Alt+Shift+R` / customize at `chrome://extensions/shortcuts`) — automatically re-attaches to open `gemini.google.com/app*` tabs without refreshing them.
     - Right-click toolbar icon → **"Debug: Dump Gemini prompt DOM"** to print a compact DOM snapshot of visible dialogs/buttons in DevTools Console if Gemini ever updates its UI markup.
   - **Running tests**: `npm test`.
2. Update `./AGENTS.md` `## Repo structure` with the actual `extension/` layout.

## In scope / Out of scope
- **In scope**: `./README.md` and `./AGENTS.md` repo structure update.
- **Out of scope**: Code changes to `extension/` or tests.

## Review Focus
- **#1 Failure Mode**: Documentation drifting from actual file paths, config key names, or menu/shortcut labels implemented in Tickets `06`–`08`. Verified by checking every referenced path, config key, and menu label directly against `extension/manifest.json`, `extension/config.js`, and `extension/lib/background-logic.js`.

## Implementation plan
1. Read implemented `extension/manifest.json`, `extension/config.js`, and `extension/lib/background-logic.js` to confirm exact keys, menu labels, and shortcut names.
2. Write `./README.md` and update `./AGENTS.md`.
3. Run `npm test` and `lint-docs README.md AGENTS.md` (if available) to verify cleanliness.

## Acceptance criteria
- `./README.md` accurately documents unpacked installation, toolbar toggle, `extension/config.js` editing, seamless reload, DOM debug dump, and `npm test`.
- `./AGENTS.md` `## Repo structure` matches actual files on disk.
- `npm test` remains green.

## Completion checklist (do not skip)
- [x] Verify all documented paths, keys, and menu labels against implemented code
- [x] Update `## Changes made`, `## Steps to verify`, `## Code improvement opportunities`
- [x] Run `/verify-simon` via `invoke_subagent` and record `Subagent ID` + `PASS`
- [x] Set status per `Review:` tier (`auto` → `resolved`, `batch`/`gate` → `ready-for-review`) & commit

## Changes made 2026-12-31
- **Model**: `unknown`
- **Why**: Provide accurate unpacked installation, usage, configuration, reload, troubleshooting, and test documentation in `README.md`, and bring `AGENTS.md` `## Repo structure` in sync with the implemented repository layout.
- **Special things to note**:
  - Every documented path, `config.js` key/default, storage key (`autoApproveEnabled`), badge/tooltip string, context menu label (`"Reload extension"`, `"Debug: Dump Gemini prompt DOM"`), shortcut (`Alt+Shift+R`), notification title, and console snapshot prefix (`[GeminiAutoApprove] Debug DOM Snapshot:`) was verified directly against `extension/manifest.json`, `extension/config.js`, `extension/lib/background-logic.js`, `extension/lib/state.js`, and `extension/lib/content-runtime.js`.
  - Pre-existing `lint-docs` warnings in `AGENTS.md` (lines 5, 58, and existing em dashes) were left untouched to stay within Ticket 09 scope.
  - `invoke_subagent` is unavailable in this environment, so verification is handed back to the parent Overseer after Step 7 (no self-verification, no commit, status remains `claimed`).
- **Change outline**:
  - Created `README.md` covering summary + features, unpacked Chrome installation, ON/OFF toggle usage & visual feedback, `extension/config.js` reference table, fast reload (`Reload extension` / `Alt+Shift+R`) & DOM debug dump troubleshooting, and `npm test` scripts.
  - Updated `AGENTS.md` `## Repo structure` with `README.md`, full `extension/` layout (`manifest.json`, `config.js`, `background.js`, `content.js`, `icons/`, `lib/`, `tests/`), updated `package.json` scripts, and `vitest.config.js`.

## Steps to verify
1. Open `README.md` and confirm the unpacked install steps (`chrome://extensions` → Developer mode → Load unpacked → `extension/`), ON/OFF toggle behavior, `extension/config.js` keys/defaults, context menu labels, `Alt+Shift+R` shortcut, and `npm test` instructions match the code.
2. Check `AGENTS.md` `## Repo structure` against the actual files on disk (`find . -maxdepth 4 -not -path './.git/*' -not -path './node_modules/*'`).
3. Run `npm test` and confirm all 6 test files (108 tests) pass.
4. Run `lint-docs README.md AGENTS.md` and confirm `README.md` produces zero warnings.
5. **Edge cases to check**: Verify `README.md` uses Unicode arrows (`→`) rather than LaTeX arrows and documents what to do if OS notifications are muted (inline red outline and banner still appear).

## Verification brake
- Pass 1 (`c_d457ea8f632b27f6`, Model: `unknown`): PASS (6 test files / 108 tests passed, 0 failed, 0 skipped; `lint-docs README.md` = 0 warnings; all documented paths/keys/labels verified verbatim)

## Code improvement opportunities
- Consider adding a dedicated `lint:docs` script to `package.json` or CI check so future doc edits automatically catch promotional buzzwords, wordy phrases, and em-dash overuse.
- Consider cleaning up the pre-existing `lint-docs` warnings in `AGENTS.md` (lines 5 and 58 `[bossy modal]` and em-dash count) in a separate docs hygiene pass.

