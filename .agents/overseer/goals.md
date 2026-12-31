# Goals — GeminiAutoApprove

## Core Purpose
Build and maintain a private, lightweight Chrome Manifest V3 extension for Simon that automatically clicks "Approve" on confirmation prompt boxes appearing on `gemini.google.com/app*`, enabling autonomous agent runs without manual babysitting.

## Strategic Goals
1. **Scoped & Safe Automation**: Run strictly on `gemini.google.com/app*` and click only genuine Gemini confirmation/prompt "Approve" buttons without false positives on unrelated UI controls.
2. **Effortless Control**: Toggle auto-approve ON/OFF in a single click via the Chrome toolbar icon with unmistakable visual feedback.
3. **Fast Local Dev & Troubleshooting Loop**: Make reloading the unpacked extension and diagnosing DOM/selector issues inside Chrome frictionless during testing and when Gemini updates its UI.
4. **Simple, Maintainable Architecture**: Keep the codebase clean, minimal, well-tested at module seams, and easy to iterate on without unnecessary build complexity.

## Explicit Non-Goals
- Publishing to the Chrome Web Store or supporting non-Chromium browsers.
- Automating sites outside `gemini.google.com/app*`.
- Building a complex multi-page dashboard or heavy framework UI.

## Key Constraints
- Private personal Chrome extension (loaded unpacked in Chrome).
- Strict host permission scoping to `https://gemini.google.com/app*`.
- Git push policy (2026-12-31): Direct push to `main` for setup, docs, and `Review: auto` / `batch` tickets; `agent/<slug>` branches for `Review: gate` tickets.

## Definition of Success
Simon can load the extension unpacked in Chrome, toggle it ON with one click on the toolbar icon while running autonomous Gemini tasks, watch confirmation prompts auto-approve reliably without unwanted clicks, and reload/troubleshoot the extension from inside Chrome in a single action whenever iterating.
