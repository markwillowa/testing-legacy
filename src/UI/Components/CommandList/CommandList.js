/**
 * UI/Components/CommandList/CommandList.js
 *
 * Command list window (Alt+Y): on/off switches for the toggle slash commands
 * (/notrade, /noctrl, /notalkmsg, /fog, /sound, /bgm, ...).
 *
 * Each row runs the real slash command, so the window, the chat command and
 * the saved preference can never disagree.
 *
 * This file is part of ROBrowser, (http://www.robrowser.com/).
 */

import Preferences from 'Core/Preferences.js';
import ControlPreferences from 'Preferences/Controls.js';
import UIPreferences from 'Preferences/UI.js';
import AudioPreferences from 'Preferences/Audio.js';
import MapPreferences from 'Preferences/Map.js';
import CameraPreferences from 'Preferences/Camera.js';
import ProcessCommand from 'Controls/ProcessCommand.js';
import ChatBox from 'UI/Components/ChatBox/ChatBox.js';
import Renderer from 'Renderer/Renderer.js';
import UIManager from 'UI/UIManager.js';
import GUIComponent from 'UI/GUIComponent.js';
import 'UI/Elements/Elements.js';
import htmlText from './CommandList.html?raw';
import cssText from './CommandList.css?raw';

const CommandList = new GUIComponent('CommandList', cssText);

CommandList.render = () => htmlText;

CommandList.mouseMode = GUIComponent.MouseMode.STOP;

const _preferences = Preferences.get('CommandList', { x: 200, y: 120, show: false }, 1.0);

/**
 * ON/OFF tab, in display order (filled left to right, two per row, matching the
 * official Alt+Y window: /notrade /noshift, /noctrl /skillfail, ...).
 * `state` reads the preference the command flips; the description shows as a
 * tooltip. A command this client does not register is skipped by the
 * isEnabled() filter.
 */
CommandList.commands = [
	{ cmd: 'notrade', label: 'Decline all trade requests', state: () => UIPreferences.notrade },
	{ cmd: 'noshift', label: 'Support skills without Shift', state: () => ControlPreferences.noshift },
	{ cmd: 'noctrl', label: 'Attack without holding Ctrl', state: () => ControlPreferences.noctrl },
	{ cmd: 'skillfail', label: 'Hide skill failure messages', state: () => UIPreferences.skillfail },
	{ cmd: 'notalkmsg', label: 'Hide chat room talk in chat window', state: () => UIPreferences.notalkmsg },
	{ cmd: 'notalkmsg2', label: 'Hide public and guild chat in chat window', state: () => UIPreferences.notalkmsg2 },
	{ cmd: 'showname', label: 'Bold name font', state: () => MapPreferences.showname },
	{ cmd: 'fog', label: 'Fog', state: () => MapPreferences.fog },
	{ cmd: 'aura', label: 'Simplified level 99 aura', state: () => MapPreferences.aura > 1 },
	{ cmd: 'aura2', label: 'Level 99 aura off', state: () => MapPreferences.aura === 0 },
	{ cmd: 'window', label: 'Window snapping', state: () => UIPreferences.windowmagnet },
	{ cmd: 'miss', label: 'Show "miss"', state: () => MapPreferences.miss },
	{ cmd: 'q1', label: 'Right-click uses the F9 hotkey skill', state: () => ControlPreferences.q1 },
	{ cmd: 'q2', label: 'Mouse wheel uses the F7/F8 hotkey skills', state: () => ControlPreferences.q2 },
	{ cmd: 'effect', label: 'Skill effects', state: () => MapPreferences.effect },
	{ cmd: 'bgm', label: 'Background music', state: () => AudioPreferences.BGM.play },
	{ cmd: 'sound', label: 'Sound effects', state: () => AudioPreferences.Sound.play },
	{ cmd: 'mineffect', label: 'Minimized effects', state: () => MapPreferences.mineffect },
	{ cmd: 'lightmap', label: 'Lightmap', state: () => MapPreferences.lightmap },
	{ cmd: 'li', label: 'Friend/guild login messages', state: () => UIPreferences.li },
	{ cmd: 'snap', label: 'Cursor snaps to targets', state: () => ControlPreferences.snap },
	{ cmd: 'itemsnap', label: 'Cursor snaps to items', state: () => ControlPreferences.itemsnap },
	{ cmd: 'camera', label: 'Smooth camera', state: () => CameraPreferences.smooth }
];

/**
 * EXE tab: one-shot commands that need no argument.
 */
CommandList.exeCommands = [
	'stand',
	'bangbang',
	'bingbing',
	'who',
	'memo',
	'q',
	'leave',
	'exall',
	'inall',
	'hoai',
	'merai',
	'alchemist',
	'blacksmith',
	'taekwon'
];

function makeItem(cmd, title, badgeText) {
	const item = document.createElement('div');
	item.className = 'item';
	item.dataset.cmd = cmd;
	item.title = title || '';
	item.innerHTML = '<span class="badge"></span><span class="name"></span>';
	item.querySelector('.badge').textContent = badgeText;
	item.querySelector('.name').textContent = '/' + cmd;
	item.addEventListener('mousedown', event => event.stopImmediatePropagation());
	item.addEventListener('click', event => {
		event.preventDefault();
		ProcessCommand.processCommand.call(ChatBox, cmd);
		CommandList.refresh();
	});
	return item;
}

CommandList.init = function init() {
	const root = this.getRoot();
	const toggleGrid = root.querySelector('.grid.toggle');
	const exeGrid = root.querySelector('.grid.exe');

	CommandList.commands
		.filter(entry => ProcessCommand.isEnabled(entry.cmd))
		.forEach(entry => toggleGrid.appendChild(makeItem(entry.cmd, entry.label, 'OFF')));

	CommandList.exeCommands
		.filter(cmd => ProcessCommand.isEnabled(cmd))
		.forEach(cmd => exeGrid.appendChild(makeItem(cmd, '', 'EXE')));

	root.querySelectorAll('.tab').forEach(tab => {
		tab.addEventListener('mousedown', event => event.stopImmediatePropagation());
		tab.addEventListener('click', () => {
			root.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t === tab));
			toggleGrid.style.display = tab.dataset.tab === 'toggle' ? '' : 'none';
			exeGrid.style.display = tab.dataset.tab === 'exe' ? '' : 'none';
		});
	});

	root.querySelectorAll('.base').forEach(btn => {
		btn.addEventListener('mousedown', event => event.stopImmediatePropagation());
	});
	root.querySelector('.close').addEventListener('click', () => {
		this._host.style.display = 'none';
	});

	this.draggable('.titlebar');
};

CommandList.onAppend = function onAppend() {
	if (!_preferences.show) {
		this._host.style.display = 'none';
	}

	this._host.style.top = Math.min(Math.max(0, _preferences.y), Renderer.height - this._host.offsetHeight) + 'px';
	this._host.style.left = Math.min(Math.max(0, _preferences.x), Renderer.width - this._host.offsetWidth) + 'px';

	this.refresh();
};

CommandList.onRemove = function onRemove() {
	_preferences.show = this._host.style.display !== 'none';
	_preferences.y = parseInt(this._host.style.top, 10) || 0;
	_preferences.x = parseInt(this._host.style.left, 10) || 0;
	_preferences.save();
};

/**
 * Sync every checkbox with its preference (also catches changes typed in chat).
 */
CommandList.refresh = function refresh() {
	const byCmd = {};
	CommandList.commands.forEach(entry => {
		byCmd[entry.cmd] = entry;
	});

	this.getRoot()
		.querySelectorAll('.grid.toggle .item')
		.forEach(item => {
			const on = !!byCmd[item.dataset.cmd].state();
			item.classList.toggle('on', on);
			item.querySelector('.badge').textContent = on ? 'ON' : 'OFF';
		});
};

CommandList.onShortCut = function onShortCut(key) {
	switch (key.cmd) {
		case 'TOGGLE':
			if (this._host.style.display === 'none') {
				this._host.style.display = '';
				this.refresh();
				this.focus();
			} else {
				this._host.style.display = 'none';
			}
			break;
	}
};

export default UIManager.addComponent(CommandList);
