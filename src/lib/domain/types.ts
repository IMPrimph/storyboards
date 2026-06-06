import { z } from "zod";

/**
 * Domain model for the Ad Storyboard Copilot.
 *
 * A `Project` accumulates editable artifacts as it moves through the pipeline:
 *   Brief → Concepts → Script → ReferenceSet → Storyboard → Export
 *
 * Schemas are the source of truth; TS types are inferred from them so the
 * runtime validation (used when parsing LLM output) and the compile-time
 * types can never drift apart.
 */

export const AdType = z.enum(["video", "static"]);
export type AdType = z.infer<typeof AdType>;

export const AspectRatio = z.enum(["9:16", "1:1", "16:9"]);
export type AspectRatio = z.infer<typeof AspectRatio>;

export const Language = z.enum(["en", "hi"]);
export type Language = z.infer<typeof Language>;

export const RenderStyle = z.enum(["photoreal", "illustrated"]);
export type RenderStyle = z.infer<typeof RenderStyle>;

/** Structural brand rules that DO belong in the storyboard (as annotations). */
export const BrandLayoutSpec = z.object({
  aspectRatio: AspectRatio,
  logoZone: z.string().optional(), // e.g. "bottom-left"
  ctaZone: z.string().optional(), // e.g. "lower-third"
  safeMargins: z.string().optional(),
  palette: z.array(z.string()).default([]),
});
export type BrandLayoutSpec = z.infer<typeof BrandLayoutSpec>;

export const Brief = z.object({
  objective: z.string(),
  adType: AdType,
  audience: z.string(),
  keyMessage: z.string(),
  /**
   * One vivid sentence capturing the ad's core story + mechanic, kept FAITHFUL
   * to the user's input. Carried verbatim into every later stage to stop drift.
   * Optional so projects created before this field still parse.
   */
  throughline: z.string().optional(),
  offer: z.string().optional(),
  tone: z.string(),
  aspectRatio: AspectRatio,
  durationSeconds: z.number().int().positive().optional(), // video only
  languages: z.array(Language).min(1),
  layout: BrandLayoutSpec,
  /** Finishing rules deferred to editors (exact assets, fonts, legal copy). */
  finishingChecklist: z.array(z.string()).default([]),
  rawInput: z.string(),
});
export type Brief = z.infer<typeof Brief>;

export const Concept = z.object({
  id: z.string(),
  title: z.string(),
  hook: z.string(),
  premise: z.string(),
  emotionalPayoff: z.string(),
  whyItWorks: z.string(),
  visualDirection: z.string(),
});
export type Concept = z.infer<typeof Concept>;

export const ScriptBeat = z.object({
  index: z.number().int().nonnegative(),
  sceneDescription: z.string(),
  action: z.string(),
  dialogueOrVO: z.string().optional(),
  onScreenText: z.string().optional(),
  durationSeconds: z.number().positive(),
});
export type ScriptBeat = z.infer<typeof ScriptBeat>;

export const Script = z.object({
  beats: z.array(ScriptBeat).min(1),
  totalDurationSeconds: z.number().positive(),
});
export type Script = z.infer<typeof Script>;

export const CharacterRef = z.object({
  id: z.string(),
  name: z.string(),
  identityDescription: z.string(),
  imageUrls: z.array(z.string()).default([]),
});
export type CharacterRef = z.infer<typeof CharacterRef>;

export const ProductRef = z.object({
  id: z.string(),
  name: z.string(),
  imageUrls: z.array(z.string()).default([]),
});
export type ProductRef = z.infer<typeof ProductRef>;

export const StyleAnchor = z.object({
  description: z.string(),
  promptFragment: z.string(),
  imageUrl: z.string().optional(),
});
export type StyleAnchor = z.infer<typeof StyleAnchor>;

export const ReferenceSet = z.object({
  characters: z.array(CharacterRef).default([]),
  products: z.array(ProductRef).default([]),
  style: StyleAnchor,
  layout: BrandLayoutSpec,
});
export type ReferenceSet = z.infer<typeof ReferenceSet>;

export const PanelStatus = z.enum(["draft", "locked"]);
export type PanelStatus = z.infer<typeof PanelStatus>;

export const Panel = z.object({
  id: z.string(),
  index: z.number().int().nonnegative(),
  beatIndex: z.number().int().nonnegative(),
  shotType: z.string(), // e.g. "CU", "MS", "WS", "establishing"
  cameraNote: z.string(), // angle / movement
  action: z.string(),
  /** Names of the cast members who appear in this frame (drives per-panel reference scoping). */
  characterNames: z.array(z.string()).default([]),
  dialogueOrVO: z.string().optional(),
  onScreenText: z.string().optional(),
  durationSeconds: z.number().positive(),
  transitionToNext: z.string(), // cut, dissolve, fade...
  sfxCue: z.string().optional(),
  layoutAnnotations: z.array(z.string()).default([]),
  referenceIds: z.array(z.string()).default([]),
  imagePrompt: z.string().optional(),
  imageUrl: z.string().optional(),
  status: PanelStatus.default("draft"),
});
export type Panel = z.infer<typeof Panel>;

export const Storyboard = z.object({
  panels: z.array(Panel).default([]),
});
export type Storyboard = z.infer<typeof Storyboard>;

export const Message = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  text: z.string(),
  createdAt: z.string(),
  /** text = normal turn; question = an intake follow-up; status = generation narration. */
  kind: z.enum(["text", "question", "status"]).default("text"),
});
export type Message = z.infer<typeof Message>;

export const STAGE_ORDER = [
  "intake",
  "concept",
  "script",
  "reference",
  "storyboard",
  "export",
] as const;

export const StageId = z.enum(STAGE_ORDER);
export type StageId = z.infer<typeof StageId>;

export const Project = z.object({
  id: z.string(),
  title: z.string(),
  createdAt: z.string(),
  rawInput: z.string(),
  currentStage: StageId,
  adType: AdType.default("video"),
  /** Visual look of generated frames. Photoreal by default (cinematic, real people). */
  renderStyle: RenderStyle.default("photoreal"),
  /** Brand context string prepended to every prompt. Defaults to Meesho when unset. */
  brand: z.string().optional(),
  /** Real product photos uploaded by the user (for product/SKU ads). */
  products: z.array(ProductRef).default([]),
  /** Reference ad image(s) to "riff on" — dissected via vision at intake. */
  referenceImages: z.array(z.string()).default([]),
  brief: Brief.optional(),
  concepts: z.array(Concept).optional(),
  selectedConceptId: z.string().optional(),
  script: Script.optional(),
  referenceSet: ReferenceSet.optional(),
  storyboard: Storyboard.optional(),
  /** Conversational thread (chat workspace). */
  messages: z.array(Message).default([]),
  /** True when intake follow-up question(s) were asked and we're awaiting the answer. */
  intakePending: z.boolean().default(false),
  /** Set when this project was forked from another (provenance). */
  parentId: z.string().optional(),
});
export type Project = z.infer<typeof Project>;

/** Returns the stage immediately after `stage`, or null if it's the last one. */
export function nextStage(stage: StageId): StageId | null {
  const i = STAGE_ORDER.indexOf(stage);
  if (i < 0 || i >= STAGE_ORDER.length - 1) return null;
  return STAGE_ORDER[i + 1];
}
