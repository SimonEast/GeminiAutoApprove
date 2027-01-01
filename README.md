# Gemini Auto Approve

A lightweight Chrome Manifest V3 extension that automatically clicks **Approve** on safe Gemini confirmation prompts while blocking prompts that match configurable safety patterns. It runs strictly on `https://gemini.google.com/app*` with no build step required.

- **Global ON/OFF toggle**: 1-click toolbar icon toggle persisted across restarts and reloads (`chrome.storage.local`), defaulting to **OFF** on first install.
- **Visual ON/OFF badge**: Clear toolbar icon and badge (`ON` in green, `OFF` in slate) so you always know whether auto-approval is active.
- **Safety blocking & feedback**: Prompts matching `dangerPatterns` are never auto-approved; they get a red outline, an inline warning banner, and a Chrome notification.
- **Fast reload**: Reloading automatically re-attaches the content script to open `gemini.google.com/app*` tabs without refreshing them.
- **Human-editable config**: Tweak delays, button labels, selectors, and danger patterns directly in `extension/config.js`.

## Install unpacked in Chrome

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the `extension/` folder inside this repository.
5. *(Optional)* Pin **Gemini Auto Approve** to the Chrome toolbar so the ON/OFF badge is always visible.

## Usage

- **Toggle ON/OFF**: Click the **Gemini Auto Approve** toolbar icon to switch globally between **OFF** (default on first install) and **ON**. The state is saved under `autoApproveEnabled` in `chrome.storage.local` and preserved across browser restarts and extension reloads.
- **Toolbar indicator**:
  - **OFF**: Slate badge (`OFF`), tooltip `Gemini Auto Approve: OFF (click to enable)`.
  - **ON**: Green badge (`ON`), tooltip `Gemini Auto Approve: ON (click to pause)`.
- **Visual prompt feedback**:
  - Safe prompts waiting for `clickDelayMs` show a green outline (`2px solid #16a34a`).
  - Blocked prompts show a red outline (`2px solid #dc2626`), an inline banner (`Auto-approve blocked: matched "<pattern>"`), and a Chrome notification titled `Gemini Auto Approve: Blocked dangerous prompt` (with the matched pattern and a prompt excerpt capped at 200 characters).

## Configuration (`extension/config.js`)

Edit `extension/config.js` directly (no build or bundling step is required):

| Key | Default | Purpose |
| --- | --- | --- |
| `clickDelayMs` | `500` | Delay (ms) between detecting a safe prompt and clicking its Approve button. |
| `scanIntervalMs` | `0` | Fallback polling interval (ms). Keep at `0` for pure `MutationObserver` mode; set a positive value (for example `1000`) only if Gemini updates bypass observers. |
| `approveLabels` | `['Approve', 'Allow']` | Button labels eligible for auto-approval (case-insensitive trimmed match). |
| `dangerPatterns` | Regex & string list | Substrings or `RegExp` patterns that block auto-approval (includes recursive `rm -rf`/`rm -fr`, `'force push'`, `'--force'`, `'git reset --hard'`, `'drop table'`, `'sudo rm'`, `'format '`, `'wipe'`, `'delete'`). |
| `promptContainerSelectors` | 7 selectors | CSS selectors checked sequentially to locate confirmation prompt containers (`remy-confirmation-card-v2`, `[role="dialog"]`, `[role="alertdialog"]`, `mat-dialog-container`, `.confirmation-dialog`, `[data-test-id*="confirm" i]`, `[data-test-id*="approval" i]`). |
| `debug` | `false` | Set to `true` to enable verbose `[GeminiAutoApprove]` console logging. |

After saving `extension/config.js`, reload the extension using **Reload extension** or `Alt+Shift+R` (below) for changes to take effect.

## Fast reload & troubleshooting

- **Reload without refreshing tabs**: Right-click the toolbar icon → **"Reload extension"**, or press `Alt+Shift+R` (customizable at `chrome://extensions/shortcuts` under **Reload Gemini Auto Approve**). Open `https://gemini.google.com/app*` tabs are automatically re-injected without a page refresh, and prior observers/banners are cleaned up before the new instance attaches.
- **Inspect Gemini's prompt markup**: If Gemini updates its UI and prompts stop matching, switch to the Gemini tab, open DevTools Console, and right-click the toolbar icon → **"Debug: Dump Gemini prompt DOM"**. The content script logs a compact snapshot prefixed with `[GeminiAutoApprove] Debug DOM Snapshot:`. Use that output to update `promptContainerSelectors` or `approveLabels` in `extension/config.js`.
- **Notifications not appearing**: Ensure Chrome notifications are allowed for your OS/browser profile. The inline red outline and warning banner still appear on blocked prompts even if OS notifications are muted.

## Running tests

```bash
npm test
```

Additional scripts in `package.json`:

- `npm run test:watch`: Run Vitest in watch mode.
- `npm run test:interactive`: Run Vitest once with colored output.
