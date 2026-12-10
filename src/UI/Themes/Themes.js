/**
 * UI/Themes/Themes.js
 *
 * Optional visual themes layered on top of the stock UI.
 *
 * A theme is a set of extra stylesheets keyed by GUIComponent name. GUIComponent appends the
 * matching sheet after the component's own CSS, so a theme only restyles the windows it lists and
 * every other window keeps the original look. Only the entry screens are themed: windows that
 * also show up in game (message boxes, NPC dialogs...) keep the stock look so the game is unchanged. Turn a theme on with `theme: 'frost'` or `theme: 'sugarplum'` in
 * ROConfig (applications/pwa/Config.js); leave it unset or 'classic' for the stock UI.
 *
 * This file is part of ROBrowser, (http://www.robrowser.com/).
 */

import Configs from 'Core/Configs.js';

import SugarplumBase from './Sugarplum/base.css?raw';
import SugarplumIntro from './Sugarplum/Intro.css?raw';
import SugarplumWinList from './Sugarplum/WinList.css?raw';
import SugarplumCharCreate from './Sugarplum/CharCreate.css?raw';

import FrostBase from './Frost/base.css?raw';
import FrostWinLogin from './Frost/WinLogin.css?raw';
import FrostCharSelect from './Frost/CharSelect.css?raw';
import FrostCharCreate from './Frost/CharCreate.css?raw';
import FrostWinPopup from './Frost/WinPopup.css?raw';

/**
 * Registered themes: fonts to load in the page, a base sheet shared by every themed window, and
 * one sheet per component name.
 */
const THEMES = {
	sugarplum: {
		fonts: 'https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;600;700;800&family=Nunito:wght@400;600;700;800&display=swap',
		base: SugarplumBase,
		components: {
			Intro: SugarplumIntro,
			WinList: SugarplumWinList,
			CharCreatev4: SugarplumCharCreate
		}
	},
	// Icy white panels and steel blue title bars, system fonts only (nothing downloaded)
	frost: {
		fonts: null,
		base: FrostBase,
		components: {
			WinLoginV2: FrostWinLogin,
			CharSelectV4: FrostCharSelect,
			CharCreatev4: FrostCharCreate,
			// Message boxes, here and in game (WinMSG, WinError and WinPrompt are its clones)
			WinPopup: FrostWinPopup
		}
	}
};

let _fontsLoaded = false;

/**
 * @return {object|null} the active theme, or null for the stock UI
 */
function getActiveTheme() {
	const name = String(Configs.get('theme', '') || '').toLowerCase();
	return THEMES[name] || null;
}

/**
 * Fonts declared inside a shadow root are ignored by browsers, so load them in the document.
 * @param {object} theme
 */
function ensureFonts(theme) {
	if (_fontsLoaded || !theme.fonts || typeof document === 'undefined') {
		return;
	}
	_fontsLoaded = true;
	if (document.querySelector(`link[href="${theme.fonts}"]`)) {
		return;
	}
	const link = document.createElement('link');
	link.rel = 'stylesheet';
	link.href = theme.fonts;
	document.head.appendChild(link);
}

/**
 * Theme CSS for one component.
 *
 * @param {string} componentName GUIComponent name
 * @return {string} CSS to append after the component's own CSS ('' when none)
 */
export function getThemeCSS(componentName) {
	const theme = getActiveTheme();
	const sheet = theme && theme.components[componentName];
	if (!sheet) {
		return '';
	}
	ensureFonts(theme);
	return theme.base + '\n' + sheet;
}

/**
 * @return {string} name of the active theme, or '' for the stock UI
 */
export function getActiveThemeName() {
	const theme = getActiveTheme();
	return theme ? String(Configs.get('theme')).toLowerCase() : '';
}

export default { getThemeCSS, getActiveThemeName };
