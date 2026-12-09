import { afterEach, describe, expect, it, vi } from 'vitest';
import Session from 'Engine/SessionStorage.js';
import { loadRemoteAdminList } from 'Engine/RemoteAdminList.js';

// GM sprite for every rAthena account of group 99: the list comes from AetherCP's
// /play/gm-accounts.json and is merged into the static adminList.

describe('Remote GM list', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		Session.AdminList = [];
	});

	it('merges the account IDs into the admin list without duplicates', async () => {
		Session.AdminList = [2000000];
		vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ account_ids: [2000001, '2000000', 0] }) })));

		await loadRemoteAdminList('http://cp.example/play/gm-accounts.json');

		expect(fetch).toHaveBeenCalledWith('http://cp.example/play/gm-accounts.json', expect.objectContaining({ credentials: 'omit' }));
		expect(Session.AdminList).toEqual([2000000, 2000001]);
	});

	it('keeps the static list when the URL fails', async () => {
		Session.AdminList = [2000000];
		vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 })));
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

		await loadRemoteAdminList('http://cp.example/play/gm-accounts.json');

		expect(Session.AdminList).toEqual([2000000]);
		expect(warn).toHaveBeenCalled();
		warn.mockRestore();
	});

	it('does nothing without a URL', async () => {
		vi.stubGlobal('fetch', vi.fn());
		await loadRemoteAdminList(null);
		expect(fetch).not.toHaveBeenCalled();
	});
});
