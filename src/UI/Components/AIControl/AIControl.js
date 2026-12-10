/**
 * UI/Components/AIControl/AIControl.js
 *
 * AI Control window (Alt+B, or the AI Control item): sets up this server's Auto AI.
 * Tabs: Hunt (monsters on the map, quick potion lines), Skills, Potions (HP / SP lists,
 * buff items), Bot (mode, safety, death and rest rules), Gather (plants), PvP, Loot.
 *
 * The settings live on the server (rAthena src/map/autoai.cpp). Each change sends one text
 * command (PACKET.CZ.AI_CONTROL, 0x0cf0) and the server answers with all settings
 * (PACKET.ZC.AI_STATE, 0x0cf1), which this window draws.
 *
 * Only servers with `autoAI: true` in their config get these packets: a map-server built
 * without autoai.cpp does not know 0x0cf0 and drops the connection when it arrives.
 *
 * This file is part of ROBrowser, (http://www.robrowser.com/).
 */

import Client from 'Core/Client.js';
import Configs from 'Core/Configs.js';
import Preferences from 'Core/Preferences.js';
import DB from 'DB/DBManager.js';
import ItemType from 'DB/Items/ItemType.js';
import SkillInfo from 'DB/Skills/SkillInfo.js';
import Network from 'Network/NetworkManager.js';
import PACKET from 'Network/PacketStructure.js';
import Renderer from 'Renderer/Renderer.js';
import UIManager from 'UI/UIManager.js';
import GUIComponent from 'UI/GUIComponent.js';
import Inventory from 'UI/Components/Inventory/Inventory.js';
import SkillList from 'UI/Components/SkillList/SkillList.js';
import 'UI/Elements/Elements.js';
import htmlText from './AIControl.html?raw';
import cssText from './AIControl.css?raw';

const AIControl = new GUIComponent('AIControl', cssText);

AIControl.render = () => htmlText;

AIControl.mouseMode = GUIComponent.MouseMode.STOP;

const _preferences = Preferences.get('AIControl', { x: 120, y: 80, mode: 'hunt' }, 1.0);

/** Buff item slots shown (the server keeps up to 8) */
const BUFF_SLOTS = 5;
/** Bag cards per page */
const BAG_PAGE = 8;
/** Most monster rules, plants and loot list items (same as the server) */
const MAX_RULES = 20;
/** Items never offered as buff items: Fly Wing, Butterfly Wing, Old Blue Box, Dead Branch, Bloody Branch, AI Control (7350) */
const SKIP_BUFF_ITEMS = [601, 602, 603, 604, 12103, 7350];
/** "When it wears off" or every N minutes */
const BUFF_INTERVALS = [
	[0, 'When it wears off'],
	[5, 'Every 5 min'],
	[10, 'Every 10 min'],
	[30, 'Every 30 min'],
	[60, 'Every 1 hour']
];
/** Monster rules */
const RULE = { NONE: 0, HUNT: 1, AVOID: 2 };
/** Flags of a monster in the map list */
const MOB_FLAG = { BOSS: 1, AGGRESSIVE: 2, PLANT: 4 };

/** Window options: [default, min, max], as on the server (ai_opt_info) */
const OPTS = {
	loot: [1, 0, 3],
	lootrange: [14, 1, 14],
	lootweight: [90, 50, 90],
	ondeath: [0, 0, 1],
	maxdeath: [0, 0, 99],
	sithp: [0, 0, 90],
	sitsp: [0, 0, 90],
	nopots: [0, 0, 1],
	overweight: [0, 0, 1],
	avoidboss: [0, 0, 1],
	avoidpc: [0, 0, 15],
	gfight: [1, 0, 1],
	pparty: [1, 0, 1],
	pguild: [1, 0, 1],
	pmobs: [0, 0, 1],
	pweak: [1, 0, 1],
	prun: [0, 0, 10]
};

const MODE_NOTES = {
	roam: 'Walks around the map and only fights back.',
	hunt: 'Hunts the monsters picked on the Hunt tab (or all), uses your skills and loots.',
	gather: 'Gathers the plants picked on the Gather tab (or all).',
	pvp: 'Fights players; set it up on the PvP tab. Only on PvP, GvG and battleground maps.'
};

const LOOT_NOTES = [
	'The AI picks up nothing.',
	'The AI picks up everything it can reach.',
	'The AI picks up only the items on the list.',
	'The AI picks up everything except the items on the list.'
];

function defaultOpts() {
	const out = {};
	Object.keys(OPTS).forEach(key => {
		out[key] = OPTS[key][0];
	});
	return out;
}

/** Server settings, as last received */
const _state = {
	mode: 'none',
	logoutStop: 0,
	map: '',
	skills: [], // { id, lv }
	buffs: [], // { id, minutes }
	hp: { pct: 50, items: [] },
	sp: { pct: 20, items: [] },
	ret: 0,
	idle: 15,
	fleehp: 0,
	fleesp: 0,
	max: { skills: 10, buffs: 8, pots: 3 },
	opt: defaultOpts(),
	mobs: new Map(), // mob id -> RULE
	gather: [], // plant mob ids
	lootlist: [], // item ids
	deaths: 0,
	maplist: [] // { id, lv, count, flags, name }
};

/** Where a click on a bag item goes: list 'hp' | 'sp' | 'buff', slot index */
const _target = { list: 'hp', slot: 0 };
let _page = 0;
let _lootPage = 0;
let _tab = 'hunt';
/** Open across map changes (the AI teleports a lot) */
let _open = false;

/**
 * Parse the server's "key=value" lines
 *
 * @param {string} text
 */
AIControl.parseState = function parseState(text) {
	const pairs = list =>
		list
			? list
					.split(',')
					.map(p => p.split(':').map(n => parseInt(n, 10)))
					.filter(p => p[0] > 0)
			: [];
	const ids = list =>
		list
			? list
					.split(',')
					.map(n => parseInt(n, 10))
					.filter(n => n > 0)
			: [];

	String(text || '')
		.split('\n')
		.forEach(line => {
			const eq = line.indexOf('=');
			if (eq < 0) {
				return;
			}
			const key = line.slice(0, eq);
			const value = line.slice(eq + 1);
			switch (key) {
				case 'mode':
					_state.mode = value || 'none';
					break;
				case 'logoutstop':
					_state.logoutStop = parseInt(value, 10) || 0;
					break;
				case 'map':
					_state.map = value;
					break;
				case 'skills':
					_state.skills = pairs(value).map(([id, lv]) => ({ id, lv }));
					break;
				case 'buffs':
					_state.buffs = pairs(value).map(([id, minutes]) => ({ id, minutes: minutes || 0 }));
					break;
				case 'hp':
				case 'sp': {
					const [pct, list] = value.split('|');
					_state[key] = { pct: parseInt(pct, 10), items: ids(list) };
					break;
				}
				case 'return':
					_state.ret = parseInt(value, 10) || 0;
					break;
				case 'idle':
				case 'fleehp':
				case 'fleesp':
				case 'deaths':
					_state[key] = parseInt(value, 10) || 0;
					break;
				case 'max': {
					const [skills, buffs, pots] = value.split(',').map(n => parseInt(n, 10));
					_state.max = { skills: skills || 10, buffs: buffs || 8, pots: pots || 3 };
					break;
				}
				case 'opt':
					value.split(',').forEach(part => {
						const [name, v] = part.split(':');
						if (name in OPTS && v !== undefined) {
							_state.opt[name] = parseInt(v, 10) || 0;
						}
					});
					break;
				case 'mobs':
					_state.mobs = new Map(pairs(value).filter(([, rule]) => rule === RULE.HUNT || rule === RULE.AVOID));
					break;
				case 'gather':
					_state.gather = ids(value);
					break;
				case 'lootlist':
					_state.lootlist = ids(value);
					break;
				case 'maplist':
					_state.maplist = [];
					break;
				case 'mob': {
					// id,level,count,flags,name (the name may hold commas)
					const parts = value.split(',');
					const id = parseInt(parts[0], 10);
					if (id > 0) {
						_state.maplist.push({
							id,
							lv: parseInt(parts[1], 10) || 0,
							count: parseInt(parts[2], 10) || 0,
							flags: parseInt(parts[3], 10) || 0,
							name: parts.slice(4).join(',')
						});
					}
					break;
				}
			}
		});
	return _state;
};

/**
 * Send one command to the server
 *
 * @param {string} text
 */
function send(text) {
	if (!AIControl.isSupported()) {
		return;
	}
	const pkt = new PACKET.CZ.AI_CONTROL();
	pkt.text = text;
	Network.sendPacket(pkt);
}

/**
 * Does this server have the Auto AI (`autoAI: true` in its server config)?
 *
 * @return {boolean}
 */
AIControl.isSupported = function isSupported() {
	return Configs.get('autoAI', false) === true;
};

/** Tell the server this client has the window (sent on every map load) */
AIControl.hello = function hello() {
	send('hello');
};

function sendPotions(kind) {
	const { pct, items } = _state[kind];
	send(`${kind} ${pct} ${items.length ? items.join(',') : '-'}`);
}
function sendBuffs() {
	send('buffs ' + _state.buffs.map(b => `${b.id}:${b.minutes}`).join(','));
}
function sendSkills() {
	send('skills ' + _state.skills.map(s => `${s.id}:${s.lv}`).join(','));
}
function sendSafety() {
	send(`safety ${_state.idle} ${_state.fleehp} ${_state.fleesp}`);
}
function sendOpt(key) {
	send(`opt ${key} ${_state.opt[key]}`);
}
function sendMobs() {
	const list = [..._state.mobs].map(([id, rule]) => `${id}:${rule}`);
	send('mobs ' + (list.length ? list.join(',') : '-'));
}
function sendGather() {
	send('gather ' + (_state.gather.length ? _state.gather.join(',') : '-'));
}
function sendLoot() {
	send('lootlist ' + (_state.lootlist.length ? _state.lootlist.join(',') : '-'));
}

// ── Data from the client ──────────────────────────────────────────

function inventoryList() {
	return Array.isArray(Inventory.list) ? Inventory.list : [];
}
function countOf(id) {
	return inventoryList()
		.filter(item => item.ITID === id)
		.reduce((sum, item) => sum + (item.count || 1), 0);
}
function itemName(id) {
	const info = DB.getItemInfo(id);
	return (info && info.identifiedDisplayName) || `Item #${id}`;
}
function setItemIcon(node, id) {
	const info = DB.getItemInfo(id);
	if (!info || !info.identifiedResourceName) {
		return;
	}
	Client.loadFile(`${DB.INTERFACE_PATH}item/${info.identifiedResourceName}.bmp`, data => {
		node.style.backgroundImage = `url(${data})`;
	});
}
function skillName(id) {
	return (SkillInfo[id] && SkillInfo[id].SkillName) || DB.getSkillName(id) || `Skill #${id}`;
}
function setSkillIcon(node, id) {
	if (SkillInfo[id] && SkillInfo[id].Name) {
		Client.loadFile(`${DB.INTERFACE_PATH}item/${SkillInfo[id].Name}.bmp`, data => {
			node.style.backgroundImage = `url(${data})`;
		});
	}
}
function monsterName(mob) {
	if (mob.name) {
		return mob.name;
	}
	const name = typeof DB.getMonsterName === 'function' ? DB.getMonsterName(mob.id) : '';
	return name && name !== 'Unknown' ? name : `Monster #${mob.id}`;
}
/** Learned skills the AI can use (not passive) */
function learnedSkills() {
	const list = typeof SkillList.getSkills === 'function' ? SkillList.getSkills() : [];
	return list.filter(sk => sk.level > 0 && sk.type);
}
/** One entry per item id, identified items only */
function uniqueBag(filter) {
	const seen = new Set();
	return inventoryList().filter(item => {
		if (seen.has(item.ITID) || item.IsIdentified === 0 || !filter(item)) {
			return false;
		}
		seen.add(item.ITID);
		return true;
	});
}
/** Bag items that fit the selected potion / buff slot */
function bagItems() {
	return uniqueBag(item =>
		_target.list === 'buff'
			? (item.type === ItemType.USABLE || item.type === ItemType.CASH) && !SKIP_BUFF_ITEMS.includes(item.ITID)
			: item.type === ItemType.HEALING
	);
}
/** Bag items that can go on the loot list */
function lootBagItems() {
	return uniqueBag(item => !_state.lootlist.includes(item.ITID));
}

// ── Drawing ───────────────────────────────────────────────────────

function el(tag, className, text) {
	const node = document.createElement(tag);
	if (className) {
		node.className = className;
	}
	if (text !== undefined) {
		node.textContent = text;
	}
	return node;
}

function button(className, label, title) {
	const b = el('button', className, label);
	b.type = 'button';
	if (title) {
		b.title = title;
	}
	return b;
}

function makeSlot(list, index, id, extra) {
	const slot = el('div', 'slot' + (id ? '' : ' empty'));
	slot.dataset.list = list;
	slot.dataset.slot = index;
	if (_target.list === list && _target.slot === index) {
		slot.classList.add('target');
	}
	slot.appendChild(el('span', 'num', String(index + 1)));
	const icon = el('span', 'icon');
	slot.appendChild(icon);
	const text = el('span', 'text');
	if (id) {
		text.appendChild(el('span', 'name', itemName(id)));
		const sub = el('span', 'sub');
		const count = countOf(id);
		sub.appendChild(el('span', count ? 'have' : 'none', `in bag: ${count}`));
		text.appendChild(sub);
		if (extra) {
			text.appendChild(extra);
		}
		setItemIcon(icon, id);
	} else {
		text.appendChild(el('span', 'name', '(empty – click to fill)'));
	}
	slot.appendChild(text);
	const tools = el('span', 'tools');
	if (id) {
		tools.appendChild(button('remove', '✕', 'Remove'));
	}
	slot.appendChild(tools);
	return slot;
}

/** HP / SP lines: on the Hunt tab and the Potions tab */
function drawThresholds(root, kind) {
	const { pct } = _state[kind];
	const on = pct >= 0;
	const shown = on ? pct : kind === 'hp' ? 50 : 20;
	root.querySelectorAll(`.threshold[data-kind="${kind}"]`).forEach(line => {
		line.classList.toggle('off', !on);
		line.querySelector('.pot-on').checked = on;
		const range = line.querySelector('.pot-pct');
		range.value = shown;
		range.disabled = !on;
		line.querySelector('.pct').textContent = `${shown}%`;
	});
}

function drawPotions(root, kind) {
	drawThresholds(root, kind);
	const { items } = _state[kind];
	const slots = root.querySelector(`.slots[data-list="${kind}"]`);
	slots.innerHTML = '';
	for (let i = 0; i < _state.max.pots; i++) {
		slots.appendChild(makeSlot(kind, i, items[i]));
	}
	if (!items.length) {
		slots.firstChild.querySelector('.name').textContent = '(empty – best in bag)';
	}
}

function drawBuffs(root) {
	const slots = root.querySelector('.slots[data-list="buff"]');
	slots.innerHTML = '';
	const count = Math.min(_state.max.buffs, Math.max(BUFF_SLOTS, _state.buffs.length));
	for (let i = 0; i < count; i++) {
		const buff = _state.buffs[i];
		let select;
		if (buff) {
			select = el('select', 'interval');
			select.dataset.slot = i;
			BUFF_INTERVALS.forEach(([minutes, label]) => {
				const opt = el('option', '', label);
				opt.value = minutes;
				select.appendChild(opt);
			});
			if (!BUFF_INTERVALS.some(([m]) => m === buff.minutes)) {
				const opt = el('option', '', `Every ${buff.minutes} min`);
				opt.value = buff.minutes;
				select.appendChild(opt);
			}
			select.value = String(buff.minutes);
		}
		slots.appendChild(makeSlot('buff', i, buff && buff.id, select));
	}
}

/** Text for a number setting */
function valueText(key, v) {
	switch (key) {
		case 'idle':
			return `${v} s`;
		case 'fleehp':
		case 'fleesp':
		case 'sithp':
		case 'sitsp':
			return v ? `${v}%` : 'off';
		case 'avoidpc':
			return v ? `${v} cells` : 'off';
		case 'maxdeath':
			return v ? String(v) : 'no limit';
		case 'prun':
			return v ? `${v}+` : 'off';
		case 'lootrange':
			return `${v} cells`;
		case 'lootweight':
			return `${v}%`;
		default:
			return String(v);
	}
}

/** Every option control (checkboxes, selects, steppers) and the safety values */
function drawOptions(root) {
	root.querySelectorAll('input[type="checkbox"][data-opt]').forEach(box => {
		box.checked = !!_state.opt[box.dataset.opt];
	});
	root.querySelectorAll('select[data-opt]').forEach(select => {
		select.value = String(_state.opt[select.dataset.opt]);
	});
	root.querySelectorAll('.val[data-val]').forEach(node => {
		const key = node.dataset.val;
		const v = key in OPTS ? _state.opt[key] : _state[key];
		node.textContent = valueText(key, v);
		node.classList.toggle('off', !v);
	});

	const ret = root.querySelector('select.return');
	if (![...ret.options].some(o => o.value === String(_state.ret))) {
		const opt = el('option', '', `Every ${_state.ret} min`);
		opt.value = _state.ret;
		ret.appendChild(opt);
	}
	ret.value = String(_state.ret);
	root.querySelector('.keep-on').checked = !_state.logoutStop;
}

/** Monster cards: grid 'hunt' (everything but plants) or 'gather' (plants) */
function drawMobGrid(root, kind) {
	const grid = root.querySelector(`.mobgrid[data-grid="${kind}"]`);
	grid.innerHTML = '';
	const plants = kind === 'gather';
	const list = _state.maplist
		.filter(mob => !!(mob.flags & MOB_FLAG.PLANT) === plants)
		.sort((a, b) => a.lv - b.lv || a.id - b.id);

	list.forEach(mob => {
		const card = el('div', 'mob');
		card.dataset.id = mob.id;
		if (plants) {
			card.classList.toggle('picked', _state.gather.includes(mob.id));
		} else {
			const rule = _state.mobs.get(mob.id) || RULE.NONE;
			card.classList.toggle('hunt', rule === RULE.HUNT);
			card.classList.toggle('avoid', rule === RULE.AVOID);
		}
		const name = monsterName(mob);
		card.title = `${name} (#${mob.id}) – Lv ${mob.lv}, ${mob.count} on the map`;
		card.appendChild(el('div', 'name', name));
		const sub = el('div', 'sub', `Lv ${mob.lv} · ×${mob.count}`);
		if (mob.flags & MOB_FLAG.BOSS) {
			sub.appendChild(el('span', 'tag boss', 'Boss'));
		} else if (mob.flags & MOB_FLAG.AGGRESSIVE) {
			sub.appendChild(el('span', 'tag aggr', 'Aggr'));
		}
		card.appendChild(sub);
		grid.appendChild(card);
	});

	const note = root.querySelector(plants ? '.plantnote' : '.mobnote');
	if (!list.length) {
		note.textContent = plants ? 'No plants spawn on this map.' : 'No monsters spawn on this map.';
	} else if (plants) {
		note.textContent = _state.gather.length
			? `Gathers ${_state.gather.length} picked plant(s).`
			: 'Nothing picked: gathers every plant.';
	} else {
		const hunt = [..._state.mobs.values()].filter(r => r === RULE.HUNT).length;
		note.textContent = hunt
			? `Hunts only the ${hunt} green monster(s); fights back anything that attacks.`
			: 'Nothing picked: hunts every monster except the red ones.';
	}
}

function drawItemBag(box, items, page, label) {
	const pages = Math.max(1, Math.ceil(items.length / BAG_PAGE));
	const shown = Math.min(page, pages - 1);
	box.querySelector('.pageinfo').textContent = `${shown + 1} / ${pages}`;
	const grid = box.querySelector('.grid');
	grid.innerHTML = '';
	if (!items.length) {
		grid.appendChild(el('div', 'empty-bag', label));
		return shown;
	}
	items.slice(shown * BAG_PAGE, (shown + 1) * BAG_PAGE).forEach(item => {
		const card = el('div', 'card');
		card.dataset.id = item.ITID;
		card.title = itemName(item.ITID);
		const icon = el('span', 'icon');
		setItemIcon(icon, item.ITID);
		card.appendChild(icon);
		const text = el('span', 'text');
		text.appendChild(el('div', 'name', itemName(item.ITID)));
		text.appendChild(el('div', 'sub', `${countOf(item.ITID)} (#${item.ITID})`));
		card.appendChild(text);
		grid.appendChild(card);
	});
	return shown;
}

function drawBag(root) {
	const box = root.querySelector('.bag');
	const label = { hp: 'HP potion', sp: 'SP potion', buff: 'buff item' }[_target.list];
	const hint = box.querySelector('.hint');
	hint.textContent = 'Bag → click to put in ';
	hint.appendChild(el('b', '', `${label} ${_target.slot + 1}`));
	_page = drawItemBag(
		box,
		bagItems(),
		_page,
		_target.list === 'buff' ? 'No usable buff items in your bag.' : 'No healing items in your bag.'
	);
}

function drawLoot(root) {
	const list = root.querySelector('.list.loot');
	list.innerHTML = '';
	_state.lootlist.forEach(id => {
		const row = el('div', 'skill');
		row.dataset.id = id;
		const icon = el('span', 'icon');
		setItemIcon(icon, id);
		row.appendChild(icon);
		row.appendChild(el('span', 'name', `${itemName(id)} (#${id})`));
		const tools = el('span', 'tools');
		tools.appendChild(button('del', '✕', 'Remove'));
		row.appendChild(tools);
		list.appendChild(row);
	});
	if (!_state.lootlist.length) {
		list.appendChild(el('div', 'note', 'The list is empty.'));
	}
	root.querySelector('.lootcount').textContent = `(${_state.lootlist.length} / ${MAX_RULES})`;
	root.querySelector('.lootnote').textContent = LOOT_NOTES[_state.opt.loot] || '';
	_lootPage = drawItemBag(root.querySelector('.lootbag'), lootBagItems(), _lootPage, 'Nothing else in your bag.');
}

function drawSkills(root) {
	const chosen = root.querySelector('.list.chosen');
	const known = root.querySelector('.list.known');
	chosen.innerHTML = '';
	known.innerHTML = '';
	const learned = learnedSkills();
	const maxLv = id => {
		const sk = learned.find(s => s.SKID === id);
		return sk ? sk.level : 0;
	};

	_state.skills.forEach((s, i) => {
		const row = el('div', 'skill');
		row.dataset.index = i;
		const icon = el('span', 'icon');
		setSkillIcon(icon, s.id);
		row.appendChild(icon);
		row.appendChild(el('span', 'name', `${i + 1}. ${skillName(s.id)}`));
		const tools = el('span', 'tools');
		const lv = el('select', 'level');
		const top = Math.max(maxLv(s.id), s.lv);
		for (let l = top; l >= 1; l--) {
			const opt = el('option', '', `Lv ${l}`);
			opt.value = l;
			lv.appendChild(opt);
		}
		lv.value = String(s.lv);
		tools.appendChild(lv);
		tools.appendChild(button('up', '▲', 'Use earlier'));
		tools.appendChild(button('down', '▼', 'Use later'));
		tools.appendChild(button('del', '✕', 'Remove'));
		row.appendChild(tools);
		chosen.appendChild(row);
	});
	if (!_state.skills.length) {
		chosen.appendChild(el('div', 'note', 'No skills: the AI uses normal attacks.'));
	}

	const available = learned.filter(sk => !_state.skills.some(s => s.id === sk.SKID));
	available.forEach(sk => {
		const row = el('div', 'skill');
		row.dataset.id = sk.SKID;
		row.title = 'Add to the AI';
		const icon = el('span', 'icon');
		setSkillIcon(icon, sk.SKID);
		row.appendChild(icon);
		row.appendChild(el('span', 'name', skillName(sk.SKID)));
		row.appendChild(el('span', 'tools', `Lv ${sk.level}`));
		known.appendChild(row);
	});
	if (!available.length) {
		known.appendChild(
			el('div', 'note', learned.length ? 'Every skill is in the AI list.' : 'No active skills learned.')
		);
	}
}

function drawTabs(root) {
	root.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === _tab));
	root.querySelectorAll('.page').forEach(page => {
		page.style.display = page.dataset.page === _tab ? '' : 'none';
	});
}

function drawFooter(root) {
	const running = _state.mode !== 'none';
	root.querySelector('#AIControl').classList.toggle('running', running);
	const mode = running ? _state.mode : _preferences.mode;
	root.querySelectorAll('.mode').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
	root.querySelector('.modenote').textContent = MODE_NOTES[mode] || '';
	root.querySelector('.modelabel').textContent = `Mode: ${mode.charAt(0).toUpperCase()}${mode.slice(1)}`;
	root.querySelector('.deaths').textContent = running && _state.deaths ? `Deaths: ${_state.deaths}` : '';
	const start = root.querySelector('.start');
	start.textContent = running ? 'STOP' : 'START';
	start.classList.toggle('running', running);

	const status = root.querySelector('.titlebar .status');
	status.textContent = running ? `Running: ${_state.mode}` : 'Stopped';
	status.classList.toggle('on', running);
	root.querySelector('.titlebar .where').textContent = _state.map ? `– ${_state.map}` : '';
}

/** Redraw everything from the last settings */
AIControl.refresh = function refresh() {
	if (!this.__loaded) {
		return;
	}
	const root = this.getRoot();
	drawTabs(root);
	drawMobGrid(root, 'hunt');
	drawMobGrid(root, 'gather');
	drawPotions(root, 'hp');
	drawPotions(root, 'sp');
	drawBuffs(root);
	drawBag(root);
	drawSkills(root);
	drawOptions(root);
	drawLoot(root);
	drawFooter(root);
};

// ── Events ────────────────────────────────────────────────────────

/** Put a bag item in the selected slot */
function placeItem(id) {
	if (_target.list === 'buff') {
		const list = _state.buffs.filter(b => b.id !== id);
		const at = Math.min(_target.slot, list.length);
		const old = _state.buffs[_target.slot];
		list.splice(at, old && old.id !== id ? 1 : 0, { id, minutes: old ? old.minutes : 0 });
		_state.buffs = list.slice(0, _state.max.buffs);
		_target.slot = Math.min(_target.slot + 1, BUFF_SLOTS - 1);
		sendBuffs();
	} else {
		const kind = _target.list;
		const items = _state[kind].items.filter(i => i !== id);
		const at = Math.min(_target.slot, items.length);
		const replacing = _state[kind].items[_target.slot] !== undefined && _state[kind].items[_target.slot] !== id;
		items.splice(at, replacing ? 1 : 0, id);
		_state[kind].items = items.slice(0, _state.max.pots);
		if (_state[kind].pct < 0) {
			_state[kind].pct = kind === 'hp' ? 50 : 20;
		}
		_target.slot = Math.min(_target.slot + 1, _state.max.pots - 1);
		sendPotions(kind);
	}
	AIControl.refresh();
}

/** Add an item to the loot list */
function addLoot(id) {
	if (!(id > 0) || _state.lootlist.includes(id) || _state.lootlist.length >= MAX_RULES) {
		return;
	}
	_state.lootlist.push(id);
	sendLoot();
	drawLoot(AIControl.getRoot());
}

/** Hunt grid: normal → hunt → avoid → normal */
function cycleMob(id) {
	const rule = _state.mobs.get(id) || RULE.NONE;
	const next = rule === RULE.NONE ? RULE.HUNT : rule === RULE.HUNT ? RULE.AVOID : RULE.NONE;
	if (next === RULE.NONE) {
		_state.mobs.delete(id);
	} else if (rule === RULE.NONE && _state.mobs.size >= MAX_RULES) {
		return;
	} else {
		_state.mobs.set(id, next);
	}
	sendMobs();
	drawMobGrid(AIControl.getRoot(), 'hunt');
}

function togglePlant(id) {
	if (_state.gather.includes(id)) {
		_state.gather = _state.gather.filter(g => g !== id);
	} else if (_state.gather.length < MAX_RULES) {
		_state.gather.push(id);
	} else {
		return;
	}
	sendGather();
	drawMobGrid(AIControl.getRoot(), 'gather');
}

function onClick(event) {
	const root = AIControl.getRoot();
	const t = event.target;

	if (t.closest('.titlebar .close')) {
		AIControl.toggle(false);
		return;
	}
	const tab = t.closest('.tab') || t.closest('[data-goto]');
	if (tab) {
		_tab = tab.dataset.tab || tab.dataset.goto;
		drawTabs(root);
		return;
	}

	const mob = t.closest('.mob');
	if (mob) {
		const id = parseInt(mob.dataset.id, 10);
		if (mob.closest('.mobgrid').dataset.grid === 'gather') {
			togglePlant(id);
		} else {
			cycleMob(id);
		}
		return;
	}

	// Slots: remove, or choose where the next bag item goes
	const slot = t.closest('.slot');
	if (slot) {
		const list = slot.dataset.list;
		const index = parseInt(slot.dataset.slot, 10);
		if (t.closest('.remove')) {
			if (list === 'buff') {
				_state.buffs.splice(index, 1);
				sendBuffs();
			} else {
				_state[list].items.splice(index, 1);
				sendPotions(list);
			}
		} else if (t.closest('select')) {
			return;
		}
		_target.list = list;
		_target.slot =
			list === 'buff' ? Math.min(index, _state.buffs.length) : Math.min(index, _state[list].items.length);
		_page = 0;
		AIControl.refresh();
		return;
	}

	// Bags
	const lootbag = t.closest('.lootbag');
	if (lootbag) {
		const card = t.closest('.card');
		if (card) {
			addLoot(parseInt(card.dataset.id, 10));
		} else if (t.closest('.prev')) {
			_lootPage = Math.max(0, _lootPage - 1);
			drawLoot(root);
		} else if (t.closest('.next')) {
			_lootPage += 1;
			drawLoot(root);
		}
		return;
	}
	const card = t.closest('.bag .card');
	if (card) {
		placeItem(parseInt(card.dataset.id, 10));
		return;
	}
	if (t.closest('.bag .prev')) {
		_page = Math.max(0, _page - 1);
		drawBag(root);
		return;
	}
	if (t.closest('.bag .next')) {
		_page += 1;
		drawBag(root);
		return;
	}

	// Loot list
	if (t.closest('.loot-add')) {
		const input = root.querySelector('.loot-id');
		addLoot(parseInt(input.value, 10));
		input.value = '';
		return;
	}
	const lootRow = t.closest('.list.loot .skill');
	if (lootRow && t.closest('.del')) {
		const id = parseInt(lootRow.dataset.id, 10);
		_state.lootlist = _state.lootlist.filter(i => i !== id);
		sendLoot();
		drawLoot(root);
		return;
	}

	// Number steppers: safety fields or options
	const step = t.closest('.step');
	if (step) {
		const delta = parseInt(step.dataset.step, 10);
		if (step.dataset.opt) {
			const key = step.dataset.opt;
			const [, min, max] = OPTS[key];
			_state.opt[key] = Math.min(max, Math.max(min, _state.opt[key] + delta));
			sendOpt(key);
		} else {
			const field = step.dataset.field;
			if (field === 'idle') {
				_state.idle = Math.min(120, Math.max(5, _state.idle + delta));
			} else {
				_state[field] = Math.min(90, Math.max(0, _state[field] + delta));
			}
			sendSafety();
		}
		drawOptions(root);
		return;
	}

	// Skills
	const known = t.closest('.list.known .skill');
	if (known) {
		if (_state.skills.length >= _state.max.skills) {
			return;
		}
		const id = parseInt(known.dataset.id, 10);
		const sk = learnedSkills().find(s => s.SKID === id);
		_state.skills.push({ id, lv: sk ? sk.level : 1 });
		sendSkills();
		drawSkills(root);
		return;
	}
	const chosen = t.closest('.list.chosen .skill');
	if (chosen && t.closest('button')) {
		const i = parseInt(chosen.dataset.index, 10);
		const list = _state.skills;
		if (t.closest('.del')) {
			list.splice(i, 1);
		} else if (t.closest('.up') && i > 0) {
			[list[i - 1], list[i]] = [list[i], list[i - 1]];
		} else if (t.closest('.down') && i < list.length - 1) {
			[list[i + 1], list[i]] = [list[i], list[i + 1]];
		} else {
			return;
		}
		sendSkills();
		drawSkills(root);
		return;
	}

	// Mode, map, start / stop
	const mode = t.closest('.mode');
	if (mode) {
		_preferences.mode = mode.dataset.mode;
		_preferences.save();
		drawFooter(root);
		return;
	}
	if (t.closest('.choose-map')) {
		send('map');
		return;
	}
	if (t.closest('.start')) {
		if (_state.mode !== 'none') {
			send('stop');
		} else {
			send(`start ${_preferences.mode} ${root.querySelector('.keep-on').checked ? 0 : 1}`);
		}
	}
}

function onChange(event) {
	const root = AIControl.getRoot();
	const t = event.target;

	if (t.dataset.opt) {
		const key = t.dataset.opt;
		const [, min, max] = OPTS[key];
		const value = t.type === 'checkbox' ? (t.checked ? 1 : 0) : parseInt(t.value, 10) || 0;
		_state.opt[key] = Math.min(max, Math.max(min, value));
		sendOpt(key);
		drawOptions(root);
		drawLoot(root);
		return;
	}
	if (t.classList.contains('pot-on')) {
		const kind = t.dataset.kind;
		_state[kind].pct = t.checked ? (kind === 'hp' ? 50 : 20) : -1;
		sendPotions(kind);
		drawThresholds(root, kind);
		return;
	}
	if (t.classList.contains('pot-pct')) {
		const kind = t.dataset.kind;
		_state[kind].pct = parseInt(t.value, 10);
		sendPotions(kind);
		drawThresholds(root, kind);
		return;
	}
	if (t.classList.contains('interval')) {
		const buff = _state.buffs[parseInt(t.dataset.slot, 10)];
		if (buff) {
			buff.minutes = parseInt(t.value, 10) || 0;
			sendBuffs();
		}
		return;
	}
	if (t.classList.contains('return')) {
		_state.ret = parseInt(t.value, 10) || 0;
		send(`return ${_state.ret}`);
		return;
	}
	if (t.classList.contains('level')) {
		const row = t.closest('.skill');
		const s = _state.skills[parseInt(row.dataset.index, 10)];
		if (s) {
			s.lv = parseInt(t.value, 10) || 1;
			sendSkills();
		}
		return;
	}
	if (t.classList.contains('keep-on')) {
		_state.logoutStop = t.checked ? 0 : 1;
	}
}

function onInput(event) {
	const t = event.target;
	if (t.classList.contains('pot-pct')) {
		t.closest('.threshold').querySelector('.pct').textContent = `${t.value}%`;
	}
}

function onKeyDown(event) {
	// Typing an item id: keep the keys away from the game's shortcuts
	if (event.target.classList.contains('loot-id')) {
		event.stopImmediatePropagation();
		if (event.key === 'Enter') {
			AIControl.getRoot().querySelector('.loot-add').click();
		}
	}
}

AIControl.init = function init() {
	const root = this.getRoot();
	const box = root.querySelector('#AIControl');
	box.addEventListener('click', onClick);
	box.addEventListener('change', onChange);
	box.addEventListener('input', onInput);
	box.addEventListener('keydown', onKeyDown);
	// Keep clicks on controls from starting a drag or reaching the game
	box.querySelectorAll('.page, footer, .tabs').forEach(part => {
		part.addEventListener('mousedown', event => event.stopImmediatePropagation());
	});
	this.draggable('.titlebar');
	this.__loaded = true;
};

AIControl.onAppend = function onAppend() {
	this._host.style.display = _open ? '' : 'none';
	if (_open) {
		this.refresh();
	}
	this._host.style.top = Math.min(Math.max(0, _preferences.y), Math.max(0, Renderer.height - 200)) + 'px';
	this._host.style.left = Math.min(Math.max(0, _preferences.x), Math.max(0, Renderer.width - 300)) + 'px';
};

AIControl.onRemove = function onRemove() {
	_preferences.y = parseInt(this._host.style.top, 10) || 0;
	_preferences.x = parseInt(this._host.style.left, 10) || 0;
	_preferences.save();
};

/**
 * Show or hide the window; showing asks the server for the settings
 *
 * @param {boolean} [show] force a state
 */
AIControl.toggle = function toggle(show) {
	if (!this.isSupported()) {
		this._host.style.display = 'none';
		_open = false;
		return;
	}
	const visible = this._host.style.display !== 'none';
	const want = show === undefined ? !visible : show;
	_open = want;
	if (want) {
		this._host.style.display = '';
		this.refresh();
		this.focus();
		if (!visible) {
			send('get');
		}
	} else {
		this._host.style.display = 'none';
	}
};

AIControl.onShortCut = function onShortCut(key) {
	switch (key.cmd) {
		case 'TOGGLE':
			this.toggle();
			break;
	}
};

/**
 * Settings from the server (PACKET.ZC.AI_STATE)
 *
 * @param {object} pkt - { open, text }
 */
AIControl.onState = function onState(pkt) {
	this.parseState(pkt.text);
	if (pkt.open) {
		_open = true;
		this._host.style.display = '';
		this.focus();
	}
	this.refresh();
};

export default UIManager.addComponent(AIControl);
