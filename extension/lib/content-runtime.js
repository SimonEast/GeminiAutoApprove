// =============================================================================
// Constants & Compiled Patterns
// =============================================================================

/** Storage key shared with `extension/lib/state.js` for the global ON/OFF flag. */
const STORAGE_KEY = 'autoApproveEnabled';

/** Global cleanup hook name placed on `window` for idempotent re-injection. */
const CLEANUP_KEY = '__geminiAutoApproveCleanup';

/** Attribute written on prompt containers to indicate pending/blocked status. */
const STATUS_ATTR = 'data-gemini-auto-approve-status';

/** Attribute marking inline warning banners injected by this extension. */
const BANNER_ATTR = 'data-gemini-auto-approve-banner';

/** Maximum characters sent in a `PROMPT_BLOCKED` notification excerpt. */
const MAX_EXCERPT_LENGTH = 200;

/**
 * Matches Chrome's orphaned content-script error raised after the extension is
 * reloaded or updated while a tab remains open.
 *
 * Subpattern breakdown:
 * - `extension context invalidated` : exact error phrase emitted by Chrome MV3 runtime APIs
 * - `i`                             : case-insensitive match
 */
const CONTEXT_INVALIDATED_REGEX = /extension context invalidated/i;

/**
 * MutationObserver options tuned for prompt detection with minimal overhead.
 * Watches subtree additions/removals and the specific attributes that control
 * button enablement and visibility.
 */
const OBSERVER_OPTIONS = {
	childList: true,
	subtree: true,
	attributes: true,
	attributeFilter: ['disabled', 'aria-disabled', 'hidden', 'class', 'style'],
};

// =============================================================================
// Pure Helpers
// =============================================================================

/**
 * Determine whether an error indicates that this content script's extension
 * context was invalidated by a reload/update.
 *
 * Example:
 * isContextInvalidatedError(new Error('Extension context invalidated.')) → true
 *
 * @param {unknown} error - Caught error value
 * @returns {boolean} True when the extension context is no longer valid
 */
export function isContextInvalidatedError(error) {
	const message = error instanceof Error ? error.message : String(error ?? '');
	return CONTEXT_INVALIDATED_REGEX.test(message);
}

// =============================================================================
// Visual Feedback Helpers
// =============================================================================

/**
 * Apply subtle inline visual feedback to a matched prompt container and track
 * any style/DOM changes so `cleanup()` can restore them cleanly on reload.
 *
 * @param {Element | null | undefined} container - Prompt container element
 * @param {'pending' | 'blocked'} status - Feedback state
 * @param {string | null} matchedPattern - Pattern name when `status === 'blocked'`
 * @param {Document} doc - Owner document used to create warning banners
 * @param {{ originalStyles: Map<Element, { outline: string, outlineOffset: string }>, injectedBanners: Set<Element> }} tracked
 */
function applyContainerFeedback(container, status, matchedPattern, doc, tracked) {
	if (!container || container.nodeType !== 1) {
		return;
	}

	if (!tracked.originalStyles.has(container)) {
		tracked.originalStyles.set(container, {
			outline: container.style?.outline ?? '',
			outlineOffset: container.style?.outlineOffset ?? '',
		});
	}

	if (container.style) {
		container.style.outline = status === 'blocked' ? '2px solid #dc2626' : '2px solid #16a34a';
		container.style.outlineOffset = '2px';
	}
	container.setAttribute?.(STATUS_ATTR, status);

	if (status !== 'blocked') {
		return;
	}

	// Insert a single compact warning banner using textContent (never innerHTML).
	const existingBanner = container.querySelector?.(`[${BANNER_ATTR}="true"]`);
	if (existingBanner) {
		return;
	}

	const banner = doc.createElement('div');
	banner.setAttribute(BANNER_ATTR, 'true');
	banner.setAttribute('role', 'status');
	banner.textContent = `Auto-approve blocked: matched "${matchedPattern ?? 'unknown pattern'}"`;
	banner.style.marginTop = '6px';
	banner.style.padding = '4px 8px';
	banner.style.borderRadius = '4px';
	banner.style.backgroundColor = '#fef2f2';
	banner.style.color = '#991b1b';
	banner.style.border = '1px solid #fecaca';
	banner.style.fontSize = '12px';
	banner.style.fontWeight = '600';

	container.appendChild(banner);
	tracked.injectedBanners.add(banner);
}

// =============================================================================
// Runtime Lifecycle
// =============================================================================

/**
 * Mount the Gemini Auto Approve content script runtime with idempotent teardown,
 * dynamic open shadow-DOM observation, visual feedback, debug DOM dump handling,
 * and automatic self-cleanup if the extension context becomes invalidated.
 *
 * Options:
 * - `window` (Window): Target window hosting `MutationObserver` and cleanup handle
 * - `document` (Document): Target document to observe and scan
 * - `chrome` (typeof chrome): Chrome runtime/storage API (or mock)
 * - `config` (object): Extension `CONFIG` object
 * - `matcher` (object): Module exporting `collectDebugDomSnapshot` and `findApprovablePrompts`
 * - `createAutoApproveController` (function): Controller factory from `lib/controller.js`
 *
 * @param {Object} deps - Injected runtime dependencies
 * @returns {Promise<{ cleanup: () => void, scan: () => void }>}
 */
export async function startContentRuntime(deps) {
	const {
		window: targetWindow,
		document: targetDocument,
		chrome: chromeApi,
		config = {},
		matcher,
		createAutoApproveController,
	} = deps;

	// Step 1: Tear down any previous instance immediately so zero duplicate observers remain.
	if (typeof targetWindow[CLEANUP_KEY] === 'function') {
		targetWindow[CLEANUP_KEY]();
	}

	let cleanedUp = false;
	let pollTimerId = null;

	/** @type {Set<MutationObserver>} */
	const observers = new Set();
	/** @type {WeakSet<ShadowRoot>} */
	const observedShadowRoots = new WeakSet();

	const trackedFeedback = {
		/** @type {Map<Element, { outline: string, outlineOffset: string }>} */
		originalStyles: new Map(),
		/** @type {Set<Element>} */
		injectedBanners: new Set(),
	};

	const logDebug = (message, details) => {
		if (config.debug) {
			console.log(`[GeminiAutoApprove] ${message}`, details ?? '');
		}
	};

	/**
	 * Execute a callback safely; if Chrome signals that the extension context
	 * was invalidated, self-cleanup immediately instead of throwing uncaught errors.
	 *
	 * @template T
	 * @param {() => T} fn - Callback to run
	 * @returns {T | undefined}
	 */
	function runSafely(fn) {
		if (cleanedUp) {
			return undefined;
		}
		try {
			const result = fn();
			if (result && typeof result.then === 'function') {
				return result.catch((error) => {
					if (isContextInvalidatedError(error)) {
						cleanup();
						return undefined;
					}
					logDebug('Async runtime error', error);
					return undefined;
				});
			}
			return result;
		} catch (error) {
			if (isContextInvalidatedError(error)) {
				cleanup();
				return undefined;
			}
			logDebug('Runtime error', error);
			return undefined;
		}
	}

	// Step 2: Create the auto-approve controller with visual feedback and notification hooks.
	const controller = createAutoApproveController({
		config,
		setTimeoutFn: (...args) => targetWindow.setTimeout(...args),
		clearTimeoutFn: (...args) => targetWindow.clearTimeout(...args),
		onLog: logDebug,
		onBeforeClick: (match) => {
			applyContainerFeedback(match.container, 'pending', null, targetDocument, trackedFeedback);
		},
		onBlocked: (match) => {
			const matchedPattern = match.danger?.matchedPattern ?? 'unknown pattern';
			const promptExcerpt = String(match.promptText ?? '').slice(0, MAX_EXCERPT_LENGTH);
			applyContainerFeedback(
				match.container,
				'blocked',
				matchedPattern,
				targetDocument,
				trackedFeedback,
			);
			runSafely(() =>
				chromeApi.runtime.sendMessage({
					type: 'PROMPT_BLOCKED',
					matchedPattern,
					promptExcerpt,
				}),
			);
		},
	});

	/**
	 * Discover any open `shadowRoot` trees under `root` and attach a
	 * `MutationObserver` to each one exactly once.
	 *
	 * @param {Node | null | undefined} root - Starting node to traverse
	 */
	function observeShadowRootsUnder(root) {
		if (cleanedUp || !root || typeof targetWindow.MutationObserver !== 'function') {
			return;
		}

		if (root.shadowRoot) {
			attachShadowObserver(root.shadowRoot);
		}

		if (typeof root.querySelectorAll !== 'function') {
			return;
		}

		const descendants = root.querySelectorAll('*');
		for (const el of descendants) {
			if (el.shadowRoot) {
				attachShadowObserver(el.shadowRoot);
			}
		}
	}

	/**
	 * Attach a `MutationObserver` to a single open `shadowRoot` if not already observed.
	 *
	 * @param {ShadowRoot} shadowRoot - Open shadow root to observe
	 */
	function attachShadowObserver(shadowRoot) {
		if (cleanedUp || !shadowRoot || observedShadowRoots.has(shadowRoot)) {
			return;
		}
		observedShadowRoots.add(shadowRoot);

		const shadowObserver = new targetWindow.MutationObserver((mutations) => {
			handleMutations(mutations);
		});
		shadowObserver.observe(shadowRoot, OBSERVER_OPTIONS);
		observers.add(shadowObserver);

		// Also check for nested shadow roots already inside this shadow tree.
		observeShadowRootsUnder(shadowRoot);
	}

	/** Run a full scan safely and discover any newly attached shadow roots. */
	function scan() {
		runSafely(() => {
			observeShadowRootsUnder(targetDocument);
			controller.scan(targetDocument);
		});
	}

	/** Handle DOM mutations in light DOM or any observed open shadow root. */
	function handleMutations(mutations) {
		runSafely(() => {
			for (const mutation of mutations ?? []) {
				for (const added of mutation.addedNodes ?? []) {
					if (added && added.nodeType === 1) {
						observeShadowRootsUnder(added);
					}
				}
			}
			controller.scan(targetDocument);
		});
	}

	// Step 3: Listen for global ON/OFF toggle changes from chrome.storage.local.
	function onStorageChanged(changes, areaName) {
		runSafely(() => {
			if (areaName !== 'local' || !Object.prototype.hasOwnProperty.call(changes, STORAGE_KEY)) {
				return;
			}
			const nextEnabled = changes[STORAGE_KEY]?.newValue === true;
			controller.setEnabled(nextEnabled);
			if (nextEnabled) {
				scan();
			}
		});
	}

	// Step 4: Respond to debug DOM dump requests from the background context menu.
	function onRuntimeMessage(message, _sender, sendResponse) {
		if (message?.type !== 'DUMP_DEBUG_DOM') {
			return false;
		}
		runSafely(() => {
			const snapshot = matcher.collectDebugDomSnapshot(targetDocument);
			console.log('[GeminiAutoApprove] Debug DOM Snapshot:', snapshot);
			if (typeof sendResponse === 'function') {
				sendResponse({ ok: true, snapshot });
			}
		});
		return false;
	}

	/**
	 * Idempotent teardown: disconnect all observers (root + shadow roots),
	 * clear any optional polling interval, remove Chrome listeners, disable
	 * the controller, and restore injected inline feedback.
	 */
	function cleanup() {
		if (cleanedUp) {
			return;
		}
		cleanedUp = true;

		for (const observer of observers) {
			observer.disconnect();
		}
		observers.clear();

		if (pollTimerId !== null) {
			targetWindow.clearInterval(pollTimerId);
			pollTimerId = null;
		}

		chromeApi.storage?.onChanged?.removeListener?.(onStorageChanged);
		chromeApi.runtime?.onMessage?.removeListener?.(onRuntimeMessage);

		controller.cleanup();

		for (const banner of trackedFeedback.injectedBanners) {
			banner.remove?.();
		}
		trackedFeedback.injectedBanners.clear();

		for (const [container, style] of trackedFeedback.originalStyles) {
			container.removeAttribute?.(STATUS_ATTR);
			if (container.style) {
				container.style.outline = style.outline;
				container.style.outlineOffset = style.outlineOffset;
			}
		}
		trackedFeedback.originalStyles.clear();

		if (targetWindow[CLEANUP_KEY] === cleanup) {
			delete targetWindow[CLEANUP_KEY];
		}
	}

	// Step 5: Register global cleanup handle and attach Chrome listeners.
	targetWindow[CLEANUP_KEY] = cleanup;
	chromeApi.storage?.onChanged?.addListener?.(onStorageChanged);
	chromeApi.runtime?.onMessage?.addListener?.(onRuntimeMessage);

	// Step 6: Start root MutationObserver and observe any existing open shadow roots.
	if (typeof targetWindow.MutationObserver === 'function' && targetDocument.documentElement) {
		const rootObserver = new targetWindow.MutationObserver((mutations) => {
			handleMutations(mutations);
		});
		rootObserver.observe(targetDocument.documentElement, OBSERVER_OPTIONS);
		observers.add(rootObserver);
		observeShadowRootsUnder(targetDocument);
	}

	// Step 7: Only start a polling interval when explicitly configured (> 0).
	const intervalMs = Number(config.scanIntervalMs) || 0;
	if (intervalMs > 0) {
		pollTimerId = targetWindow.setInterval(scan, intervalMs);
	}

	// Step 8: Hydrate initial ON/OFF state from storage and perform an initial scan.
	await runSafely(async () => {
		const stored = await chromeApi.storage.local.get(STORAGE_KEY);
		if (cleanedUp) {
			return;
		}
		const initialEnabled = stored?.[STORAGE_KEY] === true;
		controller.setEnabled(initialEnabled);
		if (initialEnabled) {
			scan();
		}
	});

	return { cleanup, scan };
}
