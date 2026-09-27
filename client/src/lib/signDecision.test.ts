import assert from "node:assert/strict";
import test from "node:test";
import { createSignDecisionGate } from "./signDecision";

const seen = (label: string | null, atMs: number, confidence = 0.94) => ({
  label, atMs, confidence, margin: 0.28, handPresent: true,
});

test("a candidate is previewed but enters chat only once after a completed hand gap", () => {
  const gate = createSignDecisionGate();
  assert.equal(gate.observe(seen("ขอบคุณ", 0)).preview, null);
  gate.observe(seen("ขอบคุณ", 200));
  const candidate = gate.observe(seen("ขอบคุณ", 400));
  assert.equal(candidate.preview, "ขอบคุณ");
  assert.equal(candidate.commit, null);

  assert.equal(gate.observe({ label: null, atMs: 500, confidence: 0, margin: 0, handPresent: false }).commit, null);
  assert.equal(gate.observe({ label: null, atMs: 850, confidence: 0, margin: 0, handPresent: false }).commit, "ขอบคุณ");
  assert.equal(gate.observe({ label: null, atMs: 1000, confidence: 0, margin: 0, handPresent: false }).commit, null);
});

test("an uncertain or changing prediction cancels a preview instead of committing stale text", () => {
  const gate = createSignDecisionGate();
  gate.observe(seen("ขอบคุณ", 0));
  gate.observe(seen("ขอบคุณ", 200));
  gate.observe(seen("ขอบคุณ", 400));
  assert.equal(gate.observe(seen("ขอบคุณ", 600, 0.32)).preview, null);
  gate.observe({ label: null, atMs: 700, confidence: 0, margin: 0, handPresent: false });
  assert.equal(gate.observe({ label: null, atMs: 1100, confidence: 0, margin: 0, handPresent: false }).commit, null);
});

test("the user may confirm one stable preview while their hands remain visible", () => {
  const gate = createSignDecisionGate();
  gate.observe(seen("ใช่", 0));
  gate.observe(seen("ใช่", 200));
  gate.observe(seen("ใช่", 400));
  assert.equal(gate.confirm(), "ใช่");
  assert.equal(gate.confirm(), null);
});

test("an old preview cannot be sent after predictions stop updating", () => {
  const gate = createSignDecisionGate();
  gate.observe(seen("ใช่", 0));
  gate.observe(seen("ใช่", 100));
  gate.observe(seen("ใช่", 200));
  gate.observe({ label: null, atMs: 1200, confidence: 0, margin: 0, handPresent: false });
  assert.equal(gate.observe({ label: null, atMs: 1600, confidence: 0, margin: 0, handPresent: false }).commit, null);
});
