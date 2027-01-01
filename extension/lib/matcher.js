// =============================================================================
// Constants & Compiled Patterns
// =============================================================================

/**
 * Matches one or more consecutive whitespace characters for label/text normalization.
 *
 * Subpattern breakdown:
 * - `\s+` : one or more whitespace characters (spaces, tabs, newlines, non-breaking spaces)
 * - `g`   : global flag so all whitespace runs in the string are collapsed to a single space
 */
const WHITESPACE_RUN_REGEX = /\s+/g;

/**
 * Matches secondary/cancel/deny action button labels used as a heuristic
 * when a confirmation prompt lacks an explicit dialog selector.
 *
 * Subpattern breakdown:
 * - `^`           : start of normalized (trimmed, lowercase) button label
 * - `(?:`         : non-capturing alternation group of common secondary action labels
 * - `cancel|deny|reject|decline|dismiss|abort|skip|block|stop|no` : exact single-word refusal/cancel labels
 * - `|`           : alternation separating single-word labels from multi-word refusal phrases
 * - `don['’]t allow` : matches Gemini's "Don't allow" button with straight (U+0027) or curly (U+2019) apostrophe
 * - `|`           : alternation for the uncontracted phrasing
 * - `do not allow` : matches the uncontracted "Do not allow" refusal label
 * - `)`           : close alternation group
 * - `$`           : end of string so longer unrelated words (e.g. "normal", "notify") do not match
 * - `i`           : case-insensitive match
 */
const SECONDARY_ACTION_LABEL_REGEX = /^(?:cancel|deny|reject|decline|dismiss|abort|skip|block|stop|no|don['’]t allow|do not allow)$/i;

/**
 * Matches button labels that resemble approval/confirmation actions when
 * capturing a compact debug DOM snapshot.
 *
 * Subpattern breakdown:
 * - `\b`    : word boundary before the keyword
 * - `(?:`   : non-capturing alternation group
 * - `approve|allow|confirm|accept|run|proceed` : common confirmation action words
 * - `)`     : close alternation group
 * - `\b`    : word boundary after the keyword
 * - `i`     : case-insensitive match
 */
const APPROVE_LIKE_LABEL_REGEX = /\b(?:approve|allow|confirm|accept|run|proceed)\b/i;

/** Selector used to locate candidate clickable buttons across light and shadow DOMs. */
const BUTTON_CANDIDATE_SELECTOR = 'button, [role="button"]';

/** Fallback dialog selectors used when building a debug DOM snapshot. */
const DEFAULT_DIALOG_SELECTORS = [
	// Match the outer Gemini custom element once (omit `.remy-confirmation-card-v2`
	// to avoid duplicating the inner `<gem-banner>` in debug snapshots).
	'remy-confirmation-card-v2',
	'[role="dialog"]',
	'[role="alertdialog"]',
	'mat-dialog-container',
	'.confirmation-dialog',
	'[data-test-id*="confirm" i]',
	'[data-test-id*="approval" i]',
];

/**
 * Maximum number of ancestor steps to climb during heuristic sibling-button
 * container detection so we never walk up to page-wide wrappers.
 */
const MAX_HEURISTIC_ANCESTOR_DEPTH = 5;

/** Maximum characters retained per text snippet inside debug DOM snapshots. */
const MAX_SNAPSHOT_TEXT_LENGTH = 200;

// =============================================================================
// Internal Helpers
// =============================================================================

/**
 * Trim and collapse whitespace runs in a string, optionally lowercasing it.
 *
 * @param {string | null | undefined} value - Raw text value
 * @returns {string} Normalized text
 */
function normalizeWhitespace(value) {
	if (typeof value !== 'string') {
		return '';
	}
	return value.trim().replace(WHITESPACE_RUN_REGEX, ' ');
}

/**
 * Return the normalized visible text or aria-label of a button element.
 * Prefers `textContent` when non-empty and falls back to `aria-label`.
 *
 * @param {Element} el - Candidate element
 * @returns {string} Normalized button label
 */
function getButtonLabel(el) {
	const visibleText = normalizeWhitespace(el.textContent);
	if (visibleText.length > 0) {
		return visibleText;
	}
	return normalizeWhitespace(el.getAttribute?.('aria-label'));
}

/**
 * Step to an element's parent, crossing an open shadow boundary to its host
 * element when `parentElement` is null.
 *
 * @param {Element} node - Starting DOM node
 * @returns {Element | null} Enclosing element or null at document root
 */
function getParentAcrossShadow(node) {
	if (node.parentElement) {
		return node.parentElement;
	}
	const rootNode = node.getRootNode?.();
	if (rootNode && rootNode.host instanceof Element) {
		return rootNode.host;
	}
	return null;
}

/**
 * Check whether an element is `<body>`, `<html>`, or otherwise a root page
 * element that must never be returned as a confirmation prompt container.
 *
 * @param {Element} el - Element to check
 * @returns {boolean} True when the element is a forbidden page-level root
 */
function isDocumentRootElement(el) {
	const doc = el.ownerDocument;
	if (el === doc?.body || el === doc?.documentElement) {
		return true;
	}
	const tagName = el.tagName?.toUpperCase();
	return tagName === 'BODY' || tagName === 'HTML';
}

/**
 * Check whether a single element is hidden via attributes or computed CSS.
 *
 * @param {Element} el - Element to inspect
 * @returns {boolean} True if hidden
 */
function isHiddenSelf(el) {
	if (el.hidden === true || el.hasAttribute?.('hidden')) {
		return true;
	}

	const view = el.ownerDocument?.defaultView || globalThis;
	if (typeof view.getComputedStyle !== 'function') {
		return false;
	}

	const style = view.getComputedStyle(el);
	if (style.display === 'none') {
		return true;
	}
	if (style.visibility === 'hidden' || style.visibility === 'collapse') {
		return true;
	}
	if (style.opacity !== '' && Number.parseFloat(style.opacity) === 0) {
		return true;
	}

	return false;
}

// =============================================================================
// Public API — Shadow DOM & Visibility
// =============================================================================

/**
 * Query all elements matching `selector` across `root` and any nested open
 * `shadowRoot` trees.
 *
 * Example:
 * queryAllDeep(document, 'button') → [HTMLButtonElement, ...]
 *
 * @param {Document | DocumentFragment | ShadowRoot | Element | null | undefined} root - Root node to search
 * @param {string} selector - CSS selector string
 * @returns {Element[]} Matched elements in traversal order
 */
export function queryAllDeep(root, selector) {
	if (!root || !selector) {
		return [];
	}

	/** @type {Element[]} */
	const matches = [];
	/** @type {Set<Element>} */
	const seenMatches = new Set();
	/** @type {Set<Node>} */
	const visitedRoots = new Set();

	/**
	 * Recursively walk `currentRoot` and any open shadow roots it owns or contains.
	 *
	 * @param {Document | DocumentFragment | ShadowRoot | Element} currentRoot
	 */
	function walk(currentRoot) {
		if (!currentRoot || visitedRoots.has(currentRoot)) {
			return;
		}
		visitedRoots.add(currentRoot);

		// Step 1: Collect selector matches inside the current root.
		if (typeof currentRoot.querySelectorAll === 'function') {
			const found = currentRoot.querySelectorAll(selector);
			for (const el of found) {
				if (!seenMatches.has(el)) {
					seenMatches.add(el);
					matches.push(el);
				}
			}
		}

		// Step 2: If the current root itself is a shadow host, recurse into its shadowRoot.
		if (currentRoot.shadowRoot) {
			walk(currentRoot.shadowRoot);
		}

		// Step 3: Discover any descendant shadow hosts and recurse into their open shadowRoots.
		if (typeof currentRoot.querySelectorAll === 'function') {
			const descendants = currentRoot.querySelectorAll('*');
			for (const el of descendants) {
				if (el.shadowRoot) {
					walk(el.shadowRoot);
				}
			}
		}
	}

	walk(root);
	return matches;
}

/**
 * Determine whether a DOM element is visible and enabled for user interaction.
 *
 * Returns `false` for `disabled`, `aria-disabled="true"`, `hidden`,
 * `display: none`, `visibility: hidden`/`collapse`, or `opacity: 0`
 * (checked on the element and its ancestors across shadow boundaries).
 *
 * Example:
 * isElementVisibleAndEnabled(button) → true
 *
 * @param {Element | null | undefined} el - Element to inspect
 * @returns {boolean} True when visible and enabled
 */
export function isElementVisibleAndEnabled(el) {
	if (!el || el.nodeType !== 1) {
		return false;
	}

	// Step 1: Check disabled states on the target element itself.
	if (el.disabled === true || el.hasAttribute?.('disabled')) {
		return false;
	}
	if (el.getAttribute?.('aria-disabled')?.toLowerCase() === 'true') {
		return false;
	}

	// Step 2: Walk up through light DOM and shadow hosts to verify visibility.
	let current = el;
	while (current) {
		if (isHiddenSelf(current)) {
			return false;
		}
		current = getParentAcrossShadow(current);
	}

	return true;
}

// =============================================================================
// Public API — Label & Container Matching
// =============================================================================

/**
 * Check whether an element's trimmed/normalized text (or `aria-label` fallback)
 * matches any label in `approveLabels` case-insensitively.
 *
 * Example:
 * matchesApproveLabel(button, ['Approve']) → true
 *
 * @param {Element | null | undefined} el - Candidate button element
 * @param {string[]} approveLabels - Allowed approval button labels
 * @returns {boolean} True if the button matches an allowed label
 */
export function matchesApproveLabel(el, approveLabels) {
	if (!el || !Array.isArray(approveLabels) || approveLabels.length === 0) {
		return false;
	}

	const label = getButtonLabel(el).toLowerCase();
	if (!label) {
		return false;
	}

	return approveLabels.some((candidate) => {
		const normalizedCandidate = normalizeWhitespace(candidate).toLowerCase();
		return normalizedCandidate.length > 0 && normalizedCandidate === label;
	});
}

/**
 * Locate the enclosing confirmation prompt container for a candidate Approve button.
 *
 * Strategy:
 * 1. Walk ancestors (crossing open shadow boundaries) checking explicit
 *    `containerSelectors` (dialogs, alertdialogs, confirmation cards).
 * 2. If none match, perform a bounded fallback search (up to 5 ancestors,
 *    never returning `<body>` or `<html>`) for a container that holds both
 *    a visible sibling secondary/cancel/deny button and non-button prompt text.
 *
 * Example:
 * findPromptContainer(approveBtn, ['[role="dialog"]']) → HTMLDivElement
 *
 * @param {Element | null | undefined} button - Candidate Approve button
 * @param {string[]} [containerSelectors=[]] - CSS selectors for confirmation containers
 * @returns {Element | null} Enclosing prompt container, or null if stray button
 */
export function findPromptContainer(button, containerSelectors = []) {
	if (!button || button.nodeType !== 1) {
		return null;
	}

	const selectors = Array.isArray(containerSelectors) ? containerSelectors : [];

	// Step 1: Prefer the closest explicit confirmation container selector.
	let current = getParentAcrossShadow(button);
	while (current && !isDocumentRootElement(current)) {
		for (const selector of selectors) {
			try {
				if (typeof current.matches === 'function' && current.matches(selector)) {
					return current;
				}
			} catch {
				// Ignore invalid user-supplied selectors without crashing detection
			}
		}
		current = getParentAcrossShadow(current);
	}

	// Step 2: Bounded fallback heuristic — require a sibling secondary/cancel/deny button
	// AND surrounding prompt text so stray "Approve" buttons in prose are rejected.
	current = getParentAcrossShadow(button);
	let depth = 0;
	while (current && !isDocumentRootElement(current) && depth < MAX_HEURISTIC_ANCESTOR_DEPTH) {
		const buttons = queryAllDeep(current, BUTTON_CANDIDATE_SELECTOR);
		const hasSiblingSecondaryAction = buttons.some((candidate) => {
			if (candidate === button || !isElementVisibleAndEnabled(candidate)) {
				return false;
			}
			const label = getButtonLabel(candidate);
			return SECONDARY_ACTION_LABEL_REGEX.test(label);
		});

		if (hasSiblingSecondaryAction) {
			const containerText = normalizeWhitespace(current.textContent);
			const buttonLabelsLength = buttons.reduce(
				(total, candidate) => total + getButtonLabel(candidate).length,
				0,
			);
			if (containerText.length > buttonLabelsLength) {
				return current;
			}
		}

		current = getParentAcrossShadow(current);
		depth += 1;
	}

	return null;
}

// =============================================================================
// Public API — Danger Guardrails & Prompt Discovery
// =============================================================================

/**
 * Evaluate prompt text against string (case-insensitive substring) and `RegExp`
 * danger patterns.
 *
 * Always resets `lastIndex = 0` on `RegExp` patterns with `global` or `sticky`
 * flags so repeated calls never produce alternating false negatives.
 *
 * Example:
 * checkDangerPatterns('rm -rf /tmp', [/rm\s+-rf/gi]) → { blocked: true, matchedPattern: '/rm\\s+-rf/gi' }
 *
 * @param {string | null | undefined} text - Prompt text to inspect
 * @param {Array<string | RegExp>} [dangerPatterns=[]] - Denylist patterns
 * @returns {{ blocked: boolean, matchedPattern: string | null }} Block verdict and matching pattern label
 */
export function checkDangerPatterns(text, dangerPatterns = []) {
	if (!Array.isArray(dangerPatterns) || dangerPatterns.length === 0) {
		return { blocked: false, matchedPattern: null };
	}

	const haystack = typeof text === 'string' ? text : '';
	const haystackLower = haystack.toLowerCase();

	for (const pattern of dangerPatterns) {
		if (typeof pattern === 'string') {
			if (pattern.length > 0 && haystackLower.includes(pattern.toLowerCase())) {
				return { blocked: true, matchedPattern: pattern };
			}
			continue;
		}

		if (pattern instanceof RegExp) {
			const isStateful = pattern.global || pattern.sticky;
			// Reset stateful regex cursor before testing to prevent alternating misses
			if (isStateful) {
				pattern.lastIndex = 0;
			}
			const matched = pattern.test(haystack);
			// Restore cursor cleanly after testing as well
			if (isStateful) {
				pattern.lastIndex = 0;
			}
			if (matched) {
				return { blocked: true, matchedPattern: pattern.toString() };
			}
		}
	}

	return { blocked: false, matchedPattern: null };
}

/**
 * Scan `root` (including nested open shadow DOMs) for visible, enabled approval
 * buttons enclosed in a valid confirmation prompt container, annotated with
 * danger-pattern evaluation results.
 *
 * Example:
 * findApprovablePrompts(document, CONFIG) → [{ button, container, promptText, danger }]
 *
 * @param {Document | DocumentFragment | ShadowRoot | Element} root - Root node to scan
 * @param {Object} config - Extension CONFIG object
 * @param {string[]} [config.approveLabels=[]] - Allowed button labels
 * @param {Array<string | RegExp>} [config.dangerPatterns=[]] - Denylist patterns
 * @param {string[]} [config.promptContainerSelectors=[]] - Prompt container selectors
 * @returns {Array<{ button: Element, container: Element, promptText: string, danger: { blocked: boolean, matchedPattern: string | null } }>}
 */
export function findApprovablePrompts(root, config = {}) {
	const approveLabels = config.approveLabels ?? [];
	const dangerPatterns = config.dangerPatterns ?? [];
	const promptContainerSelectors = config.promptContainerSelectors ?? [];

	const candidateButtons = queryAllDeep(root, BUTTON_CANDIDATE_SELECTOR);
	/** @type {Array<{ button: Element, container: Element, promptText: string, danger: { blocked: boolean, matchedPattern: string | null } }>} */
	const results = [];
	/** @type {Set<Element>} */
	const seenButtons = new Set();

	for (const button of candidateButtons) {
		if (seenButtons.has(button)) {
			continue;
		}
		// Step 1: Ignore hidden or disabled buttons.
		if (!isElementVisibleAndEnabled(button)) {
			continue;
		}
		// Step 2: Match against configured approval labels.
		if (!matchesApproveLabel(button, approveLabels)) {
			continue;
		}
		// Step 3: Require an enclosing confirmation container (reject stray buttons).
		const container = findPromptContainer(button, promptContainerSelectors);
		if (!container) {
			continue;
		}
		// Step 4: Extract prompt text and evaluate danger patterns.
		const promptText = normalizeWhitespace(container.textContent);
		const danger = checkDangerPatterns(promptText, dangerPatterns);

		seenButtons.add(button);
		results.push({ button, container, promptText, danger });
	}

	return results;
}

// =============================================================================
// Public API — Diagnostics
// =============================================================================

/**
 * Collect a compact diagnostic snapshot of dialog containers and approve-like
 * buttons currently present under `root` (including open shadow DOMs).
 *
 * Example:
 * collectDebugDomSnapshot(document) → { url, timestamp, dialogs: [...], approveLikeButtons: [...] }
 *
 * @param {Document | DocumentFragment | ShadowRoot | Element} root - Root node to inspect
 * @returns {{ url: string, timestamp: string, dialogs: Array<object>, approveLikeButtons: Array<object> }}
 */
export function collectDebugDomSnapshot(root) {
	const url =
		root?.location?.href ||
		root?.ownerDocument?.location?.href ||
		globalThis.location?.href ||
		'';

	const dialogSelector = DEFAULT_DIALOG_SELECTORS.join(', ');
	const dialogs = queryAllDeep(root, dialogSelector).map((el) => ({
		tag: el.tagName?.toLowerCase() || '',
		role: el.getAttribute?.('role') || null,
		testId: el.getAttribute?.('data-test-id') || null,
		textSnippet: normalizeWhitespace(el.textContent).slice(0, MAX_SNAPSHOT_TEXT_LENGTH),
	}));

	const approveLikeButtons = queryAllDeep(root, BUTTON_CANDIDATE_SELECTOR)
		.map((el) => ({
			tag: el.tagName?.toLowerCase() || '',
			text: getButtonLabel(el).slice(0, MAX_SNAPSHOT_TEXT_LENGTH),
			ariaLabel: el.getAttribute?.('aria-label') || null,
			disabled: el.disabled === true || el.getAttribute?.('aria-disabled')?.toLowerCase() === 'true',
			visible: isElementVisibleAndEnabled(el),
		}))
		.filter((info) => APPROVE_LIKE_LABEL_REGEX.test(info.text) || APPROVE_LIKE_LABEL_REGEX.test(info.ariaLabel || ''));

	return {
		url,
		timestamp: new Date().toISOString(),
		dialogs,
		approveLikeButtons,
	};
}
