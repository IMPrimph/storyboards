import { pgTable, text, timestamp, jsonb } from "drizzle-orm/pg-core";

/**
 * M1: one row per project. The full Project object lives in `data` (jsonb),
 * validated by zod on read. Later milestones can normalize artifacts.
 */
export const projects = pgTable("projects", {
  id: text("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  data: jsonb("data").notNull(),
});

/** M2: durable job queue for async generation (Postgres-backed; no Redis). */
export const jobs = pgTable("jobs", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull(),
  kind: text("kind").notNull(),
  payload: jsonb("payload").notNull(),
  status: text("status").notNull().default("pending"),
  progress: jsonb("progress").notNull(),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
