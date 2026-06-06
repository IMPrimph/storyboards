import { describe, it, expect } from "vitest";
import { Project } from "@/lib/domain/types";
import { InMemoryProjectRepository } from "./memory";

function project(id: string, createdAt: string, title: string): Project {
  return Project.parse({
    id,
    title,
    createdAt,
    rawInput: "x",
    currentStage: "intake",
  });
}

describe("InMemoryProjectRepository", () => {
  it("creates and reads back a project", async () => {
    const repo = new InMemoryProjectRepository();
    await repo.create(project("a", "2026-06-05T10:00:00.000Z", "A"));
    const got = await repo.get("a");
    expect(got?.title).toBe("A");
  });

  it("returns null for a missing project", async () => {
    const repo = new InMemoryProjectRepository();
    expect(await repo.get("nope")).toBeNull();
  });

  it("save overwrites and list is newest-first", async () => {
    const repo = new InMemoryProjectRepository();
    await repo.create(project("a", "2026-06-05T10:00:00.000Z", "A"));
    await repo.create(project("b", "2026-06-05T12:00:00.000Z", "B"));
    await repo.save({ ...(await repo.get("a"))!, title: "A2" });

    const list = await repo.list();
    expect(list.map((s) => s.id)).toEqual(["b", "a"]);
    expect(list.find((s) => s.id === "a")?.title).toBe("A2");
  });
});
