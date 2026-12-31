# Friction — GeminiAutoApprove

## Tooling / Scripts / MCPs
- 2026-12-31: Ticket 08 implementer hit a quick CLI flag retry on `edit-file` (requires `--old`/`--new` flags rather than positional args when not using stdin heredoc).

## Skills / Docs / AGENTS.md
- 2026-12-31: `github-repos` Known Repos table does not yet list `SimonEast/GeminiAutoApprove` (proposed in adaptive skill footer).
- 2026-12-31: Ticket 06 Pass 1 `/verify-simon` caught missing subpattern-by-subpattern regex breakdown comment in `extension/config.js` (fixed and passed Pass 2; reminding subsequent implementers avoided any repeat in `07`–`08`).

## Codebase Refactors
- 2026-12-31: `extension/lib/controller.js` `executeClick` does not re-check `checkDangerPatterns` right before clicking after `clickDelayMs` (logged as non-blocking improvement opportunity in Ticket 07 — good candidate for Improvement Harvester at track completion).
