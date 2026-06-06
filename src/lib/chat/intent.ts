import { generateObject } from "@/lib/ai/structured";
import type { AiProvider } from "@/lib/ai/types";
import type { Project } from "@/lib/domain/types";
import { INTENT_SYSTEM } from "./prompts";
import { type IntentResult, IntentResult as IntentSchema } from "./schemas";

/** Maps a free-text message to one engine action, given the current project state. */
export function classifyIntent(
  provider: AiProvider,
  project: Project,
  message: string,
): Promise<IntentResult> {
  const concepts =
    (project.concepts ?? [])
      .map(
        (c, i) =>
          `${i + 1}. ${c.title}${c.id === project.selectedConceptId ? " (selected)" : ""}`,
      )
      .join("\n") || "(none yet)";
  const beats =
    (project.script?.beats ?? [])
      .map((b) => `${b.index + 1}. ${b.action.slice(0, 70)}`)
      .join("\n") || "(none yet)";
  const cast =
    (project.referenceSet?.characters ?? [])
      .map((c, i) => `${i + 1}. ${c.name}: ${c.identityDescription.slice(0, 60)}`)
      .join("\n") || "(none yet)";
  const panels =
    (project.storyboard?.panels ?? [])
      .map((p) => `${p.index + 1}. ${p.shotType}: ${p.action.slice(0, 70)}`)
      .join("\n") || "(none yet)";
  const recent = project.messages
    .slice(-6)
    .map((m) => `${m.role}: ${m.text}`)
    .join("\n");

  return generateObject(provider, {
    label: "intent",
    schema: IntentSchema,
    system: INTENT_SYSTEM,
    prompt: `Current stage: ${project.currentStage}\nFrames exist: ${(project.storyboard?.panels?.length ?? 0) > 0 ? "yes" : "no"}\n\nConcepts:\n${concepts}\n\nBeats:\n${beats}\n\nCast:\n${cast}\n\nPanels:\n${panels}\n\nRecent conversation:\n${recent}\n\nNEW user message:\n"""${message}"""\n\nClassify into one action. Output JSON.`,
  });
}
