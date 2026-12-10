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
import FrostIntro from './Frost/Intro.css?raw';
import FrostInGame from './Frost/InGame.css?raw';
import FrostChatBox from './Frost/ChatBox.css?raw';
import FrostNpcBox from './Frost/NpcBox.css?raw';
import FrostNpcMenu from './Frost/NpcMenu.css?raw';
import FrostEscape from './Frost/Escape.css?raw';
import FrostBasicInfo from './Frost/BasicInfo.css?raw';
import FrostSkillList from './Frost/SkillList.css?raw';
import FrostShortCut from './Frost/ShortCut.css?raw';

/**
 * In-game windows that get Frost's shared frame (title bars, close / minimize buttons, footer
 * bars, stock text buttons). The sheet keys on GRF art file names, so a window it does not
 * fit is left as it is.
 */
const FROST_INGAME_WINDOWS = [
	'Announce', 'Bank', 'BasicInfoV0', 'BasicInfoV1', 'BasicInfoV3', 'BasicInfoV4',
	'BasicInfoV5', 'CaptchaAnswer', 'CaptchaPreview', 'CaptchaSelector', 'CaptchaUpload', 'CardIllustration',
	'CartDecoration', 'CartItems', 'CashShop', 'CashShopIcon', 'ChangeCart', 'ChatBox',
	'ChatBoxSettings', 'ChatRoom', 'ChatRoomCreate', 'CheckAttendance', 'Clan', 'CommandList',
	'ContextMenu', 'ConvertItems', 'Emoticons', 'Enchant', 'EnchantGrade', 'EntityRoom',
	'EquipmentV0', 'EquipmentV3', 'EquipmentV4', 'Escape', 'GraphicsOption', 'Guild',
	'GuildCompanion', 'HomunInformations', 'InputBox', 'InventoryV0', 'InventoryV1', 'InventoryV2',
	'InventoryV3', 'ItemCompare', 'ItemInfo', 'ItemListWindowSelection', 'ItemObtain', 'ItemPreview',
	'ItemReform', 'ItemSelection', 'LaphineSys', 'LaphineUpg', 'Mail', 'MakeArrowSelection',
	'MakeItemSelection', 'MakeModelMessage', 'MakeReadBook', 'MapName', 'MercenaryInformations', 'MiniMap',
	'MiniMapV2', 'Navigation', 'NpcBox', 'NpcMenu', 'NpcStore', 'PCGoldTimer',
	'PartyFriendsV0', 'PartyFriendsV1', 'PartyHelper', 'PartyMemberExternal', 'PetEvolution', 'PetInformations',
	'PlayerViewEquipV0', 'PlayerViewEquipV1', 'PlayerViewEquipV2', 'PrivateAirship', 'PvPCount', 'PvPTimer',
	'Quest', 'QuestHelper', 'QuestHelperV1', 'QuestV1', 'QuestWindow', 'ReadMail',
	'ReadRodex', 'Refine', 'RefineWeaponSelection', 'Reputation', 'Rodex', 'RodexIcon',
	'Roulette', 'Sense', 'ShortCut', 'ShortCutOption', 'ShortCuts', 'SkillDescription',
	'SkillList', 'SkillListV2', 'SkillTargetSelection', 'SlotMachine', 'SoundOption', 'Storage',
	'SwitchEquip', 'Trade', 'Vending', 'VendingModelMessage', 'VendingReport', 'VendingShop',
	'WhisperBox', 'WinStats', 'WinStatsV1', 'WinStatsV2', 'WorldMap', 'WriteRodex'
];

/**
 * @param {object} specific per-window sheets added after the shared frame
 * @return {object} component name -> sheet for every in-game window
 */
function frostInGameSheets(specific) {
	const sheets = {};
	for (const name of FROST_INGAME_WINDOWS) {
		sheets[name] = FrostInGame + '\n' + (specific[name] || '');
	}
	return sheets;
}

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
	// Colors follow the screen background (see Frost/base.css), system fonts only (nothing downloaded)
	frost: {
		fonts: null,
		base: FrostBase,
		// Login, launcher and loading screens: a picture stored in the client, not read from the GRF.
		// ROConfig.themeBackground replaces it; this default is relative to the game page
		// (applications/api/api.html). The color shows while it loads, or if the file is missing.
		background: '../pwa/background.jpg',
		backgroundColor: '#7fb6f5',
		// Loading bar drawn on the background while maps and game files load
		loadingBox: {
			font: '13px "Trebuchet MS", Tahoma, Verdana, sans-serif',
			title: 'Loading',
			edge: '#9cc3ee',
			fill: '#f0b23e'
		},
		components: {
			...frostInGameSheets({
				ChatBox: FrostChatBox,
				NpcBox: FrostNpcBox,
				NpcMenu: FrostNpcMenu,
				Escape: FrostEscape,
				BasicInfoV4: FrostBasicInfo,
				// Same markup with an AP gauge, under its own id
				BasicInfoV5: FrostBasicInfo.replaceAll('#BasicInfoV4', '#BasicInfoV5'),
				SkillListV2: FrostSkillList,
				ShortCut: FrostShortCut
			}),
			// Styles itself from the Frost tokens; listed so the tokens reach its shadow root
			AIControl: '/* Frost tokens for the AI Control window */',
			Intro: FrostIntro,
			WinLoginV2: FrostWinLogin,
			CharSelectV4: FrostCharSelect,
			CharCreatev4: FrostCharCreate,
			// Message boxes, here and in game (WinMSG, WinError, WinPrompt and the NPC deal window
			// are its clones); the shared frame labels their stock buttons (Buy, Sell...)
			WinPopup: FrostInGame + '\n' + FrostWinPopup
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
	// Sheets reach the screen background through var(--theme-background)
	const background = getThemeBackground();
	const vars = background
		? `:host { --theme-background: url("${background}"); --theme-background-color: ${theme.backgroundColor || 'black'}; }\n`
		: '';
	return vars + theme.base + '\n' + sheet;
}

/**
 * Screen background of the active theme, as an absolute image URL.
 * ROConfig.themeBackground (a path relative to the page, or a full URL) replaces the theme's own.
 *
 * @return {string|null} image URL, or null to use the GRF pictures
 */
export function getThemeBackground() {
	const theme = getActiveTheme();
	if (!theme || !theme.background) {
		return null;
	}
	const path = Configs.get('themeBackground', '') || theme.background;
	try {
		return new URL(path, document.baseURI).href;
	} catch {
		return path;
	}
}

/**
 * @return {string|null} color shown under the theme's screen background
 */
export function getThemeBackgroundColor() {
	const theme = getActiveTheme();
	return (theme && theme.background && theme.backgroundColor) || null;
}

/**
 * Loading box colors of the active theme.
 *
 * @return {object|null} colors and font, or null for the stock progress bar
 */
export function getThemeLoadingBox() {
	const theme = getActiveTheme();
	return (theme && theme.loadingBox) || null;
}

/**
 * @return {string} name of the active theme, or '' for the stock UI
 */
export function getActiveThemeName() {
	const theme = getActiveTheme();
	return theme ? String(Configs.get('theme')).toLowerCase() : '';
}

export default {
	getThemeCSS,
	getActiveThemeName,
	getThemeBackground,
	getThemeBackgroundColor,
	getThemeLoadingBox
};
