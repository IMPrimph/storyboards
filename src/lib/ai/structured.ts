import { z } from "zod";
import type { AiProvider } from "./types";

export interface GenerateObjectInput<T> {
  schema: z.ZodType<T>;
  prompt: string;
  system?: string;
  label?: string;
  images?: string[];
}

/** Pulls a JSON body out of a model reply, tolerating ```json fences and stray prose. */
export function extractJson(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return text.slice(firstBrace, lastBrace + 1).trim();
  }
  return text.trim();
}

/**
 * Generates a model reply and validates it against a zod schema.
 * Injects the schema's JSON Schema into the prompt so real models match the exact
 * field names/types/enums, and retries (up to 3x) with the actual validation error
 * fed back so the model self-corrects.
 */
export async function generateObject<T>(
  provider: AiProvider,
  input: GenerateObjectInput<T>,
): Promise<T> {
  let schemaHint = "";
  try {
    const jsonSchema = z.toJSONSchema(input.schema as z.ZodType);
    schemaHint = `\n\nReturn ONLY a JSON object that validates against this JSON Schema — use these EXACT field names, types, and enum values:\n${JSON.stringify(jsonSchema)}`;
  } catch {
    // schema not representable as JSON Schema — fall back to prose instructions
  }

  let lastError = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const correction =
      attempt === 0
        ? ""
        : `\n\nYour previous reply was INVALID: ${lastError}\nReturn corrected JSON only — no prose, no code fences.`;
    try {
      const raw = await provider.generateText({
        system: input.system,
        prompt: input.prompt + schemaHint + correction,
        json: true,
        label: input.label,
        images: input.images,
      });
      return input.schema.parse(JSON.parse(extractJson(raw)));
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  throw new Error(
    `generateObject failed for label="${input.label ?? ""}": ${lastError}`,
  );
}
