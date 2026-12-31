# 02 - Toggle Scope and Default State

Status: resolved
Type: grilling

## Question
Should the ON/OFF toggle apply globally across all `gemini.google.com/app*` tabs or per-tab, and what should the default state be when Chrome starts or a new Gemini tab opens?

## Answer
- **Scope**: Global ON/OFF toggle across all `gemini.google.com/app*` tabs.
- **Persistence**: Persist the enabled/disabled state in `chrome.storage.local` so Chrome remembers the last ON/OFF state across browser restarts and extension reloads (defaulting to `false` / OFF on first-ever install).
- **Visual state**: Toolbar icon and badge reflect global state clearly (e.g., green icon + `ON` badge when enabled, muted grey icon + `OFF` or empty badge when disabled, plus tooltip showing current state and session click count).
