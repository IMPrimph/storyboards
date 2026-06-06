import { geminiGenerateImage } from "./gemini";
import { openaiGenerateText } from "./openai";
import type {
  AiProvider,
  EditImageInput,
  GenerateImageInput,
  GeneratedImage,
  GenerateTextInput,
} from "./types";

/** Real provider: OpenAI for text/structured output, Gemini for image generation/editing. */
export class RealProvider implements AiProvider {
  readonly name = "real(openai+gemini)";

  generateText(input: GenerateTextInput): Promise<string> {
    return openaiGenerateText(input);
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
