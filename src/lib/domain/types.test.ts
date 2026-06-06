import { describe, it, expect } from "vitest";
import { Brief, Project, nextStage, STAGE_ORDER } from "./types";

describe("Brief schema", () => {
  it("parses a valid video brief and applies defaults", () => {
    const parsed = Brief.parse({
      objective: "Drive awareness of the June sale",
      adType: "video",
      audience: "Tier-2/3 value shoppers",
      keyMessage: "Huge June sale, unbelievable prices",
      throughline: "A village head announces the June sale from a caravan.",
      tone: "funny, warm, relatable",
      aspectRatio: "9:16",
      durationSeconds: 30,
      languages: ["en"],
      layout: { aspectRatio: "9:16", logoZone: "bottom-left" },
      rawInput: "funny sale announcement, village head with a mic in a caravan",
    });
    expect(parsed.finishingChecklist).toEqual([]);
    expect(parsed.layout.palette).toEqual([]);
  });

  it("rejects an invalid ad type", () => {
    expect(() =>
      Brief.parse({
        objective: "x",
        adType: "billboard",
        audience: "x",
        keyMessage: "x",
        tone: "x",
        aspectRatio: "9:16",
        languages: ["en"],
        layout: { aspectRatio: "9:16" },
        rawInput: "x",
      }),
    ).toThrow();
  });
});

describe("Project schema", () => {
  it("parses a minimal freshly-created project", () => {
    const p = Project.parse({
      id: "p1",
      title: "June sale - village caravan",
      createdAt: "2026-06-05T00:00:00.000Z",
      rawInput: "funny sale announcement in a village",
      currentStage: "intake",
    });
    expect(p.adType).toBe("video");
    expect(p.brief).toBeUndefined();
  });
});

describe("nextStage", () => {
  it("advances through the pipeline in order", () => {
    expect(nextStage("intake")).toBe("concept");
    expect(nextStage("concept")).toBe("script");
    expect(nextStage("script")).toBe("reference");
    expect(nextStage("reference")).toBe("storyboard");
    expect(nextStage("storyboard")).toBe("export");
  });

  it("returns null at the last stage", () => {
    expect(nextStage("export")).toBeNull();
    expect(STAGE_ORDER[STAGE_ORDER.length - 1]).toBe("export");
  });
});
