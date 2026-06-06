import { InMemoryJobStore } from "./memory";
import { PostgresJobStore } from "./postgres";
import type { JobStore } from "./types";
import { ensureWorker } from "./worker";

export type { Job, JobStore } from "./types";

let store: JobStore | null = null;

export function getJobStore(): JobStore {
  if (!store) {
    store = process.env.DATABASE_URL
      ? new PostgresJobStore()
      : new InMemoryJobStore();
  }
  return store;
}

/** Starts the in-process worker loop (idempotent). */
export function startWorker(): void {
  ensureWorker(getJobStore());
}
