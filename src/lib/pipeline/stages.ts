import { generateObject } from "@/lib/ai/structured";
import type {
  AiProvider,
  GenerateImageInput,
  ImageReference,
} from "@/lib/ai/types";
import {
  type Brief,
  type CharacterRef,
  type Concept,
  type Panel,
  type Project,
  type ReferenceSet,
  type ScriptBeat,
  type StageId,
  type StyleAnchor,
} from "@/lib/domain/types";
import { newId } from "@/lib/util/id";
import {
  BeatRegen,
  CharacterDraft,
  CharactersGen,
  ConceptDraft,
  ConceptsGen,
  BriefDraft,
  ScriptGen,
  StoryboardGen,
  StyleDraft,
} from "./schemas";
import {
  CHARACTERS_SYSTEM,
  CONCEPT_SYSTEM,
  DEFAULT_BRAND_CONTEXT,
  INTAKE_SYSTEM,
  SCRIPT_SYSTEM,
  STATIC_SCRIPT_SYSTEM,
  STORYBOARD_SYSTEM,
  STYLE_SYSTEM,
} from "./prompts";
import type { ProgressReporter } from "./progress";

export interface StageContext {
  project: Project;
  provider: AiProvider;
  /** Optional natural-language nudge from the user (regeneration). */
  instruction?: string;
  /** Optional progress sink (used by the async job worker). */
  report?: ProgressReporter;
}

export type StageRunner = (ctx: StageContext) => Promise<Partial<Project>>;

const j = (x: unknown) => JSON.stringify(x, null, 2);
/** Prepends the project's brand context to a stage's system prompt (defaults to Meesho). */
const sys = (p: Project, body: string) =>
  `${p.brand?.trim() || DEFAULT_BRAND_CONTEXT}\n\n${body}`;
const nudge = (ctx: StageContext) =>
  ctx.instruction ? `\n\nAdjustment requested by the user: ${ctx.instruction}` : "";
const productLine = (p: Project) =>
  p.products.length
    ? `\n\nUploaded product photos (real SKUs to feature faithfully): ${p.products.map((x) => x.name).join(", ")}`
    : "";
const referenceLine = (p: Project) =>
  p.referenceImages.length
    ? `\n\nThe user attached ${p.referenceImages.length} reference ad image(s) to riff on — dissect them and adapt the approach to Meesho.`
    : "";

function languageInstruction(brief: Brief): string {
  const hi = brief.languages.includes("hi");
  const en = brief.languages.includes("en");
  if (hi && en)
    return "Write all dialogue/VO and on-screen text in natural Hinglish (Hindi mixed with English), the way Meesho ads do.";
  if (hi)
    return "Write ALL dialogue/VO and on-screen text in HINDI (Devanagari script) — no English except unavoidable brand/legal text.";
  return "Write all dialogue/VO and on-screen text in clear English.";
}

/** Appended to EVERY image prompt to control the rendered look. */
const styleDirective = (p: Project) =>
  p.renderStyle === "illustrated"
    ? " Polished, vibrant illustrated advertising style."
    : " Photorealistic cinematic advertising photography: real human actors with authentic, natural Indian features and real skin texture, shot on a professional camera with natural realistic lighting and shallow depth of field, true-to-life and richly detailed. NOT a cartoon, illustration, anime, or 3D render.";

function requireBrief(p: Project): Brief {
  if (!p.brief) throw new Error("brief not generated yet");
  return p.brief;
}

function requireConcept(p: Project): Concept {
  const list = p.concepts ?? [];
  const chosen = list.find((c) => c.id === p.selectedConceptId) ?? list[0];
  if (!chosen) throw new Error("no concept selected");
  return chosen;
}

export function referenceImageRefs(refs: ReferenceSet): ImageReference[] {
  const fromChars = refs.characters.flatMap((c) =>
    c.imageUrls.map((url) => ({ url, role: "character" as const })),
  );
  const fromProducts = refs.products.flatMap((p) =>
    p.imageUrls.map((url) => ({ url, role: "product" as const })),
  );
  const fromStyle: ImageReference[] = refs.style.imageUrl
    ? [{ url: refs.style.imageUrl, role: "style" as const }]
    : [];
  return [...fromChars, ...fromProducts, ...fromStyle];
}

// Gemini holds ~4 consistent people max; stay under it and never overload refs.
const MAX_CHARS_PER_FRAME = 3;

/** Picks the (≤3) cast members featured in a panel; falls back to the leads, never all. */
function charsInPanel(refs: ReferenceSet, names: string[]): CharacterRef[] {
  const leads = refs.characters.slice(0, 2);
  if (!names.length) return leads;
  const matched = refs.characters.filter((c) =>
    names.some((n) => {
      const a = c.name.toLowerCase();
      const b = n.toLowerCase();
      return a.includes(b) || b.includes(a);
    }),
  );
  return (matched.length ? matched : leads).slice(0, MAX_CHARS_PER_FRAME);
}

/** Reference images scoped to ONE panel: only its characters + products. */
function panelImageRefs(
  chars: CharacterRef[],
  refs: ReferenceSet,
): ImageReference[] {
  // Style is kept as TEXT (promptFragment) — passing the style board as an image
  // bleeds its content into frames, so only identity references go here.
  const fromChars = chars.flatMap((c) =>
    c.imageUrls.map((url) => ({ url, role: "character" as const })),
  );
  const fromProducts = refs.products.flatMap((p) =>
    p.imageUrls.map((url) => ({ url, role: "product" as const })),
  );
  return [...fromChars, ...fromProducts];
}

/** Textual identity lock injected into each panel prompt to stop wardrobe/face drift. */
function consistencyNote(chars: CharacterRef[], refs: ReferenceSet): string {
  const parts: string[] = [];
  if (chars.length) {
    parts.push(
      `RECURRING CHARACTERS IN THIS FRAME — render each to look IDENTICAL to their reference image: same face, hair, age, and the SAME outfit they wear in every other frame. ${chars
        .map((c) => `${c.name}: ${c.identityDescription}`)
        .join(" | ")}`,
    );
  }
  if (refs.products.length) {
    parts.push(
      `Show the EXACT product(s) from the reference photos, unchanged: ${refs.products.map((p) => p.name).join(", ")}.`,
    );
  }
  return parts.join(" ");
}

const NO_MONTAGE =
  " Render ONE cohesive scene in the chosen visual style — NOT a flat logo/CTA end-card, price card, or multi-image montage (the branded end card is added by editors later).";

/** Generates an image, returning the URL or the error message (never throws). */
async function tryImageUrl(
  provider: AiProvider,
  input: GenerateImageInput,
): Promise<{ url?: string; error?: string }> {
  try {
    return { url: (await provider.generateImage(input)).url };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.warn(`[storyboard] panel image failed: ${error}`);
    return { error };
  }
}

const runIntake: StageRunner = async (ctx) => {
  ctx.report?.({ current: 0, total: 1, message: "Reading your idea…" });
  const draft = await generateObject(ctx.provider, {
    label: "intake",
    schema: BriefDraft,
    system: sys(ctx.project, INTAKE_SYSTEM),
    prompt: `Raw user input:\n"""${ctx.project.rawInput}"""${productLine(ctx.project)}${referenceLine(ctx.project)}${nudge(ctx)}\n\nProduce the brief as JSON.`,
    images: ctx.project.referenceImages,
  });
  const brief: Brief = { ...draft, rawInput: ctx.project.rawInput };
  return { brief, adType: brief.adType };
};

const runConcept: StageRunner = async (ctx) => {
  const brief = requireBrief(ctx.project);
  ctx.report?.({ current: 0, total: 1, message: "Brainstorming angles…" });
  const { concepts } = await generateObject(ctx.provider, {
    label: "concept",
    schema: ConceptsGen,
    system: sys(ctx.project, CONCEPT_SYSTEM),
    prompt: `The user's ORIGINAL idea (verbatim):\n"""${ctx.project.rawInput}"""\n\nThroughline to honor: ${brief.throughline ?? brief.keyMessage}\n\nBrief:\n${j(brief)}${nudge(ctx)}\n\nReturn 3 concepts: #1 = a faithful execution of the user's idea; #2 & #3 = variations that still honor the throughline.`,
  });
  const withIds: Concept[] = concepts.map((c) => ({ ...c, id: newId() }));
  return { concepts: withIds, selectedConceptId: withIds[0]?.id };
};

const runScript: StageRunner = async (ctx) => {
  const brief = requireBrief(ctx.project);
  const concept = requireConcept(ctx.project);
  const isStatic = brief.adType === "static";
  ctx.report?.({
    current: 0,
    total: 1,
    message: isStatic ? "Designing compositions…" : "Writing the beat sheet…",
  });
  const script = await generateObject(ctx.provider, {
    label: "script",
    schema: ScriptGen,
    system: sys(ctx.project, isStatic ? STATIC_SCRIPT_SYSTEM : SCRIPT_SYSTEM),
    prompt: `The user's ORIGINAL idea (verbatim):\n"""${ctx.project.rawInput}"""${productLine(ctx.project)}\n\nThroughline: ${brief.throughline ?? brief.keyMessage}\n\nChosen concept:\n${j(concept)}\n\nBrief:\n${j(brief)}${nudge(ctx)}\n\n${isStatic ? "Produce 1-3 static composition variations as JSON." : "Write the beat sheet as JSON. If the user's idea specifies a structure, characters, products, or a punchline, follow them faithfully."} ${languageInstruction(brief)}`,
  });
  return { script };
};

const runReference: StageRunner = async (ctx) => {
  const brief = requireBrief(ctx.project);
  const concept = requireConcept(ctx.project);

  ctx.report?.({ current: 0, total: 2, message: "Defining the visual style…" });
  const styleDraft = await generateObject(ctx.provider, {
    label: "style",
    schema: StyleDraft,
    system: sys(ctx.project, STYLE_SYSTEM),
    prompt: `Throughline: ${brief.throughline ?? brief.keyMessage}\n\nBrief:\n${j(brief)}\n\nConcept:\n${j(concept)}${referenceLine(ctx.project)}${nudge(ctx)}\n\nDefine the style anchor as JSON. Render style = ${ctx.project.renderStyle}; ${ctx.project.renderStyle === "photoreal" ? "the promptFragment MUST describe a PHOTOREALISTIC, cinematic, real-photography look (real people, natural lighting — no cartoon/illustration)." : "describe a polished illustrated look."}`,
    images: ctx.project.referenceImages,
  });
  const styleImg = await tryImageUrl(ctx.provider, {
    prompt: `Style/mood reference board for an ad. ${styleDraft.promptFragment}.${styleDirective(ctx.project)}`,
    references: ctx.project.referenceImages.map((url) => ({
      url,
      role: "style" as const,
    })),
    aspectRatio: brief.aspectRatio,
    quality: "draft",
    label: "style-image",
  });
  const style: StyleAnchor = { ...styleDraft, imageUrl: styleImg.url };

  const charRefs: CharacterRef[] = [];
  if (brief.adType !== "static") {
    const { characters } = await generateObject(ctx.provider, {
      label: "characters",
      schema: CharactersGen,
      system: sys(ctx.project, CHARACTERS_SYSTEM),
      prompt: `Throughline: ${brief.throughline ?? brief.keyMessage}\n\nConcept:\n${j(concept)}\n\nScript:\n${j(ctx.project.script ?? {})}\n\nList the recurring characters THIS story needs as JSON.`,
    });
    for (let i = 0; i < characters.length; i++) {
      const c = characters[i];
      ctx.report?.({
        current: 1 + i,
        total: 1 + characters.length,
        message: `Designing cast (${i + 1}/${characters.length}): ${c.name}`,
      });
      const img = await tryImageUrl(ctx.provider, {
        prompt: `Character model sheet of ONE person on a plain neutral background: ${c.name} — ${c.identityDescription}. Show this SAME person in their SINGLE fixed outfit from 2-3 angles (front and 3/4), consistent face and clothing throughout. ${style.promptFragment}.${styleDirective(ctx.project)}`,
        aspectRatio: "1:1",
        quality: "draft",
        label: "character-image",
      });
      charRefs.push({
        id: newId(),
        name: c.name,
        identityDescription: c.identityDescription,
        imageUrls: img.url ? [img.url] : [],
      });
    }
  }

  const referenceSet: ReferenceSet = {
    characters: charRefs,
    products: ctx.project.products,
    style,
    layout: brief.layout,
  };
  return { referenceSet };
};

const runStoryboard: StageRunner = async (ctx) => {
  const brief = requireBrief(ctx.project);
  const script = ctx.project.script;
  const refs = ctx.project.referenceSet;
  if (!script) throw new Error("script not generated yet");
  if (!refs) throw new Error("reference set not generated yet");
  const concept = requireConcept(ctx.project);

  const isStatic = brief.adType === "static";
  ctx.report?.({
    current: 0,
    total: 1,
    message: isStatic ? "Composing the ad…" : "Planning the shots…",
  });
  const { panels: drafts } = await generateObject(ctx.provider, {
    label: "storyboard",
    schema: StoryboardGen,
    system: sys(ctx.project, STORYBOARD_SYSTEM),
    prompt: `Throughline: ${brief.throughline ?? brief.keyMessage}\n\nChosen concept:\n${j(concept)}\n\n${isStatic ? "Static composition variations" : "Script beats (one panel per beat, in order)"}:\n${j(script.beats)}\n\nCharacters: ${refs.characters.map((c) => c.name).join(", ") || "(none)"}\nProducts: ${refs.products.map((p) => p.name).join(", ") || "(none)"}\nStyle: ${refs.style.promptFragment}${nudge(ctx)}\n\n${isStatic ? "Produce one full standalone ad composition per variation." : "Produce one panel per beat. The frames in sequence must let an outsider follow the whole story."} ${languageInstruction(brief)}`,
  });

  // Frames render in PARALLEL — each carries the cast/product reference set for
  // consistency. (We dropped frame-to-frame chaining, which forced slow sequential
  // generation and added an extra reference that made the model more likely to
  // return text instead of an image.)
  let done = 0;
  ctx.report?.({
    current: 0,
    total: drafts.length,
    message: `Drawing ${drafts.length} frames…`,
  });
  const built = await Promise.all(
    drafts.map(async (d, i) => {
      const chars = charsInPanel(refs, d.characterNames ?? []);
      const storyNote = isStatic
        ? ""
        : ` (Beat ${i + 1} of: ${brief.throughline ?? brief.keyMessage}.)`;
      const references: ImageReference[] = panelImageRefs(chars, refs);
      const imagePrompt = `${d.imagePrompt ?? d.action}.${storyNote} ${consistencyNote(chars, refs)} ${refs.style.promptFragment}. ${brief.aspectRatio} composition.${styleDirective(ctx.project)}${NO_MONTAGE}`;
      const img = await tryImageUrl(ctx.provider, {
        prompt: imagePrompt,
        references,
        aspectRatio: brief.aspectRatio,
        quality: isStatic ? "hi-fi" : "draft",
        label: "panel",
      });
      ctx.report?.({
        current: ++done,
        total: drafts.length,
        message: `Drew frame ${done}/${drafts.length}`,
      });
      return { d, i, chars, imagePrompt, img };
    }),
  );

  const panels: Panel[] = [];
  let anyImageOk = false;
  let lastImageError: string | undefined;
  for (const { d, i, chars, imagePrompt, img } of built) {
    if (img.url) anyImageOk = true;
    else lastImageError = img.error;
    panels.push({
      ...d,
      id: newId(),
      index: i,
      referenceIds: chars.map((c) => c.id),
      imagePrompt,
      imageUrl: img.url,
      status: "draft",
    });
  }
  if (panels.length > 0 && !anyImageOk) {
    throw new Error(
      `Every panel image failed to generate: ${lastImageError ?? "unknown error"}`,
    );
  }
  return { storyboard: { panels } };
};

export const STAGE_RUNNERS: Record<StageId, StageRunner> = {
  intake: runIntake,
  concept: runConcept,
  script: runScript,
  reference: runReference,
  storyboard: runStoryboard,
  export: async () => ({}),
};

// --- Per-node regeneration (each conditioned on its locked neighbors for coherence) ---

/** Regenerate ONE concept variation, kept distinct from the others on the same brief. */
export async function regenerateConcept(
  project: Project,
  conceptId: string,
  provider: AiProvider,
  instruction?: string,
): Promise<Project> {
  const brief = requireBrief(project);
  const concepts = project.concepts ?? [];
  const target = concepts.find((c) => c.id === conceptId);
  if (!target) throw new Error("concept not found");
  const others = concepts.filter((c) => c.id !== conceptId);
  const draft = await generateObject(provider, {
    label: "concept-regen",
    schema: ConceptDraft,
    system: sys(project, CONCEPT_SYSTEM),
    prompt: `The user's ORIGINAL idea:\n"""${project.rawInput}"""\n\nBrief:\n${j(brief)}\n\nThe OTHER concepts already in play — stay DISTINCT from these, but honor the same brief and throughline (${brief.throughline ?? brief.keyMessage}):\n${j(others)}\n\nRegenerate ONE replacement for the concept titled "${target.title}".${instruction ? ` Direction: ${instruction}.` : ""} Return a single concept as JSON.`,
  });
  const updated: Concept = { ...draft, id: target.id };
  return {
    ...project,
    concepts: concepts.map((c) => (c.id === conceptId ? updated : c)),
  };
}

/** Regenerate ONE beat so it bridges its neighbors — same story, tone, cast. */
export async function regenerateBeat(
  project: Project,
  index: number,
  provider: AiProvider,
  instruction?: string,
): Promise<Project> {
  const brief = requireBrief(project);
  const concept = requireConcept(project);
  const script = project.script;
  if (!script) throw new Error("no script");
  const beat = script.beats.find((b) => b.index === index);
  if (!beat) throw new Error("beat not found");
  const before = script.beats.find((b) => b.index === index - 1);
  const after = script.beats.find((b) => b.index === index + 1);
  const draft = await generateObject(provider, {
    label: "beat-regen",
    schema: BeatRegen,
    system: sys(project, SCRIPT_SYSTEM),
    prompt: `Throughline: ${brief.throughline ?? brief.keyMessage}\n\nConcept:\n${j(concept)}\n\nThe FULL beat sheet (context):\n${j(script.beats)}\n\nRewrite ONLY beat ${index} so it bridges ${before ? `the previous beat (#${before.index}: ${before.action})` : "the opening"} and ${after ? `the next beat (#${after.index}: ${after.action})` : "the ending"} — same story, tone, cast, products and language as the rest.${instruction ? ` Direction: ${instruction}.` : ""} Return the single beat as JSON. ${languageInstruction(brief)}`,
  });
  const newBeat: ScriptBeat = { ...draft, index };
  return {
    ...project,
    script: {
      ...script,
      beats: script.beats.map((b) => (b.index === index ? newBeat : b)),
    },
  };
}

/** Regenerate ONE character (identity + model sheet), matched to the rest of the cast. */
export async function regenerateCharacter(
  project: Project,
  charId: string,
  provider: AiProvider,
  instruction?: string,
): Promise<Project> {
  const refs = project.referenceSet;
  if (!refs) throw new Error("no reference set");
  const target = refs.characters.find((c) => c.id === charId);
  if (!target) throw new Error("character not found");
  const others = refs.characters.filter((c) => c.id !== charId);
  const draft = await generateObject(provider, {
    label: "character-regen",
    schema: CharacterDraft,
    system: sys(project, CHARACTERS_SYSTEM),
    prompt: `Regenerate ONE character to replace "${target.name}". It MUST belong to the SAME world as the rest of the cast — match their era, region, ethnicity, and styling (no odd-one-out).\n\nThe OTHER characters:\n${j(others)}\n\nStyle: ${refs.style.promptFragment}.${instruction ? ` Change requested: ${instruction}.` : ""} Return one character (name + identityDescription) as JSON.`,
  });
  const img = await tryImageUrl(provider, {
    prompt: `Character model sheet of ONE person on a plain neutral background: ${draft.name} — ${draft.identityDescription}. Same world, era and styling as the rest of the cast. Show this SAME person in their SINGLE fixed outfit from 2-3 angles. ${refs.style.promptFragment}.${styleDirective(project)}`,
    aspectRatio: "1:1",
    quality: "draft",
    label: "character-image",
  });
  const updated: CharacterRef = {
    ...target,
    name: draft.name,
    identityDescription: draft.identityDescription,
    imageUrls: img.url ? [img.url] : target.imageUrls,
  };
  return {
    ...project,
    referenceSet: {
      ...refs,
      characters: refs.characters.map((c) => (c.id === charId ? updated : c)),
    },
  };
}
