import { resolveToDataUrl } from "./images";
import type { GenerateTextInput } from "./types";

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";

interface ChatResponse {
  choices?: { message?: { content?: string } }[];
  error?: { message?: string; type?: string };
}

/** Text + structured JSON via OpenAI Chat Completions. */
export async function openaiGenerateText(
  input: GenerateTextInput,
): Promise<string> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY is not set");
  const model = process.env.OPENAI_TEXT_MODEL || "gpt-4.1";

  const messages: { role: string; content: unknown }[] = [];
  if (input.system) messages.push({ role: "system", content: input.system });
  if (input.images?.length) {
    const parts: unknown[] = [{ type: "text", text: input.prompt }];
    for (const url of input.images) {
      parts.push({
        type: "image_url",
        image_url: { url: await resolveToDataUrl(url) },
      });
    }
    messages.push({ role: "user", content: parts });
  } else {
    messages.push({ role: "user", content: input.prompt });
  }

  const body: Record<string, unknown> = { model, messages };
  if (input.json) body.response_format = { type: "json_object" };

  const res = await fetch(OPENAI_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${key}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });

  const data = (await res.json()) as ChatResponse;
  if (!res.ok || data.error) {
    throw new Error(`OpenAI ${res.status}: ${data.error?.message ?? "unknown error"}`);
  }
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new Error("OpenAI returned no text content");
  }
  return content;
}
