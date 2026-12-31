import { describe, expect, test, vi } from 'vitest';
import {
	STORAGE_KEY,
	applyActionAppearance,
	getActionAppearance,
	getEnabledState,
	setEnabledState,
	toggleEnabledState,
} from '../state.js';

/**
 * Create an in-memory mock of chrome.storage.local for testing state helpers.
 *
 * @param {Record<string, unknown>} [initialData={}] - Seed storage entries
 * @returns {{ get: ReturnType<typeof vi.fn>, set: ReturnType<typeof vi.fn>, data: Record<string, unknown> }}
 */
function createMockStorage(initialData = {}) {
	const data = { ...initialData };
	return {
		data,
		get: vi.fn(async (key) => {
			if (typeof key === 'string') {
				return Object.prototype.hasOwnProperty.call(data, key)
					? { [key]: data[key] }
					: {};
			}
			return { ...data };
		}),
		set: vi.fn(async (items) => {
			Object.assign(data, items);
		}),
	};
}

/**
 * Create a mock chrome.action API object for verifying toolbar sync calls.
 */
function createMockActionApi() {
	return {
		setBadgeText: vi.fn(async () => {}),
		setBadgeBackgroundColor: vi.fn(async () => {}),
		setTitle: vi.fn(async () => {}),
		setIcon: vi.fn(async () => {}),
	};
}

describe('STORAGE_KEY', () => {
	test('uses the agreed storage key name', () => {
		expect(STORAGE_KEY).toBe('autoApproveEnabled');
	});
});

describe('getEnabledState()', () => {
	test.each([
		// Description, stored object, expected boolean result
		['explicitly true', { [STORAGE_KEY]: true }, true],
		['explicitly false', { [STORAGE_KEY]: false }, false],
		['unset key (empty object)', {}, false],
		['undefined value', { [STORAGE_KEY]: undefined }, false],
		['null value', { [STORAGE_KEY]: null }, false],
		['string "true" (corrupt non-boolean)', { [STORAGE_KEY]: 'true' }, false],
		['numeric 1 (corrupt non-boolean)', { [STORAGE_KEY]: 1 }, false],
		['numeric 0 (corrupt non-boolean)', { [STORAGE_KEY]: 0 }, false],
		['empty object (corrupt non-boolean)', { [STORAGE_KEY]: {} }, false],
		['array (corrupt non-boolean)', { [STORAGE_KEY]: [true] }, false],
	])('returns %s -> %s (%s)', async (_label, stored, expected) => {
		const storage = createMockStorage(stored);
		await expect(getEnabledState(storage)).resolves.toBe(expected);
		expect(storage.get).toHaveBeenCalledWith(STORAGE_KEY);
	});
});

describe('setEnabledState()', () => {
	test.each([
		// Input value, expected persisted boolean
		[true, true],
		[false, false],
		[1, true],
		[0, false],
		[undefined, false],
		[null, false],
	])('setEnabledState(storage, %s) persists %s', async (input, expected) => {
		const storage = createMockStorage();
		const result = await setEnabledState(storage, input);

		expect(result).toBe(expected);
		expect(storage.set).toHaveBeenCalledWith({ [STORAGE_KEY]: expected });
		expect(storage.data[STORAGE_KEY]).toBe(expected);
	});
});

describe('toggleEnabledState()', () => {
	test.each([
		// Label, initial storage, expected new state
		['unset defaults to false then flips to true', {}, true],
		['false flips to true', { [STORAGE_KEY]: false }, true],
		['true flips to false', { [STORAGE_KEY]: true }, false],
		['corrupt value treated as false then flips to true', { [STORAGE_KEY]: 'bad' }, true],
	])('%s', async (_label, initialData, expected) => {
		const storage = createMockStorage(initialData);
		const nextState = await toggleEnabledState(storage);

		expect(nextState).toBe(expected);
		expect(storage.data[STORAGE_KEY]).toBe(expected);
	});

	test('round-trips repeatedly without losing state', async () => {
		const storage = createMockStorage({ [STORAGE_KEY]: true });
		expect(await getEnabledState(storage)).toBe(true);
		expect(await toggleEnabledState(storage)).toBe(false);
		expect(await toggleEnabledState(storage)).toBe(true);
	});
});

describe('getActionAppearance()', () => {
	test('returns distinct ON and OFF badge text, colors, titles, and icon paths', () => {
		const onAppearance = getActionAppearance(true);
		const offAppearance = getActionAppearance(false);

		expect(onAppearance.badgeText).toBe('ON');
		expect(offAppearance.badgeText).toBe('OFF');
		expect(onAppearance.badgeColor).not.toBe(offAppearance.badgeColor);
		expect(onAppearance.title).not.toBe(offAppearance.title);

		for (const size of [16, 32, 48, 128]) {
			expect(onAppearance.iconPaths[size]).toBe(`icons/icon-on-${size}.png`);
			expect(offAppearance.iconPaths[size]).toBe(`icons/icon-off-${size}.png`);
		}
	});
});

describe('applyActionAppearance()', () => {
	test.each([true, false])('applies full toolbar appearance for enabled=%s', async (enabled) => {
		const actionApi = createMockActionApi();
		const expected = getActionAppearance(enabled);

		await applyActionAppearance(actionApi, enabled);

		expect(actionApi.setBadgeText).toHaveBeenCalledWith({ text: expected.badgeText });
		expect(actionApi.setBadgeBackgroundColor).toHaveBeenCalledWith({ color: expected.badgeColor });
		expect(actionApi.setTitle).toHaveBeenCalledWith({ title: expected.title });
		expect(actionApi.setIcon).toHaveBeenCalledWith({ path: expected.iconPaths });
	});
});
