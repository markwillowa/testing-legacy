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
window.ROConfigBase = {
	type: 'FRAME',
	application: 'ONLINE',
	development: true,
	// UI theme for the entry screens: 'sugarplum' (pastel candy) or 'classic' (stock look)
	theme: 'sugarplum',
	// Game files (GRF) come from the testing-client server that serves this page (same origin).
	remoteClient: window.location.origin + '/',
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
			// Built-in proxy of testing-client: ws(s)://<this host>/ws/<host>:<port>
			socketProxy: (window.location.protocol === 'https:' ? 'wss://' : 'ws://') + window.location.host + '/ws',
			// Ignore the public/private IPs that char/map send back and keep using 127.0.0.1 via the proxy.
			forceUseAddress: true,
			adminList: [2000000]
		}
	],
	packetDump: false,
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
	enableCheckAttendance: false,
	enableDmgSuffix: false,
	enableHomunAutoFeed: false,
	enableMapName: false,
	FirstPersonCamera: false,
	grfList: null,
	hashFiles: [],
	loadLua: false,
	onReady: null,
	plugins: {},
	registrationweb: '',
	saveFiles: true,
	ThirdPersonCamera: false,
	transitionDuration: 500
};
