/**
 * ROBrowser Configuration - Default Settings
 *
 * This file contains default configuration values.
 * To override settings without modifying this file, create Config.local.js
 * with your custom values in window.ROConfigLocal.
 *
 * Example Config.local.js:
 *   window.ROConfigLocal = {
 *       servers: [{ display: 'My Server', address: '192.168.1.1', ... }],
 *       skipIntro: true
 *   };
 */
// Where testing-client serves this project: '/' locally, '/play/' behind AetherCP's Apache
// (https://myragnarokonline.site/play/applications/pwa/index.html).
var ROBasePath = window.location.pathname.split('/applications/')[0] + '/';

window.ROConfigBase = {
	type: 'FRAME',
	application: 'ONLINE',
	development: true,
	// UI theme: 'classic' draws every window from the GRF interface files.
	// 'frost' (colors from background.jpg: sky blue, cloud white, gold) restyles the launcher, login, character select and create, the in-game window frames, chat, NPC and Esc windows,
	// message boxes and the loading screens; 'sugarplum' (pastel candy) the intro, server list and
	// character creation. Windows a theme does not list keep the GRF look.
	theme: 'frost',
	// Screen background for the theme (launcher, login, character screens, loading). To change it,
	// replace applications/pwa/background.jpg with your own picture (jpg or png) under
	// the same name, or point this at another file. Absolute, because the game runs in an iframe.
	themeBackground: window.location.origin + ROBasePath + 'applications/pwa/background.jpg',
	// Game files (GRF) come from the testing-client server that serves this page (same origin).
	remoteClient: window.location.origin + ROBasePath,
	servers: [
		{
			display: 'My Ragnarok Online',
			desc: 'Pre-Renewal',
			// The WebSocket proxy runs on the same machine as rAthena, so it reaches
			// login/char/map on localhost (matches the proxy's default allowlist).
			address: '127.0.0.1',
			port: 6900,
			version: 25,
			langtype: 12,
			// Must match server/src/custom/defines_pre.hpp (PACKETVER 20200520, PRERE).
			packetver: 20200520,
			renewal: false,
			worldMapSettings: { episode: 12 },
			// Packet obfuscation is disabled in server/src/custom/defines_post.hpp.
			packetKeys: false,
			// Built-in proxy of testing-client: ws(s)://<this host><base path>ws/<host>:<port>
			socketProxy:
				(window.location.protocol === 'https:' ? 'wss://' : 'ws://') + window.location.host + ROBasePath + 'ws',
			// Ignore the public/private IPs that char/map send back and keep using 127.0.0.1 via the proxy.
			forceUseAddress: true,
			// Auto AI window (Alt+B, item 7350). Needs a map-server built with server/src/map/autoai.cpp:
			// an older map-server drops the connection on the window's packet (0x0cf0). Set to true
			// once the map-server is rebuilt and restarted.
			autoAI: false,
			adminList: [],
			// GM sprite for every rAthena account of group 99, listed by AetherCP (RO Legacy module).
			// Change the address if AetherCP moves (Admin > RO Legacy shows it).
			adminListUrl: 'https://myragnarokonline.site/play/gm-accounts.json'
		}
	],
	packetDump: false,
	// Log every packet sent/received to the browser console (debugging only; errors always show)
	logPackets: false,
	skipServerList: true,
	skipIntro: false,
	aura: {},
	autoLogin: [],
	BGMFileExtension: ['mp3'],
	calculateHash: false,
	CameraMaxZoomOut: 5,
	charBlockSize: 0,
	clientHash: null,
	clientVersionMode: 'PacketVer',
	disableConsole: false,
	enableAchievements: false,
	enableBank: false,
	enableCashShop: false,
	// No roulette icon next to the minimap
	enableRoulette: false,
	enableCheckAttendance: false,
	enableDmgSuffix: false,
	enableHomunAutoFeed: false,
	enableMapName: false,
	enableSignboard: false,
	FirstPersonCamera: false,
	grfList: null,
	hashFiles: [],
	// Lua/lub tables from the GRF (needed for the English tables in systemFiles below)
	loadLua: true,
	onReady: null,
	plugins: {},
	registrationweb: '',
	saveFiles: true,
	ThirdPersonCamera: false,
	transitionDuration: 500,

	// ── Same behaviour as the Windows client's WARP patches (2020-05-20bRagexe) ──
	// Party counter size. Must match rAthena MAX_PARTY (src/common/mmo.hpp, currently 12);
	// set 24 after recompiling rAthena with MAX_PARTY 24 (WARP CustomPartyLimit).
	maxPartyMembers: 12,
	// "current / needed" on the EXP bars (WARP ShowExpNumbers, $expTxtColor)
	showExpNumbers: true,
	expTextColor: '#777777',
	// No menu icon grid under the basic info window (windows still open with Alt+E, Alt+Q...)
	hideMenuButtons: true,
	// Esc closes NPC pictures (WARP CloseCutinOnEsc)
	closeCutinOnEsc: true,
	// No Adventurer's Agency button in the party window (WARP NoAdvAgencyInParty / HideNewButtons)
	hideAdventureAgency: true,
	// Guild name shown as [Guild] (WARP GuildBrackets)
	guildBrackets: true,
	// Monster HP bar [width, height] in pixels (WARP ResizeBossBar, $bossBarSize)
	bossBarSize: [80, 8],
	// Click-and-hold walk repeat and /follow repeat, in ms (WARP CustomWalkDelay, DecrAFDelay)
	walkDelay: 300,
	followDelay: 200,
	// English System tables (WARP Custom*Lub patches). Missing files fall back to the stock names.
	systemFiles: {
		'System/itemInfo': 'System/iteminfo_EN.lua',
		'System/achievement_list': 'System/achievement_list_EN.lub',
		'System/PetEvolutionCln': 'System/PetEvolutionCln_true_E.lub',
		'System/CheckAttendance': 'System/CheckAttendance_EN.lub',
		'System/Towninfo': 'System/Towninfo_EN.lub',
		'System/mapInfo': 'System/mapInfo_true_EN.lub',
		'System/OngoingQuestInfoList': 'System/OngoingQuestInfoList_True_EN',
		'System/PrivateAirplane': 'System/PrivateAirplane_T_EN.lub'
	}
};
