# 02 - Toggle Scope and Default State

Status: open
Type: grilling

## Question
Should the ON/OFF toggle apply globally across all `gemini.google.com/app*` tabs or per-tab, and what should the default state be when Chrome starts or a new Gemini tab opens?

## Context
- **Global toggle**: One shared ON/OFF state stored in `chrome.storage` — flipping it turns auto-approve on/off across every open Gemini tab at once.
- **Per-tab toggle**: Each Gemini tab has its own independent ON/OFF state (so you can leave autonomous coding running in Tab A while manually reviewing Tab B).
- **Default state**: Starting OFF by default on browser restart avoids surprise auto-clicks, whereas persisting the last ON/OFF state in `chrome.storage.local` is more convenient across restarts/reloads.
