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
	'huntmap=',
	'errand=',
	'where=',
	'pvpmap=',
	'canwarp=0',
	'cango=0',
	'savemap=prontera',
	'skills=',
	'buffs=645:0',
	'hp=40|',
	'sp=30|505',
	'return=0',
	'idle=15',
	'fleehp=30',
	'fleesp=10',
	'max=10,8,4',
	'opt=loot:1,lootcards:0,lootrange:14,lootweight:90,ondeath:0,maxdeath:0,sithp:0,sitsp:0,nopots:0,overweight:0,home:0,buyhp:0,buysp:0,avoidboss:0,avoidpc:0,pparty:1,pguild:1,pmobs:0,pweak:1,prun:0,rfight:1,rsit:1,rchat:0,rchatmin:5,remote:1,rnpc:1,rmaps:0',
	'mobs=1002:2',
	'lootlist=',
	'roamchat=brb|afk',
	'deaths=0',
	'maplist=',
	'mob=1002,1,70,0,52,55,3,2,1,1,27,20,Poring',
	'mob=1113,3,20,2,18,55,3,3,1,1,35,32,Drops',
	'mob=1084,1,10,4,10,5,3,2,1,0,1,1,Black Mushroom',
	'mob=1159,25,1,3,1,1200,2,2,1,2,300,200,Phreeoni, the Big',
	'mob=1031,4,0,0,6,60,3,1,1,1,40,30,Poporing',
	'mob=1063,2,30,0,30,40,2,3,1,0,30,20,Lunatic',
	'mob=1049,9,30,0,28,200,2,3,1,0,90,70,Picky',
	'mob=1052,8,20,2,20,500,4,2,1,0,80,60,Rocker',
	'mob=1076,10,20,2,20,400,1,9,1,1,90,70,Skeleton',
	'fields=prt_fild08,150;pay_dun00,90',
	'arenas=pvp_y_1-1,3;pvp_y_2-1,0',
	'pvpnpc=PVP Narrator@prontera'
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
		expect(state.max).toEqual({ skills: 10, buffs: 8, pots: 4 });
		expect(state.roamchat).toEqual(['brb', 'afk']);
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

	it('adds Normal Attack and active learned skills', () => {
		const known = [...root().querySelectorAll('.list.known .skill')].map(s => s.dataset.id);
		expect(known).toEqual(['0', '46']);
		click('.list.known .skill[data-id="46"]');
		click('.list.known .skill[data-id="0"]');
		expect(sent).toEqual(['skills 46:10', 'skills 46:10,0:1']);
		expect(root().querySelector('.list.chosen .skill[data-id="0"] .name').textContent).toBe('2. Normal Attack');
		expect(root().querySelector('.list.chosen .skill[data-id="0"] select')).toBeNull();
		expect(root().querySelector('.skillnote').textContent).toContain('Takes turns');
	});

	it('shows four potion slots per list', () => {
		expect(root().querySelectorAll('.slots[data-list="hp"] .slot').length).toBe(4);
		expect(root().querySelectorAll('.slots[data-list="sp"] .slot').length).toBe(4);
	});

	it('starts with the chosen mode and logout choice, and stops when running', () => {
		click('.mode[data-mode="roam"]');
		const logout = root().querySelector('select.logout');
		logout.value = '1';
		logout.dispatchEvent(new Event('change', { bubbles: true }));
		click('.start');
		expect(sent).toEqual(['start roam 1']);
		expect(root().querySelector('.choose-map')).toBeNull();

		sent.length = 0;
		AIControl.onState({ open: 0, text: STATE.replace('mode=none', 'mode=roam') });
		expect(root().querySelector('.start').textContent).toBe('STOP');
		click('.start');
		expect(sent).toEqual(['stop']);
	});

	it('switches a running AI to the mode picked, and only then', () => {
		click('.mode[data-mode="hunt"]');
		expect(sent).toEqual([]); // Stopped: just the choice for the next start

		AIControl.onState({ open: 0, text: STATE.replace('mode=none', 'mode=hunt') });
		click('.mode[data-mode="roam"]');
		expect(sent).toEqual(['mode roam']);
		sent.length = 0;
		click('.mode[data-mode="hunt"]');
		expect(sent).toEqual([]); // Already hunting
	});
});

describe('AI Control tabs', () => {
	beforeEach(() => {
		Configs.setServer({ autoAI: true });
		AIControl.onState({ open: 1, text: STATE });
		sent.length = 0;
	});

	it('reads the map monsters with their details, rules and options', () => {
		const state = AIControl.parseState(STATE);
		expect(state.maplist.length).toBe(9);
		expect(state.maplist[3]).toEqual({
			id: 1159,
			lv: 25,
			count: 1,
			flags: 3,
			alive: 1,
			hp: 1200,
			race: 2,
			element: 2,
			elementLv: 1,
			size: 2,
			baseExp: 300,
			jobExp: 200,
			name: 'Phreeoni, the Big'
		});
		expect(state.mobs.get(1002)).toBe(2);
		expect(state.opt.lootrange).toBe(14);
		expect(state.fields).toEqual([
			{ name: 'prt_fild08', spawns: 150 },
			{ name: 'pay_dun00', spawns: 90 }
		]);
		expect(state.arenas[0]).toEqual({ name: 'pvp_y_1-1', users: 3 });
	});

	it('shows every monster on the map, plants and event monsters too, 8 a page', () => {
		const ids = () => [...root().querySelectorAll('.mobgrid .mob')].map(c => c.dataset.id);
		// By level: 1002, 1084 (plant), 1063, 1113, 1031 (alive, no spawn), 1052, 1049, 1076 | 1159
		expect(ids()).toEqual(['1002', '1084', '1063', '1113', '1031', '1052', '1049', '1076']);
		expect(root().querySelector('.box.mobs .pageinfo').textContent).toBe('1 / 2');
		expect(root().querySelector('.mob[data-id="1002"]').classList.contains('avoid')).toBe(true);
		expect(root().querySelector('.mob[data-id="1084"] .tag.plant')).not.toBeNull();
		expect(root().querySelector('.mob[data-id="1031"]').textContent).toContain('6 alive (event)');
		expect(root().querySelector('.mob[data-id="1002"]').textContent).toContain('Plant · Earth 1 · Medium');
		click('.box.mobs .next');
		expect(ids()).toEqual(['1159']);
		expect(root().querySelector('.mob[data-id="1159"] .tag.boss')).not.toBeNull();
		click('.box.mobs .prev');
		expect(ids().length).toBe(8);
	});

	it('names the map whose monsters it lists (the hunt map, not the town you stand in)', () => {
		AIControl.onState({ open: 1, text: STATE.replace('maplist=', 'listmap=pay_dun00\nmaplist=') });
		expect(root().querySelector('.box.mobs .maptitle').textContent).toBe('Monsters on pay_dun00 (9)');
	});

	it('cycles a monster through hunt, avoid and normal', () => {
		click('.mobgrid .mob[data-id="1113"]');
		click('.mobgrid .mob[data-id="1113"]');
		click('.mobgrid .mob[data-id="1113"]');
		expect(sent).toEqual(['mobs 1002:2,1113:1', 'mobs 1002:2,1113:2', 'mobs 1002:2']);
	});

	it('picks the map on the Bot tab and tells how it gets there', () => {
		const where = root().querySelector('select.where');
		expect([...where.options].map(o => o.value)).toEqual(['', 'prt_fild08', 'pay_dun00']);
		where.value = 'pay_dun00';
		where.dispatchEvent(new Event('change', { bubbles: true }));
		expect(sent).toEqual(['where pay_dun00']);
		expect(root().querySelector('.wherenote').textContent).toContain('walks to pay_dun00');
		AIControl.onState({ open: 0, text: STATE.replace('where=', 'where=pay_dun00').replace('canwarp=0', 'canwarp=1') });
		expect(root().querySelector('.wherenote').textContent).toContain('warps to pay_dun00');
	});

	it('says when the AI cannot teleport', () => {
		expect(root().querySelector('.tpnote').textContent).toContain('needs the Teleport skill or Fly Wings');
		expect(root().querySelector('.homenote').textContent).toContain('Save point: prontera');
	});

	it('buys potions: "Buy more" on the Bot tab sets an amount', () => {
		const nopots = root().querySelector('select[data-opt="nopots"]');
		nopots.value = '2';
		nopots.dispatchEvent(new Event('change', { bubbles: true }));
		expect(sent).toEqual(['opt nopots 2', 'opt buyhp 50']);
		expect(root().querySelector('select[data-opt="buyhp"]').value).toBe('50');
	});

	it('edits the roam chat lines', () => {
		root().querySelector('.chat-line').value = 'anyone party?';
		click('.chat-add');
		click('.list.chat .skill[data-index="0"] .del');
		expect(sent).toEqual(['roamchat brb|afk|anyone party?', 'roamchat afk|anyone party?']);
	});

	it('picks a PvP arena and shows how it gets in', () => {
		click('.list.arenas .arena[data-map="pvp_y_2-1"]');
		expect(sent).toEqual(['pvpmap pvp_y_2-1']);
		expect(root().querySelector('.pvpnote').textContent).toContain('PVP Narrator');
		click('.list.arenas .arena[data-map=""]');
		expect(sent).toEqual(['pvpmap pvp_y_2-1', 'pvpmap -']);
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
		// The same option on two tabs shows the same value
		expect(root().querySelectorAll('select[data-opt="ondeath"]')[1].value).toBe('1');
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

	it('updates the potion counts when the bag comes back after a map change', async () => {
		const { default: Inventory } = await import('UI/Components/Inventory/Inventory.js');
		const items = Inventory.list.slice();
		Inventory.list.length = 0; // map change: the window is back before the inventory list
		AIControl.onState({ open: 1, text: STATE });
		const sub = () => root().querySelector('.slots[data-list="sp"] .slot .sub').textContent;
		expect(sub()).toContain('in bag: 0');
		Inventory.list.push(...items);
		AIControl.checkBag();
		expect(sub()).toContain('in bag: 3');
	});

	it('reads how supplies are refilled and says it', () => {
		const state = AIControl.parseState(
			STATE +
				'\nstoragecmd=storage' +
				'\nsupply=hp:storage,shop|savepoint,all;sp:shop|Potion Seller@prontera;flywing:|;butterflywing:storage,shop|all;ammo:storage,shop|all' +
				'\nammo=1750,1'
		);
		expect(state.storagecmd).toBe('storage');
		expect(state.supply.hp).toEqual({ from: ['storage', 'shop'], shops: ['savepoint', 'all'] });
		expect(state.supply.flywing).toEqual({ from: [], shops: [] });
		expect(state.ammo).toEqual({ id: 1750, uses: true });
		AIControl.refresh();
		const note = root().querySelector('.buynote').textContent;
		expect(note).toContain('HP potions: storage (@storage, on the spot), then shop (save point town, any shop)');
		expect(note).toContain('SP potions: shop (Potion Seller@prontera)');
		expect(note).toContain('Fly Wings: not refilled on this server');

		const get = root().querySelector('select[data-opt="ammoget"]');
		get.value = '2';
		get.dispatchEvent(new Event('change', { bubbles: true }));
		expect(sent).toEqual(['opt ammoget 2']);
		expect(root().querySelector('.buynote').textContent).toContain('Arrows / bullets: shop (any shop)');
		AIControl.parseState('storagecmd=\nsupply=\nammo=0,0\nopt=ammoget:0');
	});

	it('picks up cards only', () => {
		const loot = root().querySelector('select[data-opt="loot"]');
		loot.value = '4';
		loot.dispatchEvent(new Event('change', { bubbles: true }));
		expect(sent).toEqual(['opt loot 4']);
		expect(root().querySelector('.lootnote').textContent).toBe('The AI picks up cards only.');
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
