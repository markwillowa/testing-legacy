import { describe, it, expect, vi } from 'vitest';

// No game file worker in tests: textures and icons are never fetched here.
vi.mock('Core/Client.js', () => ({
	default: { loadFile: () => {}, loadFiles: () => {}, getFile: () => {}, getFiles: () => {} }
}));

await import('../../src/UI/Components/ChatBox/ChatBox.js');
const { default: Session } = await import('../../src/Engine/SessionStorage.js');
const { default: WinStatsV2 } = await import('../../src/UI/Components/WinStats/WinStatsV2/WinStatsV2.js');

describe('game windows', () => {
	it('are marked as not translatable (translation extensions doubled every label)', () => {
		Session.isRenewal = false;
		WinStatsV2.prepare();
		const container = WinStatsV2.getRoot().querySelector('.ui-component-root');
		expect(container.getAttribute('translate')).toBe('no');
		expect(container.classList.contains('notranslate')).toBe(true);
	});

	it('hide the trait stats panel (Pow, Sta, ...) on a pre-renewal server', () => {
		const root = WinStatsV2.getRoot();
		expect(root.querySelector('.traits_component').style.display).toBe('none');
		expect(root.querySelector('.footer').style.display).toBe('none');
	});
});
