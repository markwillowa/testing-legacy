import { describe, it, expect, vi } from 'vitest';

// No game file worker in tests
vi.mock('Core/Client.js', () => ({
	default: { loadFile: () => {}, loadFiles: () => {}, getFile: () => {}, getFiles: () => {} }
}));

const { default: CharSelectV4 } = await import('../../src/UI/Components/CharSelect/CharSelectV4/CharSelectV4.js');

// A fake 157x195 slot canvas with one opaque rectangle drawn in it
function slotWith(x, y, w, h) {
	const width = 157;
	const height = 195;
	const data = new Uint8ClampedArray(width * height * 4);
	for (let py = y; py < y + h; py++) {
		for (let px = x; px < x + w; px++) {
			data[(py * width + px) * 4 + 3] = 255;
		}
	}
	return { canvas: { width, height }, getImageData: () => ({ data }) };
}

describe('character select showcase', () => {
	it('measures only the visible character, wherever it sits in the slot', () => {
		expect(CharSelectV4.contentBox(slotWith(60, 70, 40, 90))).toEqual({ x: 60, y: 70, w: 40, h: 90 });
		// A taller headgear starts higher in the slot: the box follows it
		expect(CharSelectV4.contentBox(slotWith(55, 40, 50, 120))).toEqual({ x: 55, y: 40, w: 50, h: 120 });
	});

	it('draws nothing for an empty slot', () => {
		expect(CharSelectV4.contentBox(slotWith(0, 0, 0, 0))).toBeNull();
	});
});

describe('character select slots', () => {
	it('gives a slot its own size back once another character is picked', () => {
		const slot = document.createElement('canvas');
		// What the selection art puts on the selected slot
		Object.assign(slot.style, {
			width: '157px',
			height: '197px',
			backgroundSize: 'contain',
			backgroundRepeat: 'no-repeat'
		});
		CharSelectV4.resetSlotStyle(slot);
		expect(slot.style.width).toBe('');
		expect(slot.style.height).toBe('');
		expect(slot.style.backgroundSize).toBe('');
		expect(slot.style.backgroundRepeat).toBe('');
	});
});
