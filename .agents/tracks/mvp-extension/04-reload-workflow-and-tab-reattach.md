# 04 - Reload Workflow and Tab Re-Attachment

Status: resolved
Type: grilling

## Question
When triggering "Reload extension" (via toolbar right-click menu or keyboard shortcut), how should open `gemini.google.com/app*` tabs be handled so the updated content script takes effect cleanly?

## Answer
- **Seamless re-injection without page refresh**:
  - Right-clicking the toolbar icon → **"Reload extension"** (or pressing the configured Chrome keyboard shortcut) calls `chrome.runtime.reload()`.
  - On `chrome.runtime.onInstalled` (and `chrome.runtime.onStartup`), the background service worker queries all open `https://gemini.google.com/app*` tabs and programmatically injects the fresh content script via `chrome.scripting.executeScript`.
  - The content script registers a cleanup handle on `window.__geminiAutoApproveCleanup` so any newly injected copy cleanly disconnects the previous `MutationObserver`, clears pending timers, and removes old listeners before starting — avoiding duplicate observers while keeping active Gemini sessions uninterrupted.
