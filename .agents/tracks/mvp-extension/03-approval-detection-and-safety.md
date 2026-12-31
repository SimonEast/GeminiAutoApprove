# 03 - Approval Detection and Safety Guardrails

Status: resolved
Type: grilling

## Question
How aggressively should the extension match and click "Approve" buttons on `gemini.google.com/app*`, and what safety guardrails or click feedback (delay, denylist, toast/badge count) should it include?

## Answer
- **Detection**: Observe `gemini.google.com/app*` via `MutationObserver` (plus periodic lightweight sweep and open shadow-DOM traversal) for visible, enabled confirmation/prompt containers containing an `"Approve"` button (case-insensitive trimmed text match). Track already-processed button/prompt instances via a `WeakSet` to prevent double-clicking.
- **Configurable danger-word denylist**: Read danger keywords/patterns and click delay from a simple repo-local config file (`extension/config.js`) so Simon can edit locally and hit Reload to apply immediately.
  - Default danger keywords include high-risk patterns such as `rm -rf`, `force push`, `--force`, `delete`, `drop table`, `format`, `sudo rm`, `wipe`, `reset --hard`.
  - When a prompt box's text matches any denylist entry: **do not click**; visually highlight the prompt box with a warning border/label showing the matched keyword and trigger a Chrome notification (`chrome.notifications`) so Simon is alerted even from another tab.
- **Safe click behavior**: When enabled and no denylist pattern matches, wait a short configurable delay (default `500ms` in `extension/config.js`, settable to `0`) with a subtle highlight before clicking `"Approve"`, and log the action to the console with timestamp + prompt snippet.
