import { describe, it, expect, vi, beforeAll } from 'vitest';

// No game file worker in tests: the skin pictures are never loaded
vi.mock('Core/Client.js', () => ({
	default: { loadFile: () => {}, loadFiles: () => {}, getFile: () => {}, getFiles: () => {} }
}));

const { default: ScrollBar } = await import('../../src/UI/Scrollbar.js');

/**
 * A scrolling list whose layout jsdom cannot compute: clientHeight is fixed, scrollHeight is the
 * content (rows * 20px), plus the bar itself when it is shown and reaches past the content
 * (it sits inside the list at top = scrollTop).
 */
function fakeList(rows) {
	const list = document.createElement('div');
	document.body.appendChild(list);
	list.rows = rows;
	let top = 0;
	Object.defineProperty(list, 'clientHeight', { get: () => 100 });
	Object.defineProperty(list, 'scrollHeight', {
		get() {
			const content = list.rows * 20;
			const bar = list.querySelector(':scope > .ro-custom-scrollbar');
			const shown = bar && bar.style.display !== 'none';
			return shown ? Math.max(content, top + 100) : content;
		}
	});
	Object.defineProperty(list, 'scrollTop', {
		get: () => top,
		set(v) {
			const content = list.rows * 20;
			const bar = list.querySelector(':scope > .ro-custom-scrollbar');
			const max = Math.max(content, bar && bar.style.display !== 'none' ? top + 100 : 0) - 100;
			top = Math.max(0, Math.min(v, max));
		}
	});
	return list;
}

describe('custom scrollbar', () => {
	beforeAll(() => {
		ScrollBar.complete = true;
		ScrollBar._cssText = '';
		ScrollBar.skins.default = { name: 'default', up: '', down: '', mid: '', thumb: '', colors: {} };
	});

	it('hides once the list gets short, instead of keeping blank rows to scroll through', () => {
		const list = fakeList(10); // 200px of rows in 100px
		ScrollBar.applyDOMScrollbar(list);
		const bar = list.querySelector('.ro-custom-scrollbar');
		list.scrollTop = 100; // scrolled to the bottom
		list._roScrollbarRestart();
		expect(bar.style.display).toBe('flex');

		list.rows = 3; // items moved out (sold): 60px of rows
		list._roScrollbarRestart();
		expect(bar.style.display).toBe('none');
		expect(list.scrollHeight).toBe(60);
	});

	it('keeps its own size inside lists that style every div', () => {
		const list = fakeList(10);
		ScrollBar.applyDOMScrollbar(list);
		const bar = list.querySelector('.ro-custom-scrollbar');
		const up = bar.querySelector('.btn-up');
		const thumb = bar.querySelector('.thumb');
		expect(up.style.height).toBe('12px');
		expect(up.style.padding).toBe('0px');
		expect(thumb.style.padding).toBe('0px');
		expect(bar.style.background).toContain('none');
	});
});
