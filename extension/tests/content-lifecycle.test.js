// @vitest-environment happy-dom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { CONFIG } from '../config.js';
import { STORAGE_KEY } from '../lib/state.js';
import { createAutoApproveController } from '../lib/controller.js';
import * as matcher from '../lib/matcher.js';
import { startContentRuntime } from '../lib/content-runtime.js';

/**
 * Create a mock `chrome` runtime/storage environment for content script tests.
 */
function createMockChrome({ enabled = true, onSendMessage } = {}) {
	const storageListeners = new Set();
	const messageListeners = new Set();

	const chromeApi = {
		storage: {
			local: {
				get: vi.fn(async (key) => (key === STORAGE_KEY ? { [STORAGE_KEY]: enabled } : {})),
			},
			onChanged: {
				addListener: vi.fn((fn) => storageListeners.add(fn)),
				removeListener: vi.fn((fn) => storageListeners.delete(fn)),
			},
		},
		runtime: {
			sendMessage: vi.fn(async (msg) => {
				if (onSendMessage) {
					return onSendMessage(msg);
				}
				return { ok: true };
			}),
			onMessage: {
				addListener: vi.fn((fn) => messageListeners.add(fn)),
				removeListener: vi.fn((fn) => messageListeners.delete(fn)),
			},
		},
	};

	return {
		chromeApi,
		storageListeners,
		messageListeners,
		emitStorageChange(changes, areaName = 'local') {
			for (const fn of storageListeners) {
				fn(changes, areaName);
			}
		},
		emitMessage(message, sender = {}) {
			let capturedResponse;
			const sendResponse = vi.fn((resp) => {
				capturedResponse = resp;
			});
			for (const fn of messageListeners) {
				fn(message, sender, sendResponse);
			}
			return { sendResponse, capturedResponse };
		},
	};
}

/**
 * Helper to create and attach a confirmation dialog with Cancel + Approve buttons.
 */
function mountPromptDialog(promptText = 'Allow reading README.md?') {
	const dialog = document.createElement('div');
	dialog.setAttribute('role', 'dialog');

	const p = document.createElement('p');
	p.textContent = promptText;
	dialog.appendChild(p);

	const cancelButton = document.createElement('button');
	cancelButton.textContent = 'Cancel';
	dialog.appendChild(cancelButton);

	const approveButton = document.createElement('button');
	approveButton.textContent = 'Approve';
	dialog.appendChild(approveButton);

	document.body.appendChild(dialog);
	return { dialog, cancelButton, approveButton };
}

/** Flush queued microtasks and MutationObserver callbacks. */
async function flushAsync() {
	await Promise.resolve();
	await Promise.resolve();
	await new Promise((resolve) => setTimeout(resolve, 0));
}

afterEach(() => {
	window.__geminiAutoApproveCleanup?.();
	document.body.innerHTML = '';
	vi.restoreAllMocks();
});

describe('startContentRuntime()', () => {
	test('re-injecting calls prior cleanup, disconnects observers, and avoids duplicate clicks', async () => {
		const env1 = createMockChrome({ enabled: true });
		const env2 = createMockChrome({ enabled: true });

		await startContentRuntime({
			window,
			document,
			chrome: env1.chromeApi,
			config: { ...CONFIG, clickDelayMs: 0, scanIntervalMs: 0 },
			matcher,
			createAutoApproveController,
		});

		expect(typeof window.__geminiAutoApproveCleanup).toBe('function');
		expect(env1.storageListeners.size).toBe(1);
		expect(env1.messageListeners.size).toBe(1);

		const originalCleanup = window.__geminiAutoApproveCleanup;
		const firstCleanupSpy = vi.fn(() => originalCleanup());
		window.__geminiAutoApproveCleanup = firstCleanupSpy;

		await startContentRuntime({
			window,
			document,
			chrome: env2.chromeApi,
			config: { ...CONFIG, clickDelayMs: 0, scanIntervalMs: 0 },
			matcher,
			createAutoApproveController,
		});

		expect(firstCleanupSpy).toHaveBeenCalledTimes(1);
		expect(env1.storageListeners.size).toBe(0);
		expect(env1.messageListeners.size).toBe(0);
		expect(env2.storageListeners.size).toBe(1);
		expect(env2.messageListeners.size).toBe(1);

		// Adding a prompt dialog should trigger exactly one click from the active runtime.
		const { approveButton } = mountPromptDialog('Safe read operation');
		const clickSpy = vi.spyOn(approveButton, 'click');
		await flushAsync();

		expect(clickSpy).toHaveBeenCalledTimes(1);
	});

	test('does not start setInterval when scanIntervalMs is 0 (pure event-driven mode)', async () => {
		const setIntervalSpy = vi.spyOn(window, 'setInterval');
		const env = createMockChrome({ enabled: true });

		await startContentRuntime({
			window,
			document,
			chrome: env.chromeApi,
			config: { ...CONFIG, clickDelayMs: 0, scanIntervalMs: 0 },
			matcher,
			createAutoApproveController,
		});

		expect(setIntervalSpy).not.toHaveBeenCalled();
	});

	test('observes dynamically discovered open shadow roots and disconnects them on cleanup', async () => {
		const env = createMockChrome({ enabled: true });
		const runtime = await startContentRuntime({
			window,
			document,
			chrome: env.chromeApi,
			config: { ...CONFIG, clickDelayMs: 0, scanIntervalMs: 0 },
			matcher,
			createAutoApproveController,
		});

		const host = document.createElement('div');
		const shadowRoot = host.attachShadow({ mode: 'open' });
		document.body.appendChild(host);
		await flushAsync();

		const dialog = document.createElement('div');
		dialog.setAttribute('role', 'dialog');
		const p = document.createElement('p');
		p.textContent = 'Read workspace file?';
		const approveButton = document.createElement('button');
		approveButton.textContent = 'Approve';
		const clickSpy = vi.spyOn(approveButton, 'click');
		dialog.append(p, approveButton);

		// Mutate inside shadow root only (does not mutate light DOM).
		shadowRoot.appendChild(dialog);
		await flushAsync();

		expect(clickSpy).toHaveBeenCalledTimes(1);

		// Cleanup should disconnect all observers including the shadow root observer.
		runtime.cleanup();
		expect(env.storageListeners.size).toBe(0);
		expect(env.messageListeners.size).toBe(0);
	});

	test('marks blocked dangerous prompts with warning outline/banner and sends PROMPT_BLOCKED', async () => {
		const env = createMockChrome({ enabled: true });
		await startContentRuntime({
			window,
			document,
			chrome: env.chromeApi,
			config: { ...CONFIG, clickDelayMs: 0, scanIntervalMs: 0 },
			matcher,
			createAutoApproveController,
		});

		const { dialog, approveButton } = mountPromptDialog('Execute rm -rf /important');
		const clickSpy = vi.spyOn(approveButton, 'click');
		await flushAsync();

		expect(clickSpy).not.toHaveBeenCalled();
		expect(dialog.getAttribute('data-gemini-auto-approve-status')).toBe('blocked');
		expect(dialog.textContent).toContain('Auto-approve blocked');
		expect(env.chromeApi.runtime.sendMessage).toHaveBeenCalledWith(
			expect.objectContaining({
				type: 'PROMPT_BLOCKED',
				promptExcerpt: expect.stringContaining('rm -rf /important'),
			}),
		);
	});

	test('self-cleans gracefully on Extension context invalidated errors', async () => {
		const env = createMockChrome({
			enabled: true,
			onSendMessage: () => {
				throw new Error('Extension context invalidated.');
			},
		});

		await startContentRuntime({
			window,
			document,
			chrome: env.chromeApi,
			config: { ...CONFIG, clickDelayMs: 0, scanIntervalMs: 0 },
			matcher,
			createAutoApproveController,
		});

		expect(() => mountPromptDialog('Execute rm -rf /boom')).not.toThrow();
		await flushAsync();

		expect(env.storageListeners.size).toBe(0);
		expect(env.messageListeners.size).toBe(0);
		expect(window.__geminiAutoApproveCleanup).toBeUndefined();
	});

	test('responds to DUMP_DEBUG_DOM message with snapshot summary', async () => {
		const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
		const env = createMockChrome({ enabled: false });

		await startContentRuntime({
			window,
			document,
			chrome: env.chromeApi,
			config: { ...CONFIG, clickDelayMs: 0, scanIntervalMs: 0 },
			matcher,
			createAutoApproveController,
		});

		mountPromptDialog('Confirm action?');
		const { sendResponse, capturedResponse } = env.emitMessage({ type: 'DUMP_DEBUG_DOM' });

		expect(sendResponse).toHaveBeenCalledTimes(1);
		expect(capturedResponse.ok).toBe(true);
		expect(capturedResponse.snapshot.dialogs).toHaveLength(1);
		expect(consoleSpy).toHaveBeenCalled();
	});
});
