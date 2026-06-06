import { z } from "zod";
import {
  Brief,
  Concept,
  Script,
  ScriptBeat,
  StyleAnchor,
  Panel,
} from "@/lib/domain/types";

/**
 * "Generation" schemas = what the LLM is asked to return.
 * They omit fields the engine assigns (ids, indexes, image URLs, status),
 * so the model only produces creative content and we own identity/wiring.
 */

export const BriefDraft = Brief.omit({ rawInput: true });
export type BriefDraft = z.infer<typeof BriefDraft>;

export const ConceptDraft = Concept.omit({ id: true });
export const ConceptsGen = z.object({ concepts: z.array(ConceptDraft).min(1) });

export const ScriptGen = Script;

/** A single beat (index is reassigned by the engine). */
export const BeatRegen = ScriptBeat.omit({ index: true });

export const StyleDraft = StyleAnchor.omit({ imageUrl: true });
export type StyleDraft = z.infer<typeof StyleDraft>;

export const CharacterDraft = z.object({
  name: z.string(),
  identityDescription: z.string(),
});
export const CharactersGen = z.object({
  characters: z.array(CharacterDraft).min(1),
});

export const PanelDraft = Panel.omit({
  id: true,
  index: true,
  referenceIds: true,
  imageUrl: true,
  status: true,
});
export const StoryboardGen = z.object({ panels: z.array(PanelDraft).min(1) });
