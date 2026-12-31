// =============================================================================
// Constants
// =============================================================================

/** Chrome match pattern strictly scoping extension injection to Gemini's app. */
export const GEMINI_APP_URL_PATTERN = 'https://gemini.google.com/app*';

/** Stable context menu IDs registered on the toolbar icon (`contexts: ['action']`). */
export const MENU_IDS = {
	RELOAD: 'gemini-auto-approve-reload',
	DEBUG_DOM: 'gemini-auto-approve-debug-dom',
};

/** Keyboard shortcut command ID defined in `manifest.json`. */
export const RELOAD_COMMAND_ID = 'reload-extension';

/** Maximum characters kept for a blocked-prompt excerpt in Chrome notifications. */
export const MAX_NOTIFICATION_EXCERPT_LENGTH = 200;

/**
 * Matches one or more consecutive whitespace characters so excerpts can be
 * collapsed onto a compact single line before display in a notification.
 *
 * Subpattern breakdown:
 * - `\s+` : one or more whitespace characters (spaces, tabs, newlines, non-breaking spaces)
 * - `g`   : global flag so every whitespace run in the excerpt is collapsed
 */
const WHITESPACE_RUN_REGEX = /\s+/g;

// =============================================================================
// Internal Helpers
// =============================================================================

/**
 * Check whether a tab URL falls inside the strictly allowed Gemini app scope.
 *
 * @param {string | null | undefined} url - Tab URL to inspect
 * @returns {boolean} True when the URL matches `https://gemini.google.com/app*`
 */
export function isGeminiAppUrl(url) {
	return typeof url === 'string' && url.startsWith('https://gemini.google.com/app');
}

/**
 * Normalize whitespace in a prompt excerpt and truncate it to `maxLength`
 * characters (including trailing ellipsis when truncated).
 *
 * Example:
 * truncateExcerpt('  hello   world  ', 200) → 'hello world'
 *
 * @param {string | null | undefined} text - Raw prompt text
 * @param {number} [maxLength=200] - Maximum allowed output length
 * @returns {string} Compact, bounded excerpt (empty string when absent)
 */
export function truncateExcerpt(text, maxLength = MAX_NOTIFICATION_EXCERPT_LENGTH) {
	if (typeof text !== 'string') {
		return '';
	}
	const normalized = text.trim().replace(WHITESPACE_RUN_REGEX, ' ');
	if (normalized.length === 0) {
		return '';
	}
	if (normalized.length <= maxLength) {
		return normalized;
	}
	return `${normalized.slice(0, Math.max(0, maxLength - 1))}…`;
}

// =============================================================================
// Context Menus & Commands
// =============================================================================

/**
 * Replace all toolbar context menu items with Reload and Debug DOM actions.
 * Always calls `removeAll()` first so reloading the extension never throws
 * duplicate menu ID errors.
 *
 * @param {typeof chrome} chromeApi - Chrome API object (or mock)
 * @returns {Promise<void>}
 */
export async function registerContextMenus(chromeApi) {
	// Step 1: Clear any prior menu registrations before adding fresh items.
	await chromeApi.contextMenus.removeAll();

	// Step 2: Register seamless reload item on the toolbar action icon.
	chromeApi.contextMenus.create({
		id: MENU_IDS.RELOAD,
		title: 'Reload extension',
		contexts: ['action'],
	});

	// Step 3: Register DOM snapshot debug item on the toolbar action icon.
	chromeApi.contextMenus.create({
		id: MENU_IDS.DEBUG_DOM,
		title: 'Debug: Dump Gemini prompt DOM',
		contexts: ['action'],
	});
}

/**
 * Dispatch clicks on the extension's right-click toolbar context menu items.
 *
 * @param {typeof chrome} chromeApi - Chrome API object (or mock)
 * @param {{ menuItemId?: string }} info - Click event info from Chrome
 * @param {{ id?: number, url?: string } | undefined} tab - Active tab passed by Chrome
 * @param {{ onLog?: (message: string) => void }} [options={}] - Optional logger
 * @returns {Promise<object>} Action outcome summary
 */
export async function handleContextMenuClick(chromeApi, info, tab, options = {}) {
	const onLog = typeof options.onLog === 'function' ? options.onLog : (msg) => console.info(msg);

	// Step 1: Handle seamless reload request.
	if (info?.menuItemId === MENU_IDS.RELOAD) {
		chromeApi.runtime.reload();
		return { action: 'reload' };
	}

	// Step 2: Handle debug DOM dump request on the active tab.
	if (info?.menuItemId === MENU_IDS.DEBUG_DOM) {
		let targetTab = tab;
		if (!targetTab || typeof targetTab.id !== 'number') {
			const tabs = await chromeApi.tabs.query({ active: true, currentWindow: true });
			targetTab = Array.isArray(tabs) ? tabs[0] : undefined;
		}

		if (!targetTab || typeof targetTab.id !== 'number' || !isGeminiAppUrl(targetTab.url)) {
			onLog(
				`[GeminiAutoApprove] Debug DOM dump skipped: active tab (${targetTab?.url ?? 'none'}) is not ${GEMINI_APP_URL_PATTERN}.`,
			);
			return { action: 'debug-dom', sent: false, reason: 'not-gemini-tab' };
		}

		try {
			const response = await chromeApi.tabs.sendMessage(targetTab.id, { type: 'DUMP_DEBUG_DOM' });
			return { action: 'debug-dom', sent: true, tabId: targetTab.id, response };
		} catch (error) {
			onLog(`[GeminiAutoApprove] Could not send DUMP_DEBUG_DOM to tab ${targetTab.id}: ${error?.message ?? error}`);
			return { action: 'debug-dom', sent: false, reason: 'send-failed' };
		}
	}

	return { action: 'ignored' };
}

/**
 * Dispatch keyboard shortcut commands defined in `manifest.json`.
 *
 * @param {typeof chrome} chromeApi - Chrome API object (or mock)
 * @param {string} command - Command identifier from `chrome.commands.onCommand`
 * @returns {boolean} True when the command was recognized and handled
 */
export function handleCommand(chromeApi, command) {
	if (command === RELOAD_COMMAND_ID) {
		chromeApi.runtime.reload();
		return true;
	}
	return false;
}

// =============================================================================
// Tab Re-Injection & Notifications
// =============================================================================

/**
 * Re-inject `content.js` into all already-open `https://gemini.google.com/app*`
 * tabs without refreshing them. Individual tab failures (discarded/unloaded or
 * mid-navigation tabs) are isolated so remaining tabs still get re-injected.
 *
 * @param {typeof chrome} chromeApi - Chrome API object (or mock)
 * @returns {Promise<{ injectedTabIds: number[], failedTabIds: number[] }>}
 */
export async function reinjectContentScripts(chromeApi) {
	const injectedTabIds = [];
	const failedTabIds = [];

	const tabs = await chromeApi.tabs.query({ url: GEMINI_APP_URL_PATTERN });
	for (const tab of tabs ?? []) {
		if (typeof tab?.id !== 'number') {
			continue;
		}
		try {
			await chromeApi.scripting.executeScript({
				target: { tabId: tab.id },
				files: ['content.js'],
			});
			injectedTabIds.push(tab.id);
		} catch {
			// Isolate discarded/mid-navigation tab errors so other tabs still receive the fresh script.
			failedTabIds.push(tab.id);
		}
	}

	return { injectedTabIds, failedTabIds };
}

/**
 * Show a basic Chrome notification when a dangerous Gemini prompt is blocked.
 * Normalizes and truncates long excerpts (> 200 chars) and handles missing or
 * empty payloads cleanly.
 *
 * @param {typeof chrome} chromeApi - Chrome API object (or mock)
 * @param {{ matchedPattern?: string, promptExcerpt?: string }} [payload={}] - Blocked prompt details
 * @returns {Promise<void>}
 */
export async function notifyBlockedPrompt(chromeApi, payload = {}) {
	const matchedPattern =
		typeof payload?.matchedPattern === 'string' && payload.matchedPattern.trim().length > 0
			? payload.matchedPattern.trim()
			: 'unknown pattern';

	const excerpt = truncateExcerpt(payload?.promptExcerpt, MAX_NOTIFICATION_EXCERPT_LENGTH);
	const displayExcerpt = excerpt.length > 0 ? excerpt : '(no prompt text captured)';

	const iconUrl =
		typeof chromeApi.runtime?.getURL === 'function'
			? chromeApi.runtime.getURL('icons/icon-off-128.png')
			: 'icons/icon-off-128.png';

	await chromeApi.notifications.create({
		type: 'basic',
		iconUrl,
		title: 'Gemini Auto Approve: Blocked dangerous prompt',
		message: `Matched "${matchedPattern}". ${displayExcerpt}`,
	});
}
