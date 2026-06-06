import { describe, it, expect } from "vitest";
import { Project } from "@/lib/domain/types";
import { getRepository } from "@/lib/repo";
import { newId } from "@/lib/util/id";
import { handleJob } from "./handler";
import type { Job } from "./types";

// In the test env DATABASE_URL/AI_PROVIDER are unset, so handleJob uses the
// in-memory repo singleton + FakeProvider.

function makeJob(projectId: string, action: string, extra: Record<string, unknown> = {}): Job {
  return {
    id: newId(),
    projectId,
    kind: "stage",
    payload: { action, ...extra },
    status: "running",
    progress: { current: 0, total: 1, message: "" },
    createdAt: "2026-06-05T00:00:00.000Z",
    updatedAt: "2026-06-05T00:00:00.000Z",
  };
}

async function seed(): Promise<string> {
  const project = Project.parse({
    id: newId(),
    title: "t",
    createdAt: "2026-06-05T00:00:00.000Z",
    rawInput: "funny village caravan sale announcement",
    currentStage: "intake",
  });
  await getRepository().create(project);
  return project.id;
}

describe("handleJob", () => {
  it("runs the current stage and reports progress", async () => {
    const id = await seed();
    const events: string[] = [];
    await handleJob(makeJob(id, "run"), (p) => events.push(p.message));
    const saved = await getRepository().get(id);
    expect(saved?.brief).toBeDefined();
    expect(events.length).toBeGreaterThan(0);
  });

  it("'continue' advances to the next stage and generates it", async () => {
    const id = await seed();
    await handleJob(makeJob(id, "run"), () => {}); // intake
    await handleJob(makeJob(id, "continue"), () => {}); // -> concept
    const saved = await getRepository().get(id);
    expect(saved?.currentStage).toBe("concept");
    expect(saved?.concepts?.length).toBe(3);
  });

  it("throws on an unknown action", async () => {
    const id = await seed();
    await expect(handleJob(makeJob(id, "bogus"), () => {})).rejects.toThrow(/unknown action/);
  });
});
