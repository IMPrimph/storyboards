import type { Project, StageId } from "@/lib/domain/types";

export interface ProjectSummary {
  id: string;
  title: string;
  createdAt: string;
  currentStage: StageId;
}

/** Storage seam — swappable between in-memory (tests) and Postgres (app). */
export interface ProjectRepository {
  create(project: Project): Promise<Project>;
  get(id: string): Promise<Project | null>;
  save(project: Project): Promise<Project>;
  list(): Promise<ProjectSummary[]>;
}

export function toSummary(p: Project): ProjectSummary {
  return {
    id: p.id,
    title: p.title,
    createdAt: p.createdAt,
    currentStage: p.currentStage,
  };
}
