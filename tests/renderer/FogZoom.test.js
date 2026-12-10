import { describe, it, expect, vi } from 'vitest';

// No game file worker in tests
vi.mock('Core/Client.js', () => ({
	default: { loadFile: () => {}, loadFiles: () => {}, getFile: () => {}, getFiles: () => {} }
}));

const { default: MapRenderer } = await import('../../src/Renderer/MapRenderer.js');

// A map fog table entry: near 0.1, far 0.9 (x240 in MapRenderer.loadMap)
function mapFog() {
	return { baseNear: 24, baseFar: 216, near: 24, far: 216 };
}

describe('map fog and camera zoom', () => {
	it('keeps the fog table distances at the default zoom and when zoomed in', () => {
		const fog = mapFog();
		MapRenderer.applyFogZoom(fog, 125);
		expect([fog.near, fog.far]).toEqual([24, 216]);
		MapRenderer.applyFogZoom(fog, 65);
		expect([fog.near, fog.far]).toEqual([24, 216]);
	});

	it('pushes the fog back by as far as the camera moved back when zoomed out', () => {
		const fog = mapFog();
		// Max zoom out: altitude range 65 x CameraMaxZoomOut 5; the camera sits (325 - 125) / 2 = 100 units further back
		MapRenderer.applyFogZoom(fog, 325);
		expect([fog.near, fog.far]).toEqual([124, 316]);

		// The ground under the player stays at the same place in the fog as at the default zoom
		const groundAtDefault = 125 / 2;
		const groundZoomedOut = 325 / 2;
		expect(groundZoomedOut - fog.near).toBe(groundAtDefault - 24);
	});

	it('does not drift when applied every frame', () => {
		const fog = mapFog();
		for (let frame = 0; frame < 100; frame++) {
			MapRenderer.applyFogZoom(fog, 200);
		}
		expect([fog.near, fog.far]).toEqual([24 + 37.5, 216 + 37.5]);
	});
});
