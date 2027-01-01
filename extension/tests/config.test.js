import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { CONFIG } from '../config.js';
import { STORAGE_KEY } from '../lib/state.js';

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const EXTENSION_DIR = path.resolve(TEST_DIR, '..');

describe('extension/config.js', () => {
	test('exports all required CONFIG keys with expected types and defaults', () => {
		expect(Object.keys(CONFIG)).toEqual(
			expect.arrayContaining([
				'clickDelayMs',
				'scanIntervalMs',
				'approveLabels',
				'dangerPatterns',
				'promptContainerSelectors',
				'debug',
			]),
		);

		expect(typeof CONFIG.clickDelayMs).toBe('number');
		expect(CONFIG.clickDelayMs).toBeGreaterThanOrEqual(0);

		expect(CONFIG.scanIntervalMs).toBe(0);

		expect(Array.isArray(CONFIG.approveLabels)).toBe(true);
		expect(CONFIG.approveLabels).toEqual(expect.arrayContaining(['Approve', 'Allow']));

		expect(Array.isArray(CONFIG.dangerPatterns)).toBe(true);
		expect(CONFIG.dangerPatterns.length).toBeGreaterThan(0);

		expect(Array.isArray(CONFIG.promptContainerSelectors)).toBe(true);
		expect(CONFIG.promptContainerSelectors[0]).toBe('remy-confirmation-card-v2');
		expect(CONFIG.promptContainerSelectors).not.toContain('.remy-confirmation-card-v2');

		expect(typeof CONFIG.debug).toBe('boolean');
	});

	test('keeps STORAGE_KEY and promptContainerSelectors deduplicated across runtime modules', () => {
		const matcherSource = readFileSync(path.join(EXTENSION_DIR, 'lib', 'matcher.js'), 'utf8');
		const contentRuntimeSource = readFileSync(
			path.join(EXTENSION_DIR, 'lib', 'content-runtime.js'),
			'utf8',
		);

		expect(matcherSource).not.toContain('DEFAULT_DIALOG_SELECTORS');
		expect(contentRuntimeSource).not.toContain(`const STORAGE_KEY = '${STORAGE_KEY}'`);
		expect(contentRuntimeSource).toMatch(/import\s*\{[^}]*\bSTORAGE_KEY\b[^}]*\}\s*from\s*['"]\.\/state\.js['"]/);
	});
});
