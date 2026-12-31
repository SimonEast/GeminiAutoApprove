# 09 - Install & Troubleshooting Guide

Status: ready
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
- [ ] Verify all documented paths, keys, and menu labels against implemented code
- [ ] Update `## Changes made`, `## Steps to verify`, `## Code improvement opportunities`
- [ ] Run `/verify-simon` via `invoke_subagent` and record `Subagent ID` + `PASS`
- [ ] Set status per `Review:` tier (`auto` → `resolved`, `batch`/`gate` → `ready-for-review`) & commit
