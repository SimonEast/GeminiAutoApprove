/**
 * Human-editable configuration for Gemini Auto Approve.
 *
 * Edit values below and reload the extension (Alt+Shift+R or chrome://extensions)
 * to apply changes. No build step is required.
 */
export const CONFIG = {
	// =========================================================================
	// Timing & Scanning
	// =========================================================================

	/**
	 * Delay (in milliseconds) between detecting a safe approval prompt and
	 * clicking its Approve button, giving you a brief window to react.
	 */
	clickDelayMs: 500,

	/**
	 * Fallback polling interval (in milliseconds).
	 * Keep at 0 for pure MutationObserver mode (zero polling overhead).
	 * Set to a positive number (e.g., 1000) only if Gemini updates bypass observers.
	 */
	scanIntervalMs: 0,

	// =========================================================================
	// Prompt Matching
	// =========================================================================

	/**
	 * Button labels eligible for auto-approval (case-insensitive trimmed match).
	 */
	approveLabels: ['Approve', 'Allow'],

	/**
	 * Substrings or regular expressions that mark a prompt as dangerous.
	 * Any matching prompt will be skipped (never auto-approved).
	 */
	dangerPatterns: [
		// Destructive recursive file removal (e.g. `rm -rf /tmp`, `rm -fr .`, `rm -irf foo`):
		// - `\brm`         : word boundary followed by `rm` so words like `confirm` don't match
		// - `\s+`          : one or more whitespace characters separating command and flags
		// - `-`            : leading hyphen starting a combined short-flag group
		// - `[a-z]{0,16}`  : up to 16 optional flag letters (bounded to prevent quadratic backtracking)
		// - `r[a-z]{0,16}f`: recursive flag `r` followed by force flag `f` (in first branch)
		// - `|`            : alternation to also catch reversed flag ordering
		// - `f[a-z]{0,16}r`: force flag `f` followed by recursive flag `r` (in second branch)
		// - `i` flag       : case-insensitive match
		/\brm\s+-[a-z]{0,16}r[a-z]{0,16}f|\brm\s+-[a-z]{0,16}f[a-z]{0,16}r/i,
		// Forced git pushes that can overwrite remote history
		'force push',
		'--force',
		// Hard git resets that discard uncommitted work
		'git reset --hard',
		// Destructive SQL table removal
		'drop table',
		// Elevated file deletion
		'sudo rm',
		// Disk/filesystem formatting commands (trailing space reduces false positives)
		'format ',
		// Broad destructive keywords
		'wipe',
		'delete',
	],

	/**
	 * CSS selectors used to locate confirmation prompt containers in Gemini.
	 * Checked in order; refine these if Gemini changes its DOM structure.
	 */
	promptContainerSelectors: [
		// Match the outer Gemini custom element directly (omit `.remy-confirmation-card-v2`
		// so ancestor walking does not stop early on the inner `<gem-banner>` wrapper).
		'remy-confirmation-card-v2',
		'[role="dialog"]',
		'[role="alertdialog"]',
		'mat-dialog-container',
		'.confirmation-dialog',
		'[data-test-id*="confirm" i]',
		'[data-test-id*="approval" i]',
	],

	// =========================================================================
	// Diagnostics
	// =========================================================================

	/**
	 * Enable verbose console logging for troubleshooting selectors and clicks.
	 */
	debug: false,
};
