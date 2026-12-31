# 04 - Reload Workflow and Tab Re-Attachment

Status: open
Type: grilling

## Question
When triggering "Reload extension" (via toolbar right-click menu or keyboard shortcut), how should open `gemini.google.com/app*` tabs be handled so the updated content script takes effect cleanly?

## Context
In Chrome Manifest V3, calling `chrome.runtime.reload()` reloads the extension's background service worker and manifest, **but** any already-open `gemini.google.com/app*` tab keeps its old (now-orphaned) content script until either:
- **Option A (Re-inject without refreshing tab)**: On extension startup (`runtime.onInstalled` / `runtime.onStartup`), programmatically inject the fresh content script into all open `gemini.google.com/app*` tabs via `chrome.scripting.executeScript` (tearing down any old observer via a window sentinel/AbortController) — keeps active Gemini agent runs alive with zero page reload!
- **Option B (Auto-refresh Gemini tabs)**: Reload open `gemini.google.com/app*` tabs automatically when reloading the extension — cleanest reset, but interrupts an in-progress Gemini session.
- **Option C (Extension-only reload)**: Call `chrome.runtime.reload()` only and let Simon manually refresh tabs when desired.
