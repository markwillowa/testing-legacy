import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';

// No game file worker in tests: icons are never fetched here.
vi.mock('Core/Client.js', () => ({
	default: { loadFile: () => {}, loadFiles: () => {}, getFile: () => {}, getFiles: () => {} }
}));

const sent = [];
vi.mock('Network/NetworkManager.js', () => ({
	default: { sendPacket: pkt => sent.push(pkt.text), hookPacket: () => {} }
}));

const NAMES = { 501: 'Red Potion', 505: 'Blue Potion', 645: 'Concentration Potion', 657: 'Berserk Potion' };
vi.mock('DB/DBManager.js', () => ({
	default: {
		INTERFACE_PATH: 'data/texture/',
		getItemInfo: id => ({ identifiedDisplayName: NAMES[id], identifiedResourceName: 'x' }),
		getSkillName: id => `Skill ${id}`
	}
}));

// Inventory: two healing items, two buff items; skills: one active, one passive
vi.mock('UI/Components/Inventory/Inventory.js', () => ({
	default: {
		list: [
			{ ITID: 501, count: 50, type: 0, IsIdentified: 1 },
			{ ITID: 505, count: 3, type: 0, IsIdentified: 1 },
			{ ITID: 645, count: 7, type: 2, IsIdentified: 1 },
			{ ITID: 657, count: 2, type: 2, IsIdentified: 1 }
		]
	}
}));
vi.mock('UI/Components/SkillList/SkillList.js', () => ({
	default: {
		getSkills: () => [
			{ SKID: 46, level: 10, type: 1 }, // Double Strafe
			{ SKID: 44, level: 10, type: 0 } // passive, never offered
		]
	}
}));

const { default: Configs } = await import('../../src/Core/Configs.js');
const { default: AIControl } = await import('../../src/UI/Components/AIControl/AIControl.js');
const { default: PACKET } = await import('../../src/Network/PacketStructure.js');

const STATE = [
	'mode=none',
	'logoutstop=0',
	'map=prt_fild08',
	'skills=',
	'buffs=645:0',
	'hp=40|',
	'sp=30|505',
	'return=0',
	'idle=15',
	'fleehp=30',
	'fleesp=10',
	'max=10,8,3'
].join('\n');

const root = () => AIControl.getRoot();
const click = sel => root().querySelector(sel).dispatchEvent(new MouseEvent('click', { bubbles: true }));

describe('AI Control window', () => {
	beforeAll(() => {
		AIControl.prepare();
	});
	beforeEach(() => {
		Configs.setServer({ autoAI: true });
		sent.length = 0;
		AIControl.onState({ open: 1, text: STATE });
	});

	it('says hello to a server with the Auto AI', () => {
		AIControl.hello();
		expect(sent).toEqual(['hello']);
	});

	it('reads the server settings', () => {
		const state = AIControl.parseState(STATE);
		expect(state.map).toBe('prt_fild08');
		expect(state.hp).toEqual({ pct: 40, items: [] });
		expect(state.sp).toEqual({ pct: 30, items: [505] });
		expect(state.buffs).toEqual([{ id: 645, minutes: 0 }]);
		expect(state.fleehp).toBe(30);
		expect(state.max).toEqual({ skills: 10, buffs: 8, pots: 3 });
	});

	it('opens when the server says so and draws the settings', () => {
		expect(AIControl._host.style.display).toBe('');
		expect(root().querySelector('.box.hp .pct').textContent).toBe('40%');
		expect(root().querySelector('.slots[data-list="sp"] .slot .name').textContent).toBe('Blue Potion');
		expect(root().querySelector('.slots[data-list="buff"] .slot .name').textContent).toBe('Concentration Potion');
		expect(root().querySelector('.val.fleehp').textContent).toBe('30%');
		expect(root().querySelector('.titlebar .where').textContent).toContain('prt_fild08');
	});

	it('puts a bag item in the selected slot and sends the potion list', () => {
		// HP slot 1 is selected first; the bag shows only healing items
		const cards = [...root().querySelectorAll('.bag .card')].map(c => c.dataset.id);
		expect(cards).toEqual(['501', '505']);
		click('.bag .card[data-id="501"]');
		expect(sent).toEqual(['hp 40 501']);
	});

	it('offers usable items for buff slots, without wings or the AI item', () => {
		click('.slots[data-list="buff"] .slot:nth-child(2)');
		const cards = [...root().querySelectorAll('.bag .card')].map(c => c.dataset.id);
		expect(cards).toEqual(['645', '657']);
		click('.bag .card[data-id="657"]');
		expect(sent).toEqual(['buffs 645:0,657:0']);
	});

	it('adds only active learned skills', () => {
		const known = [...root().querySelectorAll('.list.known .skill')].map(s => s.dataset.id);
		expect(known).toEqual(['46']);
		click('.list.known .skill[data-id="46"]');
		expect(sent).toEqual(['skills 46:10']);
	});

	it('starts with the chosen mode and logout choice, and stops when running', () => {
		click('.mode[data-mode="gather"]');
		click('.start');
		expect(sent).toEqual(['start gather 0']);

		sent.length = 0;
		AIControl.onState({ open: 0, text: STATE.replace('mode=none', 'mode=gather') });
		expect(root().querySelector('.start').textContent).toBe('STOP');
		click('.start');
		expect(sent).toEqual(['stop']);
	});
});

describe('AI Control on a server without the Auto AI', () => {
	beforeEach(() => {
		sent.length = 0;
	});

	it('sends nothing when the server config does not turn it on', () => {
		for (const server of [{}, { autoAI: false }]) {
			Configs.setServer(server);
			AIControl.hello();
			AIControl.toggle(true);
		}
		expect(sent).toEqual([]);
		expect(AIControl._host.style.display).toBe('none');
	});
});

describe('AI window packets', () => {
	it('builds the client command as opcode, length, text and a closing zero', () => {
		const pkt = new PACKET.CZ.AI_CONTROL();
		pkt.text = 'get';
		const view = new DataView(pkt.build().buffer);
		expect(view.getUint16(0, true)).toBe(0x0cf0);
		expect(view.getUint16(2, true)).toBe(8);
		expect(String.fromCharCode(view.getUint8(4), view.getUint8(5), view.getUint8(6))).toBe('get');
		expect(view.getUint8(7)).toBe(0);
	});
});
