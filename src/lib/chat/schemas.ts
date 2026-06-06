import { z } from "zod";

/** Intake planner output: reflect → decide ready vs 0-2 follow-ups. */
export const PlannerResult = z.object({
  reflection: z.string(),
  ready: z.boolean(),
  questions: z.array(z.string()).max(2).default([]),
});
export type PlannerResult = z.infer<typeof PlannerResult>;

export const IntentAction = z.enum([
  "select_concept",
  "nudge_stage",
  "regenerate_panel",
  "edit_panel",
  "lock_panel",
  "regenerate_concept",
  "regenerate_beat",
  "regenerate_character",
  "continue",
  "change_brief",
  "chat",
]);
export type IntentAction = z.infer<typeof IntentAction>;

/** Routes a free-text message onto an engine action. Indexes are 1-based (as the user refers to them). */
export const IntentResult = z.object({
  action: IntentAction,
  reply: z.string(),
  conceptIndex: z.number().int().optional(),
  panelIndex: z.number().int().optional(),
  beatIndex: z.number().int().optional(),
  characterIndex: z.number().int().optional(),
  instruction: z.string().optional(),
  briefField: z.string().optional(),
  briefValue: z.string().optional(),
  needsConfirm: z.boolean().default(false),
});
export type IntentResult = z.infer<typeof IntentResult>;
