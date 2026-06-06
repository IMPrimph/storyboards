import { getProvider } from "@/lib/ai";
import {
  advanceStage,
  editPanel,
  lockPanel,
  regeneratePanel,
  runStage,
} from "@/lib/pipeline/engine";
import type { ProgressReporter } from "@/lib/pipeline/progress";
import {
  regenerateBeat,
  regenerateCharacter,
  regenerateConcept,
} from "@/lib/pipeline/stages";
import { getRepository } from "@/lib/repo";
import type { Job } from "./types";

interface StagePayload {
  action: string;
  instruction?: string;
  panelId?: string;
  conceptId?: string;
  beatIndex?: number;
  characterId?: string;
}

/** Executes a queued job by driving the pipeline engine, then persists the result. */
export async function handleJob(
  job: Job,
  report: ProgressReporter,
): Promise<void> {
  const repo = getRepository();
  const project = await repo.get(job.projectId);
  if (!project) throw new Error("project not found");

  const provider = getProvider();
  const p = job.payload as unknown as StagePayload;

  let updated;
  switch (p.action) {
    case "run":
    case "regenerate":
      updated = await runStage(project, provider, p.instruction, report);
      break;
    case "continue":
      updated = await runStage(advanceStage(project), provider, undefined, report);
      break;
    case "draw-storyboard": {
      // Run forward (reference → storyboard) from wherever we are.
      let pj = project;
      while (pj.currentStage !== "storyboard" && pj.currentStage !== "export") {
        pj = advanceStage(pj);
        pj = await runStage(pj, provider, undefined, report);
      }
      updated = pj;
      break;
    }
    case "regenerate-panel":
      if (!p.panelId) throw new Error("panelId required");
      updated = await regeneratePanel(project, p.panelId, provider, p.instruction);
      break;
    case "edit-panel":
      if (!p.panelId) throw new Error("panelId required");
      updated = await editPanel(project, p.panelId, provider, p.instruction ?? "");
      break;
    case "lock-panel":
      if (!p.panelId) throw new Error("panelId required");
      updated = await lockPanel(project, p.panelId, provider);
      break;
    case "regenerate-concept":
      if (!p.conceptId) throw new Error("conceptId required");
      updated = await regenerateConcept(project, p.conceptId, provider, p.instruction);
      break;
    case "regenerate-beat":
      if (p.beatIndex === undefined) throw new Error("beatIndex required");
      updated = await regenerateBeat(project, p.beatIndex, provider, p.instruction);
      break;
    case "regenerate-character":
      if (!p.characterId) throw new Error("characterId required");
      updated = await regenerateCharacter(project, p.characterId, provider, p.instruction);
      break;
    default:
      throw new Error(`unknown action: ${p.action}`);
  }
  await repo.save(updated);
}
