# 05 - Tech Stack and Testing Strategy

Status: open
Type: grilling
Blocked by: 02, 03, 04

## Question
What codebase stack (zero-build vanilla JS vs. TypeScript/bundler) and testing/diagnostics strategy should we use?

## Context
- **Zero-build vanilla ES/JS** (with JSDoc types if desired): Chrome loads the repo folder (or `extension/`) directly as an unpacked extension with zero build step — edit/pull and hit Reload in Chrome immediately.
- **Vitest + jsdom/happy-dom** in Node for unit-testing pure matching/detection/debounce/state logic without needing a browser.
- **Troubleshooting helper**: Optional right-click context menu or console helper to dump the DOM of any currently visible confirmation box so Simon can easily share real Gemini markup if selectors ever need tuning.
