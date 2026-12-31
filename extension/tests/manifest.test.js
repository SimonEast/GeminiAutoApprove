import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const EXTENSION_DIR = path.resolve(TEST_DIR, '..');
const MANIFEST_PATH = path.join(EXTENSION_DIR, 'manifest.json');
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const REQUIRED_ICON_SIZES = [16, 32, 48, 128];

/**
 * Load and parse extension/manifest.json from disk.
 */
function loadManifest() {
	return JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
}

describe('extension/manifest.json', () => {
	test('uses Manifest V3 with ES module service worker', () => {
		const manifest = loadManifest();

		expect(manifest.manifest_version).toBe(3);
		expect(manifest.background).toEqual({
			service_worker: 'background.js',
			type: 'module',
		});
		expect(existsSync(path.join(EXTENSION_DIR, manifest.background.service_worker))).toBe(true);
	});

	test('declares required permissions and strict host scoping', () => {
		const manifest = loadManifest();

		expect(manifest.permissions).toEqual(
			expect.arrayContaining(['storage', 'contextMenus', 'scripting', 'notifications']),
		);
		expect(manifest.host_permissions).toEqual(['https://gemini.google.com/app*']);
		expect(manifest.content_scripts).toBeInstanceOf(Array);
		expect(manifest.content_scripts.length).toBeGreaterThanOrEqual(1);

		for (const script of manifest.content_scripts) {
			expect(script.matches).toEqual(['https://gemini.google.com/app*']);
			for (const jsFile of script.js ?? []) {
				expect(existsSync(path.join(EXTENSION_DIR, jsFile))).toBe(true);
			}
		}
	});

	test('scopes web_accessible_resources strictly to Gemini origin', () => {
		const manifest = loadManifest();

		expect(manifest.web_accessible_resources).toBeInstanceOf(Array);
		expect(manifest.web_accessible_resources.length).toBeGreaterThanOrEqual(1);

		for (const entry of manifest.web_accessible_resources) {
			// Chrome MV3 requires origin-only patterns in web_accessible_resources.matches
			expect(entry.matches).toEqual(['https://gemini.google.com/*']);
		}
	});

	test('declares reload-extension command with Alt+Shift+R', () => {
		const manifest = loadManifest();

		expect(manifest.commands?.['reload-extension']?.suggested_key?.default).toBe('Alt+Shift+R');
	});

	test('references valid PNG icons for all required sizes (on and off)', () => {
		const manifest = loadManifest();

		for (const size of REQUIRED_ICON_SIZES) {
			// Manifest default icons point to off state
			const manifestIconPath = manifest.icons?.[String(size)];
			expect(manifestIconPath).toBe(`icons/icon-off-${size}.png`);
			expect(manifest.action?.default_icon?.[String(size)]).toBe(`icons/icon-off-${size}.png`);

			// Both on and off static PNG files must exist and have valid PNG headers + matching dimensions
			for (const variant of ['on', 'off']) {
				const iconPath = path.join(EXTENSION_DIR, 'icons', `icon-${variant}-${size}.png`);
				expect(existsSync(iconPath)).toBe(true);

				const bytes = readFileSync(iconPath);
				expect(bytes.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
				expect(bytes.subarray(12, 16).toString('ascii')).toBe('IHDR');
				expect(bytes.readUInt32BE(16)).toBe(size);
				expect(bytes.readUInt32BE(20)).toBe(size);
			}
		}
	});
});
