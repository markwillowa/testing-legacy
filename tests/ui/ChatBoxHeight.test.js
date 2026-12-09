import { describe, it, expect, vi } from 'vitest';

// No game file worker in tests: textures and icons are never fetched here.
vi.mock('Core/Client.js', () => ({
	default: { loadFile: () => {}, loadFiles: () => {}, getFile: () => {}, getFiles: () => {} }
}));

const { default: ChatBox } = await import('../../src/UI/Components/ChatBox/ChatBox.js');

// jsdom has no layout: the input line's bottom is the window top plus the log height plus a
// header, and a hidden window measures 0 like in a browser.
function fakeLayout() {
	const root = ChatBox.getRoot();
	const host = ChatBox._host;
	const input = root.querySelector('.input');
	input.getBoundingClientRect = () => {
		if (host.style.display === 'none' || input.style.display === 'none') {
			return { top: 0, bottom: 0, width: 0, height: 0 };
		}
		const top = parseInt(host.style.top, 10) || 0;
		const log = parseInt(root.querySelector('.contentwrapper').style.height, 10) || 0;
		const bottom = top + 20 + log + 25;
		return { top: bottom - 25, bottom, width: 600, height: 25 };
	};
	return () => input.getBoundingClientRect().bottom;
}

describe('ChatBox F10 height cycle', () => {
	it('comes back where it was after being hidden, with its bottom edge in place', () => {
		ChatBox.prepare();
		ChatBox._host.style.top = '500px';
		const bottom = fakeLayout();

		// Bring it to a visible size, then note where its bottom edge sits
		while (ChatBox._host.style.display === 'none') {
			ChatBox.updateHeight(false);
		}
		const anchored = bottom();

		let hiddenSeen = false;
		for (let press = 0; press < 14; press++) {
			ChatBox.updateHeight(false);
			if (ChatBox._host.style.display === 'none') {
				hiddenSeen = true;
				continue;
			}
			expect(parseInt(ChatBox._host.style.top, 10)).toBeGreaterThanOrEqual(0);
			expect(bottom()).toBe(anchored);
		}
		expect(hiddenSeen).toBe(true);
	});
});
