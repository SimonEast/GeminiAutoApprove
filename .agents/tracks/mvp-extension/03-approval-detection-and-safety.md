# 03 - Approval Detection and Safety Guardrails

Status: open
Type: grilling

## Question
How aggressively should the extension match and click "Approve" buttons on `gemini.google.com/app*`, and what safety guardrails or click feedback (delay, denylist, toast/badge count) should it include?

## Context
- Gemini's web UI uses Angular components and may render confirmation prompt cards/dialogs dynamically via `MutationObserver` (potentially inside custom elements or shadow roots).
- Key decisions:
  1. Match criteria: Exact button label `"Approve"` (case-insensitive, trimmed, visible & enabled) inside a confirmation/prompt card vs. also matching variants (e.g., `"Allow"`, `"Confirm"`).
  2. Timing: Click immediately on detection vs. brief delay (e.g., 500–1000ms) so Simon can see what's being approved and cancel if needed.
  3. Guardrails: Click all matching Approve buttons when enabled, or skip/highlight prompts containing configurable danger keywords (e.g., `rm -rf`, `force push`, `delete`).
  4. Feedback: Console log + toolbar badge click counter vs. subtle on-page toast notification.
