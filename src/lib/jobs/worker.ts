import { handleJob } from "./handler";
import type { JobStore } from "./types";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

// One worker loop per server process.
const g = globalThis as unknown as { __workerStarted?: boolean };

export function ensureWorker(store: JobStore): void {
  if (g.__workerStarted) return;
  g.__workerStarted = true;
  void loop(store);
}

async function loop(store: JobStore): Promise<void> {
  for (;;) {
    let job;
    try {
      job = await store.claimNext();
    } catch {
      await delay(1500);
      continue;
    }
    if (!job) {
      await delay(1000);
      continue;
    }
    const claimed = job;
    try {
      await handleJob(claimed, (progress) => {
        void store.update(claimed.id, { progress });
      });
      await store.update(claimed.id, {
        status: "done",
        progress: { current: 1, total: 1, message: "Done" },
      });
    } catch (err) {
      await store.update(claimed.id, {
        status: "error",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}
