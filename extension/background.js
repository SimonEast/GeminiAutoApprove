import {
	STORAGE_KEY,
	applyActionAppearance,
	getEnabledState,
	setEnabledState,
	toggleEnabledState,
} from './lib/state.js';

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

// Step 1: On install or update, initialize to OFF only when no valid boolean is already stored.
// This preserves the user's ON/OFF choice across extension reloads and updates.
chrome.runtime.onInstalled.addListener(async () => {
	const existing = await chrome.storage.local.get(STORAGE_KEY);
	if (typeof existing?.[STORAGE_KEY] !== 'boolean') {
		await setEnabledState(chrome.storage.local, false);
	}
	await syncActionFromStorage();
});

// Step 2: Re-sync toolbar appearance whenever Chrome starts up.
chrome.runtime.onStartup.addListener(async () => {
	await syncActionFromStorage();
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
