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

describe('browser Alt shortcuts', () => {
	const press = (type, init) => {
		const event = new KeyboardEvent(type, { cancelable: true, ...init });
		window.dispatchEvent(event);
		return event.defaultPrevented;
	};

	it('keeps Alt combos away from the browser (Alt+F menu, Alt+D address bar, Alt+Left back)', () => {
		expect(press('keydown', { key: 'f', code: 'KeyF', altKey: true })).toBe(true);
		expect(press('keydown', { key: 'd', code: 'KeyD', altKey: true })).toBe(true);
		expect(press('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', altKey: true })).toBe(true);
	});

	it('keeps a bare Alt release from focusing the browser menu', () => {
		expect(press('keyup', { key: 'Alt', code: 'AltLeft', altKey: false })).toBe(true);
	});

	it('leaves plain keys, AltGr, Alt+Tab, Alt+F4 and Alt+numpad alone', () => {
		expect(press('keydown', { key: 'f', code: 'KeyF' })).toBe(false);
		expect(press('keydown', { key: '@', code: 'KeyQ', altKey: true, ctrlKey: true })).toBe(false);
		expect(press('keydown', { key: 'Tab', code: 'Tab', altKey: true })).toBe(false);
		expect(press('keydown', { key: 'F4', code: 'F4', altKey: true })).toBe(false);
		expect(press('keydown', { key: '0', code: 'Numpad0', altKey: true })).toBe(false);
	});
});
