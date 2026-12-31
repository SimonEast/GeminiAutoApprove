import { describe, expect, test, vi } from 'vitest';
import {
	GEMINI_APP_URL_PATTERN,
	MENU_IDS,
	handleCommand,
	handleContextMenuClick,
	notifyBlockedPrompt,
	registerContextMenus,
	reinjectContentScripts,
} from '../background-logic.js';

/**
 * Create a minimal mock `chrome` API surface for testing background logic.
 */
function createMockChrome(overrides = {}) {
	const chromeApi = {
		contextMenus: {
			removeAll: vi.fn().mockResolvedValue(undefined),
			create: vi.fn(),
		},
		tabs: {
			query: vi.fn().mockResolvedValue([]),
			sendMessage: vi.fn().mockResolvedValue({ ok: true }),
		},
		scripting: {
			executeScript: vi.fn().mockResolvedValue([]),
		},
		runtime: {
			reload: vi.fn(),
			getURL: vi.fn((path) => `chrome-extension://test-id/${path}`),
		},
		notifications: {
			create: vi.fn().mockResolvedValue('notif-1'),
		},
	};

	return {
		...chromeApi,
		...overrides,
		contextMenus: { ...chromeApi.contextMenus, ...overrides.contextMenus },
		tabs: { ...chromeApi.tabs, ...overrides.tabs },
		scripting: { ...chromeApi.scripting, ...overrides.scripting },
		runtime: { ...chromeApi.runtime, ...overrides.runtime },
		notifications: { ...chromeApi.notifications, ...overrides.notifications },
	};
}

describe('registerContextMenus()', () => {
	test('calls removeAll() before creating both action context menu items', async () => {
		const callOrder = [];
		const chromeApi = createMockChrome({
			contextMenus: {
				removeAll: vi.fn(async () => {
					callOrder.push('removeAll');
				}),
				create: vi.fn((item) => {
					callOrder.push(`create:${item.id}`);
				}),
			},
		});

		await registerContextMenus(chromeApi);

		expect(chromeApi.contextMenus.removeAll).toHaveBeenCalledTimes(1);
		expect(chromeApi.contextMenus.create).toHaveBeenCalledTimes(2);
		expect(callOrder).toEqual([
			'removeAll',
			`create:${MENU_IDS.RELOAD}`,
			`create:${MENU_IDS.DEBUG_DOM}`,
		]);

		expect(chromeApi.contextMenus.create).toHaveBeenCalledWith(
			expect.objectContaining({
				id: MENU_IDS.RELOAD,
				title: 'Reload extension',
				contexts: ['action'],
			}),
		);
		expect(chromeApi.contextMenus.create).toHaveBeenCalledWith(
			expect.objectContaining({
				id: MENU_IDS.DEBUG_DOM,
				title: 'Debug: Dump Gemini prompt DOM',
				contexts: ['action'],
			}),
		);
	});
});

describe('reinjectContentScripts()', () => {
	test('queries open Gemini app tabs and injects content.js into each', async () => {
		const chromeApi = createMockChrome({
			tabs: {
				query: vi.fn().mockResolvedValue([{ id: 10 }, { id: 25 }]),
			},
		});

		const result = await reinjectContentScripts(chromeApi);

		expect(chromeApi.tabs.query).toHaveBeenCalledWith({ url: GEMINI_APP_URL_PATTERN });
		expect(chromeApi.scripting.executeScript).toHaveBeenCalledTimes(2);
		expect(chromeApi.scripting.executeScript).toHaveBeenNthCalledWith(1, {
			target: { tabId: 10 },
			files: ['content.js'],
		});
		expect(chromeApi.scripting.executeScript).toHaveBeenNthCalledWith(2, {
			target: { tabId: 25 },
			files: ['content.js'],
		});
		expect(result).toEqual({
			injectedTabIds: [10, 25],
			failedTabIds: [],
		});
	});

	test('continues injecting remaining tabs when one tab throws during executeScript', async () => {
		const chromeApi = createMockChrome({
			tabs: {
				query: vi.fn().mockResolvedValue([{ id: 1 }, { id: 2 }, { id: 3 }]),
			},
			scripting: {
				executeScript: vi.fn(async ({ target }) => {
					if (target.tabId === 2) {
						throw new Error('Cannot access contents of discarded tab');
					}
					return [];
				}),
			},
		});

		const result = await reinjectContentScripts(chromeApi);

		expect(chromeApi.scripting.executeScript).toHaveBeenCalledTimes(3);
		expect(result).toEqual({
			injectedTabIds: [1, 3],
			failedTabIds: [2],
		});
	});
});

describe('handleContextMenuClick() and handleCommand()', () => {
	test('reloads extension when Reload context menu item is clicked', async () => {
		const chromeApi = createMockChrome();

		const result = await handleContextMenuClick(chromeApi, { menuItemId: MENU_IDS.RELOAD });

		expect(chromeApi.runtime.reload).toHaveBeenCalledTimes(1);
		expect(result).toEqual({ action: 'reload' });
	});

	test('sends DUMP_DEBUG_DOM message to active Gemini app tab', async () => {
		const chromeApi = createMockChrome({
			tabs: {
				sendMessage: vi.fn().mockResolvedValue({ ok: true, snapshot: { dialogs: [] } }),
			},
		});

		const result = await handleContextMenuClick(
			chromeApi,
			{ menuItemId: MENU_IDS.DEBUG_DOM },
			{ id: 42, url: 'https://gemini.google.com/app/abc123' },
		);

		expect(chromeApi.tabs.sendMessage).toHaveBeenCalledWith(42, { type: 'DUMP_DEBUG_DOM' });
		expect(result.action).toBe('debug-dom');
		expect(result.sent).toBe(true);
	});

	test('skips DUMP_DEBUG_DOM and logs notice when active tab is not Gemini app', async () => {
		const onLog = vi.fn();
		const chromeApi = createMockChrome();

		const result = await handleContextMenuClick(
			chromeApi,
			{ menuItemId: MENU_IDS.DEBUG_DOM },
			{ id: 7, url: 'https://example.com/' },
			{ onLog },
		);

		expect(chromeApi.tabs.sendMessage).not.toHaveBeenCalled();
		expect(onLog).toHaveBeenCalledTimes(1);
		expect(result).toEqual({ action: 'debug-dom', sent: false, reason: 'not-gemini-tab' });
	});

	test('reloads extension on reload-extension command and ignores other commands', () => {
		const chromeApi = createMockChrome();

		expect(handleCommand(chromeApi, 'other-command')).toBe(false);
		expect(chromeApi.runtime.reload).not.toHaveBeenCalled();

		expect(handleCommand(chromeApi, 'reload-extension')).toBe(true);
		expect(chromeApi.runtime.reload).toHaveBeenCalledTimes(1);
	});
});

describe('notifyBlockedPrompt()', () => {
	test.each([
		['normal prompt', 'rm -rf', 'Run rm -rf /tmp/demo', 'rm -rf', 'Run rm -rf /tmp/demo'],
		['missing excerpt', 'force push', undefined, 'force push', '(no prompt text captured)'],
		['empty excerpt', '--force', '   ', '--force', '(no prompt text captured)'],
		['missing pattern', undefined, 'Delete everything', 'unknown pattern', 'Delete everything'],
	])('creates notification safely for %s', async (_label, matchedPattern, promptExcerpt, expectedPattern, expectedExcerpt) => {
		const chromeApi = createMockChrome();

		await notifyBlockedPrompt(chromeApi, { matchedPattern, promptExcerpt });

		expect(chromeApi.notifications.create).toHaveBeenCalledTimes(1);
		const options = chromeApi.notifications.create.mock.calls[0][0];
		expect(options.type).toBe('basic');
		expect(options.iconUrl).toBe('chrome-extension://test-id/icons/icon-off-128.png');
		expect(options.message).toContain(expectedPattern);
		expect(options.message).toContain(expectedExcerpt);
	});

	test('truncates prompt excerpts longer than 200 characters', async () => {
		const chromeApi = createMockChrome();
		const longExcerpt = 'A'.repeat(350);

		await notifyBlockedPrompt(chromeApi, {
			matchedPattern: 'drop table',
			promptExcerpt: longExcerpt,
		});

		const options = chromeApi.notifications.create.mock.calls[0][0];
		expect(options.message).toContain('drop table');
		expect(options.message.length).toBeLessThan(260);
		expect(options.message).toContain('…');
		expect(options.message).not.toContain('A'.repeat(201));
	});
});
