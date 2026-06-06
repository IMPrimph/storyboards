import type { ProgressEvent } from "@/lib/pipeline/progress";

export type JobStatus = "pending" | "running" | "done" | "error";

export interface Job {
  id: string;
  projectId: string;
  kind: string;
  payload: Record<string, unknown>;
  status: JobStatus;
  progress: ProgressEvent;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EnqueueInput {
  projectId: string;
  kind: string;
  payload: Record<string, unknown>;
}

export interface JobStore {
  enqueue(input: EnqueueInput): Promise<Job>;
  get(id: string): Promise<Job | null>;
  /** Atomically pick the oldest pending job and mark it running (or null if none). */
  claimNext(): Promise<Job | null>;
  update(
    id: string,
    patch: Partial<Pick<Job, "status" | "progress" | "error">>,
  ): Promise<void>;
}
