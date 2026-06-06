import { generateObject } from "@/lib/ai/structured";
import type { AiProvider } from "@/lib/ai/types";
import { PLANNER_SYSTEM } from "./prompts";
import { type PlannerResult, PlannerResult as PlannerSchema } from "./schemas";

/** Decides whether to generate now or ask 0-2 follow-ups on the opening idea. */
export function runPlanner(
  provider: AiProvider,
  input: { rawInput: string; hasProduct: boolean; hasReference: boolean },
): Promise<PlannerResult> {
  return generateObject(provider, {
    label: "planner",
    schema: PlannerSchema,
    system: PLANNER_SYSTEM,
    prompt: `User's idea:\n"""${input.rawInput}"""\n\nProduct photo uploaded: ${input.hasProduct ? "yes" : "no"}. Reference ad uploaded: ${input.hasReference ? "yes" : "no"}.\n\nReflect, then decide: ready to generate, or ask 0-2 follow-ups? Output JSON.`,
  });
}
