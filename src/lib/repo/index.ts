import { InMemoryProjectRepository } from "./memory";
import { PostgresProjectRepository } from "./postgres";
import type { ProjectRepository } from "./types";

export type { ProjectRepository, ProjectSummary } from "./types";

let repo: ProjectRepository | null = null;

/** Postgres when DATABASE_URL is set (the app), in-memory otherwise (tests/fallback). */
export function getRepository(): ProjectRepository {
  if (!repo) {
    repo = process.env.DATABASE_URL
      ? new PostgresProjectRepository()
      : new InMemoryProjectRepository();
  }
  return repo;
}
