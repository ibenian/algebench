import { test } from 'node:test';
import assert from 'node:assert/strict';
import { state } from '/state.js';
import { verifyView, verifyLock, observeButton } from './verify-view.js';

test('tracking must be running with the requested key even if Angle Lock is on', () => {
    state.followCamAngleLock = true;
    assert.equal(verifyLock(true, true).ok, false);
    assert.equal(verifyView('ride-along').ok, false);
    state.followCamState = { viewKey: 'ride-along' };
    assert.equal(verifyView('ride-along').ok, true);
    assert.equal(verifyView('stationary-marker').ok, false);
    assert.equal(verifyLock(true, true).ok, true);
    state.followCamState = null;
});

test('a fixed camera must reach both the requested position and target', () => {
    state.CAMERA_VIEWS.top = { position: [0, 10, 0], target: [0, 0, 0], up: [0, 0, 1] };
    state.camera = { position: { x: 0, y: 10, z: 0 } } as unknown as typeof state.camera;
    state.controls = { target: { x: 0, y: 0, z: 2 } } as unknown as typeof state.controls;
    assert.equal(verifyView('top').ok, false);
    state.controls!.target.z = 0;
    assert.equal(verifyView('top').ok, true);
    state.cameraAnimating = true;
    assert.equal(verifyView('top').ok, false);
});

test('a no-op or backwards move is not a successful Next', () => {
    const read = observeButton({id: 'nav-next'} as HTMLElement);
    assert.equal(read().ok, false);
    state.currentStepIndex--;
    assert.equal(read().ok, false);
    state.currentStepIndex += 2;
    assert.equal(read().ok, true);
});
