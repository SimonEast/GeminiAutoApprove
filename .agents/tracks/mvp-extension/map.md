# Track: MVP Chrome Extension (`mvp-extension`)

## Archetype
software

## Destination
A private, unpacked Chrome Manifest V3 extension that runs strictly on `gemini.google.com/app*`, reliably detects confirmation prompt boxes with an "Approve" button, auto-clicks Approve when toggled ON via a 1-click toolbar button (skipping and alerting on configurable danger words), and provides a 1-action in-Chrome reload that re-attaches cleanly to open Gemini tabs without refreshing them.

## Notes
- Private personal extension — no Chrome Web Store packaging needed.
- Must run only on `gemini.google.com/app*`.
- Budget mode: `plenty`.
- Follow `../.agents/coding-style.md` and `../.agents/testing.md`.
- Empirical follow-up note: Live Gemini confirmation box DOM selectors are behind Google auth, so the MVP pairs resilient button/container heuristics (including open shadow-DOM traversal) with a 1-click `"Debug: Dump Gemini prompt DOM"` context-menu helper to tune selectors quickly against real Gemini markup if needed.

## Decisions so far
- [01 - Toolbar Toggle and Reload UX](./01-toolbar-toggle-and-reload-ux.md): 1-click toolbar icon toggles ON/OFF directly; right-click context menu on the toolbar icon + keyboard shortcut trigger extension reload.
- [02 - Toggle Scope and Default State](./02-toggle-scope-and-default-state.md): Global ON/OFF across all `gemini.google.com/app*` tabs, persisted in `chrome.storage.local` across restarts/reloads (default OFF on first install), with distinct ON/OFF toolbar icon + badge.
- [03 - Approval Detection and Safety Guardrails](./03-approval-detection-and-safety.md): `MutationObserver` + open shadow-DOM scan for visible `"Approve"` buttons inside prompt boxes; repo-local `extension/config.js` holds danger-word denylist + click delay; denylist matches skip clicking, highlight the prompt box, and fire a Chrome notification.
- [04 - Reload Workflow and Tab Re-Attachment](./04-reload-workflow-and-tab-reattach.md): `chrome.runtime.reload()` + automatic `chrome.scripting.executeScript` re-injection into open `gemini.google.com/app*` tabs on install/startup, with a window cleanup hook tearing down prior observers without refreshing tabs.
- [05 - Tech Stack and Testing Strategy](./05-tech-stack-and-testing-strategy.md): Zero-build vanilla JS (JSDoc) loaded unpacked from `extension/`, Vitest + DOM test suite for pure matching/guardrail/state modules, plus a right-click `"Debug: Dump Gemini prompt DOM"` troubleshooting helper.

## Not yet specified
- *(none — all MVP decisions resolved; live Gemini DOM markup will be empirically verified during first local Chrome test using the built-in debug dumper)*

## Out of scope
- Chrome Web Store publishing, multi-browser (Firefox/Safari) support, or auto-clicking on sites outside `gemini.google.com/app*`.
- In-extension Options UI for editing the denylist (handled via repo-local `extension/config.js` + Reload).
