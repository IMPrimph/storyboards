import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { jobs as jobsTable } from "@/lib/db/schema";
import type { ProgressEvent } from "@/lib/pipeline/progress";
import { newId } from "@/lib/util/id";
import type { EnqueueInput, Job, JobStatus, JobStore } from "./types";

function rowToJob(r: typeof jobsTable.$inferSelect): Job {
  return {
    id: r.id,
    projectId: r.projectId,
    kind: r.kind,
    payload: r.payload as Record<string, unknown>,
    status: r.status as JobStatus,
    progress: r.progress as ProgressEvent,
    error: r.error ?? undefined,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export class PostgresJobStore implements JobStore {
  async enqueue(input: EnqueueInput): Promise<Job> {
    const [row] = await getDb()
      .insert(jobsTable)
      .values({
        id: newId(),
        projectId: input.projectId,
        kind: input.kind,
        payload: input.payload,
        status: "pending",
        progress: { current: 0, total: 1, message: "Queued" },
      })
      .returning();
    return rowToJob(row);
  }

  async get(id: string): Promise<Job | null> {
    const rows = await getDb()
      .select()
      .from(jobsTable)
      .where(eq(jobsTable.id, id))
      .limit(1);
    return rows[0] ? rowToJob(rows[0]) : null;
  }

  async claimNext(): Promise<Job | null> {
    return getDb().transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(jobsTable)
        .where(eq(jobsTable.status, "pending"))
        .orderBy(asc(jobsTable.createdAt))
        .limit(1)
        .for("update", { skipLocked: true });
      const row = rows[0];
      if (!row) return null;
      await tx
        .update(jobsTable)
        .set({ status: "running", updatedAt: new Date() })
        .where(eq(jobsTable.id, row.id));
      return rowToJob({ ...row, status: "running" });
    });
  }

  async update(
    id: string,
    patch: Partial<Pick<Job, "status" | "progress" | "error">>,
  ): Promise<void> {
    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.status) set.status = patch.status;
    if (patch.progress) set.progress = patch.progress;
    if (patch.error !== undefined) set.error = patch.error;
    await getDb().update(jobsTable).set(set).where(eq(jobsTable.id, id));
  }
}
