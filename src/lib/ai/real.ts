import { geminiGenerateImage, geminiGenerateText } from "./gemini";
import type {
  AiProvider,
  EditImageInput,
  GenerateImageInput,
  GeneratedImage,
  GenerateTextInput,
} from "./types";

// NOTE: text now runs through Gemini too, so a single GEMINI_API_KEY powers the
// whole pipeline. The OpenAI adapter (./openai) is left in place as a dormant,
// drop-in alternative — swap `geminiGenerateText` back to `openaiGenerateText`
// here (and set OPENAI_API_KEY) to restore the OpenAI text path.
/** Real provider: Gemini for both text/structured output and image generation/editing. */
export class RealProvider implements AiProvider {
  readonly name = "real(gemini)";

  generateText(input: GenerateTextInput): Promise<string> {
    return geminiGenerateText(input);
  }

  generateImage(input: GenerateImageInput): Promise<GeneratedImage> {
    return geminiGenerateImage(input);
  }

  editImage(input: EditImageInput): Promise<GeneratedImage> {
    return geminiGenerateImage({
      prompt: input.prompt,
      references: [
        { url: input.imageUrl, role: "style" },
        ...(input.references ?? []),
      ],
    });
  }
}
