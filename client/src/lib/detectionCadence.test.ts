import assert from "node:assert/strict";
import test from "node:test";
import { nextDetectionIntervalMs } from "./detectionCadence";

test("fast devices are not held to the old 100 ms detection cap", () => {
  assert.equal(nextDetectionIntervalMs(12), 33);
  assert.ok(nextDetectionIntervalMs(40) < 100);
});

test("slow detections leave breathing room for video and controls", () => {
  assert.ok(nextDetectionIntervalMs(90) >= 100);
  assert.ok(nextDetectionIntervalMs(900) <= 160);
});
