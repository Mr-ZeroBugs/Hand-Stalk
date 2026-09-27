import assert from "node:assert/strict";
import { test } from "node:test";
import { extractHandFeatures, extractAbsoluteHandFeatures } from "./handFeatures";

function hand(fingerOffset: number) {
  return Array.from({ length: 21 }, (_, index) => ({
    x: 0.2 + (index ? fingerOffset : 0),
    y: 0.3 + (index ? fingerOffset * 2 : 0),
    z: 0.4 + (index ? fingerOffset * 3 : 0),
  }));
}

test("two-hand features keep the same left/right slots when detection order flips", () => {
  const left = hand(0.01);
  const right = hand(0.02);
  const leftFirst = extractHandFeatures({
    landmarks: [left, right],
    handedness: [[{ categoryName: "Left" }], [{ categoryName: "Right" }]],
  });
  const rightFirst = extractHandFeatures({
    landmarks: [right, left],
    handedness: [[{ categoryName: "Right" }], [{ categoryName: "Left" }]],
  });

  assert.deepEqual(leftFirst, rightFirst);
  assert.equal(leftFirst.length, 126);
  assert.ok(Math.abs(leftFirst[3] - 0.01) < 1e-10);
  assert.ok(Math.abs(leftFirst[66] - 0.02) < 1e-10);
});

test("one-hand features retain a zero-padded second hand", () => {
  const features = extractHandFeatures({
    landmarks: [hand(0.01)],
    handedness: [[{ categoryName: "Left" }]],
  });

  assert.equal(features.length, 126);
  assert.ok(features.slice(63).every(value => value === 0));
});

test("source observations retain absolute wrist position for future boundary and location features", () => {
  const original = hand(0.01);
  const moved = original.map(point => ({ ...point, x: point.x + 0.2 }));
  const relativeOriginal = extractHandFeatures({ landmarks: [original] });
  const relativeMoved = extractHandFeatures({ landmarks: [moved] });
  const absoluteMoved = extractAbsoluteHandFeatures({ landmarks: [moved] });

  assert.deepEqual(relativeOriginal, relativeMoved);
  assert.ok(Math.abs(absoluteMoved[0] - 0.4) < 1e-10);
  assert.equal(absoluteMoved.length, 126);
});
