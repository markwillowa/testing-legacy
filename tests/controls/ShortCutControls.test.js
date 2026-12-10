import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import ShortCutControls from '../../src/Preferences/ShortCutControls.js';
import KEYS from '../../src/Controls/KeyEventHandler.js';

const { ShortCuts } = ShortCutControls;

function combo(init) {
	return `${init.ctrl ? 'CTRL-' : ''}${init.alt ? 'ALT-' : ''}${init.shift ? 'SHIFT-' : ''}${init.key}`;
}

describe('default shortcut table', () => {
	it('gives every key combo to only one shortcut', () => {
		const seen = {};
		const clashes = [];
		Object.keys(ShortCuts).forEach(name => {
			const key = combo(ShortCuts[name].init);
			if (seen[key]) {
				clashes.push(`${seen[key]} and ${name} both use ${key}`);
			}
			seen[key] = name;
		});
		expect(clashes).toEqual([]);
	});

	it('opens the command list on Alt+Y', () => {
		expect(ShortCuts.CommandList.init).toMatchObject({ key: KEYS.Y, alt: true, ctrl: false, shift: false });
		expect(ShortCuts.CommandList.component).toBe('CommandList');
	});

	it('uses the AI Control item on Alt+B', () => {
		expect(ShortCuts.AIControl.init).toMatchObject({ key: KEYS.B, alt: true, ctrl: false, shift: false });
		expect(ShortCuts.AIControl.component).toBe('Inventory');
		expect(ShortCuts.AIControl.cmd).toBe('AI_CONTROL');
	});

	it('points every Alt shortcut at a component that handles its command', () => {
		const componentsDir = path.resolve(__dirname, '../../src/UI/Components');
		const missing = [];

		Object.keys(ShortCuts).forEach(name => {
			const { init, component, cmd } = ShortCuts[name];
			if (!init.alt || component.startsWith('_')) {
				return;
			}
			const dir = path.join(componentsDir, component);
			const source = fs.existsSync(dir)
				? fs
						.readdirSync(dir)
						.filter(file => file.endsWith('.js'))
						.map(file => fs.readFileSync(path.join(dir, file), 'utf8'))
						.join('\n')
				: '';
			if (!source.includes('onShortCut') || !source.includes(`'${cmd}'`)) {
				missing.push(`${name}: ${component}.${cmd}`);
			}
		});

		expect(missing).toEqual([]);
	});
});
