/**
 * Engine/RemoteAdminList.js
 *
 * GM sprite accounts from a URL, merged into Session.AdminList.
 */
import Session from 'Engine/SessionStorage.js';

/**
 * ROConfig.adminListUrl: extra GM account IDs (GM sprite) from a JSON URL, e.g. AetherCP's
 * /play/gm-accounts.json, which lists the rAthena accounts of group 99. Accepts
 * { account_ids: [...] } or a plain array; merged into the static adminList. A failure only
 * logs a warning: the static list still applies.
 *
 * @param {string|null} url
 */
export function loadRemoteAdminList(url) {
	if (!url || typeof fetch !== 'function') {
		return Promise.resolve();
	}
	return fetch(url, { credentials: 'omit', cache: 'no-cache' })
		.then(res => (res.ok ? res.json() : Promise.reject(new Error('HTTP ' + res.status))))
		.then(data => {
			const ids = Array.isArray(data) ? data : data && data.account_ids;
			if (!Array.isArray(ids)) return;
			ids.forEach(id => {
				const n = parseInt(id, 10);
				if (n > 0 && Session.AdminList.indexOf(n) === -1) {
					Session.AdminList.push(n);
				}
			});
		})
		.catch(err => console.warn('[LOGIN] Could not load the GM list from ' + url + ': ' + err.message));
}
