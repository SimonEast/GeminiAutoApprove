# 05 - Tech Stack and Testing Strategy

Status: resolved
Type: grilling
Blocked by: 02, 3, 4

## Question
What codebase stack (zero-build vanilla JS vs. TypeScript/bundler) and testing/diagnostics strategy should we use?

## Answer
- **Stack**: Zero-build vanilla JavaScript (with JSDoc type annotations) inside `extension/`, so Chrome loads `extension/` directly as an unpacked Manifest V3 extension with zero compilation step — edit a file or `git pull`, then trigger Reload in Chrome immediately.
- **Modular separation for testing**: Keep pure logic (prompt/button matching, shadow-DOM traversal, danger-word denylist evaluation, click debounce/state machine) in clean ES modules or testable pure modules (`extension/lib/`) imported by both the extension and Vitest tests (`vitest` + `jsdom` or `happy-dom` in Node).
- **Live troubleshooting helper**: Include a second right-click toolbar context menu item (**"Debug: Dump Gemini prompt DOM"**) that logs a compact summary of visible buttons/dialogs/confirmation cards on the active Gemini tab to DevTools console (and copies/formats it cleanly) so selector tweaks take seconds if Gemini changes its DOM.
