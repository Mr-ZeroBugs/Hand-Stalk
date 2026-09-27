import assert from "node:assert/strict";
import test from "node:test";
import { assessGestureWindow, GESTURE_WINDOW_FRAMES } from "./gestureWindow";

test("one 30-observation window at the detector cadence is ready", () => {
  const timestamps = Array.from({ length: GESTURE_WINDOW_FRAMES }, (_, index) => index * 100);
  assert.equal(assessGestureWindow(timestamps), "ready");
});

test("short or interrupted recordings cannot become training examples or inference windows", () => {
  assert.equal(assessGestureWindow(Array.from({ length: 29 }, (_, index) => index * 100)), "collecting");
  assert.equal(assessGestureWindow(Array.from({ length: 30 }, (_, index) => index * 50)), "too-fast");
  assert.equal(assessGestureWindow(Array.from({ length: 30 }, (_, index) => index * 250)), "too-slow");
});
