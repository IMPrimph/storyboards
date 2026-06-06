import {
  Project,
  type StageId,
  STAGE_ORDER,
  nextStage,
} from "@/lib/domain/types";
import type { AiProvider, ImageQuality, ImageReference } from "@/lib/ai/types";
import { newId } from "@/lib/util/id";
import { STAGE_RUNNERS, referenceImageRefs } from "./stages";
import type { ProgressReporter } from "./progress";

/**
 * Forks a NEW project seeded with everything up to `atStage` (artifacts for later
 * stages are cleared, to be generated fresh). It is an independent project, not a
 * version of the source — the user continues from the fork point.
 */
export function forkProject(source: Project, atStage: StageId): Project {
  const idx = STAGE_ORDER.indexOf(atStage);
  const keep = (stage: StageId) => STAGE_ORDER.indexOf(stage) <= idx;
  const seed = {
    id: newId(),
    role: "assistant" as const,
    text: `Forked from "${source.title}" at the ${atStage} stage — everything up to here is carried over. Tell me what to change (e.g. recast a character or rework a beat), then we'll regenerate from here.`,
    createdAt: new Date().toISOString(),
    kind: "text" as const,
  };
  return Project.parse({
    ...source,
    id: newId(),
    parentId: source.id,
    title: `${source.title} (fork from ${atStage})`,
    createdAt: new Date().toISOString(),
    currentStage: atStage,
    intakePending: false,
    messages: [seed],
    brief: keep("intake") ? source.brief : undefined,
    concepts: keep("concept") ? source.concepts : undefined,
    selectedConceptId: keep("concept") ? source.selectedConceptId : undefined,
    script: keep("script") ? source.script : undefined,
    referenceSet: keep("reference") ? source.referenceSet : undefined,
    storyboard: keep("storyboard") ? source.storyboard : undefined,
  });
}

/** Runs the generator for the project's CURRENT stage and returns the patched project. */
export async function runStage(
  project: Project,
  provider: AiProvider,
  instruction?: string,
  report?: ProgressReporter,
): Promise<Project> {
  const runner = STAGE_RUNNERS[project.currentStage];
  const patch = await runner({ project, provider, instruction, report });
  return { ...project, ...patch };
}

/** Advances to the next stage (no-op at the last stage). Does not generate. */
export function advanceStage(project: Project): Project {
  const next = nextStage(project.currentStage);
  return next ? { ...project, currentStage: next } : project;
}

function refsFor(project: Project): ImageReference[] {
  return project.referenceSet ? referenceImageRefs(project.referenceSet) : [];
}

async function renderPanel(
  project: Project,
  panelId: string,
  provider: AiProvider,
  opts: { instruction?: string; quality?: ImageQuality; lock?: boolean },
): Promise<Project> {
  const sb = project.storyboard;
  if (!sb) throw new Error("no storyboard");
  const panel = sb.panels.find((p) => p.id === panelId);
  if (!panel) throw new Error(`panel ${panelId} not found`);

  const base = panel.imagePrompt ?? panel.action;
  const imagePrompt = opts.instruction
    ? `${base}. Adjustment: ${opts.instruction}.`
    : base;
  const img = await provider.generateImage({
    prompt: imagePrompt,
    references: refsFor(project),
    aspectRatio: project.brief?.aspectRatio,
    quality: opts.quality ?? "draft",
    label: "panel",
  });
  const panels = sb.panels.map((p) =>
    p.id === panelId
      ? { ...p, imagePrompt, imageUrl: img.url, status: opts.lock ? "locked" : p.status }
      : p,
  );
  return { ...project, storyboard: { panels } };
}

/** Redraw a single panel from scratch (draft quality), optionally with a nudge. */
export function regeneratePanel(
  project: Project,
  panelId: string,
  provider: AiProvider,
  instruction?: string,
): Promise<Project> {
  return renderPanel(project, panelId, provider, { instruction, quality: "draft" });
}

/** Lock a panel and re-render it at hi-fi quality (the "approve this frame" action). */
export function lockPanel(
  project: Project,
  panelId: string,
  provider: AiProvider,
): Promise<Project> {
  return renderPanel(project, panelId, provider, { quality: "hi-fi", lock: true });
}

/** Drift fix: edit the existing panel image in place (falls back to regenerate). */
export async function editPanel(
  project: Project,
  panelId: string,
  provider: AiProvider,
  instruction: string,
): Promise<Project> {
  const sb = project.storyboard;
  if (!sb) throw new Error("no storyboard");
  const panel = sb.panels.find((p) => p.id === panelId);
  if (!panel) throw new Error(`panel ${panelId} not found`);
  if (!panel.imageUrl || !provider.editImage) {
    return renderPanel(project, panelId, provider, { instruction });
  }
  const img = await provider.editImage({
    imageUrl: panel.imageUrl,
    prompt: instruction,
    references: refsFor(project),
  });
  const panels = sb.panels.map((p) =>
    p.id === panelId ? { ...p, imageUrl: img.url } : p,
  );
  return { ...project, storyboard: { panels } };
}
