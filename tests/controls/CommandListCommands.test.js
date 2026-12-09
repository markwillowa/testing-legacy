import { describe, it, expect } from 'vitest';
import ProcessCommand from '../../src/Controls/ProcessCommand.js';
import UIPreferences from '../../src/Preferences/UI.js';
import ControlPreferences from '../../src/Preferences/Controls.js';

// Minimal stand-in for ChatBox, the `this` slash commands run with.
const chat = {
	lines: [],
	TYPE: { INFO: 1 },
	FILTER: { PUBLIC_LOG: 1 },
	addText(text) {
		this.lines.push(text);
	}
};

describe('Alt+Y command list toggles', () => {
	it.each([
		['skillfail', UIPreferences],
		['notalkmsg2', UIPreferences],
		['q1', ControlPreferences],
		['q2', ControlPreferences]
	])('registers /%s and flips its preference', (cmd, prefs) => {
		expect(ProcessCommand.isEnabled(cmd)).toBe(true);

		const before = !!prefs[cmd];
		ProcessCommand.processCommand.call(chat, cmd);
		expect(!!prefs[cmd]).toBe(!before);
		expect(chat.lines.at(-1)).toContain(`[/${cmd} ${before ? 'OFF' : 'ON'}]`);

		ProcessCommand.processCommand.call(chat, cmd);
		expect(!!prefs[cmd]).toBe(before);
	});

	it('ships the four new toggles off', () => {
		expect(UIPreferences.skillfail).toBe(false);
		expect(UIPreferences.notalkmsg2).toBe(false);
		expect(ControlPreferences.q1).toBe(false);
		expect(ControlPreferences.q2).toBe(false);
	});
});
