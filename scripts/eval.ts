/**
 * Eval harness — runs a batch of diverse briefs through the full pipeline,
 * scores each storyboard with a vision judge (character/style consistency +
 * story coherence), and estimates cost per ad. Run: `npx tsx scripts/eval.ts`.
 *
 * Requires AI_PROVIDER keys in .env (loaded below). This spends real money.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { RealProvider } from "@/lib/ai/real";
import { generateObject } from "@/lib/ai/structured";
import type {
  AiProvider,
  EditImageInput,
  GeneratedImage,
  GenerateImageInput,
  GenerateTextInput,
} from "@/lib/ai/types";
import {
  type AdType,
  type Language,
  Project,
  type RenderStyle,
} from "@/lib/domain/types";
import { advanceStage, runStage } from "@/lib/pipeline/engine";
import { newId } from "@/lib/util/id";

// --- load .env (no dependency) ---
try {
  for (const line of readFileSync(".env", "utf8").split("\n")) {
    const m = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch {
  /* rely on ambient env */
}
process.env.AI_PROVIDER = "real";

// --- rough cost model (USD), clearly an estimate ---
const COST = { text: 0.02, imgDraft: 0.04, imgHifi: 0.13 };

class CountingProvider implements AiProvider {
  readonly name = "counting";
  text = 0;
  imgDraft = 0;
  imgHifi = 0;
  constructor(private inner: AiProvider) {}
  generateText(i: GenerateTextInput): Promise<string> {
    this.text++;
    return this.inner.generateText(i);
  }
  generateImage(i: GenerateImageInput): Promise<GeneratedImage> {
    if (i.quality === "hi-fi" || i.quality === "clean") this.imgHifi++;
    else this.imgDraft++;
    return this.inner.generateImage(i);
  }
  editImage(i: EditImageInput): Promise<GeneratedImage> {
    return this.inner.editImage!(i);
  }
  estCost(): number {
    return (
      this.text * COST.text +
      this.imgDraft * COST.imgDraft +
      this.imgHifi * COST.imgHifi
    );
  }
}

interface EvalBrief {
  name: string;
  rawInput: string;
  adType?: AdType;
  renderStyle?: RenderStyle;
  languages?: Language[];
  brand?: string;
  stress: string; // what consistency challenge this tests
}

const TANISHQ =
  "You are a senior creative strategist for Tanishq — India's most-loved premium jewellery brand (a Tata brand). Audience: women 25+, upper and upper-middle class, progressive yet rooted in tradition. Tanishq advertising is EMOTIONAL and culture-led — it makes relationships, identity and belonging the hero, not the product itself: weddings (Rivaah bridal), festivals (Diwali), mother-daughter and family moments, modern inclusive women. Tone: warm, elegant, premium, cinematic, aspirational. Aesthetic: rich warm lighting, ornate Indian interiors, elegant ethnic/festive wear, gold and diamond jewellery shown with reverence.";

const BRIEFS: EvalBrief[] = [
  {
    name: "The Heirloom",
    brand: TANISHQ,
    stress: "2 recurring chars (mother + daughter) across a tender emotional arc",
    rawInput:
      "On her engagement day, a mother gently clasps her own wedding gold necklace around her grown daughter's neck — a tender mother-daughter moment passing down an heirloom. Tanishq.",
  },
  {
    name: "Rivaah Bride",
    brand: TANISHQ,
    stress: "1 recurring char (bride) + product hero across getting-ready beats",
    rawInput:
      "A modern bride getting ready on her wedding morning — quiet, confident close-ups of her face and her Tanishq Rivaah bridal jewellery as she takes a calm breath before her ceremony.",
  },
  {
    name: "Diwali Homecoming",
    brand: TANISHQ,
    stress: "2-3 recurring chars (daughter + mother) across festive scenes",
    rawInput:
      "A daughter returns home for Diwali; as they light diyas together, her mother surprises her with a pair of Tanishq earrings. Warm festive homecoming.",
  },
  {
    name: "Anniversary Surprise",
    brand: TANISHQ,
    stress: "2 recurring chars (husband + wife) in one intimate dinner scene",
    rawInput:
      "At an intimate anniversary dinner, a husband secretly slips a Tanishq diamond pendant into his wife's palm, then fastens it around her neck; her delighted, moved reaction.",
  },
  {
    name: "Rivaah Bridal Static",
    brand: TANISHQ,
    adType: "static",
    stress: "static premium jewellery poster across variations",
    rawInput:
      "Premium poster for a Rivaah bridal gold necklace set — elegant headline 'The Wedding Edit', a 'Book an Appointment' CTA, rich maroon-and-gold festive backdrop, the necklace as hero.",
  },
  {
    name: "Solitaire Static",
    brand: TANISHQ,
    adType: "static",
    stress: "static minimal luxury poster for a single product",
    rawInput:
      "Minimal luxury poster for a Tanishq diamond solitaire pendant — headline 'For your forever', an 'Explore' CTA, soft luxe cream-and-gold background, the pendant glinting in the light.",
  },
];

const JudgeSchema = z.object({
  characterConsistency: z.number().min(1).max(5),
  styleConsistency: z.number().min(1).max(5),
  storyCoherence: z.number().min(1).max(5),
  notes: z.string(),
});
type Judgement = z.infer<typeof JudgeSchema>;

async function runOne(
  brief: EvalBrief,
  provider: CountingProvider,
): Promise<Project> {
  let p = Project.parse({
    id: newId(),
    title: brief.name,
    createdAt: new Date().toISOString(),
    rawInput: brief.rawInput,
    currentStage: "intake",
    adType: brief.adType ?? "video",
    renderStyle: brief.renderStyle ?? "photoreal",
    brand: brief.brand,
  });
  p = await runStage(p, provider); // intake
  if (brief.adType && p.brief)
    p = { ...p, adType: brief.adType, brief: { ...p.brief, adType: brief.adType } };
  if (brief.languages && p.brief)
    p = { ...p, brief: { ...p.brief, languages: brief.languages } };
  for (const _ of ["concept", "script", "reference", "storyboard"]) {
    p = advanceStage(p);
    p = await runStage(p, provider);
  }
  return p;
}

async function judge(
  project: Project,
  judgeProvider: AiProvider,
): Promise<Judgement | null> {
  const images = (project.storyboard?.panels ?? [])
    .map((p) => p.imageUrl)
    .filter((u): u is string => !!u);
  if (images.length === 0) return null;
  const story = project.brief?.throughline ?? project.brief?.keyMessage ?? "";
  return generateObject(judgeProvider, {
    label: "judge",
    schema: JudgeSchema,
    system:
      "You are a strict, impartial creative-QA reviewer for ad storyboards. Be critical; reserve 5 for flawless work and penalize any drift you can see.",
    prompt: `These ${images.length} images are the frames of ONE storyboard, in order. Intended story (throughline): "${story}". Score 1-5: characterConsistency (do the SAME people look identical — face, age, wardrobe — across every frame? penalize ANY drift), styleConsistency (consistent look/lighting/palette), storyCoherence (do the frames in order tell the throughline so an outsider gets it?). In notes, call out specific drift.`,
    images,
  });
}

interface Row {
  brief: EvalBrief;
  panels: number;
  withImg: number;
  text: number;
  imgDraft: number;
  imgHifi: number;
  cost: number;
  scores: Judgement | null;
  error?: string;
}

async function main() {
  const real = new RealProvider();
  const rows: Row[] = [];

  for (const brief of BRIEFS) {
    process.stdout.write(`\n▶ ${brief.name} (${brief.adType ?? "video"})…\n`);
    const counter = new CountingProvider(real);
    try {
      const project = await runOne(brief, counter);
      const panels = project.storyboard?.panels ?? [];
      const withImg = panels.filter((p) => p.imageUrl).length;
      const scores = await judge(project, real);
      const cost = counter.estCost();
      rows.push({
        brief,
        panels: panels.length,
        withImg,
        text: counter.text,
        imgDraft: counter.imgDraft,
        imgHifi: counter.imgHifi,
        cost,
        scores,
      });
      process.stdout.write(
        `  panels=${panels.length} imgs=${withImg} cost=$${cost.toFixed(2)} ` +
          `char=${scores?.characterConsistency} style=${scores?.styleConsistency} coherence=${scores?.storyCoherence}\n`,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      process.stdout.write(`  FAILED: ${msg}\n`);
      rows.push({
        brief,
        panels: 0,
        withImg: 0,
        text: counter.text,
        imgDraft: counter.imgDraft,
        imgHifi: counter.imgHifi,
        cost: counter.estCost(),
        scores: null,
        error: msg,
      });
    }
  }

  const ok = rows.filter((r) => r.scores);
  const mean = (f: (r: Row) => number) =>
    ok.length ? ok.reduce((s, r) => s + f(r), 0) / ok.length : 0;
  const avgChar = mean((r) => r.scores!.characterConsistency);
  const avgStyle = mean((r) => r.scores!.styleConsistency);
  const avgCoh = mean((r) => r.scores!.storyCoherence);
  const avgCost = mean((r) => r.cost);

  const stamp = new Date().toISOString();
  const lines: string[] = [];
  lines.push(`# Pipeline Eval — ${stamp}`);
  lines.push("");
  lines.push(
    `**${ok.length}/${rows.length}** briefs scored. Judge: vision model rates each storyboard's frames 1-5. Cost = rough estimate (text $${COST.text}, draft img $${COST.imgDraft}, hi-fi img $${COST.imgHifi}).`,
  );
  lines.push("");
  lines.push("## Aggregate");
  lines.push("");
  lines.push("| Metric | Mean (1-5) |");
  lines.push("|---|---|");
  lines.push(`| Character consistency | **${avgChar.toFixed(2)}** |`);
  lines.push(`| Style consistency | **${avgStyle.toFixed(2)}** |`);
  lines.push(`| Story coherence | **${avgCoh.toFixed(2)}** |`);
  lines.push(`| Est. cost per ad | **$${avgCost.toFixed(2)}** |`);
  lines.push("");
  lines.push("## Per brief");
  lines.push("");
  lines.push("| Brief | Type | Panels | Char | Style | Coher. | Cost | Calls (txt/draft/hifi) |");
  lines.push("|---|---|---|---|---|---|---|---|");
  for (const r of rows) {
    const s = r.scores;
    lines.push(
      `| ${r.brief.name} | ${r.brief.adType ?? "video"} | ${r.withImg}/${r.panels} | ${s ? s.characterConsistency : "—"} | ${s ? s.styleConsistency : "—"} | ${s ? s.storyCoherence : "—"} | $${r.cost.toFixed(2)} | ${r.text}/${r.imgDraft}/${r.imgHifi} |`,
    );
  }
  lines.push("");
  lines.push("## Judge notes");
  lines.push("");
  for (const r of rows) {
    lines.push(`### ${r.brief.name}`);
    lines.push(`*Stress:* ${r.brief.stress}`);
    if (r.error) lines.push(`**FAILED:** ${r.error}`);
    else if (r.scores) lines.push(r.scores.notes);
    lines.push("");
  }

  const dir = join(process.cwd(), "docs", "eval");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `eval-${stamp.replace(/[:.]/g, "-")}.md`);
  writeFileSync(file, lines.join("\n"));

  process.stdout.write(
    `\n=== DONE ===\nchar=${avgChar.toFixed(2)} style=${avgStyle.toFixed(2)} coherence=${avgCoh.toFixed(2)} avgCost=$${avgCost.toFixed(2)}\nReport: ${file}\n`,
  );
}

main().catch((e) => {
  console.error("eval crashed:", e);
  process.exit(1);
});
