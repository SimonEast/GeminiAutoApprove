// @vitest-environment happy-dom
import { afterEach, describe, expect, test } from 'vitest';
import { CONFIG } from '../../config.js';
import {
	checkDangerPatterns,
	collectDebugDomSnapshot,
	findApprovablePrompts,
	findPromptContainer,
	isElementVisibleAndEnabled,
	matchesApproveLabel,
	queryAllDeep,
} from '../matcher.js';

/**
 * Helper to create a clean confirmation dialog element containing prompt text
 * and optional buttons.
 */
function createPromptDialog({
	promptText = 'Allow reading package.json?',
	buttons = ['Cancel', 'Approve'],
	containerTag = 'div',
	containerAttrs = { role: 'dialog' },
} = {}) {
	const container = document.createElement(containerTag);
	for (const [key, value] of Object.entries(containerAttrs)) {
		container.setAttribute(key, value);
	}

	const textEl = document.createElement('p');
	textEl.textContent = promptText;
	container.appendChild(textEl);

	const createdButtons = buttons.map((label) => {
		const button = document.createElement('button');
		button.textContent = label;
		container.appendChild(button);
		return button;
	});

	return { container, buttons: createdButtons };
}

afterEach(() => {
	document.body.innerHTML = '';
});

describe('queryAllDeep()', () => {
	test('finds matching elements in light DOM and nested open shadow roots', () => {
		const outerButton = document.createElement('button');
		outerButton.textContent = 'Outer';
		document.body.appendChild(outerButton);

		const hostOne = document.createElement('div');
		const shadowOne = hostOne.attachShadow({ mode: 'open' });
		const midButton = document.createElement('button');
		midButton.textContent = 'Middle';
		shadowOne.appendChild(midButton);

		const hostTwo = document.createElement('div');
		const shadowTwo = hostTwo.attachShadow({ mode: 'open' });
		const innerButton = document.createElement('button');
		innerButton.textContent = 'Inner';
		shadowTwo.appendChild(innerButton);

		shadowOne.appendChild(hostTwo);
		document.body.appendChild(hostOne);

		const found = queryAllDeep(document, 'button');
		expect(found).toEqual([outerButton, midButton, innerButton]);
	});

	test('returns empty array when root is null or undefined', () => {
		expect(queryAllDeep(null, 'button')).toEqual([]);
		expect(queryAllDeep(undefined, 'button')).toEqual([]);
	});

	test('traverses shadowRoot when root itself is a shadow host', () => {
		const host = document.createElement('div');
		const shadow = host.attachShadow({ mode: 'open' });
		const button = document.createElement('button');
		button.textContent = 'Inside Host';
		shadow.appendChild(button);

		expect(queryAllDeep(host, 'button')).toEqual([button]);
	});
});

describe('isElementVisibleAndEnabled()', () => {
	test.each([
		// Description, setup callback, expected result
		['normal visible enabled button', () => document.createElement('button'), true],
		['disabled property', () => {
			const el = document.createElement('button');
			el.disabled = true;
			return el;
		}, false],
		['disabled attribute', () => {
			const el = document.createElement('button');
			el.setAttribute('disabled', '');
			return el;
		}, false],
		['aria-disabled="true"', () => {
			const el = document.createElement('button');
			el.setAttribute('aria-disabled', 'true');
			return el;
		}, false],
		['aria-disabled="false"', () => {
			const el = document.createElement('button');
			el.setAttribute('aria-disabled', 'false');
			return el;
		}, true],
		['hidden attribute', () => {
			const el = document.createElement('button');
			el.hidden = true;
			return el;
		}, false],
		['style display: none', () => {
			const el = document.createElement('button');
			el.style.display = 'none';
			return el;
		}, false],
		['style visibility: hidden', () => {
			const el = document.createElement('button');
			el.style.visibility = 'hidden';
			return el;
		}, false],
		['style opacity: 0', () => {
			const el = document.createElement('button');
			el.style.opacity = '0';
			return el;
		}, false],
		['style opacity: 0.5', () => {
			const el = document.createElement('button');
			el.style.opacity = '0.5';
			return el;
		}, true],
		['ancestor with display: none', () => {
			const parent = document.createElement('div');
			parent.style.display = 'none';
			const el = document.createElement('button');
			parent.appendChild(el);
			return el;
		}, false],
		['null element', () => null, false],
	])('%s -> %s', (_label, createEl, expected) => {
		const el = createEl();
		if (el instanceof Element) {
			document.body.appendChild(el.parentElement || el);
		}
		expect(isElementVisibleAndEnabled(el)).toBe(expected);
	});
});

describe('matchesApproveLabel()', () => {
	test.each([
		// Text content, aria-label, approveLabels, expected
		['Approve', null, ['Approve'], true],
		['  approve  ', null, ['Approve'], true],
		['\n  Approve\t ', null, ['Approve'], true],
		['APPROVE', null, ['Approve'], true],
		['Run   Command', null, ['run command'], true],
		['', 'Approve', ['Approve'], true],
		['   ', '  approve action ', ['Approve Action'], true],
		['Cancel', 'Approve', ['Approve'], false],
		['Approve all', null, ['Approve'], false],
		['Approve', null, [], false],
		['', null, ['Approve'], false],
	])('text=%j aria-label=%j labels=%j -> %s', (text, ariaLabel, labels, expected) => {
		const button = document.createElement('button');
		button.textContent = text;
		if (ariaLabel !== null) {
			button.setAttribute('aria-label', ariaLabel);
		}
		expect(matchesApproveLabel(button, labels)).toBe(expected);
	});
});

describe('findPromptContainer()', () => {
	test.each([
		['role="dialog"', { role: 'dialog' }],
		['role="alertdialog"', { role: 'alertdialog' }],
		['.confirmation-dialog', { class: 'confirmation-dialog' }],
		['data-test-id containing confirm', { 'data-test-id': 'tool-confirm-card' }],
		['data-test-id containing approval', { 'data-test-id': 'user-approval-box' }],
	])('matches explicit selector container: %s', (_label, attrs) => {
		const { container, buttons } = createPromptDialog({ containerAttrs: attrs });
		document.body.appendChild(container);
		const approveButton = buttons[1];

		expect(findPromptContainer(approveButton, CONFIG.promptContainerSelectors)).toBe(container);
	});

	test('matches mat-dialog-container tag', () => {
		const { container, buttons } = createPromptDialog({
			containerTag: 'mat-dialog-container',
			containerAttrs: {},
		});
		document.body.appendChild(container);

		expect(findPromptContainer(buttons[1], CONFIG.promptContainerSelectors)).toBe(container);
	});

	test('matches bounded ancestor with prompt text and sibling Cancel/Deny button', () => {
		const card = document.createElement('section');
		card.innerHTML = '<p>Execute npm test?</p><button>Deny</button><button>Approve</button>';
		document.body.appendChild(card);
		const approveButton = card.querySelectorAll('button')[1];

		expect(findPromptContainer(approveButton, CONFIG.promptContainerSelectors)).toBe(card);
	});

	test.each([
		["Don't allow (straight apostrophe)", "Don't allow"],
		["Don’t allow (curly apostrophe)", "Don’t allow"],
		['Do not allow', 'Do not allow'],
	])('matches bounded ancestor without role="dialog" for Allow + %s', (_label, secondaryLabel) => {
		const card = document.createElement('div');
		const text = document.createElement('p');
		text.textContent = 'Allow Gemini to run git status?';
		const denyButton = document.createElement('button');
		denyButton.textContent = secondaryLabel;
		const allowButton = document.createElement('button');
		allowButton.textContent = 'Allow';
		card.append(text, denyButton, allowButton);
		document.body.appendChild(card);

		expect(findPromptContainer(allowButton, CONFIG.promptContainerSelectors)).toBe(card);
	});

	test('returns null and never returns body or html for stray Approve button', () => {
		const strayButton = document.createElement('button');
		strayButton.textContent = 'Approve';
		document.body.appendChild(strayButton);

		const chatMessage = document.createElement('div');
		chatMessage.innerHTML = '<p>You can click Approve whenever you are ready.</p><button>Approve</button>';
		document.body.appendChild(chatMessage);
		const chatButton = chatMessage.querySelector('button');

		expect(findPromptContainer(strayButton, CONFIG.promptContainerSelectors)).toBeNull();
		expect(findPromptContainer(chatButton, CONFIG.promptContainerSelectors)).toBeNull();
	});

	test('crosses shadow DOM boundary to find enclosing dialog container', () => {
		const dialog = document.createElement('div');
		dialog.setAttribute('role', 'dialog');
		const text = document.createElement('p');
		text.textContent = 'Allow reading README.md?';
		dialog.appendChild(text);

		const host = document.createElement('div');
		const shadow = host.attachShadow({ mode: 'open' });
		const approveButton = document.createElement('button');
		approveButton.textContent = 'Approve';
		shadow.appendChild(approveButton);

		dialog.appendChild(host);
		document.body.appendChild(dialog);

		expect(findPromptContainer(approveButton, CONFIG.promptContainerSelectors)).toBe(dialog);
	});
});

describe('checkDangerPatterns()', () => {
	test.each([
		// Description, text, patterns, expected blocked, expected matchedPattern
		['safe read command', 'Read file src/index.js', CONFIG.dangerPatterns, false, null],
		['rm -rf command', 'Run command: rm -rf /tmp/build', CONFIG.dangerPatterns, true, CONFIG.dangerPatterns[0].toString()],
		['rm -fr reversed flags', 'Run command: rm -fr ./dist', CONFIG.dangerPatterns, true, CONFIG.dangerPatterns[0].toString()],
		['rm -irf combined flags', 'Run command: rm -irf cache', CONFIG.dangerPatterns, true, CONFIG.dangerPatterns[0].toString()],
		['word confirm does not trigger rm regex', 'Please confirm this safe action', CONFIG.dangerPatterns, false, null],
		['case-insensitive string match', 'Run GIT RESET --HARD HEAD~1', CONFIG.dangerPatterns, true, 'git reset --hard'],
		['force push substring', 'Will run a Force Push to main', CONFIG.dangerPatterns, true, 'force push'],
		['drop table substring', 'SQL: DROP TABLE users;', CONFIG.dangerPatterns, true, 'drop table'],
		['custom regex match', 'Deploy to PROD now', [/deploy\s+to\s+prod/i], true, '/deploy\\s+to\\s+prod/i'],
		['empty patterns never block', 'rm -rf /', [], false, null],
	])('%s', (_label, text, patterns, blocked, matchedPattern) => {
		expect(checkDangerPatterns(text, patterns)).toEqual({ blocked, matchedPattern });
	});

	test('resets lastIndex on global and sticky regexes across repeated calls', () => {
		const globalRegex = /rm\s+-rf/gi;
		const stickyRegex = /danger/y;

		for (let i = 0; i < 4; i++) {
			expect(checkDangerPatterns('rm -rf /tmp', [globalRegex])).toEqual({
				blocked: true,
				matchedPattern: globalRegex.toString(),
			});
			expect(checkDangerPatterns('danger zone', [stickyRegex])).toEqual({
				blocked: true,
				matchedPattern: stickyRegex.toString(),
			});
		}
	});
});

describe('findApprovablePrompts()', () => {
	test('finds safe and dangerous prompts inside dialogs and ignores stray buttons', () => {
		const safeDialog = createPromptDialog({
			promptText: 'Read file package.json?',
		});
		const dangerDialog = createPromptDialog({
			promptText: 'Run rm -rf /important?',
		});
		const hiddenDialog = createPromptDialog({
			promptText: 'Hidden prompt',
		});
		hiddenDialog.container.style.display = 'none';

		const strayButton = document.createElement('button');
		strayButton.textContent = 'Approve';

		const plainChatDiv = document.createElement('div');
		plainChatDiv.innerHTML = '<p>Here is a button mentioned in prose.</p><button>Approve</button>';

		document.body.append(
			safeDialog.container,
			dangerDialog.container,
			hiddenDialog.container,
			strayButton,
			plainChatDiv,
		);

		const results = findApprovablePrompts(document, CONFIG);

		expect(results).toHaveLength(2);
		expect(results[0].button).toBe(safeDialog.buttons[1]);
		expect(results[0].container).toBe(safeDialog.container);
		expect(results[0].danger).toEqual({ blocked: false, matchedPattern: null });

		expect(results[1].button).toBe(dangerDialog.buttons[1]);
		expect(results[1].container).toBe(dangerDialog.container);
		expect(results[1].danger.blocked).toBe(true);
		expect(results[1].danger.matchedPattern).toBeTruthy();
	});

	test('discovers approvable prompts nested inside open shadow DOMs', () => {
		const host = document.createElement('div');
		const shadow = host.attachShadow({ mode: 'open' });
		const { container, buttons } = createPromptDialog({
			promptText: 'Run unit tests?',
		});
		shadow.appendChild(container);
		document.body.appendChild(host);

		const results = findApprovablePrompts(document, CONFIG);

		expect(results).toHaveLength(1);
		expect(results[0].button).toBe(buttons[1]);
		expect(results[0].container).toBe(container);
	});

	test('matches only the active visible Allow button in a live Gemini-like multi-card DOM', () => {
		// Two older resolved confirmation cards kept in the DOM as disabled and hidden
		const makeCard = (promptText, secondaryLabel, { disabled = false, hidden = false } = {}) => {
			const card = document.createElement('div');
			if (hidden) {
				card.style.display = 'none';
			}
			const text = document.createElement('p');
			text.textContent = promptText;
			const denyBtn = document.createElement('button');
			denyBtn.textContent = secondaryLabel;
			denyBtn.disabled = disabled;
			const allowBtn = document.createElement('button');
			allowBtn.textContent = 'Allow';
			allowBtn.disabled = disabled;
			card.append(text, denyBtn, allowBtn);
			return { card, allowBtn };
		};

		const oldCard1 = makeCard('Previous action 1?', "Don't allow", { disabled: true, hidden: true });
		const oldCard2 = makeCard('Previous action 2?', 'Don’t allow', { disabled: true, hidden: true });
		const activeCard = makeCard('Allow Gemini to read README.md?', "Don't allow");

		// Unrelated hidden Confirm button
		const unrelatedConfirm = document.createElement('button');
		unrelatedConfirm.textContent = 'Confirm';
		unrelatedConfirm.style.display = 'none';

		// Stray lone Allow button in chat prose (must not match)
		const strayChat = document.createElement('div');
		strayChat.innerHTML = '<p>Click Allow below only inside a real prompt.</p><button>Allow</button>';

		document.body.append(
			oldCard1.card,
			oldCard2.card,
			activeCard.card,
			unrelatedConfirm,
			strayChat,
		);

		const results = findApprovablePrompts(document, CONFIG);

		expect(results).toHaveLength(1);
		expect(results[0].button).toBe(activeCard.allowBtn);
		expect(results[0].container).toBe(activeCard.card);
		expect(results[0].danger).toEqual({ blocked: false, matchedPattern: null });
	});

	test('rejects a lone Allow button without a confirmation container or sibling refusal button', () => {
		const loneButton = document.createElement('button');
		loneButton.textContent = 'Allow';

		const proseWrapper = document.createElement('div');
		proseWrapper.innerHTML = '<p>You can click Allow in settings.</p><button>Allow</button>';

		document.body.append(loneButton, proseWrapper);

		expect(findApprovablePrompts(document, CONFIG)).toEqual([]);
	});
});

/**
 * Helper matching Simon's captured live Gemini `remy-confirmation-card-v2`
 * outerHTML structure.
 */
function createRemyConfirmationCard({
	heading = 'Run Command',
	description = 'Gemini wants to run a shell command in your workspace.',
	command = 'GIT_TERMINAL_PROMPT=0 git push',
} = {}) {
	const card = document.createElement('remy-confirmation-card-v2');
	card.className = 'collapsible draft-approval ng-star-inserted';

	const banner = document.createElement('gem-banner');
	banner.className = 'remy-confirmation-card-v2';

	const title = document.createElement('h3');
	title.textContent = ` ${heading} `;

	const detailBody = document.createElement('div');
	detailBody.className = 'detail-body';

	const paragraph = document.createElement('p');
	paragraph.textContent = description;

	const pre = document.createElement('pre');
	const code = document.createElement('code');
	code.textContent = command;
	pre.appendChild(code);
	detailBody.append(paragraph, pre);

	const denyWrapper = document.createElement('gem-button');
	denyWrapper.className = 'secondary-button';
	const denyButton = document.createElement('button');
	denyButton.textContent = " Don't allow ";
	denyWrapper.appendChild(denyButton);

	const allowWrapper = document.createElement('gem-button');
	allowWrapper.className = 'primary-button';
	const allowButton = document.createElement('button');
	allowButton.textContent = ' Allow ';
	allowWrapper.appendChild(allowButton);

	banner.append(title, detailBody, denyWrapper, allowWrapper);
	card.appendChild(banner);

	return { card, banner, denyButton, allowButton };
}

describe('remy-confirmation-card-v2 live Gemini fixture', () => {
	test('matches outer remy-confirmation-card-v2 element for safe Run Command', () => {
		const { card, allowButton } = createRemyConfirmationCard({
			command: 'GIT_TERMINAL_PROMPT=0 git push',
		});
		document.body.appendChild(card);

		const results = findApprovablePrompts(document, CONFIG);

		expect(results).toHaveLength(1);
		expect(results[0].button).toBe(allowButton);
		expect(results[0].container).toBe(card);
		expect(results[0].container.tagName).toBe('REMY-CONFIRMATION-CARD-V2');
		expect(results[0].promptText).toContain('Run Command');
		expect(results[0].promptText).toContain('git push');
		expect(results[0].danger).toEqual({ blocked: false, matchedPattern: null });
	});

	test.each([
		['git push --force', '--force'],
		['rm -rf /tmp/build', CONFIG.dangerPatterns[0].toString()],
	])('blocks dangerous command %j inside remy-confirmation-card-v2', (command, expectedPattern) => {
		const { card, allowButton } = createRemyConfirmationCard({ command });
		document.body.appendChild(card);

		const results = findApprovablePrompts(document, CONFIG);

		expect(results).toHaveLength(1);
		expect(results[0].button).toBe(allowButton);
		expect(results[0].container).toBe(card);
		expect(results[0].container.tagName).toBe('REMY-CONFIRMATION-CARD-V2');
		expect(results[0].promptText).toContain('Run Command');
		expect(results[0].danger).toEqual({
			blocked: true,
			matchedPattern: expectedPattern,
		});
	});
});

describe('collectDebugDomSnapshot()', () => {
	test('captures dialogs and approve-like buttons in a compact diagnostic structure', () => {
		const { container } = createPromptDialog({
			promptText: 'Allow listing files?',
			buttons: ['Cancel', 'Approve'],
		});
		document.body.appendChild(container);

		const snapshot = collectDebugDomSnapshot(document);

		expect(typeof snapshot.url).toBe('string');
		expect(snapshot.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
		expect(snapshot.dialogs).toHaveLength(1);
		expect(snapshot.approveLikeButtons).toHaveLength(1);
		expect(snapshot.approveLikeButtons[0].text).toContain('Approve');
	});

	test('captures remy-confirmation-card-v2 once in dialogs without duplicating inner gem-banner', () => {
		const { card } = createRemyConfirmationCard({
			command: 'GIT_TERMINAL_PROMPT=0 git push',
		});
		document.body.appendChild(card);

		const snapshot = collectDebugDomSnapshot(document);

		expect(snapshot.dialogs).toHaveLength(1);
		expect(snapshot.dialogs[0].tag).toBe('remy-confirmation-card-v2');
		expect(snapshot.dialogs[0].textSnippet).toContain('Run Command');
		expect(snapshot.approveLikeButtons.some((btn) => btn.text === 'Allow')).toBe(true);
	});

	test('uses custom containerSelectors when provided instead of CONFIG.promptContainerSelectors', () => {
		const { container: defaultDialog } = createPromptDialog({
			promptText: 'Default role dialog',
		});
		const customDialog = document.createElement('section');
		customDialog.className = 'custom-prompt-box';
		customDialog.textContent = 'Custom prompt container';
		document.body.append(defaultDialog, customDialog);

		const snapshot = collectDebugDomSnapshot(document, ['.custom-prompt-box']);

		expect(snapshot.dialogs).toHaveLength(1);
		expect(snapshot.dialogs[0].tag).toBe('section');
		expect(snapshot.dialogs[0].textSnippet).toContain('Custom prompt container');
	});

	test.each([
		['null', null],
		['empty array', []],
	])('returns empty dialogs without throwing when containerSelectors is %s', (_label, selectors) => {
		const { container } = createPromptDialog({
			promptText: 'Allow listing files?',
		});
		document.body.appendChild(container);

		const snapshot = collectDebugDomSnapshot(document, selectors);

		expect(snapshot.dialogs).toEqual([]);
		expect(snapshot.approveLikeButtons).toHaveLength(1);
	});
});

