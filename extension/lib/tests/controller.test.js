// @vitest-environment happy-dom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { CONFIG } from '../../config.js';
import { createAutoApproveController } from '../controller.js';

/**
 * Helper to create and attach a confirmation dialog with prompt text and
 * Cancel + Approve buttons.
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

afterEach(() => {
	document.body.innerHTML = '';
	vi.useRealTimers();
});

describe('createAutoApproveController()', () => {
	test('starts disabled and does not click or notify when scanning while disabled', () => {
		const { approveButton } = mountPromptDialog();
		const clickSpy = vi.spyOn(approveButton, 'click');
		const onBeforeClick = vi.fn();

		const controller = createAutoApproveController({
			config: { ...CONFIG, clickDelayMs: 0 },
			onBeforeClick,
		});

		expect(controller.isEnabled()).toBe(false);
		controller.scan(document);

		expect(onBeforeClick).not.toHaveBeenCalled();
		expect(clickSpy).not.toHaveBeenCalled();
	});

	test('clicks immediately when clickDelayMs <= 0 and deduplicates repeated scans', () => {
		const { approveButton } = mountPromptDialog();
		const onBeforeClick = vi.fn();
		const onClick = vi.fn((match) => match.button.click());
		const clickSpy = vi.spyOn(approveButton, 'click');

		const controller = createAutoApproveController({
			config: { ...CONFIG, clickDelayMs: 0 },
			onBeforeClick,
			onClick,
		});
		controller.setEnabled(true);

		controller.scan(document);
		controller.scan(document);
		controller.scan(document);

		expect(onBeforeClick).toHaveBeenCalledTimes(1);
		expect(onClick).toHaveBeenCalledTimes(1);
		expect(clickSpy).toHaveBeenCalledTimes(1);
	});

	test('uses default button.click() when no custom onClick is provided', () => {
		const { approveButton } = mountPromptDialog();
		const clickSpy = vi.spyOn(approveButton, 'click');

		const controller = createAutoApproveController({
			config: { ...CONFIG, clickDelayMs: 0 },
		});
		controller.setEnabled(true);
		controller.scan(document);

		expect(clickSpy).toHaveBeenCalledTimes(1);
	});

	test('delays click by config.clickDelayMs and prevents duplicate timers on rapid scans', () => {
		vi.useFakeTimers();
		const { approveButton } = mountPromptDialog();
		const clickSpy = vi.spyOn(approveButton, 'click');
		const onBeforeClick = vi.fn();

		const controller = createAutoApproveController({
			config: { ...CONFIG, clickDelayMs: 500 },
			onBeforeClick,
		});
		controller.setEnabled(true);

		controller.scan(document);
		vi.advanceTimersByTime(200);
		controller.scan(document);
		controller.scan(document);

		expect(onBeforeClick).toHaveBeenCalledTimes(1);
		expect(clickSpy).not.toHaveBeenCalled();

		vi.advanceTimersByTime(300);
		expect(clickSpy).toHaveBeenCalledTimes(1);
	});

	test('toggling OFF mid-delay cancels pending timer and prevents click', () => {
		vi.useFakeTimers();
		const { approveButton } = mountPromptDialog();
		const clickSpy = vi.spyOn(approveButton, 'click');

		const controller = createAutoApproveController({
			config: { ...CONFIG, clickDelayMs: 500 },
		});
		controller.setEnabled(true);
		controller.scan(document);

		vi.advanceTimersByTime(250);
		controller.setEnabled(false);
		expect(controller.isEnabled()).toBe(false);

		vi.advanceTimersByTime(1000);
		expect(clickSpy).not.toHaveBeenCalled();
	});

	test.each([
		['removed from DOM mid-delay', (btn) => btn.remove()],
		['disabled mid-delay', (btn) => { btn.disabled = true; }],
		['hidden mid-delay', (btn) => { btn.style.display = 'none'; }],
	])('aborts click if button is %s', (_label, mutateButton) => {
		vi.useFakeTimers();
		const { approveButton } = mountPromptDialog();
		const clickSpy = vi.spyOn(approveButton, 'click');

		const controller = createAutoApproveController({
			config: { ...CONFIG, clickDelayMs: 500 },
		});
		controller.setEnabled(true);
		controller.scan(document);

		vi.advanceTimersByTime(200);
		mutateButton(approveButton);
		vi.advanceTimersByTime(500);

		expect(clickSpy).not.toHaveBeenCalled();
	});

	test('blocks dangerous prompts without clicking and fires onBlocked only once per button', () => {
		const { approveButton } = mountPromptDialog('Run command: rm -rf /tmp/test');
		const clickSpy = vi.spyOn(approveButton, 'click');
		const onBlocked = vi.fn();
		const onBeforeClick = vi.fn();

		const controller = createAutoApproveController({
			config: { ...CONFIG, clickDelayMs: 0 },
			onBeforeClick,
			onBlocked,
		});
		controller.setEnabled(true);

		controller.scan(document);
		controller.scan(document);
		controller.scan(document);

		expect(clickSpy).not.toHaveBeenCalled();
		expect(onBeforeClick).not.toHaveBeenCalled();
		expect(onBlocked).toHaveBeenCalledTimes(1);
		expect(onBlocked.mock.calls[0][0].danger.blocked).toBe(true);
	});

	test('cleanup() disables controller and cancels all pending timers', () => {
		vi.useFakeTimers();
		const first = mountPromptDialog('Safe prompt 1');
		const second = mountPromptDialog('Safe prompt 2');
		const firstClick = vi.spyOn(first.approveButton, 'click');
		const secondClick = vi.spyOn(second.approveButton, 'click');

		const controller = createAutoApproveController({
			config: { ...CONFIG, clickDelayMs: 500 },
		});
		controller.setEnabled(true);
		controller.scan(document);

		controller.cleanup();
		expect(controller.isEnabled()).toBe(false);

		vi.advanceTimersByTime(1000);
		expect(firstClick).not.toHaveBeenCalled();
		expect(secondClick).not.toHaveBeenCalled();
	});

	test('supports injected setTimeoutFn and clearTimeoutFn', () => {
		const scheduled = [];
		const cleared = [];
		const setTimeoutFn = vi.fn((fn, ms) => {
			const id = scheduled.length + 1;
			scheduled.push({ id, fn, ms });
			return id;
		});
		const clearTimeoutFn = vi.fn((id) => {
			cleared.push(id);
		});

		const { approveButton } = mountPromptDialog();
		const clickSpy = vi.spyOn(approveButton, 'click');

		const controller = createAutoApproveController({
			config: { ...CONFIG, clickDelayMs: 750 },
			setTimeoutFn,
			clearTimeoutFn,
		});
		controller.setEnabled(true);
		controller.scan(document);

		expect(setTimeoutFn).toHaveBeenCalledTimes(1);
		expect(scheduled[0].ms).toBe(750);

		controller.setEnabled(false);
		expect(clearTimeoutFn).toHaveBeenCalledWith(1);
		expect(cleared).toEqual([1]);

		// Even if callback fires manually after cancellation, enabled check blocks click
		scheduled[0].fn();
		expect(clickSpy).not.toHaveBeenCalled();
	});
});
