import assert from "node:assert/strict";
import test from "node:test";
import { createAirDrawingTracker } from "./airDrawing";

test("cached detector results never repaint a stroke or start another React update", () => {
  const tracker = createAirDrawingTracker();
  const initial = tracker.observe({ point: { x: 0.2, y: 0.3 }, poseDetected: true, isFresh: true, atMs: 0 });
  const first = tracker.observe({ point: { x: 0.25, y: 0.3 }, poseDetected: true, isFresh: true, atMs: 50 });
  assert.equal(initial.started, true);
  assert.ok(first.stroke);
  assert.equal(first.started, false);
  for (let i = 0; i < 5; i++) {
    const cached = tracker.observe({ point: { x: 0.25, y: 0.3 }, poseDetected: true, isFresh: false, atMs: 55 + i * 8 });
    assert.equal(cached.stroke, null);
    assert.equal(cached.started, false);
  }
});

test("one noisy pose frame does not tear an otherwise continuous line", () => {
  const tracker = createAirDrawingTracker();
  tracker.observe({ point: { x: 0.2, y: 0.3 }, poseDetected: true, isFresh: true, atMs: 0 });
  tracker.observe({ point: { x: 0.25, y: 0.3 }, poseDetected: true, isFresh: true, atMs: 50 });
  tracker.observe({ point: { x: 0.26, y: 0.3 }, poseDetected: false, isFresh: true, atMs: 100 });
  const recovered = tracker.observe({ point: { x: 0.3, y: 0.3 }, poseDetected: true, isFresh: true, atMs: 150 });
  assert.ok(recovered.stroke);
});

test("a real pause or implausible tracking jump starts a new stroke", () => {
  const tracker = createAirDrawingTracker();
  tracker.observe({ point: { x: 0.2, y: 0.3 }, poseDetected: true, isFresh: true, atMs: 0 });
  tracker.observe({ point: { x: 0.25, y: 0.3 }, poseDetected: true, isFresh: true, atMs: 50 });
  const afterGap = tracker.observe({ point: { x: 0.3, y: 0.3 }, poseDetected: true, isFresh: true, atMs: 500 });
  assert.equal(afterGap.stroke, null);
  const jump = tracker.observe({ point: { x: 0.8, y: 0.8 }, poseDetected: true, isFresh: true, atMs: 550 });
  assert.equal(jump.stroke, null);
});

test("the first fresh pointing observation makes a visible mark immediately", () => {
  const tracker = createAirDrawingTracker();
  const first = tracker.observe({ point: { x: 0.2, y: 0.3 }, poseDetected: true, isFresh: true, atMs: 0 });
  assert.deepEqual(first.mark, { x: 0.2, y: 0.3 });
  assert.equal(first.started, true);
});

test("the brush follows small intentional movements without a full-frame lag", () => {
  const tracker = createAirDrawingTracker();
  tracker.observe({ point: { x: 0.2, y: 0.3 }, poseDetected: true, isFresh: true, atMs: 0 });
  const moved = tracker.observe({ point: { x: 0.22, y: 0.3 }, poseDetected: true, isFresh: true, atMs: 60 });
  assert.ok(moved.stroke);
  assert.ok(moved.stroke.to.x >= 0.216);
});
