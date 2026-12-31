// =============================================================================
// Storage Constants & Toggle State Helpers
// =============================================================================

/** Key used in chrome.storage.local for the global ON/OFF toggle. */
export const STORAGE_KEY = 'autoApproveEnabled';

/** Pixel sizes provided in extension/icons/ for both ON and OFF states. */
const ICON_SIZES = [16, 32, 48, 128];

/**
 * Read the persisted auto-approve enabled flag from storage.
 *
 * Returns `true` only when the stored value is strictly boolean `true`.
 * Unset, `null`, `undefined`, or corrupt non-boolean values safely default to `false`.
 *
 * Example:
 * await getEnabledState(chrome.storage.local) → false
 *
 * @param {{ get: (key: string) => Promise<Record<string, unknown>> }} storageArea - Chrome storage area
 * @returns {Promise<boolean>} True only when explicitly enabled
 */
export async function getEnabledState(storageArea) {
	const result = await storageArea.get(STORAGE_KEY);
	return result?.[STORAGE_KEY] === true;
}

/**
 * Persist the auto-approve enabled flag to storage as a strict boolean.
 *
 * Example:
 * await setEnabledState(chrome.storage.local, true) → true
 *
 * @param {{ set: (items: Record<string, unknown>) => Promise<void> }} storageArea - Chrome storage area
 * @param {unknown} enabled - Desired enabled state (coerced to boolean)
 * @returns {Promise<boolean>} The persisted boolean state
 */
export async function setEnabledState(storageArea, enabled) {
	const normalized = Boolean(enabled);
	await storageArea.set({ [STORAGE_KEY]: normalized });
	return normalized;
}

/**
 * Flip the current auto-approve enabled flag and persist the new value.
 *
 * Example:
 * await toggleEnabledState(chrome.storage.local) → true (when previously false or unset)
 *
 * @param {{ get: (key: string) => Promise<Record<string, unknown>>, set: (items: Record<string, unknown>) => Promise<void> }} storageArea - Chrome storage area
 * @returns {Promise<boolean>} The new persisted boolean state
 */
export async function toggleEnabledState(storageArea) {
	const current = await getEnabledState(storageArea);
	return setEnabledState(storageArea, !current);
}

// =============================================================================
// Toolbar Action Appearance Helpers
// =============================================================================

/**
 * Build the icon path map for a given enabled/disabled state.
 *
 * @param {'on' | 'off'} variant - Icon state variant
 * @returns {Record<number, string>} Map of pixel size to relative icon path
 */
function buildIconPaths(variant) {
	/** @type {Record<number, string>} */
	const paths = {};
	for (const size of ICON_SIZES) {
		paths[size] = `icons/icon-${variant}-${size}.png`;
	}
	return paths;
}

/**
 * Compute toolbar badge text, color, tooltip title, and icon paths for a state.
 *
 * Example:
 * getActionAppearance(true) → { badgeText: 'ON', badgeColor: '#059669', title: 'Gemini Auto Approve: ON (click to pause)', iconPaths: { ... } }
 *
 * @param {boolean} enabled - Whether auto-approve is currently enabled
 * @returns {{ badgeText: string, badgeColor: string, title: string, iconPaths: Record<number, string> }}
 */
export function getActionAppearance(enabled) {
	if (enabled) {
		return {
			badgeText: 'ON',
			badgeColor: '#059669',
			title: 'Gemini Auto Approve: ON (click to pause)',
			iconPaths: buildIconPaths('on'),
		};
	}

	return {
		badgeText: 'OFF',
		badgeColor: '#64748b',
		title: 'Gemini Auto Approve: OFF (click to enable)',
		iconPaths: buildIconPaths('off'),
	};
}

/**
 * Apply the computed appearance for `enabled` to Chrome's toolbar action API.
 *
 * @param {{ setBadgeText: Function, setBadgeBackgroundColor: Function, setTitle: Function, setIcon: Function }} actionApi - chrome.action API
 * @param {boolean} enabled - Whether auto-approve is currently enabled
 * @returns {Promise<void>}
 */
export async function applyActionAppearance(actionApi, enabled) {
	const appearance = getActionAppearance(enabled);
	await Promise.all([
		actionApi.setBadgeText({ text: appearance.badgeText }),
		actionApi.setBadgeBackgroundColor({ color: appearance.badgeColor }),
		actionApi.setTitle({ title: appearance.title }),
		actionApi.setIcon({ path: appearance.iconPaths }),
	]);
}
