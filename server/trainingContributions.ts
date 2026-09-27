import type { Express, Request } from "express";
import { timingSafeEqual } from "crypto";
import { and, asc, eq, lte } from "drizzle-orm";
import { z } from "zod";
import { trainingSamples } from "../shared/schema.js";

const sampleSchema = z.object({
  id: z.string().uuid(),
  className: z.string().trim().min(1).max(80),
  captureProtocol: z.enum(["segmented-30-v3", "fresh-30-v2", "legacy-unknown"]),
  captureDurationMs: z.number().int().min(0).max(60000).nullable(),
  landmarks: z.array(z.array(z.number().finite()).length(126)).length(30),
  sourceFrames: z.array(z.object({
    tMs: z.number().int().min(0).max(12000),
    landmarks: z.array(z.number().finite()).length(126),
  })).min(6).max(120).nullable().optional(),
  timestamp: z.number().int().positive(),
  sessionId: z.string().uuid(),
  consent: z.literal(true),
}).refine(sample => sample.landmarks.filter(frame =>
  frame.some(value => Math.abs(value) > 0.00001)
).length >= 15, "At least 15 frames must contain detected hand landmarks")
  .refine(sample => sample.captureProtocol !== "fresh-30-v2" ||
    (sample.captureDurationMs !== null && sample.captureDurationMs >= 2400 && sample.captureDurationMs <= 6000),
  "Fresh-window recordings need a duration between 2.4 and 6 seconds")
  .refine(sample => sample.captureProtocol !== "segmented-30-v3" || (
    sample.captureDurationMs !== null &&
    sample.captureDurationMs >= 500 && sample.captureDurationMs <= 12000 &&
    !!sample.sourceFrames && sample.sourceFrames[0].tMs === 0 &&
    Math.abs(sample.sourceFrames[sample.sourceFrames.length - 1].tMs - sample.captureDurationMs) <= 1 &&
    sample.sourceFrames.every((frame, index) => index === 0 || frame.tMs > sample.sourceFrames![index - 1].tMs)
  ), "Segmented recordings need a complete source clip with ordered timestamps");

function hasAdminAccess(req: Request): boolean {
  const configured = process.env.SIGNTALK_TRAINING_ADMIN_TOKEN;
  if (!configured) return false;
  const expected = Buffer.from(configured);
  const supplied = Buffer.from(req.get("x-training-admin-token") || "");
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

function inviteEntries(): Array<[string, string]> {
  const configured = process.env.SIGNTALK_TRAINING_INVITES;
  if (!configured) return [];
  try {
    const parsed = JSON.parse(configured);
    if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") return [];
    return Object.entries(parsed).filter(([token, id]) =>
      token.length >= 16 && typeof id === "string" && /^[a-zA-Z0-9_-]{2,64}$/.test(id)
    ) as Array<[string, string]>;
  } catch {
    return [];
  }
}

function contributorFor(req: Request): string | null {
  const supplied = req.get("x-training-invite") || "";
  const suppliedBytes = Buffer.from(supplied);
  for (const [token, contributorId] of inviteEntries()) {
    const expectedBytes = Buffer.from(token);
    if (suppliedBytes.length === expectedBytes.length &&
        timingSafeEqual(suppliedBytes, expectedBytes)) return contributorId;
  }
  return null;
}

export function registerTrainingContributionRoutes(app: Express) {
  app.get("/api/training/contributions", async (req, res) => {
    const contributorId = contributorFor(req);
    if (!contributorId) return res.status(403).json({ success: false, error: "Invite code required" });
    try {
      const { db } = await import("./db.js");
      const samples = await db.select({
        id: trainingSamples.id,
        className: trainingSamples.className,
        status: trainingSamples.status,
        capturedAt: trainingSamples.capturedAt,
      }).from(trainingSamples).where(eq(trainingSamples.contributorId, contributorId));
      res.json({ success: true, contributorId, samples });
    } catch (error) {
      console.error("Training contribution list failed:", error);
      res.status(503).json({ success: false, error: "Training database unavailable" });
    }
  });

  app.post("/api/training/contributions", async (req, res) => {
    const contributorId = contributorFor(req);
    if (!contributorId) return res.status(403).json({ success: false, error: "Invite code required" });
    const parsed = sampleSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, error: "Invalid landmark sample" });
    try {
      const { db } = await import("./db.js");
      const sample = parsed.data;
      const inserted = await db.insert(trainingSamples).values({
        id: sample.id,
        contributorId,
        sessionId: sample.sessionId,
        className: sample.className,
        captureProtocol: sample.captureProtocol,
        captureDurationMs: sample.captureDurationMs,
        landmarks: sample.landmarks,
        sourceFrames: sample.sourceFrames ?? null,
        capturedAt: new Date(sample.timestamp),
      }).onConflictDoNothing().returning({ id: trainingSamples.id });
      if (!inserted.length) {
        const existing = await db.select({ contributorId: trainingSamples.contributorId })
          .from(trainingSamples).where(eq(trainingSamples.id, sample.id));
        if (existing[0]?.contributorId !== contributorId) {
          return res.status(409).json({ success: false, error: "Sample ID already belongs to another contributor" });
        }
      }
      res.status(inserted.length ? 201 : 200).json({ success: true, id: sample.id, contributorId });
    } catch (error) {
      console.error("Training contribution save failed:", error);
      res.status(503).json({ success: false, error: "Training database unavailable" });
    }
  });

  app.delete("/api/training/contributions/:id", async (req, res) => {
    const contributorId = contributorFor(req);
    if (!contributorId) return res.status(403).json({ success: false, error: "Invite code required" });
    if (!z.string().uuid().safeParse(req.params.id).success) {
      return res.status(400).json({ success: false, error: "Invalid sample ID" });
    }
    try {
      const { db } = await import("./db.js");
      const changed = await db.update(trainingSamples).set({ status: "withdrawn" })
        .where(and(eq(trainingSamples.id, req.params.id), eq(trainingSamples.contributorId, contributorId)))
        .returning({ id: trainingSamples.id });
      if (!changed.length) return res.status(404).json({ success: false, error: "Sample not found" });
      res.json({ success: true, id: req.params.id });
    } catch (error) {
      console.error("Training contribution withdrawal failed:", error);
      res.status(503).json({ success: false, error: "Training database unavailable" });
    }
  });

  app.get("/api/training/admin/contributions", async (req, res) => {
    if (!hasAdminAccess(req)) return res.status(403).json({ success: false, error: "Admin access required" });
    const status = typeof req.query.status === "string" ? req.query.status : "pending";
    if (!["pending", "approved", "rejected", "withdrawn"].includes(status)) {
      return res.status(400).json({ success: false, error: "Invalid status" });
    }
    const offset = Number(req.query.offset || 0);
    if (!Number.isInteger(offset) || offset < 0) return res.status(400).json({ success: false, error: "Invalid offset" });
    const includeLandmarks = req.query.includeLandmarks === "true";
    const reviewedBefore = typeof req.query.reviewedBefore === "string" ? new Date(req.query.reviewedBefore) : null;
    if (reviewedBefore && (status !== "approved" || Number.isNaN(reviewedBefore.getTime()))) {
      return res.status(400).json({ success: false, error: "Invalid review cutoff" });
    }
    try {
      const { db } = await import("./db.js");
      const base = db.select({
        id: trainingSamples.id,
        contributorId: trainingSamples.contributorId,
        sessionId: trainingSamples.sessionId,
        className: trainingSamples.className,
        captureProtocol: trainingSamples.captureProtocol,
        captureDurationMs: trainingSamples.captureDurationMs,
        capturedAt: trainingSamples.capturedAt,
        status: trainingSamples.status,
        ...(includeLandmarks ? { landmarks: trainingSamples.landmarks } : {}),
        ...(includeLandmarks ? { sourceFrames: trainingSamples.sourceFrames } : {}),
      }).from(trainingSamples).where(reviewedBefore
        ? and(eq(trainingSamples.status, status), lte(trainingSamples.reviewedAt, reviewedBefore))
        : eq(trainingSamples.status, status));
      const samples = await base.orderBy(asc(trainingSamples.id)).limit(20).offset(offset);
      res.json({ success: true, samples, nextOffset: samples.length === 20 ? offset + 20 : null });
    } catch (error) {
      console.error("Training review list failed:", error);
      res.status(503).json({ success: false, error: "Training database unavailable" });
    }
  });

  app.patch("/api/training/admin/contributions/:id", async (req, res) => {
    if (!hasAdminAccess(req)) return res.status(403).json({ success: false, error: "Admin access required" });
    const id = z.string().uuid().safeParse(req.params.id);
    const status = z.enum(["approved", "rejected"]).safeParse(req.body?.status);
    if (!id.success || !status.success) {
      return res.status(400).json({ success: false, error: "Invalid review request" });
    }
    try {
      const { db } = await import("./db.js");
      const reviewed = await db.update(trainingSamples).set({ status: status.data, reviewedAt: new Date() })
        .where(and(eq(trainingSamples.id, id.data), eq(trainingSamples.status, "pending")))
        .returning({ id: trainingSamples.id });
      if (!reviewed.length) return res.status(404).json({ success: false, error: "Pending sample not found" });
      res.json({ success: true, id: id.data, status: status.data });
    } catch (error) {
      console.error("Training review failed:", error);
      res.status(503).json({ success: false, error: "Training database unavailable" });
    }
  });
}
