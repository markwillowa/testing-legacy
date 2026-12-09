import { describe, it, expect, afterEach } from 'vitest';
import KEYS from '../../src/Controls/KeyEventHandler.js';

// A component that, like ChatBox, handles keys in the window capture phase and
// stops the event there.
function swallowKeys(event) {
	event.stopImmediatePropagation();
}

describe('modifier key tracking', () => {
	afterEach(() => {
		window.removeEventListener('keydown', swallowKeys, true);
		window.removeEventListener('keyup', swallowKeys, true);
		window.dispatchEvent(new Event('blur'));
	});

	it('sees the Alt release even when a component stops the key event', () => {
		window.addEventListener('keydown', swallowKeys, true);
		window.addEventListener('keyup', swallowKeys, true);

		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', altKey: true }));
		expect(KEYS.ALT).toBe(true);

		window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Alt', altKey: false }));
		expect(KEYS.ALT).toBe(false);
	});

	it('clears a stuck Alt on the next key or mouse event without Alt', () => {
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', altKey: true }));
		expect(KEYS.ALT).toBe(true);

		// The Alt release happened outside the page: no keyup ever arrives.
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'q', altKey: false }));
		expect(KEYS.ALT).toBe(false);

		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', altKey: true }));
		window.dispatchEvent(new MouseEvent('mousemove', { altKey: false }));
		expect(KEYS.ALT).toBe(false);
	});

	it('clears modifiers when the window loses focus', () => {
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', altKey: true, ctrlKey: true }));
		window.dispatchEvent(new Event('blur'));
		expect(KEYS.ALT).toBe(false);
		expect(KEYS.CTRL).toBe(false);
	});
});
