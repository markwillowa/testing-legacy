import { afterEach, describe, expect, it } from 'vitest';
import Configs from 'Core/Configs.js';
import { getSystemAliases, getSystemOverride, resolveSystemFile } from 'DB/Loaders/LuaAliases.js';

// ROConfig.systemFiles mirrors WARP's Custom*Lub patches: a custom System table name is tried
// first, and the stock names stay as the fallback.

describe('System file overrides', () => {
	afterEach(() => Configs.set('systemFiles', null));

	it('changes nothing without the setting', () => {
		expect(getSystemOverride('System/itemInfo.lub')).toBeNull();
		expect(resolveSystemFile('System/Towninfo.lub')).toBe('System/Towninfo.lub');
		expect(getSystemAliases('System/itemInfo.lub')[0]).toBe('System/itemInfo.lub');
	});

	it('tries the configured file first, matching without case, extension or slash style', () => {
		Configs.set('systemFiles', { 'system\\ITEMINFO': 'System/iteminfo_EN.lua' });
		const list = getSystemAliases('System/itemInfo.lub');
		expect(list[0]).toBe('System/iteminfo_EN.lua');
		expect(list).toContain('System/itemInfo.lub');
	});

	it('tries both extensions when the configured name has none', () => {
		Configs.set('systemFiles', { 'System/OngoingQuestInfoList': 'system\\OngoingQuestInfoList_True_EN' });
		expect(getSystemAliases('System/OngoingQuestInfoList.lub').slice(0, 2)).toEqual([
			'System/OngoingQuestInfoList_True_EN.lub',
			'System/OngoingQuestInfoList_True_EN.lua'
		]);
	});

	it('replaces fixed paths', () => {
		Configs.set('systemFiles', { 'System/Towninfo': 'System/Towninfo_EN.lub' });
		expect(resolveSystemFile('System/Towninfo.lub')).toBe('System/Towninfo_EN.lub');
	});
});
