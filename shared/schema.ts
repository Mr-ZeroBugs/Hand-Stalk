import { sql } from "drizzle-orm";
import { index, integer, jsonb, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export const trainingSamples = pgTable("training_samples", {
  id: uuid("id").primaryKey(),
  contributorId: text("contributor_id").notNull(),
  sessionId: uuid("session_id"),
  className: text("class_name").notNull(),
  captureProtocol: text("capture_protocol").default("legacy-unknown").notNull(),
  captureDurationMs: integer("capture_duration_ms"),
  landmarks: jsonb("landmarks").$type<number[][]>().notNull(),
  sourceFrames: jsonb("source_frames").$type<Array<{ tMs: number; landmarks: number[] }> | null>(),
  capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  status: text("status").default("pending").notNull(),
  consentedAt: timestamp("consented_at", { withTimezone: true }).defaultNow().notNull(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
}, (table) => [
  index("training_samples_contributor_idx").on(table.contributorId),
  index("training_samples_status_idx").on(table.status),
]);
