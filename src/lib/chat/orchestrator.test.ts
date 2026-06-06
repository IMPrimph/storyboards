import { describe, it, expect } from "vitest";
import { FakeProvider } from "@/lib/ai/fake";
import type { GenerateTextInput } from "@/lib/ai/types";
import { Project } from "@/lib/domain/types";
import { handleChatMessage } from "./orchestrator";

function fresh(): Project {
  return Project.parse({
    id: "p1",
    title: "t",
    createdAt: "2026-06-06T00:00:00.000Z",
    rawInput: "",
    currentStage: "intake",
  });
}

/** Fake provider that lets a test script the intent-classifier reply. */
class Scripted extends FakeProvider {
  constructor(private intentJson?: string) {
    super();
  }
  async generateText(input: GenerateTextInput): Promise<string> {
    if (input.label === "intent" && this.intentJson) return this.intentJson;
    return super.generateText(input);
  }
}

describe("chat orchestrator", () => {
  it("first message (planner ready) runs the text stages inline", async () => {
    const { project, job } = await handleChatMessage(
      fresh(),
      "funny diwali sale ad, saas vs bahu",
      new FakeProvider(),
    );
    expect(project.brief).toBeDefined();
    expect(project.concepts?.length).toBe(3);
    expect(project.selectedConceptId).toBeDefined();
    expect(project.script?.beats.length).toBeGreaterThan(0);
    expect(project.currentStage).toBe("script");
    expect(job).toBeNull();
    expect(project.messages.some((m) => m.role === "assistant")).toBe(true);
    expect(project.messages[0]).toMatchObject({ role: "user" });
  });

  it("'go' after the script enqueues the draw-storyboard job", async () => {
    const first = await handleChatMessage(
      fresh(),
      "funny diwali ad",
      new FakeProvider(),
    );
    const provider = new Scripted(
      JSON.stringify({ action: "continue", reply: "Drawing…", needsConfirm: false }),
    );
    const { job } = await handleChatMessage(first.project, "go", provider);
    expect(job).toEqual({ action: "draw-storyboard" });
  });

  it("a question-needing input pauses for the answer (planner with questions)", async () => {
    const provider = new Scripted();
    // override planner to return a question
    provider.generateText = async (input: GenerateTextInput) => {
      if (input.label === "planner")
        return JSON.stringify({
          reflection: "Got it.",
          ready: false,
          questions: ["Video or static? (or you pick)"],
        });
      return FakeProvider.prototype.generateText.call(provider, input);
    };
    const { project, job } = await handleChatMessage(fresh(), "a diwali ad", provider);
    expect(project.intakePending).toBe(true);
    expect(project.brief).toBeUndefined();
    expect(job).toBeNull();
    expect(project.messages.at(-1)?.kind).toBe("question");
  });
});
