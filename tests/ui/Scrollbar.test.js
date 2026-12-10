import { describe, it, expect, vi, beforeAll } from 'vitest';

// No game file worker in tests: the skin pictures are never loaded
vi.mock('Core/Client.js', () => ({
	default: { loadFile: () => {}, loadFiles: () => {}, getFile: () => {}, getFiles: () => {} }
}));

const { default: ScrollBar } = await import('../../src/UI/Scrollbar.js');

// The window watcher finds the scrollbar module through GUIDeps
vi.mock('UI/GUI/GUIDeps.js', async () => {
	const { default: Bar } = await import('../../src/UI/Scrollbar.js');
	return { getScrollBar: () => Bar, ensureDeps: () => Promise.resolve() };
});
const { setupScrollbars } = await import('../../src/UI/GUI/Scrollbars.js');

/**
 * A scrolling list whose layout jsdom cannot compute: clientHeight is fixed, scrollHeight is the
 * content (rows * 20px), plus the bar itself when it is shown and reaches past the content
 * (it sits inside the list at top = scrollTop).
 */
function barBottom(list) {
	const bar = list.querySelector(':scope > .ro-custom-scrollbar');
	if (!bar || bar.style.display === 'none') {
		return 0;
	}
	return (parseFloat(bar.style.top) || 0) + (parseFloat(bar.style.height) || 0);
}

function fakeList(rows) {
	const list = document.createElement('div');
	document.body.appendChild(list);
	list.rows = rows;
	let top = 0;
	Object.defineProperty(list, 'clientHeight', { get: () => 100 });
	Object.defineProperty(list, 'scrollHeight', {
		get() {
			const content = list.rows * 20;
			return Math.max(content, barBottom(list));
		}
	});
	Object.defineProperty(list, 'scrollTop', {
		get: () => top,
		set(v) {
			const content = list.rows * 20;
			const max = Math.max(content, barBottom(list)) - 100;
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

	it('measures a list without hiding its bar (hidden then shown re-applies the scrollbar)', () => {
		const list = fakeList(10);
		ScrollBar.applyDOMScrollbar(list);
		const bar = list.querySelector('.ro-custom-scrollbar');
		list.scrollTop = 100; // at the bottom: the bar could be what sets scrollHeight
		const seen = [];
		const watch = new MutationObserver(records => seen.push(...records));
		watch.observe(bar, { attributes: true, attributeOldValue: true, attributeFilter: ['style'] });
		list._roScrollbarRestart();
		watch.takeRecords().forEach(r => seen.push(r));
		watch.disconnect();
		expect(seen.some(r => (r.oldValue || '').includes('display: none'))).toBe(false);
		expect(bar.style.display).toBe('flex');
		list.remove();
	});

	it('does not keep re-applying because of its own updates (froze the map loading screen)', async () => {
		const host = document.createElement('div');
		document.body.appendChild(host);
		const list = fakeList(10);
		list.style.overflowY = 'auto';
		host.appendChild(list);
		const restart = vi.spyOn(ScrollBar, 'applyDOMScrollbar');
		setupScrollbars({ _host: host, _container: host });
		await new Promise(r => setTimeout(r, 20));
		list.scrollTop = 100;

		// A window inside is shown again: the watcher re-applies once, and that must settle
		const panel = document.createElement('div');
		panel.style.display = 'none';
		host.appendChild(panel);
		await new Promise(r => setTimeout(r, 0));
		restart.mockClear();
		panel.style.display = '';
		await new Promise(r => setTimeout(r, 30));
		expect(restart.mock.calls.length).toBeLessThan(10);

		restart.mockRestore();
		host.remove();
	});
});
