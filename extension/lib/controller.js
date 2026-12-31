import { findApprovablePrompts, isElementVisibleAndEnabled } from './matcher.js';

// =============================================================================
// Auto-Approve Controller Factory
// =============================================================================

/**
 * Create a stateful controller that scans a DOM root for approvable prompts,
 * enforces danger-pattern guardrails, deduplicates buttons via a `WeakSet`,
 * and manages cancellable delayed clicks.
 *
 * Pure vanilla ES module with zero Chrome API dependencies so it runs
 * identically inside Chrome content scripts and Vitest (`happy-dom`).
 *
 * Example:
 * const controller = createAutoApproveController({ config: CONFIG });
 * controller.setEnabled(true);
 * controller.scan(document);
 *
 * Options:
 * - `config` (object): Configuration matching `extension/config.js`
 * - `onBeforeClick` (function): Optional hook called before scheduling/executing a safe click
 * - `onClick` (function): Optional click executor (default: `match.button.click()`)
 * - `onBlocked` (function): Optional hook called once per blocked dangerous button
 * - `onLog` (function): Optional diagnostic logger
 * - `setTimeoutFn` (function): Optional timer scheduler (default: `globalThis.setTimeout`)
 * - `clearTimeoutFn` (function): Optional timer canceller (default: `globalThis.clearTimeout`)
 *
 * @param {Object} options - Controller configuration and callbacks
 * @returns {{ setEnabled: (nextEnabled: boolean) => void, isEnabled: () => boolean, scan: (root: Node) => { scheduled: number, clicked: number, blocked: number }, cleanup: () => void }}
 */
export function createAutoApproveController(options = {}) {
	const {
		config = {},
		onBeforeClick,
		onClick = (match) => match.button.click(),
		onBlocked,
		onLog,
		setTimeoutFn = (...args) => globalThis.setTimeout(...args),
		clearTimeoutFn = (...args) => globalThis.clearTimeout(...args),
	} = options;

	let enabled = false;

	/**
	 * Tracks button element instances that have already been clicked or flagged
	 * as dangerous so repeated mutations never double-click or spam notifications.
	 */
	const processedButtons = new WeakSet();

	/**
	 * Tracks in-flight delayed click timers keyed by button element so rapid DOM
	 * mutations never schedule duplicate timers for the same button.
	 *
	 * @type {Map<Element, unknown>}
	 */
	const pendingTimers = new Map();

	/** Emit a diagnostic log message when `onLog` is provided. */
	function log(message, details) {
		if (typeof onLog === 'function') {
			onLog(message, details);
		}
	}

	/** Cancel and clear all pending delayed click timers immediately. */
	function cancelAllPendingTimers() {
		for (const timerId of pendingTimers.values()) {
			clearTimeoutFn(timerId);
		}
		pendingTimers.clear();
	}

	/**
	 * Re-verify safety preconditions right before clicking, then mark the button
	 * processed and invoke `onClick`.
	 *
	 * @param {{ button: Element, container: Element, promptText: string, danger: { blocked: boolean, matchedPattern: string | null } }} match
	 * @returns {boolean} True if the click was executed
	 */
	function executeClick(match) {
		// Re-check enabled state, DOM attachment, and visibility/enabled right before clicking
		// to avoid races when toggled OFF or when Gemini removes/disables the button mid-delay.
		if (!enabled) {
			log('Skipped click because controller was disabled', { promptText: match.promptText });
			return false;
		}
		if (!match.button.isConnected) {
			log('Skipped click because button was detached from DOM', { promptText: match.promptText });
			return false;
		}
		if (!isElementVisibleAndEnabled(match.button)) {
			log('Skipped click because button is no longer visible/enabled', { promptText: match.promptText });
			return false;
		}

		processedButtons.add(match.button);
		onClick(match);
		log('Clicked approve button', { promptText: match.promptText });
		return true;
	}

	/**
	 * Enable or disable auto-approval. Turning OFF immediately cancels all
	 * pending delayed click timers.
	 *
	 * @param {boolean} nextEnabled - Desired enabled state
	 */
	function setEnabled(nextEnabled) {
		enabled = Boolean(nextEnabled);
		if (!enabled) {
			cancelAllPendingTimers();
		}
	}

	/**
	 * Return whether the controller is currently enabled.
	 *
	 * @returns {boolean}
	 */
	function isEnabled() {
		return enabled;
	}

	/**
	 * Scan `root` for approvable prompts and either block dangerous ones or
	 * schedule/execute safe clicks according to `config.clickDelayMs`.
	 *
	 * @param {Document | DocumentFragment | ShadowRoot | Element} root - DOM root to scan
	 * @returns {{ scheduled: number, clicked: number, blocked: number }} Counts for this scan pass
	 */
	function scan(root) {
		const stats = { scheduled: 0, clicked: 0, blocked: 0 };

		if (!enabled || !root) {
			return stats;
		}

		const matches = findApprovablePrompts(root, config);
		const delayMs = Number(config.clickDelayMs) || 0;

		for (const match of matches) {
			// Skip buttons already handled (clicked/blocked) or waiting on a pending timer.
			if (processedButtons.has(match.button) || pendingTimers.has(match.button)) {
				continue;
			}

			// Step 1: Never click prompts matching dangerPatterns; notify only once per button.
			if (match.danger.blocked) {
				processedButtons.add(match.button);
				stats.blocked += 1;
				if (typeof onBlocked === 'function') {
					onBlocked(match);
				}
				log('Blocked dangerous prompt', {
					matchedPattern: match.danger.matchedPattern,
					promptText: match.promptText,
				});
				continue;
			}

			// Step 2: Safe prompt — notify caller before clicking or waiting.
			if (typeof onBeforeClick === 'function') {
				onBeforeClick(match);
			}

			// Step 3: Click immediately when delay <= 0, otherwise schedule a cancellable timer.
			if (delayMs <= 0) {
				if (executeClick(match)) {
					stats.clicked += 1;
				}
			} else {
				const timerId = setTimeoutFn(() => {
					pendingTimers.delete(match.button);
					executeClick(match);
				}, delayMs);
				pendingTimers.set(match.button, timerId);
				stats.scheduled += 1;
			}
		}

		return stats;
	}

	/**
	 * Disable the controller and cancel all pending delayed click timers.
	 */
	function cleanup() {
		enabled = false;
		cancelAllPendingTimers();
	}

	return {
		setEnabled,
		isEnabled,
		scan,
		cleanup,
	};
}
