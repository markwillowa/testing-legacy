/**
 * UI/Components/AIControl/AIControl.js
 *
 * AI Control window (Alt+B, or the AI Control item): sets up this server's Auto AI.
 * Tabs: Hunt (every monster on the map, 8 at a time, quick potion lines), Skills (with Normal
 * Attack), Potions (HP / SP lists, buying more, buff items), Bot (mode, map, teleport, going
 * home, recovery), Roam (activities and chat lines), PvP (arenas), Loot.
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
// Gather was replaced by Roam
if (_preferences.mode === 'gather') {
	_preferences.mode = 'roam';
}

/** Buff item slots shown (the server keeps up to 8) */
const BUFF_SLOTS = 5;
/** Bag cards per page */
const BAG_PAGE = 8;
/** Monster cards per page on the Hunt tab */
const MOB_PAGE = 8;
/** Most loot list items (same as the server) */
const MAX_LOOT = 20;
/** Most monster rules (same as the server) */
const MAX_RULES = 40;
/** Roam chat lines and their length (same as the server) */
const MAX_CHAT = 10;
const CHAT_LEN = 60;
/** Skill list entry for a normal attack */
const NORMAL_ATTACK = 0;
/** Teleport skill, Fly Wing, Butterfly Wing */
const AL_TELEPORT = 26;
const FLY_WING = 601;
const BUTTERFLY_WING = 602;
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
const MOB_FLAG = { BOSS: 1, AGGRESSIVE: 2, PLANT: 4, MVP: 8 };
const RACES = ['Formless', 'Undead', 'Brute', 'Plant', 'Insect', 'Fish', 'Demon', 'Demi-Human', 'Angel', 'Dragon'];
const ELEMENTS = ['Neutral', 'Water', 'Earth', 'Fire', 'Wind', 'Poison', 'Holy', 'Shadow', 'Ghost', 'Undead'];
const SIZES = ['Small', 'Medium', 'Large'];

/** Window options: [default, min, max], as on the server (ai_opt_info) */
const OPTS = {
	loot: [1, 0, 4],
	lootcards: [0, 0, 1],
	lootrange: [14, 1, 14],
	lootweight: [90, 50, 90],
	ondeath: [0, 0, 1],
	maxdeath: [0, 0, 99],
	sithp: [0, 0, 90],
	sitsp: [0, 0, 90],
	nopots: [0, 0, 2],
	overweight: [0, 0, 2],
	home: [0, 0, 4],
	buyhp: [0, 0, 500],
	buysp: [0, 0, 500],
	avoidboss: [0, 0, 1],
	avoidpc: [0, 0, 15],
	pparty: [1, 0, 1],
	pguild: [1, 0, 1],
	pmobs: [0, 0, 1],
	pweak: [1, 0, 1],
	prun: [0, 0, 10],
	rfight: [1, 0, 1],
	rsit: [1, 0, 1],
	rchat: [0, 0, 1],
	rchatmin: [5, 1, 60],
	remote: [1, 0, 1],
	rnpc: [1, 0, 1],
	rmaps: [0, 0, 1],
	hpget: [0, 0, 3],
	spget: [0, 0, 3],
	flyget: [0, 0, 3],
	bwingget: [0, 0, 3],
	ammoget: [0, 0, 3],
	buyfly: [0, 0, 200],
	buybwing: [0, 0, 50],
	buyammo: [500, 0, 5000]
};

/** Supplies the server refills: key in the supply= line, the player's "from" option, label */
const SUPPLIES = [
	['hp', 'hpget', 'HP potions'],
	['sp', 'spget', 'SP potions'],
	['flywing', 'flyget', 'Fly Wings'],
	['butterflywing', 'bwingget', 'Butterfly Wings'],
	['ammo', 'ammoget', 'Arrows / bullets']
];

const MODE_NOTES = {
	roam: 'Walks around like a player: sits, chats, looks at NPCs. Never hunts: only fights back when attacked (Roam tab).',
	hunt: 'Hunts the monsters picked on the Hunt tab (or all), uses your skills and loots.',
	pvp: 'Goes into the PvP arena picked on the PvP tab and fights players there.'
};

const LOOT_NOTES = [
	'The AI picks up nothing.',
	'The AI picks up everything it can reach.',
	'The AI picks up only the items on the list.',
	'The AI picks up everything except the items on the list.',
	'The AI picks up cards only.'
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
	huntmap: '',
	listmap: '', // whose monsters maplist holds (the hunt map); older servers: the current map
	errand: '',
	where: '',
	pvpmap: '',
	canwarp: 0,
	cango: 0,
	savemap: '',
	skills: [], // { id, lv } (id 0 = normal attack)
	buffs: [], // { id, minutes }
	hp: { pct: 50, items: [] },
	sp: { pct: 20, items: [] },
	ret: 0,
	idle: 15,
	fleehp: 0,
	fleesp: 0,
	max: { skills: 10, buffs: 8, pots: 4 },
	opt: defaultOpts(),
	mobs: new Map(), // mob id -> RULE
	lootlist: [], // item ids
	roamchat: [], // chat lines
	deaths: 0,
	maplist: [], // { id, lv, count, flags, alive, hp, race, element, elementLv, size, baseExp, jobExp, name }
	fields: [], // { name, spawns }
	arenas: [], // { name, users }
	pvpnpc: null, // "name@map", '' (none found) or null (not sent: @warp)
	storagecmd: '', // storage command the player may use ('' = walks to a Kafra)
	supply: {}, // key -> { from: ['storage','shop'], shops: [...] } as the GM set it
	ammo: { id: 0, uses: false } // ammunition in use, weapon shoots it
};

/** Where a click on a bag item goes: list 'hp' | 'sp' | 'buff', slot index */
const _target = { list: 'hp', slot: 0 };
let _page = 0;
let _lootPage = 0;
let _mobPage = 0;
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
					.filter(p => p[0] >= 0 && !Number.isNaN(p[0]))
			: [];
	const ids = list =>
		list
			? list
					.split(',')
					.map(n => parseInt(n, 10))
					.filter(n => n > 0)
			: [];
	const num = v => parseInt(v, 10) || 0;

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
					_state.mode = value === 'gather' ? 'roam' : value || 'none';
					break;
				case 'logoutstop':
					_state.logoutStop = num(value);
					break;
				case 'map':
				case 'listmap':
				case 'huntmap':
				case 'errand':
				case 'where':
				case 'pvpmap':
				case 'savemap':
					_state[key] = value;
					break;
				case 'canwarp':
				case 'cango':
					_state[key] = num(value);
					break;
				case 'pvpnpc':
					_state.pvpnpc = value;
					break;
				case 'skills':
					_state.skills = pairs(value)
						.filter(([id, lv]) => id === NORMAL_ATTACK || lv > 0)
						.map(([id, lv]) => ({ id, lv: lv || 1 }));
					break;
				case 'buffs':
					_state.buffs = pairs(value)
						.filter(([id]) => id > 0)
						.map(([id, minutes]) => ({ id, minutes: minutes || 0 }));
					break;
				case 'hp':
				case 'sp': {
					const [pct, list] = value.split('|');
					_state[key] = { pct: parseInt(pct, 10), items: ids(list) };
					break;
				}
				case 'return':
					_state.ret = num(value);
					break;
				case 'idle':
				case 'fleehp':
				case 'fleesp':
				case 'deaths':
					_state[key] = num(value);
					break;
				case 'max': {
					const [skills, buffs, pots] = value.split(',').map(n => parseInt(n, 10));
					_state.max = { skills: skills || 10, buffs: buffs || 8, pots: pots || 4 };
					break;
				}
				case 'opt':
					value.split(',').forEach(part => {
						const [name, v] = part.split(':');
						if (name in OPTS && v !== undefined) {
							_state.opt[name] = num(v);
						}
					});
					break;
				case 'mobs':
					_state.mobs = new Map(
						pairs(value).filter(([id, rule]) => id > 0 && (rule === RULE.HUNT || rule === RULE.AVOID))
					);
					break;
				case 'lootlist':
					_state.lootlist = ids(value);
					break;
				case 'roamchat':
					_state.roamchat = value ? value.split('|').filter(Boolean) : [];
					break;
				case 'fields':
					_state.fields = value
						? value.split(';').map(part => {
								const [name, spawns] = part.split(',');
								return { name, spawns: num(spawns) };
							})
						: [];
					break;
				case 'arenas':
					_state.arenas = value
						? value.split(';').map(part => {
								const [name, users] = part.split(',');
								return { name, users: num(users) };
							})
						: [];
					break;
				case 'storagecmd':
					_state.storagecmd = value;
					break;
				case 'supply':
					_state.supply = {};
					value.split(';').forEach(part => {
						const colon = part.indexOf(':');
						if (colon < 0) {
							return;
						}
						const [from, shops] = part.slice(colon + 1).split('|');
						_state.supply[part.slice(0, colon)] = {
							from: from ? from.split(',').filter(Boolean) : [],
							shops: shops ? shops.split(',').filter(Boolean) : []
						};
					});
					break;
				case 'ammo': {
					const [id, uses] = value.split(',');
					_state.ammo = { id: num(id), uses: num(uses) === 1 };
					break;
				}
				case 'maplist':
					_state.maplist = [];
					_state.pvpnpc = null;
					break;
				case 'mob': {
					// id,level,spawned,flags,alive,hp,race,element,element lv,size,base exp,job exp,name
					// (older servers: id,level,count,flags,name). The name may hold commas.
					const parts = value.split(',');
					const id = parseInt(parts[0], 10);
					if (!(id > 0)) {
						break;
					}
					const full = parts.length >= 13;
					_state.maplist.push({
						id,
						lv: num(parts[1]),
						count: num(parts[2]),
						flags: num(parts[3]),
						alive: full ? num(parts[4]) : -1,
						hp: full ? num(parts[5]) : 0,
						race: full ? num(parts[6]) : -1,
						element: full ? num(parts[7]) : -1,
						elementLv: full ? num(parts[8]) : 0,
						size: full ? num(parts[9]) : -1,
						baseExp: full ? num(parts[10]) : 0,
						jobExp: full ? num(parts[11]) : 0,
						name: parts.slice(full ? 12 : 4).join(',')
					});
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
function sendLoot() {
	send('lootlist ' + (_state.lootlist.length ? _state.lootlist.join(',') : '-'));
}
function sendChat() {
	send('roamchat ' + (_state.roamchat.length ? _state.roamchat.join('|') : '-'));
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
	if (id === NORMAL_ATTACK) {
		return 'Normal Attack';
	}
	return (SkillInfo[id] && SkillInfo[id].SkillName) || DB.getSkillName(id) || `Skill #${id}`;
}
function setSkillIcon(node, id) {
	if (id === NORMAL_ATTACK) {
		node.classList.add('attack');
		return;
	}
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
/** Readable map name ("Prontera Field 8 (prt_fild08)") */
function mapLabel(name) {
	const nice = typeof DB.getMapName === 'function' ? DB.getMapName(`${name}.gat`, '') : '';
	return nice && nice !== name ? `${nice} (${name})` : name;
}
/** Learned skills the AI can use (not passive) */
function learnedSkills() {
	const list = typeof SkillList.getSkills === 'function' ? SkillList.getSkills() : [];
	return list.filter(sk => sk.level > 0 && sk.type);
}
function skillLevel(id) {
	const list = typeof SkillList.getSkills === 'function' ? SkillList.getSkills() : [];
	const sk = list.find(s => s.SKID === id);
	return sk ? sk.level : 0;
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
		slot.title = itemName(id);
	} else {
		text.appendChild(el('span', 'name', 'Empty'));
		text.appendChild(el('span', 'sub', 'Click, then pick from the bag'));
		slot.title = 'Click this slot, then click an item in the bag below';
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
		slots.firstChild.querySelector('.name').textContent = 'Best one in the bag';
	}
	root.querySelectorAll('.potrange').forEach(node => {
		node.textContent = `(1 → ${_state.max.pots})`;
	});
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
		case 'rchatmin':
			return `${v} min`;
		default:
			return String(v);
	}
}

/** Puts a value in a select, adding an option for it when the list has none */
function setSelect(select, value) {
	const v = String(value);
	if (![...select.options].some(o => o.value === v)) {
		const opt = el('option', '', v);
		opt.value = v;
		select.appendChild(opt);
	}
	select.value = v;
}

/** Shop rule as text */
function shopText(rule) {
	if (rule === 'savepoint') {
		return 'save point town';
	}
	if (rule === 'all') {
		return 'any shop';
	}
	return rule;
}

/** Potions tab: how each supply gets refilled, from the GM settings and the player's pick */
function drawSupplies(root) {
	const lines = [];
	SUPPLIES.forEach(([key, getOpt, label]) => {
		const gm = _state.supply[key];
		if (!gm) {
			return; // older server
		}
		const pick = _state.opt[getOpt];
		const from = gm.from.filter(
			src => pick === 0 || (pick === 1 && src === 'storage') || (pick === 2 && src === 'shop')
		);
		let text;
		if (pick === 3) {
			text = 'never refilled';
		} else if (!gm.from.length) {
			text = 'not refilled on this server';
		} else if (!from.length) {
			text = 'the GM does not allow that way here';
		} else {
			text = from
				.map(src =>
					src === 'storage'
						? _state.storagecmd
							? `storage (@${_state.storagecmd}, on the spot)`
							: 'storage (at a Kafra)'
						: `shop (${(gm.shops.length ? gm.shops : ['all']).map(shopText).join(', ')})`
				)
				.join(', then ');
		}
		lines.push(`${label}: ${text}`);
	});
	const note = root.querySelector('.buynote');
	note.textContent = lines.length
		? `When one runs out the AI refills it up to the amount set: ${lines.join('. ')}.`
		: 'Buying: when none of the potions is left, the AI goes to the nearest shop that sells one and comes back.';
	const info = root.querySelector('.ammoinfo');
	info.textContent = _state.ammo.id
		? `(${itemName(_state.ammo.id)}: ${countOf(_state.ammo.id)})`
		: _state.ammo.uses
			? '(equip arrows / bullets once so the AI knows which)'
			: '';
}

/** Every option control (checkboxes, selects, steppers) and the safety values */
function drawOptions(root) {
	root.querySelectorAll('input[type="checkbox"][data-opt]').forEach(box => {
		box.checked = !!_state.opt[box.dataset.opt];
	});
	root.querySelectorAll('select[data-opt]').forEach(select => {
		setSelect(select, _state.opt[select.dataset.opt]);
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
	root.querySelector('select.logout').value = String(_state.logoutStop ? 1 : 0);
}

/** Bot tab notes: map choice, teleport, going home, weight */
function drawBotNotes(root) {
	// Map to hunt / roam on
	const where = root.querySelector('select.where');
	where.innerHTML = '';
	const here = el('option', '', `Where I start it${_state.map ? ` (now ${_state.map})` : ''}`);
	here.value = '';
	where.appendChild(here);
	const groups = [
		['Fields', f => /fild|^mjolnir_/.test(f.name)],
		['Dungeons & others', f => !/fild|^mjolnir_/.test(f.name)]
	];
	groups.forEach(([label, test]) => {
		const list = _state.fields.filter(test);
		if (!list.length) {
			return;
		}
		const group = el('optgroup');
		group.label = label;
		list.forEach(f => {
			const opt = el('option', '', mapLabel(f.name));
			opt.value = f.name;
			group.appendChild(opt);
		});
		where.appendChild(group);
	});
	if (_state.where && ![...where.options].some(o => o.value === _state.where)) {
		const opt = el('option', '', _state.where);
		opt.value = _state.where;
		where.appendChild(opt);
	}
	where.value = _state.where;
	root.querySelector('.wherenote').textContent = !_state.where
		? 'Plays on the map you are on when you press START.'
		: _state.canwarp
			? `You have @warp: the AI warps to ${_state.where}.`
			: `No @warp: the AI walks to ${_state.where} through the portals.`;

	drawItemNotes(root);
}

/** Bot tab notes that count items: teleport, going home, weight */
function drawItemNotes(root) {
	// Teleport: skill or Fly Wings
	const tpLv = skillLevel(AL_TELEPORT);
	const fly = countOf(FLY_WING);
	const tp = root.querySelector('.tpnote');
	tp.textContent =
		tpLv > 0
			? `Teleports with the Teleport skill (Lv ${tpLv}).`
			: fly > 0
				? `Teleports with Fly Wings (${fly} in the bag).`
				: 'Cannot teleport: needs the Teleport skill or Fly Wings. The AI walks instead.';
	tp.classList.toggle('warn', !(tpLv > 0 || fly > 0));

	// Going home
	const ways = [];
	if (_state.cango) {
		ways.push(_state.canwarp ? '@warp' : '@go');
	}
	const wings = countOf(BUTTERFLY_WING);
	if (wings) {
		ways.push(`Butterfly Wing ×${wings}`);
	}
	if (tpLv >= 2) {
		ways.push('Teleport Lv 2');
	}
	ways.push('walking');
	root.querySelector('.homenote').textContent =
		`Save point: ${_state.savemap || '?'}. Can use: ${ways.join(', ')}.` +
		(_state.opt.home === 0 ? ' The first one that works is used.' : '');

	root.querySelector('.weightnote').textContent =
		_state.opt.overweight === 2
			? _state.storagecmd
				? `At ${_state.opt.lootweight}% weight it stores the loot right where it is with @${_state.storagecmd} (not equipped, favorite or usable items).`
				: `Goes to the nearest Kafra at ${_state.opt.lootweight}% weight, stores loot (not equipped, favorite or usable items) and comes back.`
			: 'At 90% weight (it cannot attack any more).';
}

/** Hunt tab: every monster on the map, 8 per page */
function drawMobGrid(root) {
	const grid = root.querySelector('.mobgrid');
	grid.innerHTML = '';
	const list = _state.maplist.slice().sort((a, b) => a.lv - b.lv || a.id - b.id);
	const pages = Math.max(1, Math.ceil(list.length / MOB_PAGE));
	_mobPage = Math.min(Math.max(0, _mobPage), pages - 1);
	const box = root.querySelector('.box.mobs');
	box.querySelector('.pageinfo').textContent = `${_mobPage + 1} / ${pages}`;
	box.querySelector('.prev').disabled = _mobPage === 0;
	box.querySelector('.next').disabled = _mobPage >= pages - 1;
	const listMap = _state.listmap || _state.map;
	box.querySelector('.maptitle').textContent = listMap
		? `Monsters on ${listMap} (${list.length})`
		: 'Monsters on this map';

	list.slice(_mobPage * MOB_PAGE, (_mobPage + 1) * MOB_PAGE).forEach(mob => {
		const card = el('div', 'mob');
		card.dataset.id = mob.id;
		const rule = _state.mobs.get(mob.id) || RULE.NONE;
		card.classList.toggle('hunt', rule === RULE.HUNT);
		card.classList.toggle('avoid', rule === RULE.AVOID);
		const name = monsterName(mob);

		const head = el('div', 'name', name);
		card.appendChild(head);
		const tags = el('div', 'tags');
		tags.appendChild(el('span', 'lv', `Lv ${mob.lv}`));
		if (mob.flags & MOB_FLAG.MVP) {
			tags.appendChild(el('span', 'tag boss', 'MVP'));
		} else if (mob.flags & MOB_FLAG.BOSS) {
			tags.appendChild(el('span', 'tag boss', 'Boss'));
		}
		if (mob.flags & MOB_FLAG.AGGRESSIVE) {
			tags.appendChild(el('span', 'tag aggr', 'Aggr'));
		}
		if (mob.flags & MOB_FLAG.PLANT) {
			tags.appendChild(el('span', 'tag plant', 'Plant'));
		}
		card.appendChild(tags);

		const lines = [];
		if (mob.hp) {
			lines.push(`HP ${mob.hp.toLocaleString()}`);
		}
		if (mob.race >= 0) {
			lines.push(
				[
					RACES[mob.race] || '?',
					`${ELEMENTS[mob.element] || '?'} ${mob.elementLv || ''}`.trim(),
					SIZES[mob.size] || '?'
				].join(' · ')
			);
		}
		if (mob.baseExp || mob.jobExp) {
			lines.push(`EXP ${mob.baseExp.toLocaleString()} / ${mob.jobExp.toLocaleString()}`);
		}
		const count =
			mob.alive >= 0
				? `${mob.alive} alive${mob.count ? ` / ${mob.count} spawn` : ' (event)'}`
				: `×${mob.count} on the map`;
		lines.push(count);
		lines.forEach(text => card.appendChild(el('div', 'sub', text)));
		card.title = `${name} (#${mob.id})\n${lines.join('\n')}`;
		grid.appendChild(card);
	});

	const note = root.querySelector('.mobnote');
	if (!list.length) {
		note.textContent = 'No monsters on this map right now.';
	} else {
		const hunt = [..._state.mobs.values()].filter(r => r === RULE.HUNT).length;
		note.textContent = hunt
			? `Hunts only the ${hunt} green monster(s); fights back anything that attacks.`
			: 'Nothing picked: hunts every monster except the red ones (plants only when green).';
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
	root.querySelector('.lootcount').textContent = `(${_state.lootlist.length} / ${MAX_LOOT})`;
	let note = LOOT_NOTES[_state.opt.loot] || '';
	if (_state.opt.lootcards && _state.opt.loot !== 4 && _state.opt.loot !== 1) {
		note += ' Cards are always picked up.';
	}
	root.querySelector('.lootnote').textContent = note;
	_lootPage = drawItemBag(root.querySelector('.lootbag'), lootBagItems(), _lootPage, 'Nothing else in your bag.');
}

function skillRow(id, title) {
	const row = el('div', 'skill');
	row.dataset.id = id;
	if (title) {
		row.title = title;
	}
	const icon = el('span', 'icon');
	setSkillIcon(icon, id);
	row.appendChild(icon);
	return row;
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
		const row = skillRow(s.id);
		row.dataset.index = i;
		row.appendChild(el('span', 'name', `${i + 1}. ${skillName(s.id)}`));
		const tools = el('span', 'tools');
		if (s.id !== NORMAL_ATTACK) {
			const lv = el('select', 'level');
			const top = Math.max(maxLv(s.id), s.lv);
			for (let l = top; l >= 1; l--) {
				const opt = el('option', '', `Lv ${l}`);
				opt.value = l;
				lv.appendChild(opt);
			}
			lv.value = String(s.lv);
			tools.appendChild(lv);
		}
		tools.appendChild(button('up', '▲', 'Use earlier'));
		tools.appendChild(button('down', '▼', 'Use later'));
		tools.appendChild(button('del', '✕', 'Remove'));
		row.appendChild(tools);
		chosen.appendChild(row);
	});
	if (!_state.skills.length) {
		chosen.appendChild(el('div', 'note', 'No skills: the AI uses normal attacks.'));
	}

	const hasAttack = _state.skills.some(s => s.id === NORMAL_ATTACK);
	if (!hasAttack) {
		const row = skillRow(NORMAL_ATTACK, 'Add to the AI');
		row.appendChild(el('span', 'name', 'Normal Attack'));
		row.appendChild(el('span', 'tools', 'always'));
		known.appendChild(row);
	}
	const available = learned.filter(sk => !_state.skills.some(s => s.id === sk.SKID));
	available.forEach(sk => {
		const row = skillRow(sk.SKID, 'Add to the AI');
		row.appendChild(el('span', 'name', skillName(sk.SKID)));
		row.appendChild(el('span', 'tools', `Lv ${sk.level}`));
		known.appendChild(row);
	});
	if (!available.length && hasAttack) {
		known.appendChild(
			el('div', 'note', learned.length ? 'Every skill is in the AI list.' : 'No active skills learned.')
		);
	}

	root.querySelector('.skillnote').textContent = !_state.skills.length
		? ''
		: hasAttack
			? 'Takes turns down the list: each skill once, then one normal attack swing, and so on.'
			: 'Skills first, in this order; normal attacks only when no skill can be used (no SP, cooldown). Add Normal Attack to mix them in.';
}

function drawRoam(root) {
	const list = root.querySelector('.list.chat');
	list.innerHTML = '';
	_state.roamchat.forEach((line, i) => {
		const row = el('div', 'skill');
		row.dataset.index = i;
		row.appendChild(el('span', 'icon chaticon', '“'));
		row.appendChild(el('span', 'name', line));
		const tools = el('span', 'tools');
		tools.appendChild(button('del', '✕', 'Remove'));
		row.appendChild(tools);
		list.appendChild(row);
	});
	if (!_state.roamchat.length) {
		list.appendChild(el('div', 'note', 'No chat lines.'));
	}
	root.querySelector('.chatcount').textContent = `(${_state.roamchat.length} / ${MAX_CHAT})`;
}

function drawPvp(root) {
	const list = root.querySelector('.list.arenas');
	list.innerHTML = '';
	const any = el('div', 'skill arena' + (!_state.pvpmap ? ' picked' : ''));
	any.dataset.map = '';
	any.appendChild(el('span', 'icon pvpicon', '⚔'));
	any.appendChild(el('span', 'name', 'First arena found'));
	list.appendChild(any);
	_state.arenas.forEach(a => {
		const row = el('div', 'skill arena' + (_state.pvpmap === a.name ? ' picked' : ''));
		row.dataset.map = a.name;
		row.appendChild(el('span', 'icon pvpicon', '⚔'));
		row.appendChild(el('span', 'name', mapLabel(a.name)));
		row.appendChild(el('span', 'tools', `${a.users} in`));
		list.appendChild(row);
	});
	if (!_state.arenas.length) {
		list.appendChild(el('div', 'note', 'This server has no PvP arena.'));
	}

	const note = root.querySelector('.pvpnote');
	if (_state.canwarp) {
		note.textContent = 'You have @warp: the AI warps into the arena.';
	} else if (_state.pvpnpc) {
		const [name, map] = _state.pvpnpc.split('@');
		note.textContent = `No @warp: the AI walks to ${name} (${map}) and enters from there.`;
	} else {
		note.textContent = 'No @warp and no PvP NPC found: start it on a PvP map.';
	}
	note.classList.toggle('warn', !_state.canwarp && !_state.pvpnpc);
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
	root.querySelector('.errand').textContent = running && _state.errand ? _state.errand : '';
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
	drawMobGrid(root);
	drawPotions(root, 'hp');
	drawPotions(root, 'sp');
	drawBuffs(root);
	drawSupplies(root);
	drawBag(root);
	drawSkills(root);
	drawOptions(root);
	drawBotNotes(root);
	drawRoam(root);
	drawPvp(root);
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
	if (!(id > 0) || _state.lootlist.includes(id) || _state.lootlist.length >= MAX_LOOT) {
		return;
	}
	_state.lootlist.push(id);
	sendLoot();
	drawLoot(AIControl.getRoot());
}

/** Add a roam chat line */
function addChat(text) {
	const line = String(text || '')
		.replace(/[|,\r\n]/g, ' ')
		.trim()
		.slice(0, CHAT_LEN);
	if (!line || _state.roamchat.includes(line) || _state.roamchat.length >= MAX_CHAT) {
		return;
	}
	_state.roamchat.push(line);
	sendChat();
	drawRoam(AIControl.getRoot());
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
	drawMobGrid(AIControl.getRoot());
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

	// Hunt: monster cards and their pages
	const mob = t.closest('.mob');
	if (mob) {
		cycleMob(parseInt(mob.dataset.id, 10));
		return;
	}
	if (t.closest('.box.mobs .prev')) {
		_mobPage -= 1;
		drawMobGrid(root);
		return;
	}
	if (t.closest('.box.mobs .next')) {
		_mobPage += 1;
		drawMobGrid(root);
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

	// Roam chat lines
	if (t.closest('.chat-add')) {
		const input = root.querySelector('.chat-line');
		addChat(input.value);
		input.value = '';
		return;
	}
	const chatRow = t.closest('.list.chat .skill');
	if (chatRow && t.closest('.del')) {
		_state.roamchat.splice(parseInt(chatRow.dataset.index, 10), 1);
		sendChat();
		drawRoam(root);
		return;
	}

	// PvP arena
	const arena = t.closest('.list.arenas .arena');
	if (arena) {
		_state.pvpmap = arena.dataset.map;
		send(`pvpmap ${_state.pvpmap || '-'}`);
		drawPvp(root);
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
		_state.skills.push({ id, lv: id === NORMAL_ATTACK ? 1 : sk ? sk.level : 1 });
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

	// Mode, start / stop
	const mode = t.closest('.mode');
	if (mode) {
		_preferences.mode = mode.dataset.mode;
		_preferences.save();
		// Running: switch the AI to this mode now (roam only fights back, hunt hunts...)
		if (_state.mode !== 'none' && _state.mode !== _preferences.mode) {
			send(`mode ${_preferences.mode}`);
		}
		drawFooter(root);
		return;
	}
	if (t.closest('.start')) {
		if (_state.mode !== 'none') {
			send('stop');
		} else {
			send(`start ${_preferences.mode} ${_state.logoutStop ? 1 : 0}`);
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
		// "Buy more" needs an amount: 50 unless one is set on the Potions tab
		if (key === 'nopots' && value === 2 && !_state.opt.buyhp) {
			_state.opt.buyhp = 50;
			sendOpt('buyhp');
		}
		drawOptions(root);
		drawBotNotes(root);
		drawSupplies(root);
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
	if (t.classList.contains('where')) {
		_state.where = t.value;
		send(`where ${_state.where || '-'}`);
		drawBotNotes(root);
		return;
	}
	if (t.classList.contains('logout')) {
		// Sent with START (and kept by the server as the last choice)
		_state.logoutStop = t.value === '1' ? 1 : 0;
		return;
	}
	if (t.classList.contains('level')) {
		const row = t.closest('.skill');
		const s = _state.skills[parseInt(row.dataset.index, 10)];
		if (s) {
			s.lv = parseInt(t.value, 10) || 1;
			sendSkills();
		}
	}
}

function onInput(event) {
	const t = event.target;
	if (t.classList.contains('pot-pct')) {
		t.closest('.threshold').querySelector('.pct').textContent = `${t.value}%`;
	}
}

function onKeyDown(event) {
	// Typing an item id or a chat line: keep the keys away from the game's shortcuts
	const t = event.target;
	if (t.classList.contains('loot-id') || t.classList.contains('chat-line')) {
		event.stopImmediatePropagation();
		if (event.key === 'Enter') {
			AIControl.getRoot()
				.querySelector(t.classList.contains('loot-id') ? '.loot-add' : '.chat-add')
				.click();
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

/**
 * The bag changes without telling this window: after a map change the server sends the
 * inventory again only after the window is back (so every count read 0), and potions, wings
 * and loot come and go while the AI plays. Redraw the parts that count items when it changes.
 */
const BAG_WATCH_MS = 700;
let _bagWatch = null;
let _bagKey = '';
function bagKey() {
	return inventoryList()
		.map(item => `${item.ITID}:${item.count || 1}`)
		.join(',');
}
function watchBag() {
	if (!_open || !AIControl.__loaded) {
		return;
	}
	const key = bagKey();
	if (key === _bagKey) {
		return;
	}
	_bagKey = key;
	const root = AIControl.getRoot();
	drawPotions(root, 'hp');
	drawPotions(root, 'sp');
	drawBuffs(root);
	drawSupplies(root);
	drawBag(root);
	drawItemNotes(root);
}

/** Redraw the item counts now if the bag changed (also runs every BAG_WATCH_MS while shown) */
AIControl.checkBag = watchBag;

AIControl.onAppend = function onAppend() {
	this._host.style.display = _open ? '' : 'none';
	if (_open) {
		this.refresh();
	}
	_bagKey = bagKey();
	if (_bagWatch === null) {
		_bagWatch = setInterval(watchBag, BAG_WATCH_MS);
	}
	this._host.style.top = Math.min(Math.max(0, _preferences.y), Math.max(0, Renderer.height - 200)) + 'px';
	this._host.style.left = Math.min(Math.max(0, _preferences.x), Math.max(0, Renderer.width - 300)) + 'px';
};

AIControl.onRemove = function onRemove() {
	if (_bagWatch !== null) {
		clearInterval(_bagWatch);
		_bagWatch = null;
	}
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
