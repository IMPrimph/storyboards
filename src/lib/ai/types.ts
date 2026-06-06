/**
 * The swappable AI seam. Pipeline logic NEVER names a vendor — it talks to
 * this interface. Concrete adapters (fake, OpenAI, image aggregators) implement
 * it, so models can be replaced without touching the pipeline.
 */

export interface GenerateTextInput {
  system?: string;
  prompt: string;
  /** Hint that the reply must be JSON (real providers set response_format). */
  json?: boolean;
  /** Stage hint used by the FakeProvider to return canned output; ignored by real providers. */
  label?: string;
  /** Image references for vision (e.g. dissecting a reference ad). Ignored by the FakeProvider. */
  images?: string[];
}

export type ImageQuality = "draft" | "clean" | "hi-fi";

export interface ImageReference {
  url: string;
  role?: "character" | "product" | "style";
}

export interface GenerateImageInput {
  prompt: string;
  references?: ImageReference[];
  aspectRatio?: string;
  quality?: ImageQuality;
  label?: string;
}

export interface GeneratedImage {
  /** A URL the browser can render: a remote https URL or a data: URL. */
  url: string;
}

export interface EditImageInput {
  imageUrl: string;
  prompt: string;
  references?: ImageReference[];
}

export interface AiProvider {
  readonly name: string;
  generateText(input: GenerateTextInput): Promise<string>;
  generateImage(input: GenerateImageInput): Promise<GeneratedImage>;
  /** Optional: reference-guided edit/inpaint for fixing a single panel in place. */
  editImage?(input: EditImageInput): Promise<GeneratedImage>;
}
