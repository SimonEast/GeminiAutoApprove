import {
	STORAGE_KEY,
	applyActionAppearance,
	getEnabledState,
	setEnabledState,
	toggleEnabledState,
} from './lib/state.js';
import {
	handleCommand,
	handleContextMenuClick,
	notifyBlockedPrompt,
	registerContextMenus,
	reinjectContentScripts,
} from './lib/background-logic.js';

// =============================================================================
// Initialization & Toolbar Sync
// =============================================================================

/**
 * Read the persisted state and sync the toolbar icon, badge, and title.
 */
async function syncActionFromStorage() {
	const enabled = await getEnabledState(chrome.storage.local);
	await applyActionAppearance(chrome.action, enabled);
}

/**
 * Perform startup/install hydration: sync toolbar appearance, rebuild context
 * menus cleanly, and re-inject `content.js` into already-open Gemini app tabs.
 */
async function initializeExtension() {
	await syncActionFromStorage();
	await registerContextMenus(chrome);
	await reinjectContentScripts(chrome);
}

// Step 1: On install or update, initialize to OFF only when no valid boolean is already stored.
// This preserves the user's ON/OFF choice across extension reloads and updates.
chrome.runtime.onInstalled.addListener(async () => {
	const existing = await chrome.storage.local.get(STORAGE_KEY);
	if (typeof existing?.[STORAGE_KEY] !== 'boolean') {
		await setEnabledState(chrome.storage.local, false);
	}
	await initializeExtension();
});

// Step 2: Re-sync toolbar appearance, menus, and open Gemini tabs whenever Chrome starts up.
chrome.runtime.onStartup.addListener(async () => {
	await initializeExtension();
});

// Step 3: Toggle global ON/OFF state when the user clicks the toolbar icon.
chrome.action.onClicked.addListener(async () => {
	const nextState = await toggleEnabledState(chrome.storage.local);
	await applyActionAppearance(chrome.action, nextState);
});

// Step 4: Keep toolbar appearance in sync if storage changes from another context.
chrome.storage.onChanged.addListener((changes, areaName) => {
	if (areaName !== 'local' || !Object.prototype.hasOwnProperty.call(changes, STORAGE_KEY)) {
		return;
	}
	const enabled = changes[STORAGE_KEY]?.newValue === true;
	applyActionAppearance(chrome.action, enabled);
});

// =============================================================================
// Context Menus, Commands & Content Script Messages
// =============================================================================

// Step 5: Handle right-click toolbar context menu actions (Reload / Debug DOM dump).
chrome.contextMenus.onClicked.addListener((info, tab) => {
	handleContextMenuClick(chrome, info, tab);
});

// Step 6: Handle keyboard shortcut command (`reload-extension`).
chrome.commands.onCommand.addListener((command) => {
	handleCommand(chrome, command);
});

// Step 7: Show a Chrome notification when a content script blocks a dangerous prompt.
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
	if (message?.type !== 'PROMPT_BLOCKED') {
		return false;
	}
	notifyBlockedPrompt(chrome, message)
		.then(() => sendResponse({ ok: true }))
		.catch((error) => sendResponse({ ok: false, error: error?.message ?? String(error) }));
	// Keep message channel open for the async notification call.
	return true;
});
