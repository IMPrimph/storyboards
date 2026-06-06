import { describe, it, expect } from "vitest";
import { InMemoryJobStore } from "./memory";

describe("InMemoryJobStore", () => {
  it("enqueues a pending job and reads it back", async () => {
    const store = new InMemoryJobStore();
    const job = await store.enqueue({ projectId: "p1", kind: "stage", payload: { action: "run" } });
    expect(job.status).toBe("pending");
    expect((await store.get(job.id))?.payload.action).toBe("run");
  });

  it("claimNext returns the oldest pending job and marks it running", async () => {
    const store = new InMemoryJobStore();
    const a = await store.enqueue({ projectId: "p1", kind: "stage", payload: {} });
    const b = await store.enqueue({ projectId: "p2", kind: "stage", payload: {} });
    const claimed = await store.claimNext();
    expect(claimed?.id).toBe(a.id);
    expect((await store.get(a.id))?.status).toBe("running");
    // b still pending
    expect((await store.get(b.id))?.status).toBe("pending");
  });

  it("claimNext returns null when nothing is pending", async () => {
    const store = new InMemoryJobStore();
    const a = await store.enqueue({ projectId: "p1", kind: "stage", payload: {} });
    await store.claimNext();
    await store.update(a.id, { status: "done" });
    expect(await store.claimNext()).toBeNull();
  });

  it("update merges status/progress/error", async () => {
    const store = new InMemoryJobStore();
    const a = await store.enqueue({ projectId: "p1", kind: "stage", payload: {} });
    await store.update(a.id, { progress: { current: 2, total: 5, message: "half" } });
    const got = await store.get(a.id);
    expect(got?.progress.message).toBe("half");
  });
});
