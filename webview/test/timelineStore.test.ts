import * as assert from 'assert';
import { describe, it } from 'node:test';
import { TimelineStore } from '../src/state/timelineStore';

describe('TimelineStore Unit Tests', () => {
  it('should clamp step index within totalSteps bounds', () => {
    const store = new TimelineStore();
    store.setTotalSteps(10);

    store.stepTo(5);
    assert.strictEqual(store.getState().currentStep, 5);

    store.stepTo(15);
    assert.strictEqual(store.getState().currentStep, 10);

    store.stepTo(-5);
    assert.strictEqual(store.getState().currentStep, 1);
  });

  it('should handle playback controls and auto-pause at totalSteps', () => {
    const store = new TimelineStore();
    store.setTotalSteps(3);

    store.play();
    assert.strictEqual(store.getState().isPlaying, true);

    store.stepForward(); // step 2
    assert.strictEqual(store.getState().currentStep, 2);
    assert.strictEqual(store.getState().isPlaying, true);

    store.stepForward(); // step 3
    assert.strictEqual(store.getState().currentStep, 3);

    store.stepForward(); // attempt step 4 -> auto-pause
    assert.strictEqual(store.getState().isPlaying, false);
  });

  it('should compute delay milliseconds based on playback speed', () => {
    const store = new TimelineStore();

    store.setPlaybackSpeed(1.0);
    assert.strictEqual(store.computeStepDelayMs(), 500);

    store.setPlaybackSpeed(2.0);
    assert.strictEqual(store.computeStepDelayMs(), 250);

    store.setPlaybackSpeed(0.5);
    assert.strictEqual(store.computeStepDelayMs(), 1000);
  });

  it('should handle variable pinning and view selection', () => {
    const store = new TimelineStore();

    store.setSelectedView('matrix');
    assert.strictEqual(store.getState().selectedView, 'matrix');

    store.togglePinVariable('arr');
    assert.deepStrictEqual(store.getState().pinnedVariables, ['arr']);

    store.togglePinVariable('arr');
    assert.deepStrictEqual(store.getState().pinnedVariables, []);
  });
});
