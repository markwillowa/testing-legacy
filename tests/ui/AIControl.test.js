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
	'max=10,8,3',
	'opt=loot:1,lootrange:14,lootweight:90,ondeath:0,maxdeath:0,sithp:0,sitsp:0,nopots:0,overweight:0,avoidboss:0,avoidpc:0,gfight:1,pparty:1,pguild:1,pmobs:0,pweak:1,prun:0',
	'mobs=1002:2',
	'gather=',
	'lootlist=',
	'maplist=',
	'mob=1002,1,70,0,Poring',
	'mob=1113,3,20,2,Drops',
	'mob=1084,1,10,4,Black Mushroom',
	'mob=1159,25,1,3,Phreeoni, the Big'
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
		expect(root().querySelector('.val[data-val="fleehp"]').textContent).toBe('30%');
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

describe('AI Control tabs', () => {
	beforeEach(() => {
		Configs.setServer({ autoAI: true });
		AIControl.onState({ open: 1, text: STATE });
		sent.length = 0;
	});

	it('reads the map monsters, rules and options', () => {
		const state = AIControl.parseState(STATE);
		expect(state.maplist.map(m => m.id)).toEqual([1002, 1113, 1084, 1159]);
		expect(state.maplist[3]).toEqual({ id: 1159, lv: 25, count: 1, flags: 3, name: 'Phreeoni, the Big' });
		expect(state.mobs.get(1002)).toBe(2);
		expect(state.opt.lootrange).toBe(14);
	});

	it('shows the monsters, not the plants, on the Hunt tab', () => {
		const ids = [...root().querySelectorAll('.mobgrid[data-grid="hunt"] .mob')].map(c => c.dataset.id);
		expect(ids).toEqual(['1002', '1113', '1159']);
		expect(root().querySelector('.mob[data-id="1002"]').classList.contains('avoid')).toBe(true);
		expect(root().querySelector('.mob[data-id="1159"] .tag.boss')).not.toBeNull();
	});

	it('cycles a monster through hunt, avoid and normal', () => {
		click('.mobgrid[data-grid="hunt"] .mob[data-id="1113"]');
		click('.mobgrid[data-grid="hunt"] .mob[data-id="1113"]');
		click('.mobgrid[data-grid="hunt"] .mob[data-id="1113"]');
		expect(sent).toEqual(['mobs 1002:2,1113:1', 'mobs 1002:2,1113:2', 'mobs 1002:2']);
	});

	it('picks plants on the Gather tab', () => {
		const ids = [...root().querySelectorAll('.mobgrid[data-grid="gather"] .mob')].map(c => c.dataset.id);
		expect(ids).toEqual(['1084']);
		click('.mobgrid[data-grid="gather"] .mob[data-id="1084"]');
		click('.mobgrid[data-grid="gather"] .mob[data-id="1084"]');
		expect(sent).toEqual(['gather 1084', 'gather -']);
	});

	it('switches pages with the tabs', () => {
		click('.tab[data-tab="pvp"]');
		const page = name => root().querySelector(`.page[data-page="${name}"]`).style.display;
		expect(page('pvp')).toBe('');
		expect(page('hunt')).toBe('none');
		click('.tab[data-tab="hunt"]');
		expect(page('hunt')).toBe('');
	});

	it('sends options from checkboxes, selects and steppers', () => {
		const box = root().querySelector('input[data-opt="avoidboss"]');
		box.checked = true;
		box.dispatchEvent(new Event('change', { bubbles: true }));
		const death = root().querySelector('select[data-opt="ondeath"]');
		death.value = '1';
		death.dispatchEvent(new Event('change', { bubbles: true }));
		click('.step[data-opt="sithp"][data-step="5"]');
		click('.step[data-opt="lootrange"][data-step="1"]'); // already the most
		expect(sent).toEqual(['opt avoidboss 1', 'opt ondeath 1', 'opt sithp 5', 'opt lootrange 14']);
		expect(root().querySelector('.val[data-val="sithp"]').textContent).toBe('5%');
	});

	it('builds the loot list from the bag and by item id', () => {
		const loot = root().querySelector('select[data-opt="loot"]');
		loot.value = '2';
		loot.dispatchEvent(new Event('change', { bubbles: true }));
		click('.lootbag .card[data-id="657"]');
		root().querySelector('.loot-id').value = '7005';
		click('.loot-add');
		click('.list.loot .skill[data-id="657"] .del');
		expect(sent).toEqual(['opt loot 2', 'lootlist 657', 'lootlist 657,7005', 'lootlist 7005']);
		expect(root().querySelector('.lootnote').textContent).toContain('only the items on the list');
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
