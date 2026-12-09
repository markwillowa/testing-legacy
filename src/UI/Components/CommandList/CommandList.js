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
 * The toggles, in display order. `state` reads the preference the command flips.
 */
CommandList.commands = [
	{ cmd: 'notrade', label: 'Decline all trade requests', state: () => UIPreferences.notrade },
	{ cmd: 'notalkmsg', label: 'Hide chat room talk in chat window', state: () => UIPreferences.notalkmsg },
	{ cmd: 'noctrl', label: 'Attack without holding Ctrl', state: () => ControlPreferences.noctrl },
	{ cmd: 'noshift', label: 'Support skills without Shift', state: () => ControlPreferences.noshift },
	{ cmd: 'snap', label: 'Cursor snaps to targets', state: () => ControlPreferences.snap },
	{ cmd: 'itemsnap', label: 'Cursor snaps to items', state: () => ControlPreferences.itemsnap },
	{ cmd: 'li', label: 'Friend/guild login messages', state: () => UIPreferences.li },
	{ cmd: 'window', label: 'Window snapping', state: () => UIPreferences.windowmagnet },
	{ cmd: 'sound', label: 'Sound effects', state: () => AudioPreferences.Sound.play },
	{ cmd: 'bgm', label: 'Background music', state: () => AudioPreferences.BGM.play },
	{ cmd: 'effect', label: 'Skill effects', state: () => MapPreferences.effect },
	{ cmd: 'mineffect', label: 'Minimized effects', state: () => MapPreferences.mineffect },
	{ cmd: 'miss', label: 'Show "miss"', state: () => MapPreferences.miss },
	{ cmd: 'fog', label: 'Fog', state: () => MapPreferences.fog },
	{ cmd: 'lightmap', label: 'Lightmap', state: () => MapPreferences.lightmap },
	{ cmd: 'showname', label: 'Bold name font', state: () => MapPreferences.showname },
	{ cmd: 'camera', label: 'Smooth camera', state: () => CameraPreferences.smooth }
];

CommandList.init = function init() {
	const root = this.getRoot();
	const list = root.querySelector('.list');

	CommandList.commands
		.filter(entry => ProcessCommand.isEnabled(entry.cmd))
		.forEach(entry => {
			const row = document.createElement('tr');
			row.dataset.cmd = entry.cmd;
			row.innerHTML = '<td><input type="checkbox" /></td>' + '<td class="cmd"></td>' + '<td class="desc"></td>';
			row.querySelector('.cmd').textContent = '/' + entry.cmd;
			row.querySelector('.desc').textContent = entry.label;
			row.addEventListener('mousedown', event => event.stopImmediatePropagation());
			row.addEventListener('click', event => {
				event.preventDefault();
				ProcessCommand.processCommand.call(ChatBox, entry.cmd);
				CommandList.refresh();
			});
			list.appendChild(row);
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
		.querySelectorAll('.list tr')
		.forEach(row => {
			const entry = byCmd[row.dataset.cmd];
			row.querySelector('input').checked = !!entry.state();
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
