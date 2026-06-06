import type {
  AiProvider,
  GenerateImageInput,
  GeneratedImage,
  GenerateTextInput,
} from "./types";

/**
 * Deterministic provider for tests and offline development (no API keys).
 * generateText returns canned, schema-valid JSON keyed by the stage `label`;
 * generateImage returns an inline SVG placeholder showing the prompt.
 */

const CANNED: Record<string, unknown> = {
  planner: { reflection: "Got it — let's build this.", ready: true, questions: [] },
  intent: { action: "chat", reply: "Got it!", needsConfirm: false },
  "concept-regen": {
    title: "Fresh Angle",
    hook: "A new take on the same idea.",
    premise: "A reworked premise that still honors the brief.",
    emotionalPayoff: "A satisfying, on-brand twist.",
    whyItWorks: "Distinct from the others, same throughline.",
    visualDirection: "Bright, festive, photoreal.",
  },
  "beat-regen": {
    sceneDescription: "A reworked scene that bridges its neighbors.",
    action: "The character does the new bridging action.",
    dialogueOrVO: "A fresh line.",
    onScreenText: "New on-screen text.",
    durationSeconds: 4,
  },
  "character-regen": {
    name: "Recast Character",
    identityDescription:
      "An Indian woman in her early 30s, warm smile, matching the rest of the cast's era and styling.",
  },
  intake: {
    objective: "Drive awareness and traffic for Meesho's June Mega Sale",
    adType: "video",
    audience: "Value-conscious Tier-2/3 shoppers across small-town India",
    keyMessage:
      "Meesho's June sale has prices so low you'll want to tell the whole village",
    throughline:
      "A village head rides a caravan with a mic announcing Meesho's unbelievable June sale, and the whole village reacts in delight.",
    offer: "Up to 80% off — June Mega Sale",
    tone: "funny, loud, warm, relatable",
    aspectRatio: "9:16",
    durationSeconds: 30,
    languages: ["en"],
    layout: {
      aspectRatio: "9:16",
      logoZone: "bottom-left",
      ctaZone: "lower-third",
      safeMargins: "10% all sides",
      palette: ["#f43397", "#ffffff"],
    },
    finishingChecklist: [
      "Place official Meesho logo bottom-left",
      "Add '*T&C apply' legal super",
      "Use brand pink #f43397 for the CTA button",
    ],
  },
  concept: {
    concepts: [
      {
        title: "The Caravan Crier",
        hook: "A village head hijacks a caravan with a mic to announce the sale",
        premise:
          "The most trusted voice in the village rolls down the lane shouting the deals",
        emotionalPayoff: "belonging + FOMO",
        whyItWorks: "Authority figure + humor makes the sale feel like big news",
        visualDirection: "sun-lit dusty village lane, festive, candid",
      },
      {
        title: "WhatsApp Wildfire",
        hook: "One screenshot of a price sets off a forwarding frenzy",
        premise: "A too-good deal spreads village-to-village via forwards",
        emotionalPayoff: "shared discovery",
        whyItWorks: "Mirrors how deals actually spread in Bharat",
        visualDirection: "phone screens, split-screen forwards, kinetic",
      },
      {
        title: "The Disbelieving Shopkeeper",
        hook: "A local shopkeeper can't believe Meesho beats his prices",
        premise: "Comic rivalry between the kirana store and the app",
        emotionalPayoff: "playful triumph",
        whyItWorks: "Relatable everyday tension, light humor",
        visualDirection: "cramped colorful shop interior, warm light",
      },
    ],
  },
  script: {
    beats: [
      {
        index: 0,
        sceneDescription: "Dusty village lane at golden hour",
        action: "A caravan rolls in; the village head stands atop with a mic",
        dialogueOrVO: "Suno suno! Meesho sale aa gayi!",
        onScreenText: "June Mega Sale",
        durationSeconds: 10,
      },
      {
        index: 1,
        sceneDescription: "Villagers gather, phones out",
        action: "Crowd reacts in delighted disbelief at the prices",
        dialogueOrVO: "Itna sasta?!",
        onScreenText: "Up to 80% off",
        durationSeconds: 12,
      },
      {
        index: 2,
        sceneDescription: "Close on the Meesho app",
        action: "A shopper taps 'Shop now'",
        dialogueOrVO: "Abhi kharido!",
        onScreenText: "Shop the June Sale on Meesho",
        durationSeconds: 8,
      },
    ],
    totalDurationSeconds: 30,
  },
  style: {
    description:
      "Warm golden-hour small-town India, festive and bright, candid documentary feel",
    promptFragment:
      "warm golden-hour lighting, vibrant festive Indian small-town setting, candid documentary style, saturated colors",
  },
  characters: {
    characters: [
      {
        name: "Pradhan ji",
        identityDescription:
          "60-year-old village head, white kurta, Nehru cap, grey moustache, round glasses, hearty grin",
      },
      {
        name: "Sunita",
        identityDescription:
          "30-year-old woman in a bright pink saree, holding a smartphone, expressive and excited",
      },
    ],
  },
  storyboard: {
    panels: [
      {
        beatIndex: 0,
        shotType: "WS",
        cameraNote: "low-angle establishing, slow push-in",
        action: "Caravan rolls into the lane, Pradhan ji atop with a mic",
        dialogueOrVO: "Suno suno! Meesho sale aa gayi!",
        onScreenText: "June Mega Sale",
        durationSeconds: 10,
        transitionToNext: "cut",
        sfxCue: "dhol beat + crowd murmur",
        layoutAnnotations: ["logo: bottom-left", "title super: upper third"],
        imagePrompt:
          "Wide low-angle shot of a colorful caravan rolling into a dusty Indian village lane at golden hour, Pradhan ji standing on top holding a microphone, villagers turning to look",
      },
      {
        beatIndex: 1,
        shotType: "MS",
        cameraNote: "handheld, slight pan across crowd",
        action: "Villagers gather, Sunita reacts in disbelief at her phone",
        dialogueOrVO: "Itna sasta?!",
        onScreenText: "Up to 80% off",
        durationSeconds: 12,
        transitionToNext: "cut",
        sfxCue: "record-scratch + gasp",
        layoutAnnotations: ["CTA zone reserved: lower-third"],
        imagePrompt:
          "Medium shot of a delighted village crowd, Sunita in a bright pink saree staring at her smartphone in disbelief, others crowding around",
      },
      {
        beatIndex: 2,
        shotType: "CU",
        cameraNote: "static close-up on phone screen",
        action: "A finger taps 'Shop now' in the Meesho app",
        dialogueOrVO: "Abhi kharido!",
        onScreenText: "Shop the June Sale on Meesho",
        durationSeconds: 8,
        transitionToNext: "fade",
        sfxCue: "upbeat sting",
        layoutAnnotations: ["logo: bottom-left", "CTA button: lower-third"],
        imagePrompt:
          "Close-up of a smartphone showing a shopping app with a prominent Shop Now button, a finger about to tap it, warm bokeh village background",
      },
    ],
  },
};

function svgPlaceholder(text: string): string {
  const safe = text.replace(/[<>&]/g, " ").slice(0, 90);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="960"><rect width="100%" height="100%" fill="#1f2937"/><text x="50%" y="48%" fill="#f9fafb" font-family="sans-serif" font-size="20" text-anchor="middle">[fake frame]</text><text x="50%" y="54%" fill="#9ca3af" font-family="sans-serif" font-size="15" text-anchor="middle">${safe}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export class FakeProvider implements AiProvider {
  readonly name = "fake";

  async generateText(input: GenerateTextInput): Promise<string> {
    const label = input.label ?? "";
    if (label === "intent") {
      const go = /\b(go|draw|build|looks good|next|continue|yes)\b/.test(
        input.prompt.toLowerCase(),
      );
      return JSON.stringify({
        action: go ? "continue" : "chat",
        reply: go ? "Drawing…" : "Got it!",
        needsConfirm: false,
      });
    }
    if (label in CANNED) return JSON.stringify(CANNED[label]);
    return JSON.stringify({ note: "no canned reply for label", label });
  }

  async generateImage(input: GenerateImageInput): Promise<GeneratedImage> {
    return { url: svgPlaceholder(input.prompt) };
  }
}
