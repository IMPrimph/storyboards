import type { StageId } from "@/lib/domain/types";

export const STAGE_LABELS: Record<StageId, string> = {
  intake: "Intake",
  concept: "Concept",
  script: "Script",
  reference: "Reference",
  storyboard: "Storyboard",
  export: "Export",
};
