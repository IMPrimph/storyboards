import { describe, it, expect } from "vitest";
import { FakeProvider } from "@/lib/ai/fake";
import { Project } from "@/lib/domain/types";
import { advanceStage, regeneratePanel, runStage } from "./engine";

function freshProject(): Project {
  return Project.parse({
    id: "p1",
    title: "June sale — village caravan",
    createdAt: "2026-06-05T00:00:00.000Z",
    rawInput: "funny sale announcement, village head with a mic in a caravan",
    currentStage: "intake",
  });
}

async function runWholePipeline(): Promise<Project> {
  const provider = new FakeProvider();
  let p = freshProject();
  // 6 stages: intake, concept, script, reference, storyboard, export
  for (let i = 0; i < 6; i++) {
    p = await runStage(p, provider);
    p = advanceStage(p);
  }
  return p;
}

describe("pipeline engine (FakeProvider)", () => {
  it("runs all six stages end to end and fills every artifact", async () => {
    const p = await runWholePipeline();

    expect(p.brief?.adType).toBe("video");
    expect(p.concepts?.length).toBe(3);
    expect(p.selectedConceptId).toBeDefined();
    expect(p.script?.beats.length).toBeGreaterThan(0);
    expect(p.referenceSet?.characters.length).toBeGreaterThan(0);
    expect(p.referenceSet?.style.imageUrl).toContain("data:image/svg");
    expect(p.storyboard?.panels.length).toBe(3);
    expect(p.storyboard?.panels[0].imageUrl).toContain("data:image/svg");
    expect(p.currentStage).toBe("export");
  });

  it("auto-selects the first concept (lazy-by-default)", async () => {
    const provider = new FakeProvider();
    let p = freshProject();
    p = await runStage(p, provider); // intake
    p = advanceStage(p);
    p = await runStage(p, provider); // concept
    expect(p.selectedConceptId).toBe(p.concepts?.[0].id);
  });

  it("threads every reference into each panel", async () => {
    const p = await runWholePipeline();
    const charIds = p.referenceSet!.characters.map((c) => c.id);
    for (const panel of p.storyboard!.panels) {
      expect(panel.referenceIds).toEqual(charIds);
    }
  });

  it("regeneratePanel replaces only the targeted panel's image and records the nudge", async () => {
    const provider = new FakeProvider();
    const p = await runWholePipeline();
    const target = p.storyboard!.panels[1];

    const updated = await regeneratePanel(p, target.id, provider, "make it night-time");

    const newPanel = updated.storyboard!.panels[1];
    expect(newPanel.imagePrompt).toContain("Adjustment: make it night-time");
    // other panels untouched
    expect(updated.storyboard!.panels[0].imagePrompt).toBe(
      p.storyboard!.panels[0].imagePrompt,
    );
  });
});
