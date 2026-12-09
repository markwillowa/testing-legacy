import { describe, it, expect, vi } from 'vitest';

// No game file worker in tests: textures and icons are never fetched here.
vi.mock('Core/Client.js', () => ({
	default: { loadFile: () => {}, loadFiles: () => {}, getFile: () => {}, getFiles: () => {} }
}));
import '../../src/UI/Components/ChatBox/ChatBox.js';
const { default: PartyFriendsV0 } = await import ('../../src/UI/Components/PartyFriends/PartyFriendsV0/PartyFriendsV0.js');

// On login the server sends the friend list before the map loads and the
// friends window is built. That used to throw on a null root and lose the list.
describe('friend list received before the window exists', () => {
	const friends = [
		{ Name: 'Alice', GID: 1, AID: 11, State: 0 },
		{ Name: 'Bob', GID: 2, AID: 22, State: 1 }
	];

	it('keeps the list instead of throwing', () => {
		expect(PartyFriendsV0.getRoot()).toBeFalsy();
		expect(() => PartyFriendsV0.setFriends(friends)).not.toThrow();
		expect(() => PartyFriendsV0.updateFriendState(0, 1)).not.toThrow();
	});

	it('draws the kept list once the window is built', () => {
		PartyFriendsV0.prepare();
		PartyFriendsV0.onAppend();
		const names = [...PartyFriendsV0.getRoot().querySelectorAll('.content .friend .node .name')].map(n => n.textContent);
		expect(names).toEqual(['Alice', 'Bob']);
	});
});
