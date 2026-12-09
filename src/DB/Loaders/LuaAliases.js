import Configs from 'Core/Configs.js';

/**
 * ROConfig.systemFiles: custom names for System tables, like WARP's Custom*Lub patches.
 * Keys are the stock names without extension, values the file to load instead, e.g.
 *   systemFiles: { 'System/itemInfo': 'System/iteminfo_EN.lua', 'System/Towninfo': 'System/Towninfo_EN.lub' }
 * Matching ignores case and / vs \\.
 *
 * @param {string} basePath stock path, with or without .lub/.lua
 * @return {string|null} the configured replacement, or null
 */
export function getSystemOverride(basePath) {
	const map = Configs.get('systemFiles', null);
	if (!map || typeof map !== 'object') return null;
	const norm = p => String(p).replace(/\\/g, '/').replace(/\.(lub|lua)$/i, '').toLowerCase();
	const wanted = norm(basePath);
	for (const key of Object.keys(map)) {
		if (norm(key) === wanted && map[key]) {
			// Normalise the folder name: the loader only recognises "System/" as already prefixed
			return String(map[key])
				.replace(/\\/g, '/')
				.replace(/^system\//i, 'System/');
		}
	}
	return null;
}

/**
 * A fixed System path, or its ROConfig.systemFiles replacement.
 * @param {string} path
 * @return {string}
 */
export function resolveSystemFile(path) {
	return getSystemOverride(path) || path;
}

export function getSystemAliases(basePath) {
	const override = getSystemOverride(basePath);
	basePath = basePath.replace(/\.(lub|lua)$/i, ''); // Prevents extension been passed

	const suffixes = ['', '_true', '_sak', '_Sakray']; // Priority order
	const extensions = ['.lub', '.lua'];
	const fileList = [];

	for (let s = 0; s < suffixes.length; s++) {
		for (let e = 0; e < extensions.length; e++) {
			fileList.push(basePath + suffixes[s] + extensions[e]);
		}
	}
	if (override) {
		// Configured name first; with no extension, try both
		const extra = /\.(lub|lua)$/i.test(override) ? [override] : [override + '.lub', override + '.lua'];
		fileList.unshift(...extra);
	}
	return fileList;
}

export function tryLoadLuaAliases(rFunc, files, callBack, onEnd, loadAll = false) {
	const totalFiles = files.length;
	if (totalFiles === 0) {
		if (typeof onEnd === 'function') {
			onEnd();
		}
		return;
	}

	let finishedCount = 0;
	let failedCount = 0;
	const trackedOnEnd = isSuccess => {
		finishedCount++;
		if (!isSuccess) {
			failedCount++;
		}

		if (finishedCount === totalFiles || (isSuccess && !loadAll)) {
			if (failedCount === totalFiles) {
				console.error(
					`[tryLoadLuaAliases] ERROR: All ${totalFiles} tryes to find ${files[0]} failed. Verify your ${files[0]} filename.`
				);
			}
			if (typeof onEnd === 'function') {
				// true when no file of the list could be loaded, so callers can fall back
				onEnd(failedCount === totalFiles);
			}
		}
	};

	function tryNext(index) {
		if (index >= totalFiles) {
			return;
		}

		if (
			files[index].indexOf('System/') !== 0 &&
			files[index].indexOf('SystemEN/') !== 0 &&
			files[index].indexOf('System\\') !== 0 &&
			files[index].indexOf('SystemEN\\') !== 0
		) {
			files[index] = 'System/' + files[index];
		}

		rFunc(files[index], callBack, isSuccess => {
			trackedOnEnd(isSuccess); //await last lua parsing
			if ((isSuccess && loadAll) || !isSuccess) {
				tryNext(index + 1);
			}
		});
	}
	tryNext(0);
}
