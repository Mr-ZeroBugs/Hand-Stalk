import assert from "node:assert/strict";
import test from "node:test";
import { prepareSignClip } from "./signClip";

const frame = (index: number) => ({
  atMs: index * 100,
  relative: [index + 1, ...Array(125).fill(0)],
  absolute: [index + 1, ...Array(125).fill(0)],
});

test("a completed long sign keeps its first and last motion when prepared for the model", () => {
  const result = prepareSignClip(Array.from({ length: 55 }, (_, index) => frame(index)));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.clip.landmarks.length, 30);
  assert.equal(result.clip.landmarks[0][0], 1);
  assert.equal(result.clip.landmarks[29][0], 55);
  assert.equal(result.clip.sourceFrames.length, 55);
  assert.equal(result.clip.captureDurationMs, 5400);
});

test("a completed short sign is expanded to the same input shape without losing endpoints", () => {
  const result = prepareSignClip(Array.from({ length: 8 }, (_, index) => frame(index)));
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.clip.landmarks.length, 30);
  assert.equal(result.clip.landmarks[0][0], 1);
  assert.equal(result.clip.landmarks[29][0], 8);
});

test("an incomplete recording cannot be submitted as a sign", () => {
  const result = prepareSignClip(Array.from({ length: 3 }, (_, index) => frame(index)));
  assert.deepEqual(result, { ok: false, reason: "too-short" });
});
