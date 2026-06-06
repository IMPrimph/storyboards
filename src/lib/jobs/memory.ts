import { newId } from "@/lib/util/id";
import type { EnqueueInput, Job, JobStore } from "./types";

export class InMemoryJobStore implements JobStore {
  private jobs = new Map<string, Job>();

  async enqueue(input: EnqueueInput): Promise<Job> {
    const now = new Date().toISOString();
    const job: Job = {
      id: newId(),
      projectId: input.projectId,
      kind: input.kind,
      payload: input.payload,
      status: "pending",
      progress: { current: 0, total: 1, message: "Queued" },
      createdAt: now,
      updatedAt: now,
    };
    this.jobs.set(job.id, job);
    return job;
  }

  async get(id: string): Promise<Job | null> {
    return this.jobs.get(id) ?? null;
  }

  async claimNext(): Promise<Job | null> {
    const pending = [...this.jobs.values()]
      .filter((j) => j.status === "pending")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
    if (!pending) return null;
    pending.status = "running";
    pending.updatedAt = new Date().toISOString();
    return pending;
  }

  async update(
    id: string,
    patch: Partial<Pick<Job, "status" | "progress" | "error">>,
  ): Promise<void> {
    const j = this.jobs.get(id);
    if (!j) return;
    Object.assign(j, patch, { updatedAt: new Date().toISOString() });
  }
}
