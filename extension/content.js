// Zero-build MV3 classic content script shell.
// Calls any previous cleanup handle immediately, then dynamically imports the
// ES modules from `config.js` and `lib/*.js`.

(async () => {
	// Step 1: Tear down any previously injected instance synchronously on entry.
	if (typeof window.__geminiAutoApproveCleanup === 'function') {
		window.__geminiAutoApproveCleanup();
	}

	// Track the latest injection attempt so a slower earlier dynamic import
	// cannot mount after a newer injection has already started.
	const injectionToken = (window.__geminiAutoApproveToken ?? 0) + 1;
	window.__geminiAutoApproveToken = injectionToken;

	try {
		// Step 2: Load ES modules via web_accessible_resources (zero build step).
		const [{ CONFIG }, matcher, { createAutoApproveController }, { startContentRuntime }] =
			await Promise.all([
				import(chrome.runtime.getURL('config.js')),
				import(chrome.runtime.getURL('lib/matcher.js')),
				import(chrome.runtime.getURL('lib/controller.js')),
				import(chrome.runtime.getURL('lib/content-runtime.js')),
			]);

		// Abort if another injection superseded this one while imports were loading.
		if (window.__geminiAutoApproveToken !== injectionToken) {
			return;
		}

		// Step 3: Start the event-driven runtime lifecycle.
		await startContentRuntime({
			window,
			document,
			chrome,
			config: CONFIG,
			matcher,
			createAutoApproveController,
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error ?? '');
		// Matches Chrome's orphaned content-script error after an extension reload/update:
		// - `extension context invalidated` : exact error phrase emitted by Chrome MV3 runtime APIs
		// - `i`                             : case-insensitive match
		if (/extension context invalidated/i.test(message)) {
			// Clean up silently when the extension was reloaded mid-injection.
			window.__geminiAutoApproveCleanup?.();
			return;
		}
		console.error('[GeminiAutoApprove] Failed to initialize content script:', error);
	}
})();
