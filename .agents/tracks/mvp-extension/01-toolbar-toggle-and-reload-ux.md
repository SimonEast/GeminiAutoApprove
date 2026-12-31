# 01 - Toolbar Toggle and Reload UX

Status: resolved
Type: grilling

## Question
How should the Chrome toolbar button handle toggling auto-approve ON/OFF and reloading the extension during testing and troubleshooting?

## Answer
- **Toggle**: Clicking the toolbar icon directly toggles auto-approve ON/OFF in 1 click (no popup menu in the way).
- **Reload**: Provide a right-click context menu item on the toolbar icon ("Reload extension") plus a Chrome keyboard shortcut (`commands` in `manifest.json`) to trigger an instant reload from inside Chrome.
