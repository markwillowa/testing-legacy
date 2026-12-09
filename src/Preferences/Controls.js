/**
 * Preferences/Controls.js
 *
 * Control user preferences
 *
 * This file is part of ROBrowser, (http://www.robrowser.com/).
 *
 * @author Vincent Thibault
 */

import Preferences from 'Core/Preferences.js';

/**
 * Export
 */
export default Preferences.get(
	'Controls',
	{
		noctrl: true,
		noshift: false,
		snap: false,
		itemsnap: false,
		// "/q1": a right-click on the map uses the skill on the F9 hotkey.
		q1: false,
		// "/q2": the mouse wheel uses the F7 (up) and F8 (down) hotkey skills
		// instead of zooming.
		q2: false,
		/* Joystick */
		attackTargetMode: 0,
		joyQuick: 0,
		joyDeadline: 0.1,
		joyDisableVirtualMouse: false,
		joyAutoHide: false,
		joyReverseStick: false,
		joySense: 25.0
	},
	1.0
);
