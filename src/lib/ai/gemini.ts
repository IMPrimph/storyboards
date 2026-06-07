import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { newId } from "@/lib/util/id";
import { resolveImageBytes } from "./images";
import type {
  GenerateImageInput,
  GeneratedImage,
  GenerateTextInput,
} from "./types";

const GEN_DIR = join(process.cwd(), "public", "generated");

interface GeminiPart {
  text?: string;
  inlineData?: { data?: string; mimeType?: string };
}
interface GeminiResponse {
  candidates?: { content?: { parts?: GeminiPart[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string };
}

const TEXT_MODEL = () => process.env.GEMINI_TEXT_MODEL || "gemini-2.5-flash";

/**
 * Text + structured JSON via Gemini `generateContent`.
 * Mirrors the OpenAI adapter's contract so the pipeline is provider-agnostic:
 * `system` → systemInstruction, `images` → inlineData parts, `json` → JSON mime type.
 */
export async function geminiGenerateText(
  input: GenerateTextInput,
): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const model = TEXT_MODEL();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const parts: unknown[] = [{ text: input.prompt }];
  for (const imageUrl of input.images ?? []) {
    const { mimeType, base64 } = await resolveImageBytes(imageUrl);
    if (mimeType.includes("svg")) continue; // Gemini can't ingest SVG
    parts.push({ inline_data: { mime_type: mimeType, data: base64 } });
  }

  const body: Record<string, unknown> = {
    contents: [{ role: "user", parts }],
  };
  if (input.system) {
    body.systemInstruction = { parts: [{ text: input.system }] };
  }
  if (input.json) {
    body.generationConfig = { responseMimeType: "application/json" };
  }

  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  const data = (await res.json()) as GeminiResponse;
  if (!res.ok || data.error) {
    throw new Error(
      `Gemini ${res.status}: ${data.error?.message ?? "unknown error"}`,
    );
  }
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .map((part) => part.text ?? "")
    .join("")
    .trim();
  if (!text) {
    const finish = data.candidates?.[0]?.finishReason;
    const block = data.promptFeedback?.blockReason;
    throw new Error(
      `Gemini returned no text (finishReason=${finish ?? "?"}${block ? `, blocked=${block}` : ""})`,
    );
  }
  return text;
}

/** Generates an image with Gemini ("Nano Banana"), threading reference images for consistency. */
export async function geminiGenerateImage(
  input: GenerateImageInput,
): Promise<GeneratedImage> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const draftModel = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
  const hifiModel = process.env.GEMINI_IMAGE_MODEL_HIFI || "gemini-3.1-flash-image";
  const model =
    input.quality === "hi-fi" || input.quality === "clean"
      ? hifiModel
      : draftModel;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  // Resolve reference images once (Gemini can't ingest SVG).
  const refParts: { inline_data: { mime_type: string; data: string } }[] = [];
  for (const ref of input.references ?? []) {
    const { mimeType, base64 } = await resolveImageBytes(ref.url);
    if (mimeType.includes("svg")) continue;
    refParts.push({ inline_data: { mime_type: mimeType, data: base64 } });
  }

  const generationConfig: Record<string, unknown> = {
    responseModalities: ["TEXT", "IMAGE"],
  };
  // Enforce aspect ratio in the API (the model ignores it in the text prompt).
  if (input.aspectRatio) {
    generationConfig.imageConfig = { aspectRatio: input.aspectRatio };
  }

  // gemini-2.5-flash-image intermittently replies with TEXT instead of an image,
  // especially when reference images are attached. Identical immediate retries
  // don't help, so we escalate: add an explicit "output an image" directive, then
  // as a last resort drop the references (a plain generation reliably returns one).
  const MAX = 4;
  let lastError = "Gemini returned no image";
  for (let attempt = 0; attempt < MAX; attempt++) {
    const dropRefs = attempt === MAX - 1 && refParts.length > 0;
    const directive =
      attempt >= 1
        ? "\n\nOutput the generated image itself. Do NOT reply with a text description."
        : "";
    const parts: unknown[] = [
      { text: input.prompt + directive },
      ...(dropRefs ? [] : refParts),
    ];
    const body = JSON.stringify({ contents: [{ parts }], generationConfig });
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body,
        signal: AbortSignal.timeout(90_000),
      });
      const data = (await res.json()) as GeminiResponse;
      if (!res.ok || data.error) {
        lastError = `Gemini ${res.status}: ${data.error?.message ?? "unknown error"}`;
      } else {
        const imgPart = (data.candidates?.[0]?.content?.parts ?? []).find(
          (p) => p.inlineData?.data,
        );
        if (imgPart?.inlineData?.data) {
          const mime = imgPart.inlineData.mimeType || "image/png";
          const ext =
            mime.includes("jpeg") || mime.includes("jpg")
              ? "jpg"
              : mime.includes("webp")
                ? "webp"
                : "png";
          await mkdir(GEN_DIR, { recursive: true });
          const file = `${newId()}.${ext}`;
          await writeFile(
            join(GEN_DIR, file),
            Buffer.from(imgPart.inlineData.data, "base64"),
          );
          return { url: `/generated/${file}` };
        }
        const finish = data.candidates?.[0]?.finishReason;
        const block = data.promptFeedback?.blockReason;
        lastError = `Gemini returned no image (finishReason=${finish ?? "?"}${block ? `, blocked=${block}` : ""}${dropRefs ? ", refs-dropped" : ""})`;
      }
    } catch (e) {
      lastError = `Gemini request failed: ${e instanceof Error ? e.message : String(e)}`;
    }
    if (attempt < MAX - 1) {
      console.warn(
        `[gemini] image attempt ${attempt + 1}/${MAX}: ${lastError} — retrying`,
      );
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  throw new Error(lastError);
}
